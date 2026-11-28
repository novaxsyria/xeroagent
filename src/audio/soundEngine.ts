import { SFX_CUES, SfxCue, VERIFIED_FREEZE_TIME } from '../episode/timelineData';
import { WWI_SFX_CUES } from '../episode/wwiTimelineData';

export type EpisodeAudioMode = 'noir-procedural' | 'stem-tracks';
export type SoundtrackMode = 'calm-cinematic' | 'legacy-noir';
export type CinematicGenre =
  | 'minimal-silence'
  | 'sci-fi-ambient'
  | 'restrained-suspense'
  | 'emotional-warm'
  | 'noir-stillness';

export interface EpisodeAudioConfig {
  id: string;
  mode: EpisodeAudioMode;
  sfxCues: SfxCue[];
  /** Optional pre-rendered SFX & Music stem URLs (used by reference episode Rewind) */
  sfxTrackUrl?: string;
  musicTrackUrl?: string;
  /** Exact freeze silence window [start, end] where ambience & score cut dead */
  freezeWindow?: [number, number];
  /** Optional episode-specific Calm Cinematic mood resolver */
  moodResolver?: (t: number) => CalmSceneMood;
}

export const FOURTH_RETURN_AUDIO_CONFIG: EpisodeAudioConfig = {
  id: 'fourth-return',
  mode: 'noir-procedural',
  sfxCues: SFX_CUES,
  freezeWindow: [VERIFIED_FREEZE_TIME - 0.05, 35.0],
};

export const REWIND_AUDIO_CONFIG: EpisodeAudioConfig = {
  id: 'rewind',
  mode: 'stem-tracks',
  sfxCues: [],
  sfxTrackUrl: '/assets/rewind/sfx.mp3',
  musicTrackUrl: '/assets/rewind/music.mp3',
};

export interface SceneMood {
  label: string;
  rootHz: number;
  fifthHz: number;
  colorHz: number;
  padGain: number;
  pulseBpm: number;
  pulseGain: number;
  filterHz: number;
  ambienceGain: number;
}

export interface CalmSceneMood {
  label: string;
  genre: CinematicGenre;
  /** Low warm sine sub-drone frequency (Hz) */
  droneHz: number;
  /** Soft ambient pad root & fifth/air harmonic frequencies (Hz) */
  padRootHz: number;
  padFifthHz: number;
  padAirHz: number;
  /** Calm ambient pad level (0..0.48) — strictly restrained below narration */
  padGain: number;
  /** Subtle low drone level (0..0.34) */
  droneGain: number;
  /** Restrained bowed string swell level for emotional beats (0..0.32) */
  stringGain: number;
  /** Warm low-pass cutoff (240..580 Hz) — zero harsh high frequencies */
  filterHz: number;
  /** Sparse felt-piano palette (Hz) — played gently every `pianoSpacingSec` with generous silence */
  pianoNotesHz: readonly number[];
  pianoSpacingSec: number;
  pianoGain: number;
  /** Station/environment ambience gain (0..0.55) */
  ambienceGain: number;
}

/**
 * Permanent Calm Cinematic Soundtrack mood curve for «الرجعة الرابعة».
 * Design rules inherited by all future AmberFrame stories:
 * - Soft ambient pads, sparse felt-piano notes, restrained bowed strings, gentle sub-drone.
 * - ZERO harsh sawtooth oscillators, ZERO repetitive rhythmic percussion/beats, ZERO sudden volume jumps.
 * - Intentional breathing silence (including exact 00:20.0–00:26.15 dead freeze cut).
 * - Smooth crossfades (1.8s–2.6s) between story acts so narration remains 100% dominant.
 */
