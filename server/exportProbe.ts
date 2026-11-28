import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  EPISODE_EXPORT_REGISTRY,
  estimateExportMetrics,
  EXPORT_RESOLUTIONS,
  ExportEncoder,
  ExportHostKind,
  ExportSettings,
  FFprobeValidationReport,
  HardwareCapabilities,
  LiveHardwareTelemetry,
  NvencOptionSupport,
  PreflightCheckItem,
  PreflightReport,
} from '../src/export/exportTypes';

const execFileAsync = promisify(execFile);

const EXEC_TIMEOUT_MS = 8000;

interface ExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
}

const safeExec = async (
  bin: string,
  args: string[],
  timeoutMs = EXEC_TIMEOUT_MS,
): Promise<ExecResult> => {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    return { ok: true, stdout: stdout ?? '', stderr: stderr ?? '', code: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string };
    return {
      ok: false,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? (err instanceof Error ? err.message : String(err)),
      code: typeof e.code === 'number' ? e.code : null,
    };
  }
};

/**
 * Classifies whether this server process is running on the user's actual local Windows PC,
 * another local desktop OS, or a remote cloud container (such as Google Cloud Run / AI Studio).
 * Remote cloud hosts are strictly blocked from executing video rendering or encoding.
 */
export const detectHostKind = (
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): ExportHostKind => {
  if (platform === 'win32') return 'local-windows';

  const isCloudContainer = Boolean(
    env.K_SERVICE ||
      env.CLOUD_RUN_JOB ||
      env.K_REVISION ||
      env.GOOGLE_CLOUD_PROJECT ||
      env.APP_URL?.includes('.run.app') ||
      env.CONTAINER === 'true',
  );

  if (isCloudContainer && env.AMBERFRAME_ALLOW_LOCAL_LINUX !== '1') {
    return 'remote-cloud';
  }

  if (platform === 'darwin' || Boolean(env.DISPLAY)) {
    return 'local-desktop';
  }

  // Headless Linux without explicit local flag is treated as remote cloud for safety
  return env.AMBERFRAME_ALLOW_LOCAL_LINUX === '1' ? 'local-desktop' : 'remote-cloud';
};

export const isRemoteCloudHost = (
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): boolean => detectHostKind(platform, env) === 'remote-cloud';

/**
 * Parses a single CSV line from:
 *   nvidia-smi --query-gpu=utilization.gpu,utilization.encoder,memory.used,memory.total,temperature.gpu,power.draw --format=csv,noheader,nounits
 * Clearly distinguishes GPU 3D/2D frame rendering utilization from NVENC hardware video encoder utilization.
 */
export const parseNvidiaSmiTelemetryLine = (
  line: string,
): {
  gpuUtilPercent: number | null;
  nvencUtilPercent: number | null;
  gpuMemUsedMb: number | null;
  gpuMemTotalMb: number | null;
  gpuTempC: number | null;
  gpuPowerW: number | null;
} => {
  const parts = line
    .trim()
    .split(',')
    .map((s) => s.trim());
  const parseNum = (v: string | undefined): number | null => {
    if (!v || /n\/a|not supported/i.test(v)) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
  };
  return {
    gpuUtilPercent: parseNum(parts[0]),
    nvencUtilPercent: parseNum(parts[1]),
    gpuMemUsedMb: parseNum(parts[2]),
    gpuMemTotalMb: parseNum(parts[3]),
    gpuTempC: parseNum(parts[4]),
    gpuPowerW: parseNum(parts[5]),
  };
};

let prevCpuTotals: { idle: number; total: number } | null = null;

const sampleCpuPercent = (): number | null => {
  try {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const c of cpus) {
      idle += c.times.idle;
      total += c.times.user + c.times.nice + c.times.sys + c.times.irq + c.times.idle;
    }
    if (!prevCpuTotals) {
      prevCpuTotals = { idle, total };
      return null;
    }
    const dIdle = idle - prevCpuTotals.idle;
    const dTotal = total - prevCpuTotals.total;
    prevCpuTotals = { idle, total };
    if (dTotal <= 0) return null;
    return Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
  } catch {
    return null;
  }
};

const resolveNvidiaSmiBinary = (): string => {
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Windows\\System32\\nvidia-smi.exe',
      'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe',
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return 'nvidia-smi.exe';
  }
  return 'nvidia-smi';
};

/**
 * Samples live host CPU and NVIDIA GPU/NVENC utilization using local `nvidia-smi`.
 */
