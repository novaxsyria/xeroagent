import React from 'react';
import { clamp, easeInOut, lerp } from '../anim';
import { Cone, Dust, Glow, LightPool } from '../light';

const INK = '#131118';

/** Cinema-safe frame bounds for 1920x1080 overlays (above bottom subtitle strip y > 900) */
export const WWI_SAFE_ZONE = {
  minX: 72,
  maxX: 1848,
  minY: 56,
  maxY: 880,
};

/**
 * Wraps Arabic text cleanly onto up to `maxLines` lines at word boundaries so titles
 * and descriptions never overflow or clip outside their cards.
 */
export const wrapArabicLines = (
  text: string,
  maxWidthPx: number,
  fontSize: number,
  maxLines = 2,
): { lines: string[]; fontSize: number } => {
  const clean = text.trim();
  if (!clean) return { lines: [''], fontSize };

  // Conservative average glyph width for Cairo Bold/SemiBold Arabic + Latin/digits
  const measure = (s: string, fs: number) => s.length * fs * 0.56;

  let fs = fontSize;
  for (let attempt = 0; attempt < 6; attempt++) {
    if (measure(clean, fs) <= maxWidthPx) {
      return { lines: [clean], fontSize: fs };
    }
    if (maxLines <= 1) {
      fs = Math.max(15, Math.floor(fs * 0.9));
      continue;
    }

    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const cand = current ? `${current} ${w}` : w;
      if (!current || measure(cand, fs) <= maxWidthPx) {
        current = cand;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);

    if (lines.length <= maxLines && lines.every((l) => measure(l, fs) <= maxWidthPx * 1.04)) {
      return { lines, fontSize: fs };
    }
    fs = Math.max(15, Math.floor(fs * 0.9));
  }

  // Final balanced 2-line split fallback
  const words = clean.split(/\s+/);
  if (words.length <= 1) return { lines: [clean], fontSize: fs };
  const mid = Math.ceil(words.length / 2);
  return {
    lines: [words.slice(0, mid).join(' '), words.slice(mid).join(' ')],
    fontSize: fs,
  };
};

/**
 * Shared SVG Arabic RTL text component.
 *
 * CRITICAL SVG RTL FIX:
 * In Chromium SVG, setting `direction="rtl"` anchors `textAnchor="start"` at the RIGHT edge
 * (so Arabic flows LEFTWARD into the container), whereas `textAnchor="end"` pushes text
 * RIGHTWARD outside the box! Always use this component for RTL card titles and labels.
 */
export const RtlText: React.FC<{
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  fontSize?: number;
  lineHeight?: number;
  fill?: string;
  fontWeight?: number;
  align?: 'right' | 'center';
  maxLines?: number;
  opacity?: number;
}> = ({
  text,
  x,
  y,
  maxWidth,
  fontSize = 26,
  lineHeight,
  fill = '#F4EAD8',
  fontWeight = 700,
  align = 'right',
  maxLines = 2,
  opacity = 1,
}) => {
  const { lines, fontSize: fittedFs } = wrapArabicLines(text, maxWidth, fontSize, maxLines);
  const lh = lineHeight ?? Math.round(fittedFs * 1.32);
  // Prepend RLM (\u200F) so strings starting with digits/dates (e.g. "11 نوفمبر 1918" or "1. الحصار")
  // stay anchored to RTL paragraph direction while keeping digits/Latin runs intact.
  const bidiSafe = (line: string) => `\u200F${line}`;

  return (
    <g opacity={opacity} data-rtl-text="true">
      {lines.map((line, i) => (
        <text
          key={i}
          x={x}
          y={y + i * lh}
          textAnchor={align === 'center' ? 'middle' : 'start'}
          direction="rtl"
          unicodeBidi="embed"
          fill={fill}
          fontSize={fittedFs}
          fontWeight={fontWeight}
          fontFamily="Cairo, sans-serif"
        >
          {bidiSafe(line)}
        </text>
      ))}
    </g>
  );
};

/**
 * Shared RTL Documentary Card guaranteed to keep all Arabic titles & body text
 * cleanly inside its padded frame and inside the 1920x1080 cinema safe zone.
 */
export const RtlCard: React.FC<{
  title: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  minHeight?: number;
  accent?: string;
  bg?: string;
  fillOpacity?: number;
  titleSize?: number;
  subtitleSize?: number;
  opacity?: number;
  dataCard?: string;
  children?: React.ReactNode;
}> = ({
  title,
  subtitle,
  x,
  y,
  width,
  minHeight,
  accent = '#D99B52',
  bg = '#131118',
  fillOpacity = 0.9,
  titleSize = 27,
  subtitleSize = 20,
  opacity = 1,
  dataCard = 'rtl-card',
  children,
}) => {
  if (opacity <= 0.01) return null;
  const padRight = 28;
  const padLeft = 24;
  const maxTextW = Math.max(120, width - padRight - padLeft - 8);
  const titleWrap = wrapArabicLines(title, maxTextW, titleSize, 2);
  const titleLh = Math.round(titleWrap.fontSize * 1.3);
  const subWrap = subtitle ? wrapArabicLines(subtitle, maxTextW, subtitleSize, 2) : null;
  const subLh = subWrap ? Math.round(subWrap.fontSize * 1.32) : 0;

  const contentH =
    24 +
    titleWrap.lines.length * titleLh +
    (subWrap ? 10 + subWrap.lines.length * subLh : 0) +
    18;
  const h = Math.max(minHeight ?? 0, contentH);

  // Clamp strictly inside cinema safe zone
  const safeX = clamp(x, WWI_SAFE_ZONE.minX, WWI_SAFE_ZONE.maxX - width);
  const safeY = clamp(y, WWI_SAFE_ZONE.minY, WWI_SAFE_ZONE.maxY - h);

  const titleStartY = 22 + titleWrap.fontSize * 0.92;
  const subStartY = titleStartY + (titleWrap.lines.length - 1) * titleLh + Math.round(titleWrap.fontSize * 0.65) + (subWrap ? subWrap.fontSize * 0.92 : 0);

  return (
    <g opacity={opacity} transform={`translate(${safeX} ${safeY})`} data-card={dataCard}>
      <rect
        x={0}
        y={0}
        width={width}
        height={h}
        rx={10}
        fill={bg}
        fillOpacity={fillOpacity}
        stroke={accent}
        strokeOpacity={0.62}
        strokeWidth={2.2}
      />
      <rect x={width - 11} y={11} width={4.5} height={h - 22} rx={2.2} fill={accent} />
      <RtlText
        text={title}
        x={width - padRight}
        y={titleStartY}
        maxWidth={maxTextW}
        fontSize={titleSize}
        lineHeight={titleLh}
        fill="#F4EAD8"
        fontWeight={700}
        align="right"
        maxLines={2}
      />
      {subtitle && subWrap ? (
        <RtlText
          text={subtitle}
          x={width - padRight}
          y={subStartY}
          maxWidth={maxTextW}
          fontSize={subtitleSize}
          lineHeight={subLh}
          fill="#C9BCAA"
          fontWeight={500}
          align="right"
          maxLines={2}
        />
      ) : null}
      {children}
    </g>
  );
};

/**
 * Clean, mobile-legible archival location/date card in Arabic.
 * Anchored in screen-space cinema safe zone using shared RTL text layout.
 */
