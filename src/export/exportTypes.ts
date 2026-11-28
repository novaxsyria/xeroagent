import { FPS } from '../engine/anim';
import { SubtitlePolicy } from '../engine/subtitles';
import type { EpisodeId } from '../episode/EpisodeStage';
import {
  REWIND_DEFAULT_SUBTITLE_POLICY,
  REWIND_DURATION,
  REWIND_VOICE_URL,
} from '../episode/rewindEpisode';
import {
  DEFAULT_EPISODE_SUBTITLE_POLICY,
  EPISODE_DURATION,
  SFX_CUES,
  SfxCue,
  VOICEOVER_ORIGINAL_URL,
  VOICEOVER_VOICED_URL,
} from '../episode/timelineData';
import {
  WWI_DEFAULT_SUBTITLE_POLICY,
  WWI_DURATION,
  WWI_SFX_CUES,
  WWI_VOICEOVER_URL,
} from '../episode/wwiTimelineData';

export type ExportResolution = '1080p' | '1440p' | '4k';
export type ExportQualityPreset = 'youtube-ultra' | 'high' | 'custom';
export type ExportEncoder = 'nvenc' | 'cpu';
export type ExportVoiceMode = 'voiced' | 'original';
export type NvencPreset = 'p5' | 'p6' | 'p7';
export type CpuPreset = 'medium' | 'slow' | 'slower';
export type MultipassMode = 'fullres' | 'qres' | 'disabled';
export type ExportHostKind = 'local-windows' | 'local-desktop' | 'remote-cloud';

export interface ResolutionSpec {
  id: ExportResolution;
  width: number;
  height: number;
  isUpscaled: boolean;
  label: string;
  badge: string;
  description: string;
}

export const EXPORT_RESOLUTIONS: Record<ExportResolution, ResolutionSpec> = {
  '1080p': {
    id: '1080p',
    width: 1920,
    height: 1080,
    isUpscaled: false,
    label: '1080p Full HD (Native)',
    badge: 'Native 1:1',
    description: 'Native 1920×1080 AmberFrame vector render — sharpest 1:1 master quality.',
  },
  '1440p': {
    id: '1440p',
    width: 2560,
    height: 1440,
    isUpscaled: true,
    label: '1440p QHD (Upscaled from 1080p)',
    badge: 'Upscaled',
    description:
      'Upscaled to 2560×1440 (Lanczos high-precision scaling for YouTube higher bitrate tier — not native 1440p detail).',
  },
  '4k': {
    id: '4k',
    width: 3840,
    height: 2160,
    isUpscaled: true,
    label: '4K UHD (Upscaled from 1080p)',
    badge: 'Upscaled',
    description:
      'Upscaled to 3840×2160 for YouTube high-bitrate VP9/AV1 transcoding — honestly upscaled from the 1080p master, not native 4K detail.',
  },
};

export interface EpisodeExportMeta {
  id: EpisodeId;
  title: string;
  slug: string;
  durationSec: number;
  nativeFps: number;
  supportsVoiceModeToggle: boolean;
  defaultSubtitlePolicy: SubtitlePolicy;
  originalVoiceAsset: string;
  voicedAudioAsset?: string;
  audioMode: 'noir-procedural' | 'stem-tracks';
  sfxStemAsset?: string;
  musicStemAsset?: string;
}

export interface EpisodeExportManifest extends EpisodeExportMeta {
  sfxCues: SfxCue[];
}

/**
 * Shared Episode Export Registry.
 * Any future AmberFrame episode added here automatically inherits the full
 * Local Windows RTX 3060 GPU Export Pipeline, audio sync mixer, and FFprobe verifier.
 */
export const EPISODE_EXPORT_REGISTRY: Record<EpisodeId, EpisodeExportMeta> = {
  'fourth-return': {
    id: 'fourth-return',
    title: 'الرجعة الرابعة (The Fourth Return)',
    slug: 'amberframe-fourth-return',
    durationSec: EPISODE_DURATION,
    nativeFps: FPS,
    supportsVoiceModeToggle: true,
    defaultSubtitlePolicy: DEFAULT_EPISODE_SUBTITLE_POLICY,
    originalVoiceAsset: VOICEOVER_ORIGINAL_URL,
    voicedAudioAsset: VOICEOVER_VOICED_URL,
    audioMode: 'noir-procedural',
  },
  'wwi-homecoming': {
    id: 'wwi-homecoming',
    title: 'الحرب العالمية الأولى — رجعت للبيت… ولقيت العالم تغيّر',
    slug: 'amberframe-wwi-homecoming',
    durationSec: WWI_DURATION,
    nativeFps: FPS,
    supportsVoiceModeToggle: false,
    defaultSubtitlePolicy: WWI_DEFAULT_SUBTITLE_POLICY,
    originalVoiceAsset: WWI_VOICEOVER_URL,
    audioMode: 'noir-procedural',
  },
  rewind: {
    id: 'rewind',
    title: 'Rewind (Reference Episode)',
    slug: 'amberframe-rewind',
    durationSec: REWIND_DURATION,
    nativeFps: FPS,
    supportsVoiceModeToggle: false,
    defaultSubtitlePolicy: REWIND_DEFAULT_SUBTITLE_POLICY,
    originalVoiceAsset: REWIND_VOICE_URL,
    audioMode: 'stem-tracks',
    sfxStemAsset: '/assets/rewind/sfx.mp3',
    musicStemAsset: '/assets/rewind/music.mp3',
  },
};

