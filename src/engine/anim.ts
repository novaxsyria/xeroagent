// Deterministic animation utilities for AmberFrame.
// Every shot derives purely from its clock `t` (in seconds or frames), ensuring
// scrubbing, pausing, freezing, and reverse-rewinding render exact frames.

export const FPS = 24;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / Math.max(1e-6, b - a));

export const easeInOut = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t: number) => Math.pow(clamp(t), 3);

export const backOut = (t: number) => {
  const c = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

/** Piecewise interpolation across [time, value] keyframes. */
export const kf = (t: number, keys: [number, number][], ease = easeInOut): number => {
  if (keys.length === 0) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) {
      return lerp(v0, v1, ease((t - t0) / Math.max(1e-6, t1 - t0)));
    }
  }
  return keys[keys.length - 1][1];
};

/** Repeatable pseudo-random number in [0, 1). */
export const rnd = (seed: number, i: number) =>
  Math.abs(Math.sin(seed * 31.7 + i * 12.9898) * 43758.5453) % 1;

/** Decaying oscillation for impacts and settling motion. */
export const settle = (t: number, amp: number, speed = 14, decay = 0.45) =>
  t > 0 ? Math.sin(t * speed) * amp * Math.exp(-t / decay) : 0;

/** Camera transform centering world point (cx, cy) at zoom s in 1920x1080 space. */
export const camT = (cx: number, cy: number, s: number, rotDeg = 0) =>
  rotDeg !== 0
    ? `translate(960 540) rotate(${rotDeg.toFixed(3)}) scale(${s.toFixed(4)}) translate(${-cx.toFixed(2)} ${-cy.toFixed(2)})`
    : `translate(960 540) scale(${s.toFixed(4)}) translate(${-cx.toFixed(2)} ${-cy.toFixed(2)})`;

/** Short decaying camera shake starting at `from` seconds. */
export const shake = (t: number, from: number, dur = 0.35, amp = 12) => {
  if (t < from || t >= from + dur) return { x: 0, y: 0 };
  const k = amp * (1 - (t - from) / dur);
  const f = t * FPS;
  return { x: Math.sin(f * 2.9) * k, y: Math.cos(f * 3.7) * k * 0.72 };
};

/** Continuous micro-breathing offset (chest rise / shoulder settle). */
export const breath = (t: number, rate = 2.1, amp = 1.6, phase = 0) =>
  Math.sin(t * rate + phase) * amp;

/** Natural periodic blink curve (returns 0..1, mostly 0 with crisp 0.14s blinks). */
export const autoBlink = (t: number, period = 4.2, offset = 0.7) => {
  const m = ((t + offset) % period + period) % period;
  if (m < 0.06) return m / 0.06;
  if (m < 0.14) return 1 - (m - 0.06) / 0.08;
  return 0;
};

/** Smooth deterministic lip-sync mouth aperture (0..1) ONLY when active. */
export const lipCycle = (t: number, active: boolean, seed = 1) => {
  if (!active) return 0;
  const wave =
    0.45 +
    0.35 * Math.sin(t * 19.5 + seed * 3.1) +
    0.2 * Math.sin(t * 31.2 + seed * 7.4);
  return clamp(wave, 0.08, 1);
};