export const LocationCard: React.FC<{
  title: string;
  subtitle?: string;
  x?: number;
  y?: number;
  opacity?: number;
  accent?: string;
}> = ({ title, subtitle, x = 80, y = 62, opacity = 1, accent = '#D99B52' }) => {
  if (opacity <= 0.01) return null;
  const longest = Math.max(title.length * 17, (subtitle?.length ?? 0) * 12.5);
  const w = clamp(Math.round(longest + 84), 340, 590);
  return (
    <RtlCard
      title={title}
      subtitle={subtitle}
      x={x}
      y={y}
      width={w}
      minHeight={subtitle ? 94 : 66}
      accent={accent}
      titleSize={28}
      subtitleSize={19}
      opacity={opacity}
      dataCard="location"
    />
  );
};

/**
 * Required small readable historical drama disclaimer card shown upon entering 1914 Beirut.
 */
export const HistoricalDramaBadge: React.FC<{ opacity?: number }> = ({ opacity = 1 }) => {
  if (opacity <= 0.01) return null;
  return (
    <g opacity={opacity} transform="translate(1310 62)" data-card="historical-drama-badge">
      <rect
        x={0}
        y={0}
        width={530}
        height={58}
        rx={8}
        fill="#121017"
        fillOpacity={0.88}
        stroke="#C8A26A"
        strokeOpacity={0.55}
        strokeWidth={1.8}
      />
      <RtlText
        text="دراما تاريخية | الشخصيات خيالية"
        x={265}
        y={38}
        maxWidth={490}
        fontSize={22}
        fontWeight={600}
        fill="#EADBC2"
        align="center"
        maxLines={1}
      />
    </g>
  );
};

/**
 * Screen-space Archival Map Header Cartouche.
 * Render OUTSIDE <Camera> so pans and zooms never push the title toward or off the frame edge.
 */
export const ArchivalMapHeader: React.FC<{
  title: string;
  yearLabel: string;
  x?: number;
  y?: number;
  width?: number;
  opacity?: number;
}> = ({ title, yearLabel, x = 1230, y = 62, width = 610, opacity = 1 }) => (
  <RtlCard
    title={title}
    subtitle={yearLabel}
    x={x}
    y={y}
    width={width}
    minHeight={96}
    accent="#C69A58"
    bg="#181413"
    fillOpacity={0.93}
    titleSize={28}
    subtitleSize={20}
    opacity={opacity}
    dataCard="map-header"
  />
);

/**
 * Exact world-space coordinates of the Beirut family table drawer brass knob
 * for deterministic hand-to-knob contact in W04 & W27.
 */
export const getBeirutDrawerKnobPos = (drawerOpen: number): { x: number; y: number } => {
  const dx = clamp(drawerOpen, 0, 1) * 58;
  return {
    x: 1105 - dx * 0.24,
    y: 716 + dx * 0.72,
  };
};

/**
 * Fixed-layout Beirut Family Home Set (1914 -> Famine -> 1918 Return).
 * Continuity guarantee:
 * - Arched Beirut window ALWAYS at x=290..590, y=130..530
 * - Maryam's wooden chair ALWAYS at x=440, y=640..845 beneath the window
 * - Family table + pull-out drawer ALWAYS at x=830..1380, y=664..845
 */