export const sampleLocalHardwareTelemetry = async (
  extra: Partial<LiveHardwareTelemetry> = {},
): Promise<LiveHardwareTelemetry> => {
  const hostKind = detectHostKind();
  const cpuUtilPercent = sampleCpuPercent();

  let gpuFields = {
    gpuUtilPercent: null as number | null,
    nvencUtilPercent: null as number | null,
    gpuMemUsedMb: null as number | null,
    gpuMemTotalMb: null as number | null,
    gpuTempC: null as number | null,
    gpuPowerW: null as number | null,
  };

  const smiRes = await safeExec(
    resolveNvidiaSmiBinary(),
    [
      '--query-gpu=utilization.gpu,utilization.encoder,memory.used,memory.total,temperature.gpu,power.draw',
      '--format=csv,noheader,nounits',
    ],
    2500,
  );
  if (smiRes.ok && smiRes.stdout.trim()) {
    const firstLine = smiRes.stdout.trim().split(/\r?\n/)[0] ?? '';
    gpuFields = parseNvidiaSmiTelemetryLine(firstLine);
  }

  return {
    sampledAt: Date.now(),
    hostKind,
    hostname: os.hostname(),
    platform: process.platform,
    workerPid: process.pid,
    chromiumPid: extra.chromiumPid ?? null,
    ffmpegPid: extra.ffmpegPid ?? null,
    gpuUtilPercent: gpuFields.gpuUtilPercent,
    nvencUtilPercent: gpuFields.nvencUtilPercent,
    gpuMemUsedMb: gpuFields.gpuMemUsedMb,
    gpuMemTotalMb: gpuFields.gpuMemTotalMb,
    gpuTempC: gpuFields.gpuTempC,
    gpuPowerW: gpuFields.gpuPowerW,
    cpuUtilPercent,
    peakGpuUtilPercent: extra.peakGpuUtilPercent ?? gpuFields.gpuUtilPercent,
    peakNvencUtilPercent: extra.peakNvencUtilPercent ?? gpuFields.nvencUtilPercent,
    chromiumGpuRenderer: extra.chromiumGpuRenderer ?? null,
    chromiumGpuAccelerated: extra.chromiumGpuAccelerated ?? false,
  };
};

/**
 * Resolves ffmpeg / ffprobe on Windows, Linux, or macOS without invoking a shell.
 */
export const resolveMediaBinary = (name: 'ffmpeg' | 'ffprobe'): string => {
  const envOverride =
    name === 'ffmpeg' ? process.env.AMBERFRAME_FFMPEG_PATH : process.env.AMBERFRAME_FFPROBE_PATH;
  if (envOverride && fs.existsSync(envOverride)) {
    return envOverride;
  }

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

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return exe;
  }

  const unixCandidates = [`/usr/bin/${name}`, `/usr/local/bin/${name}`, `/opt/homebrew/bin/${name}`];
  for (const candidate of unixCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return name;
};

/**
 * Resolves a Playwright Chromium binary or system Chrome/Edge for native frame rendering.
 */
