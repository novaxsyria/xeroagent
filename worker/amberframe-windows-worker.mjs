#!/usr/bin/env node
// AMBERFRAME_WORKER_SIGNATURE=v2.1-rtx3060-local
/**
 * AmberFrame Local Windows RTX 3060 Render Worker & Local Export Studio (Zero-Dependency Node.js 22+ ESM)
 *
 * Executes 100% of frame rendering (GPU-accelerated local Chrome/Edge/Brave), synchronized
 * audio mixing, FFmpeg NVIDIA NVENC (h264_nvenc) encoding, live nvidia-smi GPU/NVENC
 * telemetry, and FFprobe MP4 verification directly on your local Windows PC.
 *
 * Also serves the built-in Local RTX 3060 Export Studio directly at http://127.0.0.1:47831/
 * so you can export 100% locally with zero iframe/Brave/CORS restrictions via .afpack packs.
 *
 * Security:
 * - Binds strictly to 127.0.0.1:47831 (loopback only, never exposed to LAN/Internet)
 * - Requires per-session Pairing Token (X-AmberFrame-Token) on all action & staging endpoints
 * - Enforces strict path confinement + extension allowlists on staged render files & audio
 * - Uses strict argument arrays (shell: false) for all FFmpeg/Chromium/Explorer calls
 * - Never auto-exports; starts only upon explicit confirmed: true request from Studio UI
 */

import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WORKER_VERSION = '2.1.0';
const WORKER_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.AMBERFRAME_WORKER_PORT) || 47831;
const PAIRING_TOKEN =
  process.env.AMBERFRAME_WORKER_TOKEN || crypto.randomBytes(6).toString('hex').toUpperCase();
const SAMPLE_RATE = 48_000;

const STAGE_ROOT_DIR = path.join(os.tmpdir(), 'amberframe-worker-stage');
const RENDER_APP_DIR = path.join(STAGE_ROOT_DIR, 'render-app');
const ASSET_CACHE_DIR = path.join(STAGE_ROOT_DIR, 'assets');
const BUNDLE_VERSION_FILE = path.join(STAGE_ROOT_DIR, 'bundle-version.txt');
const PACKS_META_FILE = path.join(STAGE_ROOT_DIR, 'packs-meta.json');

const ALLOWED_BUNDLE_EXTS = new Set([
  '.html', '.js', '.mjs', '.css', '.svg', '.json', '.woff2', '.png', '.webp', '.ico',
]);
const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
const MIME_BY_EXT = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

const getStagedBundleVersion = () => {
  try {
    if (!fs.existsSync(path.join(RENDER_APP_DIR, 'index.html'))) return null;
    if (!fs.existsSync(BUNDLE_VERSION_FILE)) return null;
    return fs.readFileSync(BUNDLE_VERSION_FILE, 'utf8').trim() || null;
  } catch {
    return null;
  }
};

const resolveConfinedPath = (rootDir, relPath) => {
  if (!relPath || typeof relPath !== 'string' || relPath.includes('\0')) return null;
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.split('/').some((seg) => seg === '..' || seg === '.')) return null;
  const rootResolved = path.resolve(rootDir);
  const fullPath = path.resolve(rootResolved, cleaned);
  if (fullPath !== rootResolved && !fullPath.startsWith(rootResolved + path.sep)) return null;
  return fullPath;
};

const looksLikeHtmlBuffer = (buf) => {
  if (!buf || buf.length === 0) return false;
  const head = buf.subarray(0, Math.min(256, buf.length)).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<!doctype') || head.startsWith('<html') || head.startsWith('<head') || head.startsWith('<body');
};

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const RESOLUTIONS = {
  '1080p': { id: '1080p', width: 1920, height: 1080, isUpscaled: false, label: '1080p Full HD (Native)' },
  '1440p': { id: '1440p', width: 2560, height: 1440, isUpscaled: true, label: '1440p QHD (Upscaled from 1080p)' },
  '4k': { id: '4k', width: 3840, height: 2160, isUpscaled: true, label: '4K UHD (Upscaled from 1080p)' },
};

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (
      u.protocol === 'https:' &&
      (u.hostname === 'aistudio.google.com' ||
        u.hostname.endsWith('.aistudio.google.com') ||
        u.hostname.endsWith('.run.app'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

const isAllowedStudioUrl = (rawUrl) => {
  try {
    const u = new URL(rawUrl);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
      return u.protocol === 'http:' || u.protocol === 'https:';
    }
    if (
      u.protocol === 'https:' &&
      (u.hostname === 'aistudio.google.com' ||
        u.hostname.endsWith('.aistudio.google.com') ||
        u.hostname.endsWith('.run.app'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

const safeExec = async (bin, args, timeoutMs = 8000) => {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    return { ok: true, stdout: stdout ?? '', stderr: stderr ?? '' };
  } catch (err) {
    return {
      ok: false,
      stdout: err?.stdout ?? '',
      stderr: err?.stderr ?? (err instanceof Error ? err.message : String(err)),
    };
  }
};

const resolveMediaBinary = (name) => {
  const override = name === 'ffmpeg' ? process.env.AMBERFRAME_FFMPEG_PATH : process.env.AMBERFRAME_FFPROBE_PATH;
  if (override && fs.existsSync(override)) return override;

  if (process.platform === 'win32') {
    const exe = `${name}.exe`;
    const localApp = process.env.LOCALAPPDATA ?? '';
    const userProfile = process.env.USERPROFILE ?? '';
    const candidates = [
      path.join('C:\\ffmpeg\\bin', exe),
      path.join('C:\\Program Files\\ffmpeg\\bin', exe),
      path.join('C:\\ProgramData\\chocolatey\\bin', exe),
      localApp ? path.join(localApp, 'Microsoft', 'WinGet', 'Links', exe) : '',
      userProfile ? path.join(userProfile, 'scoop', 'shims', exe) : '',
    ].filter(Boolean);
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return exe;
  }
  for (const c of [`/usr/bin/${name}`, `/usr/local/bin/${name}`, `/opt/homebrew/bin/${name}`]) {
    if (fs.existsSync(c)) return c;
  }
  return name;
};

const resolveNvidiaSmiBinary = () => {
  if (process.platform === 'win32') {
    const windir = process.env.WINDIR ?? 'C:\\Windows';
    const pf = process.env['ProgramFiles'] ?? 'C:\\Program Files';
    const candidates = [
      path.join(windir, 'System32', 'nvidia-smi.exe'),
      path.join(pf, 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return 'nvidia-smi.exe';
  }
  return 'nvidia-smi';
};

const resolveChromiumPath = () => {
  if (process.env.AMBERFRAME_CHROME_PATH && fs.existsSync(process.env.AMBERFRAME_CHROME_PATH)) {
    return process.env.AMBERFRAME_CHROME_PATH;
  }
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] ?? 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA ?? '';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localApp ? path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(pf86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      localApp ? path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') : '',
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    );
  } else {
    candidates.push(
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
      '/usr/bin/brave-browser',
    );
  }
  for (const c of candidates.filter(Boolean)) {
    if (fs.existsSync(c)) return c;
  }
  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH ?? '',
    '/ms-playwright',
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright') : '',
  ].filter(Boolean);
  for (const root of pwRoots) {
    if (!fs.existsSync(root)) continue;
    try {
      const dirs = fs.readdirSync(root).filter((d) => d.startsWith('chromium')).sort().reverse();
      for (const dir of dirs) {
        const subPaths =
          process.platform === 'win32'
            ? [
                path.join(root, dir, 'chrome-win64', 'chrome.exe'),
                path.join(root, dir, 'chrome-win', 'chrome.exe'),
                path.join(root, dir, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
              ]
            : [
                path.join(root, dir, 'chrome-linux64', 'chrome'),
                path.join(root, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
              ];
        for (const sp of subPaths) {
          if (fs.existsSync(sp)) return sp;
        }
      }
    } catch {
      // Ignore
    }
  }
  return null;
};

let prevCpu = null;
const sampleCpuPercent = () => {
  try {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const c of cpus) {
      idle += c.times.idle;
      total += c.times.user + c.times.nice + c.times.sys + c.times.irq + c.times.idle;
    }
    if (!prevCpu) {
      prevCpu = { idle, total };
      return null;
    }
    const dIdle = idle - prevCpu.idle;
    const dTotal = total - prevCpu.total;
    prevCpu = { idle, total };
    if (dTotal <= 0) return null;
    return Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
  } catch {
    return null;
  }
};

const parseSmiLine = (line) => {
  const parts = line.trim().split(',').map((s) => s.trim());
  const num = (v) => {
    if (!v || /n\/a|not supported/i.test(v)) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
  };
  return {
    gpuUtilPercent: num(parts[0]),
    nvencUtilPercent: num(parts[1]),
    gpuMemUsedMb: num(parts[2]),
    gpuMemTotalMb: num(parts[3]),
    gpuTempC: num(parts[4]),
    gpuPowerW: num(parts[5]),
  };
};

const sampleTelemetry = async (extra = {}) => {
  const cpuUtilPercent = sampleCpuPercent();
  let gpu = {
    gpuUtilPercent: null,
    nvencUtilPercent: null,
    gpuMemUsedMb: null,
    gpuMemTotalMb: null,
    gpuTempC: null,
    gpuPowerW: null,
  };
  const smi = await safeExec(
    resolveNvidiaSmiBinary(),
    [
      '--query-gpu=utilization.gpu,utilization.encoder,memory.used,memory.total,temperature.gpu,power.draw',
      '--format=csv,noheader,nounits',
    ],
    2500,
  );
  if (smi.ok && smi.stdout.trim()) {
    gpu = parseSmiLine(smi.stdout.trim().split(/\r?\n/)[0] || '');
  }
  return {
    sampledAt: Date.now(),
    hostKind: process.platform === 'win32' ? 'local-windows' : 'local-desktop',
    hostname: os.hostname(),
    platform: process.platform,
    workerPid: process.pid,
    chromiumPid: extra.chromiumPid ?? null,
    ffmpegPid: extra.ffmpegPid ?? null,
    ...gpu,
    cpuUtilPercent,
    peakGpuUtilPercent: extra.peakGpuUtilPercent ?? gpu.gpuUtilPercent,
    peakNvencUtilPercent: extra.peakNvencUtilPercent ?? gpu.nvencUtilPercent,
    chromiumGpuRenderer: extra.chromiumGpuRenderer ?? null,
    chromiumGpuAccelerated: Boolean(extra.chromiumGpuAccelerated),
  };
};

const parseNvencHelp = (helpText, hasBuild, hwReady, detail) => {
  const presets = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].filter((p) =>
    new RegExp(`\\b${p}\\b`).test(helpText),
  );
  const has = (re) => re.test(helpText);
  return {
    hasEncoderInBuild: hasBuild,
    hardwareReady: hwReady,
    supportedPresets: presets,
    supportsP7: presets.includes('p7'),
    supportsVbr: has(/\bvbr\b/) && has(/-rc\b/),
    supportsCq: has(/-cq\b/),
    supportsMultipassFullres: has(/-multipass\b/) && has(/\bfullres\b/),
    supportsMultipassQres: has(/-multipass\b/) && has(/\bqres\b/),
    supportsSpatialAq: has(/-spatial[-_]aq\b/),
    supportsAqStrength: has(/-aq[-_]strength\b/),
    supportsTemporalAq: has(/-temporal[-_]aq\b/),
    supportsRcLookahead: has(/-rc-lookahead\b/),
    supportsTuneHq: has(/-tune\b/) && has(/\bhq\b/),
    supportsHighProfile: has(/-profile\b/) && has(/\bhigh\b/),
    probeDetail: detail,
  };
};

let capsCache = null;
const probeCapabilities = async (force = false) => {
  if (!force && capsCache && Date.now() - capsCache.at < 15_000) return capsCache.val;

  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const ffprobePath = resolveMediaBinary('ffprobe');
  const smiBin = resolveNvidiaSmiBinary();
  const [ffVer, fpVer, encRes, nvRes, telemetry] = await Promise.all([
    safeExec(ffmpegPath, ['-hide_banner', '-version']),
    safeExec(ffprobePath, ['-hide_banner', '-version']),
    safeExec(ffmpegPath, ['-hide_banner', '-encoders']),
    safeExec(smiBin, ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader']),
    sampleTelemetry(),
  ]);

  const ffmpegFound = ffVer.ok;
  const ffmpegVersion = ffmpegFound
    ? (ffVer.stdout.split(/\r?\n/)[0] || '').replace(/^ffmpeg version\s+/i, '').trim()
    : 'Not found';
  const ffprobeFound = fpVer.ok;
  const hasNvencInBuild = /\bh264_nvenc\b/.test(encRes.stdout);
  const libx264Available = /\blibx264\b/.test(encRes.stdout);
  const aacAvailable = /\baac\b/.test(encRes.stdout);

  let gpuDetected = false;
  let gpuName = null;
  let gpuVramMb = null;
  let driverVersion = null;
  if (nvRes.ok && nvRes.stdout.trim()) {
    const parts = (nvRes.stdout.trim().split(/\r?\n/)[0] || '').split(',').map((s) => s.trim());
    if (parts[0]) {
      gpuDetected = true;
      gpuName = parts[0];
      const m = (parts[1] || '').match(/(\d+)/);
      gpuVramMb = m ? parseInt(m[1], 10) : null;
      driverVersion = parts[2] || null;
    }
  }

  let helpText = '';
  if (ffmpegFound && hasNvencInBuild) {
    helpText = (await safeExec(ffmpegPath, ['-hide_banner', '-h', 'encoder=h264_nvenc'])).stdout;
  }

  let nvencReady = false;
  let detail = 'No NVIDIA GPU detected on this machine.';
  if (!ffmpegFound) detail = 'FFmpeg not found on this Windows PC. Install FFmpeg and add it to PATH.';
  else if (!hasNvencInBuild) detail = 'Installed FFmpeg build does not include h264_nvenc.';
  else if (gpuDetected) {
    const test = await safeExec(
      ffmpegPath,
      [
        '-hide_banner', '-loglevel', 'error',
        '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.05:r=24',
        '-frames:v', '1', '-c:v', 'h264_nvenc', '-f', 'null', '-',
      ],
      6000,
    );
    if (test.ok) {
      nvencReady = true;
      detail = `Verified live local Windows NVENC session on ${gpuName} (${gpuVramMb ? Math.round(gpuVramMb / 1024) + ' GB VRAM' : 'CUDA ready'}).`;
    } else {
      detail = `NVIDIA GPU found (${gpuName}), but NVENC init failed: ${(test.stderr || '').split(/\r?\n/)[0]}`;
    }
  }

  const rendererPath = resolveChromiumPath();
  const defaultOutputDir =
    process.platform === 'win32'
      ? path.join(os.homedir(), 'Videos', 'AmberFrame Exports')
      : path.join(os.homedir(), 'AmberFrame Exports');

  const val = {
    hostKind: process.platform === 'win32' ? 'local-windows' : 'local-desktop',
    hostname: os.hostname(),
    osRelease: os.release(),
    workerPid: process.pid,
    cloudRenderBlocked: false,
    requiresPairingToken: true,
    platform: process.platform,
    ffmpegFound,
    ffmpegPath,
    ffmpegVersion,
    ffprobeFound,
    ffprobePath,
    gpuDetected,
    gpuName,
    gpuVramMb,
    driverVersion,
    isRtx3060Class: Boolean(gpuName && /rtx\s*30\d\d|rtx\s*40\d\d|rtx\s*50\d\d/i.test(gpuName)),
    nvenc: parseNvencHelp(helpText, hasNvencInBuild, nvencReady, detail),
    libx264Available,
    aacAvailable,
    rendererAvailable: Boolean(rendererPath),
    rendererPath,
    defaultOutputDir,
    canPickNativeFolder: true,
    canOpenNativeFolder: true,
    recommendedEncoder: nvencReady ? 'nvenc' : 'cpu',
    telemetry,
  };
  capsCache = { at: Date.now(), val };
  return val;
};

const sanitizeFilename = (raw, fallback) => {
  const base = path.basename(raw || '').trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF ]+/g, '_').replace(/^\.+/, '');
  const withExt = cleaned.toLowerCase().endsWith('.mp4') ? cleaned : `${cleaned || fallback}.mp4`;
  return withExt.slice(0, 140);
};

const resolveSafeOutputPath = (rawDir, rawName, fallback) => {
  if (!rawDir || rawDir.includes('\0') || (rawName || '').includes('\0')) {
    return { ok: false, error: 'Output path contains invalid characters.' };
  }
  const dir = path.resolve(rawDir.trim());
  const filename = sanitizeFilename(rawName, fallback);
  const filePath = path.resolve(dir, filename);
  const rel = path.relative(dir, filePath);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) {
    return { ok: false, error: 'Output filename must stay inside output folder.' };
  }
  return { ok: true, dir, filePath, filename };
};

const getFreeDiskMb = (targetDir) => {
  try {
    let p = path.resolve(targetDir);
    while (!fs.existsSync(p)) {
      const parent = path.dirname(p);
      if (parent === p) break;
      p = parent;
    }
    const st = fs.statfsSync(p);
    return Math.floor((Number(st.bavail) * Number(st.bsize)) / (1024 * 1024));
  } catch {
    return null;
  }
};

const buildFfmpegArgs = (settings, caps, effectiveEncoder) => {
  const warnings = [];
  const res = RESOLUTIONS[settings.resolution] || RESOLUTIONS['1080p'];
  const vfParts = [];
  if (res.isUpscaled) {
    vfParts.push(
      `scale=${res.width}:${res.height}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:out_color_matrix=bt709:in_range=full:out_range=tv`,
    );
  } else {
    vfParts.push('scale=in_color_matrix=bt709:out_color_matrix=bt709:in_range=full:out_range=tv');
  }
  vfParts.push('format=yuv420p');
  const videoFilterArgs = ['-vf', vfParts.join(',')];

  const videoArgs = [];
  const custom = settings.custom || {};
  const isUltra = settings.qualityPreset === 'youtube-ultra';
  const isHigh = settings.qualityPreset === 'high';
  const audioBitrateKbps = isUltra ? 320 : isHigh ? 256 : Number(custom.audioBitrateKbps || 320);

  if (effectiveEncoder === 'nvenc') {
    const desiredPreset = isUltra ? 'p7' : isHigh ? 'p6' : String(custom.nvencPreset || 'p7');
    const desiredCq = isUltra ? 16 : isHigh ? 19 : Math.max(12, Math.min(24, Number(custom.cq || 16)));
    const desiredMp = isUltra ? 'fullres' : isHigh ? 'qres' : String(custom.multipass || 'fullres');

    videoArgs.push('-c:v', 'h264_nvenc');
    if (caps.nvenc.supportedPresets.includes(desiredPreset)) {
      videoArgs.push('-preset', desiredPreset);
    } else if (caps.nvenc.supportsP7) {
      videoArgs.push('-preset', 'p7');
    } else if (caps.nvenc.supportedPresets.length > 0) {
      const best = caps.nvenc.supportedPresets[caps.nvenc.supportedPresets.length - 1];
      videoArgs.push('-preset', best);
      warnings.push(`Preset '${desiredPreset}' not in FFmpeg build; using '${best}'.`);
    } else {
      videoArgs.push('-preset', 'slow');
    }
    if (caps.nvenc.supportsTuneHq) videoArgs.push('-tune', 'hq');
    if (caps.nvenc.supportsHighProfile) videoArgs.push('-profile:v', 'high');
    if (caps.nvenc.supportsVbr) videoArgs.push('-rc', 'vbr');
    if (caps.nvenc.supportsCq) videoArgs.push('-cq', String(desiredCq));
    videoArgs.push('-b:v', '0');

    if (desiredMp === 'fullres') {
      if (caps.nvenc.supportsMultipassFullres) videoArgs.push('-multipass', 'fullres');
      else if (caps.nvenc.supportsMultipassQres) {
        videoArgs.push('-multipass', 'qres');
        warnings.push('FFmpeg build does not support fullres multipass; using qres.');
      }
    } else if (desiredMp === 'qres' && caps.nvenc.supportsMultipassQres) {
      videoArgs.push('-multipass', 'qres');
    }
    if (caps.nvenc.supportsRcLookahead) videoArgs.push('-rc-lookahead', '32');
    if (caps.nvenc.supportsSpatialAq) {
      videoArgs.push('-spatial-aq', '1');
      if (caps.nvenc.supportsAqStrength) videoArgs.push('-aq-strength', '8');
    }
  } else {
    const crf = isUltra ? 16 : isHigh ? 18 : Math.max(14, Math.min(22, Number(custom.crf || 16)));
    const cpuPreset = isUltra ? 'slow' : isHigh ? 'medium' : String(custom.cpuPreset || 'slow');
    videoArgs.push('-c:v', 'libx264', '-preset', cpuPreset, '-crf', String(crf), '-profile:v', 'high', '-tune', 'animation');
  }

  videoArgs.push(
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-color_range', 'tv',
    '-r', String(settings.fps || 24),
  );
  const audioArgs = ['-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', `${audioBitrateKbps}k`, '-ar', '48000', '-ac', '2'];
  const containerArgs = ['-movflags', '+faststart', '-f', 'mp4'];
  return { videoFilterArgs, videoArgs, audioArgs, containerArgs, warnings };
};

// Calm Cinematic mood curve matching src/audio/soundEngine.ts 1:1 (default for all episodes)
const getCalmCinematicMoodAt = (t) => {
  if (t >= 19.95 && t < 26.15) return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: 220, padGain: 0, droneGain: 0, stringGain: 0, filterHz: 240, pianoNotesHz: [], pianoSpacingSec: 99, pianoGain: 0, ambienceGain: 0 };
  if (t >= 26.15 && t < 35.0) return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: 246.94, padGain: 0.22, droneGain: 0.16, stringGain: 0.06, filterHz: 390, pianoNotesHz: [329.63, 246.94, 220], pianoSpacingSec: 4.4, pianoGain: 0.18, ambienceGain: 0 };
  if (t < 19.95) {
    const r = Math.min(1, t / 18.0);
    return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: t > 11.8 ? 233.08 : 261.63, padGain: 0.24 + r * 0.12, droneGain: 0.14 + r * 0.14, stringGain: 0.05 + r * 0.08, filterHz: 340 + r * 120, pianoNotesHz: [220, 261.63, 329.63, 293.66], pianoSpacingSec: 5.2, pianoGain: 0.17, ambienceGain: 0.36 + r * 0.22 };
  }
  if (t < 130.5) {
    if (t >= 74.0 && t < 82.0) return { droneHz: 65.41, padRootHz: 130.81, padFifthHz: 196, padAirHz: 329.63, padGain: 0.28, droneGain: 0.1, stringGain: 0.18, filterHz: 460, pianoNotesHz: [261.63, 329.63, 392, 493.88], pianoSpacingSec: 4.8, pianoGain: 0.18, ambienceGain: 0.34 };
    if (t >= 82.0) return { droneHz: 49, padRootHz: 98, padFifthHz: 146.83, padAirHz: 233.08, padGain: 0.3, droneGain: 0.22, stringGain: 0.1, filterHz: 420, pianoNotesHz: [293.66, 349.23, 233.08, 196], pianoSpacingSec: 5.6, pianoGain: 0.16, ambienceGain: 0.38 };
    return { droneHz: 58.27, padRootHz: 116.54, padFifthHz: 174.61, padAirHz: 261.63, padGain: 0.26, droneGain: 0.16, stringGain: 0.08, filterHz: 400, pianoNotesHz: [261.63, 233.08, 349.23, 293.66], pianoSpacingSec: 5.4, pianoGain: 0.16, ambienceGain: 0.36 };
  }
  if (t < 301.8) {
    const v = t >= 158.0;
    const c = t >= 267.8;
    return { droneHz: c ? 46.25 : v ? 51.91 : 55, padRootHz: c ? 92.5 : v ? 103.83 : 110, padFifthHz: c ? 138.59 : v ? 155.56 : 164.81, padAirHz: c ? 220 : v ? 246.94 : 261.63, padGain: c ? 0.32 : v ? 0.24 : 0.26, droneGain: c ? 0.26 : v ? 0.22 : 0.16, stringGain: c ? 0.14 : 0.06, filterHz: c ? 430 : v ? 320 : 370, pianoNotesHz: v ? [207.65, 246.94, 311.13] : [220, 261.63, 293.66, 329.63], pianoSpacingSec: v ? 6.8 : 5.8, pianoGain: v ? 0.14 : 0.16, ambienceGain: v ? 0.14 : 0.34 };
  }
  if (t < 433.0) {
    const s = t >= 413.0;
    return { droneHz: s ? 65.41 : 55, padRootHz: s ? 130.81 : 110, padFifthHz: s ? 196 : 164.81, padAirHz: s ? 329.63 : 246.94, padGain: s ? 0.28 : 0.34, droneGain: s ? 0.12 : 0.24, stringGain: s ? 0.22 : 0.16, filterHz: s ? 480 : 450, pianoNotesHz: s ? [261.63, 329.63, 392, 523.25] : [220, 293.66, 329.63, 392], pianoSpacingSec: s ? 4.6 : 5.2, pianoGain: 0.18, ambienceGain: s ? 0.12 : 0.28 };
  }
  if (t >= 454.2) {
    const f = Math.max(0.15, 1 - Math.max(0, t - 472) / 14);
    return { droneHz: 51.91, padRootHz: 103.83, padFifthHz: 146.83, padAirHz: 233.08, padGain: 0.24 * f, droneGain: 0.2 * f, stringGain: 0.08 * f, filterHz: 340, pianoNotesHz: [233.08, 207.65, 196], pianoSpacingSec: 6.4, pianoGain: 0.15 * f, ambienceGain: 0.12 * f };
  }
  return { droneHz: 65.41, padRootHz: 130.81, padFifthHz: 196, padAirHz: 329.63, padGain: 0.3, droneGain: 0.1, stringGain: 0.24, filterHz: 500, pianoNotesHz: [261.63, 329.63, 392, 440, 523.25], pianoSpacingSec: 4.5, pianoGain: 0.19, ambienceGain: 0.18 };
};

