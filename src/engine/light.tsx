import React from 'react';
import { rnd } from './anim';

/**
 * Shared SVG lighting, volumetric beam, and depth-sorting primitives for A6 Amber Noir 2D.
 *
 * Engine-level visual integrity rules:
 * - ZERO yellow drop-shadow / selection halo filters on characters.
 * - Soft feathered volumetric `Cone` beams (Gaussian-blurred, never hard-edged triangles).
 * - Cohesive practical floor bounce (`LightPool`) and smooth contrast veils (`LightVeil`).
 * - Monotonic Y-depth sorting (`sortByDepth`) for benches, props, commuters, and hero actors.
 */
export interface DepthItem {
  key: string;
  y: number;
  node: React.ReactNode;
}

export const sortByDepth = (items: DepthItem[]): DepthItem[] =>
  [...items].sort((a, b) => a.y - b.y);

export const AmberDefs: React.FC = () => (
  <defs>
    {/* Warm amber practical glow */}
    <radialGradient id="afWarm">
      <stop offset="0%" stopColor="#FFE1AC" stopOpacity={0.92} />
      <stop offset="30%" stopColor="#F59E3D" stopOpacity={0.32} />
      <stop offset="68%" stopColor="#C87524" stopOpacity={0.1} />
      <stop offset="100%" stopColor="#F59E3D" stopOpacity={0} />
    </radialGradient>
    {/* Cobalt temporal rift glow */}
    <radialGradient id="afBlue">
      <stop offset="0%" stopColor="#D6F0FF" stopOpacity={0.95} />
      <stop offset="30%" stopColor="#3B9BFF" stopOpacity={0.42} />
      <stop offset="100%" stopColor="#1B56C4" stopOpacity={0} />
    </radialGradient>
    {/* Emergency crimson glow */}
    <radialGradient id="afRed">
      <stop offset="0%" stopColor="#FF8076" stopOpacity={0.95} />
      <stop offset="35%" stopColor="#E03131" stopOpacity={0.4} />
      <stop offset="100%" stopColor="#991010" stopOpacity={0} />
    </radialGradient>
    {/* Fireball core gradient */}
    <radialGradient id="afFire">
      <stop offset="0%" stopColor="#FFF5CC" stopOpacity={1} />
      <stop offset="28%" stopColor="#FFB042" stopOpacity={0.95} />
      <stop offset="65%" stopColor="#DF431D" stopOpacity={0.85} />
      <stop offset="100%" stopColor="#5C1214" stopOpacity={0} />
    </radialGradient>
    {/* Soft volumetric lamp beam gradient (used with afConeSoft blur filter — zero hard triangle edges) */}
    <linearGradient id="afCone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#FFE0AA" stopOpacity={0.36} />
      <stop offset="38%" stopColor="#F5B25B" stopOpacity={0.16} />
      <stop offset="78%" stopColor="#D98B3B" stopOpacity={0.04} />
      <stop offset="100%" stopColor="#D98B3B" stopOpacity={0} />
    </linearGradient>
    {/* Soft floor pool bounce under practical lamps */}
    <radialGradient id="afFloorPool">
      <stop offset="0%" stopColor="#F8C070" stopOpacity={0.28} />
      <stop offset="55%" stopColor="#C97E34" stopOpacity={0.1} />
      <stop offset="100%" stopColor="#C97E34" stopOpacity={0} />
    </radialGradient>
    {/* Dusk sky gradient */}
    <linearGradient id="afDuskSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#120E20" />
      <stop offset="52%" stopColor="#2C1D35" />
      <stop offset="86%" stopColor="#7C433B" />
      <stop offset="100%" stopColor="#C97942" />
    </linearGradient>
    {/* Ambient occlusion gradients */}
    <linearGradient id="afAoUp" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stopColor="#000" stopOpacity={0.55} />
      <stop offset="100%" stopColor="#000" stopOpacity={0} />
    </linearGradient>
    <linearGradient id="afAoDown" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#000" stopOpacity={0.5} />
      <stop offset="100%" stopColor="#000" stopOpacity={0} />
    </linearGradient>
    {/* Subtle vignette */}
    <radialGradient id="afVig" cx="50%" cy="48%" r="74%">
      <stop offset="52%" stopColor="#000" stopOpacity={0} />
      <stop offset="100%" stopColor="#05040A" stopOpacity={0.62} />
    </radialGradient>
    {/* Depth-of-field blurs */}
    {[3, 6, 10, 14].map((b) => (
      <filter key={b} id={`afBlur${b}`} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation={b} />
      </filter>
    ))}
    {/* Dedicated soft volumetric light feather filter — eliminates harsh triangular beam edges */}
    <filter id="afConeSoft" x="-35%" y="-15%" width="170%" height="140%">
      <feGaussianBlur stdDeviation="24" />
    </filter>
    {/* Subtle noir paper grain */}
    <filter id="afWallTex" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves={2} seed={11} result="n" />
      <feColorMatrix
        in="n"
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.16 -0.05"
        result="a"
      />
      <feComposite in="a" in2="SourceGraphic" operator="in" />
    </filter>
  </defs>
);

