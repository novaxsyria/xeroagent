import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Router, Request, Response } from 'express';
import {
  DEFAULT_CUSTOM_EXPORT_OPTIONS,
  EPISODE_EXPORT_REGISTRY,
  EXPORT_RESOLUTIONS,
  ExportEncoder,
  ExportQualityPreset,
  ExportResolution,
  ExportSettings,
  ExportVoiceMode,
  getEpisodeExportManifest,
} from '../src/export/exportTypes';
import { EpisodeId } from '../src/episode/EpisodeStage';
import { exportJobManager } from './exportPipeline';
import {
  isRemoteCloudHost,
  probeHardwareCapabilities,
  runExportPreflight,
  sampleLocalHardwareTelemetry,
} from './exportProbe';

const execFileAsync = promisify(execFile);

const ALLOWED_EPISODES = new Set<string>(Object.keys(EPISODE_EXPORT_REGISTRY));
const ALLOWED_RESOLUTIONS = new Set<string>(Object.keys(EXPORT_RESOLUTIONS));
const ALLOWED_PRESETS = new Set<string>(['youtube-ultra', 'high', 'custom']);
const ALLOWED_ENCODERS = new Set<string>(['nvenc', 'cpu']);
const ALLOWED_VOICE_MODES = new Set<string>(['voiced', 'original']);
const ALLOWED_NVENC_PRESETS = new Set<string>(['p5', 'p6', 'p7']);
const ALLOWED_CPU_PRESETS = new Set<string>(['medium', 'slow', 'slower']);
const ALLOWED_MULTIPASS = new Set<string>(['fullres', 'qres', 'disabled']);
const ALLOWED_AUDIO_BITRATES = new Set<number>([192, 256, 320]);

const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

const parseExportSettings = (
  body: unknown,
): { ok: true; settings: ExportSettings } | { ok: false; error: string } => {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Missing export settings payload.' };
  }
  const raw = body as Record<string, unknown>;

  const episodeId = String(raw.episodeId ?? '');
  if (!ALLOWED_EPISODES.has(episodeId)) {
    return { ok: false, error: `Unsupported episodeId '${episodeId}'.` };
  }

  const resolution = String(raw.resolution ?? '1080p');
  if (!ALLOWED_RESOLUTIONS.has(resolution)) {
    return { ok: false, error: `Unsupported resolution '${resolution}'.` };
  }

  const qualityPreset = String(raw.qualityPreset ?? 'youtube-ultra');
  if (!ALLOWED_PRESETS.has(qualityPreset)) {
    return { ok: false, error: `Unsupported qualityPreset '${qualityPreset}'.` };
  }

  const encoder = String(raw.encoder ?? 'nvenc');
  if (!ALLOWED_ENCODERS.has(encoder)) {
    return { ok: false, error: `Unsupported encoder '${encoder}'.` };
  }

  const voiceMode = String(raw.voiceMode ?? 'voiced');
  if (!ALLOWED_VOICE_MODES.has(voiceMode)) {
    return { ok: false, error: `Unsupported voiceMode '${voiceMode}'.` };
  }

  const meta = EPISODE_EXPORT_REGISTRY[episodeId as EpisodeId];
  const rawFps = Number(raw.fps ?? meta.nativeFps);
  const fps = rawFps === 24 || rawFps === 30 ? rawFps : meta.nativeFps;

  const rawCustom = (raw.custom && typeof raw.custom === 'object'
    ? raw.custom
    : {}) as Record<string, unknown>;

  const nvencPreset = ALLOWED_NVENC_PRESETS.has(String(rawCustom.nvencPreset))
    ? (String(rawCustom.nvencPreset) as ExportSettings['custom']['nvencPreset'])
    : DEFAULT_CUSTOM_EXPORT_OPTIONS.nvencPreset;

  const cpuPreset = ALLOWED_CPU_PRESETS.has(String(rawCustom.cpuPreset))
    ? (String(rawCustom.cpuPreset) as ExportSettings['custom']['cpuPreset'])
    : DEFAULT_CUSTOM_EXPORT_OPTIONS.cpuPreset;

  const multipass = ALLOWED_MULTIPASS.has(String(rawCustom.multipass))
    ? (String(rawCustom.multipass) as ExportSettings['custom']['multipass'])
    : DEFAULT_CUSTOM_EXPORT_OPTIONS.multipass;

  const audioBitrateNum = Number(rawCustom.audioBitrateKbps ?? 320);
  const audioBitrateKbps = ALLOWED_AUDIO_BITRATES.has(audioBitrateNum)
    ? (audioBitrateNum as 192 | 256 | 320)
    : 320;

  const rawSubPolicy = (raw.subtitlePolicy && typeof raw.subtitlePolicy === 'object'
    ? raw.subtitlePolicy
    : {}) as Record<string, unknown>;
  const subMode = rawSubPolicy.mode === 'windowed' ? 'windowed' : 'full';
  const subMax = clampNum(rawSubPolicy.maxDurationSec, 5, 3600, 30);

  const trimStartSec =
    raw.trimStartSec !== undefined ? clampNum(raw.trimStartSec, 0, meta.durationSec, 0) : undefined;
  const trimDurationSec =
    raw.trimDurationSec !== undefined
      ? clampNum(raw.trimDurationSec, 0.5, meta.durationSec, meta.durationSec)
      : undefined;

  return {
    ok: true,
    settings: {
      episodeId: episodeId as EpisodeId,
      resolution: resolution as ExportResolution,
      fps,
      qualityPreset: qualityPreset as ExportQualityPreset,
      encoder: encoder as ExportEncoder,
      outputDir: typeof raw.outputDir === 'string' ? raw.outputDir.trim() : '',
      filename: typeof raw.filename === 'string' ? raw.filename.trim() : '',
      voiceMode: voiceMode as ExportVoiceMode,
      showSubtitles: Boolean(raw.showSubtitles),
      subtitlePolicy: {
        mode: subMode,
        maxDurationSec: subMax,
      },
      voVolume: clampNum(raw.voVolume, 0, 1.5, 1.0),
      sfxVolume: clampNum(raw.sfxVolume, 0, 1.0, 0.14),
      musicVolume: clampNum(raw.musicVolume, 0, 1.0, 0.14),
      soundtrackMode: raw.soundtrackMode === 'legacy-noir' ? 'legacy-noir' : 'calm-cinematic',
      custom: {
        cq: Math.round(clampNum(rawCustom.cq, 12, 24, DEFAULT_CUSTOM_EXPORT_OPTIONS.cq)),
        crf: Math.round(clampNum(rawCustom.crf, 14, 22, DEFAULT_CUSTOM_EXPORT_OPTIONS.crf)),
        nvencPreset,
        cpuPreset,
        multipass,
        audioBitrateKbps,
      },
      trimStartSec,
      trimDurationSec,
    },
  };
};

