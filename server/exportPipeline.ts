import { ChildProcess, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  EPISODE_EXPORT_REGISTRY,
  EXPORT_RESOLUTIONS,
  ExportJobStatus,
  ExportSettings,
} from '../src/export/exportTypes';
import { renderSynchronizedAudioMix } from './exportAudio';
import {
  buildValidatedFfmpegArgs,
  isRemoteCloudHost,
  resolveChromiumPath,
  resolveMediaBinary,
  runExportPreflight,
  sampleLocalHardwareTelemetry,
  validateExportWithFfprobe,
} from './exportProbe';

interface ActiveJobRecord {
  status: ExportJobStatus;
  startedAt: number;
  cancelled: boolean;
  chromeProc: ChildProcess | null;
  ffmpegProc: ChildProcess | null;
  tempDir: string | null;
  outputDir: string;
  peakGpuUtil: number | null;
  peakNvencUtil: number | null;
  chromiumGpuRenderer: string | null;
  chromiumGpuAccelerated: boolean;
}

class MinimalCdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (v: Record<string, unknown>) => void; reject: (err: Error) => void }
  >();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          id?: number;
          result?: Record<string, unknown>;
          error?: { message?: string };
        };
        if (typeof msg.id === 'number') {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) {
              entry.reject(new Error(msg.error.message || 'CDP command failed'));
            } else {
              entry.resolve(msg.result ?? {});
            }
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.addEventListener('close', () => {
      for (const [, p] of this.pending) {
        p.reject(new Error('CDP connection closed'));
      }
      this.pending.clear();
    });
  }

  static async connect(wsUrl: string): Promise<MinimalCdpClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out connecting to Chromium DevTools Protocol'));
      }, 10_000);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new MinimalCdpClient(ws));
      });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('Failed to connect to Chromium DevTools Protocol'));
      });
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      // Ignore close error
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const launchHeadlessChromium = async (
  chromePath: string,
  userDataDir: string,
): Promise<{ proc: ChildProcess; wsPageUrl: string }> => {
  const isHeadlessShell = path.basename(chromePath).toLowerCase().includes('headless-shell');
  const gpuArgs =
    process.platform === 'win32'
      ? [
          '--use-gl=angle',
          '--use-angle=d3d11',
          '--enable-gpu-rasterization',
          '--enable-zero-copy',
          '--enable-accelerated-2d-canvas',
          '--ignore-gpu-blocklist',
        ]
      : [
          '--enable-gpu-rasterization',
          '--enable-accelerated-2d-canvas',
          '--ignore-gpu-blocklist',
        ];

  const args = [
    ...(isHeadlessShell ? [] : ['--headless=new']),
    ...gpuArgs,
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-sync',
    '--disable-translate',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1920,1080',
    '--force-device-scale-factor=1',
    ...(process.platform !== 'win32' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ];

  const proc = spawn(chromePath, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });

  const debugPort = await new Promise<number>((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Chromium did not open DevTools port within 12s. ${stderrBuf.slice(-300)}`));
    }, 12_000);

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
      const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve(parseInt(m[1], 10));
      }
    });

    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited unexpectedly (code ${code}): ${stderrBuf.slice(-300)}`));
    });
  });

  let wsPageUrl = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const targets = (await res.json()) as Array<{
          type?: string;
          webSocketDebuggerUrl?: string;
        }>;
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page?.webSocketDebuggerUrl) {
          wsPageUrl = page.webSocketDebuggerUrl;
          break;
        }
      }
    } catch {
      // Retry briefly
    }
    await sleep(100);
  }

  if (!wsPageUrl) {
    proc.kill();
    throw new Error('Could not locate Chromium page target over DevTools Protocol.');
  }

  return { proc, wsPageUrl };
};

