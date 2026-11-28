import React from 'react';
import { clamp } from './anim';
import {
  Accessory,
  BrowStyle,
  CharacterIdentity,
  EyeShape,
  FacialDetail,
  FacialHair,
  HairStyle,
  HeadShape,
  MouthStyle,
  NoseStyle,
  OutfitStyle,
} from './characterIdentity';

export const HEAD_CY = -175;
export const HEAD_R = 62;

/**
 * Computes scalp-clamped hair anchor geometry for both legacy `HairExtra` and all 19 `HairStyle`s.
 * Guarantees hair stays firmly attached to the skull across full `yaw ∈ [-1, 1]` with zero floating.
 */
export const computeScalpHairAnchors = (yaw: number) => {
  const yw = clamp(yaw, -1, 1);
  const shiftX = clamp(yw * 7.5, -8.5, 8.5);
  const bunchLeftX = clamp(-55 + shiftX * 0.45, -66, -44);
  const bunchRightX = clamp(55 + shiftX * 0.45, 44, 66);
  const curls = [
    { cx: clamp(-46 + shiftX * 0.5, -56, -34), cy: HEAD_CY - 32, r: 21 },
    { cx: clamp(-24 + shiftX * 0.5, -36, -12), cy: HEAD_CY - 49, r: 23 },
    { cx: clamp(0 + shiftX * 0.5, -12, 12), cy: HEAD_CY - 55, r: 24 },
    { cx: clamp(24 + shiftX * 0.5, 12, 36), cy: HEAD_CY - 49, r: 23 },
    { cx: clamp(46 + shiftX * 0.5, 34, 56), cy: HEAD_CY - 32, r: 21 },
  ];
  return { shiftX, bunchLeftX, bunchRightX, curls };
};

/**
 * Head shape geometry in local head coords centered at `(0, HEAD_CY)`.
 * Preserves the iconic A6 Amber Noir proportions while giving unmistakably distinct jawlines and skulls.
 */
export const renderHeadContour = (
  shape: HeadShape,
  skin: string,
  skinShade: string,
  line: string,
  silhouette = false,
): React.ReactNode => {
  const cy = HEAD_CY;
  const fill = silhouette ? '#0D0C14' : skin;
  const stroke = silhouette ? '#2E2A3C' : line;

  const paths: Record<HeadShape, { main: string; shade: string }> = {
    oval: {
      main: `M -58 ${cy - 8} C -58 ${cy - 48} -34 ${cy - 65} 0 ${cy - 65} C 34 ${cy - 65} 58 ${cy - 48} 58 ${cy - 8} C 58 ${cy + 34} 34 ${cy + 64} 0 ${cy + 64} C -34 ${cy + 64} -58 ${cy + 34} -58 ${cy - 8} Z`,
      shade: `M 16 ${cy + 59} C 42 ${cy + 48} 56 ${cy + 24} 57 ${cy - 8} C 57 ${cy - 34} 44 ${cy - 52} 28 ${cy - 58} C 42 ${cy - 38} 44 ${cy + 24} 16 ${cy + 59} Z`,
    },
    round: {
      main: `M -62 ${cy} A 62 61 0 1 0 62 ${cy} A 62 61 0 1 0 -62 ${cy} Z`,
      shade: `M 14 ${cy + 58} A 62 61 0 0 0 60 ${cy + 12} A 68 68 0 0 1 14 ${cy + 58} Z`,
    },
    square: {
      main: `M -59 ${cy - 14} C -59 ${cy - 49} -36 ${cy - 63} 0 ${cy - 63} C 36 ${cy - 63} 59 ${cy - 49} 59 ${cy - 14} L 57 ${cy + 24} C 56 ${cy + 48} 38 ${cy + 60} 18 ${cy + 61} L -18 ${cy + 61} C -38 ${cy + 60} -56 ${cy + 48} -57 ${cy + 24} Z`,
      shade: `M 20 ${cy + 59} C 40 ${cy + 58} 55 ${cy + 46} 56 ${cy + 24} L 58 ${cy - 14} C 58 ${cy - 38} 46 ${cy - 53} 30 ${cy - 58} C 44 ${cy - 36} 45 ${cy + 26} 20 ${cy + 59} Z`,
    },
    long: {
      main: `M -54 ${cy - 10} C -54 ${cy - 52} -30 ${cy - 68} 0 ${cy - 68} C 30 ${cy - 68} 54 ${cy - 52} 54 ${cy - 10} C 54 ${cy + 30} 36 ${cy + 58} 12 ${cy + 67} L -12 ${cy + 67} C -36 ${cy + 58} -54 ${cy + 30} -54 ${cy - 10} Z`,
      shade: `M 14 ${cy + 65} C 36 ${cy + 55} 52 ${cy + 28} 53 ${cy - 10} C 53 ${cy - 40} 40 ${cy - 56} 24 ${cy - 63} C 39 ${cy - 38} 40 ${cy + 28} 14 ${cy + 65} Z`,
    },
    heart: {
      main: `M -60 ${cy - 12} C -60 ${cy - 50} -34 ${cy - 63} 0 ${cy - 63} C 34 ${cy - 63} 60 ${cy - 50} 60 ${cy - 12} C 59 ${cy + 22} 34 ${cy + 54} 0 ${cy + 62} C -34 ${cy + 54} -59 ${cy + 22} -60 ${cy - 12} Z`,
      shade: `M 10 ${cy + 57} C 38 ${cy + 46} 58 ${cy + 18} 59 ${cy - 12} C 59 ${cy - 36} 46 ${cy - 52} 30 ${cy - 58} C 44 ${cy - 36} 44 ${cy + 22} 10 ${cy + 57} Z`,
    },
    compact: {
      main: `M -58 ${cy + 2} C -58 ${cy - 42} -34 ${cy - 57} 0 ${cy - 57} C 34 ${cy - 57} 58 ${cy - 42} 58 ${cy + 2} C 58 ${cy + 38} 34 ${cy + 58} 0 ${cy + 58} C -34 ${cy + 58} -58 ${cy + 38} -58 ${cy + 2} Z`,
      shade: `M 14 ${cy + 54} C 40 ${cy + 44} 56 ${cy + 24} 57 ${cy + 2} C 57 ${cy - 26} 44 ${cy - 44} 28 ${cy - 52} C 42 ${cy - 32} 43 ${cy + 22} 14 ${cy + 54} Z`,
    },
  };

  const p = paths[shape];
  return (
    <g data-head-shape={shape}>
      <path d={p.main} fill={fill} stroke={stroke} strokeWidth={4} strokeLinejoin="round" />
      {!silhouette ? <path d={p.shade} fill={skinShade} opacity={0.85} /> : null}
    </g>
  );
};

