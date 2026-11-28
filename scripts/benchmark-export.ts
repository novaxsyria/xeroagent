/**
 * AmberFrame Local Render Pipeline Profiler & Benchmark
 *
 * Measures exact per-stage timings (Frame Gen, Capture, Decode/Transfer, FFmpeg Encode/Flush),
 * per-core CPU utilization, and end-to-end FPS on two fixed clips from «الرجعة الرابعة»:
 *   - Simple clip: S12 (50.5s – 52.5s, 48 frames @ 24fps — Watch Macro, no blur/turbulence filters)
 *   - Heavy clip : S01 ( 0.0s –  2.0s, 48 frames @ 24fps — Full StationSet, Cones, LightVeil, afWallTex, Actors, Subtitles)
 *
 * Works identically on Linux dev container (libx264) AND on Windows RTX 3060 PC (h264_nvenc p7 CQ 16).
 */
import { ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { renderSynchronizedAudioMix } from '../server/exportAudio';
import {
  buildValidatedFfmpegArgs,
  probeHardwareCapabilities,
  resolveChromiumPath,
  resolveMediaBinary,
  validateExportWithFfprobe,
} from '../server/exportProbe';
import { DEFAULT_CUSTOM_EXPORT_OPTIONS, ExportSettings } from '../src/export/exportTypes';

const PROJECT_ROOT = process.cwd();
const PORT = Number(process.env.BENCH_PORT) || 3000;

interface ClipSpec {
  id: 'simple' | 'heavy';
  label: string;
  shot: string;
  startSec: number;
  durationSec: number;
  fps: number;
}

const CLIPS: ClipSpec[] = [
  { id: 'simple', label: 'Simple (S12 Watch Macro)', shot: 'S12', startSec: 50.5, durationSec: 2.0, fps: 24 },
  { id: 'heavy', label: 'Heavy (S01 Full Station + Filters + Actors)', shot: 'S01', startSec: 0.0, durationSec: 2.0, fps: 24 },
];

type CaptureMode = 'cdp-png' | 'cdp-jpeg-q98' | 'cdp-webp-lossless' | 'svg-canvas-raw';

class BenchCdp {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data)) as { id?: number; result?: Record<string, unknown>; error?: { message?: string } };
      if (typeof m.id === 'number') {
        const p = this.pending.get(m.id);
        if (p) {
          this.pending.delete(m.id);
          if (m.error) p.reject(new Error(m.error.message || 'CDP error'));
          else p.resolve(m.result ?? {});
        }
      }
    });
  }

  static connect(url: string): Promise<BenchCdp> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const t = setTimeout(() => { ws.close(); reject(new Error('CDP connect timeout')); }, 15_000);
      ws.addEventListener('open', () => { clearTimeout(t); resolve(new BenchCdp(ws)); });
      ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('CDP error')); });
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const writeStream = (stream: NodeJS.WritableStream, buf: Buffer): Promise<void> =>
  new Promise((resolve, reject) => {
    const onErr = (e: Error) => reject(e);
    stream.once('error', onErr);
    const ok = stream.write(buf, () => {
      stream.off('error', onErr);
      if (ok) resolve();
    });
    if (!ok) {
      stream.once('drain', () => {
        stream.off('error', onErr);
        resolve();
      });
    }
  });

const snapshotPerCoreCpu = () =>
  os.cpus().map((c) => ({
    idle: c.times.idle,
    total: c.times.user + c.times.nice + c.times.sys + c.times.irq + c.times.idle,
  }));

const diffPerCoreCpu = (a: ReturnType<typeof snapshotPerCoreCpu>, b: ReturnType<typeof snapshotPerCoreCpu>) => {
  const cores = a.map((s, i) => {
    const dIdle = b[i].idle - s.idle;
    const dTot = b[i].total - s.total;
    return dTot > 0 ? Math.round(((dTot - dIdle) / dTot) * 1000) / 10 : 0;
  });
  const avg = cores.reduce((x, y) => x + y, 0) / Math.max(1, cores.length);
  return { cores, avg: Math.round(avg * 10) / 10 };
};