export const BeirutHomeSet: React.FC<{
  t: number;
  /** 0 = warm 1914 home, 0.5 = wartime scarcity, 1 = muted desaturated 1918 return */
  eraMute?: number;
  /** 0..1 table drawer slide extension */
  drawerOpen?: number;
  /** Whether the family brass heirloom lamp is still on the wall shelf (sold during famine) */
  hasHeirloomLamp?: boolean;
  /** 0..1 flour sack fullness in corner (shrinks during famine letters) */
  flourLevel?: number;
  /** Show subtle letter corner peeking from open drawer */
  letterInDrawer?: boolean;
}> = ({
  t,
  eraMute = 0.85,
  drawerOpen = 0,
  hasHeirloomLamp = false,
  flourLevel = 0.2,
  letterInDrawer = false,
}) => {
  const wallTop = eraMute > 0.6 ? '#2C282B' : '#3C2F26';
  const wallBot = eraMute > 0.6 ? '#201E22' : '#2C221B';
  const floorCol = eraMute > 0.6 ? '#282321' : '#3B2C20';
  const skyTop = eraMute > 0.6 ? '#7E8894' : '#D49E63';
  const skyBot = eraMute > 0.6 ? '#B6BCC2' : '#F3CFA0';
  const beamOpacity = eraMute > 0.6 ? 0.2 : 0.34;
  const dx = clamp(drawerOpen, 0, 1) * 58;
  const knob = getBeirutDrawerKnobPos(drawerOpen);

  return (
    <g data-set="beirut-home">
      <defs>
        <linearGradient id="wwiHomeWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={wallTop} />
          <stop offset="100%" stopColor={wallBot} />
        </linearGradient>
        <linearGradient id="wwiHomeSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
      </defs>

      {/* Plaster interior walls with subtle masonry wainscot */}
      <rect x={0} y={0} width={1920} height={820} fill="url(#wwiHomeWall)" />
      <rect x={0} y={640} width={1920} height={180} fill="#191619" opacity={0.45} />
      <line x1={0} y1={640} x2={1920} y2={640} stroke="#4C3E34" strokeWidth={3} opacity={0.5} />

      {/* Subtle Levantine framed wall tapestry & wooden coat peg on far left */}
      <g transform="translate(80 265)" opacity={eraMute > 0.6 ? 0.55 : 0.85}>
        <rect x={0} y={0} width={96} height={148} rx={4} fill="#3E2B26" stroke={INK} strokeWidth={3} />
        <rect x={12} y={14} width={72} height={120} fill="#5C3D34" stroke="#8C6A4A" strokeWidth={2} />
        <path d="M 48 32 L 70 74 L 48 116 L 26 74 Z" fill="#8E6846" opacity={0.7} />
      </g>

      {/* Subtle Beirut family portrait frame (center-left wall above table) */}
      <g transform="translate(885 245)" opacity={0.82}>
        <rect x={0} y={0} width={128} height={156} rx={4} fill="#463529" stroke={INK} strokeWidth={3.2} />
        <rect x={14} y={14} width={100} height={128} fill="#7A6D5E" />
        {/* Soft archival silhouette inside frame */}
        <circle cx={64} cy={58} r={18} fill="#3A312B" opacity={0.55} />
        <path d="M 38 124 Q 64 82 90 124 Z" fill="#3A312B" opacity={0.55} />
      </g>

      {/* Beirut limestone floor tiles */}
      <rect x={0} y={815} width={1920} height={265} fill={floorCol} />
      {[120, 360, 600, 840, 1080, 1320, 1560, 1800].map((gx) => (
        <line key={gx} x1={gx} y1={815} x2={gx - 110} y2={1080} stroke="#141114" strokeWidth={2.2} opacity={0.35} />
      ))}
      <line x1={0} y1={890} x2={1920} y2={890} stroke="#141114" strokeWidth={2} opacity={0.32} />
      <line x1={0} y1={975} x2={1920} y2={975} stroke="#141114" strokeWidth={2} opacity={0.28} />

      {/* Woven Levant floor rug beneath family table */}
      <g transform="translate(765 836)" opacity={eraMute > 0.6 ? 0.52 : 0.78}>
        <polygon points="40,0 640,0 695,54 -15,54" fill="#4C2E2B" stroke={INK} strokeWidth={2.5} />
        <polygon points="72,10 608,10 648,44 32,44" fill="none" stroke="#9E774D" strokeWidth={2.5} strokeDasharray="10 6" />
      </g>

      {/* FIXED ARCHED BEIRUT WINDOW (left-center) */}
      <g data-landmark="beirut-window">
        <path
          d="M 290 530 L 290 250 Q 290 130 440 130 Q 590 130 590 250 L 590 530 Z"
          fill="url(#wwiHomeSky)"
          stroke={INK}
          strokeWidth={5}
        />
        {/* Distant Beirut red-tiled roofs & Mediterranean horizon through window */}
        <path d="M 295 450 L 365 405 L 435 450 Z" fill="#6F4C3E" opacity={0.68} />
        <rect x={305} y={450} width={120} height={75} fill="#8C7B6B" opacity={0.65} />
        <path d="M 445 465 L 515 420 L 585 465 Z" fill="#654538" opacity={0.65} />
        <rect x={455} y={465} width={125} height={60} fill="#7E6E60" opacity={0.65} />
        {/* Wooden window mullions */}
        <line x1={440} y1={132} x2={440} y2={530} stroke="#3B2D24" strokeWidth={9} />
        <line x1={290} y1={350} x2={590} y2={350} stroke="#3B2D24" strokeWidth={9} />
        <rect x={274} y={525} width={332} height={24} rx={4} fill="#4A3A2E" stroke={INK} strokeWidth={3.5} />
        {/* Clay herb pot on windowsill (thriving in 1914, dry stalks in famine/1918) */}
        <g transform="translate(532 524)">
          <path d="M -18 0 L -14 -24 L 14 -24 L 18 0 Z" fill="#7D4C36" stroke={INK} strokeWidth={2.5} />
          <path
            d="M 0 -24 Q -10 -42 -16 -48 M 0 -24 Q 4 -44 12 -50 M 0 -24 Q 14 -36 18 -38"
            fill="none"
            stroke={eraMute > 0.6 ? '#6E6556' : '#5E7C4E'}
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
        {/* Wooden shutters flanking window with iron strap hinges */}
        <rect x={218} y={225} width={68} height={302} rx={3} fill="#362A22" stroke={INK} strokeWidth={3.5} />
        <rect x={594} y={225} width={68} height={302} rx={3} fill="#362A22" stroke={INK} strokeWidth={3.5} />
        <line x1={270} y1={270} x2={290} y2={270} stroke="#232024" strokeWidth={5} />
        <line x1={270} y1={470} x2={290} y2={470} stroke="#232024" strokeWidth={5} />
        <line x1={590} y1={270} x2={610} y2={270} stroke="#232024" strokeWidth={5} />
        <line x1={590} y1={470} x2={610} y2={470} stroke="#232024" strokeWidth={5} />
      </g>

      {/* Soft feathered daylight shaft from window onto Maryam's chair & floor */}
      <Cone d="M 300 220 L 585 220 L 920 900 L 180 900 Z" o={beamOpacity} />
      <LightPool x={500} y={860} rx={290} ry={65} o={eraMute > 0.6 ? 0.25 : 0.48} />
      <Dust t={t} seed={1914} x0={240} y0={220} w={540} h={580} n={18} o={eraMute > 0.6 ? 0.28 : 0.48} color="#F2DFC0" />

      {/* FIXED MARYAM'S WOODEN CHAIR BY THE WINDOW (x=440) */}
      <g data-landmark="maryam-chair" transform="translate(440 0)">
        <ellipse cx={0} cy={846} rx={72} ry={14} fill="#000" opacity={0.35} />
        {/* Backrest spindles */}
        <rect x={-52} y={610} width={12} height={232} rx={3} fill="#5C412D" stroke={INK} strokeWidth={3} />
        <rect x={40} y={610} width={12} height={232} rx={3} fill="#5C412D" stroke={INK} strokeWidth={3} />
        <rect x={-52} y={614} width={104} height={22} rx={4} fill="#6F4F38" stroke={INK} strokeWidth={3} />
        <rect x={-42} y={654} width={84} height={14} rx={3} fill="#664832" stroke={INK} strokeWidth={2.5} />
        {/* Seat & front legs */}
        <rect x={-60} y={718} width={120} height={18} rx={4} fill="#7B583E" stroke={INK} strokeWidth={3.2} />
        <rect x={-48} y={736} width={11} height={106} rx={2} fill="#553B28" stroke={INK} strokeWidth={3} />
        <rect x={37} y={736} width={11} height={106} rx={2} fill="#553B28" stroke={INK} strokeWidth={3} />
      </g>

      {/* Wall shelf (shows heirloom brass lamp in 1914; empty dust mark + shifted saucer after sold in famine!) */}
      <g transform="translate(1480 340)" data-prop="wall-shelf">
        {/* Carved wooden brackets */}
        <path d="M -92 18 L -92 48 L -64 18 Z" fill="#3B2B1F" stroke={INK} strokeWidth={2.5} />
        <path d="M 92 18 L 92 48 L 64 18 Z" fill="#3B2B1F" stroke={INK} strokeWidth={2.5} />
        <rect x={-124} y={0} width={248} height={18} rx={3} fill="#4B3829" stroke={INK} strokeWidth={3} />
        {/* Small copper tea glass on left end of shelf */}
        <rect x={-96} y={-28} width={22} height={26} rx={2} fill="#9C7A54" stroke={INK} strokeWidth={2.4} />
        {hasHeirloomLamp ? (
          <g data-motif="brass-lamp" transform="translate(-14 -4)">
            <ellipse cx={0} cy={0} rx={26} ry={8} fill="#C69546" stroke={INK} strokeWidth={2.8} />
            <path d="M -15 0 L -9 -46 L 9 -46 L 15 0 Z" fill="#D4A657" stroke={INK} strokeWidth={2.8} />
            <circle cx={0} cy={-58} r={14} fill="#F2D8A2" opacity={0.8} stroke={INK} strokeWidth={2.2} />
          </g>
        ) : (
          /* Distinct pale dust outline & shifted brass base saucer where Mother sold the heirloom lamp */
          <g data-motif="brass-lamp-missing" transform="translate(-14 -2)">
            <ellipse cx={0} cy={0} rx={26} ry={5.5} fill="#EAE0CE" opacity={0.22} stroke="#CFC4B2" strokeWidth={1.2} strokeDasharray="5 4" />
          </g>
        )}
        {/* Ceramic water pitcher & stacked plates on right */}
        <path d="M 52 -2 Q 42 -30 56 -52 L 72 -52 Q 86 -30 76 -2 Z" fill="#7D6250" stroke={INK} strokeWidth={2.6} />
        <path d="M 76 -40 Q 92 -34 78 -16" fill="none" stroke="#7D6250" strokeWidth={4} />
      </g>

      {/* Flour sack in right corner (visibly full in 1914 vs limp/tiny in famine & 1918) */}
      {flourLevel > 0.02 ? (
        <g data-prop="flour-sack" transform={`translate(1640 835) scale(${0.5 + flourLevel * 0.58})`}>
          <ellipse cx={0} cy={0} rx={52} ry={12} fill="#000" opacity={0.32} />
          <path
            d={
              flourLevel > 0.35
                ? 'M -40 -4 Q -50 -70 -16 -96 L 16 -96 Q 50 -70 40 -4 Z'
                : 'M -34 -4 Q -32 -42 -12 -58 L 12 -58 Q 32 -42 34 -4 Z'
            }
            fill="#C7B698"
            stroke={INK}
            strokeWidth={3.2}
          />
          <path
            d={flourLevel > 0.35 ? 'M -18 -96 L -26 -112 L 26 -112 L 18 -96 Z' : 'M -14 -58 L -22 -72 L 22 -72 L 14 -58 Z'}
            fill="#B8A586"
            stroke={INK}
            strokeWidth={2.8}
          />
          <line
            x1={-16}
            y1={flourLevel > 0.35 ? -96 : -58}
            x2={16}
            y2={flourLevel > 0.35 ? -96 : -58}
            stroke="#7A5236"
            strokeWidth={4}
          />
          {/* Small wooden flour scoop resting against sack */}
          {flourLevel > 0.35 ? (
            <g transform="translate(-52 -8) rotate(-25)">
              <rect x={-10} y={-22} width={20} height={24} rx={4} fill="#8C6843" stroke={INK} strokeWidth={2.2} />
              <rect x={-3} y={0} width={6} height={18} rx={2} fill="#725233" stroke={INK} strokeWidth={2} />
            </g>
          ) : null}
        </g>
      ) : null}

      {/* Wooden Entry Door on far right */}
      <g transform="translate(1740 245)">
        <rect x={0} y={0} width={160} height={572} fill="#36271E" stroke={INK} strokeWidth={4.5} />
        <rect x={18} y={24} width={124} height={225} fill="#2B1F17" stroke="#4D392C" strokeWidth={2.5} />
        <rect x={18} y={278} width={124} height={265} fill="#2B1F17" stroke="#4D392C" strokeWidth={2.5} />
        <circle cx={26} cy={312} r={8} fill="#B88B49" stroke={INK} strokeWidth={2.2} />
      </g>

      {/* FIXED FAMILY TABLE & PULL-OUT DRAWER (x=824..1386) */}
      <g data-landmark="family-table">
        <ellipse cx={1105} cy={854} rx={295} ry={22} fill="#000" opacity={0.38} />
        {/* Table legs */}
        <rect x={855} y={692} width={22} height={158} fill="#4D3626" stroke={INK} strokeWidth={3.4} />
        <rect x={1335} y={692} width={22} height={158} fill="#4D3626" stroke={INK} strokeWidth={3.4} />
        {/* Apron frame */}
        <rect x={852} y={688} width={506} height={54} fill="#5C412E" stroke={INK} strokeWidth={3.5} />
        {/* Sliding wooden drawer (exact knob coordinates match getBeirutDrawerKnobPos) */}
        <g data-landmark="table-drawer">
          {dx > 3 ? (
            <path
              d={`M 1018 696 L 1192 696 L ${1192 - dx * 0.24} ${696 + dx * 0.72} L ${1018 - dx * 0.24} ${696 + dx * 0.72} Z`}
              fill="#261A14"
              stroke={INK}
              strokeWidth={2.6}
            />
          ) : null}
          {letterInDrawer && dx > 10 ? (
            <rect
              x={1055 - dx * 0.14}
              y={696 + dx * 0.22}
              width={92}
              height={26}
              rx={2}
              fill="#EFE1C2"
              stroke={INK}
              strokeWidth={2.2}
              transform={`rotate(-4 ${1100 - dx * 0.14} ${709 + dx * 0.22})`}
            />
          ) : null}
          <rect
            x={1016 - dx * 0.24}
            y={696 + dx * 0.72}
            width={178}
            height={40}
            rx={3}
            fill="#6E4E37"
            stroke={INK}
            strokeWidth={3}
          />
          <circle cx={knob.x} cy={knob.y} r={7.5} fill="#C69850" stroke={INK} strokeWidth={2.4} />
        </g>
        {/* Tabletop surface + subtle domestic cloth runner & clay cup on far-left corner */}
        <rect x={824} y={664} width={562} height={28} rx={5} fill="#7E5B40" stroke={INK} strokeWidth={4} />
        <rect x={854} y={664} width={92} height={10} rx={2} fill="#9C8469" opacity={0.75} />
        <path d="M 884 664 L 888 640 L 912 640 L 916 664 Z" fill="#8B735E" stroke={INK} strokeWidth={2.4} />
      </g>
    </g>
  );
};