// Calm Historical mood curve for «الحرب العالمية الأولى» matching src/audio/soundEngine.ts 1:1
const getWwiCalmMoodAt = (t) => {
  if (t >= 4.8 && t < 13.0) return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: 220, padGain: 0, droneGain: 0, stringGain: 0, filterHz: 240, pianoNotesHz: [], pianoSpacingSec: 99, pianoGain: 0, ambienceGain: 0.07 };
  if (t >= 238.5 && t < 248.0) return { droneHz: 49, padRootHz: 98, padFifthHz: 146.83, padAirHz: 196, padGain: 0, droneGain: 0, stringGain: 0, filterHz: 230, pianoNotesHz: [], pianoSpacingSec: 99, pianoGain: 0, ambienceGain: 0.08 };
  if (t >= 328.0 && t < 350.2) return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: 220, padGain: 0, droneGain: 0, stringGain: 0, filterHz: 220, pianoNotesHz: [], pianoSpacingSec: 99, pianoGain: 0, ambienceGain: 0.05 };
  if (t < 35.0) return { droneHz: 73.42, padRootHz: 146.83, padFifthHz: 220, padAirHz: 293.66, padGain: 0.16, droneGain: 0.09, stringGain: 0.1, filterHz: 330, pianoNotesHz: [293.66, 329.63, 261.63, 220], pianoSpacingSec: 5.8, pianoGain: 0.15, ambienceGain: 0.16 };
  if (t < 86.0) return { droneHz: 65.41, padRootHz: 130.81, padFifthHz: 196, padAirHz: 329.63, padGain: 0.24, droneGain: 0.08, stringGain: 0.18, filterHz: 430, pianoNotesHz: [261.63, 293.66, 329.63, 392, 440], pianoSpacingSec: 4.8, pianoGain: 0.17, ambienceGain: 0.22 };
  if (t < 147.0) return { droneHz: 55, padRootHz: 110, padFifthHz: 164.81, padAirHz: 246.94, padGain: 0.22, droneGain: 0.15, stringGain: 0.14, filterHz: 340, pianoNotesHz: [220, 261.63, 246.94, 196], pianoSpacingSec: 6.0, pianoGain: 0.14, ambienceGain: 0.2 };
  if (t < 221.5) {
    const tr = t >= 177.0 && t < 204.0;
    return { droneHz: tr ? 49 : 58.27, padRootHz: tr ? 98 : 116.54, padFifthHz: tr ? 146.83 : 174.61, padAirHz: tr ? 220 : 261.63, padGain: 0.22, droneGain: tr ? 0.19 : 0.15, stringGain: 0.14, filterHz: tr ? 300 : 340, pianoNotesHz: tr ? [196, 233.08, 220] : [233.08, 261.63, 293.66, 220], pianoSpacingSec: 6.4, pianoGain: 0.13, ambienceGain: tr ? 0.22 : 0.24 };
  }
  if (t < 281.5) {
    const h = t >= 261.0;
    return { droneHz: h ? 51.91 : 55, padRootHz: h ? 103.83 : 110, padFifthHz: h ? 155.56 : 164.81, padAirHz: h ? 233.08 : 246.94, padGain: h ? 0.18 : 0.23, droneGain: h ? 0.12 : 0.17, stringGain: h ? 0.14 : 0.18, filterHz: h ? 310 : 350, pianoNotesHz: [220, 246.94, 261.63, 196], pianoSpacingSec: 6.6, pianoGain: 0.12, ambienceGain: h ? 0.12 : 0.2 };
  }
  if (t < 328.0) return { droneHz: 61.74, padRootHz: 123.47, padFifthHz: 185, padAirHz: 293.66, padGain: 0.2, droneGain: 0.12, stringGain: 0.16, filterHz: 360, pianoNotesHz: [293.66, 246.94, 220, 261.63], pianoSpacingSec: 5.8, pianoGain: 0.14, ambienceGain: 0.16 };
  if (t < 394.0) return { droneHz: 65.41, padRootHz: 130.81, padFifthHz: 196, padAirHz: 329.63, padGain: 0.25, droneGain: 0.09, stringGain: 0.22, filterHz: 440, pianoNotesHz: [261.63, 329.63, 392, 440], pianoSpacingSec: 5.0, pianoGain: 0.17, ambienceGain: 0.12 };
  const f = Math.max(0.18, 1 - Math.max(0, t - 416.0) / 10.0);
  return { droneHz: 65.41, padRootHz: 130.81, padFifthHz: 196, padAirHz: 293.66, padGain: 0.22 * f, droneGain: 0.08 * f, stringGain: 0.18 * f, filterHz: 390, pianoNotesHz: [329.63, 293.66, 261.63, 220], pianoSpacingSec: 5.4, pianoGain: 0.16 * f, ambienceGain: 0.1 * f };
};