const launchChrome = async (chromePath: string, profileDir: string): Promise<{ proc: ChildProcess; port: number; wsBrowserUrl: string }> => {
  const isShell = path.basename(chromePath).toLowerCase().includes('headless-shell');
  const args = [
    ...(isShell ? [] : ['--headless=new']),
    ...(process.platform === 'win32'
      ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu-rasterization', '--enable-zero-copy', '--enable-accelerated-2d-canvas', '--ignore-gpu-blocklist']
      : ['--enable-gpu-rasterization', '--enable-accelerated-2d-canvas', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage']),
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1920,1080',
    '--force-device-scale-factor=1',
    'about:blank',
  ];
  const proc = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const { port, wsBrowserUrl } = await new Promise<{ port: number; wsBrowserUrl: string }>((resolve, reject) => {
    let err = '';
    const timer = setTimeout(() => { proc.kill(); reject(new Error(`Chrome timeout: ${err.slice(-200)}`)); }, 15_000);
    proc.stderr?.on('data', (c: Buffer) => {
      err += c.toString('utf8');
      const m = err.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ port: parseInt(m[2], 10), wsBrowserUrl: m[1] });
      }
    });
    proc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited ${code}: ${err.slice(-200)}`)); });
  });
  return { proc, port, wsBrowserUrl };
};

const openPageCdp = async (port: number, url: string, createNew: boolean): Promise<BenchCdp> => {
  let wsUrl = '';
  if (createNew) {
    const r = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    if (r.ok) {
      const target = (await r.json()) as { webSocketDebuggerUrl?: string };
      wsUrl = target.webSocketDebuggerUrl || '';
    }
  } else {
    for (let i = 0; i < 20; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (r.ok) {
          const list = (await r.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
          const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
          if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
        }
      } catch { /* retry */ }
      await sleep(100);
    }
  }
  if (!wsUrl) throw new Error('Could not open Chromium page target');
  const cdp = await BenchCdp.connect(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 9, g: 9, b: 13, a: 1 } });
  await cdp.send('Page.navigate', { url });

  for (let i = 0; i < 200; i++) {
    const r = await cdp.send('Runtime.evaluate', { expression: 'Boolean(window.__AMBERFRAME_EXPORT_READY__)', returnByValue: true });
    if ((r.result as { value?: boolean } | undefined)?.value === true) break;
    await sleep(80);
  }
  await cdp.send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(() => true) : true', awaitPromise: true, returnByValue: true });
  return cdp;
};

interface RunResult {
  clip: string;
  mode: string;
  workers: number;
  frames: number;
  totalSec: number;
  avgFps: number;
  audioMs: number;
  browserInitMs: number;
  avgGenMs: number;
  avgCaptureMs: number;
  avgDecodeMs: number;
  avgWriteMs: number;
  avgFrameBytesKb: number;
  ffmpegFlushMs: number;
  cpuAvgPct: number;
  cpuPerCore: number[];
  valid: boolean;
  outputBytes: number;
}

async function runSingleBench(
  clip: ClipSpec,
  captureMode: CaptureMode,
  concurrency: number,
  fastSetFrame: boolean,
  chromePath: string,
  caps: Awaited<ReturnType<typeof probeHardwareCapabilities>>,
): Promise<RunResult> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-bench-'));
  const outMp4 = path.join(tempDir, `${clip.id}_${captureMode}_w${concurrency}.mp4`);
  const audioWav = path.join(tempDir, 'mix.wav');
  const effectiveEncoder = caps.nvenc.hardwareReady ? 'nvenc' : 'cpu';

  const settings: ExportSettings = {
    episodeId: 'fourth-return',
    resolution: '1080p',
    fps: clip.fps,
    qualityPreset: 'youtube-ultra',
    encoder: effectiveEncoder,
    outputDir: tempDir,
    filename: path.basename(outMp4),
    voiceMode: 'voiced',
    showSubtitles: true,
    subtitlePolicy: { mode: 'windowed', maxDurationSec: 30 },
    voVolume: 1.0,
    sfxVolume: 0.14,
    musicVolume: 0.14,
    soundtrackMode: 'calm-cinematic',
    custom: DEFAULT_CUSTOM_EXPORT_OPTIONS,
    trimStartSec: clip.startSec,
    trimDurationSec: clip.durationSec,
  };

  const totalFrames = Math.round(clip.durationSec * clip.fps);
  const tAudio0 = performance.now();
  await renderSynchronizedAudioMix(settings, PROJECT_ROOT, audioWav);
  const audioMs = performance.now() - tAudio0;

  const tBrowser0 = performance.now();
  const procs: ChildProcess[] = [];
  const cdps: BenchCdp[] = [];

  const q = new URLSearchParams({
    exportFrame: '1',
    episode: 'fourth-return',
    t: clip.startSec.toFixed(4),
    subs: '1',
    subMode: 'windowed',
    subMax: '30',
  });
  const url = `http://127.0.0.1:${PORT}/?${q.toString()}`;

  // Launch 1 Chrome per worker OR multiple tabs? Launch 1 Chrome with N tabs for shared GPU context, or separate procs.
  // Test separate pages in one Chrome first (zero process overhead) vs multi-process if needed.
  const mainProfile = path.join(tempDir, 'prof-0');
  fs.mkdirSync(mainProfile, { recursive: true });
  const ch = await launchChrome(chromePath, mainProfile);
  procs.push(ch.proc);
  for (let w = 0; w < concurrency; w++) {
    cdps.push(await openPageCdp(ch.port, url, w > 0));
  }
  const browserInitMs = performance.now() - tBrowser0;

  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const built = buildValidatedFfmpegArgs(settings, caps, effectiveEncoder);
  const vcodec =
    captureMode === 'cdp-png'
      ? 'png'
      : captureMode === 'cdp-jpeg-q98'
        ? 'mjpeg'
        : captureMode === 'cdp-webp-lossless'
          ? 'webp'
          : 'rawvideo';

  const inputArgs =
    vcodec === 'rawvideo'
      ? ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-framerate', String(clip.fps), '-i', 'pipe:0']
      : ['-f', 'image2pipe', '-vcodec', vcodec, '-framerate', String(clip.fps), '-i', 'pipe:0'];

  const ffmpegArgs = [
    '-y', '-hide_banner', '-loglevel', 'error',
    ...inputArgs,
    '-i', audioWav,
    '-map', '0:v:0', '-map', '1:a:0',
    ...built.videoFilterArgs,
    ...built.videoArgs,
    ...built.audioArgs,
    ...built.containerArgs,
    '-shortest',
    outMp4,
  ];

  const ff = spawn(ffmpegPath, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let ffErr = '';
  ff.stderr?.on('data', (c: Buffer) => { ffErr += c.toString('utf8'); });
  const ffDone = new Promise<number | null>((resolve, reject) => {
    ff.once('error', reject);
    ff.once('close', resolve);
  });

  // Warmup 1 frame (not timed) so JIT/fonts/SVG defs are hot
  await cdps[0].send('Runtime.evaluate', {
    expression: `window.__AMBERFRAME_SET_FRAME__(${clip.startSec.toFixed(6)})`,
    awaitPromise: true,
    returnByValue: true,
  });

  let sumGenMs = 0;
  let sumCapMs = 0;
  let sumDecMs = 0;
  let sumWriteMs = 0;
  let sumBytes = 0;

  const cpuBefore = snapshotPerCoreCpu();
  const tRender0 = performance.now();

  if (concurrency === 1) {
    const cdp = cdps[0];
    for (let i = 0; i < totalFrames; i++) {
      const ft = clip.startSec + i / clip.fps;
      const t0 = performance.now();
      await cdp.send('Runtime.evaluate', {
        expression: fastSetFrame
          ? `window.__AMBERFRAME_SET_FRAME_SYNC__ ? window.__AMBERFRAME_SET_FRAME_SYNC__(${ft.toFixed(6)}) : window.__AMBERFRAME_SET_FRAME__(${ft.toFixed(6)})`
          : `window.__AMBERFRAME_SET_FRAME__(${ft.toFixed(6)})`,
        awaitPromise: true,
        returnByValue: true,
      });
      const t1 = performance.now();
      const capParams: Record<string, unknown> =
        captureMode === 'cdp-jpeg-q98'
          ? { format: 'jpeg', quality: 98, fromSurface: true }
          : captureMode === 'cdp-webp-lossless'
            ? { format: 'webp', quality: 100, fromSurface: true }
            : { format: 'png', fromSurface: true };
      const shot = await cdp.send('Page.captureScreenshot', capParams);
      const t2 = performance.now();
      const buf = Buffer.from(String(shot.data ?? ''), 'base64');
      const t3 = performance.now();
      await writeStream(ff.stdin!, buf);
      const t4 = performance.now();

      sumGenMs += t1 - t0;
      sumCapMs += t2 - t1;
      sumDecMs += t3 - t2;
      sumWriteMs += t4 - t3;
      sumBytes += buf.byteLength;
    }
  } else {
    // Ordered parallel capture queue preserving exact frame index order 0..N-1!
    const readyBufs = new Map<number, Buffer>();
    let nextToAssign = 0;
    let nextToWrite = 0;
    let writeLock = Promise.resolve();

    const flushOrdered = () => {
      writeLock = writeLock.then(async () => {
        while (readyBufs.has(nextToWrite)) {
          const b = readyBufs.get(nextToWrite)!;
          readyBufs.delete(nextToWrite);
          nextToWrite++;
          const tw0 = performance.now();
          await writeStream(ff.stdin!, b);
          sumWriteMs += performance.now() - tw0;
        }
      });
      return writeLock;
    };

    const workerTask = async (cdp: BenchCdp) => {
      while (true) {
        // Bound in-flight reorder buffer to 3 * concurrency frames to keep RAM low
        while (nextToAssign - nextToWrite >= concurrency * 3) {
          await sleep(4);
        }
        const idx = nextToAssign++;
        if (idx >= totalFrames) return;
        const ft = clip.startSec + idx / clip.fps;
        const t0 = performance.now();
        await cdp.send('Runtime.evaluate', {
          expression: `window.__AMBERFRAME_SET_FRAME__(${ft.toFixed(6)})`,
          awaitPromise: true,
          returnByValue: true,
        });
        const t1 = performance.now();
        const capParams: Record<string, unknown> =
          captureMode === 'cdp-jpeg-q98'
            ? { format: 'jpeg', quality: 98, fromSurface: true }
            : captureMode === 'cdp-webp-lossless'
              ? { format: 'webp', quality: 100, fromSurface: true }
              : { format: 'png', fromSurface: true };
        const shot = await cdp.send('Page.captureScreenshot', capParams);
        const t2 = performance.now();
        const buf = Buffer.from(String(shot.data ?? ''), 'base64');
        const t3 = performance.now();

        sumGenMs += t1 - t0;
        sumCapMs += t2 - t1;
        sumDecMs += t3 - t2;
        sumBytes += buf.byteLength;

        readyBufs.set(idx, buf);
        void flushOrdered();
      }
    };

    await Promise.all(cdps.map((c) => workerTask(c)));
    await flushOrdered();
  }

  const tFlush0 = performance.now();
  ff.stdin!.end();
  const code = await ffDone;
  const ffmpegFlushMs = performance.now() - tFlush0;
  const totalRenderMs = performance.now() - tRender0;
  const cpuAfter = snapshotPerCoreCpu();
  const cpuDiff = diffPerCoreCpu(cpuBefore, cpuAfter);

  for (const c of cdps) c.close();
  for (const p of procs) { try { p.kill('SIGKILL'); } catch { /* ignore */ } }

  if (code !== 0) {
    throw new Error(`FFmpeg failed (${code}): ${ffErr}`);
  }

  const val = await validateExportWithFfprobe(outMp4, {
    durationSec: clip.durationSec,
    width: 1920,
    height: 1080,
    fps: clip.fps,
  });

  const outBytes = fs.existsSync(outMp4) ? fs.statSync(outMp4).size : 0;
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch { /* ignore */ }

  return {
    clip: clip.label,
    mode: captureMode,
    workers: concurrency,
    frames: totalFrames,
    totalSec: Math.round((totalRenderMs / 1000) * 100) / 100,
    avgFps: Math.round((totalFrames / (totalRenderMs / 1000)) * 100) / 100,
    audioMs: Math.round(audioMs),
    browserInitMs: Math.round(browserInitMs),
    avgGenMs: Math.round((sumGenMs / totalFrames) * 10) / 10,
    avgCaptureMs: Math.round((sumCapMs / totalFrames) * 10) / 10,
    avgDecodeMs: Math.round((sumDecMs / totalFrames) * 10) / 10,
    avgWriteMs: Math.round((sumWriteMs / totalFrames) * 10) / 10,
    avgFrameBytesKb: Math.round(sumBytes / totalFrames / 1024),
    ffmpegFlushMs: Math.round(ffmpegFlushMs),
    cpuAvgPct: cpuDiff.avg,
    cpuPerCore: cpuDiff.cores,
    valid: val.valid,
    outputBytes: outBytes,
  };
}

async function main() {
  const caps = await probeHardwareCapabilities(true);
  const chromePath = resolveChromiumPath();
  if (!chromePath) throw new Error('No Chromium binary found');

  console.log('=== AmberFrame Render Pipeline Profiler (BASELINE) ===');
  console.log(`Host: ${os.hostname()} | CPUs: ${os.cpus().length} | Encoder: ${caps.nvenc.hardwareReady ? 'h264_nvenc' : 'libx264 (no GPU in container)'}`);
  console.log(`Browser: ${chromePath}`);
  console.log('');

  const results: RunResult[] = [];

  // 1. BASELINE: exact current worker behavior (1 page, cdp-png)
  for (const clip of CLIPS) {
    const r = await runSingleBench(clip, 'cdp-png', 1, false, chromePath, caps);
    results.push(r);
    console.log(
      `[BASELINE w=1 cdp-png] ${clip.shot}: ${r.avgFps} fps (${r.totalSec}s) | gen=${r.avgGenMs}ms cap=${r.avgCaptureMs}ms dec=${r.avgDecodeMs}ms write=${r.avgWriteMs}ms flush=${r.ffmpegFlushMs}ms | frame=${r.avgFrameBytesKb}KB | CPU=${r.cpuAvgPct}% cores=[${r.cpuPerCore.join(',')}] | valid=${r.valid}`,
    );
  }

  // 2. Capture format comparison (1 page: cdp-jpeg-q98)
  for (const clip of CLIPS) {
    const r = await runSingleBench(clip, 'cdp-jpeg-q98', 1, false, chromePath, caps);
    results.push(r);
    console.log(
      `[TEST w=1 cdp-jpeg98]  ${clip.shot}: ${r.avgFps} fps (${r.totalSec}s) | gen=${r.avgGenMs}ms cap=${r.avgCaptureMs}ms dec=${r.avgDecodeMs}ms write=${r.avgWriteMs}ms flush=${r.ffmpegFlushMs}ms | frame=${r.avgFrameBytesKb}KB | CPU=${r.cpuAvgPct}% cores=[${r.cpuPerCore.join(',')}] | valid=${r.valid}`,
    );
  }

  // 3. Concurrency comparison (w=2, w=4 with cdp-png and cdp-jpeg-q98)
  for (const w of [2, 4]) {
    for (const clip of CLIPS) {
      const r = await runSingleBench(clip, 'cdp-png', w, false, chromePath, caps);
      results.push(r);
      console.log(
        `[TEST w=${w} cdp-png]     ${clip.shot}: ${r.avgFps} fps (${r.totalSec}s) | gen=${r.avgGenMs}ms cap=${r.avgCaptureMs}ms dec=${r.avgDecodeMs}ms write=${r.avgWriteMs}ms flush=${r.ffmpegFlushMs}ms | frame=${r.avgFrameBytesKb}KB | CPU=${r.cpuAvgPct}% cores=[${r.cpuPerCore.join(',')}] | valid=${r.valid}`,
      );
    }
  }

  console.log('\nJSON_SUMMARY:' + JSON.stringify(results));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
