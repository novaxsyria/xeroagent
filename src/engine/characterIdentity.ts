/**
 * AmberFrame Permanent Character Identity, Casting & Visual Diversity Engine
 *
 * Shared across all episodes («الرجعة الرابعة», «Rewind», and every future story).
 * Guarantees:
 * 1. Distinct, recognizable visual identities for all 52 shared cast members (faces, eyes,
 *    brows, noses, mouths, head shapes, hairstyles, body proportions, outfits, accessories).
 * 2. Intentional restraint — never piling every feature onto a character.
 * 3. Age-progression consistency via `baseIdentityId` + `deriveAgedIdentity` (e.g., Tariq -> Older Tariq).
 * 4. Deterministic seeded identity generation for future stories (`generateCharacterIdentity`)
 *    plus cast-level visual collision prevention (`allocateDistinctStoryCast`).
 * 5. Stable persistence for controlled user customization overrides (`localStorage`) without
 *    ever mutating defaults or randomly regenerating characters during playback/export.
 */

export type AgeGroup = 'child' | 'young' | 'adult' | 'mature' | 'elder';

export type HairStyle =
  | 'texturedCrop'
  | 'weatheredCrop'
  | 'twinBunches'
  | 'sidePart'
  | 'slickBack'
  | 'chinBob'
  | 'tightCurls'
  | 'childTuft'
  | 'highPonytail'
  | 'lowBun'
  | 'longWavy'
  | 'longStraight'
  | 'messySweep'
  | 'buzzCut'
  | 'bald'
  | 'recedingPart'
  | 'curlyBob'
  | 'wavyMedium'
  | 'cleanRound';

export type HeadShape = 'oval' | 'round' | 'square' | 'long' | 'heart' | 'compact';

export type EyeShape = 'oval' | 'round' | 'almond' | 'narrow' | 'hooded' | 'wide';

export type BrowStyle = 'medium' | 'thick' | 'arched' | 'straight' | 'angled' | 'thin' | 'bushy';

export type NoseStyle = 'subtle' | 'button' | 'straight' | 'aquiline' | 'broad' | 'upturned';

export type MouthStyle = 'classic' | 'wide' | 'small' | 'full' | 'firm';

export type FacialDetail =
  | 'none'
  | 'freckles'
  | 'moleCheek'
  | 'moleLip'
  | 'browScar'
  | 'cheekScar'
  | 'ageLines'
  | 'dimples'
  | 'tiredEyes';

export type FacialHair = 'none' | 'stubble' | 'mustache' | 'goatee' | 'shortBeard' | 'fullBeard';

export type Accessory =
  | 'none'
  | 'roundGlasses'
  | 'rectGlasses'
  | 'halfRimGlasses'
  | 'cap'
  | 'beanie'
  | 'scarf'
  | 'earrings'
  | 'badge';

export type OutfitStyle =
  | 'hoodie'
  | 'trench'
  | 'suit'
  | 'jacket'
  | 'cardigan'
  | 'labCoat'
  | 'turtleneck'
  | 'utility';

export interface CharacterIdentity {
  /** Stable character identifier (matches CastName or custom story character id) */
  id: string;
  /** Deterministic numeric seed for reproducible trait generation */
  seed: number;
  /** Optional parent character ID when representing the same person at a different age */
  baseIdentityId?: string;
  ageGroup: AgeGroup;
  hairStyle: HairStyle;
  /** Optional subtle temple greying / highlight tone for mature & elder characters */
  greyTemples?: boolean;
  headShape: HeadShape;
  eyeShape: EyeShape;
  /** Eye size multiplier (0.84..1.18) */
  eyeSize: number;
  /** Eye horizontal spacing multiplier (0.88..1.14) */
  eyeSpacing: number;
  browStyle: BrowStyle;
  noseStyle: NoseStyle;
  mouthStyle: MouthStyle;
  /** Ear size multiplier (0.82..1.16) */
  earSize: number;
  facialDetail: FacialDetail;
  facialHair: FacialHair;
  accessory: Accessory;
  outfitStyle: OutfitStyle;
  /** Shoulder/torso width multiplier (0.86..1.16) */
  bodyWidth: number;
  /** Head proportion multiplier (0.94..1.08) */
  headScale: number;
  /** Subtle neutral posture lean in degrees (-3..+3) */
  postureLean: number;
}

export const ALL_HAIR_STYLES: HairStyle[] = [
  'texturedCrop',
  'weatheredCrop',
  'twinBunches',
  'sidePart',
  'slickBack',
  'chinBob',
  'tightCurls',
  'childTuft',
  'highPonytail',
  'lowBun',
  'longWavy',
  'longStraight',
  'messySweep',
  'buzzCut',
  'bald',
  'recedingPart',
  'curlyBob',
  'wavyMedium',
  'cleanRound',
];

export const ALL_HEAD_SHAPES: HeadShape[] = ['oval', 'round', 'square', 'long', 'heart', 'compact'];
export const ALL_EYE_SHAPES: EyeShape[] = ['oval', 'round', 'almond', 'narrow', 'hooded', 'wide'];
export const ALL_BROW_STYLES: BrowStyle[] = ['medium', 'thick', 'arched', 'straight', 'angled', 'thin', 'bushy'];
export const ALL_NOSE_STYLES: NoseStyle[] = ['subtle', 'button', 'straight', 'aquiline', 'broad', 'upturned'];
export const ALL_MOUTH_STYLES: MouthStyle[] = ['classic', 'wide', 'small', 'full', 'firm'];
export const ALL_FACIAL_DETAILS: FacialDetail[] = [
  'none',
  'freckles',
  'moleCheek',
  'moleLip',
  'browScar',
  'cheekScar',
  'ageLines',
  'dimples',
  'tiredEyes',
];
export const ALL_FACIAL_HAIR: FacialHair[] = ['none', 'stubble', 'mustache', 'goatee', 'shortBeard', 'fullBeard'];
export const ALL_ACCESSORIES: Accessory[] = [
  'none',
  'roundGlasses',
  'rectGlasses',
  'halfRimGlasses',
  'cap',
  'beanie',
  'scarf',
  'earrings',
  'badge',
];
export const ALL_OUTFIT_STYLES: OutfitStyle[] = [
  'hoodie',
  'trench',
  'suit',
  'jacket',
  'cardigan',
  'labCoat',
  'turtleneck',
  'utility',
];

/**
 * Deterministic Mulberry32 PRNG — guarantees identical character traits across playback,
 * frame-stepping, storyboards, and local Windows GPU exports.
 */