export const resolveChromiumPath = (): string | null => {
  const envPath = process.env.AMBERFRAME_CHROME_PATH;
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates: string[] = [];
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
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    );
  } else {
    candidates.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome');
  }

  for (const c of candidates.filter(Boolean)) {
    if (fs.existsSync(c)) return c;
  }

  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH ?? '',
    '/ms-playwright',
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
      : '',
    '/root/.cache/ms-playwright',
  ].filter(Boolean);

  for (const root of pwRoots) {
    if (!fs.existsSync(root)) continue;
    try {
      const dirs = fs.readdirSync(root).filter((d) => d.startsWith('chromium'));
      dirs.sort().reverse();
      for (const dir of dirs) {
        const subPaths =
          process.platform === 'win32'
            ? [
                path.join(root, dir, 'chrome-win64', 'chrome.exe'),
                path.join(root, dir, 'chrome-win', 'chrome.exe'),
                path.join(root, dir, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
              ]
            : process.platform === 'darwin'
              ? [
                  path.join(
                    root,
                    dir,
                    'chrome-mac',
                    'Chromium.app',
                    'Contents',
                    'MacOS',
                    'Chromium',
                  ),
                  path.join(root, dir, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
                  path.join(root, dir, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
                ]
              : [
                  path.join(root, dir, 'chrome-linux64', 'chrome'),
                  path.join(root, dir, 'chrome-linux', 'chrome'),
                  path.join(root, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
                ];
        for (const sp of subPaths) {
          if (fs.existsSync(sp)) return sp;
        }
      }
    } catch {
      // Ignore unreadable cache dirs
    }
  }

  return null;
};

/**
 * Parses `ffmpeg -hide_banner -h encoder=h264_nvenc` output to dynamically discover
 * which NVENC flags the installed FFmpeg build actually supports.
 */
export const parseNvencHelpOutput = (
  helpText: string,
  hasEncoderInBuild: boolean,
  hardwareReady: boolean,
  probeDetail: string,
): NvencOptionSupport => {
  const presets: string[] = [];
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']) {
    if (new RegExp(`\\b${p}\\b`).test(helpText)) {
      presets.push(p);
    }
  }

  const hasFlag = (pattern: RegExp) => pattern.test(helpText);

  return {
    hasEncoderInBuild,
    hardwareReady,
    supportedPresets: presets,
    supportsP7: presets.includes('p7'),
    supportsVbr: hasFlag(/\bvbr\b/) && hasFlag(/-rc\b/),
    supportsCq: hasFlag(/-cq\b/),
    supportsMultipassFullres: hasFlag(/-multipass\b/) && hasFlag(/\bfullres\b/),
    supportsMultipassQres: hasFlag(/-multipass\b/) && hasFlag(/\bqres\b/),
    supportsSpatialAq: hasFlag(/-spatial[-_]aq\b/),
    supportsAqStrength: hasFlag(/-aq[-_]strength\b/),
    supportsTemporalAq: hasFlag(/-temporal[-_]aq\b/),
    supportsRcLookahead: hasFlag(/-rc-lookahead\b/),
    supportsTuneHq: hasFlag(/-tune\b/) && hasFlag(/\bhq\b/),
    supportsHighProfile: hasFlag(/-profile\b/) && hasFlag(/\bhigh\b/),
    probeDetail,
  };
};

let cachedCaps: { at: number; value: HardwareCapabilities } | null = null;

export const probeHardwareCapabilities = async (forceRefresh = false): Promise<HardwareCapabilities> => {
  if (!forceRefresh && cachedCaps && Date.now() - cachedCaps.at < 15_000) {
    return cachedCaps.value;
  }

  const hostKind = detectHostKind();
  const cloudRenderBlocked = hostKind === 'remote-cloud';
  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const ffprobePath = resolveMediaBinary('ffprobe');

  const [ffVerRes, ffProbeVerRes, encodersRes, nvidiaRes, telemetry] = await Promise.all([
    safeExec(ffmpegPath, ['-hide_banner', '-version']),
    safeExec(ffprobePath, ['-hide_banner', '-version']),
    safeExec(ffmpegPath, ['-hide_banner', '-encoders']),
    safeExec(resolveNvidiaSmiBinary(), [
      '--query-gpu=name,memory.total,driver_version',
      '--format=csv,noheader',
    ]),
    sampleLocalHardwareTelemetry(),
  ]);

  const ffmpegFound = ffVerRes.ok;
  const ffmpegVersion = ffmpegFound
    ? (ffVerRes.stdout.split(/\r?\n/)[0] ?? '').replace(/^ffmpeg version\s+/i, '').trim()
    : 'Not found';
  const ffprobeFound = ffProbeVerRes.ok;

  const encodersText = encodersRes.stdout;
  const hasNvencInBuild = /\bh264_nvenc\b/.test(encodersText);
  const libx264Available = /\blibx264\b/.test(encodersText);
  const aacAvailable = /\baac\b/.test(encodersText);

  let gpuDetected = false;
  let gpuName: string | null = null;
  let gpuVramMb: number | null = null;
  let driverVersion: string | null = null;

  if (nvidiaRes.ok && nvidiaRes.stdout.trim()) {
    const firstLine = nvidiaRes.stdout.trim().split(/\r?\n/)[0] ?? '';
    const parts = firstLine.split(',').map((s) => s.trim());
    if (parts[0]) {
      gpuDetected = true;
      gpuName = parts[0];
      const memMatch = (parts[1] ?? '').match(/(\d+)/);
      gpuVramMb = memMatch ? parseInt(memMatch[1], 10) : null;
      driverVersion = parts[2] || null;
    }
  }

  let nvencHelpText = '';
  if (ffmpegFound && hasNvencInBuild) {
    const helpRes = await safeExec(ffmpegPath, ['-hide_banner', '-h', 'encoder=h264_nvenc']);
    nvencHelpText = helpRes.stdout;
  }

  let nvencHardwareReady = false;
  let nvencProbeDetail = cloudRenderBlocked
    ? 'This Studio server is running in a remote cloud container (no NVIDIA GPU). Connect your Local Windows RTX 3060 Render Worker to render & encode locally on your PC.'
    : 'No NVIDIA GPU detected on this machine.';

  if (!ffmpegFound) {
    nvencProbeDetail = 'FFmpeg binary not found in PATH or standard Windows install folders.';
  } else if (!hasNvencInBuild) {
    nvencProbeDetail = 'Installed FFmpeg build does not include h264_nvenc.';
  } else if (gpuDetected) {
    const initProbe = await safeExec(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:d=0.05:r=24',
        '-frames:v',
        '1',
        '-c:v',
        'h264_nvenc',
        '-f',
        'null',
        '-',
      ],
      6000,
    );
    if (initProbe.ok) {
      nvencHardwareReady = true;
      nvencProbeDetail = `Verified live NVENC session on ${gpuName ?? 'NVIDIA GPU'} (${gpuVramMb ? `${Math.round(gpuVramMb / 1024)} GB VRAM` : 'CUDA ready'}).`;
    } else {
      nvencHardwareReady = false;
      const errLine = initProbe.stderr.trim().split(/\r?\n/)[0] || 'NVENC init failed';
      nvencProbeDetail = `NVIDIA GPU detected (${gpuName}), but NVENC session failed: ${errLine}`;
    }
  }

  const nvenc = parseNvencHelpOutput(
    nvencHelpText,
    hasNvencInBuild,
    nvencHardwareReady,
    nvencProbeDetail,
  );

  const rendererPath = resolveChromiumPath();
  const defaultOutputDir =
    process.platform === 'win32'
      ? path.join(os.homedir(), 'Videos', 'AmberFrame Exports')
      : path.join(process.cwd(), 'exports');

  const isDesktopOs =
    process.platform === 'win32' ||
    process.platform === 'darwin' ||
    Boolean(process.env.DISPLAY);

  const caps: HardwareCapabilities = {
    hostKind,
    hostname: os.hostname(),
    osRelease: os.release(),
    workerPid: process.pid,
    cloudRenderBlocked,
    requiresPairingToken: false,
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
    nvenc,
    libx264Available,
    aacAvailable,
    rendererAvailable: Boolean(rendererPath),
    rendererPath,
    defaultOutputDir,
    canPickNativeFolder: isDesktopOs,
    canOpenNativeFolder: isDesktopOs,
    recommendedEncoder: nvenc.hardwareReady ? 'nvenc' : 'cpu',
    telemetry,
  };

  cachedCaps = { at: Date.now(), value: caps };
  return caps;
};

/**
 * Strictly sanitizes filename and confines output path within the target directory.
 */
export const sanitizeFilename = (rawName: string, fallback: string): string => {
  const base = path.basename(rawName || '').trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF ]+/g, '_').replace(/^\.+/, '');
  const withExt = cleaned.toLowerCase().endsWith('.mp4') ? cleaned : `${cleaned || fallback}.mp4`;
  return withExt.slice(0, 140);
};