export const Glow: React.FC<{
  x: number;
  y: number;
  r: number;
  kind?: 'warm' | 'blue' | 'red' | 'fire';
  o?: number;
}> = ({ x, y, r, kind = 'warm', o = 0.55 }) => {
  const idMap = { warm: 'afWarm', blue: 'afBlue', red: 'afRed', fire: 'afFire' };
  return (
    <circle
      cx={x}
      cy={y}
      r={r}
      fill={`url(#${idMap[kind]})`}
      opacity={o}
      style={{ mixBlendMode: 'screen' }}
    />
  );
};

/**
 * Feathered volumetric light cone: applies `afConeSoft` Gaussian blur so practical beams
 * diffuse organically through station air with ZERO harsh triangular polygon edges.
 */
export const Cone: React.FC<{ d: string; o?: number }> = ({ d, o = 0.32 }) => (
  <path
    d={d}
    fill="url(#afCone)"
    opacity={o}
    filter="url(#afConeSoft)"
    style={{ mixBlendMode: 'screen' }}
  />
);

/** Soft elliptical warm bounce pool resting flush on platform / room floor beneath practical lamps. */
export const LightPool: React.FC<{ x: number; y: number; rx?: number; ry?: number; o?: number }> = ({
  x,
  y,
  rx = 185,
  ry = 44,
  o = 0.55,
}) => (
  <ellipse
    cx={x}
    cy={y}
    rx={rx}
    ry={ry}
    fill="url(#afFloorPool)"
    opacity={o}
    style={{ mixBlendMode: 'screen' }}
  />
);

/** Contrast veil with soft light holes so practical pools carve A6 Amber Noir depth. */
export const LightVeil: React.FC<{
  id: string;
  lights: [number, number, number][];
  o?: number;
}> = ({ id, lights, o = 0.42 }) => (
  <g>
    <defs>
      <radialGradient id={`${id}hole`}>
        <stop offset="0%" stopColor="#000" stopOpacity={1} />
        <stop offset="48%" stopColor="#000" stopOpacity={0.72} />
        <stop offset="100%" stopColor="#000" stopOpacity={0} />
      </radialGradient>
      <mask id={`${id}mask`} maskUnits="userSpaceOnUse" x={-400} y={-400} width={2720} height={1880}>
        <rect x={-400} y={-400} width={2720} height={1880} fill="#fff" />
        {lights.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={`url(#${id}hole)`} />
        ))}
      </mask>
    </defs>
    <rect
      x={-400}
      y={-400}
      width={2720}
      height={1880}
      fill="#06040B"
      opacity={o}
      mask={`url(#${id}mask)`}
    />
  </g>
);

/** Drifting dust motes in practical light beams. Freezes cleanly when `t` stops advancing! */
export const Dust: React.FC<{
  t: number;
  seed: number;
  x0: number;
  y0: number;
  w: number;
  h: number;
  n?: number;
  o?: number;
  color?: string;
}> = ({ t, seed, x0, y0, w, h, n = 28, o = 0.55, color = '#FFE0AA' }) => (
  <g style={{ mixBlendMode: 'screen' }}>
    {Array.from({ length: n }).map((_, i) => {
      const sp = 0.4 + rnd(seed + 2, i) * 0.9;
      const x =
        x0 + ((((rnd(seed, i) * w + Math.sin(t * 0.7 * sp + i) * 22 + t * 8 * sp) % w) + w) % w);
      const y =
        y0 +
        ((((rnd(seed + 1, i) * h + Math.cos(t * 0.55 * sp + i * 2) * 14 - t * 5 * sp) % h) + h) %
          h);
      const tw = 0.45 + 0.55 * Math.sin(t * 2.4 + i * 1.7);
      return (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={1.3 + rnd(seed + 3, i) * 2.1}
          fill={color}
          opacity={o * (0.3 + 0.7 * tw)}
        />
      );
    })}
  </g>
);

export const Foreground: React.FC<{ children: React.ReactNode; blur?: 3 | 6 | 10 | 14 }> = ({
  children,
  blur = 6,
}) => <g filter={`url(#afBlur${blur})`}>{children}</g>;

/** Subtle noir vignette + analog tape lines for rewind beats. */
export const TapeLines: React.FC<{ t: number; intensity?: number }> = ({ t, intensity = 1 }) => {
  const f = Math.floor(t * 24);
  return (
    <g opacity={0.45 * intensity}>
      {Array.from({ length: 14 }).map((_, i) => {
        const y = (i * 82 + f * 37) % 1080;
        const h = 2 + (i % 3) * 2;
        return (
          <rect
            key={i}
            x={0}
            y={y}
            width={1920}
            height={h}
            fill={i % 2 === 0 ? '#93C5FD' : '#FDE68A'}
            opacity={0.18 + (i % 4) * 0.08}
          />
        );
      })}
    </g>
  );
};