export const getCalmCinematicMoodAt = (t: number): CalmSceneMood => {
  // Exact 00:20.0 freeze -> crisp intentional dead silence (00:19.95..00:26.15)
  if (t >= 19.95 && t < 26.15) {
    return {
      label: 'Dead Freeze Silence',
      genre: 'minimal-silence',
      droneHz: 55,
      padRootHz: 110,
      padFifthHz: 164.81,
      padAirHz: 220,
      padGain: 0.0,
      droneGain: 0.0,
      stringGain: 0.0,
      filterHz: 240,
      pianoNotesHz: [],
      pianoSpacingSec: 99,
      pianoGain: 0.0,
      ambienceGain: 0.0,
    };
  }

  // Watch reveal (00:26.15..00:35.0): eerie whisper-quiet stillness + mysterious soft shimmer, ZERO station noise
  if (t >= 26.15 && t < 35.0) {
    return {
      label: 'Watch Stillness',
      genre: 'sci-fi-ambient',
      droneHz: 55, // A1
      padRootHz: 110, // A2
      padFifthHz: 164.81, // E3
      padAirHz: 246.94, // B3 (suspended 9th mystery)
      padGain: 0.22,
      droneGain: 0.16,
      stringGain: 0.06,
      filterHz: 390,
      pianoNotesHz: [329.63, 246.94, 220.0], // E4, B3, A3 sparse
      pianoSpacingSec: 4.4,
      pianoGain: 0.18,
      ambienceGain: 0.0,
    };
  }

  // Opening platform atmosphere (00:00..00:19.95): quiet late-night air -> restrained tension rise (no harsh crash synth)
  if (t < 19.95) {
    const rise = Math.min(1, t / 18.0);
    return {
      label: 'Opening Stillness',
      genre: 'noir-stillness',
      droneHz: 55, // A1
      padRootHz: 110, // A2
      padFifthHz: 164.81, // E3
      padAirHz: t > 11.8 ? 233.08 : 261.63, // Bb3 subtle dread vs C4
      padGain: 0.24 + rise * 0.12,
      droneGain: 0.14 + rise * 0.14,
      stringGain: 0.05 + rise * 0.08,
      filterHz: 340 + rise * 120,
      pianoNotesHz: [220.0, 261.63, 329.63, 293.66], // Am9 sparse
      pianoSpacingSec: 5.2,
      pianoGain: 0.17,
      ambienceGain: 0.36 + rise * 0.22,
    };
  }

  // Loop 1: Time-loop discovery -> false relief -> blue fracture (00:35..02:10.5)
  if (t < 130.5) {
    const fracture = t >= 82.0;
    const relief = t >= 74.0 && t < 82.0;
    if (relief) {
      return {
        label: 'Quiet Relief',
        genre: 'emotional-warm',
        droneHz: 65.41, // C2
        padRootHz: 130.81, // C3
        padFifthHz: 196.0, // G3
        padAirHz: 329.63, // E4
        padGain: 0.28,
        droneGain: 0.1,
        stringGain: 0.18,
        filterHz: 460,
        pianoNotesHz: [261.63, 329.63, 392.0, 493.88], // Cmaj7 gentle
        pianoSpacingSec: 4.8,
        pianoGain: 0.18,
        ambienceGain: 0.34,
      };
    }
    if (fracture) {
      return {
        label: 'Temporal Drift',
        genre: 'sci-fi-ambient',
        droneHz: 49.0, // G1
        padRootHz: 98.0, // G2
        padFifthHz: 146.83, // D3
        padAirHz: 233.08, // Bb3
        padGain: 0.3,
        droneGain: 0.22,
        stringGain: 0.1,
        filterHz: 420,
        pianoNotesHz: [293.66, 349.23, 233.08, 196.0], // Gm7 airy
        pianoSpacingSec: 5.6,
        pianoGain: 0.16,
        ambienceGain: 0.38,
      };
    }
    return {
      label: 'Loop 1 Atmosphere',
      genre: 'sci-fi-ambient',
      droneHz: 58.27, // Bb1
      padRootHz: 116.54, // Bb2
      padFifthHz: 174.61, // F3
      padAirHz: 261.63, // C4
      padGain: 0.26,
      droneGain: 0.16,
      stringGain: 0.08,
      filterHz: 400,
      pianoNotesHz: [261.63, 233.08, 349.23, 293.66], // Bb sus2
      pianoSpacingSec: 5.4,
      pianoGain: 0.16,
      ambienceGain: 0.36,
    };
  }

  // Loop 2: Shadowing Grey Coat Man & underground vault (02:10.5..05:01.8)
  if (t < 301.8) {
    const inVault = t >= 158.0;
    const collapse = t >= 267.8;
    return {
      label: collapse ? 'Vault Tension' : inVault ? 'Subterranean Stillness' : 'Quiet Pursuit',
      genre: 'restrained-suspense',
      droneHz: collapse ? 46.25 : inVault ? 51.91 : 55.0,
      padRootHz: collapse ? 92.5 : inVault ? 103.83 : 110.0,
      padFifthHz: collapse ? 138.59 : inVault ? 155.56 : 164.81,
      padAirHz: collapse ? 220.0 : inVault ? 246.94 : 261.63,
      padGain: collapse ? 0.32 : inVault ? 0.24 : 0.26,
      droneGain: collapse ? 0.26 : inVault ? 0.22 : 0.16,
      stringGain: collapse ? 0.14 : 0.06,
      filterHz: collapse ? 430 : inVault ? 320 : 370,
      pianoNotesHz: inVault ? [207.65, 246.94, 311.13] : [220.0, 261.63, 293.66, 329.63],
      pianoSpacingSec: inVault ? 6.8 : 5.8,
      pianoGain: inVault ? 0.14 : 0.16,
      ambienceGain: inVault ? 0.14 : 0.34,
    };
  }

  // Loop 3 Climax: Control room & rift sealing (05:01.8..07:13.0)
  if (t < 433.0) {
    const sealed = t >= 413.0;
    return {
      label: sealed ? 'Timelines Sealed' : 'Rift Resolution',
      genre: sealed ? 'emotional-warm' : 'sci-fi-ambient',
      droneHz: sealed ? 65.41 : 55.0,
      padRootHz: sealed ? 130.81 : 110.0,
      padFifthHz: sealed ? 196.0 : 164.81,
      padAirHz: sealed ? 329.63 : 246.94,
      padGain: sealed ? 0.28 : 0.34,
      droneGain: sealed ? 0.12 : 0.24,
      stringGain: sealed ? 0.22 : 0.16,
      filterHz: sealed ? 480 : 450,
      pianoNotesHz: sealed ? [261.63, 329.63, 392.0, 523.25] : [220.0, 293.66, 329.63, 392.0],
      pianoSpacingSec: sealed ? 4.6 : 5.2,
      pianoGain: 0.18,
      ambienceGain: sealed ? 0.12 : 0.28,
    };
  }

  // Finale: Sara reunion warmth -> 4th Return quiet chilling twist (07:13.0..08:04.6)
  const twist = t >= 454.2;
  if (twist) {
    const fadeOut = Math.max(0.15, 1 - Math.max(0, t - 472) / 14);
    return {
      label: 'The 4th Return Echo',
      genre: 'noir-stillness',
      droneHz: 51.91, // Ab1 quiet dread
      padRootHz: 103.83,
      padFifthHz: 146.83, // Suspended tritone whisper
      padAirHz: 233.08,
      padGain: 0.24 * fadeOut,
      droneGain: 0.2 * fadeOut,
      stringGain: 0.08 * fadeOut,
      filterHz: 340,
      pianoNotesHz: [233.08, 207.65, 196.0],
      pianoSpacingSec: 6.4,
      pianoGain: 0.15 * fadeOut,
      ambienceGain: 0.12 * fadeOut,
    };
  }

  return {
    label: 'Sara Reunion Warmth',
    genre: 'emotional-warm',
    droneHz: 65.41, // C2
    padRootHz: 130.81, // C3
    padFifthHz: 196.0, // G3
    padAirHz: 329.63, // E4
    padGain: 0.3,
    droneGain: 0.1,
    stringGain: 0.24,
    filterHz: 500,
    pianoNotesHz: [261.63, 329.63, 392.0, 440.0, 523.25], // Warm C6/9
    pianoSpacingSec: 4.5,
    pianoGain: 0.19,
    ambienceGain: 0.18,
  };
};

/**
 * Calm Historical Soundtrack mood curve for «الحرب العالمية الأولى | رجعت للبيت… ولقيت العالم تغيّر».
 * - Muted felt piano + restrained warm cello/string swell + soft room/wind air.
 * - ZERO military drums, ZERO synthetic battle beats, ZERO melodrama.
 * - Intentional complete silence over three devastating grief beats:
 *   1. Mother's opening question (00:04.8..00:13.0)
 *   2. Salem's death at Gaza (03:58.5..04:08.0)
 *   3. News of Maryam's death & opening her letter (05:28.0..05:50.2)
 *   -> Re-enters tenderly after Yusuf breaks the bread (05:50.5+) and echoes Maryam's motif in the closing silence.
 */
