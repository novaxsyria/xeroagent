import { writeFileSync } from 'node:fs';
import { train, rank } from '../src/production/classifier';
import { places, actions, type Place, type Action } from '../src/production/schema';
import { placeExamples, actionExamples } from '../src/production/examples';
import { WWI_SHOTS, WWI_SUBTITLES } from '../src/episode/wwiTimelineData';
import { SHOTS, SUBTITLES } from '../src/episode/timelineData';

const placeData = places.flatMap((label) => placeExamples[label].map((text) => ({ label, text })));
const actionData = actions.flatMap((label) => actionExamples[label].map((text) => ({ label, text })));
const wwiPlaces: Place[] = ['home','home','home','home','printshop','printshop','printshop','archive','archive','archive','home','field','field','field','field','archive','street','archive','field','field','field','field','hospital','hospital','archive','archive','home','home','home','archive','archive','printshop','printshop'];
const wwiActions: Action[] = ['enter','talk','search','open','hold','write','read','reveal','reveal','reveal','write','hold','walk','reveal','reveal','write','read','reveal','hold','fall','hold','rescue','rest','walk','reveal','reveal','open','read','hold','reveal','reveal','read','talk'];
for (const [index, shot] of WWI_SHOTS.entries()) {
  const cue = WWI_SUBTITLES.filter((line) => (line.start + line.end) / 2 >= shot.start && (line.start + line.end) / 2 < shot.end).map((line) => line.text).join(' ');
  if (!cue) continue;
  placeData.push({ label: wwiPlaces[index], text: cue });
  actionData.push({ label: wwiActions[index], text: cue });
}
const fourth: Record<string, [Place, Action]> = {
  S01: ['station','phone'], S06: ['station','reveal'], S11: ['station','phone'],
  S14: ['control','run'], S15: ['control','reveal'], S20: ['station','hold'],
};
for (const shot of SHOTS) {
  if (!fourth[shot.id]) continue;
  const cue = SUBTITLES.filter((line) => (line.start + line.end) / 2 >= shot.start && (line.start + line.end) / 2 < shot.end).map((line) => line.text).join(' ');
  if (!cue) continue;
  placeData.push({ label: fourth[shot.id][0], text: cue });
  actionData.push({ label: fourth[shot.id][1], text: cue });
}
const place = train(places, placeData);
const action = train(actions, actionData);
const holdout: { text: string; place: Place; action: Action }[] = [
  { text: 'الجوال رن عند رصيف القطار', place: 'station', action: 'phone' },
  { text: 'سمعت المفتاح وفتح درج المطبخ', place: 'home', action: 'open' },
  { text: 'المسعفين حملوا المصاب فوق النقالة في الجبهة', place: 'field', action: 'rescue' },
  { text: 'الطبيب جلس على حافة سرير المستشفى', place: 'hospital', action: 'rest' },
  { text: 'يمشي ببطء في الشارع عند السيارات', place: 'street', action: 'walk' },
  { text: 'يركض وينزل الدرج باتجاه الدور الثاني', place: 'stairs', action: 'run' },
  { text: 'في المطبعة يرتب حروف الرصاص ويكتب الخبر', place: 'printshop', action: 'write' },
  { text: 'يشوف فجأة اسم العائلة على حجر القبر في المقبرة', place: 'cemetery', action: 'reveal' },
];
const check = holdout.map((row) => ({
  expected: [row.place,row.action],
  actual: [rank(place,row.text).scores[0].label,rank(action,row.text).scores[0].label],
}));
const report = {
  placeExamples: placeData.length, actionExamples: actionData.length, holdout: holdout.length,
  placeCorrect: check.filter((item) => item.expected[0] === item.actual[0]).length,
  actionCorrect: check.filter((item) => item.expected[1] === item.actual[1]).length,
};
writeFileSync(new URL('../src/production/models.json', import.meta.url), JSON.stringify({ place, action, report }) + '\n');
console.log(report, check);