const assertSameOrigin = (req: Request, res: Response): boolean => {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: 'Cross-origin export request blocked.' });
        return false;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return false;
    }
  }
  return true;
};

export const createExportRouter = (projectRoot: string, getServerPort: () => number): Router => {
  const router = Router();

  // 1. Read-only Hardware, Host Identity, GPU, NVENC flags & FFmpeg capability probe
  router.get('/capabilities', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const caps = await probeHardwareCapabilities(forceRefresh);
      res.json(caps);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to probe local export capabilities.',
      });
    }
  });

  // 2. Read-only live GPU / NVENC / CPU telemetry snapshot
  router.get('/telemetry', async (_req: Request, res: Response) => {
    try {
      res.json(await sampleLocalHardwareTelemetry());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read hardware telemetry.',
      });
    }
  });

  // 3. Read-only Episode Manifest (consumed by Local Windows Render Worker for all episodes)
  router.get('/episode-manifest/:episodeId', (req: Request, res: Response) => {
    const epId = String(req.params.episodeId ?? '');
    if (!ALLOWED_EPISODES.has(epId)) {
      res.status(404).json({ error: `Unknown episode '${epId}'.` });
      return;
    }
    res.json(getEpisodeExportManifest(epId as EpisodeId));
  });

  // 4. Downloadable Local Windows RTX 3060 Render Worker script & .bat launcher
  // Supports ?format=json (immune to iframe/proxy HTML fallback) as well as raw attachment downloads.
  router.get('/download-worker', (req: Request, res: Response) => {
    const filePath = path.join(projectRoot, 'worker', 'amberframe-windows-worker.mjs');
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Windows worker script not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const content = fs.readFileSync(filePath, 'utf8');
    if (req.query.format === 'json') {
      const sha256 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
      res.json({
        filename: 'amberframe-windows-worker.mjs',
        bytes: Buffer.byteLength(content, 'utf8'),
        sha256,
        content,
      });
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="amberframe-windows-worker.mjs"');
    res.send(content);
  });

  router.get('/download-launcher', (req: Request, res: Response) => {
    const filePath = path.join(projectRoot, 'windows', 'Start-AmberFrame-RTX3060-Worker.bat');
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Windows launcher batch file not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const content = fs.readFileSync(filePath, 'utf8');
    if (req.query.format === 'json') {
      const sha256 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
      res.json({
        filename: 'Start-AmberFrame-RTX3060-Worker.bat',
        bytes: Buffer.byteLength(content, 'utf8'),
        sha256,
        content,
      });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Start-AmberFrame-RTX3060-Worker.bat"',
    );
    res.send(content);
  });

  // 4b. Static compiled AmberFrame render bundle (staged by authenticated Studio UI -> Local Windows Worker
  // so local GPU Chrome/Edge renders 100% locally on 127.0.0.1 without hitting cloud auth cookies!)
  router.get('/render-bundle', (_req: Request, res: Response) => {
    const distDir = path.resolve(projectRoot, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      res.status(503).json({
        error:
          'Compiled render bundle (dist/index.html) is not built yet. Run "npm run build" in the Studio workspace first.',
      });
      return;
    }

    const ALLOWED_EXTS = new Set(['.html', '.js', '.css', '.svg']);
    const files: Array<{ path: string; content: string; encoding: 'utf8' }> = [];
    const hash = crypto.createHash('sha256');

    const collect = (dir: string, relPrefix = '') => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.resolve(dir, entry.name);
        if (!full.startsWith(distDir + path.sep)) continue;
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          // Only include compiled app assets folder (skip large public/assets audio which are staged per-episode)
          if (rel === 'assets' || rel.startsWith('assets/')) {
            if (!rel.startsWith('assets/aistudio') && !rel.startsWith('assets/sfx') && !rel.startsWith('assets/rewind')) {
              collect(full, rel);
            }
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (ALLOWED_EXTS.has(ext)) {
            const text = fs.readFileSync(full, 'utf8');
            files.push({ path: rel, content: text, encoding: 'utf8' });
            hash.update(rel).update('\0').update(text).update('\0');
          }
        }
      }
    };

    try {
      collect(distDir);
      files.sort((a, b) => a.path.localeCompare(b.path));
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        version: hash.digest('hex').slice(0, 16),
        fileCount: files.length,
        files,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to package static render bundle.',
      });
    }
  });

  // 4c. Self-contained binary AFPK1 Local Export Pack (compiled dist/ + manifest + required episode MP3s)
  // Enables 100% local export directly inside http://127.0.0.1:47831/ even when Brave/Chrome blocks
  // cross-origin AI Studio iframe -> localhost Private Network Access requests.
  router.get('/episode-pack/:episodeId', (req: Request, res: Response) => {
    const epId = String(req.params.episodeId ?? '');
    if (!ALLOWED_EPISODES.has(epId)) {
      res.status(404).json({ error: `Unknown episode '${epId}'.` });
      return;
    }
    const distDir = path.resolve(projectRoot, 'dist');
    const publicDir = path.resolve(projectRoot, 'public');
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      res.status(503).json({
        error: 'Compiled render bundle (dist/index.html) is not built yet. Run "npm run build" first.',
      });
      return;
    }

    const voiceMode = req.query.voiceMode === 'original' ? 'original' : 'voiced';
    const manifest = getEpisodeExportManifest(epId as EpisodeId);
    const ALLOWED_BUNDLE_EXTS = new Set(['.html', '.js', '.css', '.svg']);
    const bundleEntries: Array<{ path: string; buf: Buffer }> = [];
    const hash = crypto.createHash('sha256');

    const collectDist = (dir: string, relPrefix = '') => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.resolve(dir, entry.name);
        if (!full.startsWith(distDir + path.sep)) continue;
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (rel === 'assets' || rel.startsWith('assets/')) {
            if (!rel.startsWith('assets/aistudio') && !rel.startsWith('assets/sfx') && !rel.startsWith('assets/rewind')) {
              collectDist(full, rel);
            }
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (ALLOWED_BUNDLE_EXTS.has(ext)) {
            const buf = fs.readFileSync(full);
            bundleEntries.push({ path: rel, buf });
            hash.update(rel).update('\0').update(buf).update('\0');
          }
        }
      }
    };

    try {
      collectDist(distDir);
      bundleEntries.sort((a, b) => a.path.localeCompare(b.path));
      const bundleVersion = hash.digest('hex').slice(0, 16);

      // Collect required episode MP3 assets
      const audioSet = new Set<string>();
      const primaryVoice =
        voiceMode === 'voiced' && manifest.voicedAudioAsset
          ? manifest.voicedAudioAsset
          : manifest.originalVoiceAsset;
      if (primaryVoice) audioSet.add(primaryVoice);
      if (manifest.audioMode === 'stem-tracks') {
        if (manifest.sfxStemAsset) audioSet.add(manifest.sfxStemAsset);
        if (manifest.musicStemAsset) audioSet.add(manifest.musicStemAsset);
      } else {
        audioSet.add('/assets/sfx/room_tone-e711a45f.mp3');
        audioSet.add('/assets/sfx/class_murmur-9d579e51.mp3');
        for (const cue of manifest.sfxCues) {
          if (cue?.clip) audioSet.add(`/assets/sfx/${cue.clip}`);
        }
      }

      const audioEntries: Array<{ path: string; buf: Buffer }> = [];
      for (const rawRel of Array.from(audioSet).sort()) {
        const cleanRel = rawRel.replace(/\\/g, '/').replace(/^\/+/, '');
        const full = path.resolve(publicDir, cleanRel);
        if (!full.startsWith(publicDir + path.sep)) continue;
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          audioEntries.push({ path: '/' + cleanRel, buf: fs.readFileSync(full) });
        }
      }

      const headerObj = {
        format: 'AFPK1',
        createdAt: Date.now(),
        bundleVersion,
        episodeId: manifest.id,
        voiceModeIncluded: voiceMode,
        manifest,
        bundleFiles: bundleEntries.map((e) => ({ path: e.path, byteLength: e.buf.byteLength })),
        audioAssets: audioEntries.map((e) => ({ path: e.path, byteLength: e.buf.byteLength })),
      };
      const headerBuf = Buffer.from(JSON.stringify(headerObj), 'utf8');
      const magicBuf = Buffer.from('AFPK1\n', 'ascii');
      const lenBuf = Buffer.alloc(4);
      lenBuf.writeUInt32BE(headerBuf.byteLength, 0);

      const parts: Buffer[] = [
        magicBuf,
        lenBuf,
        headerBuf,
        ...bundleEntries.map((e) => e.buf),
        ...audioEntries.map((e) => e.buf),
      ];
      const packed = Buffer.concat(parts);

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="amberframe-${manifest.id}.afpack"`,
      );
      res.setHeader('Content-Length', String(packed.byteLength));
      res.send(packed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build AFPK1 local export pack.',
      });
    }
  });

  // 5. Read-only Preflight check & exact validated FFmpeg command preview (NEVER starts export)
  router.post('/preflight', async (req: Request, res: Response) => {
    if (!assertSameOrigin(req, res)) return;
    const parsed = parseExportSettings(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const report = await runExportPreflight(parsed.settings, projectRoot);
      res.json(report);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Preflight check failed.',
      });
    }
  });

  // 6. Explicit-confirmation-gated Start Export (HARD BLOCKED on remote cloud hosts!)
  router.post('/start', async (req: Request, res: Response) => {
    if (!assertSameOrigin(req, res)) return;

    if (isRemoteCloudHost()) {
      res.status(403).json({
        error:
          'Cloud rendering is disabled. Start the Local Windows RTX 3060 Render Worker on your PC (http://127.0.0.1:47831) or run AmberFrame Studio locally on Windows.',
        cloudRenderBlocked: true,
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;

    if (body.confirmed !== true) {
      res.status(400).json({
        error: 'Explicit user confirmation (confirmed: true) is required before starting export.',
      });
      return;
    }

    const parsed = parseExportSettings(body.settings);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const fallbackAcknowledged = body.fallbackAcknowledged === true;
    const result = await exportJobManager.startJob(
      parsed.settings,
      projectRoot,
      getServerPort(),
      fallbackAcknowledged,
    );

    if (!result.ok) {
      res.status(result.statusCode).json({
        error: result.error,
        requiresFallbackAck: result.requiresFallbackAck ?? false,
      });
      return;
    }

    res.status(202).json(result.job);
  });

  // 7. Live Export Progress, Elapsed Time, GPU/NVENC/CPU Telemetry & FFprobe Status
  router.get('/status/:jobId', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId ?? '');
    if (!/^[a-f0-9-]{36}$/i.test(jobId)) {
      res.status(400).json({ error: 'Invalid jobId format.' });
      return;
    }
    const status = exportJobManager.getJob(jobId);
    if (!status) {
      res.status(404).json({ error: 'Export job not found.' });
      return;
    }
    res.json(status);
  });

  // 8. Safe Export Cancellation & Temporary File Cleanup
  router.post('/cancel/:jobId', (req: Request, res: Response) => {
    if (!assertSameOrigin(req, res)) return;
    const jobId = String(req.params.jobId ?? '');
    if (!/^[a-f0-9-]{36}$/i.test(jobId)) {
      res.status(400).json({ error: 'Invalid jobId format.' });
      return;
    }
    const cancelled = exportJobManager.cancelJob(jobId);
    if (!cancelled) {
      res.status(404).json({ error: 'Export job not found.' });
      return;
    }
    res.json({ ok: true, jobId });
  });

  // 9. Native Desktop Folder Picker (Windows PowerShell FolderBrowserDialog)
  router.post('/pick-folder', async (req: Request, res: Response) => {
    if (!assertSameOrigin(req, res)) return;

    try {
      if (process.platform === 'win32') {
        const psScript = [
          'Add-Type -AssemblyName System.Windows.Forms',
          '$f = New-Object System.Windows.Forms.FolderBrowserDialog',
          '$f.Description = "Select AmberFrame Export Output Folder"',
          '$f.ShowNewFolderButton = $true',
          'if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $f.SelectedPath }',
        ].join('; ');
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-STA', '-Command', psScript],
          { timeout: 120_000, windowsHide: false },
        );
        const picked = stdout.trim();
        res.json({ supported: true, cancelled: !picked, path: picked || null });
        return;
      }

      if (process.platform === 'darwin') {
        const { stdout } = await execFileAsync(
          'osascript',
          ['-e', 'POSIX path of (choose folder with prompt "Select AmberFrame Export Output Folder")'],
          { timeout: 120_000 },
        );
        const picked = stdout.trim();
        res.json({ supported: true, cancelled: !picked, path: picked || null });
        return;
      }

      if (process.env.DISPLAY) {
        const { stdout } = await execFileAsync(
          'zenity',
          ['--file-selection', '--directory', '--title=Select AmberFrame Export Output Folder'],
          { timeout: 120_000 },
        );
        const picked = stdout.trim();
        res.json({ supported: true, cancelled: !picked, path: picked || null });
        return;
      }

      res.json({
        supported: false,
        cancelled: false,
        path: null,
        message: 'Native folder picker activates when connected to your Local Windows PC.',
      });
    } catch {
      res.json({ supported: true, cancelled: true, path: null });
    }
  });

  // 10. Open Export Output Folder (restricted strictly to verified export directories)
  router.post('/open-folder', async (req: Request, res: Response) => {
    if (!assertSameOrigin(req, res)) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const jobId = typeof body.jobId === 'string' ? body.jobId : '';
    const job = /^[a-f0-9-]{36}$/i.test(jobId) ? exportJobManager.getJob(jobId) : null;

    if (!job || !job.outputPath) {
      res.status(404).json({ error: 'Completed export job not found.' });
      return;
    }

    const outputDir = path.dirname(job.outputPath);
    if (!exportJobManager.isAllowedOutputDir(outputDir) || !fs.existsSync(outputDir)) {
      res.status(403).json({ error: 'Output folder is not accessible.' });
      return;
    }

    try {
      if (process.platform === 'win32') {
        if (fs.existsSync(job.outputPath)) {
          await execFileAsync('explorer.exe', [`/select,${job.outputPath}`], { timeout: 5000 }).catch(
            () => undefined,
          );
        } else {
          await execFileAsync('explorer.exe', [outputDir], { timeout: 5000 }).catch(() => undefined);
        }
        res.json({ ok: true, opened: outputDir });
        return;
      }
      if (process.platform === 'darwin') {
        await execFileAsync('open', ['-R', job.outputPath], { timeout: 5000 });
        res.json({ ok: true, opened: outputDir });
        return;
      }
      if (process.env.DISPLAY) {
        await execFileAsync('xdg-open', [outputDir], { timeout: 5000 });
        res.json({ ok: true, opened: outputDir });
        return;
      }
      res.json({
        ok: false,
        opened: outputDir,
        message: 'Desktop file explorer is only available on your local Windows PC.',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to open output folder.',
      });
    }
  });

  return router;
};