export const getWwiCalmMoodAt = (t: number): CalmSceneMood => {
  // 1. Mother's opening question: pure silence + faint room air only
  if (t >= 4.8 && t < 13.0) {
    return {
      label: "Mother's Question (Silence)",
      genre: 'minimal-silence',
      droneHz: 55,
      padRootHz: 110,
      padFifthHz: 164.81,
      padAirHz: 220,
      padGain: 0.0,
      droneGain: 0.0,
      stringGain: 0.0,
      filterHz: 240,
      pianoNotesHz: [],
      pianoSpacingSec: 99,
      pianoGain: 0.0,
      ambienceGain: 0.07,
    };
  }

  // 2. Salem's death in Gaza: music drops completely out
  if (t >= 238.5 && t < 248.0) {
    return {
      label: "Salem's Silence",
      genre: 'minimal-silence',
      droneHz: 49.0,
      padRootHz: 98.0,
      padFifthHz: 146.83,
      padAirHz: 196.0,
      padGain: 0.0,
      droneGain: 0.0,
      stringGain: 0.0,
      filterHz: 230,
      pianoNotesHz: [],
      pianoSpacingSec: 99,
      pianoGain: 0.0,
      ambienceGain: 0.08,
    };
  }

  // 3. Maryam's death news & reading her folded letter: absolute quiet
  if (t >= 328.0 && t < 350.2) {
    return {
      label: "Maryam's Letter (Silence)",
      genre: 'minimal-silence',
      droneHz: 55,
      padRootHz: 110,
      padFifthHz: 164.81,
      padAirHz: 220,
      padGain: 0.0,
      droneGain: 0.0,
      stringGain: 0.0,
      filterHz: 220,
      pianoNotesHz: [],
      pianoSpacingSec: 99,
      pianoGain: 0.0,
      ambienceGain: 0.05,
    };
  }

  // Opening bread & threshold (00:00..00:04.8 & 00:13.0..00:35.0): bare D-minor acoustic stillness
  if (t < 35.0) {
    return {
      label: 'Beirut Threshold Stillness',
      genre: 'noir-stillness',
      droneHz: 73.42, // D2
      padRootHz: 146.83, // D3
      padFifthHz: 220.0, // A3
      padAirHz: 293.66, // D4
      padGain: 0.16,
      droneGain: 0.09,
      stringGain: 0.1,
      filterHz: 330,
      pianoNotesHz: [293.66, 329.63, 261.63, 220.0], // Dm9 sparse felt piano
      pianoSpacingSec: 5.8,
      pianoGain: 0.15,
      ambienceGain: 0.16,
    };
  }

  // Act 2: Beirut 1914 warm golden memory (00:35..01:26) — Maryam's warm D-major / F-major motif
  if (t < 86.0) {
    return {
      label: 'Beirut 1914 Warmth',
      genre: 'emotional-warm',
      droneHz: 65.41, // C2
      padRootHz: 130.81, // C3
      padFifthHz: 196.0, // G3
      padAirHz: 329.63, // E4
      padGain: 0.24,
      droneGain: 0.08,
      stringGain: 0.18,
      filterHz: 430,
      pianoNotesHz: [261.63, 293.66, 329.63, 392.0, 440.0], // Warm C6/9 pastoral motif
      pianoSpacingSec: 4.8,
      pianoGain: 0.17,
      ambienceGain: 0.22,
    };
  }

  // Act 3: Sarajevo & Mobilization Seferberlik (01:26..02:27) — restrained darkening cello
  if (t < 147.0) {
    return {
      label: 'Summer 1914 Mobilization',
      genre: 'restrained-suspense',
      droneHz: 55.0, // A1
      padRootHz: 110.0, // A2
      padFifthHz: 164.81, // E3
      padAirHz: 246.94, // B3
      padGain: 0.22,
      droneGain: 0.15,
      stringGain: 0.14,
      filterHz: 340,
      pianoNotesHz: [220.0, 261.63, 246.94, 196.0],
      pianoSpacingSec: 6.0,
      pianoGain: 0.14,
      ambienceGain: 0.2,
    };
  }

  // Act 4: Sinai, Suez & European Trenches archival (02:27..03:41.5) — wind-worn desert cello
  if (t < 221.5) {
    const trenches = t >= 177.0 && t < 204.0;
    return {
      label: trenches ? 'Archival Trenches' : 'Sinai Desert Crossing',
      genre: 'restrained-suspense',
      droneHz: trenches ? 49.0 : 58.27, // G1 / Bb1
      padRootHz: trenches ? 98.0 : 116.54,
      padFifthHz: trenches ? 146.83 : 174.61,
      padAirHz: trenches ? 220.0 : 261.63,
      padGain: 0.22,
      droneGain: trenches ? 0.19 : 0.15,
      stringGain: 0.14,
      filterHz: trenches ? 300 : 340,
      pianoNotesHz: trenches ? [196.0, 233.08, 220.0] : [233.08, 261.63, 293.66, 220.0],
      pianoSpacingSec: 6.4,
      pianoGain: 0.13,
      ambienceGain: trenches ? 0.22 : 0.24,
    };
  }

  // Act 5: Gaza 1917 & Field Hospital (03:41.5..04:41.5) — solemn elegiac cello
  if (t < 281.5) {
    const hospital = t >= 261.0;
    return {
      label: hospital ? 'Field Hospital Fog' : 'Gaza Autumn 1917',
      genre: 'noir-stillness',
      droneHz: hospital ? 51.91 : 55.0,
      padRootHz: hospital ? 103.83 : 110.0,
      padFifthHz: hospital ? 155.56 : 164.81,
      padAirHz: hospital ? 233.08 : 246.94,
      padGain: hospital ? 0.18 : 0.23,
      droneGain: hospital ? 0.12 : 0.17,
      stringGain: hospital ? 0.14 : 0.18,
      filterHz: hospital ? 310 : 350,
      pianoNotesHz: [220.0, 246.94, 261.63, 196.0],
      pianoSpacingSec: 6.6,
      pianoGain: 0.12,
      ambienceGain: hospital ? 0.12 : 0.2,
    };
  }

  // Act 6: Armistice & Return to Beirut (04:41.5..05:28.0) — quiet bittersweet dusk
  if (t < 328.0) {
    return {
      label: 'Armistice & Changed Beirut',
      genre: 'noir-stillness',
      droneHz: 61.74, // B1
      padRootHz: 123.47, // B2
      padFifthHz: 185.0, // F#3
      padAirHz: 293.66, // D4
      padGain: 0.2,
      droneGain: 0.12,
      stringGain: 0.16,
      filterHz: 360,
      pianoNotesHz: [293.66, 246.94, 220.0, 261.63],
      pianoSpacingSec: 5.8,
      pianoGain: 0.14,
      ambienceGain: 0.16,
    };
  }

  // Act 7: Breaking the Bread & Living On (05:50.2..06:34.0) — tender warm cello + piano return
  if (t < 394.0) {
    return {
      label: 'Breaking the Bread',
      genre: 'emotional-warm',
      droneHz: 65.41, // C2
      padRootHz: 130.81, // C3
      padFifthHz: 196.0, // G3
      padAirHz: 329.63, // E4
      padGain: 0.25,
      droneGain: 0.09,
      stringGain: 0.22,
      filterHz: 440,
      pianoNotesHz: [261.63, 329.63, 392.0, 440.0], // Warm echo of 1914 Beirut
      pianoSpacingSec: 5.0,
      pianoGain: 0.17,
      ambienceGain: 0.12,
    };
  }

  // Act 8: Epilogue 1939 & Final Quiet Echo of Maryam's Motif (06:34.0..07:04.132)
  const fadeOut = Math.max(0.18, 1 - Math.max(0, t - 416.0) / 10.0);
  return {
    label: t >= 412.0 ? "Maryam's Motif Echo" : 'Beirut 1939 Epilogue',
    genre: 'emotional-warm',
    droneHz: 65.41,
    padRootHz: 130.81,
    padFifthHz: 196.0,
    padAirHz: 293.66, // D4 wistful suspended 9th
    padGain: 0.22 * fadeOut,
    droneGain: 0.08 * fadeOut,
    stringGain: 0.18 * fadeOut,
    filterHz: 390,
    pianoNotesHz: [329.63, 293.66, 261.63, 220.0],
    pianoSpacingSec: 5.4,
    pianoGain: 0.16 * fadeOut,
    ambienceGain: 0.1 * fadeOut,
  };
};

