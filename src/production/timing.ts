import { MAX_BEAT, MIN_BEAT, type Cue, type Pause } from './schema';
import { tokens } from './classifier';

function parseTimecode(value: string) {
  const match = value.match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!match || Number(match[2]) >= 60 || Number(match[3]) >= 60) throw new Error('صيغة توقيت SRT غير صالحة.');
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
}

export function parseSrt(text: string): Cue[] {
  const rows = text.replace(/\r/g, '').replace(/^\uFEFF/, '').trim().split(/\n[ \t]*\n/);
  const cues = rows.map((block) => {
    const lines = block.split('\n');
    const index = lines.findIndex((line) => line.includes('-->'));
    if (index < 0) throw new Error('فيه سطر توقيت ناقص في ملف SRT.');
    const [start, end] = lines[index].trim().split(/\s+-->\s+/);
    const cue = { start: parseTimecode(start), end: parseTimecode(end.split(/\s+/)[0]), text: lines.slice(index + 1).join(' ').replace(/<[^>]*>/g, '').trim() };
    if (!cue.text || cue.end <= cue.start) throw new Error('فيه مقطع فاضي أو مدته غلط في SRT.');
    return cue;
  });
  for (let i = 1; i < cues.length; i++) {
    if (cues[i].start < cues[i - 1].end) throw new Error('توقيتات SRT متداخلة. استخدم توقيتات مرتبة ومتتابعة.');
  }
  return cues;
}

function splitPhrase(text: string, cap: number) {
  const words = text.trim().split(/\s+/);
  if (words.length <= cap) return [text];
  const parts = Math.ceil(words.length / cap);
  return Array.from({ length: parts }, (_, index) =>
    words.slice(Math.round(index * words.length / parts), Math.round((index + 1) * words.length / parts)).join(' '));
}

export function storyPhrases(text: string) {
  return text.trim().replace(/\r/g, '').split(/\n+|(?<=[.!؟?…؛:])\s+|(?<=،)\s+(?=.{12})/u)
    .map((part) => part.trim()).filter(Boolean).flatMap((part) => splitPhrase(part, 11));
}

export function alignText(story: string, duration: number | undefined, pauses: Pause[]) {
  const phrases = storyPhrases(story);
  if (!phrases.length) throw new Error('اكتب القصة قبل بناء المشاهد.');
  const weights = phrases.map((text) => Math.max(2, tokens(text).length));
  const total = weights.reduce((sum, count) => sum + count, 0);
  const length = duration ?? Math.max(4, total * .46);
  if (length < phrases.length * MIN_BEAT) throw new Error('تسجيل الصوت أقصر بكثير من النص.');
  const starts = [0];
  let progress = 0;
  let pauseIndex = 0;
  for (let i = 0; i < phrases.length - 1; i++) {
    progress += weights[i];
    const target = progress / total * length;
    const min = starts[i] + MIN_BEAT;
    const max = length - MIN_BEAT * (phrases.length - i - 1);
    const candidates: number[] = [];
    while (pauseIndex < pauses.length && (pauses[pauseIndex].start + pauses[pauseIndex].end) / 2 < target - .8) pauseIndex++;
    for (let j = pauseIndex; j < pauses.length; j++) {
      const cut = (pauses[j].start + pauses[j].end) / 2;
      if (cut > target + .8) break;
      if (cut >= min && cut <= max) candidates.push(cut);
    }
    const cut = candidates.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    starts.push(cut ?? Math.max(min, Math.min(max, target)));
  }
  return phrases.map((text, i) => ({ text, start: starts[i], end: starts[i + 1] ?? length }));
}

export function cutPacing(cues: Cue[], duration: number) {
  const timeline: Cue[] = [];
  let time = 0;
  function cuts(cue: Cue) {
    const textParts = splitPhrase(cue.text, 13);
    const count = Math.max(Math.ceil((cue.end - cue.start) / 4.65), textParts.length);
    const portions = cue.text.split(/\s+/);
    for (let i = 0; i < count; i++) {
      const from = Math.floor(i * portions.length / count);
      const to = Math.floor((i + 1) * portions.length / count);
      timeline.push({
        start: cue.start + (cue.end - cue.start) * i / count,
        end: i === count - 1 ? cue.end : cue.start + (cue.end - cue.start) * (i + 1) / count,
        text: cue.text ? portions.slice(from, to).join(' ') : '',
      });
    }
  }
  for (const cue of cues) {
    if (cue.end > duration + .075) throw new Error('ملف SRT أطول من التسجيل.');
    if (cue.start > time) cuts({ start: time, end: cue.start, text: '' });
    cuts({ ...cue, end: Math.min(cue.end, duration) });
    time = Math.min(cue.end, duration);
  }
  if (time < duration) cuts({ start: time, end: duration, text: '' });
  if (timeline.some((cue) => cue.end - cue.start > MAX_BEAT + .001 || cue.end <= cue.start)) throw new Error('تقطيع الحلقة غير صالح.');
  return timeline;
}

export async function inspectAudio(file: Blob) {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channel = buffer.getChannelData(0);
    const windowSize = Math.round(buffer.sampleRate * .04);
    const samples: number[] = [];
    for (let i = 0; i < channel.length; i += windowSize) {
      let sum = 0;
      const end = Math.min(channel.length, i + windowSize);
      for (let j = i; j < end; j += 4) sum += channel[j] ** 2;
      samples.push(Math.sqrt(sum / Math.ceil((end - i) / 4)));
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const threshold = Math.max(.003, sorted[Math.floor(sorted.length * .85)] * .10);
    const pauses: Pause[] = [];
    let start: number | null = null;
    const interval = windowSize / buffer.sampleRate;
    for (let i = 0; i <= samples.length; i++) {
      if (i < samples.length && samples[i] < threshold) {
        start ??= i * interval;
      } else if (start !== null) {
        const end = Math.min(i * interval, buffer.duration);
        if (end - start >= .18) pauses.push({ start, end });
        start = null;
      }
    }
    return { duration: buffer.duration, pauses };
  } finally {
    await context.close();
  }
}
