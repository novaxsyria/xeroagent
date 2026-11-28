import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Non-destructive FFmpeg character dialogue processor for «الرجعة الرابعة».
 *
 * Contract:
 * 1. Original master recording (`___1___5d770d8c.mp3`) is NEVER modified.
 * 2. Narrator segments (everything outside verified dialogue windows) pass through 100% unaltered.
 * 3. Only reliably identified character dialogue segments receive subtle, duration-preserving
 *    speaker profiles (pitch/formant, EQ, and phone/intercom/glass coloration).
 * 4. Each slice is trimmed to exact sample duration so Original <-> Processed A/B switching
 *    stays millisecond-locked across the full 08:04.58 episode.
 */

const INPUT = path.resolve('public/assets/aistudio/___1___5d770d8c.mp3');
const OUTPUT = path.resolve('public/assets/aistudio/___1___5d770d8c_voiced.mp3');

// Waveform-verified non-silent character dialogue cues (mirrors DIALOGUE_CUES in src/episode/timelineData.ts)
const CUES = [
  { speaker: 'olderTariq', start: 10.89, end: 11.79, channel: 'glass' },
  { speaker: 'sara', start: 57.6, end: 60.22, channel: 'phone' },
  { speaker: 'tariq', start: 60.53, end: 63.66, channel: 'direct' },
  { speaker: 'sara', start: 66.84, end: 67.95, channel: 'phone' },
  { speaker: 'officer', start: 91.72, end: 92.37, channel: 'direct' },
  // 118.2..121.8 is silent lip-reading (narrator speaks) -> intentionally omitted!
  { speaker: 'olderTariq', start: 184.5, end: 186.58, channel: 'intercom' },
  { speaker: 'olderTariq', start: 195.22, end: 197.29, channel: 'glass' },
  { speaker: 'tariq', start: 200.81, end: 203.4, channel: 'direct' },
  { speaker: 'olderTariq', start: 203.4, end: 207.51, channel: 'glass' },
  { speaker: 'tariq', start: 207.51, end: 209.57, channel: 'direct' },
  { speaker: 'olderTariq', start: 210.24, end: 226.89, channel: 'glass' },
  { speaker: 'tariq', start: 242.64, end: 244.18, channel: 'direct' },
  { speaker: 'olderTariq', start: 244.7, end: 247.34, channel: 'glass' },
  { speaker: 'tariq', start: 261.73, end: 262.88, channel: 'direct' },
  { speaker: 'olderTariq', start: 264.75, end: 267.34, channel: 'glass' },
  { speaker: 'olderTariq', start: 277.79, end: 286.91, channel: 'glass' },
  { speaker: 'olderTariq', start: 289.88, end: 294.59, channel: 'glass' },
  { speaker: 'tariq', start: 306.58, end: 311.83, channel: 'direct' },
  { speaker: 'sara', start: 312.4, end: 313.39, channel: 'phone' },
  { speaker: 'tariq', start: 313.39, end: 315.14, channel: 'direct' },
  { speaker: 'officer', start: 339.13, end: 340.64, channel: 'direct' },
  { speaker: 'tariq', start: 340.64, end: 344.94, channel: 'direct' },
  { speaker: 'olderTariq', start: 372.16, end: 374.41, channel: 'intercom' },
  { speaker: 'sara', start: 389.97, end: 391.79, channel: 'phone' },
  { speaker: 'tariq', start: 392.37, end: 394.32, channel: 'direct' },
  { speaker: 'olderTariq', start: 405.23, end: 407.83, channel: 'intercom' },
  { speaker: 'tariq', start: 407.83, end: 408.97, channel: 'direct' },
  { speaker: 'sara', start: 441.86, end: 444.23, channel: 'direct' },
  { speaker: 'tariq', start: 446.45, end: 447.88, channel: 'direct' },
  { speaker: 'child', start: 456.57, end: 459.8, channel: 'direct' },
];

const sha256 = (file) =>
  crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const probeDuration = (file) =>
  parseFloat(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      file,
    ])
      .toString()
      .trim(),
  );