export const resolveSafeOutputPath = (
  rawOutputDir: string,
  rawFilename: string,
  fallbackFilename: string,
): { ok: true; dir: string; filePath: string; filename: string } | { ok: false; error: string } => {
  if (!rawOutputDir || rawOutputDir.includes('\0') || rawFilename.includes('\0')) {
    return { ok: false, error: 'Output path contains invalid characters.' };
  }
  const resolvedDir = path.resolve(rawOutputDir.trim());
  const filename = sanitizeFilename(rawFilename, fallbackFilename);
  const finalPath = path.resolve(resolvedDir, filename);
  const rel = path.relative(resolvedDir, finalPath);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) {
    return { ok: false, error: 'Output filename must stay inside the selected output folder.' };
  }
  return { ok: true, dir: resolvedDir, filePath: finalPath, filename };
};

/**
 * Builds dynamically validated FFmpeg video, filter, color, audio, and container args.
 */
export const buildValidatedFfmpegArgs = (
  settings: ExportSettings,
  caps: HardwareCapabilities,
  effectiveEncoder: ExportEncoder,
): {
  videoFilterArgs: string[];
  videoArgs: string[];
  audioArgs: string[];
  containerArgs: string[];
  warnings: string[];
} => {
  const warnings: string[] = [];
  const resSpec = EXPORT_RESOLUTIONS[settings.resolution];

  const vfParts: string[] = [];
  if (resSpec.isUpscaled) {
    vfParts.push(
      `scale=${resSpec.width}:${resSpec.height}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:out_color_matrix=bt709:in_range=full:out_range=tv`,
    );
  } else {
    vfParts.push(
      `scale=in_color_matrix=bt709:out_color_matrix=bt709:in_range=full:out_range=tv`,
    );
  }
  vfParts.push('format=yuv420p');
  const videoFilterArgs = ['-vf', vfParts.join(',')];

  const videoArgs: string[] = [];
  let audioBitrateKbps = 320;

  if (effectiveEncoder === 'nvenc') {
    const isUltra = settings.qualityPreset === 'youtube-ultra';
    const isHigh = settings.qualityPreset === 'high';

    const desiredPreset = isUltra ? 'p7' : isHigh ? 'p6' : settings.custom.nvencPreset;
    const desiredCq = isUltra ? 16 : isHigh ? 19 : Math.max(12, Math.min(24, settings.custom.cq));
    const desiredMultipass = isUltra
      ? 'fullres'
      : isHigh
        ? 'qres'
        : settings.custom.multipass;
    audioBitrateKbps = isUltra ? 320 : isHigh ? 256 : settings.custom.audioBitrateKbps;

    videoArgs.push('-c:v', 'h264_nvenc');

    if (caps.nvenc.supportedPresets.includes(desiredPreset)) {
      videoArgs.push('-preset', desiredPreset);
    } else if (caps.nvenc.supportsP7) {
      videoArgs.push('-preset', 'p7');
    } else if (caps.nvenc.supportedPresets.length > 0) {
      const best = caps.nvenc.supportedPresets[caps.nvenc.supportedPresets.length - 1];
      videoArgs.push('-preset', best);
      warnings.push(
        `FFmpeg build does not list preset '${desiredPreset}'; dynamically selected highest supported preset '${best}'.`,
      );
    } else {
      videoArgs.push('-preset', 'slow');
      warnings.push(
        `Legacy NVENC preset layout detected; using '-preset slow' (highest legacy HQ preset).`,
      );
    }

    if (caps.nvenc.supportsTuneHq) {
      videoArgs.push('-tune', 'hq');
    }

    if (caps.nvenc.supportsHighProfile) {
      videoArgs.push('-profile:v', 'high');
    }

    if (caps.nvenc.supportsVbr) {
      videoArgs.push('-rc', 'vbr');
    }
    if (caps.nvenc.supportsCq) {
      videoArgs.push('-cq', String(desiredCq));
    }
    videoArgs.push('-b:v', '0');

    if (desiredMultipass === 'fullres') {
      if (caps.nvenc.supportsMultipassFullres) {
        videoArgs.push('-multipass', 'fullres');
      } else if (caps.nvenc.supportsMultipassQres) {
        videoArgs.push('-multipass', 'qres');
        warnings.push('FFmpeg build does not expose fullres multipass; using qres multipass.');
      } else {
        warnings.push('FFmpeg build does not expose -multipass; single-pass VBR CQ will be used.');
      }
    } else if (desiredMultipass === 'qres' && caps.nvenc.supportsMultipassQres) {
      videoArgs.push('-multipass', 'qres');
    }

    if (caps.nvenc.supportsRcLookahead) {
      videoArgs.push('-rc-lookahead', '32');
    }
    if (caps.nvenc.supportsSpatialAq) {
      videoArgs.push('-spatial-aq', '1');
      if (caps.nvenc.supportsAqStrength !== false) {
        videoArgs.push('-aq-strength', '8');
      }
    }
  } else {
    const isUltra = settings.qualityPreset === 'youtube-ultra';
    const isHigh = settings.qualityPreset === 'high';
    const crf = isUltra ? 16 : isHigh ? 18 : Math.max(14, Math.min(22, settings.custom.crf));
    const cpuPreset = isUltra ? 'slow' : isHigh ? 'medium' : settings.custom.cpuPreset;
    audioBitrateKbps = isUltra ? 320 : isHigh ? 256 : settings.custom.audioBitrateKbps;

    videoArgs.push(
      '-c:v',
      'libx264',
      '-preset',
      cpuPreset,
      '-crf',
      String(crf),
      '-profile:v',
      'high',
      '-tune',
      'animation',
    );
  }

  videoArgs.push(
    '-pix_fmt',
    'yuv420p',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
    '-r',
    String(settings.fps),
  );

  const audioArgs = [
    '-c:a',
    'aac',
    '-profile:a',
    'aac_low',
    '-b:a',
    `${audioBitrateKbps}k`,
    '-ar',
    '48000',
    '-ac',
    '2',
  ];

  const containerArgs = ['-movflags', '+faststart', '-f', 'mp4'];

  return { videoFilterArgs, videoArgs, audioArgs, containerArgs, warnings };
};