export const WWI_AUDIO_CONFIG: EpisodeAudioConfig = {
  id: 'wwi-homecoming',
  mode: 'noir-procedural',
  sfxCues: WWI_SFX_CUES,
  moodResolver: getWwiCalmMoodAt,
};

/**
 * Legacy Noir score mood resolver (kept ONLY for instant A/B comparison against the new Calm Cinematic Score).
 */
export const getNoirMoodAt = (t: number): SceneMood => {
  if (t >= 19.95 && t < 26.15) {
    return {
      label: 'Dead Freeze Silence',
      rootHz: 55,
      fifthHz: 82.41,
      colorHz: 110,
      padGain: 0.0,
      pulseBpm: 0,
      pulseGain: 0.0,
      filterHz: 240,
      ambienceGain: 0.0,
    };
  }
  if (t >= 26.15 && t < 35.0) {
    return {
      label: 'Watch Heartbeat',
      rootHz: 55,
      fifthHz: 82.41,
      colorHz: 130.81,
      padGain: 0.42,
      pulseBpm: 80,
      pulseGain: 0.72,
      filterHz: 620,
      ambienceGain: 0.0,
    };
  }
  if (t < 19.95) {
    const urgency = Math.min(1, t / 18.0);
    return {
      label: 'Opening Tension',
      rootHz: 55,
      fifthHz: 82.41,
      colorHz: t > 11.8 ? 116.54 : 130.81,
      padGain: 0.48 + urgency * 0.34,
      pulseBpm: t > 8.5 ? 104 : 68,
      pulseGain: 0.16 + urgency * 0.42,
      filterHz: 560 + urgency * 540,
      ambienceGain: 0.42 + urgency * 0.44,
    };
  }
  if (t < 130.5) {
    const fracture = t >= 82.0;
    const relief = t >= 74.0 && t < 82.0;
    return {
      label: fracture ? 'Temporal Fracture' : relief ? 'False Relief' : 'Loop 1 Urgency',
      rootHz: fracture ? 49.0 : relief ? 65.41 : 58.27,
      fifthHz: fracture ? 73.42 : relief ? 98.0 : 87.31,
      colorHz: fracture ? 116.54 : relief ? 164.81 : 138.59,
      padGain: fracture ? 0.8 : relief ? 0.52 : 0.62,
      pulseBpm: fracture ? 116 : relief ? 0 : 94,
      pulseGain: fracture ? 0.48 : relief ? 0 : 0.28,
      filterHz: fracture ? 980 : relief ? 760 : 720,
      ambienceGain: fracture ? 0.56 : 0.46,
    };
  }
  if (t < 301.8) {
    const inVault = t >= 158.0;
    const collapse = t >= 267.8;
    return {
      label: collapse ? 'Vault Collapse' : inVault ? 'Subterranean Vault' : 'Loop 2 Pursuit',
      rootHz: collapse ? 46.25 : inVault ? 51.91 : 55.0,
      fifthHz: collapse ? 69.3 : inVault ? 77.78 : 82.41,
      colorHz: collapse ? 110.0 : inVault ? 123.47 : 130.81,
      padGain: collapse ? 0.85 : 0.64,
      pulseBpm: collapse ? 124 : inVault ? 62 : 96,
      pulseGain: collapse ? 0.55 : inVault ? 0.22 : 0.34,
      filterHz: collapse ? 1020 : 620,
      ambienceGain: inVault ? 0.18 : 0.42,
    };
  }
  if (t < 433.0) {
    const sealed = t >= 413.0;
    return {
      label: sealed ? 'Timelines Sealed' : 'Loop 3 Climax',
      rootHz: sealed ? 65.41 : 55.0,
      fifthHz: sealed ? 98.0 : 82.41,
      colorHz: sealed ? 164.81 : 123.47,
      padGain: sealed ? 0.56 : 0.88,
      pulseBpm: sealed ? 0 : 128,
      pulseGain: sealed ? 0 : 0.56,
      filterHz: sealed ? 820 : 1140,
      ambienceGain: sealed ? 0.14 : 0.38,
    };
  }
  const twist = t >= 454.2;
  return {
    label: twist ? 'The 4th Return Twist' : 'Sara Reunion Warmth',
    rootHz: twist ? 51.91 : 65.41,
    fifthHz: twist ? 73.42 : 98.0,
    colorHz: twist ? 116.54 : 164.81,
    padGain: twist ? 0.78 : 0.66,
    pulseBpm: twist ? 84 : 0,
    pulseGain: twist ? 0.52 : 0,
    filterHz: twist ? 780 : 920,
    ambienceGain: twist ? 0.16 : 0.24,
  };
};

