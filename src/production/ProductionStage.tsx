import React, { useId } from 'react';
import { clamp, easeInOut, lerp } from '../engine/anim';
import { AmberDefs } from '../engine/light';
import { Camera } from '../engine/room';
import { Actor, idlePose, LOOKS, runPose, walkPose, type Expr, type Look, type Pose } from '../engine/rig';
import { RtlText } from '../engine/sets/wwiSets';
import { solveArmToWorldTarget } from '../episode/wwiShotsPart1';
import { WWI_LOOKS } from '../episode/wwiCast';
import { KNOB_X, KNOB_Y, StorySet, SUPPORT_Y, SupportSurface } from './ProductionSets';
import { FLOOR_Y, type Beat, type CastRole, type EpisodePlan } from './schema';

const modernCast: Record<CastRole, Look> = {
  lead: LOOKS.pipHood, mother: LOOKS.mom, father: LOOKS.professor, sister: LOOKS.sara,
  friend: LOOKS.mo, medic: LOOKS.paramedic, officer: LOOKS.guard,
};
const periodCast: Record<CastRole, Look> = {
  lead: WWI_LOOKS.yusufPatched, mother: WWI_LOOKS.mother, father: WWI_LOOKS.baker, sister: WWI_LOOKS.maryam,
  friend: WWI_LOOKS.salem, medic: WWI_LOOKS.medicA, officer: LOOKS.guard,
};
const zoom = { wide: 1, medium: 1.34, close: 1.67, detail: 1.89 };

export function beatAt(plan: EpisodePlan, time: number) {
  let low = 0;
  let high = plan.beats.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (time < plan.beats[middle].end) high = middle;
    else low = middle + 1;
  }
  return low;
}

function stairsFloor(x: number) {
  if (x < 260) return 320;
  return 394 + Math.min(8, Math.floor((x - 260) / 150)) * 74;
}

function travelerRange(beat: Beat) {
  const direction = beat.facing;
  if (beat.place === 'stairs') return [850 - 158 * direction, 850 + 139 * direction];
  if (beat.action === 'enter') return [270 + (direction < 0 ? 1330 : 0), 920];
  if (beat.action === 'run') return [930 - 381 * direction, 930 + 376 * direction];
  return [930 - 187 * direction, 930 + 184 * direction];
}

