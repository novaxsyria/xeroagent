import models from './models.json';
import { rank, tokens, withExamples, type Model } from './classifier';
import type { ApprovedExample } from './teaching';
import { alignText, cutPacing, parseSrt } from './timing';
import { FLOOR_Y, SAFE_MARGIN, type Beat, type Action, type CastRole, type EpisodePlan, type Mood, type Pause, type Place, type Prop, type Shot } from './schema';

const environmentAnchors: Partial<Record<Place, RegExp>> = {
  station: /رصيف القطار|محط[هة] القطار|سكة القطار|داخل العربه/u,
  street: /الشارع|الزقاق|الحاره|طريق المدينه/u,
  stairs: /الدرابزين|السلم|الدور الارضي|درجات السلم|(?:نزل|تنزل|صعد|تطلع|ركضت).{0,12}الدرج|المصعد/u,
  control: /غرفه التحكم|المختبر|غرفه المراقبه|مكتب الحاسوب/u,
  cemetery: /المقبره|شاهد القبر|شواهد القبور|المقابر/u,
  printshop: /المطبعه|حروف الرصاص|الطباعه/u,
  hospital: /المستشفي|سرير المريض|جناح العلاج/u,
  archive: /الخريطه|خط الزمن|معاهده|امبراطوريات/u,
  field: /الجبهه|الخندق|ارض المعركه|الصحراء/u,
  home: /في البيت|باب البيت|بيت ام|المطبخ|شقت|جدران الغرفه|غرفتي|دخلت الغرفه/u,
};

const propWords: [Prop, RegExp][] = [
  ['phone', /جوال|تليفون|هاتف|مكالم/], ['letter', /رسال|ورقه|ظرف|صحيفه/],
  ['notebook', /دفتر|ملاحظ/], ['breadLoaf', /رغيف|خبز/], ['canteen', /قربه|قمقمه/],
  ['silverBriefcase', /شنط|حقيب/], ['ironKey', /مفتاح/], ['mug', /كوب|كاس|فنجان/],
  ['crutch', /عكاز|العصا/],
];

const roles: [CastRole, RegExp][] = [
  ['mother', /(?:^| )(?:امي|امك|امه|الام|يمه)(?: |$)/],
  ['father', /(?:^| )(?:ابوي|ابوك|ابوه|الاب|يبه)(?: |$)/],
  ['sister', /اخت|ساره|مريم/], ['friend', /صديق|سالم/],
  ['medic', /طبيب|مسعف|ممرض/], ['officer', /ضابط|موظف المحطه|حارس|شرطي/],
];
const actionRules: [Action, RegExp][] = [
  ['knock', /طرق(?:ت|ه)? الباب|طرق علي الباب|دق(?:يت)? (?:علي )?الباب/],
  ['rescue', /نقاله|حماله|نقلوه|حملوا المصاب/],
  ['run', /ركض|يركض|يجري|جريت|يهرب|هربت/],
  ['fall', /طاح|يسقط|سقط|وقع علي|تعث/],
  ['stop', /توقف|توقفت|ثبتت قدمي|وقف مكانه/],
  ['sit', /(?:جلس|قعد|يجلس).*(?:كرسي|مقعد)/],
  ['rest', /استلقي|ينسدح|انبطح|جلس علي|جلس جنب|قعد علي/],
  ['open', /يفتح|تفتح|فتحت|ينفتح|فتح الباب|فتح الدرج/],
  ['enter', /دخلت|يدخل|تدخل|رجع للبيت/],
  ['write', /يكتب|كتبت|يدون|يصف الحروف/],
  ['read', /يقرا|قريت|قرات|تقرا|قرا الرساله/],
  ['phone', /اتصل|يرن|رن الجوال|يهتز الجوال/],
  ['reveal', /(?:شفت|تشوف|شاف) (?:اسمي|اسمك|صورتي|صورتك)|انكشف|اكتشف/],
  ['hold', /(?:لقيت|مسكت|امسك|بيدها|بيده|اخذت).{0,16}(?:مفتاح|رغيف|ورقه|كوب|جوال)/],
  ['talk', /^(?:قال|قالت|قالوا|يقول|سالت|سالتني)(?: |$)/],
  ['walk', /يمشي|مشيت|مشى|يمشون|نزل الدرج/],
];
const supportedPropActions = new Set<Action>(['hold','read','phone','write','walk','enter','search','open']);