export const getFreeDiskSpaceMb = (targetDir: string): number | null => {
  try {
    let checkPath = path.resolve(targetDir);
    while (!fs.existsSync(checkPath)) {
      const parent = path.dirname(checkPath);
      if (parent === checkPath) break;
      checkPath = parent;
    }
    const stat = fs.statfsSync(checkPath);
    return Math.floor((Number(stat.bavail) * Number(stat.bsize)) / (1024 * 1024));
  } catch {
    return null;
  }
};

export const runExportPreflight = async (
  settings: ExportSettings,
  projectRoot: string,
): Promise<PreflightReport> => {
  const caps = await probeHardwareCapabilities(false);
  const meta = EPISODE_EXPORT_REGISTRY[settings.episodeId];
  const warnings: string[] = [];
  const errors: string[] = [];
  const checks: PreflightCheckItem[] = [];

  // 0. Hard Local-PC-Only Gate: NEVER render on remote cloud containers!
  if (caps.cloudRenderBlocked) {
    const msg =
      'Cloud rendering is disabled. Start the Local Windows RTX 3060 Render Worker on your PC (or launch AmberFrame Studio locally on Windows) to render locally.';
    errors.push(msg);
    checks.push({
      id: 'local-host',
      label: 'Local Windows PC Host Check',
      status: 'error',
      detail: `Blocked remote cloud host (${caps.hostname}, ${caps.platform}). Connect Local Windows Worker on 127.0.0.1:47831.`,
    });
  } else {
    checks.push({
      id: 'local-host',
      label: 'Local PC Host Verified',
      status: 'ok',
      detail: `Running locally on ${caps.hostname} (${caps.platform} ${caps.osRelease}, PID ${caps.workerPid})`,
    });
  }

  if (!meta) {
    errors.push(`Unknown episode '${settings.episodeId}'.`);
  }

  const effectiveDuration =
    settings.trimDurationSec && settings.trimDurationSec > 0
      ? Math.min(settings.trimDurationSec, meta ? meta.durationSec : settings.trimDurationSec)
      : meta
        ? meta.durationSec
        : 0;

  const nativeFps = meta?.nativeFps ?? 24;
  if (settings.fps !== nativeFps) {
    warnings.push(
      `Project native FPS is ${nativeFps} fps. AmberFrame never artificially interpolates frames; native ${nativeFps} fps is strongly recommended.`,
    );
  }

  checks.push({
    id: 'ffmpeg',
    label: 'Local FFmpeg & FFprobe',
    status: caps.ffmpegFound && caps.ffprobeFound ? 'ok' : 'error',
    detail:
      caps.ffmpegFound && caps.ffprobeFound
        ? `FFmpeg ${caps.ffmpegVersion} (${caps.ffmpegPath})`
        : 'FFmpeg or FFprobe not found on this PC.',
  });
  if (!caps.ffmpegFound) errors.push('Local FFmpeg installation was not found.');
  if (!caps.ffprobeFound) errors.push('Local FFprobe installation was not found.');

  let effectiveEncoder: ExportEncoder = settings.encoder;
  let requiresFallbackAck = false;

  if (settings.encoder === 'nvenc') {
    if (caps.nvenc.hardwareReady) {
      checks.push({
        id: 'gpu',
        label: 'NVIDIA RTX GPU / NVENC',
        status: 'ok',
        detail: caps.nvenc.probeDetail,
      });
    } else if (caps.libx264Available) {
      effectiveEncoder = 'cpu';
      requiresFallbackAck = true;
      warnings.push(
        `NVIDIA NVENC is unavailable (${caps.nvenc.probeDetail}). AmberFrame will NEVER silently fall back to CPU encoding — explicit confirmation is required.`,
      );
      checks.push({
        id: 'gpu',
        label: 'NVIDIA RTX GPU / NVENC',
        status: 'warn',
        detail: `${caps.nvenc.probeDetail} Explicit CPU fallback confirmation required.`,
      });
    } else {
      errors.push('Neither h264_nvenc nor libx264 is available in this FFmpeg build.');
      checks.push({
        id: 'gpu',
        label: 'Video Encoder',
        status: 'error',
        detail: 'No supported H.264 encoder available.',
      });
    }
  } else {
    checks.push({
      id: 'gpu',
      label: 'CPU Encoder (libx264)',
      status: caps.libx264Available ? 'ok' : 'error',
      detail: caps.libx264Available
        ? 'Explicitly selected CPU encoder (libx264 slow, constant quality CRF).'
        : 'libx264 is not available in this FFmpeg build.',
    });
    if (!caps.libx264Available) errors.push('libx264 CPU encoder is unavailable.');
  }

  checks.push({
    id: 'renderer',
    label: 'Local GPU-Accelerated Chromium Renderer',
    status: caps.rendererAvailable ? 'ok' : 'error',
    detail: caps.rendererAvailable
      ? `Local browser ready (${caps.rendererPath}) — GPU D3D11/ANGLE enabled on Windows`
      : 'Local Chrome/Edge/Chromium binary not found.',
  });
  if (!caps.rendererAvailable) {
    errors.push(
      'No local Chrome/Edge/Chromium browser found for frame rendering. Install Google Chrome, Microsoft Edge, or Playwright Chromium.',
    );
  }

  const voiceRelPath =
    meta && settings.voiceMode === 'voiced' && meta.voicedAudioAsset
      ? meta.voicedAudioAsset
      : meta?.originalVoiceAsset ?? '';
  const voiceAbsPath = path.join(projectRoot, 'public', voiceRelPath.replace(/^\/+/, ''));
  const voiceExists = Boolean(voiceRelPath) && fs.existsSync(voiceAbsPath);
  checks.push({
    id: 'source-media',
    label: 'Source Master Audio & Assets',
    status: voiceExists ? 'ok' : 'error',
    detail: voiceExists
      ? `Verified master audio: ${voiceRelPath}`
      : `Missing source audio file: ${voiceRelPath}`,
  });
  if (!voiceExists) errors.push(`Source voiceover audio missing at ${voiceRelPath}`);

  const safePath = resolveSafeOutputPath(
    settings.outputDir || caps.defaultOutputDir,
    settings.filename,
    `${meta?.slug ?? 'amberframe'}_${settings.resolution}.mp4`,
  );

  let resolvedOutputPath = '';
  if (!safePath.ok) {
    errors.push(safePath.error);
    checks.push({
      id: 'output-path',
      label: 'Output Folder & Filename',
      status: 'error',
      detail: safePath.error,
    });
  } else {
    resolvedOutputPath = safePath.filePath;
    let writableOk = true;
    let writeErr = '';
    if (!caps.cloudRenderBlocked) {
      try {
        let probeDir = safePath.dir;
        while (!fs.existsSync(probeDir)) {
          const parent = path.dirname(probeDir);
          if (parent === probeDir) break;
          probeDir = parent;
        }
        const probeFile = path.join(probeDir, `.amberframe_perm_${process.pid}_${Date.now()}.tmp`);
        fs.writeFileSync(probeFile, 'ok');
        fs.unlinkSync(probeFile);
      } catch (e) {
        writableOk = false;
        writeErr = e instanceof Error ? e.message : String(e);
      }
    }
    if (!writableOk) {
      errors.push(`Output folder is not writable: ${writeErr}`);
      checks.push({
        id: 'output-path',
        label: 'Output Folder & Permissions',
        status: 'error',
        detail: `Cannot write to ${safePath.dir}: ${writeErr}`,
      });
    } else {
      checks.push({
        id: 'output-path',
        label: 'Output Folder & Permissions',
        status: 'ok',
        detail: `${resolvedOutputPath} (writable)`,
      });
    }
  }

  const { estimatedSizeMb, estimatedBitrateMbps } = estimateExportMetrics(effectiveDuration, {
    resolution: settings.resolution,
    qualityPreset: settings.qualityPreset,
    encoder: effectiveEncoder,
    custom: settings.custom,
  });

  const freeDiskSpaceMb = safePath.ok ? getFreeDiskSpaceMb(safePath.dir) : null;
  const minRequiredMb = Math.max(250, estimatedSizeMb * 2.5);
  if (freeDiskSpaceMb !== null && freeDiskSpaceMb < minRequiredMb) {
    errors.push(
      `Insufficient disk space: ${freeDiskSpaceMb} MB free, at least ${Math.ceil(minRequiredMb)} MB recommended for safe render & mux.`,
    );
    checks.push({
      id: 'disk-space',
      label: 'Available Disk Space',
      status: 'error',
      detail: `${freeDiskSpaceMb} MB free (need ≥ ${Math.ceil(minRequiredMb)} MB).`,
    });
  } else {
    checks.push({
      id: 'disk-space',
      label: 'Available Disk Space',
      status: 'ok',
      detail:
        freeDiskSpaceMb !== null
          ? `${(freeDiskSpaceMb / 1024).toFixed(1)} GB free · Est. output ~${estimatedSizeMb} MB`
          : `Estimated output ~${estimatedSizeMb} MB`,
    });
  }

  const resSpec = EXPORT_RESOLUTIONS[settings.resolution];
  if (resSpec.isUpscaled) {
    warnings.push(
      `${resSpec.label}: frames are upscaled with Lanczos from the 1080p master for YouTube's higher bitrate tier — not native ${settings.resolution.toUpperCase()} camera detail.`,
    );
  }

  const { videoFilterArgs, videoArgs, audioArgs, containerArgs, warnings: encWarnings } =
    buildValidatedFfmpegArgs(settings, caps, effectiveEncoder);
  warnings.push(...encWarnings);

  const previewArgs = [
    caps.ffmpegPath,
    '-y',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-framerate',
    String(settings.fps),
    '-i',
    'pipe:0',
    '-i',
    '<synced-master-mix.wav>',
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    ...videoFilterArgs,
    ...videoArgs,
    ...audioArgs,
    ...containerArgs,
    resolvedOutputPath || '<output.mp4>',
  ];

  const totalFrames = Math.max(1, Math.round(effectiveDuration * settings.fps));

  return {
    canProceed: errors.length === 0,
    requiresFallbackAck,
    effectiveEncoder,
    resolvedOutputPath,
    durationSec: effectiveDuration,
    totalFrames,
    estimatedSizeMb,
    estimatedBitrateMbps,
    freeDiskSpaceMb,
    ffmpegVideoArgs: [...videoFilterArgs, ...videoArgs],
    ffmpegAudioArgs: audioArgs,
    ffmpegCommandPreview: previewArgs.join(' '),
    warnings,
    errors,
    checks,
    capabilities: caps,
  };
};

