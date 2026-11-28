import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import {
  Accessory,
  AgeGroup,
  ALL_ACCESSORIES,
  ALL_BROW_STYLES,
  ALL_EYE_SHAPES,
  ALL_FACIAL_DETAILS,
  ALL_FACIAL_HAIR,
  ALL_HAIR_STYLES,
  ALL_HEAD_SHAPES,
  ALL_MOUTH_STYLES,
  ALL_NOSE_STYLES,
  ALL_OUTFIT_STYLES,
  allocateDistinctStoryCast,
  BrowStyle,
  CHARACTER_IDENTITIES,
  CharacterIdentity,
  computeIdentitySimilarity,
  EyeShape,
  FacialDetail,
  FacialHair,
  getEffectiveCharacterIdentity,
  HairStyle,
  hasCharacterIdentityOverride,
  hashCharacterSeed,
  HeadShape,
  MouthStyle,
  NoseStyle,
  OutfitStyle,
  resetCharacterIdentityOverride,
  saveCharacterIdentityOverride,
} from '../engine/characterIdentity';
import { AmberDefs, Cone, LightPool } from '../engine/light';
import {
  Actor,
  AnimationState,
  basePose,
  buildAnimationStatePose,
  CastLibraryEntry,
  CastName,
  CHARACTER_LIBRARY,
  getHandAnchor,
  HeldPropKind,
  Look,
  LOOKS,
  Pose,
  resolveArmSide,
} from '../engine/rig';
import { WWI_CAST_REFERENCE_ROW } from '../episode/wwiCast';

type PropChoice = 'none' | HeldPropKind;
type CategoryFilter = 'All' | CastLibraryEntry['category'];
type VisualAuditMode = 'color' | 'portrait' | 'silhouette';
type WwiRefPoseMode = 'front' | 'side' | 'sitting' | 'walking' | 'holdingProp';

const ANIMATION_STATE_OPTIONS: { key: AnimationState; label: string }[] = [
  { key: 'idle', label: 'Idle' },
  { key: 'walk', label: 'Walk' },
  { key: 'run', label: 'Run' },
  { key: 'turn', label: 'Turn' },
  { key: 'stop', label: 'Stop' },
  { key: 'talk', label: 'Talk' },
  { key: 'point', label: 'Point' },
  { key: 'react', label: 'React' },
  { key: 'holdProp', label: 'Hold' },
];

const PROP_OPTIONS: { key: PropChoice; label: string }[] = [
  { key: 'silverBriefcase', label: 'Silver Briefcase' },
  { key: 'phone', label: 'Phone' },
  { key: 'mug', label: 'Coffee Mug' },
  { key: 'radio', label: 'Radio' },
  { key: 'accessCard', label: 'Access Card' },
  { key: 'ironKey', label: 'Iron Key' },
  { key: 'breadLoaf', label: 'Warm Bread Loaf' },
  { key: 'letter', label: 'Folded Letter' },
  { key: 'notebook', label: 'Notebook' },
  { key: 'canteen', label: 'Tin Canteen' },
  { key: 'leadType', label: 'Lead Type Block' },
  { key: 'crutch', label: 'Wooden Crutch' },
  { key: 'none', label: 'None' },
];

const AGE_GROUPS: AgeGroup[] = ['child', 'young', 'adult', 'mature', 'elder'];

const formatTraitLabel = (value: string): string =>
  value
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (ch) => ch.toUpperCase())
    .trim();

const GENERATED_PALETTES: Array<Omit<Look, 'id' | 'identity'>> = [
  {
    skin: '#E6BEA1',
    skinShade: '#C79B7D',
    hand: '#DFB698',
    jacket: '#3B485C',
    jacketShade: '#283141',
    accent: '#D89B4C',
    limb: '#1D202C',
    line: '#111018',
    shoe: '#16141C',
    face: '#16131E',
    hair: '#231D29',
  },
  {
    skin: '#D4A586',
    skinShade: '#B68566',
    hand: '#CE9E7E',
    jacket: '#5D3C38',
    jacketShade: '#422825',
    accent: '#E0B46C',
    limb: '#211C24',
    line: '#111018',
    shoe: '#17151D',
    face: '#16131E',
    hair: '#3B2822',
  },
  {
    skin: '#EECEB6',
    skinShade: '#D0AC91',
    hand: '#E8C5AC',
    jacket: '#384B47',
    jacketShade: '#253330',
    accent: '#C8A26A',
    limb: '#1C2224',
    line: '#111018',
    shoe: '#15151B',
    face: '#16131E',
    hair: '#4C3B2E',
  },
  {
    skin: '#C38E6B',
    skinShade: '#A26E4D',
    hand: '#BC8663',
    jacket: '#4B4457',
    jacketShade: '#342F3E',
    accent: '#D98E4B',
    limb: '#1B1924',
    line: '#111018',
    shoe: '#141319',
    face: '#16131E',
    hair: '#1B1820',
  },
  {
    skin: '#DFB598',
    skinShade: '#BF9375',
    hand: '#D8AD90',
    jacket: '#544638',
    jacketShade: '#3A3025',
    accent: '#C6995C',
    limb: '#231E26',
    line: '#111018',
    shoe: '#17141B',
    face: '#16131E',
    hair: '#5A4D48',
  },
];

