import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  CalmSceneMood,
  getCalmCinematicMoodAt,
  getNoirMoodAt,
  getWwiCalmMoodAt,
  SoundtrackMode,
} from '../src/audio/soundEngine';
import { SFX_CUES } from '../src/episode/timelineData';
import { WWI_SFX_CUES } from '../src/episode/wwiTimelineData';
import { EPISODE_EXPORT_REGISTRY, ExportSettings } from '../src/export/exportTypes';
import { resolveMediaBinary } from './exportProbe';

const execFileAsync = promisify(execFile);

const SAMPLE_RATE = 48_000;

/**
 * Encodes a stereo Float32 PCM buffer (-1..1) into a standard 48kHz 16-bit stereo WAV file.
 */
const writeStereoWav = (
  filePath: string,
  left: Float32Array,
  right: Float32Array,
  sampleRate = SAMPLE_RATE,
): void => {
  const numSamples = left.length;
  const blockAlign = 4; // 2 channels * 16-bit
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.allocUnsafe(44 + dataSize);

  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  fs.writeFileSync(filePath, buf);
};

/**
 * Decodes any audio file to interleaved 48kHz stereo Float32 PCM via FFmpeg.
 */
const decodeAudioToStereoFloat = async (
  ffmpegPath: string,
  inputPath: string,
  startSec = 0,
  durationSec?: number,
): Promise<{ left: Float32Array; right: Float32Array }> => {
  const args: string[] = ['-hide_banner', '-loglevel', 'error'];
  if (startSec > 0) {
    args.push('-ss', startSec.toFixed(4));
  }
  args.push('-i', inputPath);
  if (durationSec && durationSec > 0) {
    args.push('-t', durationSec.toFixed(4));
  }
  args.push('-ar', String(SAMPLE_RATE), '-ac', '2', '-f', 'f32le', 'pipe:1');

  const { stdout } = await execFileAsync(ffmpegPath, args, {
    encoding: 'buffer',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });

  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  const floatCount = Math.floor(buf.byteLength / 4);
  const frameCount = Math.floor(floatCount / 2);
  const left = new Float32Array(frameCount);
  const right = new Float32Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    left[i] = buf.readFloatLE(i * 8);
    right[i] = buf.readFloatLE(i * 8 + 4);
  }
  return { left, right };
};

/**
 * Computes the same real-time RMS speech ducking envelope used in Live Preview
 * (`soundEngine.ts`) so narration always remains 100% clear and dominant.
 */
const computeVoiceDuckEnvelope = (
  voLeft: Float32Array,
  voRight: Float32Array,
  numFrames: number,
  soundtrackMode: SoundtrackMode,
): { musicDuck: Float32Array; ambDuck: Float32Array } => {
  const hop = 256;
  const musicDuck = new Float32Array(numFrames);
  const ambDuck = new Float32Array(numFrames);

  let smoothedRms = 0;
  let curMusicDuck = 1.0;
  let curAmbDuck = 1.0;
  const duckDepth = soundtrackMode === 'calm-cinematic' ? 0.56 : 0.44;

  for (let start = 0; start < numFrames; start += hop) {
    const end = Math.min(numFrames, start + hop);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const mono = i < voLeft.length ? 0.5 * (voLeft[i] + voRight[i]) : 0;
      sumSq += mono * mono;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    const coeff = rms > smoothedRms ? 0.22 : 0.05;
    smoothedRms += (rms - smoothedRms) * coeff;

    const speechPresence = Math.min(1, Math.max(0, (smoothedRms - 0.015) / 0.065));
    const targetMusic = 1.0 - speechPresence * duckDepth;
    const targetAmb = 1.0 - speechPresence * 0.25;

    for (let i = start; i < end; i++) {
      curMusicDuck += (targetMusic - curMusicDuck) * 0.0014;
      curAmbDuck += (targetAmb - curAmbDuck) * 0.0012;
      musicDuck[i] = curMusicDuck;
      ambDuck[i] = curAmbDuck;
    }
  }

  return { musicDuck, ambDuck };
};

