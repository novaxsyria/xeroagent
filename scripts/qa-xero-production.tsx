import React from 'react';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { auditProduction, isAuditPlan } from '../server/productionAudit';
import { auditW22 } from '../server/w22ContactAgent';
import { buildEpisode } from '../src/production/director';
import { alignText, parseSrt } from '../src/production/timing';
import { inspectPlan, repairPlan } from '../src/production/quality';
import { ProductionStage } from '../src/production/ProductionStage';
import { productionAudioConfig } from '../src/production/productionAudio';
import { MAX_BEAT, type EpisodePlan } from '../src/production/schema';

const text = [
  'دخلت بيت أمي. أمي تفتح الباب وتناظرني من ورا السلسلة. طلع جوالها يرن.',
  'مشيت في الشارع وانتبهت للزقاق. ركضت باتجاه محطة القطار. قرأت الرسالة عند رصيف القطار.',
  'في المستشفى استلقى صديقي على السرير. المسعفين نقلوه فوق نقالة من باب المستشفى.',
  'في المقبرة شفت اسمي على شاهد القبر. رجعت البيت وجلست على الكرسي عند أمي.',
].join('\n');

function verifyEpisode(plan: EpisodePlan) {
  assert(isAuditPlan(plan));
  assert.equal(inspectPlan(plan).length, 0);
  assert.equal(plan.beats[0].start, 0);
  assert.equal(plan.beats.at(-1)?.end, plan.duration);
  assert(plan.beats.every((beat) => beat.end - beat.start <= MAX_BEAT));
  for (const [index, beat] of plan.beats.entries()) {
    const start = renderToStaticMarkup(<ProductionStage plan={plan} time={beat.start + (beat.end - beat.start) * .25} />);
    const later = renderToStaticMarkup(<ProductionStage plan={plan} time={beat.start + (beat.end - beat.start) * .79} />);
    assert(!/NaN|Infinity/.test(start + later), `Invalid geometry for beat ${index}`);
    assert(start.includes('<svg') && start.includes('data-production-beat'));
    assert.notEqual(start, later, `Static beat ${index}`);
    if (beat.prop && ['phone','read','hold','write','search','walk','enter'].includes(beat.action) && beat.place !== 'archive') {
      assert(start.includes(`data-prop="${beat.prop}"`), `Missing held prop on beat ${index}`);
    }
  }
  const cues = productionAudioConfig(plan).sfxCues;
  for (const cue of cues) {
    assert(cue.at >= 0 && cue.at <= plan.duration);
    assert(existsSync(path.join('public/assets/sfx', cue.clip)), `Missing SFX ${cue.clip}`);
  }
  return { shots: plan.beats.length, seconds: plan.duration, sfx: cues.length };
}

const plan = buildEpisode({ title: 'قصة غير مستخدمة بالتدريب', text, period: 'modern' });
const example = verifyEpisode(plan);
for (const place of ['home','street','station','hospital','cemetery']) assert(plan.beats.some((beat) => beat.place === place), `Missing scene ${place}`);
assert(plan.beats.some((beat) => beat.action === 'rescue'));
assert(plan.beats.some((beat) => beat.action === 'sit'));

const broken = structuredClone(plan);
Object.assign(broken.beats[0], { end: 6.1, roomProps: 0, cast: ['mother','mother'], moving: false, prop: 'phone', grip: false, captionMargin: -20, floorY: 613 });
Object.assign(broken.beats[1], { start: 0.2, place: broken.beats[0].place, facing: -1 });
const repair = repairPlan(broken);
assert.equal(new Set(repair.before.map((issue) => issue.kind)).size, 9);
assert.equal(repair.after.length, 0);
assert.equal(repair.plan.beats.map((beat) => beat.text).join(' ').replace(/\s+/g, ' '), plan.beats.map((beat) => beat.text).join(' ').replace(/\s+/g, ' '));
console.log('Unseen story:', example, 'repaired 9 distinct injected issue types');

const timed = [
  '1\n00:00:01,000 --> 00:00:02,750\nنزل الدرج ومسك الدرابزين.',
  '2\n00:00:03,000 --> 00:00:10,600\nدخل المختبر ورن الهاتف.',
].join('\n\n');
const exact = buildEpisode({ title: 'SRT', text: '', period: 'modern', subtitles: timed, audioDuration: 11 });
assert.equal(verifyEpisode(exact).seconds, 11);
assert(exact.beats.some((beat) => beat.start === 3));
assert(exact.beats.some((beat) => beat.place === 'stairs'));
assert(exact.beats.some((beat) => beat.place === 'control'));
assert.throws(() => parseSrt(timed.replace('00:00:03,000', '00:00:02,500')), /متداخلة/u);
assert.equal(alignText('فتح الباب. دخل المطبخ.', 8, [{ start: 3.5, end: 3.9 }])[0].end, 3.7);
const taught = buildEpisode({ title: 'اعتماد تعليمي', text: 'قرأ الورقة في المطبخ.', period: 'modern',
  approved: [{ text: 'قرأ الورقة في المطبخ.', place: 'printshop', action: 'write' }] });
assert.equal(taught.beats[0].place, 'printshop');
assert.equal(taught.beats[0].action, 'write');


const targeted = structuredClone(plan);
const supportIndex = targeted.beats.findIndex((beat) => beat.action === 'rescue');
assert(supportIndex >= 0);
targeted.beats[supportIndex].supportOffset = -17;
const audited = auditProduction(targeted);
assert(audited.repairs.some((item) => item.index === supportIndex && item.offset > -17));
assert.deepEqual(audited.unresolved, []);
const w22 = auditW22('floating', 0);
assert(w22.after?.every((frame) => frame.label === 'contact'));

const long = process.argv[2];
if (long) {
  const narration = readFileSync(long, 'utf8');
  const duration = Number(process.argv[3] ?? '424.132');
  const episode = buildEpisode({ title: 'لقطة اختبار طويلة', text: narration, audioDuration: duration, period: 'historic' });
  console.log('Long version:', verifyEpisode(episode));
}
console.log('SRT, pauses, two-surface visual audit and legacy W22 check passed');