export function chooseBeat(text: string, previous: Beat | undefined, index: number, learned: { place: Model; action: Model } = models, approved?: ApprovedExample): Omit<Beat, 'start' | 'end' | 'text'> {
  const normalized = tokens(text).join(' ');
  const prediction = rank<Place>(learned.place, text);
  const explicit = Object.entries(environmentAnchors).find(([, re]) => re.test(normalized))?.[0] as Place | undefined;
  const predictedPlace = prediction.scores[0].label;
  const quotedFromElsewhere = /^(?:قال|قالت|قالوا|يقول)(?: |$)/.test(normalized);
  const learnedTransition = prediction.used >= 10 && prediction.scores[0].score - prediction.scores[1].score >= 6 &&
    /(?:دخل|في |داخل |وصل|اتجه|رجع)/u.test(normalized);
  const place = approved?.place ?? (previous && (quotedFromElsewhere || (!explicit && !learnedTransition))
    ? previous.place : explicit ?? (prediction.used >= 3 ? predictedPlace : 'home'));
  const explicitAction = actionRules.find(([, re]) => re.test(normalized))?.[0];
  const rankedAction = rank<Action>(learned.action, text);
  const action = approved?.action ?? explicitAction ?? (rankedAction.used >= 3 ? rankedAction.scores[0].label : 'wait');

  const mentioned = roles.filter(([, re]) => re.test(normalized)).map(([role]) => role);
  const cast: CastRole[] = ['lead', ...mentioned];
  if (action === 'rescue' && !cast.includes('medic')) cast.push('medic');
  if (cast.length === 1 && action === 'talk' && previous?.place === place && previous.cast[1]) cast.push(previous.cast[1]);
  const inferredProp = propWords.find(([, re]) => re.test(normalized))?.[0];
  const continuedPhone = previous?.place === place && previous.prop === 'phone' && action === 'talk'
    && previous.action === 'phone';
  const readOnPhone = action === 'read' && previous?.place === place && previous.prop === 'phone'
    && /شاشه|جوال|هاتف/u.test(normalized);
  const prop = action === 'phone' || continuedPhone || readOnPhone ? 'phone' : action === 'write' ? inferredProp ?? 'notebook'
    : supportedPropActions.has(action) ? inferredProp : undefined;
  const mood: Mood = /مات|دفن|دموع|يبكي|بكت|راحل|الم|بكى/.test(normalized) ? 'sad'
    : /خوف|خايف|خافت|مصدوم|يهرب|كارث|فجاه|صرخ/.test(normalized) || ['run','fall','reveal'].includes(action) ? 'tense' : 'calm';

  let shot: Shot = !previous && action === 'knock' ? 'medium' : !previous || previous.place !== place ? 'wide'
    : action === 'read' || action === 'phone' ? 'detail'
    : action === 'talk' || action === 'reveal' ? 'close'
    : index % 3 === 2 ? 'wide' : 'medium';
  if (previous?.place === place && previous.shot === shot) shot = shot === 'close' ? 'medium' : 'close';
  const facing: 1 | -1 = previous?.place === place ? previous.facing : /(?:اليسار|لليسار)/u.test(normalized) ? -1 : 1;
  return { place, action, prop, mood, shot, cast: cast.slice(0, 3), facing, roomProps: 3,
    moving: true, grip: Boolean(prop), captionMargin: SAFE_MARGIN, floorY: FLOOR_Y };
}

export function buildEpisode(input: { title: string; text: string; audioDuration?: number; pauses?: Pause[]; subtitles?: string; approved?: ApprovedExample[]; period: EpisodePlan['period'] }): EpisodePlan {
  const { title, text, audioDuration, pauses = [], subtitles, period, approved = [] } = input;
  const cues = subtitles ? parseSrt(subtitles) : alignText(text, audioDuration, pauses);
  const duration = audioDuration ?? cues.at(-1)?.end ?? 0;
  if (duration <= 0 || duration > 3600) throw new Error('المدة المدعومة من ثانية إلى ساعة.');
  const cut = cutPacing(cues, duration);
  const examples = new Map(approved.map((item) => [tokens(item.text).join(' '), item]));
  const learned = { ...models, place: withExamples(models.place, approved.map((item) => ({ text: item.text, label: item.place }))),
    action: withExamples(models.action, approved.map((item) => ({ text: item.text, label: item.action }))) };
  const beats: Beat[] = [];
  for (const [index, cue] of cut.entries()) {
    const previous = beats.at(-1);
    const choice = cue.text ? chooseBeat(cue.text, previous, index, learned, examples.get(tokens(cue.text).join(' '))) :
      { ...(previous ?? chooseBeat('', undefined, index)), action: 'wait' as const, shot: 'wide' as const, prop: undefined, grip: false, moving: true };
    beats.push({ ...choice, ...cue });
  }
  return { version: 1, title: title.trim() || 'قصة Xero', duration, period,
    narratorTiming: subtitles ? 'srt' : audioDuration ? 'waveform' : 'estimated', beats };
}