/**
 * Anatomically placed ears that follow yaw cleanly so profile views show the near ear and hide the occluded far ear.
 */
export const renderEars = (
  yaw: number,
  earSize: number,
  headShape: HeadShape,
  skin: string,
  skinShade: string,
  line: string,
  hasEarrings: boolean,
  accent: string,
  silhouette = false,
): React.ReactNode => {
  const cy = HEAD_CY + 4;
  const yw = clamp(yaw, -1, 1);
  const baseHalfW =
    headShape === 'long' ? 53 : headShape === 'oval' || headShape === 'compact' ? 57 : 60;
  const rx = 9.5 * earSize;
  const ry = 14.5 * earSize;
  const fill = silhouette ? '#0D0C14' : skin;
  const stroke = silhouette ? '#2E2A3C' : line;

  // Hide far ear in deep 3/4 & profile turn
  const showLeft = yw > -0.62;
  const showRight = yw < 0.62;
  const leftX = -baseHalfW + yw * 10;
  const rightX = baseHalfW + yw * 10;

  const renderOneEar = (cx: number, side: -1 | 1) => (
    <g key={side}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={3.5} />
      {!silhouette ? (
        <path
          d={`M ${cx - side * 2} ${cy - ry * 0.42} Q ${cx + side * 3} ${cy} ${cx - side * 1.5} ${cy + ry * 0.4}`}
          stroke={skinShade}
          strokeWidth={2.6}
          fill="none"
          strokeLinecap="round"
        />
      ) : null}
      {hasEarrings ? (
        <circle
          cx={cx + side * 1.5}
          cy={cy + ry + 3}
          r={4.2}
          fill={silhouette ? '#0D0C14' : accent}
          stroke={stroke}
          strokeWidth={2.2}
        />
      ) : null}
    </g>
  );

  return (
    <g data-layer="ears">
      {showLeft ? renderOneEar(leftX, -1) : null}
      {showRight ? renderOneEar(rightX, 1) : null}
    </g>
  );
};

/**
 * Back-of-head hair layers (rendered BEHIND head contour so long hair, ponytails, buns, and bunches frame naturally).
 */
