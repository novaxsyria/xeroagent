import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { inspectPlan } from '../src/production/quality';
import { ProductionStage } from '../src/production/ProductionStage';
import { moods, type Beat, type EpisodePlan } from '../src/production/schema';
import { classify, frameGap } from './w22ContactAgent';
import weights from '../scripts/xero-production-contact-weights.json';
import { rasterContactMask } from './w22ContactMask';

function beatIsUsable(beat: Beat) {
  return beat && typeof beat.text === 'string' && beat.text.length <= 2500 &&
    Array.isArray(beat.cast) && typeof beat.moving === 'boolean' && typeof beat.grip === 'boolean' &&
    typeof beat.floorY === 'number' && moods.includes(beat.mood) &&
    Number.isFinite(beat.roomProps) && beat.roomProps <= 6 &&
    (beat.supportOffset === undefined || (Number.isFinite(beat.supportOffset) && Math.abs(beat.supportOffset) <= 36));
}

export function isAuditPlan(input: unknown): input is EpisodePlan {
  if (!input || typeof input !== 'object') return false;
  const plan = input as EpisodePlan;
  return plan.version === 1 && typeof plan.title === 'string' && plan.title.length <= 120 &&
    Number.isFinite(plan.duration) && plan.duration > 0 && plan.duration <= 3600 &&
    (plan.period === 'modern' || plan.period === 'historic') &&
    Array.isArray(plan.beats) && plan.beats.length > 0 && plan.beats.length <= 5500 &&
    plan.beats.every(beatIsUsable) && inspectPlan(plan).length === 0;
}

export function captureProductionMask(plan: EpisodePlan, beat: Beat, fraction: number) {
  const time = beat.start + (beat.end - beat.start) * fraction;
  const markup = renderToStaticMarkup(<ProductionStage plan={plan} time={time} subtitles={false} />);
  return rasterContactMask(markup, 'data-production-role', 'lead', 520, 195);
}

function gapsAt(plan: EpisodePlan, beat: Beat) {
  return [.81, .91].map((fraction) => frameGap(captureProductionMask(plan, beat, fraction)));
}

export function auditProduction(plan: EpisodePlan) {
  const beats = plan.beats.slice();
  const repairedPlan = { ...plan, beats };
  const repairs: { index: number; before: number[]; after: number[]; offset: number }[] = [];
  const unresolved: number[] = [];
  let tested = 0;
  let skipped = 0;
  for (const [index, beat] of beats.entries()) {
    if (beat.place === 'archive' || (beat.action !== 'rest' && beat.action !== 'rescue')) continue;
    if (tested >= 30) { skipped++; continue; }
    tested++;
    try {
      const before = gapsAt(repairedPlan, beat);
      if (before.every((gap) => classify(gap, weights) === 'contact')) continue;
      const estimate = Math.round((beat.supportOffset ?? 0) + before.reduce((sum, gap) => sum + gap, 0));
      for (const tweak of [0, -2, 2, -4, 4]) {
        const offset = estimate + tweak;
        if (Math.abs(offset) > 36) continue;
        const changed = { ...beat, supportOffset: offset };
        beats[index] = changed;
        const after = gapsAt(repairedPlan, changed);
        if (after.every((gap) => classify(gap, weights) === 'contact')) {
          repairs.push({ index, before, after, offset });
          break;
        }
        beats[index] = beat;
      }
    } catch {
      beats[index] = beat;
    }
    if (beats[index] === beat) unresolved.push(index);
  }
  return { plan: repairedPlan, tested, skipped, repairs, unresolved };
}