/**
 * Beirut Printshop Set (1914 warm golden amber vs 1939 mature muted slate-amber).
 * Enriched with lead-type trays, stacked paper reams, wall shelves with ink tins & brayers,
 * hanging proof sheets, and visible bakery bread shelf across the street!
 */
export const BeirutPrintshopSet: React.FC<{
  t: number;
  era: '1914' | '1939';
  bakerOpen?: boolean;
  /** Number of visible loaves on the baker's window shelf (0..5) */
  bakerBreadCount?: number;
}> = ({ t, era, bakerOpen = true, bakerBreadCount }) => {
  const is1914 = era === '1914';
  const wallBg = is1914 ? '#352820' : '#26242A';
  const skyTop = is1914 ? '#D69952' : '#7C8794';
  const skyBot = is1914 ? '#F2D29B' : '#B7BDC4';
  const steamRise = (t * 28) % 60;
  const loaves = bakerBreadCount ?? (bakerOpen ? 5 : 0);

  return (
    <g data-set={`beirut-printshop-${era}`}>
      <defs>
        <linearGradient id={`wwiPrintSky${era}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={1920} height={830} fill={wallBg} />
      <rect x={0} y={825} width={1920} height={255} fill={is1914 ? '#2B201A' : '#1E1D21'} />

      {/* Multi-tier printshop wall shelves (ink tins, rollers, spare type cases, bound newsprint) */}
      <g transform="translate(520 220)" data-prop="printshop-shelves">
        {/* Top shelf */}
        <rect x={0} y={0} width={610} height={16} rx={3} fill="#4B3728" stroke={INK} strokeWidth={3} />
        {/* Ink tins */}
        {[34, 82, 130].map((ix, idx) => (
          <g key={ix} transform={`translate(${ix} -44)`}>
            <rect x={0} y={0} width={36} height={44} rx={3} fill={idx === 1 ? '#5E342D' : '#272930'} stroke={INK} strokeWidth={2.4} />
            <rect x={5} y={12} width={26} height={16} fill="#D9CCB0" opacity={0.78} />
          </g>
        ))}
        {/* Standing wooden type galleys */}
        {[220, 255, 290, 325].map((gx) => (
          <rect key={gx} x={gx} y={-64} width={24} height={64} rx={2} fill="#5C4430" stroke={INK} strokeWidth={2.4} />
        ))}
        {/* Bound archive ledgers */}
        {[405, 434, 464, 494, 526].map((bx, i) => (
          <rect
            key={bx}
            x={bx}
            y={-58 + (i % 2) * 6}
            width={24}
            height={58 - (i % 2) * 6}
            rx={2}
            fill={i % 2 === 0 ? '#4B3A2E' : '#39414A'}
            stroke={INK}
            strokeWidth={2.2}
          />
        ))}

        {/* Second shelf with spare lead-type trays & paper reams */}
        <rect x={0} y={132} width={610} height={16} rx={3} fill="#4B3728" stroke={INK} strokeWidth={3} />
        {/* Stacked paper reams */}
        <rect x={28} y={88} width={142} height={44} rx={2} fill="#DFD1B4" stroke={INK} strokeWidth={2.5} />
        <line x1={28} y1={103} x2={170} y2={103} stroke="#8B7D65" strokeWidth={2} />
        <line x1={28} y1={118} x2={170} y2={118} stroke="#8B7D65" strokeWidth={2} />
        {/* Spare compartmentalized lead-type box */}
        <rect x={210} y={96} width={186} height={36} rx={3} fill="#5E4430" stroke={INK} strokeWidth={2.6} />
        {[0, 1, 2, 3, 4].map((ci) => (
          <rect key={ci} x={220 + ci * 34} y={102} width={26} height={22} fill="#79808E" stroke={INK} strokeWidth={1.6} />
        ))}
        {/* Ink brayer roller */}
        <g transform="translate(465 112)">
          <rect x={-36} y={-10} width={72} height={22} rx={6} fill="#25272E" stroke={INK} strokeWidth={2.5} />
          <line x1={36} y1={1} x2={68} y2={1} stroke="#7A5B3E" strokeWidth={7} strokeLinecap="round" />
        </g>

        {/* Twine line with hanging freshly printed proof sheets */}
        <path d="M 10 218 Q 305 246 600 214" fill="none" stroke="#8C7B65" strokeWidth={2.2} />
        {[95, 275, 455].map((px, pi) => {
          const sway = Math.sin(t * 1.4 + pi * 1.8) * 1.6;
          return (
            <g key={px} transform={`translate(${px} 228) rotate(${sway})`}>
              <rect x={-42} y={0} width={84} height={106} rx={2} fill="#EAE0C8" stroke={INK} strokeWidth={2.2} />
              <line x1={-30} y1={22} x2={30} y2={22} stroke="#423930" strokeWidth={3.5} />
              <line x1={-30} y1={42} x2={26} y2={42} stroke="#6A5D4D" strokeWidth={2.2} />
              <line x1={-30} y1={58} x2={28} y2={58} stroke="#6A5D4D" strokeWidth={2.2} />
              <line x1={-30} y1={74} x2={16} y2={74} stroke="#6A5D4D" strokeWidth={2.2} />
            </g>
          );
        })}
      </g>

      {/* Arched street window looking directly across to the Beirut Baker's shop */}
      <g transform="translate(1285 155)" data-prop="baker-window">
        <path
          d="M 0 430 L 0 120 Q 0 0 265 0 Q 530 0 530 120 L 530 430 Z"
          fill={`url(#wwiPrintSky${era})`}
          stroke={INK}
          strokeWidth={5}
        />
        {/* Street stone building across the lane (The Baker's Shop) */}
        <rect x={35} y={175} width={460} height={252} fill={is1914 ? '#A88E6D' : '#857E74'} stroke={INK} strokeWidth={3} />
        {/* Arabic shop sign */}
        <rect x={145} y={196} width={240} height={46} rx={4} fill="#36271C" stroke={INK} strokeWidth={2.5} />
        <RtlText
          text="مخبز الحي"
          x={265}
          y={227}
          maxWidth={210}
          fontSize={24}
          fontWeight={700}
          fill="#EFE0C2"
          align="center"
          maxLines={1}
        />
        {/* Bakery doorway (open warm glow + bread shelf vs shuttered) */}
        {bakerOpen ? (
          <g>
            <rect x={185} y={260} width={160} height={167} rx={6} fill="#3C2314" stroke={INK} strokeWidth={3} />
            <ellipse cx={265} cy={334} rx={52} ry={34} fill="#E68A3E" opacity={0.42} />
            {/* Wooden bakery display shelf with visible loaves */}
            <rect x={196} y={372} width={138} height={10} fill="#6E4E34" stroke={INK} strokeWidth={2} />
            {Array.from({ length: clamp(loaves, 0, 5) }).map((_, li) => (
              <ellipse
                key={li}
                cx={212 + li * 26}
                cy={366}
                rx={12}
                ry={7}
                fill="#D4954D"
                stroke={INK}
                strokeWidth={2}
              />
            ))}
            {/* Warm bread steam curling out */}
            {[0, 1, 2].map((i) => (
              <path
                key={i}
                d={`M ${235 + i * 28} ${330 - ((steamRise + i * 20) % 60)} Q ${247 + i * 28} ${312 - ((steamRise + i * 20) % 60)} ${235 + i * 28} ${296 - ((steamRise + i * 20) % 60)}`}
                fill="none"
                stroke="#FFF0D4"
                strokeWidth={3.5}
                strokeLinecap="round"
                opacity={loaves > 0 ? 0.45 : 0.14}
              />
            ))}
          </g>
        ) : (
          <g>
            <rect x={185} y={260} width={160} height={167} fill="#46372C" stroke={INK} strokeWidth={3} />
            <line x1={185} y1={315} x2={345} y2={315} stroke={INK} strokeWidth={3} />
            <line x1={185} y1={370} x2={345} y2={370} stroke={INK} strokeWidth={3} />
            {/* Wooden lock bar across shuttered doors */}
            <rect x={176} y={336} width={178} height={14} rx={2} fill="#31241B" stroke={INK} strokeWidth={2.4} />
          </g>
        )}
        {/* Window mullions */}
        <line x1={265} y1={4} x2={265} y2={430} stroke="#36281F" strokeWidth={8} />
        <line x1={0} y1={265} x2={530} y2={265} stroke="#36281F" strokeWidth={8} />
      </g>

      {/* Soft daylight cone from printshop window */}
      <Cone d="M 1300 260 L 1800 260 L 1550 920 L 920 920 Z" o={is1914 ? 0.3 : 0.2} />
      <LightPool x={1150} y={870} rx={320} ry={62} o={is1914 ? 0.42 : 0.24} />

      {/* Hanging warm printshop brass lamp */}
      <line x1={680} y1={0} x2={680} y2={160} stroke="#1B191E" strokeWidth={4} />
      <path d="M 635 160 Q 680 132 725 160 Z" fill="#3B423D" stroke={INK} strokeWidth={3.2} />
      <Glow x={680} y={175} r={150} kind="warm" o={is1914 ? 0.55 : 0.38} />
      <Cone d="M 635 160 L 725 160 L 960 850 L 420 850 Z" o={is1914 ? 0.25 : 0.16} />

      {/* Cast-iron hand printing press (left) */}
      <g transform="translate(80 355)">
        <rect x={20} y={240} width={320} height={240} rx={8} fill="#24262E" stroke={INK} strokeWidth={4.5} />
        <rect x={45} y={120} width={270} height={130} rx={6} fill="#31343F" stroke={INK} strokeWidth={4} />
        <circle cx={340} cy={290} r={88} fill="none" stroke="#3F4452" strokeWidth={18} />
        <circle cx={340} cy={290} r={88} fill="none" stroke={INK} strokeWidth={4} />
        <line x1={260} y1={290} x2={420} y2={290} stroke="#3F4452" strokeWidth={10} />
        <line x1={340} y1={210} x2={340} y2={370} stroke="#3F4452" strokeWidth={10} />
        {/* Fresh printed paper sheets stacked on press bed */}
        <rect x={85} y={222} width={180} height={18} fill="#ECE0C8" stroke={INK} strokeWidth={2.5} />
      </g>

      {/* Wooden lead-type typesetting table (center) with stacked paper reams underneath */}
      <g transform="translate(520 655)">
        {/* Lower shelf paper reams */}
        <rect x={75} y={118} width={160} height={54} rx={3} fill="#DED0B4" stroke={INK} strokeWidth={2.8} />
        <line x1={75} y1={136} x2={235} y2={136} stroke="#8B7D65" strokeWidth={2} />
        <line x1={75} y1={154} x2={235} y2={154} stroke="#8B7D65" strokeWidth={2} />
        <rect x={265} y={132} width={140} height={40} rx={3} fill="#D5C7AA" stroke={INK} strokeWidth={2.8} />

        <rect x={0} y={0} width={540} height={32} rx={4} fill="#6E4E35" stroke={INK} strokeWidth={4} />
        <rect x={28} y={32} width={22} height={155} fill="#4E3624" stroke={INK} strokeWidth={3.5} />
        <rect x={490} y={32} width={22} height={155} fill="#4E3624" stroke={INK} strokeWidth={3.5} />
        {/* Slanted lead-type compartment tray + composing stick */}
        <rect x={44} y={-28} width={272} height={30} rx={3} fill="#593F2B" stroke={INK} strokeWidth={3} />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect key={i} x={56 + i * 32} y={-23} width={23} height={18} fill="#7B8291" stroke={INK} strokeWidth={1.6} />
        ))}
        {/* Small black ink jar + stacked newsprint */}
        <rect x={328} y={-28} width={24} height={28} rx={3} fill="#25272F" stroke={INK} strokeWidth={2.2} />
        <rect x={364} y={-24} width={150} height={24} rx={2} fill="#EFE3CA" stroke={INK} strokeWidth={2.5} />
        <line x1={364} y1={-12} x2={514} y2={-12} stroke="#8C7E66" strokeWidth={1.8} />
      </g>

      <Dust t={t} seed={is1914 ? 1914 : 1939} x0={420} y0={180} w={980} h={580} n={20} o={0.34} color="#F2DAB0" />
    </g>
  );
};

