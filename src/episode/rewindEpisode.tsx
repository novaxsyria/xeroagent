import React from 'react';
import { autoBlink, breath, camT, clamp, easeIn, easeInOut, easeOut, FPS, kf, lerp, settle, shake } from '../engine/anim';
import { Cone, Dust, Glow, LightPool, LightVeil, TapeLines } from '../engine/light';
import { Actor, basePose, LOOKS, poseAt, walkPose } from '../engine/rig';
import { NOIR } from '../engine/room';
import { FULL_SUBTITLE_POLICY, resolveSubtitleAt, SubtitleCue, SubtitlePolicy } from '../engine/subtitles';
import { ShotMeta } from './timelineData';

/**
 * Reference AmberFrame Episode: «Rewind» ("What if you could rewind ten seconds?")
 * Ported directly onto the upgraded shared rig, hand-socket prop, feathered lighting,
 * and configurable subtitle engine as a cross-episode regression benchmark.
 *
 * Frame-exact 24fps edit (560 frames = 23.333s) synced to /assets/rewind/{voice,sfx,music}.mp3.
 */
export const REWIND_TOTAL_FRAMES = 560;
export const REWIND_DURATION = REWIND_TOTAL_FRAMES / FPS; // 23.333s
export const REWIND_VOICE_URL = '/assets/rewind/voice.mp3';
export const REWIND_DEFAULT_SUBTITLE_POLICY: SubtitlePolicy = FULL_SUBTITLE_POLICY;

export interface RewindEditSegment {
  id: string;
  shot: string;
  startFrame: number;
  endFrame: number;
  reverse?: boolean;
  fromFrame?: number;
  toFrame?: number;
  look?: 'rewind';
}

export const REWIND_EDIT: RewindEditSegment[] = [
  { id: 'E01', shot: 'Sh1', startFrame: 0, endFrame: 22 },
  { id: 'E02', shot: 'Sh2', startFrame: 22, endFrame: 44 },
  { id: 'E03', shot: 'Sh3', startFrame: 44, endFrame: 52 },
  { id: 'E04', shot: 'Sh3', startFrame: 52, endFrame: 58, reverse: true, look: 'rewind' },
  { id: 'E05', shot: 'Sh2', startFrame: 58, endFrame: 80, reverse: true, toFrame: 3, look: 'rewind' },
  { id: 'E06', shot: 'Sh4', startFrame: 80, endFrame: 104 },
  { id: 'E07', shot: 'Sh5', startFrame: 104, endFrame: 140 },
  { id: 'E08', shot: 'Sh6', startFrame: 140, endFrame: 160 },
  { id: 'E09', shot: 'Sh6', startFrame: 160, endFrame: 166, reverse: true, look: 'rewind' },
  { id: 'E10', shot: 'Sh5', startFrame: 166, endFrame: 194, reverse: true, toFrame: 9, look: 'rewind' },
  { id: 'E11', shot: 'Sh7', startFrame: 194, endFrame: 240 },
  { id: 'E12', shot: 'Sh8', startFrame: 240, endFrame: 293 },
  { id: 'E13', shot: 'Sh8', startFrame: 293, endFrame: 326, reverse: true, fromFrame: 52, toFrame: 3, look: 'rewind' },
  { id: 'E14', shot: 'Sh9', startFrame: 326, endFrame: 362 },
  { id: 'E15', shot: 'Sh10', startFrame: 362, endFrame: 456 },
  { id: 'E16', shot: 'Sh11', startFrame: 456, endFrame: 485 },
  { id: 'E17', shot: 'Sh12', startFrame: 485, endFrame: 560 },
];

export const REWIND_ACTS = [
  { id: 'study', label: 'Coffee Mug', arLabel: 'المكتب', start: 0, color: '#F59E0B' },
  { id: 'stairs', label: 'Stairwell Cat', arLabel: 'الدرج', start: 104 / FPS, color: '#D97706' },
  { id: 'class', label: 'Classroom', arLabel: 'الفصل', start: 240 / FPS, color: '#3B82F6' },
  { id: 'roof', label: 'Sun Clock & Turn', arLabel: 'السطح', start: 362 / FPS, color: '#EF4444' },
];