function makeLeadPose(beat: Beat, local: number, time: number, index: number) {
  const fraction = clamp(local / Math.max(.12, beat.end - beat.start));
  const progress = easeInOut(fraction);
  const amplitude = beat.moving ? 1 : 0;
  const { action, place, facing, prop } = beat;
  const expression: Expr = beat.mood === 'sad' ? 'sad' : beat.mood === 'tense' ? 'worried' : 'neutral';
  const scale = .96;
  const locomotion = action === 'enter' || action === 'walk' || action === 'run' || action === 'stop';
  const [from, to] = travelerRange(beat);
  let x = locomotion ? lerp(from, to, progress * amplitude) : 930 + (index % 2 ? 27 : -27);
  const opensDrawer = action === 'open' && place === 'home' && /(?:الدرج|درج الطاول)/u.test(beat.text);
  const motherOpens = !opensDrawer && action === 'open' && beat.cast.includes('mother') && /(?:أمي|امي|أمك|امك).{0,17}(?:تفتح|فتحت)/u.test(beat.text);
  if ((action === 'open' || action === 'knock') && place === 'home') x = opensDrawer ? 499 : motherOpens ? 990 : 1115;
  if (action === 'rest' || action === 'rescue' || action === 'sit') x = 908;

  const carried = prop && beat.grip ? {
    ...(facing === 1 ? { handL: 'grip', heldPropL: { kind: prop, gripState: 'gripping' } } :
      { handR: 'grip', heldPropR: { kind: prop, gripState: 'gripping' } }),
  } as Partial<Pose> : {};
  const extra: Partial<Pose> = { ...carried, expr: expression };
  const gait = locomotion && amplitude && !(action === 'stop' && fraction > .62);
  const stoppedX = lerp(from, to, easeInOut(Math.min(fraction, .62)) * amplitude);
  if (action === 'stop') x = stoppedX;
  const floor = place === 'stairs' ? stairsFloor(x) : beat.floorY;
  let pose = gait
    ? (action === 'run' ? runPose : walkPose)(x, floor, scale, facing, extra)
    : idlePose(x, floor, scale, facing, time, extra);
  if (!gait) {
    const attention = Math.sin(fraction * Math.PI) * amplitude;
    if (action === 'talk') Object.assign(pose, { look: facing, armL: { a: 28 + 36 * attention, b: 52 }, headTilt: -5 * attention });
    if (action === 'reveal' || action === 'search') Object.assign(pose, { expr: action === 'reveal' ? 'shock' : expression, yaw: facing * (.35 + .45 * attention), headTilt: -16 * attention });
    if (action === 'phone' || action === 'read' || action === 'hold' || action === 'write') {
      const side = facing === 1 ? 'armL' : 'armR';
      pose[side] = { a: action === 'phone' ? 53 : 36 + attention * 32, b: action === 'phone' ? 106 : 58 + attention * 15 };
      pose.headTilt = 10 * attention;
    }
    if (action === 'knock' && place === 'home') {
      const side = facing === 1 ? 'L' : 'R';
      const tap = Math.abs(Math.sin(fraction * Math.PI * 2));
      pose[side === 'L' ? 'armL' : 'armR'] = solveArmToWorldTarget(x, floor, scale, facing, pose.yaw, side, KNOB_X - 4 - tap * 23, KNOB_Y - 46);
      pose[side === 'L' ? 'handL' : 'handR'] = 'fist';
    }
    if (action === 'open' && place === 'home' && !motherOpens) {
      const opening = progress * .36 * amplitude;
      const side = facing === 1 ? 'L' : 'R';
      pose[side === 'L' ? 'armL' : 'armR'] = solveArmToWorldTarget(x, floor, scale, facing, pose.yaw, side, opensDrawer ? 552 + progress * 37 : KNOB_X + opening * 274, opensDrawer ? 728 + progress * 12 : KNOB_Y);
      pose[side === 'L' ? 'handL' : 'handR'] = 'grip';
    }
    if (action === 'sit') {
      const sit = easeInOut(clamp(fraction / .57)) * amplitude;
      pose = { ...pose, x: x - 15 * sit, y: lerp(pose.y, floor - 62, sit), tilt: 8 * sit,
        legL: { a: 78 * sit, b: -78 * sit }, legR: { a: 69 * sit, b: -66 * sit } };
    }
    if (action === 'rest' || action === 'rescue' || action === 'fall') {
      const lie = action === 'rescue' ? 1 : easeInOut(clamp(fraction / .72)) * amplitude;
      const height = action === 'fall' ? floor : SUPPORT_Y;
      pose = { ...pose, x: lerp(x, x - 90 * scale, lie), y: lerp(pose.y, height + 42 * scale + (beat.supportOffset ?? 0), lie),
        facing: 1, spin: -90 * lie, yaw: lerp(.48, 0, lie), breathOffset: 0, envLight: 'none',
        armL: { a: 7, b: 23 }, armR: { a: 7, b: 18 }, legL: { a: 6, b: -12 }, legR: { a: -1, b: -5 },
        expr: action === 'fall' ? 'strain' : 'tired' };
    }
  }
  return { pose, progress: progress * amplitude, x, motherOpens, opensDrawer };
}

function carriedMedic(x: number, floor: number, travel: number, facing: 1 | -1, handleX: number) {
  const scale = .93;
  const y = floor - 70;
  const gait = walkPose(x + travel, floor, scale, facing);
  const pose = idlePose(x, floor, scale, facing, 0, { y, tilt: 28 * facing, expr: 'determined',
    legL: { a: 54 + gait.legL.a * .33, b: -112 }, legR: { a: 44 + gait.legR.a * .33, b: -103 }, breathOffset: 0 });
  const side = facing === 1 ? 'L' : 'R';
  const arm = solveArmToWorldTarget(x, floor, scale, facing, pose.yaw, side, handleX, SUPPORT_Y + 16, pose.tilt, y);
  return { ...pose, ...(side === 'L' ? { armL: arm, handL: 'grip' as const } : { armR: arm, handR: 'grip' as const }) };
}