/**
 * Sinai / Palestine / Gaza Earthy Frontline Set (strictly distinct from Beirut stone & European mud).
 */
export const DesertFrontSet: React.FC<{
  t: number;
  mode: 'nightCamp' | 'sinaiDay' | 'gazaAutumn';
}> = ({ t, mode }) => {
  const isNight = mode === 'nightCamp';
  const isGaza = mode === 'gazaAutumn';
  const skyTop = isNight ? '#12131E' : isGaza ? '#6C645A' : '#8E836D';
  const skyBot = isNight ? '#262535' : isGaza ? '#B8A68E' : '#DFC79E';
  const groundCol = isNight ? '#332C24' : isGaza ? '#7D6A54' : '#A98E67';
  const ridgeCol = isNight ? '#231F1D' : isGaza ? '#635342' : '#8A7355';

  return (
    <g data-set={`desert-front-${mode}`}>
      <defs>
        <linearGradient id={`wwiDesertSky${mode}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={1920} height={680} fill={`url(#wwiDesertSky${mode})`} />

      {/* Distant desert hills & dry ridges */}
      <path d="M 0 680 L 0 560 Q 320 490 660 545 Q 1080 480 1460 535 Q 1720 500 1920 540 L 1920 680 Z" fill={ridgeCol} />
      <rect x={0} y={660} width={1920} height={420} fill={groundCol} />

      {/* Dry ground texture ridges */}
      <path d="M 0 740 Q 480 722 960 742 Q 1440 760 1920 735" fill="none" stroke="#4D3E2E" strokeWidth={3} opacity={0.35} />
      <path d="M 0 855 Q 600 872 1280 848 Q 1620 838 1920 858" fill="none" stroke="#4D3E2E" strokeWidth={3} opacity={0.3} />

      {/* Ottoman canvas ridge tents (camp/sinai) or low earthen parapet (Gaza) */}
      {!isGaza ? (
        <g opacity={isNight ? 0.85 : 0.92}>
          <path d="M 150 675 L 310 470 L 470 675 Z" fill="#8B7C62" stroke={INK} strokeWidth={4} />
          <path d="M 310 470 L 345 675 L 275 675 Z" fill="#2A231C" />
          <path d="M 1360 670 L 1540 495 L 1720 670 Z" fill="#7D6F57" stroke={INK} strokeWidth={3.5} />
          {isNight ? (
            <>
              <Glow x={960} y={695} r={240} kind="warm" o={0.58} />
              <LightPool x={960} y={845} rx={320} ry={66} o={0.48} />
            </>
          ) : null}
        </g>
      ) : (
        /* Gaza earthen sandbag ridge & hazy dust veil (dignified, non-graphic) */
        <g>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <ellipse
              key={i}
              cx={140 + i * 280}
              cy={672 + (i % 2) * 8}
              rx={110}
              ry={26}
              fill="#6A5A47"
              stroke={INK}
              strokeWidth={3}
            />
          ))}
          <rect x={0} y={0} width={1920} height={1080} fill="#B8A387" opacity={0.14} />
        </g>
      )}

      <Dust
        t={t}
        seed={isGaza ? 1917 : 1915}
        x0={0}
        y0={340}
        w={1920}
        h={560}
        n={isGaza ? 42 : 24}
        o={isGaza ? 0.44 : 0.25}
        color={isNight ? '#F7D29B' : '#DEC8A4'}
      />
    </g>
  );
};