export const getEpisodeExportManifest = (episodeId: EpisodeId): EpisodeExportManifest => ({
  ...EPISODE_EXPORT_REGISTRY[episodeId],
  sfxCues:
    episodeId === 'fourth-return'
      ? SFX_CUES
      : episodeId === 'wwi-homecoming'
        ? WWI_SFX_CUES
        : [],
});

export interface CustomExportOptions {
  cq: number;
  crf: number;
  nvencPreset: NvencPreset;
  cpuPreset: CpuPreset;
  multipass: MultipassMode;
  audioBitrateKbps: 192 | 256 | 320;
}

export interface ExportSettings {
  episodeId: EpisodeId;
  resolution: ExportResolution;
  fps: number;
  qualityPreset: ExportQualityPreset;
  encoder: ExportEncoder;
  outputDir: string;
  filename: string;
  voiceMode: ExportVoiceMode;
  showSubtitles: boolean;
  subtitlePolicy: SubtitlePolicy;
  voVolume: number;
  sfxVolume: number;
  musicVolume: number;
  /** Soundtrack engine mode ('calm-cinematic' default, or 'legacy-noir' A/B) */
  soundtrackMode?: 'calm-cinematic' | 'legacy-noir';
  custom: CustomExportOptions;
  /** Optional origin URL of the Studio UI when rendering via Local Windows Render Worker. */
  studioBaseUrl?: string;
  /** Authenticated episode manifest passed from Studio UI to Local Windows Worker (avoids remote auth wall). */
  manifest?: EpisodeExportManifest;
  /** Optional Cast Sheet character identity overrides synced to local render stage. */
  characterOverrides?: Record<string, unknown>;
  /** Optional clip window for explicit short test exports only. Undefined = full episode. */
  trimStartSec?: number;
  trimDurationSec?: number;
}

export interface NvencOptionSupport {
  hasEncoderInBuild: boolean;
  hardwareReady: boolean;
  supportedPresets: string[];
  supportsP7: boolean;
  supportsVbr: boolean;
  supportsCq: boolean;
  supportsMultipassFullres: boolean;
  supportsMultipassQres: boolean;
  supportsSpatialAq: boolean;
  supportsAqStrength?: boolean;
  supportsTemporalAq: boolean;
  supportsRcLookahead: boolean;
  supportsTuneHq: boolean;
  supportsHighProfile: boolean;
  probeDetail: string;
}

export interface LiveHardwareTelemetry {
  sampledAt: number;
  hostKind: ExportHostKind;
  hostname: string;
  platform: string;
  workerPid: number;
  chromiumPid: number | null;
  ffmpegPid: number | null;
  /** GPU 3D/2D engine utilization (%) used for Chromium GPU frame rasterization */
  gpuUtilPercent: number | null;
  /** Dedicated NVENC hardware video encoder utilization (%) used by h264_nvenc */
  nvencUtilPercent: number | null;
  gpuMemUsedMb: number | null;
  gpuMemTotalMb: number | null;
  gpuTempC: number | null;
  gpuPowerW: number | null;
  cpuUtilPercent: number | null;
  peakGpuUtilPercent: number | null;
  peakNvencUtilPercent: number | null;
  /** Actual WebGL UNMASKED_RENDERER_WEBGL reported by the active Chromium render page */
  chromiumGpuRenderer: string | null;
  chromiumGpuAccelerated: boolean;
}

export interface HardwareCapabilities {
  hostKind: ExportHostKind;
  hostname: string;
  osRelease: string;
  workerPid: number;
  cloudRenderBlocked: boolean;
  requiresPairingToken?: boolean;
  platform: string;
  ffmpegFound: boolean;
  ffmpegPath: string;
  ffmpegVersion: string;
  ffprobeFound: boolean;
  ffprobePath: string;
  gpuDetected: boolean;
  gpuName: string | null;
  gpuVramMb: number | null;
  driverVersion: string | null;
  isRtx3060Class: boolean;
  nvenc: NvencOptionSupport;
  libx264Available: boolean;
  aacAvailable: boolean;
  rendererAvailable: boolean;
  rendererPath: string | null;
  defaultOutputDir: string;
  canPickNativeFolder: boolean;
  canOpenNativeFolder: boolean;
  recommendedEncoder: ExportEncoder;
  telemetry?: LiveHardwareTelemetry;
}

