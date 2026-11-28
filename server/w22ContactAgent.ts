import weights from '../scripts/xero-w22-weights.json';
import { W22_LABELS, W22_MAX_OFFSET, type W22Audit, type W22Case, type W22Reading } from '../src/agent/w22Types';
import { WWI_SHOTS } from '../src/episode/wwiTimelineData';
import { captureW22Mask } from './w22ContactMask';

const fixtureOffsets: Record<W22Case, number> = { episode: 0, floating: -15, intersecting: 18 };
const sampleStarts = [3.25, 4.5, 5.75];
const framesPerSample = 5;
function median(values: number[]) {
  if (values.length === 0) throw new Error('W22 has no visible contact area');
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Same signed gap feature used by the from-scratch Python trainer. */
export function frameGap(mask: ReturnType<typeof captureW22Mask>) {
  const { width, height, pixels } = mask;
  const lowerBody = Array<number>(width).fill(-1);
  const deckTop = Array<number>(width).fill(height);
  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] === 0) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    if (pixels[i] & 1) lowerBody[x] = y;
    if (pixels[i] & 2) deckTop[x] = Math.min(deckTop[x], y);
  }
  const gaps = deckTop.flatMap((top, x) =>
    lowerBody[x] >= 0 && top < height ? [top - lowerBody[x] - 1] : [],
  );
  if (gaps.length < 4) throw new Error('W22 has too little overlap to assess contact');
  return median(gaps);
}

export function classify(gap: number, activeWeights = weights) {
  // Comparing logits yields the same result as comparing softmax probabilities.
  const logits = activeWeights.map(([slope, bias]) => slope * gap / 4 + bias);
  return W22_LABELS[logits.indexOf(Math.max(...logits))];
}

export function auditW22(scenario: W22Case, activeOffset: number): W22Audit {
  const shot = WWI_SHOTS.find(({ id }) => id === 'W22');
  if (!shot) throw new Error('W22 is missing from the WWI timeline');

  const evaluate = (offset: number): W22Reading[] => sampleStarts.map((lt) => {
    const gaps = Array.from({ length: framesPerSample }, (_, index) => {
      const localTime = lt + index / 24;
      return frameGap(captureW22Mask(shot.start + localTime, localTime, offset));
    });
    const gap = median(gaps);
    return { time: shot.start + lt, gap, label: classify(gap) };
  });

  const beforeOffset = scenario === 'episode' ? activeOffset : fixtureOffsets[scenario];
  const before = evaluate(beforeOffset);
  const start = shot.start + 2.85;
  const end = shot.end - 0.05;
  if (before.every((reading) => reading.label === 'contact')) {
    return { scenario, beforeOffset, afterOffset: null, start, end, before, after: null };
  }

  // Masks use half-resolution screen coordinates. Try the approximate world
  // movement, then re-render the same frames to verify the candidate.
  const estimate = Math.round(beforeOffset + 2 * median(before.map(({ gap }) => gap)));
  for (const adjustment of [0, -2, 2]) {
    const candidate = estimate + adjustment;
    if (candidate === beforeOffset || Math.abs(candidate) > W22_MAX_OFFSET) continue;
    const after = evaluate(candidate);
    if (after.every((reading) => reading.label === 'contact')) {
      return { scenario, beforeOffset, afterOffset: candidate, start, end, before, after };
    }
  }
  return { scenario, beforeOffset, afterOffset: null, start, end, before, after: null };
}