export const REWIND_SHOTS: ShotMeta[] = REWIND_EDIT.map((seg) => {
  const titles: Record<string, { size: ShotMeta['size']; title: string; note: string; loopLabel: string }> = {
    Sh1: { size: 'Medium', title: 'Desk Knock', loopLabel: 'Study · Forward', note: 'Pip reaches across study desk and nudges coffee mug.' },
    Sh2: { size: 'Close-Up', title: 'Mug Drops', loopLabel: 'Study · Forward', note: 'Coffee mug tips off desk edge in dramatic slow arc.' },
    Sh3: { size: 'Close-Up', title: 'Floor Shatter', loopLabel: 'Study · Forward', note: 'Mug smashes onto wooden floor with coffee splash.' },
    Sh4: { size: 'Medium', title: 'Clean Catch (Socketed Mug)', loopLabel: 'Study · Redo', note: 'Rewound Pip catches mug cleanly in hand socket with closed fingers.' },
    Sh5: { size: 'Wide', title: 'Stairs Trip Over Cat', loopLabel: 'Stairs · Forward', note: 'Pip walks down wooden stairwell and trips over startled cat.' },
    Sh6: { size: 'Medium', title: 'Flat Landing & Dizzy', loopLabel: 'Stairs · Forward', note: 'Pip lands flat at stair bottom with dizzy expression.' },
    Sh7: { size: 'Wide', title: 'Big Step Over Cat', loopLabel: 'Stairs · Redo', note: 'After rewind, Pip takes a huge graceful step right over the cat.' },
    Sh8: { size: 'Wide', title: 'Wrong Answer in Class', loopLabel: 'Classroom · Forward', note: 'Pip raises hand, guesses wrong, classmates burst laughing.' },
    Sh9: { size: 'Close-Up', title: 'Right Answer + Shades', loopLabel: 'Classroom · Redo', note: 'After rewind, Pip nails the answer and shades slide onto face.' },
    Sh10: { size: 'Wide', title: 'Rooftop: Sun Clock Title', loopLabel: 'Rooftop · Hook', note: 'Giant glowing sun transforms into spinning rewind clock above city.' },
    Sh11: { size: 'Medium', title: 'Sounds Amazing', loopLabel: 'Rooftop · Beat', note: 'Low angle medium on Pip grinning beneath rooftop string lights.' },
    Sh12: { size: 'Close-Up', title: 'The Turn: Sun Cracks', loopLabel: 'Rooftop · Twist', note: 'Sun cracks crimson, string lights pop out one by one: ruin your life.' },
  };
  const info = titles[seg.shot];
  return {
    id: `${seg.id}·${seg.shot}`,
    start: Number((seg.startFrame / FPS).toFixed(3)),
    end: Number((seg.endFrame / FPS).toFixed(3)),
    act: seg.startFrame < 104 ? 'opening' : seg.startFrame < 240 ? 'loop1' : seg.startFrame < 362 ? 'loop2' : 'finale',
    loopLabel: seg.reverse ? `${info.loopLabel.split('·')[0].trim()} · REWIND` : info.loopLabel,
    size: info.size,
    title: seg.reverse ? `${info.title} (Reverse)` : info.title,
    note: seg.reverse ? 'VHS tape rewind edit pulling action backwards.' : info.note,
  };
});

/** Subtitles derived directly from reference episode /tmp/amberframe/studio/src/episodes/rewind/words.json */
export const REWIND_SUBTITLES: SubtitleCue[] = [
  { start: 0.0, end: 1.62, text: 'You knock your coffee off the desk.' },
  { start: 1.7, end: 2.35, text: 'Rewind.' },
  { start: 2.65, end: 3.35, text: 'You catch it.' },
  { start: 3.45, end: 4.82, text: 'You miss a step on the stairs.' },
  { start: 5.3, end: 6.02, text: 'Rewind.' },
  { start: 6.42, end: 7.92, text: 'You step right over the cat.' },
  { start: 8.05, end: 9.32, text: 'Wrong answer in class.' },
  { start: 9.72, end: 10.45, text: 'Rewind.' },
  { start: 10.88, end: 11.9, text: "Now you're a genius." },
  { start: 12.08, end: 14.88, text: 'What if you could rewind ten seconds any time you want?' },
  { start: 15.25, end: 16.12, text: 'Sounds amazing.' },
  { start: 16.14, end: 17.85, text: "It's about to ruin your life." },
];

