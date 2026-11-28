export const W22_CASES = ['episode', 'floating', 'intersecting'] as const;
export const W22_LABELS = ['contact', 'floating', 'intersecting'] as const;
export const W22_MAX_OFFSET = 36;

export type W22Case = (typeof W22_CASES)[number];
export type W22Label = (typeof W22_LABELS)[number];
export type W22Reading = { time: number; gap: number; label: W22Label };
export type W22Audit = {
  scenario: W22Case;
  beforeOffset: number;
  afterOffset: number | null;
  start: number;
  end: number;
  before: W22Reading[];
  after: W22Reading[] | null;
};