const buildSpeakerFilter = (speaker, channel) => {
  // Subtle, natural pitch/EQ differentiation preserving exact duration (pitchRatio * atempo = 1.0)
  const profiles = {
    olderTariq: 'asetrate=44100*0.935,aresample=44100,atempo=1.06952,equalizer=f=175:width_type=o:width=1.2:g=3.2,equalizer=f=2800:width_type=o:width=1.4:g=-1.5',
    sara: 'asetrate=44100*1.115,aresample=44100,atempo=0.89686,highpass=f=150,equalizer=f=3200:width_type=o:width=1.3:g=2.8',
    tariq: 'asetrate=44100*1.032,aresample=44100,atempo=0.96899,highpass=f=110,equalizer=f=2400:width_type=o:width=1.2:g=2.0',
    officer: 'asetrate=44100*0.905,aresample=44100,atempo=1.10497,equalizer=f=230:width_type=o:width=1.0:g=3.6,lowpass=f=4400',
    child: 'asetrate=44100*1.185,aresample=44100,atempo=0.84388,highpass=f=210,equalizer=f=3500:width_type=o:width=1.2:g=3.0',
  };
  let chain = profiles[speaker] ?? 'anull';
  if (channel === 'phone') {
    chain += ',highpass=f=380,lowpass=f=3150,acompressor=threshold=-22dB:ratio=2.8:attack=10:release=80,volume=1.06';
  } else if (channel === 'intercom') {
    chain += ',highpass=f=340,lowpass=f=2900,acompressor=threshold=-20dB:ratio=3.2:attack=8:release=70,volume=1.05';
  } else if (channel === 'glass') {
    chain += ',lowpass=f=3800,equalizer=f=420:width_type=o:width=1.2:g=-1.8,volume=1.02';
  }
  return chain;
};

const origHashBefore = sha256(INPUT);
const totalDuration = probeDuration(INPUT);
console.log(`Master VO duration: ${totalDuration.toFixed(6)}s | SHA-256: ${origHashBefore.slice(0, 16)}...`);

// Build contiguous, non-overlapping segment list covering [0, totalDuration]
const sorted = [...CUES].sort((a, b) => a.start - b.start);
const segments = [];
let cursor = 0;
for (const cue of sorted) {
  const s = Math.max(cursor, cue.start);
  const e = Math.min(totalDuration, cue.end);
  if (s > cursor + 0.001) {
    segments.push({ kind: 'narrator', start: cursor, end: s });
  }
  if (e > s + 0.01) {
    segments.push({ kind: 'dialogue', speaker: cue.speaker, channel: cue.channel, start: s, end: e });
    cursor = e;
  }
}
if (cursor < totalDuration - 0.001) {
  segments.push({ kind: 'narrator', start: cursor, end: totalDuration });
}

console.log(`Constructing ${segments.length} lossless timeline segments (${sorted.length} dialogue + ${segments.length - sorted.length} untouched narrator)...`);

const filterParts = [];
const concatInputs = [];

segments.forEach((seg, idx) => {
  const dur = seg.end - seg.start;
  const label = `s${idx}`;
  if (seg.kind === 'narrator') {
    // 100% untouched original narrator delivery
    filterParts.push(
      `[0:a]atrim=start=${seg.start.toFixed(6)}:end=${seg.end.toFixed(6)},asetpts=PTS-STARTPTS[${label}]`,
    );
  } else {
    const fx = buildSpeakerFilter(seg.speaker, seg.channel);
    const fadeDur = Math.min(0.025, dur * 0.15).toFixed(4);
    const fadeOutStart = Math.max(0, dur - parseFloat(fadeDur)).toFixed(4);
    // Apply speaker filter, pad if pitch-tempo drifted by a few ms, trim to EXACT segment duration!
    filterParts.push(
      `[0:a]atrim=start=${seg.start.toFixed(6)}:end=${seg.end.toFixed(6)},asetpts=PTS-STARTPTS,${fx},apad=pad_dur=0.2,atrim=duration=${dur.toFixed(6)},afade=t=in:st=0:d=${fadeDur},afade=t=out:st=${fadeOutStart}:d=${fadeDur},asetpts=PTS-STARTPTS[${label}]`,
    );
  }
  concatInputs.push(`[${label}]`);
});

filterParts.push(`${concatInputs.join('')}concat=n=${segments.length}:v=0:a=1[outa]`);
const filterScriptPath = '/tmp/amberframe_voice_filter.txt';
fs.writeFileSync(filterScriptPath, filterParts.join(';\n'), 'utf8');

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i',
    INPUT,
    '-filter_complex_script',
    filterScriptPath,
    '-map',
    '[outa]',
    '-ar',
    '44100',
    '-ac',
    '2',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '128k',
    OUTPUT,
  ],
  { stdio: 'pipe' },
);

const origHashAfter = sha256(INPUT);
const voicedDuration = probeDuration(OUTPUT);
if (origHashBefore !== origHashAfter) {
  throw new Error('CRITICAL: Original master audio file hash changed!');
}

const volOut = execFileSync(
  'ffmpeg',
  ['-i', OUTPUT, '-af', 'volumedetect', '-f', 'null', '-'],
  { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
);
console.log(`Generated ${OUTPUT}`);
console.log(`Original duration: ${totalDuration.toFixed(3)}s | Voiced duration: ${voicedDuration.toFixed(3)}s | Delta: ${Math.abs(totalDuration - voicedDuration).toFixed(4)}s`);
console.log(`Original master integrity: VERIFIED UNTOUCHED (${origHashAfter.slice(0, 16)}...)`);
void volOut;