export const REWIND_BOOKMARKS: { label: string; time: number }[] = [
  { label: '01 · Desk Knock', time: 0.0 },
  { label: '02 · Mug Shatter & Rewind', time: 46 / FPS },
  { label: '03 · Socketed Mug Catch', time: 86 / FPS },
  { label: '04 · Stairwell Cat Trip', time: 115 / FPS },
  { label: '05 · Step Over Cat', time: 204 / FPS },
  { label: '06 · Classroom Shades', time: 336 / FPS },
  { label: '07 · Sun Clock Title', time: 380 / FPS },
  { label: '08 · Sun Cracks Twist', time: 503 / FPS },
];

export const getRewindSegmentAt = (t: number): RewindEditSegment => {
  const f = clamp(t * FPS, 0, REWIND_TOTAL_FRAMES - 0.001);
  for (const seg of REWIND_EDIT) {
    if (f >= seg.startFrame && f < seg.endFrame) return seg;
  }
  return REWIND_EDIT[REWIND_EDIT.length - 1];
};

export const getRewindShotAt = (t: number): ShotMeta => {
  const seg = getRewindSegmentAt(t);
  return REWIND_SHOTS.find((s) => s.id.startsWith(seg.id)) ?? REWIND_SHOTS[0];
};

export const getRewindSubtitleAt = (
  t: number,
  policy: SubtitlePolicy = REWIND_DEFAULT_SUBTITLE_POLICY,
): SubtitleCue | null => resolveSubtitleAt(REWIND_SUBTITLES, t, policy);

// Shared Ceramic Mug graphic for free-falling/tabletop states before hand-socket catch
const CeramicMug: React.FC<{ x: number; y: number; rot?: number; scale?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
    <path d="M 16 -10 C 30 -10 30 14 16 14" fill="none" stroke="#EDE2CE" strokeWidth={6} strokeLinecap="round" />
    <path d="M 16 -10 C 30 -10 30 14 16 14" fill="none" stroke={NOIR.ink} strokeWidth={2.5} />
    <rect x={-18} y={-20} width={36} height={42} rx={6} fill="#F4ECDE" stroke={NOIR.ink} strokeWidth={4} />
    <rect x={-12} y={-14} width={24} height={7} rx={2} fill="#5C3A21" />
  </g>
);

const StudyBackdrop: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <rect width={1920} height={1080} fill="#1B1726" />
    <rect x={0} y={760} width={1920} height={320} fill="#2A2029" />
    {/* Evening window */}
    <rect x={160} y={130} width={440} height={420} rx={12} fill="#252940" stroke={NOIR.ink} strokeWidth={8} />
    <line x1={380} y1={130} x2={380} y2={550} stroke={NOIR.ink} strokeWidth={8} />
    <line x1={160} y1={340} x2={600} y2={340} stroke={NOIR.ink} strokeWidth={8} />
    <Glow x={1250} y={240} r={420} kind="warm" o={0.34} />
    {/* Desk lamp + feathered cone + floor bounce pool */}
    <Cone d="M 1242 240 L 1278 240 L 1420 760 L 900 760 Z" o={0.26} />
    <LightPool x={1160} y={785} rx={300} ry={44} o={0.36} />
    {/* Wooden study desk */}
    <rect x={760} y={640} width={780} height={34} rx={6} fill="#5B3F33" stroke={NOIR.ink} strokeWidth={6} />
    <rect x={800} y={674} width={30} height={240} fill="#3E2A23" stroke={NOIR.ink} strokeWidth={5} />
    <rect x={1470} y={674} width={30} height={240} fill="#3E2A23" stroke={NOIR.ink} strokeWidth={5} />
    {/* Desk lamp fixture */}
    <path d="M 1380 640 L 1380 420 L 1280 260" fill="none" stroke="#181622" strokeWidth={12} strokeLinecap="round" />
    <polygon points="1220,245 1310,245 1332,292 1198,292" fill="#D4922A" stroke={NOIR.ink} strokeWidth={5} />
    <Dust t={t} seed={31} x0={780} y0={220} w={760} h={540} n={16} />
  </g>
);

