import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildEpisode } from '../src/production/director';
import { captureProductionMask } from '../server/productionAudit';
import { frameGap } from '../server/w22ContactAgent';

const output = path.resolve(process.argv[2] ?? 'out/xero-production-contact');
const fixtures = [
  { id: 'home-bed', split: 'train', text: 'استلقى على السرير داخل البيت', place: 'home', action: 'rest', shot: 'medium', period: 'modern' },
  { id: 'field-carry', split: 'train', text: 'نقلوه على نقالة من الجبهة', place: 'field', action: 'rescue', shot: 'wide', period: 'historic' },
  { id: 'historic-bed', split: 'test', text: 'استلقى في جناح العلاج بعد الإصابة', place: 'hospital', action: 'rest', shot: 'close', period: 'historic' },
  { id: 'street-carry', split: 'test', text: 'رفعوا الجريح في الشارع', place: 'street', action: 'rescue', shot: 'medium', period: 'modern' },
] as const;

const manifest: Record<'train' | 'test', { label: string; folder: string }[]> = { train: [], test: [] };
for (const fixture of fixtures) {
  const plan = buildEpisode({ title: fixture.id, text: fixture.text, period: fixture.period });
  const template = { ...plan.beats[0], start: 0, end: 4, place: fixture.place, action: fixture.action, shot: fixture.shot };
  plan.duration = 4;
  plan.beats = [template];
  const centered = Math.round(2 * frameGap(captureProductionMask(plan, template, .85)));
  const conditions = [
    ['contact', 0],
    ['floating', fixture.split === 'train' ? -20 : -13],
    ['intersecting', fixture.split === 'train' ? 20 : 16],
  ] as const;
  for (const [label, offset] of conditions) {
    plan.beats[0] = { ...template, supportOffset: centered + offset };
    const folder = `${fixture.id}-${label}`;
    mkdirSync(path.join(output, folder), { recursive: true });
    for (let index = 0; index < 5; index++) {
      const { width, height, pixels } = captureProductionMask(plan, plan.beats[0], .8 + index * .035);
      const rows = Array.from({ length: height }, (_, row) => pixels.subarray(row * width, (row + 1) * width).join(' '));
      writeFileSync(path.join(output, folder, `mask-${index}.pgm`), `P2\n${width} ${height}\n3\n${rows.join('\n')}\n`);
    }
    manifest[fixture.split].push({ label, folder });
  }
}
writeFileSync(path.join(output, 'dataset.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Captured 60 masks across four generated bed and evacuation setups');