export const renderHairBack = (
  style: HairStyle,
  hairColor: string,
  line: string,
  accent: string,
  yaw: number,
  sway: number,
  silhouette = false,
): React.ReactNode => {
  const cy = HEAD_CY;
  const yw = clamp(yaw, -1, 1);
  const { shiftX, bunchLeftX, bunchRightX } = computeScalpHairAnchors(yw);
  const fill = silhouette ? '#0D0C14' : hairColor;
  const stroke = silhouette ? '#2E2A3C' : line;
  const accFill = silhouette ? '#0D0C14' : accent;
  const hairSway = clamp(sway * 0.35, -7, 7);

  if (style === 'twinBunches') {
    return (
      <g data-hair-back="twinBunches">
        {[
          { sd: -1, bx: bunchLeftX },
          { sd: 1, bx: bunchRightX },
        ].map(({ sd, bx }) => (
          <g key={sd} transform={`rotate(${hairSway} ${sd * 48} ${cy - 24})`}>
            <circle cx={bx} cy={cy - 18} r={21} fill={fill} stroke={stroke} strokeWidth={3.8} />
            <circle cx={bx - sd * 10} cy={cy - 22} r={7.5} fill={accFill} stroke={stroke} strokeWidth={2.2} />
          </g>
        ))}
      </g>
    );
  }

  if (style === 'highPonytail') {
    // Ponytail sits behind the opposite side of head turn, or high rear crown when front-facing
    const tailDir = yw >= 0 ? -1 : 1;
    const anchorX = tailDir * (38 + Math.abs(yw) * 16);
    return (
      <g data-hair-back="highPonytail" transform={`rotate(${hairSway * 1.1} ${anchorX} ${cy - 36})`}>
        <path
          d={`M ${anchorX} ${cy - 40} Q ${anchorX + tailDir * 38} ${cy - 44} ${anchorX + tailDir * 44} ${cy + 10} Q ${anchorX + tailDir * 24} ${cy + 36} ${anchorX + tailDir * 14} ${cy + 14} Q ${anchorX + tailDir * 16} ${cy - 14} ${anchorX} ${cy - 24} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
        <ellipse
          cx={anchorX + tailDir * 6}
          cy={cy - 34}
          rx={8}
          ry={5.5}
          fill={accFill}
          stroke={stroke}
          strokeWidth={2.2}
        />
      </g>
    );
  }

  if (style === 'lowBun') {
    const bunDir = yw >= 0 ? -1 : 1;
    const bx = Math.abs(yw) < 0.25 ? 0 : bunDir * (44 + Math.abs(yw) * 12);
    return (
      <g data-hair-back="lowBun">
        <circle cx={bx} cy={cy + 20} r={20} fill={fill} stroke={stroke} strokeWidth={3.8} />
        <ellipse cx={bx - bunDir * 8} cy={cy + 18} rx={6} ry={9} fill={accFill} stroke={stroke} strokeWidth={2.2} />
      </g>
    );
  }

  if (style === 'longWavy') {
    return (
      <g data-hair-back="longWavy" transform={`translate(${shiftX * 0.35} 0) rotate(${hairSway * 0.5} 0 ${cy})`}>
        <path
          d={`M -66 ${cy - 10} C -76 ${cy + 26} -62 ${cy + 58} -70 ${cy + 88} Q -36 ${cy + 98} 0 ${cy + 92} Q 36 ${cy + 98} 70 ${cy + 88} C 62 ${cy + 58} 76 ${cy + 26} 66 ${cy - 10} Q 54 ${cy - 62} 0 ${cy - 65} Q -54 ${cy - 62} -66 ${cy - 10} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (style === 'longStraight') {
    return (
      <g data-hair-back="longStraight" transform={`translate(${shiftX * 0.35} 0) rotate(${hairSway * 0.4} 0 ${cy})`}>
        <path
          d={`M -64 ${cy - 14} L -66 ${cy + 86} Q 0 ${cy + 94} 66 ${cy + 86} L 64 ${cy - 14} Q 56 ${cy - 64} 0 ${cy - 66} Q -56 ${cy - 64} -64 ${cy - 14} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (style === 'curlyBob') {
    return (
      <g data-hair-back="curlyBob" transform={`translate(${shiftX * 0.4} 0)`}>
        {[
          { cx: -56, cy: cy + 16, r: 22 },
          { cx: 56, cy: cy + 16, r: 22 },
          { cx: -48, cy: cy + 36, r: 19 },
          { cx: 48, cy: cy + 36, r: 19 },
          { cx: -60, cy: cy - 10, r: 20 },
          { cx: 60, cy: cy - 10, r: 20 },
        ].map((b, i) => (
          <circle key={i} cx={b.cx} cy={b.cy} r={b.r} fill={fill} stroke={stroke} strokeWidth={3.5} />
        ))}
      </g>
    );
  }

  if (style === 'wavyMedium') {
    return (
      <g data-hair-back="wavyMedium" transform={`translate(${shiftX * 0.4} 0)`}>
        <path
          d={`M -63 ${cy - 12} Q -70 ${cy + 20} -58 ${cy + 46} Q 0 ${cy + 56} 58 ${cy + 46} Q 70 ${cy + 20} 63 ${cy - 12} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.6}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  return null;
};

/**
 * Front/crown scalp-anchored hair renderer covering all 19 distinct AmberFrame hairstyles.
 */
export const renderHairFront = (
  style: HairStyle,
  hairColor: string,
  line: string,
  yaw: number,
  greyTemples = false,
  silhouette = false,
): React.ReactNode => {
  const cy = HEAD_CY;
  const yw = clamp(yaw, -1, 1);
  const { shiftX, curls } = computeScalpHairAnchors(yw);
  const fill = silhouette ? '#0D0C14' : hairColor;
  const stroke = silhouette ? '#2E2A3C' : line;
  const templeGrey = silhouette ? '#2E2A3C' : '#A6ACB9';

  const renderGreyTempleStreaks = () =>
    greyTemples && !silhouette ? (
      <g>
        <path
          d={`M -52 ${cy - 12} Q -46 ${cy - 32} -34 ${cy - 38}`}
          stroke={templeGrey}
          strokeWidth={5.2}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d={`M 52 ${cy - 12} Q 46 ${cy - 32} 34 ${cy - 38}`}
          stroke={templeGrey}
          strokeWidth={5.2}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    ) : null;

  switch (style) {
    case 'cleanRound':
      return null;

    case 'bald':
      return !silhouette ? (
        <g data-hair-front="bald">
          {/* Subtle scalp shine & optional side fringe */}
          <path
            d={`M -20 ${cy - 48} Q -6 ${cy - 54} 10 ${cy - 49}`}
            stroke="#FFFFFF"
            strokeWidth={3.2}
            fill="none"
            strokeLinecap="round"
            opacity={0.35}
          />
          {greyTemples ? (
            <>
              <path d={`M -58 ${cy - 14} Q -54 ${cy - 26} -46 ${cy - 28}`} stroke={hairColor} strokeWidth={6} strokeLinecap="round" fill="none" />
              <path d={`M 58 ${cy - 14} Q 54 ${cy - 26} 46 ${cy - 28}`} stroke={hairColor} strokeWidth={6} strokeLinecap="round" fill="none" />
            </>
          ) : null}
        </g>
      ) : null;

    case 'buzzCut':
      return (
        <g data-hair-front="buzzCut" transform={`translate(${shiftX * 0.45} 0)`}>
          <path
            d={`M -56 ${cy - 16} Q -55 ${cy - 63} 0 ${cy - 63} Q 55 ${cy - 63} 56 ${cy - 16} Q 44 ${cy - 34} 26 ${cy - 39} Q 0 ${cy - 43} -26 ${cy - 39} Q -44 ${cy - 34} -56 ${cy - 16} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3}
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'texturedCrop':
      return (
        <g data-hair-front="texturedCrop" transform={`translate(${shiftX * 0.6} 0)`}>
          <path
            d={`M -57 ${cy - 16} Q -60 ${cy - 68} -4 ${cy - 70} Q 54 ${cy - 68} 57 ${cy - 16} Q 42 ${cy - 34} 22 ${cy - 30} L 14 ${cy - 42} L 2 ${cy - 28} L -14 ${cy - 40} L -28 ${cy - 28} Q -44 ${cy - 34} -57 ${cy - 16} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
        </g>
      );

    case 'weatheredCrop':
      return (
        <g data-hair-front="weatheredCrop" transform={`translate(${shiftX * 0.58} 0)`}>
          <path
            d={`M -56 ${cy - 16} Q -59 ${cy - 66} -2 ${cy - 68} Q 55 ${cy - 66} 56 ${cy - 16} Q 44 ${cy - 38} 26 ${cy - 36} L 18 ${cy - 47} L 6 ${cy - 34} L -12 ${cy - 45} L -26 ${cy - 34} Q -44 ${cy - 38} -56 ${cy - 16} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'messySweep':
      return (
        <g data-hair-front="messySweep" transform={`translate(${shiftX * 0.62} 0)`}>
          <path
            d={`M -59 ${cy - 14} Q -66 ${cy - 54} -36 ${cy - 72} L -24 ${cy - 64} Q 0 ${cy - 78} 26 ${cy - 66} L 38 ${cy - 72} Q 64 ${cy - 52} 59 ${cy - 14} Q 40 ${cy - 36} 18 ${cy - 26} L 8 ${cy - 38} Q -18 ${cy - 24} -38 ${cy - 36} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
        </g>
      );

    case 'sidePart':
      return (
        <g data-hair-front="sidePart" transform={`translate(${shiftX * 0.6} 0)`}>
          <path
            d={`M -57 ${cy - 16} Q -60 ${cy - 68} 2 ${cy - 67} Q 60 ${cy - 64} 57 ${cy - 16} Q 46 ${cy - 40} 22 ${cy - 43} L 16 ${cy - 54} L 8 ${cy - 42} Q -34 ${cy - 40} -57 ${cy - 16} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'slickBack':
      return (
        <g data-hair-front="slickBack" transform={`translate(${shiftX * 0.58} 0)`}>
          <path
            d={`M -55 ${cy - 14} C -60 ${cy - 58} -34 ${cy - 76} 0 ${cy - 74} C 34 ${cy - 76} 60 ${cy - 58} 55 ${cy - 14} Q 42 ${cy - 44} 16 ${cy - 44} L 0 ${cy - 35} L -16 ${cy - 44} Q -42 ${cy - 44} -55 ${cy - 14} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          {!silhouette ? (
            <path
              d={`M -26 ${cy - 60} Q 0 ${cy - 67} 26 ${cy - 60}`}
              stroke="#FFFFFF"
              strokeWidth={2.2}
              fill="none"
              strokeLinecap="round"
              opacity={0.18}
            />
          ) : null}
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'recedingPart':
      return (
        <g data-hair-front="recedingPart" transform={`translate(${shiftX * 0.52} 0)`}>
          <path
            d={`M -57 ${cy - 12} Q -60 ${cy - 52} -30 ${cy - 62} Q 0 ${cy - 68} 34 ${cy - 62} Q 60 ${cy - 50} 57 ${cy - 12} Q 48 ${cy - 44} 28 ${cy - 52} Q 0 ${cy - 46} -28 ${cy - 52} Q -48 ${cy - 44} -57 ${cy - 12} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3}
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'twinBunches':
      return (
        <path
          data-hair-front="twinBunches"
          transform={`translate(${shiftX * 0.6} 0)`}
          d={`M -58 ${cy - 16} Q -60 ${cy - 66} 0 ${cy - 66} Q 60 ${cy - 66} 58 ${cy - 16} Q 36 ${cy - 40} 14 ${cy - 34} Q 0 ${cy - 46} -14 ${cy - 34} Q -36 ${cy - 40} -58 ${cy - 16} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.2}
        />
      );

    case 'chinBob':
      return (
        <path
          data-hair-front="chinBob"
          transform={`translate(${shiftX * 0.48} 0)`}
          d={`M -66 ${cy + 34} Q -73 ${cy - 66} 0 ${cy - 67} Q 73 ${cy - 66} 66 ${cy + 34} L 52 ${cy + 34} Q 55 ${cy - 18} 36 ${cy - 38} Q 10 ${cy - 32} -14 ${cy - 45} Q -46 ${cy - 28} -52 ${cy + 34} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
      );

    case 'tightCurls':
      return (
        <g data-hair-front="tightCurls">
          {curls.map((c, k) => (
            <circle key={k} cx={c.cx} cy={c.cy} r={c.r} fill={fill} stroke={stroke} strokeWidth={3.2} />
          ))}
        </g>
      );

    case 'curlyBob':
      return (
        <g data-hair-front="curlyBob">
          {curls.map((c, k) => (
            <circle key={k} cx={c.cx} cy={c.cy + 2} r={c.r - 1} fill={fill} stroke={stroke} strokeWidth={3.2} />
          ))}
        </g>
      );

    case 'childTuft':
      return (
        <g data-hair-front="childTuft" transform={`translate(${shiftX * 0.55} 0)`}>
          <path
            d={`M -55 ${cy - 14} Q -56 ${cy - 60} -10 ${cy - 61} Q -4 ${cy - 78} 10 ${cy - 73} Q 2 ${cy - 63} 14 ${cy - 61} Q 56 ${cy - 58} 55 ${cy - 14} Q 34 ${cy - 38} 8 ${cy - 34} Q -20 ${cy - 40} -55 ${cy - 14} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
        </g>
      );

    case 'highPonytail':
    case 'lowBun':
      return (
        <g data-hair-front={style} transform={`translate(${shiftX * 0.55} 0)`}>
          <path
            d={`M -58 ${cy - 12} Q -60 ${cy - 65} 0 ${cy - 66} Q 60 ${cy - 65} 58 ${cy - 12} Q 42 ${cy - 42} 10 ${cy - 44} Q -6 ${cy - 48} -16 ${cy - 36} Q -42 ${cy - 38} -58 ${cy - 12} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'longWavy':
    case 'longStraight':
      return (
        <g data-hair-front={style} transform={`translate(${shiftX * 0.5} 0)`}>
          <path
            d={`M -62 ${cy + 14} Q -64 ${cy - 66} 0 ${cy - 68} Q 64 ${cy - 66} 62 ${cy + 14} L 52 ${cy + 6} Q 52 ${cy - 34} 16 ${cy - 44} L 0 ${cy - 34} L -18 ${cy - 44} Q -52 ${cy - 34} -52 ${cy + 6} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.4}
            strokeLinejoin="round"
          />
          {renderGreyTempleStreaks()}
        </g>
      );

    case 'wavyMedium':
      return (
        <g data-hair-front="wavyMedium" transform={`translate(${shiftX * 0.55} 0)`}>
          <path
            d={`M -60 ${cy - 4} Q -65 ${cy - 64} 0 ${cy - 68} Q 65 ${cy - 64} 60 ${cy - 4} Q 48 ${cy - 34} 26 ${cy - 36} Q 4 ${cy - 26} -16 ${cy - 42} Q -44 ${cy - 34} -60 ${cy - 4} Z`}
            fill={fill}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          {renderGreyTempleStreaks()}
        </g>
      );
  }
};

/**
 * Headwear accessories (peaked cap, watch beanie) anchored firmly to skull top across yaw.
 */
export const renderHeadAccessory = (
  accessory: Accessory,
  jacket: string,
  accent: string,
  line: string,
  yaw: number,
  silhouette = false,
): React.ReactNode => {
  const cy = HEAD_CY;
  const yw = clamp(yaw, -1, 1);
  const { shiftX } = computeScalpHairAnchors(yw);
  const fill = silhouette ? '#0D0C14' : jacket;
  const acc = silhouette ? '#1D1A26' : accent;
  const stroke = silhouette ? '#2E2A3C' : line;

  if (accessory === 'cap') {
    const brimDir = yw >= 0 ? 1 : -1;
    const brimLen = 48 + Math.abs(yw) * 32;
    return (
      <g data-accessory="cap" transform={`translate(${shiftX * 0.55} 0)`}>
        {/* Structured peaked cap crown */}
        <path
          d={`M -58 ${cy - 26} C -58 ${cy - 70} -28 ${cy - 80} 0 ${cy - 80} C 28 ${cy - 80} 58 ${cy - 70} 58 ${cy - 26} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
        {/* Cap band */}
        <path d={`M -58 ${cy - 28} Q 0 ${cy - 36} 58 ${cy - 28} L 58 ${cy - 20} Q 0 ${cy - 28} -58 ${cy - 20} Z`} fill={acc} stroke={stroke} strokeWidth={2.5} />
        {/* Peaked visor pointing in facing direction */}
        <path
          d={`M ${-brimDir * 44} ${cy - 24} Q ${brimDir * 12} ${cy - 32} ${brimDir * brimLen} ${cy - 18} Q ${brimDir * 18} ${cy - 14} ${-brimDir * 44} ${cy - 22} Z`}
          fill={silhouette ? '#0D0C14' : '#171922'}
          stroke={stroke}
          strokeWidth={3.2}
          strokeLinejoin="round"
        />
        {/* Small front emblem */}
        {!silhouette ? <circle cx={yw * 16} cy={cy - 48} r={5.5} fill="#E0B96A" stroke={stroke} strokeWidth={2} /> : null}
      </g>
    );
  }

  if (accessory === 'beanie') {
    return (
      <g data-accessory="beanie" transform={`translate(${shiftX * 0.45} 0)`}>
        <path
          d={`M -58 ${cy - 24} C -60 ${cy - 74} -26 ${cy - 84} 0 ${cy - 84} C 26 ${cy - 84} 60 ${cy - 74} 58 ${cy - 24} Z`}
          fill={acc}
          stroke={stroke}
          strokeWidth={3.6}
          strokeLinejoin="round"
        />
        {/* Folded ribbed cuff */}
        <path
          d={`M -60 ${cy - 20} Q 0 ${cy - 34} 60 ${cy - 20} L 58 ${cy - 34} Q 0 ${cy - 48} -58 ${cy - 34} Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={3.4}
          strokeLinejoin="round"
        />
        {!silhouette ? (
          <g stroke={stroke} strokeWidth={1.8} opacity={0.45}>
            <line x1={-32} y1={cy - 34} x2={-34} y2={cy - 23} />
            <line x1={0} y1={cy - 41} x2={0} y2={cy - 28} />
            <line x1={32} y1={cy - 34} x2={34} y2={cy - 23} />
          </g>
        ) : null}
      </g>
    );
  }

  return null;
};

/**
 * Character glasses rendered cleanly inside the yaw-projected face group.
 */
export const renderCharacterGlasses = (
  accessory: Accessory,
  eyeY: number,
  spacingX: number,
  line: string,
): React.ReactNode => {
  if (accessory === 'roundGlasses') {
    return (
      <g data-accessory="roundGlasses" fill="#DDF0FF" fillOpacity={0.14} stroke={line} strokeWidth={3}>
        <circle cx={-spacingX} cy={eyeY + 1} r={14.5} />
        <circle cx={spacingX} cy={eyeY + 1} r={14.5} />
        <path d={`M ${-spacingX + 14.5} ${eyeY} Q 0 ${eyeY - 4} ${spacingX - 14.5} ${eyeY}`} fill="none" />
      </g>
    );
  }
  if (accessory === 'rectGlasses') {
    return (
      <g data-accessory="rectGlasses" fill="#DDF0FF" fillOpacity={0.14} stroke={line} strokeWidth={3}>
        <rect x={-spacingX - 15} y={eyeY - 10} width={30} height={21} rx={4} />
        <rect x={spacingX - 15} y={eyeY - 10} width={30} height={21} rx={4} />
        <line x1={-spacingX + 15} y1={eyeY - 1} x2={spacingX - 15} y2={eyeY - 1} />
      </g>
    );
  }
  if (accessory === 'halfRimGlasses') {
    return (
      <g data-accessory="halfRimGlasses" fill="none" stroke={line} strokeLinecap="round">
        <path d={`M ${-spacingX - 15} ${eyeY - 9} L ${-spacingX + 15} ${eyeY - 9}`} strokeWidth={3.8} />
        <path d={`M ${spacingX - 15} ${eyeY - 9} L ${spacingX + 15} ${eyeY - 9}`} strokeWidth={3.8} />
        <path d={`M ${-spacingX - 14} ${eyeY - 9} L ${-spacingX - 12} ${eyeY + 8} Q ${-spacingX} ${eyeY + 12} ${-spacingX + 12} ${eyeY + 8} L ${-spacingX + 14} ${eyeY - 9}`} strokeWidth={1.6} opacity={0.65} />
        <path d={`M ${spacingX - 14} ${eyeY - 9} L ${spacingX - 12} ${eyeY + 8} Q ${spacingX} ${eyeY + 12} ${spacingX + 12} ${eyeY + 8} L ${spacingX + 14} ${eyeY - 9}`} strokeWidth={1.6} opacity={0.65} />
        <line x1={-spacingX + 15} y1={eyeY - 7} x2={spacingX - 15} y2={eyeY - 7} strokeWidth={3} />
      </g>
    );
  }
  return null;
};

/**
 * Crisp A6 Amber Noir noses scaled cleanly with yaw so profile & 3/4 turns show distinct bridge silhouettes.
 */
export const renderNose = (
  noseStyle: NoseStyle,
  eyeY: number,
  mY: number,
  yaw: number,
  ink: string,
  skinShade: string,
): React.ReactNode => {
  const dir = yaw >= 0 ? 1 : -1;
  const ny = (eyeY + mY) * 0.5 + 1;
  switch (noseStyle) {
    case 'subtle':
      return (
        <path
          d={`M ${dir * 1} ${ny - 5} Q ${dir * 5} ${ny + 2} ${dir * 1} ${ny + 6}`}
          stroke={ink}
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
          opacity={0.7}
        />
      );
    case 'button':
      return (
        <path
          d={`M ${-3} ${ny + 3} Q ${dir * 2} ${ny + 7} ${4} ${ny + 3}`}
          stroke={ink}
          strokeWidth={2.8}
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'straight':
      return (
        <path
          d={`M ${dir * 1} ${ny - 9} L ${dir * 4.5} ${ny + 5} L ${-dir * 2} ${ny + 6}`}
          stroke={ink}
          strokeWidth={2.8}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'aquiline':
      return (
        <path
          d={`M 0 ${ny - 11} Q ${dir * 8} ${ny - 2} ${dir * 5} ${ny + 6} L ${-dir * 3} ${ny + 7}`}
          stroke={ink}
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'broad':
      return (
        <g>
          <path d={`M -6 ${ny + 4} Q 0 ${ny + 8} 6 ${ny + 4}`} stroke={ink} strokeWidth={3} fill="none" strokeLinecap="round" />
          <path d={`M ${dir * 2} ${ny - 7} L ${dir * 3} ${ny + 3}`} stroke={skinShade} strokeWidth={3.5} strokeLinecap="round" opacity={0.85} />
        </g>
      );
    case 'upturned':
      return (
        <path
          d={`M 0 ${ny - 7} Q ${dir * 2} ${ny + 2} ${dir * 6} ${ny + 2} Q ${dir * 3} ${ny + 6} ${-dir * 2} ${ny + 5}`}
          stroke={ink}
          strokeWidth={2.6}
          fill="none"
          strokeLinecap="round"
        />
      );
  }
};

/**
 * Subtle intentional facial details (never loud or messy).
 */
export const renderFacialDetail = (
  detail: FacialDetail,
  eyeY: number,
  mY: number,
  spacingX: number,
  ink: string,
  skinShade: string,
): React.ReactNode => {
  switch (detail) {
    case 'none':
      return null;
    case 'freckles':
      return (
        <g fill="#94624A" opacity={0.55}>
          <circle cx={-spacingX - 4} cy={eyeY + 15} r={1.6} />
          <circle cx={-spacingX + 2} cy={eyeY + 18} r={1.4} />
          <circle cx={-spacingX + 7} cy={eyeY + 15} r={1.5} />
          <circle cx={spacingX - 7} cy={eyeY + 15} r={1.5} />
          <circle cx={spacingX - 2} cy={eyeY + 18} r={1.4} />
          <circle cx={spacingX + 4} cy={eyeY + 15} r={1.6} />
        </g>
      );
    case 'moleCheek':
      return <circle cx={spacingX + 5} cy={eyeY + 18} r={2.3} fill={ink} opacity={0.82} />;
    case 'moleLip':
      return <circle cx={-12} cy={mY - 4} r={2.1} fill={ink} opacity={0.82} />;
    case 'browScar':
      return (
        <path
          d={`M ${spacingX - 5} ${eyeY - 33} L ${spacingX + 2} ${eyeY - 19}`}
          stroke="#9B4D47"
          strokeWidth={3.2}
          strokeLinecap="round"
        />
      );
    case 'cheekScar':
      return (
        <path
          d={`M ${spacingX - 4} ${eyeY + 12} L ${spacingX + 9} ${eyeY + 22}`}
          stroke="#9B4D47"
          strokeWidth={2.7}
          strokeLinecap="round"
        />
      );
    case 'ageLines':
      return (
        <g stroke={skinShade} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={0.85}>
          <path d={`M -16 ${eyeY - 34} Q 0 ${eyeY - 36} 16 ${eyeY - 34}`} />
          <path d={`M ${-spacingX - 11} ${eyeY + 10} Q ${-spacingX - 4} ${eyeY + 14} ${-spacingX + 4} ${eyeY + 12}`} />
          <path d={`M ${spacingX - 4} ${eyeY + 12} Q ${spacingX + 4} ${eyeY + 14} ${spacingX + 11} ${eyeY + 10}`} />
        </g>
      );
    case 'dimples':
      return (
        <g stroke={skinShade} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.9}>
          <path d={`M -20 ${mY - 2} Q -23 ${mY + 2} -20 ${mY + 6}`} />
          <path d={`M 20 ${mY - 2} Q 23 ${mY + 2} 20 ${mY + 6}`} />
        </g>
      );
    case 'tiredEyes':
      return (
        <g stroke="#7A6A82" strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.48}>
          <path d={`M ${-spacingX - 8} ${eyeY + 12} Q ${-spacingX} ${eyeY + 16} ${-spacingX + 8} ${eyeY + 12}`} />
          <path d={`M ${spacingX - 8} ${eyeY + 12} Q ${spacingX} ${eyeY + 16} ${spacingX + 8} ${eyeY + 12}`} />
        </g>
      );
  }
};

/**
 * Yaw-projected facial hair rendered inside the face group beneath the mouth/lips.
 */
export const renderFacialHair = (
  facialHair: FacialHair,
  hairColor: string,
  line: string,
  mY: number,
): React.ReactNode => {
  switch (facialHair) {
    case 'none':
      return null;
    case 'stubble':
      return (
        <path
          d={`M -34 ${mY - 2} Q -30 ${mY + 26} 0 ${mY + 30} Q 30 ${mY + 26} 34 ${mY - 2} Q 22 ${mY + 14} 0 ${mY + 16} Q -22 ${mY + 14} -34 ${mY - 2} Z`}
          fill={hairColor}
          opacity={0.22}
        />
      );
    case 'mustache':
      return (
        <path
          d={`M -18 ${mY - 2} Q -8 ${mY - 10} 0 ${mY - 5} Q 8 ${mY - 10} 18 ${mY - 2} Q 8 ${mY - 3} 0 ${mY - 1} Q -8 ${mY - 3} -18 ${mY - 2} Z`}
          fill={hairColor}
          stroke={line}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      );
    case 'goatee':
      return (
        <g>
          {/* Subtle trimmed mustache sitting cleanly above the mouth */}
          <path
            d={`M -13 ${mY - 4} Q 0 ${mY - 9} 13 ${mY - 4} Q 0 ${mY - 5} -13 ${mY - 4} Z`}
            fill={hairColor}
            stroke={line}
            strokeWidth={1.3}
            strokeLinejoin="round"
            opacity={0.9}
          />
          {/* Clean pointed chin patch sitting strictly below the mouth */}
          <path
            d={`M -12 ${mY + 9} Q 0 ${mY + 12} 12 ${mY + 9} L 9 ${mY + 23} Q 0 ${mY + 28} -9 ${mY + 23} Z`}
            fill={hairColor}
            stroke={line}
            strokeWidth={1.6}
            strokeLinejoin="round"
            opacity={0.92}
          />
        </g>
      );
    case 'shortBeard':
      return (
        <path
          d={`M -38 ${mY - 12} Q -36 ${mY + 24} 0 ${mY + 32} Q 36 ${mY + 24} 38 ${mY - 12} L 30 ${mY - 6} Q 24 ${mY + 12} 0 ${mY + 14} Q -24 ${mY + 12} -30 ${mY - 6} Z`}
          fill={hairColor}
          stroke={line}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      );
    case 'fullBeard':
      return (
        <path
          d={`M -42 ${mY - 14} C -44 ${mY + 26} -24 ${mY + 46} 0 ${mY + 48} C 24 ${mY + 46} 44 ${mY + 26} 42 ${mY - 14} L 31 ${mY - 6} Q 20 ${mY + 10} 0 ${mY + 11} Q -20 ${mY + 10} -31 ${mY - 6} Z`}
          fill={hairColor}
          stroke={line}
          strokeWidth={2.6}
          strokeLinejoin="round"
        />
      );
  }
};

/**
 * Distinct outfit & collar silhouettes so characters remain readable even as solid silhouettes.
 */
export const renderOutfitTorso = (
  outfitStyle: OutfitStyle,
  accessory: Accessory,
  colors: { jacket: string; jacketShade: string; accent: string; line: string },
  bodyWidth: number,
  rimTint: string | null,
  drawstringSway: number,
  silhouette = false,
): React.ReactNode => {
  const w = clamp(bodyWidth, 0.85, 1.18);
  const fill = silhouette ? '#0D0C14' : colors.jacket;
  const shade = silhouette ? '#0D0C14' : colors.jacketShade;
  const acc = silhouette ? '#1C1A26' : colors.accent;
  const stroke = silhouette ? '#2E2A3C' : colors.line;

  const isLong = outfitStyle === 'trench' || outfitStyle === 'labCoat';

  return (
    <g data-outfit={outfitStyle} transform={`scale(${w} 1)`}>
      {isLong ? (
        <>
          <path
            d={
              outfitStyle === 'trench'
                ? 'M -49 -112 Q 0 -124 49 -112 L 54 58 Q 0 66 -54 58 Z'
                : 'M -47 -112 Q 0 -123 47 -112 L 50 52 Q 0 58 -50 52 Z'
            }
            fill={fill}
            stroke={stroke}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          {!silhouette ? (
            <path d="M 10 -116 Q 30 -114 48 -112 L 52 56 Q 28 60 12 60 Z" fill={shade} opacity={0.55} />
          ) : null}
          {!silhouette && rimTint ? (
            <path d="M -44 -109 Q -20 -116 0 -115 L -26 52 L -48 53 Z" fill={rimTint} opacity={0.07} />
          ) : null}
          <path d="M 0 -112 L 0 56" stroke={stroke} strokeWidth={3.4} />
          {/* Trench wide lapels & belt vs lab coat clean lapels */}
          <path d="M -25 -114 L 0 -64 L 25 -114" fill="none" stroke={stroke} strokeWidth={3.5} />
          {outfitStyle === 'trench' ? (
            <rect x={-48} y={-20} width={96} height={11} rx={3} fill={shade} stroke={stroke} strokeWidth={2.6} />
          ) : (
            <g>
              <path d="M -18 -114 L 0 -72 L 18 -114 Z" fill={silhouette ? '#0D0C14' : '#263042'} />
              <rect x={14} y={-44} width={22} height={16} rx={2} fill="none" stroke={stroke} strokeWidth={2.4} opacity={0.7} />
            </g>
          )}
        </>
      ) : (
        <>
          <path
            d={
              outfitStyle === 'utility'
                ? 'M -49 -112 Q 0 -124 49 -112 L 44 6 Q 0 14 -44 6 Z'
                : 'M -46 -112 Q 0 -124 46 -112 L 40 2 Q 0 12 -40 2 Z'
            }
            fill={fill}
            stroke={stroke}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          {!silhouette ? (
            <path d="M 10 -116 Q 30 -114 46 -112 L 40 2 Q 26 8 12 9 Z" fill={shade} opacity={0.55} />
          ) : null}
          {!silhouette && rimTint ? (
            <path d="M -42 -109 Q -18 -116 0 -115 L -24 2 L -37 1 Z" fill={rimTint} opacity={0.08} />
          ) : null}
          <path d="M 0 -112 L 0 4" stroke={shade} strokeWidth={3.2} />
        </>
      )}

      {/* Style-specific collar & chest detail */}
      {outfitStyle === 'suit' ? (
        <g>
          <path d="M -24 -116 L 0 -54 L 24 -116 Z" fill={silhouette ? '#0D0C14' : '#E8E2D6'} />
          <path d="M -6 -112 L 6 -112 L 8 -98 L 4 -64 L 0 -56 L -4 -64 L -8 -98 Z" fill={acc} />
          <path d="M -26 -116 L 0 -54 M 26 -116 L 0 -54" stroke={stroke} strokeWidth={3.8} />
        </g>
      ) : outfitStyle === 'hoodie' ? (
        <g>
          <path
            d={`M -11 -108 Q ${-13 + drawstringSway * 0.3} -88 ${-15 + drawstringSway} -68 M 11 -108 Q ${13 + drawstringSway * 0.3} -88 ${15 + drawstringSway} -68`}
            stroke={acc}
            strokeWidth={4.5}
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={-15 + drawstringSway} cy={-66} r={4.2} fill={acc} stroke={stroke} strokeWidth={1.5} />
          <circle cx={15 + drawstringSway} cy={-66} r={4.2} fill={acc} stroke={stroke} strokeWidth={1.5} />
        </g>
      ) : outfitStyle === 'turtleneck' ? (
        <rect
          x={-24}
          y={-128}
          width={48}
          height={22}
          rx={7}
          fill={acc}
          stroke={stroke}
          strokeWidth={3.4}
        />
      ) : outfitStyle === 'cardigan' ? (
        <g>
          <path d="M -22 -116 L 0 -64 L 22 -116 Z" fill={silhouette ? '#0D0C14' : '#EDE4D6'} opacity={0.9} />
          <path d="M -25 -116 L 0 -62 L 25 -116" fill="none" stroke={acc} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : outfitStyle === 'utility' ? (
        <g>
          <rect x={-34} y={-76} width={22} height={18} rx={3} fill={shade} stroke={stroke} strokeWidth={2.4} />
          <rect x={12} y={-76} width={22} height={18} rx={3} fill={shade} stroke={stroke} strokeWidth={2.4} />
          <path d="M -22 -118 Q 0 -100 22 -118" stroke={acc} strokeWidth={5} fill="none" strokeLinecap="round" />
        </g>
      ) : !isLong ? (
        <path d="M -22 -118 Q 0 -100 22 -118" stroke={acc} strokeWidth={5.5} fill="none" strokeLinecap="round" />
      ) : null}

      {/* Torso accessories: scarf or official badge */}
      {accessory === 'scarf' ? (
        <g data-accessory="scarf">
          <path
            d="M -36 -116 Q 0 -94 36 -116 L 34 -96 Q 0 -78 -34 -96 Z"
            fill={acc}
            stroke={stroke}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          <path
            d={`M 10 -94 L ${18 + drawstringSway * 0.5} -48 L ${4 + drawstringSway * 0.5} -46 L -2 -92 Z`}
            fill={acc}
            stroke={stroke}
            strokeWidth={3}
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      {accessory === 'badge' && !silhouette ? (
        <rect
          data-accessory="badge"
          x={14}
          y={-92}
          width={15}
          height={10}
          rx={2.5}
          fill="#E0B96A"
          stroke={stroke}
          strokeWidth={2}
        />
      ) : null}
    </g>
  );
};

export interface FaceTraitParams {
  eyeShape: EyeShape;
  eyeSize: number;
  eyeSpacing: number;
  browStyle: BrowStyle;
  noseStyle: NoseStyle;
  mouthStyle: MouthStyle;
  facialDetail: FacialDetail;
  facialHair: FacialHair;
  accessory: Accessory;
}

export const getFaceTraitParams = (identity: CharacterIdentity): FaceTraitParams => ({
  eyeShape: identity.eyeShape,
  eyeSize: identity.eyeSize,
  eyeSpacing: identity.eyeSpacing,
  browStyle: identity.browStyle,
  noseStyle: identity.noseStyle,
  mouthStyle: identity.mouthStyle,
  facialDetail: identity.facialDetail,
  facialHair: identity.facialHair,
  accessory: identity.accessory,
});