const StairwellBackdrop: React.FC<{ t: number; catScared: number }> = ({ t, catScared }) => (
  <g>
    <rect width={1920} height={1080} fill="#181624" />
    <Glow x={960} y={140} r={540} kind="warm" o={0.3} />
    <Cone d="M 930 80 L 990 80 L 1400 920 L 520 920 Z" o={0.2} />
    {/* Wooden staircase descending left -> right */}
    {Array.from({ length: 8 }).map((_, i) => (
      <g key={i}>
        <rect
          x={260 + i * 165}
          y={260 + i * 78}
          width={210}
          height={42}
          rx={4}
          fill="#5A3F32"
          stroke={NOIR.ink}
          strokeWidth={6}
        />
        <rect
          x={260 + i * 165}
          y={302 + i * 78}
          width={185}
          height={56}
          fill="#352520"
          stroke={NOIR.ink}
          strokeWidth={4}
        />
      </g>
    ))}
    {/* Ground landing */}
    <rect x={0} y={884} width={1920} height={196} fill="#2A2029" stroke={NOIR.ink} strokeWidth={5} />
    {/* Orange tabby cat sitting on step 4 */}
    <g transform={`translate(${880 + catScared * 18} ${568 - catScared * 36}) rotate(${catScared * -14})`}>
      <ellipse cx={0} cy={12} rx={38} ry={24} fill="#E28B44" stroke={NOIR.ink} strokeWidth={5} />
      <circle cx={-28} cy={-6} r={20} fill="#E28B44" stroke={NOIR.ink} strokeWidth={5} />
      <polygon points="-44,-18 -36,-38 -22,-20" fill="#E28B44" stroke={NOIR.ink} strokeWidth={4} />
      <polygon points="-24,-20 -12,-38 -8,-18" fill="#E28B44" stroke={NOIR.ink} strokeWidth={4} />
      <path d="M 34 8 Q 62 -24 46 -44" fill="none" stroke="#E28B44" strokeWidth={9} strokeLinecap="round" />
      <circle cx={-34} cy={-8} r={catScared > 0.3 ? 5 : 3} fill="#141522" />
      <circle cx={-20} cy={-8} r={catScared > 0.3 ? 5 : 3} fill="#141522" />
    </g>
    <Dust t={t} seed={47} x0={240} y0={120} w={1440} h={760} n={14} />
  </g>
);

const ClassroomBackdrop: React.FC<{ boardText: string; highlightGreen?: boolean }> = ({
  boardText,
  highlightGreen = false,
}) => (
  <g>
    <rect width={1920} height={1080} fill="#1D1B2A" />
    {/* Chalkboard */}
    <rect x={280} y={110} width={1360} height={460} rx={12} fill="#1E3B34" stroke="#6B4B36" strokeWidth={18} />
    <text
      x={960}
      y={320}
      textAnchor="middle"
      fill={highlightGreen ? '#6EE7B7' : '#F4ECDE'}
      fontSize={72}
      fontWeight={800}
      className="font-mono-tab"
    >
      {boardText}
    </text>
    <Cone d="M 900 0 L 1020 0 L 1440 920 L 480 920 Z" o={0.18} />
    <rect x={0} y={840} width={1920} height={240} fill="#2A222E" />
  </g>
);