const probeChromiumWebGlRenderer = async (
  cdp: MinimalCdpClient,
): Promise<{ renderer: string | null; gpuAccelerated: boolean }> => {
  try {
    const evalRes = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        try {
          const c = document.createElement('canvas');
          const gl = c.getContext('webgl2') || c.getContext('webgl');
          if (!gl) return { renderer: 'No WebGL context (2D software)', gpuAccelerated: false };
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
          const isSoftware = /swiftshader|llvmpipe|softpipe|microsoft basic render/i.test(renderer);
          return { renderer, gpuAccelerated: !isSoftware };
        } catch (e) {
          return { renderer: String(e), gpuAccelerated: false };
        }
      })()`,
      returnByValue: true,
    });
    const val = (evalRes.result as { value?: { renderer?: string; gpuAccelerated?: boolean } } | undefined)
      ?.value;
    return {
      renderer: val?.renderer ?? null,
      gpuAccelerated: Boolean(val?.gpuAccelerated),
    };
  } catch {
    return { renderer: null, gpuAccelerated: false };
  }
};

const writeToStream = (stream: NodeJS.WritableStream, chunk: Buffer): Promise<void> =>
  new Promise((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    stream.once('error', onError);
    const ok = stream.write(chunk, () => {
      stream.off('error', onError);
      if (ok) resolve();
    });
    if (!ok) {
      stream.once('drain', () => {
        stream.off('error', onError);
        resolve();
      });
    }
  });

class ExportJobManager {
  private jobs = new Map<string, ActiveJobRecord>();
  private verifiedOutputDirs = new Set<string>();

  public getJob(jobId: string): ExportJobStatus | null {
    const rec = this.jobs.get(jobId);
    if (!rec) return null;
    if (
      rec.status.state === 'queued' ||
      rec.status.state === 'preparing-audio' ||
      rec.status.state === 'rendering' ||
      rec.status.state === 'validating'
    ) {
      rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
    }
    return { ...rec.status };
  }

  public isAllowedOutputDir(dirPath: string): boolean {
    const norm = path.resolve(dirPath);
    return this.verifiedOutputDirs.has(norm);
  }

  public hasActiveExport(): boolean {
    for (const rec of this.jobs.values()) {
      if (
        rec.status.state === 'queued' ||
        rec.status.state === 'preparing-audio' ||
        rec.status.state === 'rendering' ||
        rec.status.state === 'validating'
      ) {
        return true;
      }
    }
    return false;
  }

  public async startJob(
    settings: ExportSettings,
    projectRoot: string,
    serverPort: number,
    fallbackAcknowledged: boolean,
  ): Promise<
    | { ok: true; job: ExportJobStatus }
    | { ok: false; statusCode: number; error: string; requiresFallbackAck?: boolean }
  > {
    // HARD SAFETY RULE: NEVER render on a remote cloud container!
    if (isRemoteCloudHost()) {
      return {
        ok: false,
        statusCode: 403,
        error:
          'Cloud rendering is disabled. Launch the Local Windows RTX 3060 Render Worker on your Windows PC (http://127.0.0.1:47831) or run AmberFrame Studio locally on Windows.',
      };
    }

    if (this.hasActiveExport()) {
      return {
        ok: false,
        statusCode: 409,
        error: 'An export job is already running. Cancel or wait for it to finish first.',
      };
    }

    const preflight = await runExportPreflight(settings, projectRoot);
    if (!preflight.canProceed) {
      return {
        ok: false,
        statusCode: 400,
        error: preflight.errors.join(' '),
      };
    }
    if (preflight.requiresFallbackAck && !fallbackAcknowledged) {
      return {
        ok: false,
        statusCode: 409,
        requiresFallbackAck: true,
        error:
          'NVIDIA NVENC is unavailable on this host. Explicit confirmation is required before using CPU (libx264) encoding.',
      };
    }

    const jobId = crypto.randomUUID();
    const outputDir = path.dirname(preflight.resolvedOutputPath);
    this.verifiedOutputDirs.add(path.resolve(outputDir));

    const record: ActiveJobRecord = {
      status: {
        jobId,
        episodeId: settings.episodeId,
        state: 'queued',
        stageLabel: 'Initializing local PC export pipeline...',
        currentFrame: 0,
        totalFrames: preflight.totalFrames,
        percent: 0,
        renderFps: 0,
        elapsedSec: 0,
        etaSec: null,
        effectiveEncoder: preflight.effectiveEncoder,
        outputPath: preflight.resolvedOutputPath,
      },
      startedAt: Date.now(),
      cancelled: false,
      chromeProc: null,
      ffmpegProc: null,
      tempDir: null,
      outputDir,
      peakGpuUtil: null,
      peakNvencUtil: null,
      chromiumGpuRenderer: null,
      chromiumGpuAccelerated: false,
    };

    this.jobs.set(jobId, record);

    void this.executeJob(record, settings, preflight, projectRoot, serverPort);

    return { ok: true, job: { ...record.status } };
  }

  public cancelJob(jobId: string): boolean {
    const rec = this.jobs.get(jobId);
    if (!rec) return false;
    rec.cancelled = true;
    rec.status.state = 'cancelled';
    rec.status.stageLabel = 'Export cancelled by user. Temporary files cleaned.';
    rec.status.etaSec = null;

    try {
      rec.chromeProc?.kill('SIGKILL');
    } catch {
      // Ignore
    }
    try {
      rec.ffmpegProc?.kill('SIGKILL');
    } catch {
      // Ignore
    }
    this.cleanupJobFiles(rec, true);
    return true;
  }

  private cleanupJobFiles(rec: ActiveJobRecord, removePartialOutput: boolean): void {
    if (rec.tempDir && fs.existsSync(rec.tempDir)) {
      try {
        fs.rmSync(rec.tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup lock
      }
      rec.tempDir = null;
    }
    if (removePartialOutput && rec.status.outputPath && fs.existsSync(rec.status.outputPath)) {
      try {
        fs.unlinkSync(rec.status.outputPath);
      } catch {
        // Ignore
      }
    }
  }

  private async executeJob(
    rec: ActiveJobRecord,
    settings: ExportSettings,
    preflight: Awaited<ReturnType<typeof runExportPreflight>>,
    projectRoot: string,
    serverPort: number,
  ): Promise<void> {
    let cdp: MinimalCdpClient | null = null;
    let telemetryTimer: NodeJS.Timeout | null = null;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'amberframe-export-'));
    rec.tempDir = tempDir;

    const meta = EPISODE_EXPORT_REGISTRY[settings.episodeId];
    const resSpec = EXPORT_RESOLUTIONS[settings.resolution];
    const trimStart = Math.max(0, settings.trimStartSec ?? 0);
    const totalFrames = preflight.totalFrames;

    const updateTelemetry = async () => {
      if (rec.cancelled) return;
      const sample = await sampleLocalHardwareTelemetry({
        chromiumPid: rec.chromeProc?.pid ?? null,
        ffmpegPid: rec.ffmpegProc?.pid ?? null,
        chromiumGpuRenderer: rec.chromiumGpuRenderer,
        chromiumGpuAccelerated: rec.chromiumGpuAccelerated,
        peakGpuUtilPercent: rec.peakGpuUtil,
        peakNvencUtilPercent: rec.peakNvencUtil,
      });
      if (sample.gpuUtilPercent !== null) {
        rec.peakGpuUtil =
          rec.peakGpuUtil === null
            ? sample.gpuUtilPercent
            : Math.max(rec.peakGpuUtil, sample.gpuUtilPercent);
      }
      if (sample.nvencUtilPercent !== null) {
        rec.peakNvencUtil =
          rec.peakNvencUtil === null
            ? sample.nvencUtilPercent
            : Math.max(rec.peakNvencUtil, sample.nvencUtilPercent);
      }
      sample.peakGpuUtilPercent = rec.peakGpuUtil;
      sample.peakNvencUtilPercent = rec.peakNvencUtil;
      rec.status.telemetry = sample;
    };

    try {
      fs.mkdirSync(rec.outputDir, { recursive: true });
      await updateTelemetry();
      telemetryTimer = setInterval(() => void updateTelemetry(), 750);

      // STEP 1: Render exact synchronized 48kHz stereo master audio mix locally
      rec.status.state = 'preparing-audio';
      rec.status.stageLabel = 'Mixing synchronized Voiceover, SFX, Noir Score & VO ducking locally...';
      rec.status.percent = 2;

      const audioWavPath = path.join(tempDir, 'master-mix-48k.wav');
      await renderSynchronizedAudioMix(settings, projectRoot, audioWavPath);

      if (rec.cancelled) return;

      // STEP 2: Launch local GPU-accelerated Chromium over CDP
      rec.status.state = 'rendering';
      rec.status.stageLabel = 'Starting local GPU-accelerated Chromium vector renderer...';
      rec.status.percent = 5;

      const chromePath = resolveChromiumPath();
      if (!chromePath) {
        throw new Error('Local Chrome / Edge / Chromium binary not found for frame rendering.');
      }

      const chromeProfileDir = path.join(tempDir, 'chrome-profile');
      fs.mkdirSync(chromeProfileDir, { recursive: true });

      const { proc: chromeProc, wsPageUrl } = await launchHeadlessChromium(
        chromePath,
        chromeProfileDir,
      );
      rec.chromeProc = chromeProc;

      if (rec.cancelled) return;

      cdp = await MinimalCdpClient.connect(wsPageUrl);
      await cdp.send('Page.enable');
      await cdp.send('Runtime.enable');
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1920,
        height: 1080,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
        color: { r: 9, g: 9, b: 13, a: 1 },
      });

      const query = new URLSearchParams({
        exportFrame: '1',
        episode: settings.episodeId,
        t: trimStart.toFixed(4),
        subs: settings.showSubtitles ? '1' : '0',
        subMode: settings.subtitlePolicy.mode,
        subMax: String(settings.subtitlePolicy.maxDurationSec),
      });
      const renderUrl = `http://127.0.0.1:${serverPort}/?${query.toString()}`;
      await cdp.send('Page.navigate', { url: renderUrl });

      let ready = false;
      for (let attempt = 0; attempt < 150; attempt++) {
        if (rec.cancelled) return;
        const evalRes = await cdp.send('Runtime.evaluate', {
          expression: 'Boolean(window.__AMBERFRAME_EXPORT_READY__)',
          returnByValue: true,
        });
        const val = (evalRes.result as { value?: unknown } | undefined)?.value;
        if (val === true) {
          ready = true;
          break;
        }
        await sleep(100);
      }

      if (!ready) {
        throw new Error('Export frame stage did not become ready within 15 seconds.');
      }

      await cdp.send('Runtime.evaluate', {
        expression: 'document.fonts ? document.fonts.ready.then(() => true) : true',
        awaitPromise: true,
        returnByValue: true,
      });

      // Verify actual Chromium GPU hardware renderer (e.g. RTX 3060 Direct3D11 vs SwiftShader)
      const glInfo = await probeChromiumWebGlRenderer(cdp);
      rec.chromiumGpuRenderer = glInfo.renderer;
      rec.chromiumGpuAccelerated = glInfo.gpuAccelerated;

      // STEP 3: Spawn local FFmpeg encoder piping lossless PNG frames + synchronized WAV audio
      const ffmpegPath = resolveMediaBinary('ffmpeg');
      const { videoFilterArgs, videoArgs, audioArgs, containerArgs } = buildValidatedFfmpegArgs(
        settings,
        preflight.capabilities,
        preflight.effectiveEncoder,
      );

      const ffmpegArgs = [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'image2pipe',
        '-vcodec',
        'png',
        '-framerate',
        String(settings.fps),
        '-i',
        'pipe:0',
        '-i',
        audioWavPath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        ...videoFilterArgs,
        ...videoArgs,
        ...audioArgs,
        ...containerArgs,
        '-shortest',
        preflight.resolvedOutputPath,
      ];

      const ffmpegProc = spawn(ffmpegPath, ffmpegArgs, {
        stdio: ['pipe', 'ignore', 'pipe'],
        windowsHide: true,
      });
      rec.ffmpegProc = ffmpegProc;
      await updateTelemetry();

      let ffmpegStderr = '';
      ffmpegProc.stderr?.on('data', (chunk: Buffer) => {
        ffmpegStderr += chunk.toString('utf8');
        if (ffmpegStderr.length > 6000) {
          ffmpegStderr = ffmpegStderr.slice(-6000);
        }
      });

      const ffmpegExitPromise = new Promise<number | null>((resolve, reject) => {
        ffmpegProc.once('error', (err) => reject(err));
        ffmpegProc.once('close', (code) => resolve(code));
      });

      // STEP 4: Deterministic frame-by-frame capture
      const renderStartMs = Date.now();
      const encoderTag =
        preflight.effectiveEncoder === 'nvenc' ? 'NVIDIA NVENC (h264_nvenc)' : 'CPU (libx264)';
      rec.status.stageLabel = `Rendering locally (${resSpec.width}×${resSpec.height} @ ${settings.fps} fps) → ${encoderTag}...`;

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        if (rec.cancelled) return;
        if (ffmpegProc.exitCode !== null) {
          throw new Error(
            `FFmpeg exited early at frame ${frameIdx} (code ${ffmpegProc.exitCode}): ${ffmpegStderr.trim()}`,
          );
        }

        const frameTime = Math.min(meta.durationSec, trimStart + frameIdx / settings.fps);

        await cdp.send('Runtime.evaluate', {
          expression: `window.__AMBERFRAME_SET_FRAME__(${frameTime.toFixed(6)})`,
          awaitPromise: true,
          returnByValue: true,
        });

        const shot = await cdp.send('Page.captureScreenshot', {
          format: 'png',
          fromSurface: true,
        });
        const b64 = String(shot.data ?? '');
        if (!b64) {
          throw new Error(`Empty frame capture at frame ${frameIdx}.`);
        }

        const pngBuf = Buffer.from(b64, 'base64');
        await writeToStream(ffmpegProc.stdin!, pngBuf);

        const done = frameIdx + 1;
        const elapsedRenderSec = Math.max(0.05, (Date.now() - renderStartMs) / 1000);
        const fpsNow = done / elapsedRenderSec;
        const remainingFrames = totalFrames - done;

        rec.status.currentFrame = done;
        rec.status.renderFps = Math.round(fpsNow * 10) / 10;
        rec.status.percent = Math.min(95, 5 + Math.round((done / totalFrames) * 90));
        rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
        rec.status.etaSec = fpsNow > 0.05 ? Math.ceil(remainingFrames / fpsNow) : null;
      }

      rec.status.stageLabel = 'Finalizing MP4 faststart container locally...';
      rec.status.percent = 96;
      ffmpegProc.stdin?.end();

      const exitCode = await ffmpegExitPromise;
      if (rec.cancelled) return;
      if (exitCode !== 0) {
        throw new Error(
          `FFmpeg encoding failed (exit code ${exitCode}): ${ffmpegStderr.trim() || 'Unknown FFmpeg error'}`,
        );
      }

      cdp.close();
      cdp = null;
      try {
        chromeProc.kill();
      } catch {
        // Ignore
      }
      rec.chromeProc = null;
      rec.ffmpegProc = null;

      // STEP 5: Validate final MP4 with local FFprobe + decode check
      rec.status.state = 'validating';
      rec.status.stageLabel = 'Validating final MP4 streams, color tags & playability with FFprobe...';
      rec.status.percent = 98;

      const validation = await validateExportWithFfprobe(preflight.resolvedOutputPath, {
        durationSec: preflight.durationSec,
        width: resSpec.width,
        height: resSpec.height,
        fps: settings.fps,
      });

      rec.status.validation = validation;
      rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
      rec.status.etaSec = 0;
      await updateTelemetry();

      if (!validation.valid) {
        rec.status.state = 'failed';
        rec.status.stageLabel = 'Export completed but FFprobe validation reported issues.';
        rec.status.error = validation.issues.join(' ');
      } else {
        rec.status.state = 'completed';
        rec.status.percent = 100;
        rec.status.stageLabel = 'Local export complete & verified with FFprobe.';
      }
    } catch (err) {
      if (rec.cancelled) return;
      const msg = err instanceof Error ? err.message : String(err);
      rec.status.state = 'failed';
      rec.status.stageLabel = 'Local export failed.';
      rec.status.error = msg;
      rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
      rec.status.etaSec = null;
      this.cleanupJobFiles(rec, true);
    } finally {
      if (telemetryTimer) clearInterval(telemetryTimer);
      cdp?.close();
      try {
        rec.chromeProc?.kill();
      } catch {
        // Ignore
      }
      try {
        rec.ffmpegProc?.kill();
      } catch {
        // Ignore
      }
      rec.chromeProc = null;
      rec.ffmpegProc = null;
      this.cleanupJobFiles(rec, false);
    }
  }
}

export const exportJobManager = new ExportJobManager();
