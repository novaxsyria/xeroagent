import React from 'react';
import { camT, lerp } from './anim';

export type Pt = { x: number; y: number };
export type V3 = [number, number, number];

export const pts = (a: Pt[]) => a.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** Reusable 1920x1080 SVG camera group centering world point (x, y) at zoom z. */
export const Camera: React.FC<{
  x: number;
  y: number;
  z: number;
  rotDeg?: number;
  children?: React.ReactNode;
}> = ({ x, y, z, rotDeg = 0, children }) => (
  <g transform={camT(x, y, z, rotDeg)}>{children}</g>
);

/**
 * A6 Amber Noir 2D palette:
 * Deep charcoal-aubergine shadows, muted mid-dark architectural planes,
 * warm tungsten/amber practical lights, crisp ink outlines, and high-contrast cobalt temporal rifts.
 */
export const NOIR = {
  bgDeep: '#0D0B14',
  wall: '#2C2634',
  wallMid: '#372F40',
  wallSide: '#231E2B',
  ceiling: '#17141F',
  floor: '#221C24',
  floorTile: '#2A232E',
  concrete: '#3B3442',
  concreteDark: '#26212C',
  steel: '#4B4859',
  steelDark: '#2A2936',
  glass: '#1D2736',
  trim: '#16131D',
  ink: '#100E16',
  amber: '#F5A64A',
  amberHot: '#FFD492',
  amberDim: '#A66A2C',
  crimson: '#E23B3B',
  crimsonGlow: '#FF5454',
  riftBlue: '#4DA6FF',
  riftCore: '#D2EEFF',
  riftDeep: '#133C82',
  safeGreen: '#3FD68B',
  cream: '#F4ECDE',
  mutedText: '#9D93A8',
};

export const makeRoom = (
  vp: Pt,
  back: { x0: number; x1: number; y0: number; y1: number },
  S = 3.5,
) => {
  const s = (w: number) => 1 / lerp(1, 1 / S, w);
  const P = (u: number, v: number, w: number): Pt => {
    const k = s(w);
    return {
      x: vp.x + (lerp(back.x0, back.x1, u) - vp.x) * k,
      y: vp.y + (lerp(back.y0, back.y1, v) - vp.y) * k,
    };
  };
  const Q = (a: V3[]) => pts(a.map(([u, v, w]) => P(u, v, w)));
  return { vp, back, s, P, Q };
};

export type Room = ReturnType<typeof makeRoom>;

export const Box: React.FC<{
  r: Room;
  u: [number, number];
  v: [number, number];
  w: [number, number];
  front: string;
  top?: string;
  side?: string;
  stroke?: string;
  rim?: boolean;
}> = ({ r, u: [u0, u1], v: [v0, v1], w: [w0, w1], front, top, side, stroke = NOIR.ink, rim }) => {
  const bx = (u: number) => lerp(r.back.x0, r.back.x1, u);
  const by = (v: number) => lerp(r.back.y0, r.back.y1, v);
  const faces: React.ReactNode[] = [];
  if (by(v0) > r.vp.y) {
    faces.push(
      <polygon
        key="t"
        points={r.Q([
          [u0, v0, w0],
          [u1, v0, w0],
          [u1, v0, w1],
          [u0, v0, w1],
        ])}
        fill={top ?? front}
        stroke={stroke}
        strokeWidth={2}
      />,
    );
  }
  if (by(v1) < r.vp.y) {
    faces.push(
      <polygon
        key="b"
        points={r.Q([
          [u0, v1, w0],
          [u1, v1, w0],
          [u1, v1, w1],
          [u0, v1, w1],
        ])}
        fill={side ?? front}
        stroke={stroke}
        strokeWidth={2}
      />,
    );
  }
  if (bx(u0) > r.vp.x) {
    faces.push(
      <polygon
        key="l"
        points={r.Q([
          [u0, v0, w0],
          [u0, v0, w1],
          [u0, v1, w1],
          [u0, v1, w0],
        ])}
        fill={side ?? front}
        stroke={stroke}
        strokeWidth={2}
      />,
    );
  }
  if (bx(u1) < r.vp.x) {
    faces.push(
      <polygon
        key="r"
        points={r.Q([
          [u1, v0, w0],
          [u1, v0, w1],
          [u1, v1, w1],
          [u1, v1, w0],
        ])}
        fill={side ?? front}
        stroke={stroke}
        strokeWidth={2}
      />,
    );
  }
  const a = r.P(u0, v0, w1);
  const b = r.P(u1, v0, w1);
  return (
    <g>
      {faces}
      <polygon
        points={r.Q([
          [u0, v0, w1],
          [u1, v0, w1],
          [u1, v1, w1],
          [u0, v1, w1],
        ])}
        fill={front}
        stroke={stroke}
        strokeWidth={2}
      />
      {rim ? (
        <path d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`} stroke={NOIR.amber} strokeWidth={2} opacity={0.45} />
      ) : null}
    </g>
  );
};