const RooftopBackdrop: React.FC<{
  t: number;
  sunCrack: number;
  lightsOut: number;
  clockSpin: number;
}> = ({ t, sunCrack, lightsOut, clockSpin }) => {
  const skyTop = sunCrack > 0.2 ? '#120816' : '#1A1328';
  const skyBot = sunCrack > 0.2 ? '#3C121D' : '#4C2A3B';
  return (
    <g>
      <defs>
        <linearGradient id="rwSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
      </defs>
      <rect width={1920} height={1080} fill="url(#rwSky)" />

      {/* Giant Sun-Clock */}
      <g transform="translate(960 360)">
        <Glow x={0} y={0} r={420} kind={sunCrack > 0.2 ? 'red' : 'warm'} o={0.45} />
        <circle
          r={195}
          fill={sunCrack > 0.2 ? '#D93B3B' : '#F5B552'}
          stroke={NOIR.ink}
          strokeWidth={8}
        />
        {/* Clock tick marks */}
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * 30 * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={Math.cos(a) * 150}
              y1={Math.sin(a) * 150}
              x2={Math.cos(a) * 176}
              y2={Math.sin(a) * 176}
              stroke={NOIR.ink}
              strokeWidth={6}
              strokeLinecap="round"
            />
          );
        })}
        {/* Rewinding clock hands */}
        <line
          x1={0}
          y1={0}
          x2={Math.sin((-clockSpin * 420 * Math.PI) / 180) * 136}
          y2={-Math.cos((-clockSpin * 420 * Math.PI) / 180) * 136}
          stroke={NOIR.ink}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <line
          x1={0}
          y1={0}
          x2={Math.sin((-clockSpin * 90 * Math.PI) / 180) * 92}
          y2={-Math.cos((-clockSpin * 90 * Math.PI) / 180) * 92}
          stroke={NOIR.ink}
          strokeWidth={12}
          strokeLinecap="round"
        />
        <circle r={12} fill={NOIR.ink} />
        {/* Cracks spreading across the sun */}
        {sunCrack > 0.05 ? (
          <g stroke="#14080E" strokeWidth={8} strokeLinecap="round" opacity={clamp(sunCrack * 1.4)}>
            <path d="M 0 0 L -85 -120 L -155 -75 M 0 0 L 110 -85 L 175 -110 M 0 0 L 70 120 L 145 145 M 0 0 L -115 90" />
          </g>
        ) : null}
      </g>

      {/* City skyline silhouette */}
      <path
        d="M 0 1080 L 0 740 L 140 740 L 140 660 L 290 660 L 290 730 L 470 730 L 470 610 L 650 610 L 650 755 L 890 755 L 890 675 L 1090 675 L 1090 740 L 1310 740 L 1310 620 L 1510 620 L 1510 735 L 1720 735 L 1720 680 L 1920 680 L 1920 1080 Z"
        fill="#13101D"
      />
      {/* Rooftop ledge */}
      <rect x={0} y={840} width={1920} height={240} fill="#1F1B2B" stroke={NOIR.ink} strokeWidth={7} />

      {/* Festive string lights across rooftop that pop out one by one in Sh12 */}
      <path d="M 80 180 Q 960 320 1840 180" fill="none" stroke={NOIR.ink} strokeWidth={4} />
      {Array.from({ length: 15 }).map((_, i) => {
        const u = i / 14;
        const bx = lerp(120, 1800, u);
        const by = 180 + Math.sin(u * Math.PI) * 95;
        const alive = lightsOut < (i + 0.5) / 15;
        return (
          <g key={i}>
            {alive ? <Glow x={bx} y={by} r={34} kind="warm" o={0.42} /> : null}
            <circle
              cx={bx}
              cy={by}
              r={10}
              fill={alive ? '#FFD88A' : '#2C2838'}
              stroke={NOIR.ink}
              strokeWidth={3}
            />
          </g>
        );
      })}
      <Dust t={t} seed={73} x0={160} y0={120} w={1600} h={680} n={12} />
    </g>
  );
};

/**
 * Renders the Rewind reference episode at global time `t` (seconds)
 * using the exact shared AmberFrame rig, prop-socket, and lighting engine.
 */
