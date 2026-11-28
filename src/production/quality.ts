import { actions, FLOOR_Y, MAX_BEAT, places, props, SAFE_MARGIN, shots, VALID_CAST, type Beat, type EpisodePlan } from './schema';

export const issueLabels = {
  duration: 'لقطة طويلة أو توقيت غير صالح',
  timeline: 'فجوة أو تداخل في التايملاين',
  set: 'بيئة ناقصة أو غير معروفة',
  cast: 'هوية دور غير صالحة أو مكررة',
  motion: 'الحركة متوقفة أو وضعية المشي غلط',
  grip: 'غرض غير مربوط بيد الشخصية',
  caption: 'النص خارج هامش الكادر',
  ground: 'أرضية الشخصية غير مضبوطة',
  continuity: 'تبدّل اتجاه الشخصية داخل نفس المكان',
} as const;
type IssueKind = keyof typeof issueLabels;
export type Issue = { index: number; kind: IssueKind };

export function inspectPlan(plan: EpisodePlan): Issue[] {
  const issues: Issue[] = [];
  for (const [index, beat] of plan.beats.entries()) {
    const prior = plan.beats[index - 1];
    const add = (kind: IssueKind) => issues.push({ index, kind });
    if (!Number.isFinite(beat.start) || !Number.isFinite(beat.end) || beat.end - beat.start > MAX_BEAT + .001 || beat.end <= beat.start) add('duration');
    if (Math.abs(beat.start - (prior?.end ?? 0)) > .001 ||
      (index === plan.beats.length - 1 && Math.abs(beat.end - plan.duration) > .001)) add('timeline');
    if (!places.includes(beat.place) || beat.roomProps < 2) add('set');
    if (beat.cast[0] !== 'lead' || beat.cast.some((role) => !VALID_CAST.includes(role)) || new Set(beat.cast).size !== beat.cast.length || beat.cast.length > 3) add('cast');
    if (!beat.moving || !actions.includes(beat.action) || !shots.includes(beat.shot)) add('motion');
    if (beat.prop && (!beat.grip || !props.includes(beat.prop))) add('grip');
    if (!Number.isFinite(beat.captionMargin) || beat.captionMargin < SAFE_MARGIN || beat.captionMargin > 360) add('caption');
    if (beat.floorY !== FLOOR_Y) add('ground');
    if ((beat.facing !== 1 && beat.facing !== -1) || (prior?.place === beat.place && prior.facing !== beat.facing)) add('continuity');
  }
  return issues;
}

/** Preserve the narration schedule, splitting oversize beats without cutting words out. */
export function repairPlan(plan: EpisodePlan) {
  const before = inspectPlan(plan);
  const beats: Beat[] = [];
  for (const [index, beat] of plan.beats.entries()) {
    const prior = beats.at(-1);
    const start = prior?.end ?? 0;
    const remaining = plan.beats.length - index - 1;
    const minimum = Math.min(.025, (plan.duration - start) / (remaining + 1));
    const ideal = Number.isFinite(beat.end) && beat.end > start ? beat.end : start + (plan.duration - start) / (remaining + 1);
    const end = remaining === 0 ? plan.duration : Math.min(plan.duration - minimum * remaining, Math.max(start + minimum, ideal));
    const place = places.includes(beat.place) ? beat.place : prior?.place ?? 'home';
    const prop = beat.prop && props.includes(beat.prop) ? beat.prop : undefined;
    const action = actions.includes(beat.action) ? beat.action : 'wait';
    const cast = [...new Set(['lead' as const, ...beat.cast.filter((role) => VALID_CAST.includes(role))])].slice(0, 3);
    const shot = shots.includes(beat.shot) ? beat.shot : 'medium';
    const roomProps = Number.isFinite(beat.roomProps) && beat.roomProps >= 2 ? Math.min(beat.roomProps, 6) : 3;
    const captionMargin = Number.isFinite(beat.captionMargin) && beat.captionMargin >= SAFE_MARGIN && beat.captionMargin <= 360 ? beat.captionMargin : SAFE_MARGIN;
    const facing = prior?.place === place ? prior.facing : beat.facing === -1 ? -1 : 1;
    const slices = Math.max(1, Math.ceil((end - start) / MAX_BEAT));
    const words = beat.text ? beat.text.split(/\s+/) : [];
    for (let i = 0; i < slices; i++) {
      beats.push({ ...beat, start: start + (end - start) * i / slices, end: i === slices - 1 ? end : start + (end - start) * (i + 1) / slices,
        text: words.slice(Math.floor(i * words.length / slices), Math.floor((i + 1) * words.length / slices)).join(' '),
        place, action, cast, shot: i % 2 ? (shot === 'medium' ? 'close' : 'medium') : shot,
        prop, grip: Boolean(prop), moving: true, roomProps, captionMargin, floorY: FLOOR_Y, facing });
    }
  }
  const result = { ...plan, beats };
  return { plan: result, before, after: inspectPlan(result) };
}