export const CastSheet: React.FC = () => {
  const [castKey, setCastKey] = useState<CastName>('tariq');
  const [mode, setMode] = useState<AnimationState>('walk');
  const [facing, setFacing] = useState<1 | -1>(-1);
  const [armSlot, setArmSlot] = useState<'near' | 'far'>('near');
  const [propChoice, setPropChoice] = useState<PropChoice>('silverBriefcase');
  const [gripState, setGripState] = useState<'gripping' | 'releasing'>('gripping');
  const [playing, setPlaying] = useState(true);
  const [phase, setPhase] = useState(0.25);
  const [showGuides, setShowGuides] = useState(false);
  const [testerView, setTesterView] = useState<VisualAuditMode>('color');
  const [gridView, setGridView] = useState<VisualAuditMode>('color');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [gridFacing, setGridFacing] = useState<1 | -1>(1);
  const [gridState, setGridState] = useState<'idle' | 'walk' | 'point'>('idle');
  const [overrideVersion, setOverrideVersion] = useState(0);
  const [wwiPoseMode, setWwiPoseMode] = useState<WwiRefPoseMode>('holdingProp');
  const [wwiViewMode, setWwiViewMode] = useState<VisualAuditMode>('color');

  // Deterministic Future-Story Character Generator state
  const [genAgeGroup, setGenAgeGroup] = useState<AgeGroup>('adult');
  const [genSeedText, setGenSeedText] = useState('story-02-investigator-1');
  const [genCounter, setGenCounter] = useState(1);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const speed = mode === 'run' ? 0.55 : mode === 'walk' ? 0.34 : 0.3;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setPhase((p) => (p + dt * speed) % 1);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, mode]);

  const activeEntry = useMemo(
    () => CHARACTER_LIBRARY.find((c) => c.key === castKey) ?? CHARACTER_LIBRARY[0],
    [castKey],
  );

  const activeIdentity = useMemo(() => {
    void overrideVersion;
    return getEffectiveCharacterIdentity(castKey);
  }, [castKey, overrideVersion]);

  const isCustomized = useMemo(() => {
    void overrideVersion;
    return hasCharacterIdentityOverride(castKey);
  }, [castKey, overrideVersion]);

  const coreDiversityStats = useMemo(() => {
    void overrideVersion;
    const coreEntries = CHARACTER_LIBRARY.filter((c) => c.category === 'Core Episode');
    const coreIds = coreEntries.map((c) => getEffectiveCharacterIdentity(c.key));
    const uniqueHairs = new Set(coreIds.map((id) => id.hairStyle)).size;
    let maxPairSim = 0;
    for (let i = 0; i < coreIds.length; i++) {
      for (let j = i + 1; j < coreIds.length; j++) {
        const a = coreIds[i];
        const b = coreIds[j];
        if (a.baseIdentityId === b.id || b.baseIdentityId === a.id) continue;
        maxPairSim = Math.max(maxPairSim, computeIdentitySimilarity(a, b));
      }
    }
    return {
      coreCount: coreIds.length,
      uniqueHairs,
      maxPairSimPct: Math.round(maxPairSim * 100),
    };
  }, [overrideVersion]);

  const { pose, loadedSide } = useMemo(
    () =>
      buildAnimationStatePose({
        state: mode,
        facing,
        phase,
        x: 460,
        groundY: 368,
        scale: activeEntry.scale * 0.92,
        prop: propChoice,
        gripState,
        armSlot,
        hasWatch: activeEntry.hasWatch,
        bloodHand: activeEntry.bloodHand,
      }),
    [activeEntry, mode, facing, phase, propChoice, gripState, armSlot],
  );

  const nearArmName = resolveArmSide('near', pose.facing);
  const farArmName = resolveArmSide('far', pose.facing);

  const anchorInfo = useMemo(() => {
    const side = loadedSide ?? nearArmName;
    return { side, ...getHandAnchor(pose, side) };
  }, [pose, loadedSide, nearArmName]);

  const filteredCast = useMemo(
    () =>
      categoryFilter === 'All'
        ? CHARACTER_LIBRARY
        : CHARACTER_LIBRARY.filter((c) => c.category === categoryFilter),
    [categoryFilter],
  );

  const updateActiveTrait = <K extends keyof CharacterIdentity>(key: K, value: CharacterIdentity[K]) => {
    saveCharacterIdentityOverride(castKey, { [key]: value });
    setOverrideVersion((v) => v + 1);
  };

  const handleResetIdentity = () => {
    resetCharacterIdentityOverride(castKey);
    setOverrideVersion((v) => v + 1);
  };

  // Generate a collision-free candidate against the Core Episode cast
  const generatedPreview = useMemo(() => {
    const corePool = CHARACTER_LIBRARY.filter((c) => c.category === 'Core Episode').map(
      (c) => CHARACTER_IDENTITIES[c.key] ?? getEffectiveCharacterIdentity(c.key),
    );
    const seedNum = hashCharacterSeed(`${genSeedText}:${genAgeGroup}`);
    const [identity] = allocateDistinctStoryCast(
      [{ id: `custom_${seedNum}`, ageGroup: genAgeGroup, seed: seedNum }],
      corePool,
      0.56,
    );
    const maxSim = corePool.reduce((mx, other) => Math.max(mx, computeIdentitySimilarity(identity, other)), 0);
    const palette = GENERATED_PALETTES[seedNum % GENERATED_PALETTES.length];
    const look: Look = {
      id: identity.id,
      ...palette,
      identity,
    };
    return { identity, look, maxSimPct: Math.round(maxSim * 100) };
  }, [genSeedText, genAgeGroup]);

  const testerScale = activeEntry.scale * 0.92;
  const testerHeadY = 368 - 354 * testerScale;
  const testerViewBox =
    testerView === 'portrait'
      ? `${Math.round(460 - 155 * testerScale)} ${Math.round(testerHeadY - 102 * testerScale)} ${Math.round(310 * testerScale)} ${Math.round(218 * testerScale)}`
      : '0 -58 920 488';
  const testerSilhouette = testerView === 'silhouette';

  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      {/* INTERACTIVE SHARED RIG, IDENTITY & PROP POSE TESTER */}
      <div className="mb-10 overflow-hidden rounded-xl border border-white/10 bg-[#111018]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div>
            <p className="text-xs font-medium text-amber-400">
              Shared Engine Inspector · {CHARACTER_LIBRARY.length} Distinct Identities · 9 Animation States
            </p>
            <h2 className="text-lg font-semibold text-[#F4EFE6]">
              Interactive Rig, Visual Identity &amp; Silhouette Audit
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Color / Face Close-Up / Silhouette audit toggle */}
            <div className="flex rounded-lg border border-white/10 bg-[#171420] p-0.5 text-xs">
              {(
                [
                  { id: 'color', label: 'Color Full' },
                  { id: 'portrait', label: 'Face Close-Up' },
                  { id: 'silhouette', label: 'Silhouette' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setTesterView(v.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    testerView === v.id ? 'bg-amber-500/20 text-amber-300' : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-[#0B090F] hover:bg-amber-400"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGuides((g) => !g)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                showGuides
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-white/5 text-[#9D93A8]'
              }`}
            >
              {showGuides ? 'Guides: ON' : 'Guides: OFF'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Live Rig Viewport */}
          <div className="relative flex flex-col justify-between bg-[#15121F] lg:col-span-8">
            <svg viewBox={testerViewBox} className="block w-full flex-1">
              <AmberDefs />
              <rect
                x={0}
                y={-120}
                width={920}
                height={560}
                fill={testerSilhouette ? '#C8BCA6' : '#161321'}
              />
              {!testerSilhouette && (
                <>
                  <Cone d="M 428 0 L 492 0 L 740 372 L 180 372 Z" o={0.22} />
                  <LightPool x={460} y={372} rx={300} ry={28} o={0.34} />
                </>
              )}
              <rect
                x={0}
                y={368}
                width={920}
                height={62}
                fill={testerSilhouette ? '#B4A791' : '#211C2C'}
              />
              <line
                x1={0}
                y1={368}
                x2={920}
                y2={368}
                stroke={testerSilhouette ? '#7D7260' : '#4C445C'}
                strokeWidth={2.5}
              />
              {Array.from({ length: 11 }).map((_, i) => (
                <line
                  key={i}
                  x1={60 + i * 80}
                  y1={368}
                  x2={60 + i * 80}
                  y2={378}
                  stroke={testerSilhouette ? '#877B68' : '#5E5670'}
                  strokeWidth={1.5}
                />
              ))}

              <Actor
                look={LOOKS[castKey]}
                pose={pose}
                debugGuides={showGuides}
                silhouette={testerSilhouette}
                identityOverride={activeIdentity}
              />
            </svg>

            {/* Live numeric readout */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D0C14] px-4 py-2 font-mono-tab text-[11px] text-[#ABA2B8]">
              <span>
                Facing: <strong className="text-[#F4EFE6]">{pose.facing === 1 ? 'RIGHT (+1)' : 'LEFT (-1)'}</strong>
              </span>
              <span>
                Layering:{' '}
                <strong className="text-emerald-300">
                  Far={farArmName} → Torso → Near={nearArmName}
                </strong>
              </span>
              <span>
                Identity:{' '}
                <strong className="text-amber-300">
                  {formatTraitLabel(activeIdentity.hairStyle)} · {formatTraitLabel(activeIdentity.headShape)} ·{' '}
                  {formatTraitLabel(activeIdentity.eyeShape)}
                </strong>
              </span>
              <span>
                Socket ({anchorInfo.side}):{' '}
                <strong className="text-amber-400">
                  ({anchorInfo.world.x.toFixed(0)}, {anchorInfo.world.y.toFixed(0)})
                </strong>
              </span>
            </div>
          </div>

          {/* Controls Sidebar */}
          <div className="flex flex-col gap-3.5 border-t border-white/10 p-5 lg:col-span-4 lg:border-l lg:border-t-0">
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#9D93A8]">
                <span>Character ({CHARACTER_LIBRARY.length} Library Presets)</span>
                <span className="font-ar text-amber-400">{activeEntry.arName}</span>
              </label>
              <select
                value={castKey}
                onChange={(e) => setCastKey(e.target.value as CastName)}
                className="w-full rounded-md border border-white/15 bg-[#191624] px-3 py-2 text-xs text-[#F4EFE6] outline-none focus:border-amber-500/60"
              >
                {(['Core Episode', 'AmberFrame Reference', 'Station & World Cast'] as const).map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {CHARACTER_LIBRARY.filter((c) => c.category === cat).map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name} — {c.arName}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9D93A8]">Facing Direction</label>
                <div className="flex gap-1.5">
                  {([-1, 1] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setFacing(dir)}
                      className={`flex-1 rounded-md border py-1.5 text-xs font-medium ${
                        facing === dir
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                          : 'border-white/10 bg-white/5 text-[#ABA2B8]'
                      }`}
                    >
                      {dir === -1 ? '← Left' : 'Right →'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#9D93A8]">Prop Arm Slot</label>
                <div className="flex gap-1.5">
                  {(['near', 'far'] as const).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setArmSlot(slot)}
                      className={`flex-1 rounded-md border py-1.5 text-xs font-medium capitalize ${
                        armSlot === slot
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                          : 'border-white/10 bg-white/5 text-[#ABA2B8]'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9D93A8]">Animation State (All 9)</label>
              <div className="grid grid-cols-3 gap-1">
                {ANIMATION_STATE_OPTIONS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMode(m.key)}
                    className={`rounded-md border py-1.5 text-xs font-medium ${
                      mode === m.key
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/5 text-[#ABA2B8]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-[#9D93A8]">Held Socket Prop</label>
                <div className="flex gap-1">
                  {(['gripping', 'releasing'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGripState(g)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                        gripState === g
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                          : 'border-white/10 bg-white/5 text-[#ABA2B8]'
                      }`}
                    >
                      {g === 'gripping' ? 'Grip' : 'Release'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PROP_OPTIONS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPropChoice(p.key)}
                    className={`rounded-md border px-2.5 py-1 text-left text-xs ${
                      propChoice === p.key
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/5 text-[#ABA2B8]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-[#9D93A8]">
                <span>Manual Cycle Scrub</span>
                <span className="font-mono-tab text-[#F4EFE6]">{Math.round(phase * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={phase}
                onChange={(e) => {
                  setPlaying(false);
                  setPhase(parseFloat(e.target.value));
                }}
                className="amber-slider w-full"
              />
            </div>
          </div>
        </div>

        {/* CONTROLLED CHARACTER IDENTITY CUSTOMIZER (PERSISTENT OVERRIDES) */}
        <div className="border-t border-white/10 bg-[#0E0D15] px-5 py-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-[#F4EFE6] uppercase">
                Controlled Identity Customizer — {activeEntry.name}
              </h3>
              {activeIdentity.baseIdentityId && (
                <span className="rounded border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  Age Variant of {activeIdentity.baseIdentityId} (+15 yrs)
                </span>
              )}
              {isCustomized && (
                <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  Saved Override
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#9D93A8]">
                Changes persist cleanly across Live Preview &amp; Export (never randomized).
              </span>
              {isCustomized && (
                <button
                  type="button"
                  onClick={handleResetIdentity}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-[#F4EFE6] hover:bg-white/10"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Default</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Hairstyle</label>
              <select
                value={activeIdentity.hairStyle}
                onChange={(e) => updateActiveTrait('hairStyle', e.target.value as HairStyle)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_HAIR_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Head Shape</label>
              <select
                value={activeIdentity.headShape}
                onChange={(e) => updateActiveTrait('headShape', e.target.value as HeadShape)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_HEAD_SHAPES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Eye Shape</label>
              <select
                value={activeIdentity.eyeShape}
                onChange={(e) => updateActiveTrait('eyeShape', e.target.value as EyeShape)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_EYE_SHAPES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Eyebrows</label>
              <select
                value={activeIdentity.browStyle}
                onChange={(e) => updateActiveTrait('browStyle', e.target.value as BrowStyle)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_BROW_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Nose</label>
              <select
                value={activeIdentity.noseStyle}
                onChange={(e) => updateActiveTrait('noseStyle', e.target.value as NoseStyle)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_NOSE_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Mouth</label>
              <select
                value={activeIdentity.mouthStyle}
                onChange={(e) => updateActiveTrait('mouthStyle', e.target.value as MouthStyle)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_MOUTH_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Facial Detail</label>
              <select
                value={activeIdentity.facialDetail}
                onChange={(e) => updateActiveTrait('facialDetail', e.target.value as FacialDetail)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_FACIAL_DETAILS.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Facial Hair</label>
              <select
                value={activeIdentity.facialHair}
                onChange={(e) => updateActiveTrait('facialHair', e.target.value as FacialHair)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_FACIAL_HAIR.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Accessory</label>
              <select
                value={activeIdentity.accessory}
                onChange={(e) => updateActiveTrait('accessory', e.target.value as Accessory)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_ACCESSORIES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#9D93A8]">Outfit Silhouette</label>
              <select
                value={activeIdentity.outfitStyle}
                onChange={(e) => updateActiveTrait('outfitStyle', e.target.value as OutfitStyle)}
                className="w-full rounded-md border border-white/15 bg-[#181523] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
              >
                {ALL_OUTFIT_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatTraitLabel(opt)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* FUTURE STORY DETERMINISTIC CHARACTER GENERATOR */}
      <div className="mb-10 rounded-xl border border-white/10 bg-[#111018] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-amber-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Future Story Casting Engine · Deterministic Seed + Collision Prevention</span>
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-[#F4EFE6]">
              Generate Distinct New Story Character
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={genAgeGroup}
              onChange={(e) => setGenAgeGroup(e.target.value as AgeGroup)}
              className="rounded-md border border-white/15 bg-[#191624] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
            >
              {AGE_GROUPS.map((ag) => (
                <option key={ag} value={ag}>
                  Age: {formatTraitLabel(ag)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={genSeedText}
              onChange={(e) => setGenSeedText(e.target.value)}
              placeholder="Deterministic seed"
              className="w-44 rounded-md border border-white/15 bg-[#191624] px-2.5 py-1.5 font-mono-tab text-xs text-[#F4EFE6] outline-none focus:border-amber-500/60"
            />
            <button
              type="button"
              onClick={() => {
                const next = genCounter + 1;
                setGenCounter(next);
                setGenSeedText(`story-role-${next}`);
              }}
              className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Next Distinct Seed</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="grid grid-cols-2 gap-3 md:col-span-5">
            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#181523]">
              <svg viewBox="104 -74 212 178" className="h-40 w-full">
                <rect x="0" y="-120" width="420" height="460" fill="#181523" />
                <Actor
                  look={generatedPreview.look}
                  pose={{
                    ...basePose,
                    x: 210,
                    y: 288 - 140 * 0.78,
                    groundY: 288,
                    scale: 0.78,
                    yaw: 0.45,
                    facing: 1,
                    expr: 'neutral',
                  }}
                />
              </svg>
              <div className="border-t border-white/10 px-2.5 py-1 text-center text-[11px] text-[#9D93A8]">
                Color Portrait
              </div>
            </div>
            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#C8BCA6]">
              <svg viewBox="104 -74 212 178" className="h-40 w-full">
                <rect x="0" y="-120" width="420" height="460" fill="#C8BCA6" />
                <Actor
                  look={generatedPreview.look}
                  silhouette
                  pose={{
                    ...basePose,
                    x: 210,
                    y: 288 - 140 * 0.78,
                    groundY: 288,
                    scale: 0.78,
                    yaw: 0.45,
                    facing: 1,
                    expr: 'neutral',
                  }}
                />
              </svg>
              <div className="border-t border-black/15 bg-[#12101A] px-2.5 py-1 text-center text-[11px] text-[#9D93A8]">
                Pure Silhouette
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#15121F] p-4 md:col-span-7">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Hairstyle</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.hairStyle)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Head &amp; Eyes</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.headShape)} /{' '}
                  {formatTraitLabel(generatedPreview.identity.eyeShape)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Brows &amp; Nose</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.browStyle)} /{' '}
                  {formatTraitLabel(generatedPreview.identity.noseStyle)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Detail / Facial Hair</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.facialDetail)} ·{' '}
                  {formatTraitLabel(generatedPreview.identity.facialHair)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Accessory</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.accessory)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#8E849C] uppercase">Outfit</span>
                <span className="font-medium text-[#F4EFE6]">
                  {formatTraitLabel(generatedPreview.identity.outfitStyle)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
              <span className="text-[#9D93A8]">
                Max similarity vs Core Episode cast:{' '}
                <strong
                  className={
                    generatedPreview.maxSimPct <= 56 ? 'text-emerald-300' : 'text-amber-300'
                  }
                >
                  {generatedPreview.maxSimPct}%
                </strong>{' '}
                (distinct threshold ≤ 56%)
              </span>
              <span className="font-mono-tab text-[11px] text-[#8E849C]">
                Seed #{generatedPreview.identity.seed}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* WWI EPISODE LOCKED CAST REFERENCE ROW (FRONT / SIDE / SITTING / WALKING / HOLDING PROP) */}
      <div className="mb-10 rounded-xl border border-white/10 bg-[#111018] p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs font-medium text-amber-400">
              الحرب العالمية الأولى (1914–1939) · Locked Story Cast Reference Row · Age-Progression Verified
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[#F4EFE6]">
              WWI Cast Continuity Sheet — Yusuf (1914 → 1939), Maryam, Mother, Salem, Baker &amp; Doctor
            </h3>
            <p className="mt-1 text-xs text-[#9D93A8]">
              Inspect every WWI role across Front, Side, Sitting, Walking, and Holding Prop reference poses (Color / Face / Silhouette).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-white/10 bg-[#171420] p-0.5 text-xs">
              {(
                [
                  { id: 'front', label: 'Front' },
                  { id: 'side', label: 'Side' },
                  { id: 'sitting', label: 'Sitting' },
                  { id: 'walking', label: 'Walking' },
                  { id: 'holdingProp', label: 'Holding Prop' },
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setWwiPoseMode(pm.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    wwiPoseMode === pm.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>
            <div className="flex rounded-lg border border-white/10 bg-[#171420] p-0.5 text-xs">
              {(
                [
                  { id: 'color', label: 'Color' },
                  { id: 'portrait', label: 'Face' },
                  { id: 'silhouette', label: 'Silhouette' },
                ] as const
              ).map((vm) => (
                <button
                  key={vm.id}
                  type="button"
                  onClick={() => setWwiViewMode(vm.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    wwiViewMode === vm.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  {vm.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WWI_CAST_REFERENCE_ROW.map((entry) => {
            const sc = entry.scale * 0.72;
            const groundY = 288;
            let refPose: Pose;
            if (wwiPoseMode === 'front') {
              refPose = {
                ...basePose,
                x: 210,
                y: groundY - 140 * sc,
                groundY,
                scale: sc,
                yaw: 0.08,
                facing: 1,
                expr: entry.key === 'maryam' ? 'happy' : 'neutral',
              };
            } else if (wwiPoseMode === 'side') {
              refPose = {
                ...basePose,
                x: 210,
                y: groundY - 140 * sc,
                groundY,
                scale: sc,
                yaw: 0.85,
                facing: 1,
                expr: 'neutral',
              };
            } else if (wwiPoseMode === 'sitting') {
              refPose = {
                ...basePose,
                x: 210,
                y: groundY - 94 * sc,
                groundY,
                scale: sc,
                yaw: 0.55,
                facing: 1,
                legL: { a: 74, b: -74 },
                legR: { a: 78, b: -76 },
                armL: { a: 14, b: 36 },
                armR: { a: 18, b: 34 },
                expr: 'neutral',
              };
            } else if (wwiPoseMode === 'walking') {
              refPose = buildAnimationStatePose({
                state: 'walk',
                facing: 1,
                phase: 0.35,
                x: 210,
                groundY,
                scale: sc,
              }).pose;
            } else {
              const near = resolveArmSide('near', 1);
              const hp = {
                kind: entry.prop,
                gripState: 'gripping' as const,
                scale: 1.0,
                gravityAligned: entry.prop === 'canteen',
              };
              refPose = {
                ...basePose,
                x: 210,
                y: groundY - 140 * sc,
                groundY,
                scale: sc,
                yaw: 0.55,
                facing: 1,
                ...(near === 'L'
                  ? { handL: 'grip' as const, heldPropL: hp, armL: { a: 20, b: 38 }, armR: { a: -6, b: 12 } }
                  : { handR: 'grip' as const, heldPropR: hp, armR: { a: 20, b: 38 }, armL: { a: -6, b: 12 } }),
                expr: entry.key === 'maryam' ? 'happy' : 'neutral',
              };
            }

            const isPort = wwiViewMode === 'portrait';
            const isSil = wwiViewMode === 'silhouette';
            const headY = groundY - 354 * sc;
            const vb = isPort
              ? `${Math.round(210 - 115 * sc)} ${Math.round(headY - 100 * sc)} ${Math.round(230 * sc)} ${Math.round(196 * sc)}`
              : '0 -48 420 368';

            return (
              <div
                key={entry.key}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#15121F]"
              >
                <div className={`relative h-52 w-full ${isSil ? 'bg-[#C8BCA6]' : 'bg-[#181523]'}`}>
                  <svg viewBox={vb} className="h-full w-full">
                    <rect x="0" y="-140" width="420" height="500" fill={isSil ? '#C8BCA6' : '#181523'} />
                    {!isPort && (
                      <>
                        {wwiPoseMode === 'sitting' && (
                          <g opacity={0.85}>
                            <rect x="172" y="216" width="76" height="10" rx="3" fill={isSil ? '#7D7260' : '#4A392C'} />
                            <rect x="178" y="226" width="7" height="62" fill={isSil ? '#7D7260' : '#3A2C21'} />
                            <rect x="235" y="226" width="7" height="62" fill={isSil ? '#7D7260' : '#3A2C21'} />
                          </g>
                        )}
                        <line
                          x1="30"
                          y1="288"
                          x2="390"
                          y2="288"
                          stroke={isSil ? '#8F826D' : '#2D273B'}
                          strokeWidth="2"
                        />
                      </>
                    )}
                    <Actor look={entry.look} pose={refPose} silhouette={isSil} />
                  </svg>
                </div>
                <div className="p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="truncate text-xs font-semibold text-[#F4EFE6]">{entry.name}</h4>
                    <span className="shrink-0 font-ar text-xs font-semibold text-amber-400">
                      {entry.arName}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-[11px] text-[#ABA2B8]">{entry.roleNote}</p>
                  <p className="mt-1 truncate font-mono-tab text-[10px] text-[#7F758E]">
                    {entry.look.identity
                      ? `${formatTraitLabel(entry.look.identity.hairStyle)} · ${formatTraitLabel(entry.look.identity.headShape)} · ${formatTraitLabel(entry.prop)}`
                      : formatTraitLabel(entry.prop)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* FULL 52-CHARACTER CAST CONTINUITY & SILHOUETTE SHEET */}
      <div className="mb-6 flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-amber-400">
            A6 Amber Noir · {CHARACTER_LIBRARY.length} Shared Characters · Core Cast:{' '}
            {coreDiversityStats.uniqueHairs}/{coreDiversityStats.coreCount} Distinct Hairstyles (Max Similarity{' '}
            {coreDiversityStats.maxPairSimPct}%)
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#F4EFE6]">
            Cast Continuity, Face &amp; Silhouette Verification Grid
          </h2>
          <p className="mt-1 text-xs text-[#9D93A8]">
            Switch between Color Full, Face Close-Up, and Pure Silhouette. Click any character to customize or test.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-white/10 bg-[#12101A] p-0.5 text-xs">
            {(
              [
                { id: 'color', label: 'Color' },
                { id: 'portrait', label: 'Face' },
                { id: 'silhouette', label: 'Silhouette' },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setGridView(v.id)}
                className={`rounded-md px-2.5 py-1 ${
                  gridView === v.id ? 'bg-amber-500/20 text-amber-300' : 'text-[#9D93A8]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-white/10 bg-[#12101A] p-0.5 text-xs">
            {(['idle', 'walk', 'point'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setGridState(st)}
                className={`rounded-md px-2.5 py-1 capitalize ${
                  gridState === st ? 'bg-amber-500/20 text-amber-300' : 'text-[#9D93A8]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-white/10 bg-[#12101A] p-0.5 text-xs">
            {([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setGridFacing(dir)}
                className={`rounded-md px-2.5 py-1 ${
                  gridFacing === dir ? 'bg-amber-500/20 text-amber-300' : 'text-[#9D93A8]'
                }`}
              >
                {dir === -1 ? '← Left' : 'Right →'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {(['All', 'Core Episode', 'AmberFrame Reference', 'Station & World Cast'] as CategoryFilter[]).map((cat) => {
          const count =
            cat === 'All'
              ? CHARACTER_LIBRARY.length
              : CHARACTER_LIBRARY.filter((c) => c.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-white/5 text-[#ABA2B8] hover:text-[#F4EFE6]'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {filteredCast.map((c) => {
          const cardIdentity = getEffectiveCharacterIdentity(c.key);
          const cardProp: HeldPropKind | 'none' =
            c.key === 'greyMan' ? 'silverBriefcase' : c.key === 'officer' ? 'radio' : 'none';
          const built =
            gridState === 'idle'
              ? {
                  pose: {
                    ...basePose,
                    x: 210,
                    y: 288 - 140 * c.scale * 0.72,
                    groundY: 288,
                    scale: c.scale * 0.72,
                    yaw: gridFacing * 0.55,
                    facing: gridFacing,
                    expr:
                      c.key === 'olderTariq'
                        ? ('determined' as const)
                        : c.key === 'sara'
                          ? ('happy' as const)
                          : ('neutral' as const),
                    hasWatch: c.hasWatch,
                    bloodHand: c.bloodHand,
                    ...(cardProp !== 'none'
                      ? (() => {
                          const near = resolveArmSide('near', gridFacing);
                          const hp = {
                            kind: cardProp,
                            gripState: 'gripping' as const,
                            scale: cardProp === 'silverBriefcase' ? 0.9 : 1.0,
                            glow: cardProp === 'silverBriefcase' ? 0.9 : 0,
                            gravityAligned: cardProp === 'silverBriefcase',
                          };
                          return near === 'L'
                            ? { handL: 'grip' as const, heldPropL: hp, armL: { a: 6, b: 12 }, armR: { a: -6, b: 10 } }
                            : { handR: 'grip' as const, heldPropR: hp, armR: { a: 6, b: 12 }, armL: { a: -6, b: 10 } };
                        })()
                      : {}),
                    mouthOpen: 0,
                  },
                }
              : buildAnimationStatePose({
                  state: gridState,
                  facing: gridFacing,
                  phase: 0.35,
                  x: 210,
                  groundY: 288,
                  scale: c.scale * 0.72,
                  prop: cardProp,
                  hasWatch: c.hasWatch,
                  bloodHand: c.bloodHand,
                });

          const isPortrait = gridView === 'portrait';
          const isSil = gridView === 'silhouette';
          const cardScale = c.scale * 0.72;
          const headY = 288 - 354 * cardScale;
          const cardViewBox = isPortrait
            ? `${Math.round(210 - 115 * cardScale)} ${Math.round(headY - 100 * cardScale)} ${Math.round(230 * cardScale)} ${Math.round(196 * cardScale)}`
            : '0 -48 420 368';

          return (
            <button
              key={`${c.key}-${overrideVersion}`}
              type="button"
              onClick={() => {
                setCastKey(c.key);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`overflow-hidden rounded-xl border text-left transition-colors ${
                castKey === c.key
                  ? 'border-amber-500/60 bg-[#181424]'
                  : 'border-white/10 bg-[#12101A] hover:border-white/25'
              }`}
            >
              <div className={`relative h-56 w-full ${isSil ? 'bg-[#C8BCA6]' : 'bg-[#191624]'}`}>
                <svg viewBox={cardViewBox} className="h-full w-full">
                  <rect x="0" y="-140" width="420" height="500" fill={isSil ? '#C8BCA6' : '#181523'} />
                  {!isPortrait && (
                    <line
                      x1="30"
                      y1="288"
                      x2="390"
                      y2="288"
                      stroke={isSil ? '#8F826D' : '#2D273B'}
                      strokeWidth="2"
                    />
                  )}
                  <Actor
                    look={c.look}
                    pose={{ ...built.pose, x: 210 }}
                    silhouette={isSil}
                    identityOverride={cardIdentity}
                  />
                </svg>
              </div>
              <div className="p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="truncate text-sm font-semibold text-[#F4EFE6]">{c.name}</h3>
                  <span className="shrink-0 font-ar text-xs font-semibold text-amber-400">{c.arName}</span>
                </div>
                <p className="mt-1 line-clamp-1 text-[11px] text-[#ABA2B8]">{c.role}</p>
                <p className="mt-1.5 truncate font-mono-tab text-[10px] text-[#7F758E]">
                  {formatTraitLabel(cardIdentity.hairStyle)} · {formatTraitLabel(cardIdentity.headShape)} ·{' '}
                  {formatTraitLabel(cardIdentity.eyeShape)}
                  {cardIdentity.accessory !== 'none' ? ` · ${formatTraitLabel(cardIdentity.accessory)}` : ''}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