export const renderRewindScene = (t: number): React.ReactNode => {
  const frame = clamp(t * FPS, 0, REWIND_TOTAL_FRAMES - 0.001);
  const seg = getRewindSegmentAt(t);
  const segLen = Math.max(1, seg.endFrame - seg.startFrame);
  const segProgress = clamp((frame - seg.startFrame) / segLen);

  // Compute shot-local frame `sf` (handles forward & reverse-rewind edit segments!)
  const defaultSpan = segLen;
  const fromF = seg.fromFrame ?? (seg.reverse ? defaultSpan : 0);
  const toF = seg.toFrame ?? (seg.reverse ? 0 : defaultSpan);
  const sf = lerp(fromF, toF, segProgress);
  const slt = sf / FPS;
  const blink = autoBlink(t, 3.6, 0.3);
  const br = breath(t, 2.5, 2.0);

  let content: React.ReactNode = null;

  switch (seg.shot) {
    case 'Sh1': {
      const reach = easeInOut(clamp(sf / 18));
      const mugSlide = easeOut(clamp((sf - 10) / 12));
      content = (
        <g transform={camT(1020, 560, lerp(1.06, 1.16, reach))}>
          <StudyBackdrop t={t} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 920,
              y: 860 - 140 * 1.05,
              groundY: 860,
              scale: 1.05,
              facing: 1,
              yaw: 0.52,
              tilt: lerp(0, 10, reach),
              armR: { a: lerp(24, 96, reach), b: lerp(18, 24, reach) },
              armL: { a: -8, b: 14 },
              expr: sf > 13 ? 'oops' : 'neutral',
              blink,
              breathOffset: br,
            }}
          />
          <CeramicMug x={lerp(1160, 1290, mugSlide)} y={616} rot={mugSlide * 18} scale={1.1} />
        </g>
      );
      break;
    }

    case 'Sh2': {
      const p = clamp(sf / 22);
      content = (
        <g transform={camT(1240, 620, lerp(1.38, 1.56, p))}>
          <StudyBackdrop t={t} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 930,
              y: 860 - 140 * 1.05,
              groundY: 860,
              scale: 1.05,
              facing: 1,
              yaw: 0.65,
              tilt: 14,
              armR: { a: 94, b: 22 },
              expr: 'shock',
              blink: 0,
            }}
          />
          <CeramicMug
            x={lerp(1290, 1410, p)}
            y={lerp(616, 860, easeIn(p))}
            rot={lerp(20, 135, p)}
            scale={1.15}
          />
        </g>
      );
      break;
    }

    case 'Sh3': {
      const splash = easeOut(clamp(sf / 8));
      const sh = shake(slt, 0.05, 0.25, 12);
      content = (
        <g transform={camT(1340 + sh.x, 790 + sh.y, 1.72)}>
          <StudyBackdrop t={t} />
          {/* Coffee puddle & shards */}
          <ellipse cx={1390} cy={886} rx={lerp(18, 128, splash)} ry={lerp(6, 26, splash)} fill="#4E2D18" opacity={0.9} />
          {[-68, -24, 18, 56].map((dx, i) => (
            <polygon
              key={i}
              points={`${1390 + dx * splash},${874 - (i % 2) * 14 * splash} ${1408 + dx * splash},${882} ${1382 + dx * splash},${890}`}
              fill="#F4ECDE"
              stroke={NOIR.ink}
              strokeWidth={3}
            />
          ))}
        </g>
      );
      break;
    }

    case 'Sh4': {
      // Catches falling mug into the SHARED RIG HAND SOCKET (`heldPropR: 'mug'`)!
      const caught = sf >= 6;
      const catchBounce = caught ? settle((sf - 6) / FPS, 8) : 0;
      content = (
        <g transform={camT(1060, 580, lerp(1.18, 1.32, clamp(sf / 24)))}>
          <StudyBackdrop t={t} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 960,
              y: 860 - 140 * 1.05 + catchBounce * 0.4,
              groundY: 860,
              scale: 1.05,
              facing: 1,
              yaw: 0.45,
              tilt: caught ? 6 : 12,
              armR: { a: caught ? 74 : 88, b: caught ? 42 : 24 },
              armL: { a: -10, b: 16 },
              handR: caught ? 'grip' : 'open',
              heldPropR: caught ? { kind: 'mug', gripState: 'gripping', scale: 1.05 } : undefined,
              expr: caught ? 'smug' : 'determined',
              blink,
            }}
          />
          {!caught ? (
            <CeramicMug x={lerp(1220, 1088, clamp(sf / 6))} y={lerp(560, 682, clamp(sf / 6))} rot={lerp(42, 0, clamp(sf / 6))} />
          ) : null}
        </g>
      );
      break;
    }

    case 'Sh5': {
      const p = clamp(sf / 36);
      const px = lerp(340, 1260, p);
      const stairY = 260 + clamp((px - 260) / 165, 0, 7) * 78;
      const tripped = sf >= 14;
      const pose = tripped
        ? poseAt(
            sf,
            [
              { t: 14, p: { x: 760, y: 500, groundY: 640, scale: 0.88, facing: 1, tilt: 45, spin: 0, expr: 'shock', armL: { a: 110, b: 25 }, armR: { a: 120, b: 20 } } },
              { t: 36, p: { x: 1320, y: 810, groundY: 884, scale: 0.88, facing: 1, tilt: 85, spin: 320, expr: 'shock', armL: { a: 125, b: 30 }, armR: { a: -40, b: 20 } } },
            ],
            basePose,
          )
        : walkPose(px, stairY, 0.88, 1, { expr: 'happy', tilt: 8 });
      content = (
        <g transform={camT(lerp(660, 1180, p), lerp(440, 660, p), 1.08)}>
          <StairwellBackdrop t={t} catScared={tripped ? clamp((sf - 13) / 6) : 0} />
          <Actor look={LOOKS.pipHood} pose={pose} />
        </g>
      );
      break;
    }

    case 'Sh6': {
      const sh = shake(slt, 0.1, 0.25, 10);
      content = (
        <g transform={camT(1280 + sh.x, 710 + sh.y, 1.42)}>
          <StairwellBackdrop t={t} catScared={0.6} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 1320,
              y: 840,
              groundY: 884,
              scale: 0.9,
              facing: 1,
              spin: 82,
              armL: { a: 84, b: 22 },
              armR: { a: -35, b: 18 },
              expr: 'dizzy',
              squash: clamp(1 - sf / 8) * 0.28,
            }}
          />
        </g>
      );
      break;
    }

    case 'Sh7': {
      // Big graceful step RIGHT OVER the cat using shared walkPose!
      const p = clamp(sf / 46);
      const px = lerp(520, 1480, p);
      const baseStairY = 260 + clamp((px - 260) / 165, 0, 7) * 78;
      const leapArc = Math.sin(clamp((p - 0.2) / 0.4) * Math.PI) * (p > 0.2 && p < 0.6 ? 135 : 0);
      content = (
        <g transform={camT(lerp(760, 1240, p), lerp(500, 660, p), 1.1)}>
          <StairwellBackdrop t={t} catScared={0} />
          <Actor
            look={LOOKS.pipHood}
            pose={walkPose(px, baseStairY - leapArc, 0.88, 1, {
              expr: 'smug',
              groundY: baseStairY,
              tilt: leapArc > 20 ? 12 : 4,
            })}
          />
        </g>
      );
      break;
    }

    case 'Sh8': {
      const laugh = sf >= 26;
      content = (
        <g transform={camT(960, 560, lerp(1.02, 1.12, clamp(sf / 53)))}>
          <ClassroomBackdrop boardText="E = mc²   →   42 ??" />
          <Actor
            look={LOOKS.sis}
            pose={{
              ...basePose,
              x: 560,
              y: 850 - 140 * 0.9,
              groundY: 850,
              scale: 0.9,
              facing: 1,
              yaw: 0.55,
              expr: laugh ? 'happy' : 'neutral',
              tilt: laugh ? Math.sin(sf * 1.4) * 5 : 0,
            }}
          />
          <Actor
            look={LOOKS.mo}
            pose={{
              ...basePose,
              x: 1360,
              y: 850 - 140 * 0.9,
              groundY: 850,
              scale: 0.9,
              facing: -1,
              yaw: -0.55,
              expr: laugh ? 'happy' : 'neutral',
              tilt: laugh ? Math.sin(sf * 1.4 + 1) * 5 : 0,
            }}
          />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 960,
              y: 865 - 140 * 0.96,
              groundY: 865,
              scale: 0.96,
              facing: 1,
              yaw: 0.25,
              armR: { a: sf > 8 && sf < 28 ? 132 : 16, b: 14 },
              expr: laugh ? 'oops' : 'determined',
              blink,
            }}
          />
        </g>
      );
      break;
    }

    case 'Sh9': {
      const shades = easeOut(clamp((sf - 10) / 8));
      content = (
        <g transform={camT(960, 520, lerp(1.32, 1.54, clamp(sf / 36)))}>
          <ClassroomBackdrop boardText="E = mc²   ✓" highlightGreen />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 960,
              y: 920 - 140 * 1.35,
              groundY: 920,
              scale: 1.35,
              facing: 1,
              yaw: 0.12,
              armR: { a: 68, b: 46 },
              handR: 'point',
              expr: 'cool',
              glasses: shades,
              blink: 0,
            }}
          />
        </g>
      );
      break;
    }

    case 'Sh10': {
      const spin = clamp((sf - 18) / 56);
      content = (
        <g transform={camT(960, 520, lerp(1.0, 1.12, clamp(sf / 94)))}>
          <RooftopBackdrop t={t} sunCrack={0} lightsOut={0} clockSpin={spin} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 560,
              y: 860 - 140 * 0.92,
              groundY: 860,
              scale: 0.92,
              facing: 1,
              yaw: 0.55,
              headTilt: -14,
              expr: 'happy',
              blink,
              breathOffset: br,
            }}
          />
          <text
            x={960}
            y={740}
            textAnchor="middle"
            fill="#F4ECDE"
            fontSize={86}
            fontWeight={800}
            letterSpacing={8}
            opacity={clamp(sf / 18)}
          >
            REWIND
          </text>
        </g>
      );
      break;
    }

    case 'Sh11': {
      content = (
        <g transform={camT(960, 560, lerp(1.38, 1.48, clamp(sf / 29)))}>
          <RooftopBackdrop t={t} sunCrack={0} lightsOut={0} clockSpin={1} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 960,
              y: 910 - 140 * 1.35,
              groundY: 910,
              scale: 1.35,
              facing: 1,
              yaw: 0.16,
              expr: 'smug',
              blink,
              breathOffset: br,
            }}
          />
        </g>
      );
      break;
    }

    case 'Sh12':
    default: {
      const crack = clamp((sf - 18) / 14);
      const lightsOut = clamp((sf - 20) / 34);
      const sh = shake(slt, 18 / FPS, 0.35, 11);
      content = (
        <g transform={camT(960 + sh.x, 540 + sh.y, lerp(1.22, 1.56, clamp(sf / 75)))}>
          <RooftopBackdrop t={t} sunCrack={crack} lightsOut={lightsOut} clockSpin={1 + crack * 0.35} />
          <Actor
            look={LOOKS.pipHood}
            pose={{
              ...basePose,
              x: 960,
              y: 910 - 140 * 1.35,
              groundY: 910,
              scale: 1.35,
              facing: 1,
              yaw: kf(sf, [[0, 0.15], [22, -0.05], [75, 0.04]]),
              expr: sf > 18 ? 'worried' : 'neutral',
              blink: 0,
              envLight: crack > 0.2 ? 'crimson' : 'warm',
            }}
          />
          <LightVeil id="rw-sh12" lights={[[960, 360, 520]]} o={0.18 + crack * 0.28} />
        </g>
      );
      break;
    }
  }

  return (
    <g>
      {content}
      {seg.look === 'rewind' ? <TapeLines t={t} intensity={1.15} /> : null}
    </g>
  );
};