/**
 * Pure Calm Cinematic PCM Score Synthesizer (1:1 parity with `AmberSoundEngine` calm-cinematic mode):
 * - Warm sine sub-drone + slow-breathing sine/triangle ambient pad + restrained bowed string swell.
 * - Sparse felt-piano motif with velvety 48ms hammer attack and 3.1s natural decay.
 * - Zero sawtooth oscillators, zero repetitive pulse beats, crisp 00:20.0 dead freeze cut.
 */
export const synthesizeCalmCinematicScore = (
  mixL: Float32Array,
  mixR: Float32Array,
  trimStart: number,
  musicVol: number,
  musicDuck?: Float32Array,
  moodResolver: (t: number) => CalmSceneMood = getCalmCinematicMoodAt,
  hasFreezeCut = true,
): void => {
  const numFrames = mixL.length;
  const twoPi = Math.PI * 2;
  const dt = 1 / SAMPLE_RATE;
  const masterGain = Math.max(0, Math.min(1.5, musicVol * 0.62));

  let pDrone = 0;
  let pRoot = 0;
  let pFifth = 0;
  let pAir = 0;
  let pStr = 0;
  let pLfo = 0;
  let lpL = 0;
  let lpR = 0;

  let sDroneGain = 0;
  let sPadGain = 0;
  let sStrGain = 0;
  let sDroneHz = 55;
  let sRootHz = 110;
  let sFifthHz = 164.81;
  let sAirHz = 261.63;
  let sFilterHz = 380;

  // Polyphonic sparse felt-piano voices (up to 4 overlapping decay tails)
  interface PianoVoice {
    active: boolean;
    age: number;
    freq: number;
    gain: number;
    phase1: number;
    phase2: number;
    lp: number;
  }
  const voices: PianoVoice[] = Array.from({ length: 4 }, () => ({
    active: false,
    age: 99,
    freq: 220,
    gain: 0,
    phase1: 0,
    phase2: 0,
    lp: 0,
  }));
  let nextVoice = 0;
  let lastPianoSlot = -1;

  for (let i = 0; i < numFrames; i++) {
    const t = trimStart + i * dt;
    const mood = moodResolver(t);
    const isFreezeCut = hasFreezeCut && t >= 19.95 && t < 20.6;
    const gainAlpha = isFreezeCut ? 0.0014 : 0.000018; // ~1.15s smooth crossfade, 15ms freeze cut
    const pitchAlpha = 0.000025;

    sDroneGain += (mood.droneGain - sDroneGain) * gainAlpha;
    sPadGain += (mood.padGain - sPadGain) * gainAlpha;
    sStrGain += (mood.stringGain - sStrGain) * (gainAlpha * 0.85);
    sDroneHz += (mood.droneHz - sDroneHz) * pitchAlpha;
    sRootHz += (mood.padRootHz - sRootHz) * pitchAlpha;
    sFifthHz += (mood.padFifthHz - sFifthHz) * pitchAlpha;
    sAirHz += (mood.padAirHz - sAirHz) * pitchAlpha;
    sFilterHz += (mood.filterHz - sFilterHz) * gainAlpha;

    pDrone = (pDrone + twoPi * sDroneHz * dt) % twoPi;
    pRoot = (pRoot + twoPi * sRootHz * dt) % twoPi;
    pFifth = (pFifth + twoPi * sFifthHz * dt) % twoPi;
    pAir = (pAir + twoPi * sAirHz * dt) % twoPi;
    pStr = (pStr + twoPi * (sFifthHz * 1.0015) * dt) % twoPi; // Subtle warm stereo detune
    pLfo = (pLfo + twoPi * 0.085 * dt) % twoPi;

    const breath = 0.88 + 0.12 * Math.sin(pLfo);
    const fifthNorm = pFifth / twoPi;
    const triFifth = 1 - 4 * Math.abs(Math.round(fifthNorm - 0.25) - (fifthNorm - 0.25));
    const strNorm = pStr / twoPi;
    const triStr = 1 - 4 * Math.abs(Math.round(strNorm - 0.25) - (strNorm - 0.25));

    const drone = Math.sin(pDrone) * sDroneGain;
    const padL = (Math.sin(pRoot) * 0.52 + triFifth * 0.18 + Math.sin(pAir) * 0.14) * sPadGain * breath;
    const padR = (Math.sin(pRoot + 0.12) * 0.52 + triFifth * 0.18 + Math.sin(pAir + 0.22) * 0.14) * sPadGain * breath;
    const strL = triStr * sStrGain * 0.65;
    const strR = Math.sin(pStr) * sStrGain * 0.65;

    const rc = 1 / (twoPi * Math.max(180, Math.min(800, sFilterHz)));
    const lpAlpha = dt / (rc + dt);
    lpL += (drone + padL + strL - lpL) * lpAlpha;
    lpR += (drone + padR + strR - lpR) * lpAlpha;

    // Sparse felt-piano trigger
    if (mood.pianoNotesHz.length > 0 && mood.pianoGain > 0.01) {
      const slot = Math.floor(t / mood.pianoSpacingSec);
      if (slot !== lastPianoSlot) {
        lastPianoSlot = slot;
        if (slot % 5 !== 4) {
          const idx = (slot * 3 + 1) % mood.pianoNotesHz.length;
          const v = voices[nextVoice];
          nextVoice = (nextVoice + 1) % voices.length;
          v.active = true;
          v.age = 0;
          v.freq = mood.pianoNotesHz[idx];
          v.gain = mood.pianoGain;
          v.phase1 = 0;
          v.phase2 = 0;
          v.lp = 0;
        }
      }
    }

    let pianoL = 0;
    let pianoR = 0;
    for (let k = 0; k < voices.length; k++) {
      const v = voices[k];
      if (!v.active) continue;
      if (v.age > 3.25) {
        v.active = false;
        continue;
      }
      v.phase1 = (v.phase1 + twoPi * v.freq * dt) % twoPi;
      v.phase2 = (v.phase2 + twoPi * (v.freq * 2) * dt) % twoPi;
      const env =
        v.age < 0.048
          ? v.age / 0.048
          : Math.exp(-((v.age - 0.048) / 0.92));
      const raw = (Math.sin(v.phase1) + Math.sin(v.phase2) * 0.16) * env * v.gain;
      const pRc = 1 / (twoPi * Math.min(920, v.freq * 2.4));
      const pAlpha = dt / (pRc + dt);
      v.lp += (raw - v.lp) * pAlpha;
      const pan = k % 2 === 0 ? 0.92 : 1.08;
      pianoL += v.lp * pan;
      pianoR += v.lp * (2 - pan);
      v.age += dt;
    }

    const duck = musicDuck ? musicDuck[i] : 1.0;
    const g = masterGain * duck;
    mixL[i] += (lpL + pianoL) * g;
    mixR[i] += (lpR + pianoR) * g;
  }
};