/**
 * Western Front Mud Trench Cross-Section (Europe 1914-1918, clearly distinct from desert front).
 */
export const WesternTrenchSet: React.FC<{ t: number }> = ({ t }) => {
  const rainShift = (t * 240) % 120;
  return (
    <g data-set="western-trench">
      <rect x={0} y={0} width={1920} height={420} fill="#3E444A" />
      <rect x={0} y={240} width={1920} height={180} fill="#50565C" opacity={0.6} />

      {/* No-Man's-Land mud horizon & barbed wire stakes */}
      <path d="M 0 420 Q 380 398 780 416 Q 1340 432 1920 404 L 1920 560 L 0 560 Z" fill="#3A342E" stroke={INK} strokeWidth={4} />
      {[210, 460, 740, 1080, 1380, 1690].map((bx) => (
        <g key={bx} transform={`translate(${bx} 375)`}>
          <line x1={0} y1={0} x2={-8} y2={48} stroke="#1B191C" strokeWidth={4} />
          <line x1={-16} y1={12} x2={18} y2={28} stroke="#1B191C" strokeWidth={2.5} />
        </g>
      ))}
      <path d="M 190 392 Q 460 408 740 390 Q 1080 406 1690 388" fill="none" stroke="#1E1D22" strokeWidth={2.2} strokeDasharray="8 6" />

      {/* Deep cross-section wet mud trench interior */}
      <rect x={0} y={540} width={1920} height={540} fill="#25211D" />
      {/* Timber revetment beams along trench wall */}
      {[120, 320, 520, 720, 920, 1120, 1320, 1520, 1720].map((tx) => (
        <rect key={tx} x={tx} y={540} width={28} height={330} fill="#3F352C" stroke={INK} strokeWidth={3} />
      ))}
      <rect x={0} y={536} width={1920} height={26} fill="#4B4036" stroke={INK} strokeWidth={3.5} />
      {/* Wooden duckboards above muddy standing water */}
      <rect x={0} y={860} width={1920} height={220} fill="#1E1B19" />
      <rect x={0} y={848} width={1920} height={22} fill="#4F4236" stroke={INK} strokeWidth={3} />

      {/* Diagonal cold rain streaks */}
      <g opacity={0.28} stroke="#C8D2DC" strokeWidth={1.6}>
        {Array.from({ length: 26 }).map((_, i) => {
          const rx = ((i * 83 + rainShift * 1.6) % 1980) - 30;
          const ry = (i * 47 + rainShift * 2.2) % 440;
          return <line key={i} x1={rx} y1={ry} x2={rx - 14} y2={ry + 36} />;
        })}
      </g>
    </g>
  );
};

