export type Model = {
  labels: string[];
  totals: number[];
  priors: number[];
  vocabulary: number;
  weights: Record<string, number[]>;
};

export function tokens(text: string) {
  return text.toLowerCase().normalize('NFKC').replace(/[\u064b-\u065fـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

function features(text: string) {
  return [...new Set(tokens(text).filter((word) => word.length >= 3).flatMap((word) => {
    const base = word.replace(/^(?:وال|بال|كال|فال|لل|ال)/, '');
    if (base.length < 3) return [word];
    const trigrams = Array.from({ length: base.length - 2 }, (_, i) => '#' + base.slice(i, i + 3));
    return [base, ...trigrams];
  }))];
}

export function train<L extends string>(labels: readonly L[], examples: { label: L; text: string }[]): Model {
  const weights: Record<string, number[]> = Object.create(null);
  const totals = labels.map(() => 0);
  const priors = labels.map(() => 0);
  for (const { label, text } of examples) {
    const index = labels.indexOf(label);
    if (index < 0) continue;
    priors[index]++;
    for (const key of features(text)) {
      (weights[key] ??= labels.map(() => 0))[index]++;
      totals[index]++;
    }
  }
  return { labels: [...labels], totals, priors, vocabulary: Object.keys(weights).length, weights };
}

export function rank<L extends string>(model: Model, text: string) {
  const used = features(text).filter((key) => Object.hasOwn(model.weights, key));
  const scores = model.labels.map((label, i) => ({
    label: label as L,
    score: used.reduce((sum, key) => sum + Math.log((model.weights[key][i] + 0.65) / (model.totals[i] + 0.65 * model.vocabulary)), 0),
  })).sort((a, b) => b.score - a.score);
  return { scores, used: used.length };
}

/** Rebuild the sufficient statistics from the shipped training counts and local approvals. */
export function withExamples<L extends string>(base: Model, examples: { label: L; text: string }[]): Model {
  if (examples.length === 0) return base;
  const added = train(base.labels, examples);
  const weights: Model['weights'] = Object.assign(Object.create(null), base.weights);
  let vocabulary = base.vocabulary;
  for (const [key, counts] of Object.entries(added.weights)) {
    const prior = weights[key];
    if (!prior) vocabulary++;
    weights[key] = counts.map((value, index) => value + (prior?.[index] ?? 0));
  }
  return { labels: base.labels, totals: base.totals.map((value, index) => value + added.totals[index]),
    priors: base.priors.map((value, index) => value + added.priors[index]), vocabulary, weights };
}