/**
 * Legacy Noir PCM Score Synthesizer (kept for A/B acoustic comparison and backward parity).
 */
export const synthesizeLegacyNoirScore = (
  mixL: Float32Array,
  mixR: Float32Array,
  trimStart: number,
  musicVol: number,
  musicDuck?: Float32Array,
): void => {
  const numFrames = mixL.length;
  const twoPi = Math.PI * 2;
  const dt = 1 / SAMPLE_RATE;
  const musicMasterGain = Math.max(0, Math.min(1.5, musicVol * 1.35));

  let phaseRoot = 0;
  let phaseFifth = 0;
  let phaseColor = 0;
  let lpStateL = 0;
  let lpStateR = 0;
  let smoothPad = 0;
  let smoothRoot = 55;
  let smoothFifth = 82.41;
  let smoothColor = 130.81;
  let smoothFilter = 640;

  let lastPulseT = -99;
  let pulseAge = 99;
  let pulseAmp = 0;
  let pulseBaseFreq = 82.5;
  let pulsePhase = 0;

  for (let i = 0; i < numFrames; i++) {
    const t = trimStart + i * dt;
    const mood = getNoirMoodAt(t);
    const isFreezeCut = t >= 19.95 && t < 20.6;
    const gainAlpha = isFreezeCut ? 0.0015 : 0.00018;
    const pitchAlpha = 0.00015;

    smoothPad += (mood.padGain - smoothPad) * gainAlpha;
    smoothRoot += (mood.rootHz - smoothRoot) * pitchAlpha;
    smoothFifth += (mood.fifthHz - smoothFifth) * pitchAlpha;
    smoothColor += (mood.colorHz - smoothColor) * pitchAlpha;
    smoothFilter += (mood.filterHz - smoothFilter) * pitchAlpha;

    phaseRoot = (phaseRoot + twoPi * smoothRoot * dt) % twoPi;
    phaseFifth = (phaseFifth + twoPi * smoothFifth * dt) % twoPi;
    phaseColor = (phaseColor + twoPi * smoothColor * dt) % twoPi;

    const oscRoot = Math.sin(phaseRoot) * 0.46;
    const fifthNorm = phaseFifth / twoPi;
    const oscFifth = (1 - 4 * Math.abs(Math.round(fifthNorm - 0.25) - (fifthNorm - 0.25))) * 0.24;
    const oscColor = ((phaseColor / Math.PI) - 1) * 0.11;

    const rawPad = oscRoot + oscFifth + oscColor;
    const rc = 1 / (twoPi * Math.max(120, Math.min(3500, smoothFilter)));
    const lpAlpha = dt / (rc + dt);
    lpStateL += (rawPad - lpStateL) * lpAlpha;
    lpStateR += (rawPad * 0.98 + oscFifth * 0.04 - lpStateR) * lpAlpha;

    let pulseSample = 0;
    if (mood.pulseBpm > 0 && mood.pulseGain > 0.01) {
      const interval = 60 / mood.pulseBpm;
      if (t - lastPulseT >= interval) {
        lastPulseT = t;
        pulseAge = 0;
        pulseAmp = mood.pulseGain * 0.52;
        pulseBaseFreq = mood.rootHz * 1.5;
        pulsePhase = 0;
      }
    }
    if (pulseAge < 0.24) {
      const freq = pulseBaseFreq * Math.pow(0.55, Math.min(1, pulseAge / 0.19));
      pulsePhase += twoPi * Math.max(32, freq) * dt;
      const env =
        pulseAge < 0.018
          ? pulseAge / 0.018
          : Math.exp(-((pulseAge - 0.018) / 0.055));
      pulseSample = Math.sin(pulsePhase) * pulseAmp * env;
      pulseAge += dt;
    }

    const duck = musicDuck ? musicDuck[i] : 1.0;
    const totalGain = musicMasterGain * duck * smoothPad;
    mixL[i] += (lpStateL + pulseSample) * totalGain;
    mixR[i] += (lpStateR + pulseSample) * totalGain;
  }
};

