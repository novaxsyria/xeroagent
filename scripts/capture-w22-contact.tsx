import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { captureW22Mask } from '../server/w22ContactMask';
import { WWI_SHOTS } from '../src/episode/wwiTimelineData';

const shot = WWI_SHOTS.find(({ id }) => id === 'W22');
if (!shot) throw new Error('W22 is missing from the WWI timeline');
const output = path.resolve(process.argv[2] ?? 'out/xero-w22');
const clipSpecs = [
  { split: 'train', label: 'contact', offset: 0, at: 3.1 },
  { split: 'train', label: 'contact', offset: 0, at: 4.6 },
  { split: 'train', label: 'floating', offset: -24, at: 3.1 },
  { split: 'train', label: 'floating', offset: -16, at: 4.6 },
  { split: 'train', label: 'intersecting', offset: 22, at: 3.1 },
  { split: 'train', label: 'intersecting', offset: 14, at: 4.6 },
  { split: 'test', label: 'contact', offset: 0, at: 5.7 },
  { split: 'test', label: 'floating', offset: -12, at: 5.7 },
  { split: 'test', label: 'intersecting', offset: 17, at: 5.7 },
] as const;

const framesPerClip = 6;
const manifest: Record<'train' | 'test', { folder: string; label: string }[]> = { train: [], test: [] };
clipSpecs.forEach((clip, index) => {
  const name = `${clip.split}-${clip.label}-${index}`;
  const folder = path.join(output, name);
  mkdirSync(folder, { recursive: true });
  for (let index = 0; index < framesPerClip; index++) {
    const lt = clip.at + index / 24;
    const { width, height, pixels } = captureW22Mask(shot.start + lt, lt, clip.offset);
    const rows = Array.from({ length: height }, (_, y) => pixels.subarray(y * width, (y + 1) * width).join(' '));
    const frame = `P2\n${width} ${height}\n3\n${rows.join('\n')}\n`;
    writeFileSync(path.join(folder, `${String(index).padStart(3, '0')}.pgm`), frame);
  }
  manifest[clip.split].push({ folder: name, label: clip.label });
});
writeFileSync(path.join(output, 'dataset.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Captured ${clipSpecs.length * framesPerClip} W22 masks in ${output}`);
