import { actions, places, type Action, type Beat, type Place } from './schema';
import { tokens } from './classifier';

export type ApprovedExample = { text: string; place: Place; action: Action };
const storageKey = 'amberframe.xero.approved-scenes.v1';
const normalize = (text: string) => tokens(text).join(' ');

export function loadExamples(): ApprovedExample[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(items)) return items.filter((item): item is ApprovedExample =>
      item && typeof item.text === 'string' && item.text.length <= 1800 &&
      places.includes(item.place) && actions.includes(item.action)).slice(-250);
  } catch {
    // Use shipped weights when local examples are unavailable.
  }
  return [];
}

export function teachFromBeat(beat: Beat) {
  const key = normalize(beat.text);
  if (!key) throw new Error('اختر لقطة لها نص عشان تعلّم الوكيل منها.');
  const examples = loadExamples().filter((example) => normalize(example.text) !== key);
  examples.push({ text: beat.text, place: beat.place, action: beat.action });
  localStorage.setItem(storageKey, JSON.stringify(examples.slice(-250)));
  return Math.min(250, examples.length);
}