export interface PreflightCheckItem {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'error';
  detail: string;
}

export interface PreflightReport {
  canProceed: boolean;
  requiresFallbackAck: boolean;
  effectiveEncoder: ExportEncoder;
  resolvedOutputPath: string;
  durationSec: number;
  totalFrames: number;
  estimatedSizeMb: number;
  estimatedBitrateMbps: number;
  freeDiskSpaceMb: number | null;
  ffmpegVideoArgs: string[];
  ffmpegAudioArgs: string[];
  ffmpegCommandPreview: string;
  warnings: string[];
  errors: string[];
  checks: PreflightCheckItem[];
  capabilities: HardwareCapabilities;
}

export interface FFprobeValidationReport {
  valid: boolean;
  filePath: string;
  fileSizeBytes: number;
  durationSec: number;
  durationDeltaSec: number;
  videoCodec: string;
  width: number;
  height: number;
  fps: string;
  pixFmt: string;
  colorSpace: string;
  colorPrimaries: string;
  colorTransfer: string;
  videoBitrateKbps: number | null;
  audioCodec: string;
  audioSampleRate: number;
  audioChannels: number;
  audioBitrateKbps: number | null;
  hasFaststart: boolean;
  decodableVerified: boolean;
  issues: string[];
}

export type ExportJobState =
  | 'queued'
  | 'preparing-audio'
  | 'rendering'
  | 'validating'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface ExportJobStatus {
  jobId: string;
  episodeId: EpisodeId;
  state: ExportJobState;
  stageLabel: string;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  renderFps: number;
  elapsedSec: number;
  etaSec: number | null;
  effectiveEncoder: ExportEncoder;
  outputPath: string;
  error?: string;
  stderrTail?: string;
  validation?: FFprobeValidationReport;
  telemetry?: LiveHardwareTelemetry;
}

export const DEFAULT_CUSTOM_EXPORT_OPTIONS: CustomExportOptions = {
  cq: 16,
  crf: 16,
  nvencPreset: 'p7',
  cpuPreset: 'slow',
  multipass: 'fullres',
  audioBitrateKbps: 320,
};

export const LOCAL_WINDOWS_WORKER_PORT = 47831;
export const LOCAL_WINDOWS_WORKER_URL = `http://127.0.0.1:${LOCAL_WINDOWS_WORKER_PORT}`;

export const buildDefaultFilename = (
  episodeId: EpisodeId,
  resolution: ExportResolution,
  preset: ExportQualityPreset,
): string => {
  const meta = EPISODE_EXPORT_REGISTRY[episodeId];
  const presetTag = preset === 'youtube-ultra' ? 'yt-ultra' : preset;
  return `${meta.slug}_${resolution}_${presetTag}.mp4`;
};

/**
 * Estimates final MP4 size for clean 2D Amber Noir vector animation under
 * constant-quality VBR (CQ 16 / CRF 16). Complex motion & film grain rise naturally
 * without bitrate throttling; 2D flat-shaded frames compress efficiently.
 */
export const estimateExportMetrics = (
  durationSec: number,
  settings: Pick<ExportSettings, 'resolution' | 'qualityPreset' | 'encoder' | 'custom'>,
): { estimatedSizeMb: number; estimatedBitrateMbps: number } => {
  const resFactor =
    settings.resolution === '4k' ? 2.45 : settings.resolution === '1440p' ? 1.55 : 1.0;

  let qualityVal = 16;
  let audioKbps = 320;
  if (settings.qualityPreset === 'high') {
    qualityVal = settings.encoder === 'nvenc' ? 19 : 18;
    audioKbps = 256;
  } else if (settings.qualityPreset === 'custom') {
    qualityVal = settings.encoder === 'nvenc' ? settings.custom.cq : settings.custom.crf;
    audioKbps = settings.custom.audioBitrateKbps;
  }

  // Empirical 2D cinematic animation VBR baseline at 1080p24 CQ/CRF 16 ≈ 11.5 Mbps NVENC / 9.0 Mbps x264
  const base1080Mbps = settings.encoder === 'nvenc' ? 11.5 : 9.0;
  const cqScale = Math.pow(2, (16 - qualityVal) / 6);
  const videoMbps = Math.max(2.0, base1080Mbps * resFactor * cqScale);
  const totalMbps = videoMbps + audioKbps / 1000;
  const estimatedSizeMb = Math.max(1, Math.round((totalMbps * durationSec) / 8));

  return {
    estimatedSizeMb,
    estimatedBitrateMbps: Math.round(totalMbps * 10) / 10,
  };
};