// WeakMap prevents duplicate createMediaElementSource errors on the same <audio> tag
const MEDIA_SOURCE_MAP = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

/**
 * Shared AmberFrame Web Audio Engine:
 * - Default Soundtrack Mode: `'calm-cinematic'` (soft ambient pads, sparse felt-piano,
 *   restrained bowed strings, gentle sub-drone, smooth 2s transitions, calibrated loudness
 *   strictly beneath narration with real-time RMS speech ducking).
 * - Instant live A/B comparison toggle to `'legacy-noir'` without restarting playback.
 * - Supports both procedural episodes («الرجعة الرابعة», future stories) & stem-track episodes («Rewind»).
 */
export class AmberSoundEngine {
  private ctx: AudioContext | null = null;
  private voAnalyser: AnalyserNode | null = null;
  private voGainNode: GainNode | null = null;
  private voTimeData: Uint8Array<ArrayBuffer> | null = null;

  private sfxMaster: GainNode | null = null;
  private musicMaster: GainNode | null = null;
  private duckMusicGain: GainNode | null = null;
  private duckAmbienceGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;

  // Dual sub-buses for instant smooth crossfade between Calm Cinematic & Legacy Noir
  private calmBusGain: GainNode | null = null;
  private legacyBusGain: GainNode | null = null;

  // Calm Cinematic synth nodes (pure sine/triangle warm layers — zero sawtooth!)
  private calmFilter: BiquadFilterNode | null = null;
  private calmDroneOsc: OscillatorNode | null = null;
  private calmDroneGain: GainNode | null = null;
  private calmPadRootOsc: OscillatorNode | null = null;
  private calmPadFifthOsc: OscillatorNode | null = null;
  private calmPadAirOsc: OscillatorNode | null = null;
  private calmPadGain: GainNode | null = null;
  private calmStringOsc: OscillatorNode | null = null;
  private calmStringGain: GainNode | null = null;
  private calmLfoOsc: OscillatorNode | null = null;
  private lastPianoSlot = -1;

  // Legacy Noir synth nodes (for instant A/B comparison only)
  private legacyBedGain: GainNode | null = null;
  private oscRoot: OscillatorNode | null = null;
  private oscFifth: OscillatorNode | null = null;
  private oscColor: OscillatorNode | null = null;
  private scoreFilter: BiquadFilterNode | null = null;
  private lastPulseTime = 0;

  // Stem-track audio elements (for Rewind)
  private stemSfxAudio: HTMLAudioElement | null = null;
  private stemMusicAudio: HTMLAudioElement | null = null;

  private buffers = new Map<string, AudioBuffer>();
  private loadingStarted = false;
  private firedCues = new Set<string>();
  private lastT = -1;

  private ambienceSrc: AudioBufferSourceNode | null = null;
  private murmurSrc: AudioBufferSourceNode | null = null;
  private isPlaying = false;

  private config: EpisodeAudioConfig = FOURTH_RETURN_AUDIO_CONFIG;
  private soundtrackMode: SoundtrackMode = 'calm-cinematic';
  private voVol = 1.0;
  private sfxVol = 0.14;
  private musicVol = 0.14;
  private smoothedRms = 0;
  private currentDuck = 1.0;

  public getSoundtrackMode(): SoundtrackMode {
    return this.soundtrackMode;
  }