export function ProductionStage({ plan, time, subtitles = true }: { plan: EpisodePlan; time: number; subtitles?: boolean }) {
  const sceneId = useId().replace(/[^a-z0-9]/gi, '');
  const index = beatAt(plan, time);
  const beat = plan.beats[index];
  const local = Math.max(0, time - beat.start);
  const { pose, progress, x, motherOpens, opensDrawer } = makeLeadPose(beat, local, time, index);
  const applied = plan.period === 'historic' ? periodCast : modernCast;
  const arch = beat.place === 'archive';
  const isRescue = beat.action === 'rescue' && !arch;
  const support = !arch && (isRescue || beat.action === 'rest');
  const travel = isRescue ? lerp(-95, 78, progress) : 0;
  const wide = beat.shot === 'wide' || arch;
  const centerX = wide ? 960 : clamp(lerp(x - 12, x + 21, progress), 600, 1330);
  const centerY = wide ? 540 : beat.action === 'fall' || support ? 710 : clamp(pose.y - 75, 380, 720);
  const z = wide ? 1 : zoom[beat.shot] + progress * .065;
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-[#14111A]">
      <svg viewBox="0 0 1920 1080" className="block h-full w-full" aria-label={plan.title} data-production-beat={index} data-production-action={beat.action}>
        <AmberDefs />
        <rect width={1920} height={1080} fill="#26212C" />
        <Camera x={centerX} y={centerY} z={z}>
          <StorySet beat={beat} id={sceneId} time={time} period={plan.period} opening={beat.action === 'open' && !opensDrawer ? progress * .36 : 0} drawerOpening={opensDrawer ? progress : 0} actionProgress={progress} />
          {arch ? <g data-production-card="archive">
            <rect x={335} y={250} width={1250} height={455} rx={18} fill="#252830" />
            <rect x={398} y={303} width={lerp(65, 1120, progress)} height={8} rx={4} fill="#C59A63" />
            <RtlText text={beat.text || plan.title} x={960} y={440} maxWidth={1040} fontSize={61} maxLines={3} align="center" />
          </g> : <>
            {isRescue ? <g transform={`translate(${travel} 0)`}>
              <Actor look={applied.medic} pose={carriedMedic(599, FLOOR_Y, travel, 1, 621)} />
              <SupportSurface stretcher />
              <g data-production-role="lead"><Actor look={applied.lead} pose={pose} shadow={0} /></g>
              <Actor look={plan.period === 'historic' ? WWI_LOOKS.medicB : LOOKS.doctor} pose={carriedMedic(1216, FLOOR_Y, travel, -1, 1194)} />
            </g> : <>
              {support ? <SupportSurface stretcher={false} /> : null}
              {beat.action === 'sit' ? <g stroke="#241D22" strokeWidth={7} strokeLinejoin="round">
                <path d={`M850 ${beat.floorY - 183}V${beat.floorY} M938 ${beat.floorY - 61}V${beat.floorY}`} stroke="#573F38" strokeWidth={14} />
                <rect x={837} y={beat.floorY - 174} width={23} height={101} rx={5} fill="#926A4D" />
                <rect x={845} y={beat.floorY - 63} width={104} height={14} rx={5} fill="#926A4D" />
              </g> : null}
              {beat.cast.slice(1).map((role, i) => {
                const otherX = motherOpens && role === 'mother' ? 1327 : beat.place === 'home' && role === 'mother' ? 1444 : 1330 + i * 160;
                const otherFloor = beat.place === 'stairs' ? stairsFloor(otherX) : FLOOR_Y;
                const other = idlePose(otherX, otherFloor, role === 'sister' ? .84 : .95, -1, time,
                  { look: -1, expr: beat.mood === 'sad' ? 'sad' : 'worried', headTilt: -6 * progress });
                if (motherOpens && role === 'mother') {
                  other.armR = solveArmToWorldTarget(otherX, otherFloor, other.scale, -1, other.yaw, 'R', KNOB_X + progress * .36 * 274, KNOB_Y);
                  other.handR = 'grip';
                }
                return <Actor key={role} look={applied[role]} pose={other} />;
              })}
              <g data-production-role="lead"><Actor look={applied.lead} pose={pose} shadow={support || beat.action === 'fall' ? 0 : 1} /></g>
            </>}
          </>}
        </Camera>
        <rect width={1920} height={1080} fill="url(#afVig)" pointerEvents="none" />
      </svg>
      {subtitles && beat.text && !arch ? <div dir="rtl" className="pointer-events-none absolute bottom-[5.5%] flex justify-center" style={{ insetInline: `${beat.captionMargin / 19.2}%` }}>
        <p className="font-ar max-w-[87%] break-words rounded-md bg-black/80 px-4 py-1.5 text-center text-[clamp(0.76rem,2vw,1.25rem)] font-semibold">{beat.text}</p>
      </div> : null}
    </div>
  );
}
