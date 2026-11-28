/**
 * EXPLICIT-ONLY Local GPU Export Verification Script (`npm run test:gpu-export`).
 *
 * SAFETY RULE:
 * - NEVER run automatically during `npm test`, `npm run dev`, or build checks.
 * - Requires explicit `--confirm` flag to actually render a short 3-second test clip
 *   and validate it with FFprobe. Without `--confirm`, runs read-only capability &
 *   preflight inspection only.
 */
import path from 'node:path';
import { EpisodeId } from '../src/episode/EpisodeStage';
import {
  DEFAULT_CUSTOM_EXPORT_OPTIONS,
  EPISODE_EXPORT_REGISTRY,
  ExportEncoder,
  ExportResolution,
  ExportSettings,
} from '../src/export/exportTypes';
import { exportJobManager } from '../server/exportPipeline';
import { probeHardwareCapabilities, runExportPreflight } from '../server/exportProbe';

const args = process.argv.slice(2);
const hasConfirm = args.includes('--confirm');
const allowCpuFallback = args.includes('--allow-cpu-fallback');
const episodeArg = (args.find((a) => a.startsWith('--episode='))?.split('=')[1] ??
  'fourth-return') as EpisodeId;
const resArg = (args.find((a) => a.startsWith('--resolution='))?.split('=')[1] ??
  '1080p') as ExportResolution;
const encArg = (args.find((a) => a.startsWith('--encoder='))?.split('=')[1] ??
  'nvenc') as ExportEncoder;
const portArg = Number(args.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 3000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const projectRoot = process.cwd();
  const caps = await probeHardwareCapabilities(true);
  const meta = EPISODE_EXPORT_REGISTRY[episodeArg];
  if (!meta) {
    throw new Error(`Unknown episode: ${episodeArg}`);
  }

  const settings: ExportSettings = {
    episodeId: episodeArg,
    resolution: resArg,
    fps: meta.nativeFps,
    qualityPreset: 'youtube-ultra',
    encoder: encArg,
    outputDir: path.join(caps.defaultOutputDir, 'gpu-export-test'),
    filename: `${meta.slug}_${resArg}_short-test-3s.mp4`,
    voiceMode: meta.supportsVoiceModeToggle ? 'voiced' : 'original',
    showSubtitles: true,
    subtitlePolicy: meta.defaultSubtitlePolicy,
    voVolume: 1.0,
    sfxVolume: 0.14,
    musicVolume: 0.14,
    custom: DEFAULT_CUSTOM_EXPORT_OPTIONS,
    trimStartSec: 0,
    trimDurationSec: 3.0,
  };

  const preflight = await runExportPreflight(settings, projectRoot);
  console.log('\n=== AmberFrame Local GPU Export Preflight (Read-Only) ===');
  console.log(`Platform:   ${caps.platform}`);
  console.log(`GPU:        ${caps.gpuName ?? 'None detected'} (${caps.gpuVramMb ?? 0} MB VRAM)`);
  console.log(`FFmpeg:     ${caps.ffmpegVersion} (${caps.ffmpegPath})`);
  console.log(`NVENC:      ${caps.nvenc.probeDetail}`);
  console.log(`Encoder:    ${preflight.effectiveEncoder}`);
  console.log(`Output:     ${preflight.resolvedOutputPath}`);
  console.log(`FFmpeg Cmd: ${preflight.ffmpegCommandPreview}`);

  if (preflight.warnings.length > 0) {
    console.log('Warnings:');
    for (const w of preflight.warnings) console.log(`  - ${w}`);
  }
  if (preflight.errors.length > 0) {
    console.error('Errors:');
    for (const e of preflight.errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  if (!hasConfirm) {
    console.log(
      '\nRead-only preflight complete. No video was exported.\n' +
        'To explicitly run a 3-second local test export against your running studio server:\n' +
        '  npm run test:gpu-export -- --confirm\n' +
        '(Add --allow-cpu-fallback if testing on a machine without an NVIDIA GPU.)\n',
    );
    return;
  }

  console.log('\nStarting explicit 3-second test export...');
  const started = await exportJobManager.startJob(settings, projectRoot, portArg, allowCpuFallback);
  if (!started.ok) {
    console.error(`Failed to start export: ${started.error}`);
    process.exit(1);
  }

  const jobId = started.job.jobId;
  while (true) {
    const st = exportJobManager.getJob(jobId);
    if (!st) break;
    process.stdout.write(
      `\r[${st.state}] ${st.percent}% | Frame ${st.currentFrame}/${st.totalFrames} | ${st.renderFps} fps | ${st.elapsedSec}s   `,
    );
    if (st.state === 'completed' || st.state === 'failed' || st.state === 'cancelled') {
      console.log('\n');
      if (st.state === 'completed' && st.validation) {
        console.log('FFprobe Validation PASSED:', JSON.stringify(st.validation, null, 2));
        return;
      }
      console.error('Export did not succeed:', st.error);
      process.exit(1);
    }
    await sleep(300);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