  public setSoundtrackMode(mode: SoundtrackMode): void {
    this.soundtrackMode = mode;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const isCalm = mode === 'calm-cinematic';
      if (this.calmBusGain) this.calmBusGain.gain.setTargetAtTime(isCalm ? 1.0 : 0.0, now, 0.22);
      if (this.legacyBusGain) this.legacyBusGain.gain.setTargetAtTime(isCalm ? 0.0 : 1.0, now, 0.22);
      if (this.musicMaster) {
        const masterScale = isCalm ? 0.62 : 1.35;
        this.musicMaster.gain.setTargetAtTime(this.musicVol * masterScale, now, 0.12);
      }
    }
  }

  public getDuckingState(): { rms: number; duckGain: number; mood: string; soundtrackMode: SoundtrackMode } {
    const t = Math.max(0, this.lastT);
    const resolveCalm = this.config.moodResolver ?? getCalmCinematicMoodAt;
    const mood =
      this.config.mode !== 'noir-procedural'
        ? 'Episode Score Stem'
        : this.soundtrackMode === 'calm-cinematic'
          ? resolveCalm(t).label
          : getNoirMoodAt(t).label;
    return {
      rms: this.smoothedRms,
      duckGain: this.currentDuck,
      mood,
      soundtrackMode: this.soundtrackMode,
    };
  }

  public setEpisodeConfig(config: EpisodeAudioConfig): void {
    const wasPlaying = this.isPlaying;
    this.onPause();
    this.disposeStemTracks();
    this.config = config;
    this.firedCues.clear();
    this.lastT = -1;
    this.lastPianoSlot = -1;

    if (config.mode === 'stem-tracks') {
      if (config.sfxTrackUrl) {
        this.stemSfxAudio = new Audio(config.sfxTrackUrl);
        this.stemSfxAudio.preload = 'auto';
      }
      if (config.musicTrackUrl) {
        this.stemMusicAudio = new Audio(config.musicTrackUrl);
        this.stemMusicAudio.preload = 'auto';
      }
      this.syncStemVolumes();
    }

    if (wasPlaying) {
      this.onPlay(0);
    }
  }

  public attachVoiceElement(el: HTMLAudioElement): void {
    if (!this.ctx || !this.voAnalyser || !this.voGainNode) return;
    if (MEDIA_SOURCE_MAP.has(el)) return;
    try {
      const src = this.ctx.createMediaElementSource(el);
      src.connect(this.voGainNode);
      this.voGainNode.connect(this.voAnalyser);
      this.voAnalyser.connect(this.ctx.destination);
      MEDIA_SOURCE_MAP.set(el, src);
      el.volume = 1.0;
      this.voGainNode.gain.value = this.voVol;
    } catch {
      // Fallback safely if browser blocks media element capture
    }
  }

  public async init(voiceEl?: HTMLAudioElement | null): Promise<void> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.voGainNode = this.ctx.createGain();
      this.voGainNode.gain.value = this.voVol;

      this.voAnalyser = this.ctx.createAnalyser();
      this.voAnalyser.fftSize = 512;
      this.voTimeData = new Uint8Array(new ArrayBuffer(this.voAnalyser.fftSize));

      this.sfxMaster = this.ctx.createGain();
      this.sfxMaster.gain.value = this.sfxVol * 1.45;
      this.sfxMaster.connect(this.ctx.destination);

      this.musicMaster = this.ctx.createGain();
      this.musicMaster.gain.value =
        this.musicVol * (this.soundtrackMode === 'calm-cinematic' ? 0.62 : 1.35);
      this.musicMaster.connect(this.ctx.destination);

      this.duckAmbienceGain = this.ctx.createGain();
      this.duckAmbienceGain.gain.value = 1.0;
      this.duckAmbienceGain.connect(this.sfxMaster);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0;
      this.ambienceGain.connect(this.duckAmbienceGain);

      this.duckMusicGain = this.ctx.createGain();
      this.duckMusicGain.gain.value = 1.0;
      this.duckMusicGain.connect(this.musicMaster);

      this.calmBusGain = this.ctx.createGain();
      this.calmBusGain.gain.value = this.soundtrackMode === 'calm-cinematic' ? 1.0 : 0.0;
      this.calmBusGain.connect(this.duckMusicGain);

      this.legacyBusGain = this.ctx.createGain();
      this.legacyBusGain.gain.value = this.soundtrackMode === 'legacy-noir' ? 1.0 : 0.0;
      this.legacyBusGain.connect(this.duckMusicGain);

      this.legacyBedGain = this.ctx.createGain();
      this.legacyBedGain.gain.value = 0;
      this.legacyBedGain.connect(this.legacyBusGain);
    }

    if (voiceEl) {
      this.attachVoiceElement(voiceEl);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAll();
    }
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx) return;
    const uniqueClips = new Set<string>([
      'room_tone-e711a45f.mp3',
      'class_murmur-9d579e51.mp3',
      ...SFX_CUES.map((c) => c.clip),
      ...WWI_SFX_CUES.map((c) => c.clip),
      ...this.config.sfxCues.map((cue) => cue.clip),
    ]);

    await Promise.all(
      Array.from(uniqueClips).map(async (file) => {
        try {
          const res = await fetch(`/assets/sfx/${file}`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (!this.ctx) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(file, decoded);
        } catch {
          // Non-fatal if a single clip fails
        }
      }),
    );

    if (this.isPlaying && this.config.mode === 'noir-procedural') {
      this.startProceduralBeds();
    }
  }

  public setVolumes(sfxVol: number, musicVol: number, voVol = 1.0): void {
    this.voVol = voVol;
    this.sfxVol = sfxVol;
    this.musicVol = musicVol;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const musicScale = this.soundtrackMode === 'calm-cinematic' ? 0.62 : 1.35;
      if (this.voGainNode) this.voGainNode.gain.setTargetAtTime(voVol, now, 0.03);
      if (this.sfxMaster) this.sfxMaster.gain.setTargetAtTime(sfxVol * 1.45, now, 0.04);
      if (this.musicMaster) this.musicMaster.gain.setTargetAtTime(musicVol * musicScale, now, 0.05);
    }
    this.syncStemVolumes();
  }

  private syncStemVolumes(): void {
    if (this.stemSfxAudio) {
      this.stemSfxAudio.volume = Math.min(1, Math.max(0, this.sfxVol * 1.35));
    }
    if (this.stemMusicAudio) {
      this.stemMusicAudio.volume = Math.min(1, Math.max(0, this.musicVol * 1.05 * this.currentDuck));
    }
  }

  private startProceduralBeds(): void {
    if (!this.ctx || !this.ambienceGain || !this.calmBusGain || !this.legacyBedGain) return;

    // 1. Station room tone & subtle distant murmur
    if (!this.ambienceSrc && this.buffers.has('room_tone-e711a45f.mp3')) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.get('room_tone-e711a45f.mp3')!;
      src.loop = true;
      src.connect(this.ambienceGain);
      src.start();
      this.ambienceSrc = src;
    }
    if (!this.murmurSrc && this.buffers.has('class_murmur-9d579e51.mp3')) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.get('class_murmur-9d579e51.mp3')!;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.34;
      src.connect(g);
      g.connect(this.ambienceGain);
      src.start();
      this.murmurSrc = src;
    }

    // 2. Calm Cinematic Synth Graph (warm low-pass sine/triangle ambient pad + slow breathing LFO + sub-drone + strings)
    if (!this.calmDroneOsc) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.7; // Smooth musical rolloff, zero resonant harshness
      filter.connect(this.calmBusGain);
      this.calmFilter = filter;

      // Gentle sub-drone (pure sine)
      this.calmDroneGain = this.ctx.createGain();
      this.calmDroneGain.gain.value = 0;
      this.calmDroneGain.connect(filter);
      this.calmDroneOsc = this.ctx.createOscillator();
      this.calmDroneOsc.type = 'sine';
      this.calmDroneOsc.frequency.value = 55;
      this.calmDroneOsc.connect(this.calmDroneGain);
      this.calmDroneOsc.start();

      // Warm evolving ambient pad (sine root + sine fifth + gentle airy octave)
      const padBreath = this.ctx.createGain();
      padBreath.gain.value = 0.88;
      padBreath.connect(filter);

      const lfo = this.ctx.createOscillator();
      const lfoDepth = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085; // Slow ~12-second breathing swell
      lfoDepth.gain.value = 0.12;
      lfo.connect(lfoDepth);
      lfoDepth.connect(padBreath.gain);
      lfo.start();
      this.calmLfoOsc = lfo;

      this.calmPadGain = this.ctx.createGain();
      this.calmPadGain.gain.value = 0;
      this.calmPadGain.connect(padBreath);

      const makeCalmVoice = (type: OscillatorType, freq: number, gVal: number) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        g.gain.value = gVal;
        osc.connect(g);
        g.connect(this.calmPadGain!);
        osc.start();
        return osc;
      };
      this.calmPadRootOsc = makeCalmVoice('sine', 110, 0.52);
      this.calmPadFifthOsc = makeCalmVoice('triangle', 164.81, 0.18);
      this.calmPadAirOsc = makeCalmVoice('sine', 261.63, 0.14);

      // Restrained bowed string swell (pure warm triangle low-passed through calmFilter)
      this.calmStringGain = this.ctx.createGain();
      this.calmStringGain.gain.value = 0;
      this.calmStringGain.connect(filter);
      this.calmStringOsc = this.ctx.createOscillator();
      this.calmStringOsc.type = 'triangle';
      this.calmStringOsc.frequency.value = 196.0;
      this.calmStringOsc.connect(this.calmStringGain);
      this.calmStringOsc.start();
    }

    // 3. Legacy Noir Synth Graph (kept dormant unless user switches A/B toggle to Legacy Noir)
    if (!this.oscRoot) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 640;
      filter.Q.value = 1.4;
      filter.connect(this.legacyBedGain);
      this.scoreFilter = filter;

      const makeOsc = (type: OscillatorType, freq: number, gainVal: number) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        g.gain.value = gainVal;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        return osc;
      };

      this.oscRoot = makeOsc('sine', 55, 0.46);
      this.oscFifth = makeOsc('triangle', 82.41, 0.24);
      this.oscColor = makeOsc('sawtooth', 130.81, 0.11);
    }
  }

  private stopProceduralBeds(): void {
    const safeStop = (node: { stop: () => void } | null) => {
      try {
        node?.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    };
    safeStop(this.ambienceSrc);
    safeStop(this.murmurSrc);
    safeStop(this.calmDroneOsc);
    safeStop(this.calmPadRootOsc);
    safeStop(this.calmPadFifthOsc);
    safeStop(this.calmPadAirOsc);
    safeStop(this.calmStringOsc);
    safeStop(this.calmLfoOsc);
    safeStop(this.oscRoot);
    safeStop(this.oscFifth);
    safeStop(this.oscColor);

    this.ambienceSrc = null;
    this.murmurSrc = null;
    this.calmDroneOsc = null;
    this.calmDroneGain = null;
    this.calmPadRootOsc = null;
    this.calmPadFifthOsc = null;
    this.calmPadAirOsc = null;
    this.calmPadGain = null;
    this.calmStringOsc = null;
    this.calmStringGain = null;
    this.calmLfoOsc = null;
    this.calmFilter = null;
    this.oscRoot = null;
    this.oscFifth = null;
    this.oscColor = null;
    this.scoreFilter = null;
  }

  private disposeStemTracks(): void {
    if (this.stemSfxAudio) {
      this.stemSfxAudio.pause();
      this.stemSfxAudio = null;
    }
    if (this.stemMusicAudio) {
      this.stemMusicAudio.pause();
      this.stemMusicAudio = null;
    }
  }

  public onPlay(currentTime: number, voiceEl?: HTMLAudioElement | null): void {
    this.isPlaying = true;
    this.resetSeek(currentTime);
    void this.init(voiceEl).then(() => {
      if (!this.isPlaying) return;
      if (this.config.mode === 'noir-procedural') {
        this.startProceduralBeds();
        this.updateProceduralScoreForTime(currentTime);
      } else {
        if (this.stemSfxAudio) {
          this.stemSfxAudio.currentTime = currentTime;
          void this.stemSfxAudio.play().catch(() => {});
        }
        if (this.stemMusicAudio) {
          this.stemMusicAudio.currentTime = currentTime;
          void this.stemMusicAudio.play().catch(() => {});
        }
      }
    });
  }

  public onPause(): void {
    this.isPlaying = false;
    this.stopProceduralBeds();
    this.stemSfxAudio?.pause();
    this.stemMusicAudio?.pause();
  }

  public resetSeek(currentTime: number): void {
    this.firedCues.clear();
    for (const cue of this.config.sfxCues) {
      if (cue.at < currentTime - 0.05) {
        this.firedCues.add(cue.id);
      }
    }
    if (this.stemSfxAudio) this.stemSfxAudio.currentTime = currentTime;
    if (this.stemMusicAudio) this.stemMusicAudio.currentTime = currentTime;
    this.lastT = currentTime;
    this.lastPianoSlot = -1;
  }

  private updateVoiceDucking(): void {
    if (!this.ctx || !this.voAnalyser || !this.voTimeData) return;
    this.voAnalyser.getByteTimeDomainData(this.voTimeData);
    let sumSq = 0;
    for (let i = 0; i < this.voTimeData.length; i++) {
      const v = (this.voTimeData[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.voTimeData.length);
    const coeff = rms > this.smoothedRms ? 0.22 : 0.05;
    this.smoothedRms += (rms - this.smoothedRms) * coeff;

    // Speech presence: smoothly ducks music by ~56% beneath active narration, lifts gently in pauses
    const speechPresence = Math.min(1, Math.max(0, (this.smoothedRms - 0.015) / 0.065));
    const duckDepth = this.soundtrackMode === 'calm-cinematic' ? 0.56 : 0.44;
    this.currentDuck = 1.0 - speechPresence * duckDepth;

    const now = this.ctx.currentTime;
    if (this.duckMusicGain) {
      this.duckMusicGain.gain.setTargetAtTime(this.currentDuck, now, 0.09);
    }
    if (this.duckAmbienceGain) {
      this.duckAmbienceGain.gain.setTargetAtTime(1.0 - speechPresence * 0.25, now, 0.1);
    }
    if (this.config.mode === 'stem-tracks') {
      this.syncStemVolumes();
    }
  }

  /**
   * Sparse velvety felt-piano note: soft 45ms hammer attack, warm low-passed sine + gentle 2nd harmonic,
   * natural 3.1s decay — atmospheric and peaceful, zero sharp clicks or loud transients.
   */
  private triggerFeltPianoNote(freqHz: number, gainVal: number): void {
    if (!this.ctx || !this.calmBusGain || gainVal <= 0.005) return;
    const now = this.ctx.currentTime;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(920, freqHz * 2.4);
    lp.Q.value = 0.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainVal, now + 0.048);
    env.gain.exponentialRampToValueAtTime(0.0005, now + 3.1);

    const f1 = this.ctx.createOscillator();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(freqHz, now);

    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'triangle';
    f2.frequency.setValueAtTime(freqHz * 2, now);
    g2.gain.value = 0.16;

    f1.connect(lp);
    f2.connect(g2);
    g2.connect(lp);
    lp.connect(env);
    env.connect(this.calmBusGain);

    f1.start(now);
    f2.start(now);
    f1.stop(now + 3.25);
    f2.stop(now + 3.25);
  }

  private triggerLegacyPulse(gainVal: number, freq: number): void {
    if (!this.ctx || !this.legacyBedGain || gainVal <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, freq * 0.55), now + 0.19);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainVal * 0.52, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
    osc.connect(g);
    g.connect(this.legacyBedGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private updateProceduralScoreForTime(t: number): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const isFreezeCut = this.config.id === 'fourth-return' && t >= 19.95 && t < 20.6;

    // 1. Update Calm Cinematic Score (smooth crossfades, crisp 15ms cut ONLY at fourth-return 00:20.0 freeze)
    const resolveCalm = this.config.moodResolver ?? getCalmCinematicMoodAt;
    const calm = resolveCalm(t);
    const calmRamp = isFreezeCut ? 0.015 : 1.15;
    const calmPitchRamp = 0.85;

    if (
      this.calmDroneOsc &&
      this.calmDroneGain &&
      this.calmPadRootOsc &&
      this.calmPadFifthOsc &&
      this.calmPadAirOsc &&
      this.calmPadGain &&
      this.calmStringOsc &&
      this.calmStringGain &&
      this.calmFilter
    ) {
      this.calmDroneOsc.frequency.setTargetAtTime(calm.droneHz, now, calmPitchRamp);
      this.calmDroneGain.gain.setTargetAtTime(calm.droneGain, now, calmRamp);
      this.calmPadRootOsc.frequency.setTargetAtTime(calm.padRootHz, now, calmPitchRamp);
      this.calmPadFifthOsc.frequency.setTargetAtTime(calm.padFifthHz, now, calmPitchRamp);
      this.calmPadAirOsc.frequency.setTargetAtTime(calm.padAirHz, now, calmPitchRamp);
      this.calmPadGain.gain.setTargetAtTime(calm.padGain, now, calmRamp);
      this.calmStringOsc.frequency.setTargetAtTime(calm.padFifthHz, now, calmPitchRamp);
      this.calmStringGain.gain.setTargetAtTime(calm.stringGain, now, calmRamp * 1.25);
      this.calmFilter.frequency.setTargetAtTime(calm.filterHz, now, calmRamp);
    }

    // Sparse felt-piano motif (only in calm mode, deterministic note selection with generous breathing air)
    if (
      this.soundtrackMode === 'calm-cinematic' &&
      calm.pianoNotesHz.length > 0 &&
      calm.pianoGain > 0.01
    ) {
      const slot = Math.floor(t / calm.pianoSpacingSec);
      if (slot !== this.lastPianoSlot) {
        this.lastPianoSlot = slot;
        // Leave occasional intentional empty bar for natural breathing space
        if (slot % 5 !== 4) {
          const idx = (slot * 3 + 1) % calm.pianoNotesHz.length;
          this.triggerFeltPianoNote(calm.pianoNotesHz[idx], calm.pianoGain);
        }
      }
    }

    // 2. Update Legacy Noir Score (for instant A/B comparison)
    const legacy = getNoirMoodAt(t);
    const legacyRamp = isFreezeCut ? 0.015 : 0.14;
    if (this.legacyBedGain && this.oscRoot && this.oscFifth && this.oscColor && this.scoreFilter) {
      this.legacyBedGain.gain.setTargetAtTime(legacy.padGain, now, legacyRamp);
      this.oscRoot.frequency.setTargetAtTime(legacy.rootHz, now, 0.18);
      this.oscFifth.frequency.setTargetAtTime(legacy.fifthHz, now, 0.18);
      this.oscColor.frequency.setTargetAtTime(legacy.colorHz, now, 0.18);
      this.scoreFilter.frequency.setTargetAtTime(legacy.filterHz, now, 0.18);
    }
    if (
      this.soundtrackMode === 'legacy-noir' &&
      legacy.pulseBpm > 0 &&
      legacy.pulseGain > 0.01
    ) {
      const interval = 60 / legacy.pulseBpm;
      if (now - this.lastPulseTime >= interval) {
        this.lastPulseTime = now;
        this.triggerLegacyPulse(legacy.pulseGain, legacy.rootHz * 1.5);
      }
    }

    // 3. Station ambience follows active soundtrack mode cleanly (and cuts dead at 00:20.0)
    const targetAmb = this.soundtrackMode === 'calm-cinematic' ? calm.ambienceGain : legacy.ambienceGain;
    this.ambienceGain.gain.setTargetAtTime(targetAmb, now, isFreezeCut ? 0.015 : 0.25);
  }

  public tick(currentTime: number): void {
    if (!this.isPlaying || !this.ctx || !this.sfxMaster) return;

    if (this.lastT >= 0 && Math.abs(currentTime - this.lastT) > 0.65) {
      this.resetSeek(currentTime);
    }

    this.updateVoiceDucking();

    if (this.config.mode === 'noir-procedural') {
      this.updateProceduralScoreForTime(currentTime);
      for (const cue of this.config.sfxCues) {
        if (!this.firedCues.has(cue.id) && currentTime >= cue.at && currentTime - cue.at < 0.45) {
          this.firedCues.add(cue.id);
          this.playOneShot(cue.clip, cue.gain ?? 1, cue.rate ?? 1);
        }
      }
    } else {
      if (this.stemSfxAudio && Math.abs(this.stemSfxAudio.currentTime - currentTime) > 0.08) {
        this.stemSfxAudio.currentTime = currentTime;
      }
      if (this.stemMusicAudio && Math.abs(this.stemMusicAudio.currentTime - currentTime) > 0.08) {
        this.stemMusicAudio.currentTime = currentTime;
      }
    }

    this.lastT = currentTime;
  }

  private playOneShot(clip: string, gainVal: number, rate: number): void {
    if (!this.ctx || !this.sfxMaster) return;
    const buf = this.buffers.get(clip);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(this.sfxMaster);
    src.start();
  }

  public dispose(): void {
    this.stopProceduralBeds();
    this.disposeStemTracks();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