/**
 * WWI Field Hospital Ward Set — BACK LAYER (rendered behind Yusuf & Doctor).
 * Pair with `<FieldHospitalBedFront />` AFTER `<Actor>` so Yusuf sits/lies genuinely
 * inside the bed layers (behind blanket & front iron rail, in front of pillow & back frame).
 */
export const FieldHospitalSet: React.FC<{
  t: number;
  /** 0..1 gentle mattress depression when Yusuf sits/reclines */
  bedSag?: number;
  /** Show Yusuf's wooden crutch leaning neatly against the bedside table */
  crutchOnStand?: boolean;
}> = ({ t, bedSag = 0, crutchOnStand = false }) => {
  const sag = clamp(bedSag, 0, 1) * 7;
  return (
    <g data-set="field-hospital">
      <rect x={0} y={0} width={1920} height={820} fill="#36383B" />
      <rect x={0} y={620} width={1920} height={200} fill="#2B2D30" />
      <rect x={0} y={815} width={1920} height={265} fill="#242528" />

      {/* Tall pale hospital ward windows */}
      {[200, 1380].map((wx) => (
        <g key={wx} transform={`translate(${wx} 120)`}>
          <rect x={0} y={0} width={300} height={410} rx={6} fill="#AEB6BD" stroke={INK} strokeWidth={4} />
          <line x1={150} y1={0} x2={150} y2={410} stroke="#4C5055" strokeWidth={6} />
          <line x1={0} y1={205} x2={300} y2={205} stroke="#4C5055" strokeWidth={6} />
        </g>
      ))}
      <Cone d="M 205 140 L 495 140 L 760 880 L 130 880 Z" o={0.18} />
      <LightPool x={460} y={860} rx={260} ry={58} o={0.22} />

      {/* Wall medical supply cabinet & enamel chart board (background center-right) */}
      <g transform="translate(880 265)" opacity={0.88} data-prop="hospital-wall-cabinet">
        <rect x={0} y={0} width={220} height={195} rx={6} fill="#464A4F" stroke={INK} strokeWidth={3.5} />
        <rect x={14} y={14} width={90} height={167} rx={3} fill="#545A60" stroke={INK} strokeWidth={2.2} />
        <rect x={116} y={14} width={90} height={167} rx={3} fill="#545A60" stroke={INK} strokeWidth={2.2} />
        {/* Subtle muted medical cross emblem */}
        <rect x={54} y={76} width={10} height={36} fill="#A35852" opacity={0.68} />
        <rect x={41} y={89} width={36} height={10} fill="#A35852" opacity={0.68} />
        {/* Bottles visible on lower cabinet ledge */}
        <rect x={136} y={122} width={18} height={42} rx={3} fill="#6E4C36" stroke={INK} strokeWidth={2} />
        <rect x={164} y={132} width={20} height={32} rx={3} fill="#9BA8B4" stroke={INK} strokeWidth={2} />
      </g>

      {/* Standing iron IV / medical infusion stand behind bed headboard */}
      <g transform="translate(466 435)" data-prop="hospital-iv-stand">
        <line x1={0} y1={0} x2={0} y2={395} stroke="#525860" strokeWidth={7} strokeLinecap="round" />
        <line x1={-32} y1={395} x2={32} y2={395} stroke="#525860" strokeWidth={7} strokeLinecap="round" />
        <path d="M 0 0 L 28 0 Q 38 0 38 14" fill="none" stroke="#525860" strokeWidth={5} />
        <rect x={24} y={18} width={28} height={54} rx={8} fill="#7B8E9C" fillOpacity={0.6} stroke={INK} strokeWidth={2.4} />
        <rect x={28} y={42} width={20} height={26} rx={4} fill="#D4C7B2" opacity={0.7} />
      </g>

      {/* Iron hospital cot — BACK LAYER (headboard, back bars, mattress, pillow, hanging chart) */}
      <g transform="translate(520 638)" data-layer="hospital-bed-back">
        <ellipse cx={230} cy={198} rx={245} ry={18} fill="#000" opacity={0.34} />
        {/* Back iron headboard & vertical spindles */}
        <rect x={0} y={-52} width={16} height={240} rx={4} fill="#5C6269" stroke={INK} strokeWidth={3.2} />
        <rect x={12} y={-36} width={434} height={12} rx={3} fill="#51575E" stroke={INK} strokeWidth={2.5} />
        {[85, 165, 245, 325, 395].map((bx) => (
          <rect key={bx} x={bx} y={-24} width={7} height={92} fill="#4A5057" stroke={INK} strokeWidth={1.8} />
        ))}
        {/* Clinical chart clipped to headboard */}
        <g transform="translate(-14 -24)">
          <rect x={0} y={0} width={34} height={46} rx={3} fill="#DED5C2" stroke={INK} strokeWidth={2.2} />
          <line x1={6} y1={14} x2={28} y2={14} stroke="#5A5349" strokeWidth={2} />
          <line x1={6} y1={24} x2={24} y2={24} stroke="#5A5349" strokeWidth={2} />
          <line x1={6} y1={34} x2={26} y2={34} stroke="#5A5349" strokeWidth={2} />
        </g>
        {/* Back leg on footboard side */}
        <rect x={440} y={0} width={16} height={188} rx={4} fill="#50565D" stroke={INK} strokeWidth={3} />
        {/* Crisp mattress base (top surface at world y = 638 + 64 = 702) */}
        <path
          d={`M 14 64 Q 228 ${64 + sag} 442 64 L 442 128 L 14 128 Z`}
          fill="#D9D2C4"
          stroke={INK}
          strokeWidth={3.5}
        />
        {/* Fitted cream sheet fold */}
        <path
          d={`M 14 96 Q 228 ${96 + sag * 0.6} 442 96 L 442 132 L 14 132 Z`}
          fill="#C2BAA9"
          stroke={INK}
          strokeWidth={2.6}
        />
        {/* Plump hospital pillow at headboard (world cx = 590, cy = 690) */}
        <ellipse cx={72} cy={52 + sag * 0.4} rx={56} ry={24} fill="#EAE4D7" stroke={INK} strokeWidth={3.2} />
        <path d={`M 32 ${54 + sag * 0.4} Q 72 ${62 + sag * 0.4} 112 ${52 + sag * 0.4}`} fill="none" stroke="#B7AFA0" strokeWidth={2.2} />
      </g>

      {/* Enriched Bedside Wooden Table (water pitcher, tin cup, amber medicine bottles, rolled bandage) */}
      <g transform="translate(1010 672)" data-prop="hospital-bedside-table">
        <ellipse cx={64} cy={156} rx={72} ry={12} fill="#000" opacity={0.32} />
        <rect x={0} y={0} width={128} height={154} rx={4} fill="#57473A" stroke={INK} strokeWidth={3.5} />
        <rect x={12} y={16} width={104} height={38} rx={2} fill="#46382D" stroke={INK} strokeWidth={2} />
        <circle cx={64} cy={35} r={4.5} fill="#B38D58" stroke={INK} strokeWidth={1.6} />
        {/* Lower cubby with folded linen cloth & kidney tray */}
        <rect x={14} y={70} width={100} height={64} rx={2} fill="#342920" stroke={INK} strokeWidth={2} />
        <rect x={22} y={108} width={66} height={20} rx={3} fill="#CFC8B8" stroke={INK} strokeWidth={2} />
        {/* Ceramic water pitcher on tabletop left */}
        <path d="M 16 0 Q 10 -24 20 -42 L 36 -42 Q 46 -24 40 0 Z" fill="#C7C1B2" stroke={INK} strokeWidth={2.4} />
        <path d="M 40 -32 Q 52 -26 42 -12" fill="none" stroke="#C7C1B2" strokeWidth={3.5} />
        {/* Tin water cup */}
        <rect x={54} y={-22} width={18} height={22} rx={2} fill="#9BA4AD" stroke={INK} strokeWidth={2} />
        {/* Amber medicine bottle & rolled cotton bandage */}
        <rect x={80} y={-34} width={16} height={34} rx={3} fill="#7B4C2B" stroke={INK} strokeWidth={2} />
        <rect x={84} y={-40} width={8} height={7} rx={1} fill="#D5CBB8" stroke={INK} strokeWidth={1.6} />
        <circle cx={110} cy={-10} r={10} fill="#E5DFD2" stroke={INK} strokeWidth={2} />
        <circle cx={110} cy={-10} r={4} fill="none" stroke="#B0A89B" strokeWidth={1.5} />
        {/* Wooden crutch resting neatly against table edge after Yusuf sits down */}
        {crutchOnStand ? (
          <g transform="translate(-14 -4) rotate(-8)">
            <rect x={-16} y={-4} width={32} height={9} rx={4} fill="#6E4E34" stroke={INK} strokeWidth={2.8} />
            <line x1={0} y1={5} x2={-10} y2={160} stroke={INK} strokeWidth={11} strokeLinecap="round" />
            <line x1={0} y1={5} x2={-10} y2={160} stroke="#8B6443" strokeWidth={6} strokeLinecap="round" />
          </g>
        ) : null}
      </g>

      <Dust t={t} seed={1918} x0={180} y0={160} w={1560} h={620} n={16} o={0.2} color="#E6E4DC" />
    </g>
  );
};