/**
 * Helper for automated acoustic verification: renders an isolated soundtrack WAV segment
 * so QA can measure exact RMS, peak, and VO-to-music headroom with FFmpeg.
 */
export const renderScoreOnlyWav = (
  mode: SoundtrackMode,
  trimStart: number,
  durationSec: number,
  musicVol: number,
  outWavPath: string,
): { rmsDb: number; peakDb: number } => {
  const numFrames = Math.max(1, Math.round(durationSec * SAMPLE_RATE));
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);

  if (mode === 'calm-cinematic') {
    synthesizeCalmCinematicScore(left, right, trimStart, musicVol);
  } else {
    synthesizeLegacyNoirScore(left, right, trimStart, musicVol);
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < numFrames; i++) {
    const m = 0.5 * (left[i] + right[i]);
    sumSq += m * m;
    const a = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sumSq / numFrames);
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;
  const peakDb = peak > 1e-9 ? 20 * Math.log10(peak) : -120;

  writeStereoWav(outWavPath, left, right, SAMPLE_RATE);
  return { rmsDb, peakDb };
};

/**
 * Synthesizes the exact synchronized final 48kHz stereo WAV master mix for export,
 * matching Live Preview 1:1 (defaulting to the new Calm Cinematic Soundtrack).
 */
export const renderSynchronizedAudioMix = async (
  settings: ExportSettings,
  projectRoot: string,
  outWavPath: string,
): Promise<{ durationSec: number; sampleRate: number }> => {
  const ffmpegPath = resolveMediaBinary('ffmpeg');
  const meta = EPISODE_EXPORT_REGISTRY[settings.episodeId];
  const soundtrackMode: SoundtrackMode = settings.soundtrackMode ?? 'calm-cinematic';
  const trimStart = Math.max(0, settings.trimStartSec ?? 0);
  const durationSec =
    settings.trimDurationSec && settings.trimDurationSec > 0
      ? Math.min(settings.trimDurationSec, Math.max(0.5, meta.durationSec - trimStart))
      : Math.max(0.5, meta.durationSec - trimStart);

  const numFrames = Math.max(1, Math.round(durationSec * SAMPLE_RATE));
  const mixL = new Float32Array(numFrames);
  const mixR = new Float32Array(numFrames);

  // 1. Decode Master Voiceover (untouched narrator or approved voiced copy)
  const voiceRel =
    settings.voiceMode === 'voiced' && meta.voicedAudioAsset
      ? meta.voicedAudioAsset
      : meta.originalVoiceAsset;
  const voiceAbs = path.join(projectRoot, 'public', voiceRel.replace(/^\/+/, ''));
  const vo = await decodeAudioToStereoFloat(ffmpegPath, voiceAbs, trimStart, durationSec);

  const voGain = Math.max(0, Math.min(1.5, settings.voVolume));
  const sfxMasterGain = Math.max(0, Math.min(1.5, settings.sfxVolume * 1.45));

  for (let i = 0; i < numFrames; i++) {
    if (i < vo.left.length) {
      mixL[i] += vo.left[i] * voGain;
      mixR[i] += vo.right[i] * voGain;
    }
  }

  const { musicDuck, ambDuck } = computeVoiceDuckEnvelope(
    vo.left,
    vo.right,
    numFrames,
    soundtrackMode,
  );

  if (meta.audioMode === 'stem-tracks') {
    if (meta.sfxStemAsset && settings.sfxVolume > 0.001) {
      const sfxAbs = path.join(projectRoot, 'public', meta.sfxStemAsset.replace(/^\/+/, ''));
      if (fs.existsSync(sfxAbs)) {
        const sfx = await decodeAudioToStereoFloat(ffmpegPath, sfxAbs, trimStart, durationSec);
        const g = Math.min(1.2, settings.sfxVolume * 1.35);
        for (let i = 0; i < Math.min(numFrames, sfx.left.length); i++) {
          mixL[i] += sfx.left[i] * g;
          mixR[i] += sfx.right[i] * g;
        }
      }
    }
    if (meta.musicStemAsset && settings.musicVolume > 0.001) {
      const musAbs = path.join(projectRoot, 'public', meta.musicStemAsset.replace(/^\/+/, ''));
      if (fs.existsSync(musAbs)) {
        const mus = await decodeAudioToStereoFloat(ffmpegPath, musAbs, trimStart, durationSec);
        const g = Math.min(1.2, settings.musicVolume * 1.05);
        for (let i = 0; i < Math.min(numFrames, mus.left.length); i++) {
          const d = musicDuck[i];
          mixL[i] += mus.left[i] * g * d;
          mixR[i] += mus.right[i] * g * d;
        }
      }
    }
  } else {
    const isWwi = settings.episodeId === 'wwi-homecoming';
    const calmResolver = isWwi ? getWwiCalmMoodAt : getCalmCinematicMoodAt;
    const episodeSfxCues = isWwi ? WWI_SFX_CUES : SFX_CUES;

    // 2A. Procedural scene-aware score (Calm Cinematic default, or Legacy Noir A/B)
    if (settings.musicVolume > 0.001) {
      if (soundtrackMode === 'calm-cinematic' || isWwi) {
        synthesizeCalmCinematicScore(
          mixL,
          mixR,
          trimStart,
          settings.musicVolume,
          musicDuck,
          calmResolver,
          !isWwi,
        );
      } else {
        synthesizeLegacyNoirScore(mixL, mixR, trimStart, settings.musicVolume, musicDuck);
      }
    }

    // 2B. Looped room/ambience bed with episode-specific silence curves
    if (settings.sfxVolume > 0.001) {
      const sfxDir = path.join(projectRoot, 'public', 'assets', 'sfx');
      const roomPath = path.join(sfxDir, 'room_tone-e711a45f.mp3');
      const murmurPath = path.join(sfxDir, 'class_murmur-9d579e51.mp3');

      const [roomBuf, murmurBuf] = await Promise.all([
        fs.existsSync(roomPath) ? decodeAudioToStereoFloat(ffmpegPath, roomPath) : Promise.resolve(null),
        fs.existsSync(murmurPath) ? decodeAudioToStereoFloat(ffmpegPath, murmurPath) : Promise.resolve(null),
      ]);

      if (roomBuf || murmurBuf) {
        let smoothAmb = 0;
        const dt = 1 / SAMPLE_RATE;
        for (let i = 0; i < numFrames; i++) {
          const t = trimStart + i * dt;
          const targetAmb =
            soundtrackMode === 'calm-cinematic' || isWwi
              ? calmResolver(t).ambienceGain
              : getNoirMoodAt(t).ambienceGain;
          const isFreezeCut = !isWwi && t >= 19.95 && t < 20.6;
          smoothAmb += (targetAmb - smoothAmb) * (isFreezeCut ? 0.0015 : 0.00018);

          if (smoothAmb > 0.0005) {
            const g = sfxMasterGain * ambDuck[i] * smoothAmb;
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

      // 2C. Sample-accurate one-shot SFX cues
      const activeCues = episodeSfxCues.filter(
        (c) => c.at >= trimStart - 0.05 && c.at < trimStart + durationSec,
      );
      const uniqueClips = Array.from(new Set(activeCues.map((c) => c.clip)));
      const clipCache = new Map<string, { left: Float32Array; right: Float32Array }>();

      await Promise.all(
        uniqueClips.map(async (clip) => {
          const p = path.join(sfxDir, clip);
          if (fs.existsSync(p)) {
            clipCache.set(clip, await decodeAudioToStereoFloat(ffmpegPath, p));
          }
        }),
      );

      for (const cue of activeCues) {
        const buf = clipCache.get(cue.clip);
        if (!buf || buf.left.length === 0) continue;
        const startFrame = Math.max(0, Math.round((cue.at - trimStart) * SAMPLE_RATE));
        const rate = cue.rate ?? 1;
        const gain = (cue.gain ?? 1) * sfxMasterGain;
        const outLen = Math.floor(buf.left.length / rate);

        for (let k = 0; k < outLen; k++) {
          const dst = startFrame + k;
          if (dst >= numFrames) break;
          const srcPos = k * rate;
          const s0 = Math.floor(srcPos);
          const frac = srcPos - s0;
          const s1 = Math.min(buf.left.length - 1, s0 + 1);
          const l = buf.left[s0] * (1 - frac) + buf.left[s1] * frac;
          const r = buf.right[s0] * (1 - frac) + buf.right[s1] * frac;
          mixL[dst] += l * gain;
          mixR[dst] += r * gain;
        }
      }
    }
  }

  // 3. Gentle broadcast-safe soft limiter (-0.3 dBFS ceiling) so peaks never clip
  for (let i = 0; i < numFrames; i++) {
    const l = mixL[i];
    const r = mixR[i];
    if (Math.abs(l) > 0.94) mixL[i] = Math.sign(l) * (0.94 + 0.04 * Math.tanh((Math.abs(l) - 0.94) * 10));
    if (Math.abs(r) > 0.94) mixR[i] = Math.sign(r) * (0.94 + 0.04 * Math.tanh((Math.abs(r) - 0.94) * 10));
  }

  writeStereoWav(outWavPath, mixL, mixR, SAMPLE_RATE);
  return { durationSec, sampleRate: SAMPLE_RATE };
};