export const createSeededRng = (seed: number): (() => number) => {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const hashCharacterSeed = (id: string, salt = 0): number => {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
};

/**
 * Derives an older (or younger) version of an existing character while preserving core
 * recognizable anatomy: headShape, eyeShape, eyeSize, eyeSpacing, noseStyle, mouthStyle,
 * earSize, and brow structure — applying only natural aging (temples, subtle lines, hair maturity).
 */
export const deriveAgedIdentity = (
  base: CharacterIdentity,
  newId: string,
  targetAge: AgeGroup,
  overrides: Partial<CharacterIdentity> = {},
): CharacterIdentity => {
  const isOlder =
    (targetAge === 'mature' || targetAge === 'elder') &&
    (base.ageGroup === 'child' || base.ageGroup === 'young' || base.ageGroup === 'adult');

  return {
    ...base,
    id: newId,
    baseIdentityId: base.baseIdentityId ?? base.id,
    ageGroup: targetAge,
    greyTemples: isOlder ? true : base.greyTemples,
    hairStyle:
      overrides.hairStyle ??
      (base.hairStyle === 'texturedCrop' && isOlder ? 'weatheredCrop' : base.hairStyle),
    facialDetail:
      overrides.facialDetail ?? (isOlder ? (base.facialDetail === 'none' ? 'ageLines' : base.facialDetail) : base.facialDetail),
    postureLean: overrides.postureLean ?? (targetAge === 'elder' ? 2 : base.postureLean),
    ...overrides,
  };
};

/**
 * Computes pairwise visual similarity between two CharacterIdentities (`0.0` = totally different, `1.0` = identical).
 * Weights silhouette-defining traits (hairstyle, outfit, head shape, accessory, facial hair) highest
 * so characters remain immediately distinguishable even without clothing colors!
 */
export const computeIdentitySimilarity = (a: CharacterIdentity, b: CharacterIdentity): number => {
  let score = 0;
  let totalWeight = 0;

  const add = (weight: number, match: number) => {
    totalWeight += weight;
    score += weight * match;
  };

  // Silhouette-defining features (highest weight)
  add(0.28, a.hairStyle === b.hairStyle ? 1 : 0);
  add(0.16, a.outfitStyle === b.outfitStyle ? 1 : 0);
  add(0.12, a.headShape === b.headShape ? 1 : 0);
  add(0.10, a.accessory === b.accessory ? (a.accessory === 'none' ? 0.35 : 1) : 0);
  add(0.09, a.facialHair === b.facialHair ? (a.facialHair === 'none' ? 0.35 : 1) : 0);

  // Face structure & expressions
  add(0.08, a.eyeShape === b.eyeShape ? 1 : 0);
  add(0.05, a.browStyle === b.browStyle ? 1 : 0);
  add(0.04, a.noseStyle === b.noseStyle ? 1 : 0);
  add(0.03, a.mouthStyle === b.mouthStyle ? 1 : 0);
  add(0.03, a.ageGroup === b.ageGroup ? 1 : 0);
  add(0.02, Math.max(0, 1 - Math.abs(a.bodyWidth - b.bodyWidth) / 0.25));

  return Number((score / totalWeight).toFixed(4));
};

// ---------------------------------------------------------------------------
// CURATED IDENTITIES FOR ALL 52 SHARED AMBERFRAME CHARACTERS
// ---------------------------------------------------------------------------

const TARIQ_IDENTITY: CharacterIdentity = {
  id: 'tariq',
  seed: 1001,
  ageGroup: 'young',
  hairStyle: 'texturedCrop',
  headShape: 'oval',
  eyeShape: 'oval',
  eyeSize: 1.02,
  eyeSpacing: 1.0,
  browStyle: 'medium',
  noseStyle: 'straight',
  mouthStyle: 'classic',
  earSize: 0.96,
  facialDetail: 'tiredEyes',
  facialHair: 'none',
  accessory: 'none',
  outfitStyle: 'hoodie',
  bodyWidth: 0.96,
  headScale: 1.0,
  postureLean: 0,
};

const OLDER_TARIQ_IDENTITY: CharacterIdentity = deriveAgedIdentity(
  TARIQ_IDENTITY,
  'olderTariq',
  'mature',
  {
    seed: 1002,
    hairStyle: 'weatheredCrop',
    greyTemples: true,
    facialDetail: 'browScar',
    facialHair: 'stubble',
    outfitStyle: 'trench',
    bodyWidth: 1.04,
    postureLean: 1.2,
  },
);

const CURATED_IDENTITIES: Record<string, CharacterIdentity> = {
  // === «الرجعة الرابعة» CORE EPISODE CAST (10 — zero visual collisions!) ===
  tariq: TARIQ_IDENTITY,
  olderTariq: OLDER_TARIQ_IDENTITY,
  sara: {
    id: 'sara',
    seed: 1003,
    ageGroup: 'young',
    hairStyle: 'twinBunches',
    headShape: 'heart',
    eyeShape: 'round',
    eyeSize: 1.12,
    eyeSpacing: 1.04,
    browStyle: 'arched',
    noseStyle: 'button',
    mouthStyle: 'full',
    earSize: 0.9,
    facialDetail: 'dimples',
    facialHair: 'none',
    accessory: 'earrings',
    outfitStyle: 'cardigan',
    bodyWidth: 0.9,
    headScale: 0.99,
    postureLean: -0.5,
  },
  officer: {
    id: 'officer',
    seed: 1004,
    ageGroup: 'mature',
    hairStyle: 'sidePart',
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.92,
    eyeSpacing: 0.96,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'firm',
    earSize: 1.06,
    facialDetail: 'none',
    facialHair: 'mustache',
    accessory: 'cap',
    outfitStyle: 'suit',
    bodyWidth: 1.12,
    headScale: 1.01,
    postureLean: -1.0,
  },
  greyMan: {
    id: 'greyMan',
    seed: 1005,
    ageGroup: 'adult',
    hairStyle: 'slickBack',
    headShape: 'long',
    eyeShape: 'narrow',
    eyeSize: 0.88,
    eyeSpacing: 0.94,
    browStyle: 'angled',
    noseStyle: 'aquiline',
    mouthStyle: 'firm',
    earSize: 0.94,
    facialDetail: 'cheekScar',
    facialHair: 'goatee',
    accessory: 'none',
    outfitStyle: 'trench',
    bodyWidth: 1.04,
    headScale: 0.97,
    postureLean: 1.5,
  },
  mom: {
    id: 'mom',
    seed: 1006,
    ageGroup: 'adult',
    hairStyle: 'chinBob',
    headShape: 'oval',
    eyeShape: 'almond',
    eyeSize: 1.02,
    eyeSpacing: 1.02,
    browStyle: 'arched',
    noseStyle: 'subtle',
    mouthStyle: 'full',
    earSize: 0.88,
    facialDetail: 'moleCheek',
    facialHair: 'none',
    accessory: 'earrings',
    outfitStyle: 'cardigan',
    bodyWidth: 0.92,
    headScale: 0.98,
    postureLean: 0,
  },
  mo: {
    id: 'mo',
    seed: 1007,
    ageGroup: 'adult',
    hairStyle: 'tightCurls',
    headShape: 'round',
    eyeShape: 'wide',
    eyeSize: 1.06,
    eyeSpacing: 1.08,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'wide',
    earSize: 1.02,
    facialDetail: 'none',
    facialHair: 'shortBeard',
    accessory: 'none',
    outfitStyle: 'utility',
    bodyWidth: 1.1,
    headScale: 1.02,
    postureLean: 0,
  },
  child: {
    id: 'child',
    seed: 1008,
    ageGroup: 'child',
    hairStyle: 'childTuft',
    headShape: 'compact',
    eyeShape: 'round',
    eyeSize: 1.16,
    eyeSpacing: 1.06,
    browStyle: 'thin',
    noseStyle: 'button',
    mouthStyle: 'small',
    earSize: 0.96,
    facialDetail: 'freckles',
    facialHair: 'none',
    accessory: 'scarf',
    outfitStyle: 'jacket',
    bodyWidth: 0.88,
    headScale: 1.07,
    postureLean: 0,
  },
  commuterA: {
    id: 'commuterA',
    seed: 1009,
    ageGroup: 'mature',
    hairStyle: 'recedingPart',
    greyTemples: true,
    headShape: 'square',
    eyeShape: 'hooded',
    eyeSize: 0.94,
    eyeSpacing: 0.96,
    browStyle: 'bushy',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 1.08,
    facialDetail: 'ageLines',
    facialHair: 'mustache',
    accessory: 'roundGlasses',
    outfitStyle: 'trench',
    bodyWidth: 1.06,
    headScale: 1.0,
    postureLean: 1.5,
  },
  commuterB: {
    id: 'commuterB',
    seed: 1010,
    ageGroup: 'young',
    hairStyle: 'highPonytail',
    headShape: 'heart',
    eyeShape: 'almond',
    eyeSize: 1.0,
    eyeSpacing: 1.0,
    browStyle: 'thin',
    noseStyle: 'upturned',
    mouthStyle: 'small',
    earSize: 0.86,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'scarf',
    outfitStyle: 'turtleneck',
    bodyWidth: 0.88,
    headScale: 0.97,
    postureLean: -0.5,
  },

  // === ORIGINAL AMBERFRAME CORE PRESETS (5 — Rewind compatible) ===
  pip: {
    id: 'pip',
    seed: 2001,
    ageGroup: 'young',
    hairStyle: 'cleanRound',
    headShape: 'round',
    eyeShape: 'oval',
    eyeSize: 1.05,
    eyeSpacing: 1.0,
    browStyle: 'medium',
    noseStyle: 'subtle',
    mouthStyle: 'classic',
    earSize: 0.92,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'jacket',
    bodyWidth: 0.96,
    headScale: 1.0,
    postureLean: 0,
  },
  pipHood: {
    id: 'pipHood',
    seed: 2002,
    ageGroup: 'young',
    hairStyle: 'messySweep',
    headShape: 'oval',
    eyeShape: 'oval',
    eyeSize: 1.02,
    eyeSpacing: 1.0,
    browStyle: 'medium',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.94,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'hoodie',
    bodyWidth: 0.98,
    headScale: 1.0,
    postureLean: 0,
  },
  pipInk: {
    id: 'pipInk',
    seed: 2003,
    ageGroup: 'young',
    hairStyle: 'cleanRound',
    headShape: 'oval',
    eyeShape: 'wide',
    eyeSize: 1.06,
    eyeSpacing: 1.02,
    browStyle: 'straight',
    noseStyle: 'subtle',
    mouthStyle: 'classic',
    earSize: 0.9,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'jacket',
    bodyWidth: 0.96,
    headScale: 1.0,
    postureLean: 0,
  },
  sis: {
    id: 'sis',
    seed: 2004,
    ageGroup: 'young',
    hairStyle: 'twinBunches',
    headShape: 'heart',
    eyeShape: 'round',
    eyeSize: 1.1,
    eyeSpacing: 1.04,
    browStyle: 'arched',
    noseStyle: 'button',
    mouthStyle: 'classic',
    earSize: 0.9,
    facialDetail: 'freckles',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'jacket',
    bodyWidth: 0.9,
    headScale: 0.99,
    postureLean: 0,
  },
  suit: {
    id: 'suit',
    seed: 2005,
    ageGroup: 'adult',
    hairStyle: 'sidePart',
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.94,
    eyeSpacing: 0.98,
    browStyle: 'straight',
    noseStyle: 'straight',
    mouthStyle: 'firm',
    earSize: 1.0,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'badge',
    outfitStyle: 'suit',
    bodyWidth: 1.06,
    headScale: 0.99,
    postureLean: -0.5,
  },

  // === EXTENDED 37 STATION & WORLD CAST (EVERY ONE VISUALLY DISTINCT) ===
  conductor: {
    id: 'conductor',
    seed: 3001,
    ageGroup: 'mature',
    hairStyle: 'recedingPart',
    greyTemples: true,
    headShape: 'round',
    eyeShape: 'hooded',
    eyeSize: 0.96,
    eyeSpacing: 1.02,
    browStyle: 'bushy',
    noseStyle: 'broad',
    mouthStyle: 'wide',
    earSize: 1.1,
    facialDetail: 'ageLines',
    facialHair: 'mustache',
    accessory: 'cap',
    outfitStyle: 'suit',
    bodyWidth: 1.12,
    headScale: 1.02,
    postureLean: 0.5,
  },
  ticketClerk: {
    id: 'ticketClerk',
    seed: 3002,
    ageGroup: 'adult',
    hairStyle: 'lowBun',
    headShape: 'oval',
    eyeShape: 'almond',
    eyeSize: 0.98,
    eyeSpacing: 0.98,
    browStyle: 'thin',
    noseStyle: 'subtle',
    mouthStyle: 'small',
    earSize: 0.88,
    facialDetail: 'moleLip',
    facialHair: 'none',
    accessory: 'halfRimGlasses',
    outfitStyle: 'cardigan',
    bodyWidth: 0.92,
    headScale: 0.98,
    postureLean: 0,
  },
  doctor: {
    id: 'doctor',
    seed: 3003,
    ageGroup: 'mature',
    hairStyle: 'wavyMedium',
    greyTemples: true,
    headShape: 'long',
    eyeShape: 'oval',
    eyeSize: 0.98,
    eyeSpacing: 1.0,
    browStyle: 'medium',
    noseStyle: 'aquiline',
    mouthStyle: 'classic',
    earSize: 0.96,
    facialDetail: 'none',
    facialHair: 'shortBeard',
    accessory: 'roundGlasses',
    outfitStyle: 'labCoat',
    bodyWidth: 1.02,
    headScale: 0.98,
    postureLean: 0,
  },
  paramedic: {
    id: 'paramedic',
    seed: 3004,
    ageGroup: 'young',
    hairStyle: 'buzzCut',
    headShape: 'square',
    eyeShape: 'wide',
    eyeSize: 1.04,
    eyeSpacing: 1.04,
    browStyle: 'thick',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 1.0,
    facialDetail: 'none',
    facialHair: 'stubble',
    accessory: 'badge',
    outfitStyle: 'utility',
    bodyWidth: 1.08,
    headScale: 1.0,
    postureLean: 0,
  },
  journalist: {
    id: 'journalist',
    seed: 3005,
    ageGroup: 'adult',
    hairStyle: 'curlyBob',
    headShape: 'heart',
    eyeShape: 'almond',
    eyeSize: 1.06,
    eyeSpacing: 1.02,
    browStyle: 'arched',
    noseStyle: 'upturned',
    mouthStyle: 'wide',
    earSize: 0.9,
    facialDetail: 'freckles',
    facialHair: 'none',
    accessory: 'rectGlasses',
    outfitStyle: 'trench',
    bodyWidth: 0.92,
    headScale: 0.99,
    postureLean: 0.5,
  },
  photographer: {
    id: 'photographer',
    seed: 3006,
    ageGroup: 'young',
    hairStyle: 'messySweep',
    headShape: 'oval',
    eyeShape: 'narrow',
    eyeSize: 0.95,
    eyeSpacing: 0.98,
    browStyle: 'angled',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.94,
    facialDetail: 'none',
    facialHair: 'goatee',
    accessory: 'beanie',
    outfitStyle: 'utility',
    bodyWidth: 0.96,
    headScale: 1.0,
    postureLean: 1.0,
  },
  detective: {
    id: 'detective',
    seed: 3007,
    ageGroup: 'mature',
    hairStyle: 'slickBack',
    greyTemples: true,
    headShape: 'square',
    eyeShape: 'hooded',
    eyeSize: 0.9,
    eyeSpacing: 0.96,
    browStyle: 'thick',
    noseStyle: 'aquiline',
    mouthStyle: 'firm',
    earSize: 1.04,
    facialDetail: 'tiredEyes',
    facialHair: 'stubble',
    accessory: 'none',
    outfitStyle: 'trench',
    bodyWidth: 1.08,
    headScale: 1.0,
    postureLean: 1.5,
  },
  inspector: {
    id: 'inspector',
    seed: 3008,
    ageGroup: 'adult',
    hairStyle: 'longStraight',
    headShape: 'long',
    eyeShape: 'narrow',
    eyeSize: 0.94,
    eyeSpacing: 0.98,
    browStyle: 'angled',
    noseStyle: 'straight',
    mouthStyle: 'firm',
    earSize: 0.9,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'badge',
    outfitStyle: 'suit',
    bodyWidth: 0.96,
    headScale: 0.97,
    postureLean: -0.5,
  },
  professor: {
    id: 'professor',
    seed: 3009,
    ageGroup: 'elder',
    hairStyle: 'recedingPart',
    greyTemples: true,
    headShape: 'long',
    eyeShape: 'hooded',
    eyeSize: 0.96,
    eyeSpacing: 1.0,
    browStyle: 'bushy',
    noseStyle: 'aquiline',
    mouthStyle: 'classic',
    earSize: 1.1,
    facialDetail: 'ageLines',
    facialHair: 'fullBeard',
    accessory: 'roundGlasses',
    outfitStyle: 'cardigan',
    bodyWidth: 0.98,
    headScale: 1.0,
    postureLean: 2.0,
  },
  studentA: {
    id: 'studentA',
    seed: 3010,
    ageGroup: 'young',
    hairStyle: 'wavyMedium',
    headShape: 'oval',
    eyeShape: 'wide',
    eyeSize: 1.08,
    eyeSpacing: 1.04,
    browStyle: 'medium',
    noseStyle: 'button',
    mouthStyle: 'classic',
    earSize: 0.94,
    facialDetail: 'freckles',
    facialHair: 'none',
    accessory: 'roundGlasses',
    outfitStyle: 'hoodie',
    bodyWidth: 0.92,
    headScale: 1.01,
    postureLean: 0,
  },
  studentB: {
    id: 'studentB',
    seed: 3011,
    ageGroup: 'young',
    hairStyle: 'longWavy',
    headShape: 'heart',
    eyeShape: 'round',
    eyeSize: 1.1,
    eyeSpacing: 1.02,
    browStyle: 'arched',
    noseStyle: 'upturned',
    mouthStyle: 'full',
    earSize: 0.88,
    facialDetail: 'dimples',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'turtleneck',
    bodyWidth: 0.88,
    headScale: 0.99,
    postureLean: 0,
  },
  architect: {
    id: 'architect',
    seed: 3012,
    ageGroup: 'adult',
    hairStyle: 'slickBack',
    headShape: 'oval',
    eyeShape: 'almond',
    eyeSize: 0.96,
    eyeSpacing: 1.0,
    browStyle: 'straight',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.96,
    facialDetail: 'none',
    facialHair: 'goatee',
    accessory: 'rectGlasses',
    outfitStyle: 'turtleneck',
    bodyWidth: 1.0,
    headScale: 0.98,
    postureLean: -0.5,
  },
  engineer: {
    id: 'engineer',
    seed: 3013,
    ageGroup: 'adult',
    hairStyle: 'highPonytail',
    headShape: 'square',
    eyeShape: 'oval',
    eyeSize: 1.0,
    eyeSpacing: 1.02,
    browStyle: 'straight',
    noseStyle: 'straight',
    mouthStyle: 'firm',
    earSize: 0.94,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'halfRimGlasses',
    outfitStyle: 'utility',
    bodyWidth: 1.0,
    headScale: 0.99,
    postureLean: 0,
  },
  mechanic: {
    id: 'mechanic',
    seed: 3014,
    ageGroup: 'adult',
    hairStyle: 'buzzCut',
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.94,
    eyeSpacing: 1.04,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'wide',
    earSize: 1.06,
    facialDetail: 'cheekScar',
    facialHair: 'shortBeard',
    accessory: 'cap',
    outfitStyle: 'utility',
    bodyWidth: 1.15,
    headScale: 1.01,
    postureLean: 0.8,
  },
  electrician: {
    id: 'electrician',
    seed: 3015,
    ageGroup: 'adult',
    hairStyle: 'tightCurls',
    headShape: 'oval',
    eyeShape: 'wide',
    eyeSize: 1.02,
    eyeSpacing: 1.0,
    browStyle: 'medium',
    noseStyle: 'broad',
    mouthStyle: 'classic',
    earSize: 0.98,
    facialDetail: 'none',
    facialHair: 'mustache',
    accessory: 'beanie',
    outfitStyle: 'jacket',
    bodyWidth: 1.04,
    headScale: 1.0,
    postureLean: 0,
  },
  barista: {
    id: 'barista',
    seed: 3016,
    ageGroup: 'young',
    hairStyle: 'curlyBob',
    headShape: 'round',
    eyeShape: 'round',
    eyeSize: 1.08,
    eyeSpacing: 1.04,
    browStyle: 'arched',
    noseStyle: 'button',
    mouthStyle: 'wide',
    earSize: 0.92,
    facialDetail: 'dimples',
    facialHair: 'none',
    accessory: 'earrings',
    outfitStyle: 'cardigan',
    bodyWidth: 0.92,
    headScale: 1.0,
    postureLean: 0,
  },
  chef: {
    id: 'chef',
    seed: 3017,
    ageGroup: 'mature',
    hairStyle: 'bald',
    headShape: 'round',
    eyeShape: 'oval',
    eyeSize: 1.0,
    eyeSpacing: 1.06,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'wide',
    earSize: 1.08,
    facialDetail: 'dimples',
    facialHair: 'fullBeard',
    accessory: 'none',
    outfitStyle: 'labCoat',
    bodyWidth: 1.16,
    headScale: 1.03,
    postureLean: -0.5,
  },
  musician: {
    id: 'musician',
    seed: 3018,
    ageGroup: 'young',
    hairStyle: 'longWavy',
    headShape: 'long',
    eyeShape: 'hooded',
    eyeSize: 0.96,
    eyeSpacing: 1.0,
    browStyle: 'thin',
    noseStyle: 'aquiline',
    mouthStyle: 'full',
    earSize: 0.92,
    facialDetail: 'moleCheek',
    facialHair: 'stubble',
    accessory: 'scarf',
    outfitStyle: 'jacket',
    bodyWidth: 0.92,
    headScale: 0.98,
    postureLean: 1.0,
  },
  painter: {
    id: 'painter',
    seed: 3019,
    ageGroup: 'adult',
    hairStyle: 'lowBun',
    headShape: 'heart',
    eyeShape: 'almond',
    eyeSize: 1.04,
    eyeSpacing: 1.02,
    browStyle: 'arched',
    noseStyle: 'subtle',
    mouthStyle: 'classic',
    earSize: 0.9,
    facialDetail: 'freckles',
    facialHair: 'none',
    accessory: 'scarf',
    outfitStyle: 'cardigan',
    bodyWidth: 0.9,
    headScale: 0.99,
    postureLean: 0,
  },
  courier: {
    id: 'courier',
    seed: 3020,
    ageGroup: 'young',
    hairStyle: 'messySweep',
    headShape: 'compact',
    eyeShape: 'wide',
    eyeSize: 1.08,
    eyeSpacing: 1.04,
    browStyle: 'angled',
    noseStyle: 'upturned',
    mouthStyle: 'wide',
    earSize: 0.96,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'cap',
    outfitStyle: 'jacket',
    bodyWidth: 0.94,
    headScale: 1.0,
    postureLean: 1.5,
  },
  cyclist: {
    id: 'cyclist',
    seed: 3021,
    ageGroup: 'young',
    hairStyle: 'texturedCrop',
    headShape: 'long',
    eyeShape: 'narrow',
    eyeSize: 0.96,
    eyeSpacing: 0.96,
    browStyle: 'straight',
    noseStyle: 'straight',
    mouthStyle: 'firm',
    earSize: 0.94,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'beanie',
    outfitStyle: 'utility',
    bodyWidth: 0.96,
    headScale: 0.97,
    postureLean: 1.8,
  },
  runner: {
    id: 'runner',
    seed: 3022,
    ageGroup: 'young',
    hairStyle: 'highPonytail',
    headShape: 'oval',
    eyeShape: 'wide',
    eyeSize: 1.04,
    eyeSpacing: 1.0,
    browStyle: 'angled',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.9,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'jacket',
    bodyWidth: 0.92,
    headScale: 0.98,
    postureLean: 1.2,
  },
  elderMan: {
    id: 'elderMan',
    seed: 3023,
    ageGroup: 'elder',
    hairStyle: 'bald',
    greyTemples: true,
    headShape: 'oval',
    eyeShape: 'hooded',
    eyeSize: 0.94,
    eyeSpacing: 1.0,
    browStyle: 'bushy',
    noseStyle: 'broad',
    mouthStyle: 'small',
    earSize: 1.14,
    facialDetail: 'ageLines',
    facialHair: 'mustache',
    accessory: 'halfRimGlasses',
    outfitStyle: 'trench',
    bodyWidth: 0.96,
    headScale: 1.0,
    postureLean: 2.5,
  },
  elderWoman: {
    id: 'elderWoman',
    seed: 3024,
    ageGroup: 'elder',
    hairStyle: 'lowBun',
    greyTemples: true,
    headShape: 'round',
    eyeShape: 'hooded',
    eyeSize: 1.0,
    eyeSpacing: 1.02,
    browStyle: 'thin',
    noseStyle: 'button',
    mouthStyle: 'small',
    earSize: 0.96,
    facialDetail: 'ageLines',
    facialHair: 'none',
    accessory: 'roundGlasses',
    outfitStyle: 'cardigan',
    bodyWidth: 0.94,
    headScale: 1.0,
    postureLean: 2.0,
  },
  businessMan: {
    id: 'businessMan',
    seed: 3025,
    ageGroup: 'adult',
    hairStyle: 'sidePart',
    headShape: 'long',
    eyeShape: 'oval',
    eyeSize: 0.96,
    eyeSpacing: 0.98,
    browStyle: 'straight',
    noseStyle: 'aquiline',
    mouthStyle: 'firm',
    earSize: 0.98,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'rectGlasses',
    outfitStyle: 'suit',
    bodyWidth: 1.04,
    headScale: 0.99,
    postureLean: -0.5,
  },
  businessWoman: {
    id: 'businessWoman',
    seed: 3026,
    ageGroup: 'adult',
    hairStyle: 'chinBob',
    headShape: 'heart',
    eyeShape: 'almond',
    eyeSize: 1.02,
    eyeSpacing: 1.0,
    browStyle: 'arched',
    noseStyle: 'straight',
    mouthStyle: 'full',
    earSize: 0.88,
    facialDetail: 'moleLip',
    facialHair: 'none',
    accessory: 'earrings',
    outfitStyle: 'suit',
    bodyWidth: 0.94,
    headScale: 0.98,
    postureLean: -0.5,
  },
  lawyer: {
    id: 'lawyer',
    seed: 3027,
    ageGroup: 'mature',
    hairStyle: 'slickBack',
    greyTemples: true,
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.92,
    eyeSpacing: 0.96,
    browStyle: 'angled',
    noseStyle: 'aquiline',
    mouthStyle: 'firm',
    earSize: 1.0,
    facialDetail: 'ageLines',
    facialHair: 'none',
    accessory: 'halfRimGlasses',
    outfitStyle: 'suit',
    bodyWidth: 1.06,
    headScale: 0.99,
    postureLean: -0.8,
  },
  librarian: {
    id: 'librarian',
    seed: 3028,
    ageGroup: 'adult',
    hairStyle: 'longStraight',
    headShape: 'oval',
    eyeShape: 'oval',
    eyeSize: 1.04,
    eyeSpacing: 1.0,
    browStyle: 'thin',
    noseStyle: 'subtle',
    mouthStyle: 'small',
    earSize: 0.9,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'roundGlasses',
    outfitStyle: 'turtleneck',
    bodyWidth: 0.9,
    headScale: 0.99,
    postureLean: 0.5,
  },
  guard: {
    id: 'guard',
    seed: 3029,
    ageGroup: 'adult',
    hairStyle: 'buzzCut',
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.9,
    eyeSpacing: 1.04,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'firm',
    earSize: 1.06,
    facialDetail: 'browScar',
    facialHair: 'stubble',
    accessory: 'badge',
    outfitStyle: 'suit',
    bodyWidth: 1.16,
    headScale: 1.02,
    postureLean: -1.0,
  },
  pilot: {
    id: 'pilot',
    seed: 3030,
    ageGroup: 'adult',
    hairStyle: 'sidePart',
    headShape: 'oval',
    eyeShape: 'oval',
    eyeSize: 0.98,
    eyeSpacing: 1.0,
    browStyle: 'straight',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.96,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'cap',
    outfitStyle: 'jacket',
    bodyWidth: 1.04,
    headScale: 0.99,
    postureLean: -0.5,
  },
  captain: {
    id: 'captain',
    seed: 3031,
    ageGroup: 'mature',
    hairStyle: 'bald',
    headShape: 'square',
    eyeShape: 'narrow',
    eyeSize: 0.94,
    eyeSpacing: 1.02,
    browStyle: 'bushy',
    noseStyle: 'broad',
    mouthStyle: 'firm',
    earSize: 1.08,
    facialDetail: 'ageLines',
    facialHair: 'fullBeard',
    accessory: 'cap',
    outfitStyle: 'trench',
    bodyWidth: 1.14,
    headScale: 1.02,
    postureLean: -0.5,
  },
  scientist: {
    id: 'scientist',
    seed: 3032,
    ageGroup: 'adult',
    hairStyle: 'wavyMedium',
    headShape: 'long',
    eyeShape: 'wide',
    eyeSize: 1.06,
    eyeSpacing: 0.98,
    browStyle: 'medium',
    noseStyle: 'straight',
    mouthStyle: 'classic',
    earSize: 0.98,
    facialDetail: 'tiredEyes',
    facialHair: 'none',
    accessory: 'rectGlasses',
    outfitStyle: 'labCoat',
    bodyWidth: 0.96,
    headScale: 1.0,
    postureLean: 0.8,
  },
  chemist: {
    id: 'chemist',
    seed: 3033,
    ageGroup: 'young',
    hairStyle: 'chinBob',
    headShape: 'heart',
    eyeShape: 'almond',
    eyeSize: 1.02,
    eyeSpacing: 1.02,
    browStyle: 'arched',
    noseStyle: 'upturned',
    mouthStyle: 'small',
    earSize: 0.88,
    facialDetail: 'none',
    facialHair: 'none',
    accessory: 'roundGlasses',
    outfitStyle: 'labCoat',
    bodyWidth: 0.9,
    headScale: 0.98,
    postureLean: 0,
  },
  hacker: {
    id: 'hacker',
    seed: 3034,
    ageGroup: 'young',
    hairStyle: 'messySweep',
    headShape: 'oval',
    eyeShape: 'hooded',
    eyeSize: 0.98,
    eyeSpacing: 0.96,
    browStyle: 'thin',
    noseStyle: 'subtle',
    mouthStyle: 'small',
    earSize: 0.92,
    facialDetail: 'tiredEyes',
    facialHair: 'none',
    accessory: 'rectGlasses',
    outfitStyle: 'hoodie',
    bodyWidth: 0.9,
    headScale: 1.0,
    postureLean: 1.8,
  },
  travelerA: {
    id: 'travelerA',
    seed: 3035,
    ageGroup: 'adult',
    hairStyle: 'wavyMedium',
    headShape: 'round',
    eyeShape: 'oval',
    eyeSize: 1.02,
    eyeSpacing: 1.04,
    browStyle: 'thick',
    noseStyle: 'broad',
    mouthStyle: 'wide',
    earSize: 1.0,
    facialDetail: 'none',
    facialHair: 'shortBeard',
    accessory: 'scarf',
    outfitStyle: 'trench',
    bodyWidth: 1.06,
    headScale: 1.01,
    postureLean: 0.5,
  },
  travelerB: {
    id: 'travelerB',
    seed: 3036,
    ageGroup: 'young',
    hairStyle: 'longWavy',
    headShape: 'oval',
    eyeShape: 'almond',
    eyeSize: 1.04,
    eyeSpacing: 1.0,
    browStyle: 'arched',
    noseStyle: 'button',
    mouthStyle: 'full',
    earSize: 0.9,
    facialDetail: 'moleCheek',
    facialHair: 'none',
    accessory: 'beanie',
    outfitStyle: 'jacket',
    bodyWidth: 0.92,
    headScale: 0.99,
    postureLean: 0,
  },
  kidB: {
    id: 'kidB',
    seed: 3037,
    ageGroup: 'child',
    hairStyle: 'curlyBob',
    headShape: 'compact',
    eyeShape: 'wide',
    eyeSize: 1.15,
    eyeSpacing: 1.06,
    browStyle: 'thin',
    noseStyle: 'button',
    mouthStyle: 'wide',
    earSize: 0.96,
    facialDetail: 'dimples',
    facialHair: 'none',
    accessory: 'none',
    outfitStyle: 'hoodie',
    bodyWidth: 0.88,
    headScale: 1.06,
    postureLean: 0,
  },
};

export const CHARACTER_IDENTITIES: Readonly<Record<string, CharacterIdentity>> = CURATED_IDENTITIES;

export const getDefaultCharacterIdentity = (id: string): CharacterIdentity =>
  CURATED_IDENTITIES[id] ?? generateCharacterIdentity(id, hashCharacterSeed(id));

// ---------------------------------------------------------------------------
// DETERMINISTIC FUTURE-STORY CHARACTER GENERATOR & COLLISION AVOIDANCE
// ---------------------------------------------------------------------------

export interface GenerateIdentityOptions {
  ageGroup?: AgeGroup;
  outfitStyle?: OutfitStyle;
  reuseCharacterId?: string;
  /** Optional explicit traits to pin while generating the rest deterministically */
  pinned?: Partial<CharacterIdentity>;
}

const pick = <T,>(arr: readonly T[], rng: () => number): T =>
  arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

/**
 * Deterministically generates a balanced, natural CharacterIdentity from `(id, seed)`.
 * Respects age-appropriateness (e.g., children never get beards/ageLines) and visual restraint
 * (most characters receive at most one subtle facial detail and at most one intentional accessory).
 */
export const generateCharacterIdentity = (
  id: string,
  seed: number,
  opts: GenerateIdentityOptions = {},
): CharacterIdentity => {
  if (opts.reuseCharacterId && CURATED_IDENTITIES[opts.reuseCharacterId]) {
    const base = CURATED_IDENTITIES[opts.reuseCharacterId];
    return deriveAgedIdentity(base, id, opts.ageGroup ?? base.ageGroup, opts.pinned);
  }

  const rng = createSeededRng(seed || hashCharacterSeed(id));
  const ageGroup: AgeGroup =
    opts.ageGroup ?? pick(['young', 'adult', 'adult', 'mature', 'elder', 'child'] as const, rng);

  const hairPoolByAge: Record<AgeGroup, HairStyle[]> = {
    child: ['childTuft', 'curlyBob', 'twinBunches', 'texturedCrop', 'messySweep'],
    young: [
      'texturedCrop',
      'messySweep',
      'highPonytail',
      'longWavy',
      'longStraight',
      'twinBunches',
      'chinBob',
      'tightCurls',
      'curlyBob',
      'wavyMedium',
      'buzzCut',
    ],
    adult: [
      'sidePart',
      'slickBack',
      'chinBob',
      'tightCurls',
      'highPonytail',
      'lowBun',
      'longWavy',
      'longStraight',
      'buzzCut',
      'wavyMedium',
      'curlyBob',
      'texturedCrop',
    ],
    mature: [
      'recedingPart',
      'weatheredCrop',
      'sidePart',
      'slickBack',
      'lowBun',
      'chinBob',
      'bald',
      'wavyMedium',
      'buzzCut',
    ],
    elder: ['recedingPart', 'bald', 'lowBun', 'weatheredCrop', 'sidePart'],
  };

  const headPool: HeadShape[] =
    ageGroup === 'child' ? ['compact', 'round'] : ['oval', 'round', 'square', 'long', 'heart'];

  const eyePool: EyeShape[] =
    ageGroup === 'child'
      ? ['round', 'wide', 'oval']
      : ageGroup === 'elder'
        ? ['hooded', 'oval', 'narrow']
        : ['oval', 'round', 'almond', 'narrow', 'hooded', 'wide'];

  const browPool: BrowStyle[] =
    ageGroup === 'child'
      ? ['thin', 'medium']
      : ageGroup === 'elder'
        ? ['bushy', 'thin', 'straight']
        : ['medium', 'thick', 'arched', 'straight', 'angled', 'thin'];

  const hairStyle = pick(hairPoolByAge[ageGroup], rng);
  const headShape = pick(headPool, rng);
  const eyeShape = pick(eyePool, rng);
  const browStyle = pick(browPool, rng);
  const noseStyle = pick(ALL_NOSE_STYLES, rng);
  const mouthStyle = pick(ALL_MOUTH_STYLES, rng);

  // Intentional restraint: ~55% have no extra facial detail so marks feel special, not noisy
  let facialDetail: FacialDetail = 'none';
  if (ageGroup === 'elder') {
    facialDetail = rng() < 0.78 ? 'ageLines' : 'none';
  } else if (ageGroup === 'child') {
    facialDetail = rng() < 0.38 ? pick(['freckles', 'dimples'] as const, rng) : 'none';
  } else if (rng() < 0.44) {
    facialDetail = pick(
      ['freckles', 'moleCheek', 'moleLip', 'browScar', 'cheekScar', 'dimples', 'tiredEyes'] as const,
      rng,
    );
  }

  // Facial hair only for adult/mature/elder and only ~32% of characters
  let facialHair: FacialHair = 'none';
  if (ageGroup !== 'child' && ageGroup !== 'young' && rng() < 0.34) {
    facialHair = pick(['stubble', 'mustache', 'goatee', 'shortBeard', 'fullBeard'] as const, rng);
  } else if (ageGroup === 'young' && rng() < 0.14) {
    facialHair = 'stubble';
  }

  // Restrained accessories (~48% get one meaningful accessory; never pile multiple)
  let accessory: Accessory = 'none';
  if (rng() < 0.48) {
    const accPool: Accessory[] =
      ageGroup === 'child'
        ? ['scarf', 'beanie', 'cap', 'roundGlasses']
        : ['roundGlasses', 'rectGlasses', 'halfRimGlasses', 'cap', 'beanie', 'scarf', 'earrings', 'badge'];
    accessory = pick(accPool, rng);
  }

  const outfitPool: OutfitStyle[] =
    ageGroup === 'child'
      ? ['hoodie', 'jacket', 'cardigan']
      : ALL_OUTFIT_STYLES;
  const outfitStyle = opts.outfitStyle ?? pick(outfitPool, rng);

  const eyeSize = Number((ageGroup === 'child' ? 1.1 + rng() * 0.08 : 0.88 + rng() * 0.22).toFixed(2));
  const eyeSpacing = Number((0.92 + rng() * 0.16).toFixed(2));
  const earSize = Number((ageGroup === 'elder' ? 1.02 + rng() * 0.12 : 0.86 + rng() * 0.22).toFixed(2));
  const bodyWidth = Number((ageGroup === 'child' ? 0.86 + rng() * 0.06 : 0.88 + rng() * 0.26).toFixed(2));
  const headScale = Number((ageGroup === 'child' ? 1.04 + rng() * 0.04 : 0.95 + rng() * 0.08).toFixed(2));
  const postureLean = Number(((rng() - 0.45) * (ageGroup === 'elder' ? 4 : 2.5)).toFixed(1));

  return {
    id,
    seed,
    ageGroup,
    hairStyle,
    greyTemples: ageGroup === 'elder' || (ageGroup === 'mature' && rng() < 0.65),
    headShape,
    eyeShape,
    eyeSize,
    eyeSpacing,
    browStyle,
    noseStyle,
    mouthStyle,
    earSize,
    facialDetail,
    facialHair,
    accessory,
    outfitStyle,
    bodyWidth,
    headScale,
    postureLean,
    ...opts.pinned,
  };
};

export interface StoryCastRoleRequest {
  id: string;
  ageGroup?: AgeGroup;
  outfitStyle?: OutfitStyle;
  reuseCharacterId?: string;
  seed?: number;
  pinned?: Partial<CharacterIdentity>;
}

/**
 * Allocates a complete cast for a new story while enforcing visual separation:
 * - Reuses existing identities when `reuseCharacterId` is provided.
 * - Rejects & deterministically re-seeds candidate identities whose similarity with any
 *   already-allocated cast member exceeds `maxSimilarity` (default 0.56).
 */
export const allocateDistinctStoryCast = (
  roles: StoryCastRoleRequest[],
  existingCast: CharacterIdentity[] = [],
  maxSimilarity = 0.56,
): CharacterIdentity[] => {
  const allocated: CharacterIdentity[] = [];
  const pool: CharacterIdentity[] = [...existingCast];

  for (const role of roles) {
    if (role.reuseCharacterId) {
      const reused = generateCharacterIdentity(role.id, role.seed ?? hashCharacterSeed(role.id), {
        ageGroup: role.ageGroup,
        outfitStyle: role.outfitStyle,
        reuseCharacterId: role.reuseCharacterId,
        pinned: role.pinned,
      });
      allocated.push(reused);
      pool.push(reused);
      continue;
    }

    const baseSeed = role.seed ?? hashCharacterSeed(role.id);
    let bestCandidate: CharacterIdentity | null = null;
    let bestWorstSim = Infinity;

    for (let attempt = 0; attempt < 48; attempt++) {
      const candidateSeed = (baseSeed + attempt * 7919) >>> 0;
      const candidate = generateCharacterIdentity(role.id, candidateSeed, {
        ageGroup: role.ageGroup,
        outfitStyle: role.outfitStyle,
        pinned: role.pinned,
      });

      const worstSim = pool.reduce((mx, other) => {
        // Ignore intentionally same-person age variants
        if (other.baseIdentityId && other.baseIdentityId === candidate.baseIdentityId) return mx;
        return Math.max(mx, computeIdentitySimilarity(candidate, other));
      }, 0);

      if (worstSim < bestWorstSim) {
        bestWorstSim = worstSim;
        bestCandidate = candidate;
      }
      if (worstSim <= maxSimilarity) {
        break;
      }
    }

    const chosen = bestCandidate!;
    allocated.push(chosen);
    pool.push(chosen);
  }

  return allocated;
};

export interface StoryRoleBinding {
  roleKey: string;
  characterId: string;
  /** Optional base characterId to derive an aged variant (e.g. yusuf1914 -> yusuf1939 +25 years) */
  agedFromRoleKey?: string;
  targetAgeGroup?: AgeGroup;
  ageGroup?: AgeGroup;
  outfitStyle?: OutfitStyle;
  seed?: number;
  pinned?: Partial<CharacterIdentity>;
}

/**
 * Locks a story's role map to stable, collision-checked `CharacterIdentity` records.
 * Supports explicit age-progression bindings (`agedFromRoleKey`) so the same person
 * across decades keeps identical head shape, eyes, nose, mouth, and ears.
 */
export const resolveStoryCast = <T extends string>(
  bindings: ReadonlyArray<StoryRoleBinding & { roleKey: T }>,
  existingCast: CharacterIdentity[] = [],
  maxSimilarity = 0.58,
): Record<T, CharacterIdentity> => {
  const result = {} as Record<T, CharacterIdentity>;
  const pool: CharacterIdentity[] = [...existingCast];

  // Pass 1: resolve base roles deterministically with collision avoidance
  const primaryBindings = bindings.filter((b) => !b.agedFromRoleKey);
  const allocated = allocateDistinctStoryCast(
    primaryBindings.map((b) => ({
      id: b.characterId,
      ageGroup: b.ageGroup ?? 'adult',
      outfitStyle: b.outfitStyle,
      seed: b.seed ?? hashCharacterSeed(b.characterId),
      pinned: b.pinned,
    })),
    pool,
    maxSimilarity,
  );
  for (let i = 0; i < primaryBindings.length; i++) {
    const b = primaryBindings[i];
    result[b.roleKey] = allocated[i];
    pool.push(allocated[i]);
  }

  // Pass 2: derive age-progressed variants preserving exact facial structure
  for (const b of bindings) {
    if (!b.agedFromRoleKey) continue;
    const base = result[b.agedFromRoleKey as T];
    if (!base) continue;
    const aged = deriveAgedIdentity(base, b.characterId, b.targetAgeGroup ?? 'mature');
    result[b.roleKey] = b.pinned ? { ...aged, ...b.pinned, id: b.characterId, baseIdentityId: base.id } : aged;
  }

  return result;
};

// ---------------------------------------------------------------------------
// STABLE CONTROLLED CUSTOMIZATION OVERRIDES (LOCALSTORAGE, NEVER RANDOMIZED)
// ---------------------------------------------------------------------------

const OVERRIDE_STORAGE_KEY = 'amberframe.characterIdentityOverrides.v1';

let memoryOverrides: Record<string, Partial<CharacterIdentity>> = {};
let overridesLoaded = false;

const loadOverrides = (): Record<string, Partial<CharacterIdentity>> => {
  if (overridesLoaded) return memoryOverrides;
  overridesLoaded = true;
  if (typeof window === 'undefined' || !window.localStorage) return memoryOverrides;
  try {
    const raw = window.localStorage.getItem(OVERRIDE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryOverrides = parsed as Record<string, Partial<CharacterIdentity>>;
      }
    }
  } catch {
    // Ignore storage read errors in restricted frames
  }
  return memoryOverrides;
};

const persistOverrides = (): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(memoryOverrides));
  } catch {
    // Ignore storage quota errors
  }
};

export const getEffectiveCharacterIdentity = (
  id: string,
  fallbackIdentity?: CharacterIdentity,
): CharacterIdentity => {
  const base = fallbackIdentity ?? getDefaultCharacterIdentity(id);
  const overrides = loadOverrides();
  const patch = overrides[id];
  return patch ? { ...base, ...patch, id: base.id } : base;
};

export const saveCharacterIdentityOverride = (
  id: string,
  patch: Partial<CharacterIdentity>,
  fallbackIdentity?: CharacterIdentity,
): CharacterIdentity => {
  const overrides = loadOverrides();
  overrides[id] = { ...(overrides[id] ?? {}), ...patch };
  persistOverrides();
  return getEffectiveCharacterIdentity(id, fallbackIdentity);
};

export const resetCharacterIdentityOverride = (id: string): CharacterIdentity => {
  const overrides = loadOverrides();
  delete overrides[id];
  persistOverrides();
  return getDefaultCharacterIdentity(id);
};

export const hasCharacterIdentityOverride = (id: string): boolean => {
  const overrides = loadOverrides();
  return Boolean(overrides[id] && Object.keys(overrides[id]).length > 0);
};