/**
 * Validates the exported MP4 with FFprobe + quick decode verification.
 */
export const validateExportWithFfprobe = async (
  filePath: string,
  expected: {
    durationSec: number;
    width: number;
    height: number;
    fps: number;
  },
): Promise<FFprobeValidationReport> => {
  const ffprobePath = resolveMediaBinary('ffprobe');
  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const issues: string[] = [];

  if (!fs.existsSync(filePath)) {
    return {
      valid: false,
      filePath,
      fileSizeBytes: 0,
      durationSec: 0,
      durationDeltaSec: expected.durationSec,
      videoCodec: 'missing',
      width: 0,
      height: 0,
      fps: '0',
      pixFmt: 'unknown',
      colorSpace: 'unknown',
      colorPrimaries: 'unknown',
      colorTransfer: 'unknown',
      videoBitrateKbps: null,
      audioCodec: 'missing',
      audioSampleRate: 0,
      audioChannels: 0,
      audioBitrateKbps: null,
      hasFaststart: false,
      decodableVerified: false,
      issues: ['Exported MP4 file does not exist on disk.'],
    };
  }

  const stat = fs.statSync(filePath);
  const probeRes = await safeExec(
    ffprobePath,
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    10_000,
  );

  if (!probeRes.ok) {
    return {
      valid: false,
      filePath,
      fileSizeBytes: stat.size,
      durationSec: 0,
      durationDeltaSec: expected.durationSec,
      videoCodec: 'error',
      width: 0,
      height: 0,
      fps: '0',
      pixFmt: 'unknown',
      colorSpace: 'unknown',
      colorPrimaries: 'unknown',
      colorTransfer: 'unknown',
      videoBitrateKbps: null,
      audioCodec: 'error',
      audioSampleRate: 0,
      audioChannels: 0,
      audioBitrateKbps: null,
      hasFaststart: false,
      decodableVerified: false,
      issues: [`FFprobe failed: ${probeRes.stderr.trim()}`],
    };
  }

  const parsed = JSON.parse(probeRes.stdout) as {
    format?: { duration?: string; bit_rate?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      avg_frame_rate?: string;
      r_frame_rate?: string;
      pix_fmt?: string;
      color_space?: string;
      color_primaries?: string;
      color_transfer?: string;
      bit_rate?: string;
      sample_rate?: string;
      channels?: number;
    }>;
  };

  const streams = parsed.streams ?? [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');
  const durationSec = parseFloat(parsed.format?.duration ?? '0') || 0;
  const durationDeltaSec = Math.abs(durationSec - expected.durationSec);

  if (!vStream) issues.push('Missing video stream.');
  if (!aStream) issues.push('Missing audio stream.');
  if (vStream && (vStream.width !== expected.width || vStream.height !== expected.height)) {
    issues.push(
      `Resolution mismatch: got ${vStream.width}x${vStream.height}, expected ${expected.width}x${expected.height}.`,
    );
  }
  if (vStream && vStream.pix_fmt !== 'yuv420p') {
    issues.push(`Pixel format is ${vStream.pix_fmt}, expected yuv420p.`);
  }
  if (durationDeltaSec > 0.4) {
    issues.push(
      `Duration drift ${durationDeltaSec.toFixed(2)}s (got ${durationSec.toFixed(2)}s, expected ${expected.durationSec.toFixed(2)}s).`,
    );
  }
  if (aStream && parseInt(aStream.sample_rate ?? '0', 10) !== 48000) {
    issues.push(`Audio sample rate is ${aStream.sample_rate}Hz, expected 48000Hz.`);
  }

  let hasFaststart = false;
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(Math.min(stat.size, 262_144));
    fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const moovIdx = buf.indexOf('moov');
    const mdatIdx = buf.indexOf('mdat');
    hasFaststart = moovIdx !== -1 && (mdatIdx === -1 || moovIdx < mdatIdx);
  } catch {
    hasFaststart = false;
  }
  if (!hasFaststart) {
    issues.push('MP4 faststart (moov atom before mdat) was not detected in header.');
  }

  const decRes = await safeExec(
    ffmpegPath,
    ['-v', 'error', '-i', filePath, '-t', '2', '-f', 'null', '-'],
    10_000,
  );
  const decodableVerified = decRes.ok && decRes.stderr.trim().length === 0;
  if (!decodableVerified) {
    issues.push(`Stream decode check reported errors: ${decRes.stderr.trim()}`);
  }

  return {
    valid: issues.length === 0,
    filePath,
    fileSizeBytes: stat.size,
    durationSec,
    durationDeltaSec,
    videoCodec: vStream?.codec_name ?? 'none',
    width: vStream?.width ?? 0,
    height: vStream?.height ?? 0,
    fps: vStream?.avg_frame_rate ?? vStream?.r_frame_rate ?? '0',
    pixFmt: vStream?.pix_fmt ?? 'unknown',
    colorSpace: vStream?.color_space ?? 'unspecified',
    colorPrimaries: vStream?.color_primaries ?? 'unspecified',
    colorTransfer: vStream?.color_transfer ?? 'unspecified',
    videoBitrateKbps: vStream?.bit_rate ? Math.round(parseInt(vStream.bit_rate, 10) / 1000) : null,
    audioCodec: aStream?.codec_name ?? 'none',
    audioSampleRate: parseInt(aStream?.sample_rate ?? '0', 10) || 0,
    audioChannels: aStream?.channels ?? 0,
    audioBitrateKbps: aStream?.bit_rate ? Math.round(parseInt(aStream.bit_rate, 10) / 1000) : null,
    hasFaststart,
    decodableVerified,
    issues,
  };
};