// Legacy Amber Noir mood curve (A/B fallback only)
const getNoirMoodAt = (t) => {
  if (t >= 19.95 && t < 26.15) return { rootHz: 55, fifthHz: 82.41, colorHz: 110, padGain: 0, pulseBpm: 0, pulseGain: 0, filterHz: 240, ambienceGain: 0 };
  if (t >= 26.15 && t < 35.0) return { rootHz: 55, fifthHz: 82.41, colorHz: 130.81, padGain: 0.42, pulseBpm: 80, pulseGain: 0.72, filterHz: 620, ambienceGain: 0 };
  if (t < 19.95) {
    const u = Math.min(1, t / 18.0);
    return { rootHz: 55, fifthHz: 82.41, colorHz: t > 11.8 ? 116.54 : 130.81, padGain: 0.48 + u * 0.34, pulseBpm: t > 8.5 ? 104 : 68, pulseGain: 0.16 + u * 0.42, filterHz: 560 + u * 540, ambienceGain: 0.42 + u * 0.44 };
  }
  if (t < 130.5) {
    const f = t >= 82.0;
    const r = t >= 74.0 && t < 82.0;
    return { rootHz: f ? 49 : r ? 65.41 : 58.27, fifthHz: f ? 73.42 : r ? 98 : 87.31, colorHz: f ? 116.54 : r ? 164.81 : 138.59, padGain: f ? 0.8 : r ? 0.52 : 0.62, pulseBpm: f ? 116 : r ? 0 : 94, pulseGain: f ? 0.48 : r ? 0 : 0.28, filterHz: f ? 980 : r ? 760 : 720, ambienceGain: f ? 0.56 : 0.46 };
  }
  if (t < 301.8) {
    const v = t >= 158.0;
    const c = t >= 267.8;
    return { rootHz: c ? 46.25 : v ? 51.91 : 55, fifthHz: c ? 69.3 : v ? 77.78 : 82.41, colorHz: c ? 110 : v ? 123.47 : 130.81, padGain: c ? 0.85 : 0.64, pulseBpm: c ? 124 : v ? 62 : 96, pulseGain: c ? 0.55 : v ? 0.22 : 0.34, filterHz: c ? 1020 : 620, ambienceGain: v ? 0.18 : 0.42 };
  }
  if (t < 433.0) {
    const s = t >= 413.0;
    return { rootHz: s ? 65.41 : 55, fifthHz: s ? 98 : 82.41, colorHz: s ? 164.81 : 123.47, padGain: s ? 0.56 : 0.88, pulseBpm: s ? 0 : 128, pulseGain: s ? 0 : 0.56, filterHz: s ? 820 : 1140, ambienceGain: s ? 0.14 : 0.38 };
  }
  const tw = t >= 454.2;
  return { rootHz: tw ? 51.91 : 65.41, fifthHz: tw ? 73.42 : 98, colorHz: tw ? 116.54 : 164.81, padGain: tw ? 0.78 : 0.66, pulseBpm: tw ? 84 : 0, pulseGain: tw ? 0.52 : 0, filterHz: tw ? 780 : 920, ambienceGain: tw ? 0.16 : 0.24 };
};

const fetchAssetToLocalFile = async (studioBaseUrl, assetRelPath, tempDir) => {
  const cleanRel = String(assetRelPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const stagedPath = resolveConfinedPath(ASSET_CACHE_DIR, cleanRel);
  if (stagedPath && fs.existsSync(stagedPath) && fs.statSync(stagedPath).size > 0) {
    return stagedPath;
  }

  const localRepoPath = resolveConfinedPath(path.join(process.cwd(), 'public'), cleanRel);
  if (localRepoPath && fs.existsSync(localRepoPath) && fs.statSync(localRepoPath).size > 0) {
    return localRepoPath;
  }

  if (!studioBaseUrl || !isAllowedStudioUrl(studioBaseUrl)) {
    throw new Error(`Audio asset '${cleanRel}' is not staged locally and studioBaseUrl is unavailable.`);
  }
  const url = `${studioBaseUrl.replace(/\/+$/, '')}/${cleanRel}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch episode audio asset '${cleanRel}' (HTTP ${res.status}).`);
  }
  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  const arr = Buffer.from(await res.arrayBuffer());
  if (contentType.includes('text/html') || looksLikeHtmlBuffer(arr)) {
    throw new Error(
      `Studio URL returned an HTML login/fallback page instead of audio '${cleanRel}'. Re-confirm export from AmberFrame Studio so the browser stages audio directly to the Local Windows Worker.`,
    );
  }
  const outPath = path.join(tempDir, path.basename(cleanRel));
  fs.writeFileSync(outPath, arr);
  return outPath;
};

const decodeToFloat = async (ffmpegPath, inputPath, startSec = 0, durationSec = 0) => {
  const args = ['-hide_banner', '-loglevel', 'error'];
  if (startSec > 0) args.push('-ss', startSec.toFixed(4));
  args.push('-i', inputPath);
  if (durationSec > 0) args.push('-t', durationSec.toFixed(4));
  args.push('-ar', String(SAMPLE_RATE), '-ac', '2', '-f', 'f32le', 'pipe:1');
  const { stdout } = await execFileAsync(ffmpegPath, args, {
    encoding: 'buffer',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  const frameCount = Math.floor(buf.byteLength / 8);
  const left = new Float32Array(frameCount);
  const right = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    left[i] = buf.readFloatLE(i * 8);
    right[i] = buf.readFloatLE(i * 8 + 4);
  }
  return { left, right };
};

const writeStereoWav = (filePath, left, right) => {
  const n = left.length;
  const dataSize = n * 4;
  const buf = Buffer.allocUnsafe(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), o);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), o + 2);
    o += 4;
  }
  fs.writeFileSync(filePath, buf);
};

const renderLocalSyncedAudio = async (ffmpegPath, manifest, settings, studioBaseUrl, tempDir, outWavPath) => {
  const trimStart = Math.max(0, Number(settings.trimStartSec || 0));
  const soundtrackMode = settings.soundtrackMode === 'legacy-noir' ? 'legacy-noir' : 'calm-cinematic';
  const durationSec =
    settings.trimDurationSec && settings.trimDurationSec > 0
      ? Math.min(settings.trimDurationSec, Math.max(0.5, manifest.durationSec - trimStart))
      : Math.max(0.5, manifest.durationSec - trimStart);

  const numFrames = Math.max(1, Math.round(durationSec * SAMPLE_RATE));
  const mixL = new Float32Array(numFrames);
  const mixR = new Float32Array(numFrames);

  const voiceRel =
    settings.voiceMode === 'voiced' && manifest.voicedAudioAsset
      ? manifest.voicedAudioAsset
      : manifest.originalVoiceAsset;
  const voiceFile = await fetchAssetToLocalFile(studioBaseUrl, voiceRel, tempDir);
  const vo = await decodeToFloat(ffmpegPath, voiceFile, trimStart, durationSec);

  const voGain = Math.max(0, Math.min(1.5, Number(settings.voVolume ?? 1)));
  const sfxVol = Math.max(0, Math.min(1, Number(settings.sfxVolume ?? 0.14)));
  const musicVol = Math.max(0, Math.min(1, Number(settings.musicVolume ?? 0.14)));
  const sfxMaster = sfxVol * 1.45;
  const musicMaster = musicVol * (soundtrackMode === 'calm-cinematic' ? 0.62 : 1.35);

  for (let i = 0; i < Math.min(numFrames, vo.left.length); i++) {
    mixL[i] += vo.left[i] * voGain;
    mixR[i] += vo.right[i] * voGain;
  }

  // RMS speech ducking envelope matching Live Preview
  const musicDuck = new Float32Array(numFrames);
  const ambDuck = new Float32Array(numFrames);
  const duckDepth = soundtrackMode === 'calm-cinematic' ? 0.56 : 0.44;
  let smoothedRms = 0;
  let curM = 1.0;
  let curA = 1.0;
  for (let start = 0; start < numFrames; start += 256) {
    const end = Math.min(numFrames, start + 256);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const m = i < vo.left.length ? 0.5 * (vo.left[i] + vo.right[i]) : 0;
      sumSq += m * m;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    smoothedRms += (rms - smoothedRms) * (rms > smoothedRms ? 0.22 : 0.05);
    const sp = Math.min(1, Math.max(0, (smoothedRms - 0.015) / 0.065));
    const tM = 1.0 - sp * duckDepth;
    const tA = 1.0 - sp * 0.25;
    for (let i = start; i < end; i++) {
      curM += (tM - curM) * 0.0014;
      curA += (tA - curA) * 0.0012;
      musicDuck[i] = curM;
      ambDuck[i] = curA;
    }
  }

  if (manifest.audioMode === 'stem-tracks') {
    if (manifest.sfxStemAsset && sfxVol > 0.001) {
      const f = await fetchAssetToLocalFile(studioBaseUrl, manifest.sfxStemAsset, tempDir);
      const sfx = await decodeToFloat(ffmpegPath, f, trimStart, durationSec);
      const g = Math.min(1.2, sfxVol * 1.35);
      for (let i = 0; i < Math.min(numFrames, sfx.left.length); i++) {
        mixL[i] += sfx.left[i] * g;
        mixR[i] += sfx.right[i] * g;
      }
    }
    if (manifest.musicStemAsset && musicVol > 0.001) {
      const f = await fetchAssetToLocalFile(studioBaseUrl, manifest.musicStemAsset, tempDir);
      const mus = await decodeToFloat(ffmpegPath, f, trimStart, durationSec);
      const g = Math.min(1.2, musicVol * 1.05);
      for (let i = 0; i < Math.min(numFrames, mus.left.length); i++) {
        mixL[i] += mus.left[i] * g * musicDuck[i];
        mixR[i] += mus.right[i] * g * musicDuck[i];
      }
    }
  } else {
    const isWwi = manifest.id === 'wwi-homecoming';
    const calmResolver = isWwi ? getWwiCalmMoodAt : getCalmCinematicMoodAt;
    if (musicVol > 0.001) {
      const twoPi = Math.PI * 2;
      const dt = 1 / SAMPLE_RATE;
      if (soundtrackMode === 'calm-cinematic' || isWwi) {
        let pDrone = 0, pRoot = 0, pFifth = 0, pAir = 0, pStr = 0, pLfo = 0, lpL = 0, lpR = 0;
        let sDroneG = 0, sPadG = 0, sStrG = 0, sDroneHz = 55, sRootHz = 110, sFifthHz = 164.81, sAirHz = 261.63, sFilt = 380;
        const voices = Array.from({ length: 4 }, () => ({ active: false, age: 99, freq: 220, gain: 0, p1: 0, p2: 0, lp: 0 }));
        let nextV = 0, lastSlot = -1;
        for (let i = 0; i < numFrames; i++) {
          const t = trimStart + i * dt;
          const mood = calmResolver(t);
          const freeze = !isWwi && t >= 19.95 && t < 20.6;
          const ga = freeze ? 0.0014 : 0.000018;
          sDroneG += (mood.droneGain - sDroneG) * ga;
          sPadG += (mood.padGain - sPadG) * ga;
          sStrG += (mood.stringGain - sStrG) * (ga * 0.85);
          sDroneHz += (mood.droneHz - sDroneHz) * 0.000025;
          sRootHz += (mood.padRootHz - sRootHz) * 0.000025;
          sFifthHz += (mood.padFifthHz - sFifthHz) * 0.000025;
          sAirHz += (mood.padAirHz - sAirHz) * 0.000025;
          sFilt += (mood.filterHz - sFilt) * ga;

          pDrone = (pDrone + twoPi * sDroneHz * dt) % twoPi;
          pRoot = (pRoot + twoPi * sRootHz * dt) % twoPi;
          pFifth = (pFifth + twoPi * sFifthHz * dt) % twoPi;
          pAir = (pAir + twoPi * sAirHz * dt) % twoPi;
          pStr = (pStr + twoPi * (sFifthHz * 1.0015) * dt) % twoPi;
          pLfo = (pLfo + twoPi * 0.085 * dt) % twoPi;

          const breath = 0.88 + 0.12 * Math.sin(pLfo);
          const fn = pFifth / twoPi;
          const triF = 1 - 4 * Math.abs(Math.round(fn - 0.25) - (fn - 0.25));
          const sn = pStr / twoPi;
          const triS = 1 - 4 * Math.abs(Math.round(sn - 0.25) - (sn - 0.25));
          const drone = Math.sin(pDrone) * sDroneG;
          const padL = (Math.sin(pRoot) * 0.52 + triF * 0.18 + Math.sin(pAir) * 0.14) * sPadG * breath;
          const padR = (Math.sin(pRoot + 0.12) * 0.52 + triF * 0.18 + Math.sin(pAir + 0.22) * 0.14) * sPadG * breath;
          const rc = 1 / (twoPi * Math.max(180, Math.min(800, sFilt)));
          const a = dt / (rc + dt);
          lpL += (drone + padL + triS * sStrG * 0.65 - lpL) * a;
          lpR += (drone + padR + Math.sin(pStr) * sStrG * 0.65 - lpR) * a;

          if (mood.pianoNotesHz.length > 0 && mood.pianoGain > 0.01) {
            const slot = Math.floor(t / mood.pianoSpacingSec);
            if (slot !== lastSlot) {
              lastSlot = slot;
              if (slot % 5 !== 4) {
                const v = voices[nextV];
                nextV = (nextV + 1) % voices.length;
                v.active = true;
                v.age = 0;
                v.freq = mood.pianoNotesHz[(slot * 3 + 1) % mood.pianoNotesHz.length];
                v.gain = mood.pianoGain;
                v.p1 = 0;
                v.p2 = 0;
                v.lp = 0;
              }
            }
          }
          let pL = 0, pR = 0;
          for (let k = 0; k < voices.length; k++) {
            const v = voices[k];
            if (!v.active) continue;
            if (v.age > 3.25) { v.active = false; continue; }
            v.p1 = (v.p1 + twoPi * v.freq * dt) % twoPi;
            v.p2 = (v.p2 + twoPi * v.freq * 2 * dt) % twoPi;
            const env = v.age < 0.048 ? v.age / 0.048 : Math.exp(-(v.age - 0.048) / 0.92);
            const raw = (Math.sin(v.p1) + Math.sin(v.p2) * 0.16) * env * v.gain;
            const pa = dt / (1 / (twoPi * Math.min(920, v.freq * 2.4)) + dt);
            v.lp += (raw - v.lp) * pa;
            const pan = k % 2 === 0 ? 0.92 : 1.08;
            pL += v.lp * pan;
            pR += v.lp * (2 - pan);
            v.age += dt;
          }
          const g = musicMaster * musicDuck[i];
          mixL[i] += (lpL + pL) * g;
          mixR[i] += (lpR + pR) * g;
        }
      } else {
        let pR = 0, pF = 0, pC = 0, lpL = 0, lpR = 0, sPad = 0, sR = 55, sF = 82.41, sC = 130.81, sFilt = 640;
        let lastPulse = -99, pAge = 99, pAmp = 0, pFreq = 82.5, pPhase = 0;
        for (let i = 0; i < numFrames; i++) {
          const t = trimStart + i * dt;
          const mood = getNoirMoodAt(t);
          const freeze = t >= 19.95 && t < 20.6;
          sPad += (mood.padGain - sPad) * (freeze ? 0.0015 : 0.00018);
          sR += (mood.rootHz - sR) * 0.00015;
          sF += (mood.fifthHz - sF) * 0.00015;
          sC += (mood.colorHz - sC) * 0.00015;
          sFilt += (mood.filterHz - sFilt) * 0.00015;

          pR = (pR + twoPi * sR * dt) % twoPi;
          pF = (pF + twoPi * sF * dt) % twoPi;
          pC = (pC + twoPi * sC * dt) % twoPi;

          const oR = Math.sin(pR) * 0.46;
          const fn = pF / twoPi;
          const oF = (1 - 4 * Math.abs(Math.round(fn - 0.25) - (fn - 0.25))) * 0.24;
          const oC = (pC / Math.PI - 1) * 0.11;
          const raw = oR + oF + oC;
          const rc = 1 / (twoPi * Math.max(120, Math.min(3500, sFilt)));
          const a = dt / (rc + dt);
          lpL += (raw - lpL) * a;
          lpR += (raw * 0.98 + oF * 0.04 - lpR) * a;

          let pSamp = 0;
          if (mood.pulseBpm > 0 && mood.pulseGain > 0.01 && t - lastPulse >= 60 / mood.pulseBpm) {
            lastPulse = t;
            pAge = 0;
            pAmp = mood.pulseGain * 0.52;
            pFreq = mood.rootHz * 1.5;
            pPhase = 0;
          }
          if (pAge < 0.24) {
            const f = pFreq * Math.pow(0.55, Math.min(1, pAge / 0.19));
            pPhase += twoPi * Math.max(32, f) * dt;
            const env = pAge < 0.018 ? pAge / 0.018 : Math.exp(-(pAge - 0.018) / 0.055);
            pSamp = Math.sin(pPhase) * pAmp * env;
            pAge += dt;
          }
          const g = musicMaster * musicDuck[i] * sPad;
          mixL[i] += (lpL + pSamp) * g;
          mixR[i] += (lpR + pSamp) * g;
        }
      }
    }

    if (sfxVol > 0.001) {
      const tryLoad = async (rel) => {
        try {
          const f = await fetchAssetToLocalFile(studioBaseUrl, rel, tempDir);
          return await decodeToFloat(ffmpegPath, f);
        } catch {
          return null;
        }
      };
      const [roomBuf, murmurBuf] = await Promise.all([
        tryLoad('/assets/sfx/room_tone-e711a45f.mp3'),
        tryLoad('/assets/sfx/class_murmur-9d579e51.mp3'),
      ]);
      if (roomBuf || murmurBuf) {
        let sAmb = 0;
        const dt = 1 / SAMPLE_RATE;
        for (let i = 0; i < numFrames; i++) {
          const t = trimStart + i * dt;
          const targetAmb =
            soundtrackMode === 'calm-cinematic' || isWwi
              ? calmResolver(t).ambienceGain
              : getNoirMoodAt(t).ambienceGain;
          sAmb += (targetAmb - sAmb) * (!isWwi && t >= 19.95 && t < 20.6 ? 0.0015 : 0.00018);
          if (sAmb > 0.0005) {
            const g = sfxMaster * ambDuck[i] * sAmb;
            if (roomBuf && roomBuf.left.length > 0) {
              const ri = i % roomBuf.left.length;
              mixL[i] += roomBuf.left[ri] * g;
              mixR[i] += roomBuf.right[ri] * g;
            }
            if (murmurBuf && murmurBuf.left.length > 0) {
              const mi = i % murmurBuf.left.length;
              mixL[i] += murmurBuf.left[mi] * g * 0.34;
              mixR[i] += murmurBuf.right[mi] * g * 0.34;
            }
          }
        }
      }

      const cues = (manifest.sfxCues || []).filter(
        (c) => c.at >= trimStart - 0.05 && c.at < trimStart + durationSec,
      );
      const uniqueClips = Array.from(new Set(cues.map((c) => c.clip)));
      const cache = new Map();
      await Promise.all(
        uniqueClips.map(async (clip) => {
          const b = await tryLoad(`/assets/sfx/${clip}`);
          if (b) cache.set(clip, b);
        }),
      );
      for (const cue of cues) {
        const buf = cache.get(cue.clip);
        if (!buf || buf.left.length === 0) continue;
        const startF = Math.max(0, Math.round((cue.at - trimStart) * SAMPLE_RATE));
        const rate = cue.rate || 1;
        const gain = (cue.gain ?? 1) * sfxMaster;
        const outLen = Math.floor(buf.left.length / rate);
        for (let k = 0; k < outLen; k++) {
          const dst = startF + k;
          if (dst >= numFrames) break;
          const sp = k * rate;
          const s0 = Math.floor(sp);
          const frac = sp - s0;
          const s1 = Math.min(buf.left.length - 1, s0 + 1);
          mixL[dst] += (buf.left[s0] * (1 - frac) + buf.left[s1] * frac) * gain;
          mixR[dst] += (buf.right[s0] * (1 - frac) + buf.right[s1] * frac) * gain;
        }
      }
    }
  }

  for (let i = 0; i < numFrames; i++) {
    if (Math.abs(mixL[i]) > 0.94) mixL[i] = Math.sign(mixL[i]) * (0.94 + 0.04 * Math.tanh((Math.abs(mixL[i]) - 0.94) * 10));
    if (Math.abs(mixR[i]) > 0.94) mixR[i] = Math.sign(mixR[i]) * (0.94 + 0.04 * Math.tanh((Math.abs(mixR[i]) - 0.94) * 10));
  }
  writeStereoWav(outWavPath, mixL, mixR);
};

class MinimalCdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || 'CDP error'));
          else p.resolve(msg.result || {});
        }
      } catch {
        // Ignore
      }
    });
    ws.addEventListener('close', () => {
      for (const [, p] of this.pending) p.reject(new Error('CDP closed'));
      this.pending.clear();
    });
  }
  static connect(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const t = setTimeout(() => { ws.close(); reject(new Error('CDP connect timeout')); }, 10_000);
      ws.addEventListener('open', () => { clearTimeout(t); resolve(new MinimalCdp(ws)); });
      ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('CDP connect failed')); });
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const writeStream = (stream, buf) =>
  new Promise((resolve, reject) => {
    const onErr = (e) => reject(e);
    stream.once('error', onErr);
    const ok = stream.write(buf, () => { stream.off('error', onErr); if (ok) resolve(); });
    if (!ok) stream.once('drain', () => { stream.off('error', onErr); resolve(); });
  });

const launchGpuChromium = async (chromePath, profileDir) => {
  const isShell = path.basename(chromePath).toLowerCase().includes('headless-shell');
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
      : ['--enable-gpu-rasterization', '--enable-accelerated-2d-canvas', '--ignore-gpu-blocklist'];

  const args = [
    ...(isShell ? [] : ['--headless=new']),
    ...gpuArgs,
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1920,1080',
    '--force-device-scale-factor=1',
    ...(process.platform !== 'win32' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank',
  ];

  const proc = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const port = await new Promise((resolve, reject) => {
    let errBuf = '';
    const timer = setTimeout(() => { proc.kill(); reject(new Error('Chromium CDP timeout')); }, 15_000);
    proc.stderr?.on('data', (c) => {
      errBuf += c.toString('utf8');
      const m = errBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) { clearTimeout(timer); resolve(parseInt(m[1], 10)); }
    });
    proc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chromium exited (${code}): ${errBuf.slice(-300)}`)); });
  });

  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return { proc, wsUrl: page.webSocketDebuggerUrl };
      }
    } catch {}
    await sleep(100);
  }
  proc.kill();
  throw new Error('Could not find Chromium page target');
};

const validateWithFfprobe = async (filePath, expected) => {
  const ffprobePath = resolveMediaBinary('ffprobe');
  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const issues = [];
  if (!fs.existsSync(filePath)) {
    return { valid: false, filePath, fileSizeBytes: 0, durationSec: 0, durationDeltaSec: expected.durationSec, videoCodec: 'missing', width: 0, height: 0, fps: '0', pixFmt: 'unknown', colorSpace: 'unknown', colorPrimaries: 'unknown', colorTransfer: 'unknown', videoBitrateKbps: null, audioCodec: 'missing', audioSampleRate: 0, audioChannels: 0, audioBitrateKbps: null, hasFaststart: false, decodableVerified: false, issues: ['Output MP4 missing.'] };
  }
  const stat = fs.statSync(filePath);
  const probe = await safeExec(ffprobePath, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath], 10_000);
  if (!probe.ok) return { valid: false, filePath, fileSizeBytes: stat.size, durationSec: 0, durationDeltaSec: expected.durationSec, videoCodec: 'error', width: 0, height: 0, fps: '0', pixFmt: 'unknown', colorSpace: 'unknown', colorPrimaries: 'unknown', colorTransfer: 'unknown', videoBitrateKbps: null, audioCodec: 'error', audioSampleRate: 0, audioChannels: 0, audioBitrateKbps: null, hasFaststart: false, decodableVerified: false, issues: [probe.stderr.trim()] };

  const parsed = JSON.parse(probe.stdout);
  const v = (parsed.streams || []).find((s) => s.codec_type === 'video');
  const a = (parsed.streams || []).find((s) => s.codec_type === 'audio');
  const durationSec = parseFloat(parsed.format?.duration || '0') || 0;
  const durationDeltaSec = Math.abs(durationSec - expected.durationSec);
  if (!v) issues.push('Missing video stream.');
  if (!a) issues.push('Missing audio stream.');
  if (v && (v.width !== expected.width || v.height !== expected.height)) issues.push(`Resolution mismatch: ${v.width}x${v.height}`);
  if (v && v.pix_fmt !== 'yuv420p') issues.push(`Pixel format ${v.pix_fmt} !== yuv420p`);
  if (durationDeltaSec > 0.4) issues.push(`Duration drift ${durationDeltaSec.toFixed(2)}s`);
  if (a && parseInt(a.sample_rate || '0', 10) !== 48000) issues.push(`Audio rate ${a.sample_rate}Hz !== 48000Hz`);

  let hasFaststart = false;
  try {
    const fd = fs.openSync(filePath, 'r');
    const b = Buffer.alloc(Math.min(stat.size, 262_144));
    fs.readSync(fd, b, 0, b.length, 0);
    fs.closeSync(fd);
    const moov = b.indexOf('moov');
    const mdat = b.indexOf('mdat');
    hasFaststart = moov !== -1 && (mdat === -1 || moov < mdat);
  } catch {}
  if (!hasFaststart) issues.push('Missing MP4 faststart moov atom.');

  const dec = await safeExec(ffmpegPath, ['-v', 'error', '-i', filePath, '-t', '2', '-f', 'null', '-'], 10_000);
  const decodableVerified = dec.ok && dec.stderr.trim().length === 0;
  if (!decodableVerified) issues.push(`Decode error: ${dec.stderr.trim()}`);

  return {
    valid: issues.length === 0,
    filePath,
    fileSizeBytes: stat.size,
    durationSec,
    durationDeltaSec,
    videoCodec: v?.codec_name || 'none',
    width: v?.width || 0,
    height: v?.height || 0,
    fps: v?.avg_frame_rate || v?.r_frame_rate || '0',
    pixFmt: v?.pix_fmt || 'unknown',
    colorSpace: v?.color_space || 'unspecified',
    colorPrimaries: v?.color_primaries || 'unspecified',
    colorTransfer: v?.color_transfer || 'unspecified',
    videoBitrateKbps: v?.bit_rate ? Math.round(parseInt(v.bit_rate, 10) / 1000) : null,
    audioCodec: a?.codec_name || 'none',
    audioSampleRate: parseInt(a?.sample_rate || '0', 10) || 0,
    audioChannels: a?.channels || 0,
    audioBitrateKbps: a?.bit_rate ? Math.round(parseInt(a.bit_rate, 10) / 1000) : null,
    hasFaststart,
    decodableVerified,
    issues,
  };
};

const jobs = new Map();
const verifiedOutputDirs = new Set();

const fetchEpisodeManifest = async (studioBaseUrl, episodeId) => {
  const r = await fetch(`${studioBaseUrl.replace(/\/+$/, '')}/api/export/episode-manifest/${encodeURIComponent(episodeId)}`);
  if (!r.ok) {
    throw new Error(`Studio server could not provide manifest for episode '${episodeId}' (HTTP ${r.status}).`);
  }
  const ct = String(r.headers.get('content-type') || '').toLowerCase();
  const text = await r.text();
  if (ct.includes('text/html') || text.trimStart().startsWith('<')) {
    throw new Error(
      `Studio server returned HTML instead of episode manifest JSON (cloud auth gate). Update your Export Studio tab and click "Run Local PC Preflight" so the browser passes the manifest directly.`,
    );
  }
  return JSON.parse(text);
};

const isValidManifestObject = (m) =>
  Boolean(m && typeof m === 'object' && typeof m.id === 'string' && typeof m.durationSec === 'number' && m.durationSec > 0 && typeof m.originalVoiceAsset === 'string');

const checkDirectoryWritable = (targetDir) => {
  try {
    let dirToCheck = path.resolve(targetDir);
    if (!fs.existsSync(dirToCheck)) {
      fs.mkdirSync(dirToCheck, { recursive: true });
    }
    const probeFile = path.join(dirToCheck, `.amberframe_write_test_${process.pid}_${Date.now()}.tmp`);
    fs.writeFileSync(probeFile, 'ok');
    fs.unlinkSync(probeFile);
    return { writable: true, error: null };
  } catch (err) {
    return {
      writable: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
};

const loadedPacks = new Map();
const installedPackFiles = new Map(); // filepath -> mtimeMs

const loadPersistedPacksMeta = () => {
  try {
    if (!fs.existsSync(PACKS_META_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(PACKS_META_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item.episodeId === 'string' && isValidManifestObject(item.manifest)) {
          loadedPacks.set(item.episodeId, item);
        }
      }
    }
  } catch {
    // Ignore stale metadata
  }
};

const savePersistedPacksMeta = () => {
  try {
    fs.mkdirSync(STAGE_ROOT_DIR, { recursive: true });
    fs.writeFileSync(PACKS_META_FILE, JSON.stringify(Array.from(loadedPacks.values())), 'utf8');
  } catch {
    // Non-fatal
  }
};

const parseAndInstallAfpack = (buf, sourceName) => {
  if (!Buffer.isBuffer(buf) || buf.byteLength < 12) {
    throw new Error('Invalid .afpack file (too small).');
  }
  const magic = buf.subarray(0, 6).toString('ascii');
  if (magic !== 'AFPK1\n') {
    throw new Error('Invalid .afpack file signature (expected AFPK1).');
  }
  const headerLen = buf.readUInt32BE(6);
  if (headerLen <= 2 || 10 + headerLen > buf.byteLength) {
    throw new Error('Corrupt .afpack header length.');
  }
  const header = JSON.parse(buf.subarray(10, 10 + headerLen).toString('utf8'));
  if (!header || header.format !== 'AFPK1' || !isValidManifestObject(header.manifest)) {
    throw new Error('Corrupt .afpack header or missing episode manifest.');
  }
  const bundleFiles = Array.isArray(header.bundleFiles) ? header.bundleFiles : [];
  const audioAssets = Array.isArray(header.audioAssets) ? header.audioAssets : [];
  if (bundleFiles.length === 0) {
    throw new Error('.afpack is missing compiled render stage files.');
  }

  let offset = 10 + headerLen;
  fs.mkdirSync(STAGE_ROOT_DIR, { recursive: true });
  const nextDir = path.join(STAGE_ROOT_DIR, `render-app-afpk-${Date.now()}`);
  fs.mkdirSync(nextDir, { recursive: true });

  let totalBundleBytes = 0;
  let hasIndexHtml = false;
  try {
    for (const entry of bundleFiles) {
      const byteLen = Number(entry?.byteLength || 0);
      if (!entry || typeof entry.path !== 'string' || byteLen < 0 || offset + byteLen > buf.byteLength) {
        throw new Error('Truncated bundle entry inside .afpack.');
      }
      const ext = path.extname(entry.path).toLowerCase();
      if (!ALLOWED_BUNDLE_EXTS.has(ext)) {
        throw new Error(`Disallowed bundle file extension in .afpack: ${ext}`);
      }
      const outPath = resolveConfinedPath(nextDir, entry.path);
      if (!outPath) throw new Error(`Invalid bundle path in .afpack: ${entry.path}`);
      const slice = buf.subarray(offset, offset + byteLen);
      offset += byteLen;
      totalBundleBytes += slice.byteLength;
      if (totalBundleBytes > 25 * 1024 * 1024) throw new Error('.afpack render bundle exceeds 25 MB safety cap.');
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, slice);
      if (entry.path.replace(/^\/+/, '') === 'index.html') hasIndexHtml = true;
    }
    if (!hasIndexHtml) throw new Error('.afpack render bundle missing index.html.');

    const installedAssets = [];
    for (const entry of audioAssets) {
      const byteLen = Number(entry?.byteLength || 0);
      if (!entry || typeof entry.path !== 'string' || byteLen <= 0 || offset + byteLen > buf.byteLength) {
        throw new Error('Truncated audio entry inside .afpack.');
      }
      const cleanRel = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
      const ext = path.extname(cleanRel).toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(ext)) {
        throw new Error(`Disallowed audio extension in .afpack: ${ext}`);
      }
      const outPath = resolveConfinedPath(ASSET_CACHE_DIR, cleanRel);
      if (!outPath) throw new Error(`Invalid audio path in .afpack: ${entry.path}`);
      const slice = buf.subarray(offset, offset + byteLen);
      offset += byteLen;
      if (looksLikeHtmlBuffer(slice)) {
        throw new Error(`Refused corrupt HTML audio entry inside .afpack: ${cleanRel}`);
      }
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, slice);
      installedAssets.push('/' + cleanRel);
    }

    if (fs.existsSync(RENDER_APP_DIR)) {
      fs.rmSync(RENDER_APP_DIR, { recursive: true, force: true });
    }
    fs.renameSync(nextDir, RENDER_APP_DIR);
    const ver = String(header.bundleVersion || `afpk-${Date.now()}`);
    fs.writeFileSync(BUNDLE_VERSION_FILE, ver, 'utf8');

    const packInfo = {
      episodeId: header.manifest.id,
      title: header.manifest.title,
      durationSec: header.manifest.durationSec,
      nativeFps: header.manifest.nativeFps || 24,
      voiceModeIncluded: header.voiceModeIncluded || 'voiced',
      bundleVersion: ver,
      sourceName,
      loadedAt: Date.now(),
      audioCount: installedAssets.length,
      manifest: header.manifest,
      defaultSettings: header.defaultSettings || null,
      characterOverrides: header.characterOverrides || null,
    };
    loadedPacks.set(packInfo.episodeId, packInfo);
    savePersistedPacksMeta();
    console.log(
      `[Pack] Loaded ${sourceName} -> episode=${packInfo.episodeId} (${bundleFiles.length} app files, ${installedAssets.length} audio assets)`,
    );
    return packInfo;
  } catch (err) {
    try { fs.rmSync(nextDir, { recursive: true, force: true }); } catch {}
    throw err;
  }
};

const scanLocalPacksInWorkerDir = () => {
  const dirs = Array.from(new Set([WORKER_DIR, process.cwd()]));
  const discovered = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    const candidates = [];
    for (const entry of entries) {
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      if (!entry.name.toLowerCase().endsWith('.afpack')) continue;
      const full = path.join(dir, entry.name);
      if (path.dirname(path.resolve(full)) !== path.resolve(dir)) continue;
      try {
        const st = fs.statSync(full);
        if (st.size > 12 && st.size <= 80 * 1024 * 1024) {
          candidates.push({ full, name: entry.name, mtimeMs: st.mtimeMs });
        }
      } catch {}
    }
    // Load oldest -> newest so the most recently downloaded copy wins
    candidates.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const c of candidates) {
      discovered.push(c.name);
      if (installedPackFiles.get(c.full) === c.mtimeMs) continue;
      try {
        const buf = fs.readFileSync(c.full);
        parseAndInstallAfpack(buf, c.name);
        installedPackFiles.set(c.full, c.mtimeMs);
      } catch (err) {
        console.warn(`[Pack] Skipped ${c.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return discovered;
};

const runPreflight = async (settings) => {
  const caps = await probeCapabilities(false);
  const warnings = [];
  const errors = [];
  const checks = [];

  if (settings.studioBaseUrl && !isAllowedStudioUrl(settings.studioBaseUrl)) {
    errors.push('Invalid studioBaseUrl.');
  }

  let manifest = null;
  if (isValidManifestObject(settings.manifest)) {
    manifest = settings.manifest;
  } else if (loadedPacks.has(settings.episodeId)) {
    manifest = loadedPacks.get(settings.episodeId).manifest;
  } else if (errors.length === 0 && settings.studioBaseUrl) {
    try {
      manifest = await fetchEpisodeManifest(settings.studioBaseUrl, settings.episodeId);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  } else if (errors.length === 0) {
    errors.push('No episode pack loaded yet. Download amberframe-<episode>.afpack from Export Studio into your Downloads folder and click Scan Folder.');
  }

  checks.push({
    id: 'local-host',
    label: 'Local Windows PC Host Verified',
    status: 'ok',
    detail: `Executing locally on ${caps.hostname} (${caps.platform} ${caps.osRelease}, Worker v${WORKER_VERSION}, PID ${caps.workerPid})`,
  });

  checks.push({
    id: 'ffmpeg',
    label: 'Local Windows FFmpeg & FFprobe',
    status: caps.ffmpegFound && caps.ffprobeFound ? 'ok' : 'error',
    detail: caps.ffmpegFound ? `${caps.ffmpegVersion} (${caps.ffmpegPath})` : 'FFmpeg not found on this PC. Install FFmpeg (winget install Gyan.FFmpeg) and restart worker.',
  });
  if (!caps.ffmpegFound) errors.push('Local FFmpeg not found.');
  if (!caps.ffprobeFound) errors.push('Local FFprobe not found.');

  let effectiveEncoder = settings.encoder || 'nvenc';
  let requiresFallbackAck = false;
  if (effectiveEncoder === 'nvenc') {
    if (caps.nvenc.hardwareReady) {
      checks.push({ id: 'gpu', label: 'NVIDIA RTX GPU / NVENC', status: 'ok', detail: caps.nvenc.probeDetail });
    } else if (caps.libx264Available) {
      effectiveEncoder = 'cpu';
      requiresFallbackAck = true;
      warnings.push(`NVIDIA NVENC unavailable (${caps.nvenc.probeDetail}). Explicit confirmation required before CPU fallback.`);
      checks.push({ id: 'gpu', label: 'NVIDIA RTX GPU / NVENC', status: 'warn', detail: `${caps.nvenc.probeDetail} Explicit CPU fallback required.` });
    } else {
      errors.push('Neither h264_nvenc nor libx264 available.');
      checks.push({ id: 'gpu', label: 'Video Encoder', status: 'error', detail: 'No H.264 encoder available.' });
    }
  } else {
    checks.push({ id: 'gpu', label: 'CPU Encoder (libx264)', status: caps.libx264Available ? 'ok' : 'error', detail: 'Explicit CPU libx264 selected.' });
    if (!caps.libx264Available) errors.push('libx264 unavailable.');
  }

  checks.push({
    id: 'renderer',
    label: 'Local GPU-Accelerated Browser (Chrome / Edge / Brave)',
    status: caps.rendererAvailable ? 'ok' : 'error',
    detail: caps.rendererAvailable ? `${caps.rendererPath} (D3D11/ANGLE GPU enabled)` : 'Chrome, Edge, or Brave not found on this PC.',
  });
  if (!caps.rendererAvailable) errors.push('Local Chrome/Edge/Brave browser not found.');

  const safe = resolveSafeOutputPath(
    settings.outputDir || caps.defaultOutputDir,
    settings.filename,
    `${manifest?.slug || 'amberframe'}_${settings.resolution || '1080p'}.mp4`,
  );
  if (!safe.ok) {
    errors.push(safe.error);
    checks.push({ id: 'output-path', label: 'Output Folder & Permissions', status: 'error', detail: safe.error });
  } else {
    const perm = checkDirectoryWritable(safe.dir);
    if (!perm.writable) {
      const msg = `Cannot write to output folder '${safe.dir}': ${perm.error}`;
      errors.push(msg);
      checks.push({ id: 'output-path', label: 'Output Folder & Permissions', status: 'error', detail: msg });
    } else {
      checks.push({ id: 'output-path', label: 'Output Folder & Permissions', status: 'ok', detail: `Writable: ${safe.filePath}` });
    }
  }

  const stagedVer = getStagedBundleVersion();
  checks.push({
    id: 'render-stage',
    label: 'Local Loopback Render Stage',
    status: 'ok',
    detail: stagedVer
      ? `Cached local render bundle (${stagedVer.slice(0, 10)}) ready at http://127.0.0.1:${PORT}/render-app/`
      : `Render bundle & audio will sync directly from your browser session to http://127.0.0.1:${PORT} when you confirm export.`,
  });

  const durationSec =
    settings.trimDurationSec && settings.trimDurationSec > 0
      ? Math.min(settings.trimDurationSec, manifest?.durationSec || settings.trimDurationSec)
      : manifest?.durationSec || 0;
  const fps = settings.fps === 30 ? 30 : 24;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const resFactor = settings.resolution === '4k' ? 2.45 : settings.resolution === '1440p' ? 1.55 : 1.0;
  const estimatedBitrateMbps = Math.round(((effectiveEncoder === 'nvenc' ? 11.5 : 9.0) * resFactor + 0.32) * 10) / 10;
  const estimatedSizeMb = Math.max(1, Math.round((estimatedBitrateMbps * durationSec) / 8));

  const freeDiskSpaceMb = safe.ok ? getFreeDiskMb(safe.dir) : null;
  const lowDisk = freeDiskSpaceMb !== null && freeDiskSpaceMb < Math.max(250, estimatedSizeMb * 2.5);
  if (lowDisk) {
    errors.push(`Insufficient free disk space (${(freeDiskSpaceMb / 1024).toFixed(1)} GB free, need at least ~${Math.round(estimatedSizeMb * 2.5)} MB).`);
  }
  checks.push({
    id: 'disk-space',
    label: 'Local Disk Space',
    status: lowDisk ? 'error' : 'ok',
    detail: freeDiskSpaceMb !== null ? `${(freeDiskSpaceMb / 1024).toFixed(1)} GB free · Est. ~${estimatedSizeMb} MB` : `Est. ~${estimatedSizeMb} MB`,
  });

  const built = buildFfmpegArgs(settings, caps, effectiveEncoder);
  warnings.push(...built.warnings);

  const previewArgs = [
    caps.ffmpegPath, '-y', '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(fps),
    '-i', 'pipe:0', '-i', '<local-synced-master-mix.wav>', '-map', '0:v:0', '-map', '1:a:0',
    ...built.videoFilterArgs, ...built.videoArgs, ...built.audioArgs, ...built.containerArgs,
    safe.ok ? safe.filePath : '<output.mp4>',
  ];

  return {
    canProceed: errors.length === 0,
    requiresFallbackAck,
    effectiveEncoder,
    resolvedOutputPath: safe.ok ? safe.filePath : '',
    durationSec,
    totalFrames,
    estimatedSizeMb,
    estimatedBitrateMbps,
    freeDiskSpaceMb,
    ffmpegVideoArgs: [...built.videoFilterArgs, ...built.videoArgs],
    ffmpegAudioArgs: built.audioArgs,
    ffmpegCommandPreview: previewArgs.join(' '),
    warnings,
    errors,
    checks,
    capabilities: caps,
    manifest,
  };
};

const runJob = async (rec, settings, preflight) => {
  let cdp = null;
  let teleTimer = null;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'amberframe-win-export-'));
  rec.tempDir = tempDir;

  const updateTele = async () => {
    if (rec.cancelled) return;
    const t = await sampleTelemetry({
      chromiumPid: rec.chromeProc?.pid ?? null,
      ffmpegPid: rec.ffmpegProc?.pid ?? null,
      chromiumGpuRenderer: rec.chromiumGpuRenderer,
      chromiumGpuAccelerated: rec.chromiumGpuAccelerated,
      peakGpuUtilPercent: rec.peakGpuUtil,
      peakNvencUtilPercent: rec.peakNvencUtil,
    });
    if (t.gpuUtilPercent !== null) rec.peakGpuUtil = rec.peakGpuUtil === null ? t.gpuUtilPercent : Math.max(rec.peakGpuUtil, t.gpuUtilPercent);
    if (t.nvencUtilPercent !== null) rec.peakNvencUtil = rec.peakNvencUtil === null ? t.nvencUtilPercent : Math.max(rec.peakNvencUtil, t.nvencUtilPercent);
    t.peakGpuUtilPercent = rec.peakGpuUtil;
    t.peakNvencUtilPercent = rec.peakNvencUtil;
    rec.status.telemetry = t;
  };

  try {
    console.log(`\n[Export ${rec.status.jobId.slice(0, 8)}] Starting local export -> ${preflight.resolvedOutputPath}`);
    fs.mkdirSync(rec.outputDir, { recursive: true });
    await updateTele();
    teleTimer = setInterval(() => void updateTele(), 750);

    const scoreLabel = settings.soundtrackMode === 'legacy-noir' ? 'Legacy Noir Score' : 'Calm Cinematic Score';
    rec.status.state = 'preparing-audio';
    rec.status.stageLabel = `Mixing synchronized Voiceover, SFX, ${scoreLabel} & VO ducking locally on Windows...`;
    rec.status.percent = 2;

    const audioWav = path.join(tempDir, 'master-mix-48k.wav');
    await renderLocalSyncedAudio(
      preflight.capabilities.ffmpegPath,
      preflight.manifest,
      settings,
      settings.studioBaseUrl,
      tempDir,
      audioWav,
    );
    if (rec.cancelled) return;

    rec.status.state = 'rendering';
    rec.status.stageLabel = 'Launching local GPU-accelerated Chromium/Edge/Brave on Windows...';
    rec.status.percent = 5;

    const chromeProfile = path.join(tempDir, 'chrome-profile');
    fs.mkdirSync(chromeProfile, { recursive: true });
    const { proc: chromeProc, wsUrl } = await launchGpuChromium(preflight.capabilities.rendererPath, chromeProfile);
    rec.chromeProc = chromeProc;
    if (rec.cancelled) return;

    cdp = await MinimalCdp.connect(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 9, g: 9, b: 13, a: 1 } });

    const effectiveOverrides =
      settings.characterOverrides && typeof settings.characterOverrides === 'object'
        ? settings.characterOverrides
        : loadedPacks.get(settings.episodeId)?.characterOverrides || null;
    if (effectiveOverrides && typeof effectiveOverrides === 'object') {
      const serializedOverrides = JSON.stringify(JSON.stringify(effectiveOverrides));
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { window.localStorage.setItem('amberframe.characterIdentityOverrides.v1', ${serializedOverrides}); } catch {}`,
      });
    }

    const trimStart = Math.max(0, Number(settings.trimStartSec || 0));
    const q = new URLSearchParams({
      exportFrame: '1',
      episode: settings.episodeId,
      t: trimStart.toFixed(4),
      subs: settings.showSubtitles ? '1' : '0',
      subMode: settings.subtitlePolicy?.mode || 'full',
      subMax: String(settings.subtitlePolicy?.maxDurationSec || 30),
    });

    let renderUrl = '';
    if (fs.existsSync(path.join(RENDER_APP_DIR, 'index.html'))) {
      renderUrl = `http://127.0.0.1:${PORT}/render-app/?${q.toString()}`;
    } else if (settings.studioBaseUrl) {
      const u = new URL(settings.studioBaseUrl);
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        renderUrl = `${settings.studioBaseUrl.replace(/\/+$/, '')}/?${q.toString()}`;
      } else {
        throw new Error(
          'Local render bundle has not been staged yet. Re-open Export Studio and click "Confirm & Start" so the browser syncs the compiled render stage to your Windows PC.',
        );
      }
    } else {
      throw new Error('No local render bundle or local Studio URL available for frame capture.');
    }

    console.log(`[Export ${rec.status.jobId.slice(0, 8)}] Loading frame stage: ${renderUrl}`);
    await cdp.send('Page.navigate', { url: renderUrl });

    let ready = false;
    let lastPageDiag = '';
    for (let i = 0; i < 200; i++) {
      if (rec.cancelled) return;
      const r = await cdp.send('Runtime.evaluate', {
        expression: `({ ready: Boolean(window.__AMBERFRAME_EXPORT_READY__), title: document.title, href: location.href })`,
        returnByValue: true,
      });
      const val = r.result?.value;
      if (val?.ready === true) { ready = true; break; }
      if (val) lastPageDiag = `title="${val.title || ''}" url="${val.href || ''}"`;
      await sleep(100);
    }
    if (!ready) {
      throw new Error(`AmberFrame export stage did not become ready within 20s (${lastPageDiag || 'blank page'}).`);
    }

    await cdp.send('Runtime.evaluate', {
      expression: 'document.fonts ? document.fonts.ready.then(() => true) : true',
      awaitPromise: true,
      returnByValue: true,
    });

    // Verify actual Chromium GPU hardware renderer on Windows
    const glEval = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return { renderer: 'No WebGL context', gpuAccelerated: false };
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
        return { renderer, gpuAccelerated: !/swiftshader|llvmpipe|softpipe|microsoft basic render/i.test(renderer) };
      })()`,
      returnByValue: true,
    });
    rec.chromiumGpuRenderer = glEval.result?.value?.renderer || null;
    rec.chromiumGpuAccelerated = Boolean(glEval.result?.value?.gpuAccelerated);

    const built = buildFfmpegArgs(settings, preflight.capabilities, preflight.effectiveEncoder);
    const fps = settings.fps === 30 ? 30 : 24;
    const ffmpegArgs = [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(fps),
      '-i', 'pipe:0', '-i', audioWav,
      '-map', '0:v:0', '-map', '1:a:0',
      ...built.videoFilterArgs, ...built.videoArgs, ...built.audioArgs, ...built.containerArgs,
      '-shortest', preflight.resolvedOutputPath,
    ];

    const ff = spawn(preflight.capabilities.ffmpegPath, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    rec.ffmpegProc = ff;
    await updateTele();

    let ffErr = '';
    ff.stderr?.on('data', (c) => { ffErr = (ffErr + c.toString('utf8')).slice(-6000); });
    const ffDone = new Promise((resolve, reject) => {
      ff.once('error', reject);
      ff.once('close', resolve);
    });

    const resSpec = RESOLUTIONS[settings.resolution] || RESOLUTIONS['1080p'];
    const totalFrames = preflight.totalFrames;
    const renderStart = Date.now();
    rec.status.stageLabel = `Rendering locally on ${os.hostname()} (${resSpec.width}×${resSpec.height} @ ${fps}fps) → ${preflight.effectiveEncoder === 'nvenc' ? 'RTX NVENC' : 'CPU x264'}...`;

    for (let i = 0; i < totalFrames; i++) {
      if (rec.cancelled) return;
      if (ff.exitCode !== null) {
        rec.status.stderrTail = ffErr.trim().slice(-2000);
        throw new Error(`FFmpeg exited early at frame ${i} (exit code ${ff.exitCode}): ${ffErr.trim() || 'no stderr'}`);
      }
      const ft = Math.min(preflight.manifest.durationSec, trimStart + i / fps);
      await cdp.send('Runtime.evaluate', { expression: `window.__AMBERFRAME_SET_FRAME__(${ft.toFixed(6)})`, awaitPromise: true, returnByValue: true });
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      if (!shot.data) throw new Error(`Empty PNG capture at frame ${i}`);
      await writeStream(ff.stdin, Buffer.from(shot.data, 'base64'));

      const done = i + 1;
      const elapsed = Math.max(0.05, (Date.now() - renderStart) / 1000);
      const fpsNow = done / elapsed;
      rec.status.currentFrame = done;
      rec.status.renderFps = Math.round(fpsNow * 10) / 10;
      rec.status.percent = Math.min(95, 5 + Math.round((done / totalFrames) * 90));
      rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
      rec.status.etaSec = fpsNow > 0.05 ? Math.ceil((totalFrames - done) / fpsNow) : null;
    }

    rec.status.stageLabel = 'Finalizing MP4 faststart container on Windows...';
    rec.status.percent = 96;
    ff.stdin.end();
    const exitCode = await ffDone;
    if (rec.cancelled) return;
    if (exitCode !== 0) {
      rec.status.stderrTail = ffErr.trim().slice(-2000);
      throw new Error(`FFmpeg failed (exit code ${exitCode}): ${ffErr.trim() || 'no stderr'}`);
    }

    cdp.close(); cdp = null;
    try { chromeProc.kill(); } catch {}
    rec.chromeProc = null;
    rec.ffmpegProc = null;

    rec.status.state = 'validating';
    rec.status.stageLabel = 'Validating final MP4 with local FFprobe...';
    rec.status.percent = 98;

    const validation = await validateWithFfprobe(preflight.resolvedOutputPath, {
      durationSec: preflight.durationSec,
      width: resSpec.width,
      height: resSpec.height,
      fps,
    });
    rec.status.validation = validation;
    rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
    rec.status.etaSec = 0;
    await updateTele();

    if (!validation.valid) {
      rec.status.state = 'failed';
      rec.status.stageLabel = 'FFprobe validation reported issues.';
      rec.status.error = validation.issues.join(' ');
      console.error(`[Export ${rec.status.jobId.slice(0, 8)}] Validation failed: ${rec.status.error}`);
    } else {
      rec.status.state = 'completed';
      rec.status.percent = 100;
      rec.status.stageLabel = 'Local Windows GPU export complete & verified with FFprobe.';
      console.log(`[Export ${rec.status.jobId.slice(0, 8)}] COMPLETED -> ${preflight.resolvedOutputPath} (${(validation.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB)`);
    }
  } catch (err) {
    if (rec.cancelled) return;
    rec.status.state = 'failed';
    rec.status.stageLabel = 'Local Windows export failed.';
    rec.status.error = err instanceof Error ? err.message : String(err);
    rec.status.etaSec = null;
    console.error(`[Export ${rec.status.jobId.slice(0, 8)}] FAILED: ${rec.status.error}`);
    try { if (fs.existsSync(rec.status.outputPath)) fs.unlinkSync(rec.status.outputPath); } catch {}
  } finally {
    if (teleTimer) clearInterval(teleTimer);
    cdp?.close();
    try { rec.chromeProc?.kill(); } catch {}
    try { rec.ffmpegProc?.kill(); } catch {}
    try { if (rec.tempDir && fs.existsSync(rec.tempDir)) fs.rmSync(rec.tempDir, { recursive: true, force: true }); } catch {}
  }
};

const readRawBody = (req, maxBytes) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (c) => {
      if (settled) return;
      total += c.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error(`Payload exceeds limit (${Math.round(maxBytes / (1024 * 1024))} MB).`));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (e) => {
      if (settled) return;
      settled = true;
      reject(e);
    });
  });

const readJsonBody = async (req, maxBytes = 2_000_000) => {
  const buf = await readRawBody(req, maxBytes);
  const raw = buf.toString('utf8');
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error('Invalid JSON payload.');
  }
};

const sendJson = (res, status, data, origin) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-AmberFrame-Token',
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
};

const serveLocalStageFile = (res, filePath) => {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found in local render stage');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': String(stat.size),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
};

const renderStatusPageHtml = (caps) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AmberFrame Local Windows RTX 3060 Export Studio</title>
  <style>
    :root { --bg:#0b0a10; --panel:#14121e; --card:#0e0d15; --b:rgba(255,255,255,.11); --amber:#fbbf24; --em:#34d399; --red:#f87171; --txt:#f4efe6; --mut:#9d93a8; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--bg); color:var(--txt); font-family:system-ui,-apple-system,Segoe UI,sans-serif; padding:20px; line-height:1.45; }
    .wrap { max-width:960px; margin:0 auto; display:flex; flex-direction:column; gap:16px; }
    .panel { background:var(--panel); border:1px solid var(--b); border-radius:14px; padding:18px; }
    .hdr { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
    h1 { margin:0; font-size:18px; color:var(--amber); letter-spacing:-.01em; }
    h2 { margin:0 0 10px; font-size:12px; text-transform:uppercase; letter-spacing:.08em; color:var(--amber); }
    .sub { font-size:12px; color:var(--mut); margin-top:3px; }
    .grid4 { display:grid; grid-template-columns:repeat(auto-fit,minmax(195px,1fr)); gap:10px; }
    .grid2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:14px; }
    .grid3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:10px; }
    .stat { background:var(--card); border:1px solid var(--b); border-radius:10px; padding:10px 12px; }
    .stat .k { font-size:11px; color:var(--mut); }
    .stat .v { font-size:13px; font-weight:600; margin-top:3px; word-break:break-word; }
    .ok { color:var(--em); } .warn { color:var(--amber); } .err { color:var(--red); }
    .mono { font-family:ui-monospace,Consolas,monospace; }
    label.fld { display:flex; flex-direction:column; gap:5px; font-size:12px; color:#cfc7dc; margin-bottom:10px; }
    input[type=text], select { width:100%; background:var(--card); color:var(--txt); border:1px solid var(--b); border-radius:8px; padding:8px 10px; font-size:12px; }
    .row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
    button { border:1px solid var(--b); background:rgba(255,255,255,.06); color:var(--txt); border-radius:8px; padding:8px 13px; font-size:12px; font-weight:600; cursor:pointer; }
    button:hover:not(:disabled) { background:rgba(255,255,255,.12); }
    button:disabled { opacity:.42; cursor:not-allowed; }
    button.primary { background:var(--amber); color:#09090d; border-color:var(--amber); }
    button.primary:hover:not(:disabled) { background:#fcd34d; }
    button.go { background:var(--em); color:#06140e; border-color:var(--em); }
    button.go:hover:not(:disabled) { background:#6ee7b7; }
    button.danger { background:rgba(248,113,113,.16); color:#fecaca; border-color:rgba(248,113,113,.45); }
    .barWrap { height:10px; background:rgba(255,255,255,.1); border-radius:99px; overflow:hidden; margin:10px 0; }
    .bar { height:100%; background:var(--amber); width:0%; transition:width .25s; }
    .bar.done { background:var(--em); } .bar.fail { background:var(--red); }
    pre { background:#07060b; border:1px solid var(--b); border-radius:8px; padding:10px; overflow:auto; max-height:190px; font-size:11px; color:#d8d0e0; margin:8px 0 0; }
    .notice { border-radius:10px; padding:11px 13px; font-size:12px; line-height:1.5; }
    .notice.amber { background:rgba(251,191,36,.09); border:1px solid rgba(251,191,36,.32); color:#fde68a; }
    .notice.em { background:rgba(52,211,153,.09); border:1px solid rgba(52,211,153,.32); color:#a7f3d0; }
    .notice.red { background:rgba(248,113,113,.12); border:1px solid rgba(248,113,113,.38); color:#fecaca; }
    .hidden { display:none !important; }
    .chk { display:flex; gap:8px; align-items:flex-start; background:var(--card); border:1px solid var(--b); border-radius:8px; padding:9px 11px; font-size:12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <!-- Header -->
    <div class="panel hdr">
      <div>
        <h1>AmberFrame Local Windows RTX 3060 Export Studio <span style="font-size:12px;color:#9d93a8;">v${escapeHtml(WORKER_VERSION)}</span></h1>
        <div class="sub">Running 100% locally on <span class="mono">${escapeHtml(caps.hostname)}</span> · Loopback <span class="mono">http://127.0.0.1:${PORT}</span> · Zero cloud rendering · Zero iframe blocks</div>
      </div>
      <div class="row">
        <span class="mono" style="font-size:11px;color:#9d93a8;">Token: <strong style="color:#fcd34d;">${escapeHtml(PAIRING_TOKEN)}</strong></span>
        <button id="btnReprobe" type="button">Re-probe Hardware</button>
      </div>
    </div>

    <!-- Hardware Strip -->
    <div class="panel">
      <h2>1. Verified Local Windows Hardware &amp; RTX NVENC</h2>
      <div class="grid4" id="hwGrid"></div>
      <div id="hwFlags" class="sub mono" style="margin-top:10px;"></div>
    </div>

    <!-- Episode Pack Loader -->
    <div class="panel">
      <div class="hdr" style="margin-bottom:10px;">
        <h2 style="margin:0;">2. Loaded Episode Export Pack (.afpack)</h2>
        <div class="row">
          <button id="btnScanPacks" type="button">Scan Downloads Folder</button>
          <label style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid rgba(251,191,36,.4);background:rgba(251,191,36,.12);color:#fde68a;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;">
            <span>Load .afpack File</span>
            <input id="packFileInput" type="file" accept=".afpack" style="display:none;" />
          </label>
        </div>
      </div>
      <div id="packStatus" class="notice amber">Scanning local folder for amberframe-*.afpack...</div>
    </div>

    <!-- Export Settings -->
    <div class="panel" id="settingsPanel">
      <h2>3. Local Export Settings (YouTube Master Quality)</h2>
      <div class="grid2">
        <div>
          <label class="fld">Episode
            <select id="selEpisode"></select>
          </label>
          <div class="grid2" style="gap:10px;">
            <label class="fld">Output Resolution
              <select id="selRes">
                <option value="1080p">1080p Native (1920x1080)</option>
                <option value="1440p">1440p Upscaled (2560x1440)</option>
                <option value="4k">4K UHD Upscaled (3840x2160)</option>
              </select>
            </label>
            <label class="fld">Frame Rate (No Interpolation)
              <select id="selFps">
                <option value="24">24 fps (Native Project FPS)</option>
                <option value="30">30 fps (Native Vector Clock)</option>
              </select>
            </label>
          </div>
          <div class="grid2" style="gap:10px;">
            <label class="fld">Quality Preset
              <select id="selPreset">
                <option value="youtube-ultra">YouTube Ultra (CQ 16 · p7 · 320k)</option>
                <option value="high">High (CQ 19 · p6 · 256k)</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label class="fld">Video Encoder
              <select id="selEncoder">
                <option value="nvenc">NVIDIA RTX NVENC (h264_nvenc)</option>
                <option value="cpu">CPU x264 (Explicit Fallback Only)</option>
              </select>
            </label>
          </div>
        </div>
        <div>
          <label class="fld">Local Windows Output Folder
            <div class="row" style="flex-wrap:nowrap;">
              <input id="inpOutDir" type="text" class="mono" value="${escapeHtml(caps.defaultOutputDir)}" />
              <button id="btnBrowse" type="button" style="white-space:nowrap;">Browse</button>
            </div>
          </label>
          <label class="fld">Output Filename (.mp4)
            <input id="inpFilename" type="text" class="mono" value="amberframe_1080p_youtube_ultra.mp4" />
          </label>
          <div class="grid2" style="gap:10px;">
            <label class="fld">Soundtrack Mode
              <select id="selScore">
                <option value="calm-cinematic">Calm Cinematic (Default)</option>
                <option value="legacy-noir">Legacy Noir</option>
              </select>
            </label>
            <label class="fld">Subtitles Burn-In
              <select id="selSubs">
                <option value="full">Included — Full Episode</option>
                <option value="windowed">Included — First 30s Cutoff</option>
                <option value="off">Subtitles Off</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      <div id="customRow" class="grid4 hidden" style="margin-top:8px;padding-top:10px;border-top:1px solid var(--b);">
        <label class="fld">NVENC CQ (12-24)<input id="inpCq" type="text" value="16" class="mono" /></label>
        <label class="fld">NVENC Preset<select id="selNvPreset"><option value="p7">p7</option><option value="p6">p6</option><option value="p5">p5</option></select></label>
        <label class="fld">Multipass<select id="selMp"><option value="fullres">fullres</option><option value="qres">qres</option><option value="disabled">disabled</option></select></label>
        <label class="fld">AAC Audio<select id="selAudioK"><option value="320">320 kbps</option><option value="256">256 kbps</option><option value="192">192 kbps</option></select></label>
      </div>

      <div class="row" style="justify-content:space-between;margin-top:12px;padding-top:12px;border-top:1px solid var(--b);">
        <span class="sub">Exports never start automatically. Run Preflight first, then confirm.</span>
        <button id="btnPreflight" type="button" class="primary" disabled>Run Local PC Preflight</button>
      </div>
    </div>

    <!-- Preflight Report & Confirm Gate -->
    <div class="panel hidden" id="preflightPanel">
      <div class="hdr" style="margin-bottom:10px;">
        <h2 style="margin:0;">4. Local PC Preflight Summary — Confirmation Required</h2>
        <button id="btnToggleCmd" type="button">Inspect FFmpeg Args</button>
      </div>
      <div id="pfChecks" class="grid2" style="gap:8px;"></div>
      <div id="pfMsgs" style="margin-top:10px;display:flex;flex-direction:column;gap:8px;"></div>
      <pre id="pfCmd" class="hidden"></pre>
      <label id="fallbackAckRow" class="notice amber hidden" style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;cursor:pointer;">
        <input id="chkFallbackAck" type="checkbox" style="margin-top:3px;" />
        <span>NVIDIA NVENC is unavailable on this PC. I explicitly confirm exporting with CPU x264 fallback.</span>
      </label>
      <div class="row" style="justify-content:flex-end;margin-top:12px;">
        <button id="btnConfirmStart" type="button" class="go" disabled>Confirm &amp; Start Local RTX GPU Export</button>
      </div>
    </div>

    <!-- Active / Completed / Failed Job Panel -->
    <div class="panel hidden" id="jobPanel">
      <div class="hdr">
        <div>
          <h2 id="jobStage" style="margin:0;color:#f4efe6;text-transform:none;font-size:15px;">Exporting...</h2>
          <div id="jobPath" class="sub mono"></div>
        </div>
        <div class="row">
          <button id="btnCancelJob" type="button" class="danger">Cancel Export</button>
          <button id="btnOpenFolder" type="button" class="primary hidden">Open Windows Output Folder</button>
          <button id="btnNewExport" type="button" class="hidden">Back to Settings</button>
        </div>
      </div>
      <div class="row mono" style="justify-content:space-between;font-size:12px;margin-top:12px;">
        <span id="jobPct" class="warn">0%</span>
        <span id="jobFrames">Frame 0 / 0</span>
        <span id="jobTime">Elapsed 00:00</span>
      </div>
      <div class="barWrap"><div id="jobBar" class="bar"></div></div>
      <div id="teleGrid" class="grid3" style="margin-top:10px;"></div>
      <div id="jobErrorBox" class="notice red hidden" style="margin-top:12px;"></div>
      <div id="jobValBox" class="notice em hidden" style="margin-top:12px;"></div>
    </div>
  </div>

<script>
(() => {
  const TOKEN = ${JSON.stringify(PAIRING_TOKEN)};
  const $ = (id) => document.getElementById(id);
  let caps = null;
  let packs = [];
  let preflight = null;
  let activeJobId = null;
  let pollTimer = null;

  const hdrs = (json) => {
    const h = { 'X-AmberFrame-Token': TOKEN };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  };
  const fmtClock = (s) => {
    const n = Math.max(0, Math.round(Number(s) || 0));
    const m = Math.floor(n / 60);
    return String(m).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  };
  const el = (tag, cls, txt) => {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (txt !== undefined) d.textContent = txt;
    return d;
  };

  function renderHardware() {
    if (!caps) return;
    const grid = $('hwGrid');
    grid.innerHTML = '';
    const items = [
      ['Execution Host', caps.hostname + ' (' + caps.platform + ' · PID ' + caps.workerPid + ')', 'ok'],
      ['NVIDIA GPU / NVENC', caps.gpuName ? caps.gpuName + (caps.gpuVramMb ? ' (' + Math.round(caps.gpuVramMb/1024) + ' GB)' : '') : 'No NVIDIA GPU', caps.nvenc.hardwareReady ? 'ok' : 'warn'],
      ['FFmpeg / FFprobe', caps.ffmpegFound && caps.ffprobeFound ? caps.ffmpegVersion.split(' ')[0] + ' (' + caps.ffmpegPath + ')' : 'Missing', caps.ffmpegFound && caps.ffprobeFound ? 'ok' : 'err'],
      ['GPU Frame Browser', caps.rendererAvailable ? caps.rendererPath : 'Not found', caps.rendererAvailable ? 'ok' : 'err'],
    ];
    for (const [k, v, st] of items) {
      const box = el('div', 'stat');
      box.appendChild(el('div', 'k', k));
      box.appendChild(el('div', 'v ' + st, v));
      grid.appendChild(box);
    }
    $('hwFlags').textContent =
      'h264_nvenc: ' + (caps.nvenc.hardwareReady ? 'ACTIVE ON GPU' : 'unavailable') +
      '  |  p7: ' + (caps.nvenc.supportsP7 ? 'yes' : 'no') +
      '  |  VBR CQ16: ' + (caps.nvenc.supportsVbr && caps.nvenc.supportsCq ? 'yes' : 'no') +
      '  |  multipass fullres: ' + (caps.nvenc.supportsMultipassFullres ? 'yes' : 'no') +
      '  |  ' + caps.nvenc.probeDetail;
  }

  function updateFilename() {
    const ep = $('selEpisode').value || 'amberframe';
    const res = $('selRes').value || '1080p';
    const pre = $('selPreset').value || 'youtube-ultra';
    $('inpFilename').value = ep + '_' + res + '_' + pre.replace('-', '_') + '.mp4';
  }

  function renderPacks(workerDir) {
    const sel = $('selEpisode');
    const prev = sel.value;
    sel.innerHTML = '';
    const box = $('packStatus');
    if (packs.length === 0) {
      box.className = 'notice amber';
      box.textContent = 'No .afpack loaded yet. In AmberFrame Export Studio, click "3. Download Local Export Pack (.afpack)" to save it into ' + (workerDir || 'Downloads') + ', then click "Scan Downloads Folder" (or click "Load .afpack File" above).';
      $('btnPreflight').disabled = true;
      return;
    }
    for (const p of packs) {
      const o = document.createElement('option');
      o.value = p.episodeId;
      o.textContent = p.title + ' — ' + fmtClock(p.durationSec) + ' (' + p.nativeFps + ' fps · ' + p.audioCount + ' audio files)';
      sel.appendChild(o);
    }
    if (prev && packs.some((p) => p.episodeId === prev)) sel.value = prev;
    const chosen = packs.find((p) => p.episodeId === sel.value) || packs[0];
    if (chosen && chosen.defaultSettings) {
      const ds = chosen.defaultSettings;
      if (ds.resolution) $('selRes').value = ds.resolution;
      if (ds.fps) $('selFps').value = String(ds.fps);
      if (ds.qualityPreset) $('selPreset').value = ds.qualityPreset;
      if (ds.encoder) $('selEncoder').value = ds.encoder;
      if (ds.soundtrackMode) $('selScore').value = ds.soundtrackMode;
      if (ds.showSubtitles === false) $('selSubs').value = 'off';
      else if (ds.subtitlePolicy && ds.subtitlePolicy.mode === 'windowed') $('selSubs').value = 'windowed';
      else $('selSubs').value = 'full';
      $('customRow').classList.toggle('hidden', $('selPreset').value !== 'custom');
    }
    updateFilename();
    box.className = 'notice em';
    box.textContent = 'Ready on Local PC: loaded ' + packs.map((p) => p.sourceName + ' (' + p.episodeId + ')').join(', ') + ' — 100% offline/local rendering ready.';
    $('btnPreflight').disabled = false;
  }

  async function loadCaps(refresh) {
    const r = await fetch('/api/export/capabilities' + (refresh ? '?refresh=1' : ''));
    caps = await r.json();
    renderHardware();
  }

  async function loadPacks(scan) {
    const r = await fetch(scan ? '/api/export/scan-packs' : '/api/export/packs', {
      method: scan ? 'POST' : 'GET',
      headers: hdrs(false),
    });
    const d = await r.json();
    packs = Array.isArray(d.packs) ? d.packs : [];
    renderPacks(d.workerDir);
  }

  function buildSettings() {
    const chosen = packs.find((p) => p.episodeId === $('selEpisode').value);
    const ds = (chosen && chosen.defaultSettings) || {};
    const subsVal = $('selSubs').value;
    return {
      episodeId: $('selEpisode').value,
      resolution: $('selRes').value,
      fps: Number($('selFps').value) || 24,
      qualityPreset: $('selPreset').value,
      encoder: $('selEncoder').value,
      outputDir: $('inpOutDir').value.trim(),
      filename: $('inpFilename').value.trim(),
      voiceMode: (chosen && chosen.voiceModeIncluded) || ds.voiceMode || 'voiced',
      showSubtitles: subsVal !== 'off',
      subtitlePolicy: { mode: subsVal === 'windowed' ? 'windowed' : 'full', maxDurationSec: 30 },
      voVolume: typeof ds.voVolume === 'number' ? ds.voVolume : 1,
      sfxVolume: typeof ds.sfxVolume === 'number' ? ds.sfxVolume : 0.14,
      musicVolume: typeof ds.musicVolume === 'number' ? ds.musicVolume : 0.14,
      soundtrackMode: $('selScore').value,
      custom: {
        cq: Number($('inpCq').value) || 16,
        nvencPreset: $('selNvPreset').value || 'p7',
        multipass: $('selMp').value || 'fullres',
        crf: 16,
        cpuPreset: 'slow',
        audioBitrateKbps: Number($('selAudioK').value) || 320,
      },
    };
  }

  function renderPreflight() {
    if (!preflight) { $('preflightPanel').classList.add('hidden'); return; }
    $('preflightPanel').classList.remove('hidden');
    const c = $('pfChecks');
    c.innerHTML = '';
    for (const chk of preflight.checks || []) {
      const row = el('div', 'chk');
      const badge = el('span', chk.status === 'ok' ? 'ok' : chk.status === 'warn' ? 'warn' : 'err', chk.status === 'ok' ? '[OK]' : chk.status === 'warn' ? '[WARN]' : '[ERR]');
      badge.classList.add('mono');
      const body = el('div');
      body.appendChild(el('div', '', chk.label));
      body.appendChild(el('div', 'sub mono', chk.detail));
      row.appendChild(badge);
      row.appendChild(body);
      c.appendChild(row);
    }
    const m = $('pfMsgs');
    m.innerHTML = '';
    for (const w of preflight.warnings || []) m.appendChild(el('div', 'notice amber', w));
    for (const e of preflight.errors || []) m.appendChild(el('div', 'notice red', e));
    $('pfCmd').textContent = preflight.ffmpegCommandPreview || '';
    $('fallbackAckRow').classList.toggle('hidden', !preflight.requiresFallbackAck);
    $('chkFallbackAck').checked = false;
    updateConfirmBtn();
  }

  function updateConfirmBtn() {
    if (!preflight) return;
    const ok = preflight.canProceed && (!preflight.requiresFallbackAck || $('chkFallbackAck').checked);
    $('btnConfirmStart').disabled = !ok;
    $('btnConfirmStart').textContent =
      'Confirm & Start Local ' + (preflight.effectiveEncoder === 'nvenc' ? 'RTX GPU' : 'CPU') + ' Export';
  }

  function renderJob(j) {
    $('jobPanel').classList.remove('hidden');
    $('settingsPanel').classList.add('hidden');
    $('preflightPanel').classList.add('hidden');
    $('jobStage').textContent = j.stageLabel || j.state;
    $('jobPath').textContent = j.outputPath || '';
    $('jobPct').textContent = (j.percent || 0) + '%';
    $('jobFrames').textContent = 'Frame ' + (j.currentFrame || 0).toLocaleString() + ' / ' + (j.totalFrames || 0).toLocaleString() + (j.renderFps > 0 ? ' · ' + j.renderFps + ' fps' : '');
    $('jobTime').textContent = 'Elapsed ' + fmtClock(j.elapsedSec) + (j.etaSec !== null && j.etaSec !== undefined ? ' · ETA ' + fmtClock(j.etaSec) : '');
    const bar = $('jobBar');
    bar.style.width = Math.min(100, Math.max(0, j.percent || 0)) + '%';
    bar.className = 'bar' + (j.state === 'completed' ? ' done' : j.state === 'failed' ? ' fail' : '');

    const active = ['queued', 'preparing-audio', 'rendering', 'validating'].includes(j.state);
    $('btnCancelJob').classList.toggle('hidden', !active);
    $('btnOpenFolder').classList.toggle('hidden', j.state !== 'completed');
    $('btnNewExport').classList.toggle('hidden', active);

    const tg = $('teleGrid');
    tg.innerHTML = '';
    if (j.telemetry) {
      const t = j.telemetry;
      const cards = [
        ['GPU Frame Rendering (3D/2D)', (t.gpuUtilPercent !== null ? t.gpuUtilPercent + '%' : '—') + (t.peakGpuUtilPercent !== null ? ' (Peak ' + t.peakGpuUtilPercent + '%)' : ''), t.chromiumGpuRenderer || 'Probing WebGL GPU...'],
        ['NVENC Video Encoding (' + (j.effectiveEncoder === 'nvenc' ? 'h264_nvenc' : 'CPU x264') + ')', (t.nvencUtilPercent !== null ? t.nvencUtilPercent + '%' : '—') + (t.peakNvencUtilPercent !== null ? ' (Peak ' + t.peakNvencUtilPercent + '%)' : ''), t.gpuMemUsedMb !== null ? 'VRAM: ' + Math.round(t.gpuMemUsedMb) + ' / ' + Math.round(t.gpuMemTotalMb || 0) + ' MB' : ''],
        ['Windows CPU & Thermals', 'CPU: ' + (t.cpuUtilPercent !== null ? t.cpuUtilPercent + '%' : '—'), (t.gpuTempC !== null ? t.gpuTempC + '°C' : '—') + (t.gpuPowerW !== null ? ' · ' + t.gpuPowerW + 'W' : '')],
      ];
      for (const [k, v, s] of cards) {
        const b = el('div', 'stat');
        b.appendChild(el('div', 'k', k));
        b.appendChild(el('div', 'v mono', v));
        b.appendChild(el('div', 'sub mono', s));
        tg.appendChild(b);
      }
    }

    const eb = $('jobErrorBox');
    if (j.error) {
      eb.classList.remove('hidden');
      eb.innerHTML = '';
      eb.appendChild(el('div', '', 'Error Diagnostics: ' + j.error));
      if (j.stderrTail) eb.appendChild(el('pre', 'mono', j.stderrTail));
    } else eb.classList.add('hidden');

    const vb = $('jobValBox');
    if (j.validation) {
      const v = j.validation;
      vb.classList.remove('hidden');
      vb.textContent =
        'FFprobe Verified: ' + (v.fileSizeBytes / (1024*1024)).toFixed(1) + ' MB · ' +
        fmtClock(v.durationSec) + ' · ' + v.videoCodec + ' ' + v.width + 'x' + v.height +
        ' (' + v.pixFmt + ' / ' + v.colorSpace + ') · ' + v.audioCodec + ' ' +
        Math.round((v.audioSampleRate || 0)/1000) + 'kHz ' + (v.audioBitrateKbps || 320) + 'k · faststart=' +
        (v.hasFaststart ? 'OK' : 'MISSING') + ' · decode=' + (v.decodableVerified ? 'OK' : 'FAIL');
    } else vb.classList.add('hidden');

    if (!active && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  $('btnReprobe').onclick = () => void loadCaps(true);
  $('btnScanPacks').onclick = () => void loadPacks(true);
  $('selPreset').onchange = () => { $('customRow').classList.toggle('hidden', $('selPreset').value !== 'custom'); updateFilename(); preflight = null; renderPreflight(); };
  $('selEpisode').onchange = () => { updateFilename(); preflight = null; renderPreflight(); };
  $('selRes').onchange = () => { updateFilename(); preflight = null; renderPreflight(); };
  $('btnToggleCmd').onclick = () => $('pfCmd').classList.toggle('hidden');
  $('chkFallbackAck').onchange = updateConfirmBtn;

  $('packFileInput').onchange = async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    $('packStatus').className = 'notice amber';
    $('packStatus').textContent = 'Installing ' + file.name + ' (' + (file.size/(1024*1024)).toFixed(1) + ' MB)...';
    try {
      const buf = await file.arrayBuffer();
      const r = await fetch('/api/export/upload-pack?name=' + encodeURIComponent(file.name), {
        method: 'POST',
        headers: { 'X-AmberFrame-Token': TOKEN, 'Content-Type': 'application/octet-stream' },
        body: buf,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Pack install failed');
      await loadPacks(false);
    } catch (e) {
      $('packStatus').className = 'notice red';
      $('packStatus').textContent = 'Failed to load .afpack: ' + (e.message || e);
    }
    ev.target.value = '';
  };

  $('btnBrowse').onclick = async () => {
    const r = await fetch('/api/export/pick-folder', { method: 'POST', headers: hdrs(false) });
    const d = await r.json();
    if (d && d.path) { $('inpOutDir').value = d.path; preflight = null; renderPreflight(); }
  };

  $('btnPreflight').onclick = async () => {
    $('btnPreflight').disabled = true;
    $('btnPreflight').textContent = 'Running Local Preflight...';
    try {
      const r = await fetch('/api/export/preflight', { method: 'POST', headers: hdrs(true), body: JSON.stringify(buildSettings()) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Preflight failed');
      preflight = d;
      renderPreflight();
    } catch (e) {
      $('packStatus').className = 'notice red';
      $('packStatus').textContent = 'Preflight error: ' + (e.message || e);
    } finally {
      $('btnPreflight').disabled = packs.length === 0;
      $('btnPreflight').textContent = 'Run Local PC Preflight';
    }
  };

  $('btnConfirmStart').onclick = async () => {
    if (!preflight || !preflight.canProceed) return;
    $('btnConfirmStart').disabled = true;
    try {
      const r = await fetch('/api/export/start', {
        method: 'POST',
        headers: hdrs(true),
        body: JSON.stringify({
          confirmed: true,
          fallbackAcknowledged: $('chkFallbackAck').checked,
          settings: buildSettings(),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Start failed');
      activeJobId = d.jobId;
      renderJob(d);
      pollTimer = setInterval(async () => {
        if (!activeJobId) return;
        try {
          const sr = await fetch('/api/export/status/' + activeJobId, { headers: hdrs(false) });
          if (sr.ok) renderJob(await sr.json());
        } catch {}
      }, 500);
    } catch (e) {
      $('packStatus').className = 'notice red';
      $('packStatus').textContent = 'Could not start export: ' + (e.message || e);
      updateConfirmBtn();
    }
  };

  $('btnCancelJob').onclick = async () => {
    if (!activeJobId) return;
    await fetch('/api/export/cancel/' + activeJobId, { method: 'POST', headers: hdrs(false) });
    const sr = await fetch('/api/export/status/' + activeJobId, { headers: hdrs(false) });
    if (sr.ok) renderJob(await sr.json());
  };

  $('btnOpenFolder').onclick = async () => {
    if (!activeJobId) return;
    await fetch('/api/export/open-folder', { method: 'POST', headers: hdrs(true), body: JSON.stringify({ jobId: activeJobId }) });
  };

  $('btnNewExport').onclick = () => {
    activeJobId = null;
    preflight = null;
    $('jobPanel').classList.add('hidden');
    $('settingsPanel').classList.remove('hidden');
    renderPreflight();
  };

  void loadCaps(false).then(() => loadPacks(true));
})();
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json', Vary: 'Origin' });
    res.end(JSON.stringify({ error: 'Origin not allowed by Local Windows Worker.' }));
    return;
  }

  if (req.method === 'OPTIONS') {
    const headers = {
      Vary: 'Origin',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-AmberFrame-Token',
      'Access-Control-Max-Age': '600',
    };
    if (origin && isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin;
    res.writeHead(204, headers);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  try {
    // Built-in Local Windows RTX 3060 Export Studio (same-origin on 127.0.0.1, never CORS-exposed)
    if (req.method === 'GET' && (pathname === '/' || pathname === '/status')) {
      const caps = await probeCapabilities(false);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
      });
      res.end(renderStatusPageHtml(caps));
      return;
    }

    // Local loopback static serving for the staged AmberFrame render stage (loaded by local Windows Chromium)
    if (req.method === 'GET' && (pathname === '/render-app' || pathname === '/render-app/')) {
      serveLocalStageFile(res, path.join(RENDER_APP_DIR, 'index.html'));
      return;
    }
    if (req.method === 'GET' && pathname.startsWith('/render-app/')) {
      const rel = decodeURIComponent(pathname.slice('/render-app/'.length));
      const p = resolveConfinedPath(RENDER_APP_DIR, rel);
      serveLocalStageFile(res, p);
      return;
    }
    if (req.method === 'GET' && pathname.startsWith('/assets/')) {
      const rel = decodeURIComponent(pathname.slice(1));
      const inApp = resolveConfinedPath(RENDER_APP_DIR, rel);
      if (inApp && fs.existsSync(inApp) && fs.statSync(inApp).isFile()) {
        serveLocalStageFile(res, inApp);
        return;
      }
      const inCache = resolveConfinedPath(ASSET_CACHE_DIR, rel);
      serveLocalStageFile(res, inCache);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/export/capabilities') {
      const caps = await probeCapabilities(url.searchParams.get('refresh') === '1');
      sendJson(res, 200, caps, origin);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/export/telemetry') {
      sendJson(res, 200, await sampleTelemetry(), origin);
      return;
    }

    // All action, staging, pack, and status endpoints require matching per-session Pairing Token
    const token = String(req.headers['x-amberframe-token'] || '').trim().toUpperCase();
    if (token !== PAIRING_TOKEN) {
      sendJson(res, 401, { error: 'Invalid or missing Local Windows Worker Pairing Token.' }, origin);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/export/packs') {
      const discovered = scanLocalPacksInWorkerDir();
      const publicPacks = Array.from(loadedPacks.values()).map(({ manifest: _m, characterOverrides: _c, ...rest }) => rest);
      sendJson(res, 200, { workerDir: WORKER_DIR, discovered, packs: publicPacks }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/scan-packs') {
      const discovered = scanLocalPacksInWorkerDir();
      const publicPacks = Array.from(loadedPacks.values()).map(({ manifest: _m, characterOverrides: _c, ...rest }) => rest);
      sendJson(res, 200, { workerDir: WORKER_DIR, discovered, packs: publicPacks }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/upload-pack') {
      const name = path.basename(String(url.searchParams.get('name') || 'uploaded.afpack'));
      const buf = await readRawBody(req, 80 * 1024 * 1024);
      const packInfo = parseAndInstallAfpack(buf, name);
      const { manifest: _m, characterOverrides: _c, ...publicInfo } = packInfo;
      sendJson(res, 200, { ok: true, pack: publicInfo }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/prepare-stage') {
      const body = await readJsonBody(req);
      const bundleVersion = typeof body.bundleVersion === 'string' ? body.bundleVersion.trim() : '';
      const requiredAssets = Array.isArray(body.requiredAssets) ? body.requiredAssets : [];
      const currentVer = getStagedBundleVersion();
      const needsBundle = !bundleVersion || currentVer !== bundleVersion;

      const missingAssets = [];
      for (const rawRel of requiredAssets) {
        if (typeof rawRel !== 'string') continue;
        const cleanRel = rawRel.replace(/\\/g, '/').replace(/^\/+/, '');
        const p = resolveConfinedPath(ASSET_CACHE_DIR, cleanRel);
        if (!p || !fs.existsSync(p) || fs.statSync(p).size === 0) {
          missingAssets.push('/' + cleanRel);
        }
      }
      sendJson(res, 200, { needsBundle, missingAssets, stagedBundleVersion: currentVer }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/stage-bundle') {
      const body = await readJsonBody(req, 26 * 1024 * 1024);
      const version = typeof body.version === 'string' ? body.version.trim() : '';
      const files = Array.isArray(body.files) ? body.files : [];
      if (!version || files.length === 0) {
        sendJson(res, 400, { error: 'Bundle version and non-empty files array are required.' }, origin);
        return;
      }

      fs.mkdirSync(STAGE_ROOT_DIR, { recursive: true });
      const nextDir = path.join(STAGE_ROOT_DIR, `render-app-tmp-${Date.now()}`);
      fs.mkdirSync(nextDir, { recursive: true });

      let totalBytes = 0;
      let hasIndexHtml = false;
      try {
        for (const f of files) {
          if (!f || typeof f.path !== 'string' || typeof f.content !== 'string') {
            throw new Error('Malformed bundle file entry.');
          }
          const ext = path.extname(f.path).toLowerCase();
          if (!ALLOWED_BUNDLE_EXTS.has(ext)) {
            throw new Error(`Disallowed render bundle file extension: ${ext}`);
          }
          const outPath = resolveConfinedPath(nextDir, f.path);
          if (!outPath) throw new Error(`Invalid bundle file path: ${f.path}`);
          const buf = Buffer.from(f.content, f.encoding === 'base64' ? 'base64' : 'utf8');
          totalBytes += buf.byteLength;
          if (totalBytes > 25 * 1024 * 1024) throw new Error('Render bundle exceeds 25 MB safety cap.');
          fs.mkdirSync(path.dirname(outPath), { recursive: true });
          fs.writeFileSync(outPath, buf);
          if (f.path.replace(/^\/+/, '') === 'index.html') hasIndexHtml = true;
        }
        if (!hasIndexHtml) throw new Error('Render bundle is missing index.html.');

        if (fs.existsSync(RENDER_APP_DIR)) {
          fs.rmSync(RENDER_APP_DIR, { recursive: true, force: true });
        }
        fs.renameSync(nextDir, RENDER_APP_DIR);
        fs.writeFileSync(BUNDLE_VERSION_FILE, version, 'utf8');
        console.log(`[Stage] Synced compiled render app bundle (${files.length} files, ${(totalBytes / 1024).toFixed(0)} KB)`);
        sendJson(res, 200, { ok: true, version, fileCount: files.length, totalBytes }, origin);
        return;
      } catch (err) {
        try { fs.rmSync(nextDir, { recursive: true, force: true }); } catch {}
        sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) }, origin);
        return;
      }
    }

    if (req.method === 'POST' && pathname === '/api/export/stage-asset') {
      const rawRel = url.searchParams.get('path') || '';
      const cleanRel = rawRel.replace(/\\/g, '/').replace(/^\/+/, '');
      const ext = path.extname(cleanRel).toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(ext)) {
        sendJson(res, 400, { error: `Disallowed audio asset extension: ${ext}` }, origin);
        return;
      }
      const outPath = resolveConfinedPath(ASSET_CACHE_DIR, cleanRel);
      if (!outPath) {
        sendJson(res, 400, { error: 'Invalid asset path.' }, origin);
        return;
      }
      const buf = await readRawBody(req, 64 * 1024 * 1024);
      if (buf.length === 0) {
        sendJson(res, 400, { error: `Audio asset '${cleanRel}' was empty (0 bytes).` }, origin);
        return;
      }
      if (looksLikeHtmlBuffer(buf)) {
        sendJson(res, 422, { error: `Refused to cache '${cleanRel}': received HTML instead of audio binary.` }, origin);
        return;
      }
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      console.log(`[Stage] Cached audio asset /${cleanRel} (${(buf.length / 1024).toFixed(0)} KB)`);
      sendJson(res, 200, { ok: true, path: '/' + cleanRel, bytes: buf.length }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/preflight') {
      const body = await readJsonBody(req);
      const report = await runPreflight(body);
      const { manifest: _m, ...publicReport } = report;
      sendJson(res, 200, publicReport, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/start') {
      const body = await readJsonBody(req);
      if (body.confirmed !== true) {
        sendJson(res, 400, { error: 'Explicit confirmed: true required.' }, origin);
        return;
      }
      for (const r of jobs.values()) {
        if (['queued', 'preparing-audio', 'rendering', 'validating'].includes(r.status.state)) {
          sendJson(res, 409, { error: 'An export is already running on this PC.' }, origin);
          return;
        }
      }
      const preflight = await runPreflight(body.settings || {});
      if (!preflight.canProceed) {
        sendJson(res, 400, { error: preflight.errors.join(' ') }, origin);
        return;
      }
      if (preflight.requiresFallbackAck && body.fallbackAcknowledged !== true) {
        sendJson(res, 409, { error: 'Explicit confirmation required for CPU fallback.', requiresFallbackAck: true }, origin);
        return;
      }

      const jobId = crypto.randomUUID();
      const outputDir = path.dirname(preflight.resolvedOutputPath);
      verifiedOutputDirs.add(path.resolve(outputDir));
      const rec = {
        status: {
          jobId,
          episodeId: body.settings.episodeId,
          state: 'queued',
          stageLabel: `Initializing local export on ${os.hostname()}...`,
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
      jobs.set(jobId, rec);
      void runJob(rec, body.settings, preflight);
      sendJson(res, 202, rec.status, origin);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/export/status/')) {
      const jobId = pathname.split('/').pop() || '';
      const rec = jobs.get(jobId);
      if (!rec) { sendJson(res, 404, { error: 'Job not found.' }, origin); return; }
      if (['queued', 'preparing-audio', 'rendering', 'validating'].includes(rec.status.state)) {
        rec.status.elapsedSec = Math.round(((Date.now() - rec.startedAt) / 1000) * 10) / 10;
      }
      sendJson(res, 200, rec.status, origin);
      return;
    }

    if (req.method === 'POST' && pathname.startsWith('/api/export/cancel/')) {
      const jobId = pathname.split('/').pop() || '';
      const rec = jobs.get(jobId);
      if (!rec) { sendJson(res, 404, { error: 'Job not found.' }, origin); return; }
      rec.cancelled = true;
      rec.status.state = 'cancelled';
      rec.status.stageLabel = 'Cancelled on local PC. Temp files cleaned.';
      try { rec.chromeProc?.kill('SIGKILL'); } catch {}
      try { rec.ffmpegProc?.kill('SIGKILL'); } catch {}
      try { if (rec.status.outputPath && fs.existsSync(rec.status.outputPath)) fs.unlinkSync(rec.status.outputPath); } catch {}
      sendJson(res, 200, { ok: true, jobId }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/pick-folder') {
      if (process.platform === 'win32') {
        const ps = [
          'Add-Type -AssemblyName System.Windows.Forms',
          '$f = New-Object System.Windows.Forms.FolderBrowserDialog',
          '$f.Description = "Select AmberFrame Export Output Folder"',
          '$f.ShowNewFolderButton = $true',
          'if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $f.SelectedPath }',
        ].join('; ');
        const r = await safeExec('powershell.exe', ['-NoProfile', '-STA', '-Command', ps], 120_000);
        const picked = r.stdout.trim();
        sendJson(res, 200, { supported: true, cancelled: !picked, path: picked || null }, origin);
        return;
      }
      sendJson(res, 200, { supported: false, cancelled: false, path: null }, origin);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/export/open-folder') {
      const body = await readJsonBody(req);
      const rec = jobs.get(String(body.jobId || ''));
      if (!rec || !rec.status.outputPath) { sendJson(res, 404, { error: 'Completed job not found.' }, origin); return; }
      const dir = path.dirname(rec.status.outputPath);
      if (!verifiedOutputDirs.has(path.resolve(dir)) || !fs.existsSync(dir)) {
        sendJson(res, 403, { error: 'Output directory not accessible.' }, origin);
        return;
      }
      if (process.platform === 'win32') {
        await safeExec('explorer.exe', [`/select,${rec.status.outputPath}`], 5000);
        sendJson(res, 200, { ok: true, opened: dir }, origin);
        return;
      }
      sendJson(res, 200, { ok: false, opened: dir }, origin);
      return;
    }

    sendJson(res, 404, { error: 'Not found' }, origin);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) }, origin);
  }
});

server.listen(PORT, '127.0.0.1', async () => {
  loadPersistedPacksMeta();
  scanLocalPacksInWorkerDir();
  const caps = await probeCapabilities(true);
  console.log('\n====================================================================');
  console.log(`  AmberFrame Local Windows RTX 3060 Export Studio v${WORKER_VERSION}`);
  console.log('====================================================================');
  console.log(`  Local Studio  : http://127.0.0.1:${PORT}/  (OPEN THIS IN BROWSER!)`);
  console.log(`  Pairing Token : ${PAIRING_TOKEN}`);
  console.log(`  Host PC       : ${caps.hostname} (${caps.platform} ${caps.osRelease}, PID ${caps.workerPid})`);
  console.log(`  GPU           : ${caps.gpuName || 'Not detected'} ${caps.gpuVramMb ? `(${Math.round(caps.gpuVramMb / 1024)} GB VRAM)` : ''}`);
  console.log(`  FFmpeg        : ${caps.ffmpegFound ? caps.ffmpegPath : 'NOT FOUND'}`);
  console.log(`  NVENC         : ${caps.nvenc.hardwareReady ? 'READY (h264_nvenc p7 / VBR / CQ 16)' : caps.nvenc.probeDetail}`);
  console.log(`  Browser       : ${caps.rendererPath || 'NOT FOUND'}`);
  console.log(`  Loaded Packs  : ${loadedPacks.size > 0 ? Array.from(loadedPacks.keys()).join(', ') : 'None yet (download .afpack into this folder)'}`);
  console.log('====================================================================');
  console.log(`  RECOMMENDED: Open http://127.0.0.1:${PORT}/ directly in Brave/Chrome/Edge`);
  console.log('  to run Preflight & Export 100% locally with zero iframe/CORS blocks!\n');
});