/**
 * WWI Field Hospital Bed — FRONT LAYER (draped wool blanket + front iron rail/footboard).
 * Render AFTER Yusuf `<Actor>` so his legs & lower body sit cleanly behind the blanket & rail
 * with zero iron-frame clipping!
 */
export const FieldHospitalBedFront: React.FC<{
  /** 0 = blanket folded neatly at foot of bed; 1 = draped over Yusuf's legs/waist */
  blanketCover?: number;
}> = ({ blanketCover = 0 }) => {
  const cov = clamp(blanketCover, 0, 1);
  const blanketLeft = lerp(806, 650, easeInOut(cov));
  const blanketTop = lerp(708, 686, easeInOut(cov));
  return (
    <g data-layer="hospital-bed-front" pointerEvents="none">
      {/* Folded / draped wool hospital blanket over lower bed */}
      {cov > 0.04 ? (
        <g opacity={clamp(cov * 2.2, 0, 1)}>
          <path
            d={`M ${blanketLeft} ${blanketTop} Q ${(blanketLeft + 958) / 2} ${blanketTop - 16} 958 ${blanketTop + 8} L 958 768 L ${blanketLeft} 768 Z`}
            fill="#6D7268"
            stroke={INK}
            strokeWidth={3.4}
          />
          {/* Turned-back cream top sheet hem */}
          <path
            d={`M ${blanketLeft} ${blanketTop} L ${blanketLeft + 26} ${blanketTop - 2} L ${blanketLeft + 26} 768 L ${blanketLeft} 768 Z`}
            fill="#DCD5C5"
            stroke={INK}
            strokeWidth={2.6}
          />
          {/* Soft fabric drape fold lines */}
          <path
            d={`M ${blanketLeft + 64} ${blanketTop + 26} Q ${blanketLeft + 130} ${blanketTop + 42} ${blanketLeft + 200} ${blanketTop + 24}`}
            fill="none"
            stroke="#545950"
            strokeWidth={2.6}
          />
        </g>
      ) : null}

      {/* Front lower iron bed frame rail & footboard post */}
      <g transform="translate(520 638)">
        <rect x={8} y={128} width={442} height={15} rx={4} fill="#5C6269" stroke={INK} strokeWidth={3} />
        <rect x={442} y={48} width={16} height={144} rx={4} fill="#626971" stroke={INK} strokeWidth={3.2} />
        <circle cx={450} cy={46} r={9} fill="#767D86" stroke={INK} strokeWidth={2.6} />
      </g>
    </g>
  );
};

/**
 * Archival Documentary Historical Map Canvas (authentic period-accurate borders & clean Arabic labels).
 * Pass `hideHeader` when wrapping inside `<Camera>` and render `<ArchivalMapHeader>` outside `<Camera>`
 * so camera moves never clip the title cartouche!
 */
export const ArchivalMapFrame: React.FC<{
  title: string;
  yearLabel: string;
  hideHeader?: boolean;
  children: React.ReactNode;
}> = ({ title, yearLabel, hideHeader = false, children }) => (
  <g data-set="archival-map">
    {/* Dark studio desk beneath parchment map */}
    <rect x={0} y={0} width={1920} height={1080} fill="#141112" />
    {/* Vintage parchment sheet */}
    <rect x={86} y={64} width={1748} height={952} rx={10} fill="#E4D4B5" stroke="#3B2E22" strokeWidth={6} />
    <rect x={106} y={84} width={1708} height={912} rx={4} fill="none" stroke="#8C7454" strokeWidth={2.2} />
    {/* Subtle lat/lon cartographic grid */}
    {[340, 620, 900, 1180, 1460].map((gx) => (
      <line key={gx} x1={gx} y1={84} x2={gx} y2={996} stroke="#9E8664" strokeWidth={1.2} opacity={0.28} />
    ))}
    {[260, 440, 620, 800].map((gy) => (
      <line key={gy} x1={106} y1={gy} x2={1814} y2={gy} stroke="#9E8664" strokeWidth={1.2} opacity={0.28} />
    ))}

    {children}

    {/* Cartographic title cartouche (fixed RTL anchoring!) */}
    {!hideHeader ? (
      <ArchivalMapHeader title={title} yearLabel={yearLabel} x={1180} y={102} width={610} />
    ) : null}
  </g>
);

/** Animated curved map arrow with progressive stroke draw */
export const MapArrow: React.FC<{
  d: string;
  progress: number;
  color?: string;
  width?: number;
  dashed?: boolean;
}> = ({ d, progress, color = '#A63329', width = 7, dashed = false }) => {
  const p = clamp(progress, 0, 1);
  if (p <= 0.01) return null;
  const dash = 900;
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dashed ? '14 10' : dash}
      strokeDashoffset={dashed ? 0 : lerp(dash, 0, easeInOut(p))}
      opacity={dashed ? easeInOut(p) : 1}
    />
  );
};
