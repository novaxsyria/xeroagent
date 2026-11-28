import React from 'react';
import { clamp, lerp, rnd } from '../anim';
import { NOIR } from '../room';

/** Large analog railway station clock with exact hour/minute/second control (supports freeze & backward ticks). */
export const StationClock: React.FC<{
  x: number;
  y: number;
  r?: number;
  hours: number;
  minutes: number;
  seconds: number;
  glow?: boolean;
}> = ({ x, y, r = 64, hours, minutes, seconds, glow = true }) => {
  const secAng = (seconds / 60) * 360;
  const minAng = ((minutes + seconds / 60) / 60) * 360;
  const hrAng = (((hours % 12) + minutes / 60) / 12) * 360;
  return (
    <g transform={`translate(${x} ${y})`}>
      {glow ? <circle r={r * 1.45} fill="url(#afWarm)" opacity={0.28} /> : null}
      <circle r={r + 7} fill="#16131E" stroke={NOIR.ink} strokeWidth={4} />
      <circle r={r} fill="#EFE6D5" stroke="#2D2635" strokeWidth={4} />
      <circle r={r - 4} fill="none" stroke="#C5B49A" strokeWidth={1.5} />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const inner = i % 3 === 0 ? r * 0.72 : r * 0.82;
        const outer = r * 0.91;
        return (
          <line
            key={i}
            x1={Math.sin(a) * inner}
            y1={-Math.cos(a) * inner}
            x2={Math.sin(a) * outer}
            y2={-Math.cos(a) * outer}
            stroke="#1B1824"
            strokeWidth={i % 3 === 0 ? Math.max(3, r * 0.06) : Math.max(1.8, r * 0.032)}
            strokeLinecap="round"
          />
        );
      })}
      {/* Hour hand */}
      <line
        x1={0}
        y1={r * 0.1}
        x2={0}
        y2={-r * 0.48}
        stroke="#15131C"
        strokeWidth={Math.max(4, r * 0.085)}
        strokeLinecap="round"
        transform={`rotate(${hrAng})`}
      />
      {/* Minute hand */}
      <line
        x1={0}
        y1={r * 0.12}
        x2={0}
        y2={-r * 0.72}
        stroke="#15131C"
        strokeWidth={Math.max(3, r * 0.058)}
        strokeLinecap="round"
        transform={`rotate(${minAng})`}
      />
      {/* Red railway second hand */}
      <g transform={`rotate(${secAng})`}>
        <line x1={0} y1={r * 0.22} x2={0} y2={-r * 0.78} stroke={NOIR.crimson} strokeWidth={Math.max(2, r * 0.036)} strokeLinecap="round" />
        <circle cx={0} cy={-r * 0.62} r={Math.max(3, r * 0.065)} fill={NOIR.crimson} />
      </g>
      <circle r={Math.max(3.5, r * 0.07)} fill="#15131C" />
    </g>
  );
};

/** Close-up Matte Black Watch on protagonist's wrist (or child's hand). */
export const BlackWatchMacro: React.FC<{
  cx?: number;
  cy?: number;
  scale?: number;
  label: string;
  sublabel?: string;
  pulseT: number;
  buttonPressed?: number; // 0..1
  screenOn?: boolean;
  glitch?: number; // 0..1
  accentColor?: string;
  skinColor?: string;
}> = ({
  cx = 960,
  cy = 540,
  scale = 1,
  label,
  sublabel,
  pulseT,
  buttonPressed = 0,
  screenOn = true,
  glitch = 0,
  accentColor = '#F5A64A',
  skinColor = '#F3E9DB',
}) => {
  // Heartbeat double-pulse
  const beatPhase = (pulseT * 1.35) % 1;
  const heartbeat =
    beatPhase < 0.14
      ? Math.sin((beatPhase / 0.14) * Math.PI)
      : beatPhase > 0.2 && beatPhase < 0.34
        ? 0.7 * Math.sin(((beatPhase - 0.2) / 0.14) * Math.PI)
        : 0;
  const gx = glitch > 0 ? Math.sin(pulseT * 73) * 10 * glitch : 0;

  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      {/* Forearm & dark hoodie cuff entering from left */}
      <path
        d="M -980 -120 L -330 -145 L -310 155 L -980 140 Z"
        fill="#2B2838"
        stroke={NOIR.ink}
        strokeWidth={8}
      />
      <path
        d="M -330 -145 L -300 -142 L -285 152 L -310 155 Z"
        fill="#1E1C28"
        stroke={NOIR.ink}
        strokeWidth={6}
      />
      {/* Wrist skin */}
      <path
        d="M -305 -125 L 340 -115 Q 430 -110 470 -50 L 490 95 Q 440 135 320 135 L -290 135 Z"
        fill={skinColor}
        stroke={NOIR.ink}
        strokeWidth={8}
      />
      <path
        d="M -290 65 L 360 72 Q 440 72 475 40 L 485 95 Q 440 135 320 135 L -290 135 Z"
        fill="#DCCBB4"
        opacity={0.7}
      />

      {/* Matte black watch strap wrapping wrist */}
      <rect x={-120} y={-155} width={240} height={315} rx={26} fill="#14141B" stroke={NOIR.ink} strokeWidth={7} />
      <rect x={-96} y={-155} width={192} height={315} rx={12} fill="#1B1B24" />
      {/* Strap grooves */}
      {[-125, -95, 95, 125].map((y) => (
        <line key={y} x1={-84} y1={y} x2={84} y2={y} stroke="#0C0C12" strokeWidth={5} strokeLinecap="round" />
      ))}

      {/* Watch housing */}
      <rect x={-178} y={-196} width={356} height={392} rx={52} fill="#121218" stroke="#08080C" strokeWidth={10} />
      <rect x={-162} y={-180} width={324} height={360} rx={40} fill="#1B1B25" stroke="#2D2D3D" strokeWidth={3} />
      {/* Side crown */}
      <rect x={176} y={-44} width={22} height={88} rx={7} fill="#252532" stroke="#08080C" strokeWidth={5} />

      {/* Glass display screen */}
      <rect x={-140} y={-156} width={280} height={212} rx={22} fill={screenOn ? '#090A10' : '#0D0D12'} stroke="#050508" strokeWidth={5} />

      {screenOn ? (
        <g transform={`translate(${gx} 0)`}>
          {/* Subtle screen glow */}
          <rect x={-136} y={-152} width={272} height={204} rx={18} fill={accentColor} opacity={0.07} />
          {/* Scanlines */}
          {Array.from({ length: 12 }).map((_, i) => (
            <line
              key={i}
              x1={-132}
              y1={-140 + i * 16}
              x2={132}
              y2={-140 + i * 16}
              stroke="#FFFFFF"
              strokeWidth={1}
              opacity={0.05}
            />
          ))}
          <text
            x={0}
            y={sublabel ? -52 : -36}
            textAnchor="middle"
            fill={accentColor}
            fontSize={label.length > 14 ? 32 : 42}
            fontWeight={800}
            className="font-ar"
            direction="rtl"
          >
            {label}
          </text>
          {sublabel ? (
            <text
              x={0}
              y={12}
              textAnchor="middle"
              fill="#D6CFC2"
              fontSize={22}
              fontWeight={600}
              className="font-mono-tab"
              opacity={0.82}
            >
              {sublabel}
            </text>
          ) : null}
          {glitch > 0.1 ? (
            <g opacity={0.7 * glitch}>
              <rect x={-120} y={-90} width={240} height={8} fill="#4DA6FF" />
              <rect x={-90} y={-20} width={180} height={5} fill="#FF5454" />
            </g>
          ) : null}
        </g>
      ) : (
        <path d="M -110 -120 L 90 -150 L 120 -60 Z" fill="#FFFFFF" opacity={0.04} />
      )}

      {/* Pulsing Red Heartbeat Button below screen */}
      <g transform={`translate(0 112) scale(${1 - buttonPressed * 0.1})`}>
        {screenOn ? (
          <circle
            r={44 + heartbeat * 16}
            fill="url(#afRed)"
            opacity={0.35 + heartbeat * 0.55}
            style={{ mixBlendMode: 'screen' }}
          />
        ) : null}
        <circle r={42} fill="#140D12" stroke="#08080C" strokeWidth={5} />
        <circle
          r={33}
          fill={screenOn ? '#D92626' : '#4E1D1F'}
          stroke="#0A0608"
          strokeWidth={4}
        />
        <circle
          cx={-8}
          cy={-10}
          r={11}
          fill="#FF8A80"
          opacity={screenOn ? 0.45 + heartbeat * 0.4 : 0.15}
        />
        {/* Tiny pulse ring */}
        {screenOn ? (
          <circle
            r={33 + heartbeat * 10}
            fill="none"
            stroke="#FF5454"
            strokeWidth={3}
            opacity={0.85 * (1 - heartbeat * 0.3)}
          />
        ) : null}
      </g>

      {/* Glass diagonal specular reflection */}
      <path d="M -134 -148 L -30 -148 L -134 -24 Z" fill="#FFFFFF" opacity={0.07} />
    </g>
  );
};

/** Close-up Smartphone Insert with Arabic RTL Message or Active Call. */
export const SmartphoneMacro: React.FC<{
  cx?: number;
  cy?: number;
  scale?: number;
  sender: string;
  message: string;
  timeText: string;
  buzzT?: number;
  mode?: 'sms' | 'call';
  danger?: boolean;
}> = ({
  cx = 960,
  cy = 540,
  scale = 1,
  sender,
  message,
  timeText,
  buzzT = 0,
  mode = 'sms',
  danger = false,
}) => {
  const bx = buzzT > 0 ? Math.sin(buzzT * 68) * 6 : 0;
  const by = buzzT > 0 ? Math.cos(buzzT * 54) * 3 : 0;
  const accent = danger ? NOIR.crimsonGlow : NOIR.amber;
  return (
    <g transform={`translate(${cx + bx} ${cy + by}) scale(${scale})`}>
      {/* Phone body */}
      <rect x={-195} y={-345} width={390} height={690} rx={44} fill="#101017" stroke="#050508" strokeWidth={9} />
      <rect x={-176} y={-324} width={352} height={648} rx={32} fill="#151724" stroke="#292D42" strokeWidth={3} />
      {/* Speaker notch */}
      <rect x={-48} y={-308} width={96} height={14} rx={7} fill="#090A0F" />
      {/* Status bar time */}
      <text x={0} y={-246} textAnchor="middle" fill="#F4ECDE" fontSize={44} fontWeight={700} className="font-mono-tab">
        {timeText}
      </text>

      {mode === 'sms' ? (
        <g transform="translate(0 -40)">
          <rect
            x={-152}
            y={-95}
            width={304}
            height={220}
            rx={22}
            fill="#1D2030"
            stroke={danger ? '#B91C1C' : '#3E3A52'}
            strokeWidth={3}
          />
          <text
            x={124}
            y={-42}
            textAnchor="end"
            fill={accent}
            fontSize={28}
            fontWeight={800}
            className="font-ar"
            direction="rtl"
          >
            {sender}
          </text>
          <line x1={-126} y1={-22} x2={126} y2={-22} stroke="#FFFFFF" opacity={0.12} strokeWidth={2} />
          {/* Multi-line Arabic SMS text */}
          {message.split('\n').map((line, i) => (
            <text
              key={i}
              x={124}
              y={22 + i * 38}
              textAnchor="end"
              fill="#F5EFE4"
              fontSize={25}
              fontWeight={600}
              className="font-ar"
              direction="rtl"
            >
              {line}
            </text>
          ))}
        </g>
      ) : (
        <g transform="translate(0 -10)">
          <circle r={66} fill="#253642" stroke={NOIR.ink} strokeWidth={5} />
          <text x={0} y={14} textAnchor="middle" fill="#F4ECDE" fontSize={36} fontWeight={800} className="font-ar">
            {sender}
          </text>
          {/* Audio waveform */}
          <g transform="translate(0 120)">
            {Array.from({ length: 11 }).map((_, i) => {
              const h = 14 + Math.abs(Math.sin(buzzT * 10 + i * 0.9)) * 42;
              return (
                <rect
                  key={i}
                  x={-110 + i * 22}
                  y={-h / 2}
                  width={10}
                  height={h}
                  rx={5}
                  fill={danger ? NOIR.crimsonGlow : NOIR.safeGreen}
                />
              );
            })}
          </g>
          <text x={0} y={208} textAnchor="middle" fill="#D4CCBE" fontSize={24} className="font-ar">
            {message}
          </text>
        </g>
      )}

      {/* Vibration arcs */}
      {buzzT > 0 ? (
        <g stroke={accent} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.75}>
          <path d="M -225 -90 Q -252 0 -225 90" />
          <path d="M 225 -90 Q 252 0 225 90" />
        </g>
      ) : null}
    </g>
  );
};

/**
 * Multi-car A6 Amber Noir Express Train.
 * Supports continuous horizontal movement (`x`), derailment buckling (`derail` 0..1),
 * optional Older Tariq visible in the last window, and spectral ghost-train mode (`ghost`).
 */
export const ExpressTrain: React.FC<{
  x: number;
  y?: number;
  scale?: number;
  derail?: number;
  ghost?: boolean;
  showOlderInLastCar?: boolean;
  showDeadInLastCar?: boolean;
  sparksT?: number;
  facing?: 1 | -1;
}> = ({
  x,
  y = 660,
  scale = 1,
  derail = 0,
  ghost = false,
  showOlderInLastCar = false,
  showDeadInLastCar = false,
  sparksT = 0,
  facing = 1,
}) => {
  const bodyFill = ghost ? '#22487A' : '#2E3240';
  const bodyShade = ghost ? '#152F54' : '#20232E';
  const stripe = ghost ? '#60B5FF' : '#C78A3B';
  const winFill = ghost ? '#9BD4FF' : '#F4C67A';
  const strokeC = ghost ? '#8DD0FF' : NOIR.ink;
  const op = ghost ? 0.62 : 1;

  const carW = 470;
  const carH = 195;

  const renderCar = (idx: number, offsetX: number, rotDeg: number, dy: number) => (
    <g key={idx} transform={`translate(${offsetX} ${dy}) rotate(${rotDeg})`}>
      {/* Shadow on track */}
      {!ghost ? (
        <ellipse cx={carW / 2} cy={carH + 16} rx={carW * 0.48} ry={14} fill="#000" opacity={0.45} />
      ) : null}
      {/* Bogies & wheels */}
      {[75, 130, carW - 130, carW - 75].map((wx) => (
        <circle key={wx} cx={wx} cy={carH + 4} r={18} fill="#171820" stroke={strokeC} strokeWidth={4} />
      ))}
      <rect x={48} y={carH - 12} width={carW - 96} height={18} rx={4} fill="#14151D" stroke={strokeC} strokeWidth={3} />
      {/* Car hull */}
      <path
        d={
          idx === 0
            ? `M 0 18 Q 0 0 20 0 L ${carW - 38} 0 Q ${carW} 2 ${carW + 18} 54 L ${carW + 24} ${carH - 12} Q ${carW + 24} ${carH} ${carW} ${carH} L 0 ${carH} Z`
            : `M 0 10 Q 0 0 14 0 L ${carW - 14} 0 Q ${carW} 0 ${carW} 10 L ${carW} ${carH} L 0 ${carH} Z`
        }
        fill={bodyFill}
        stroke={strokeC}
        strokeWidth={5}
      />
      {/* Lower shade */}
      <rect x={4} y={carH - 58} width={carW - 8} height={54} fill={bodyShade} opacity={0.65} />
      {/* Amber Noir livery stripe */}
      <rect x={4} y={118} width={idx === 0 ? carW + 14 : carW - 8} height={14} fill={stripe} />

      {/* Windows */}
      {[36, 152, 268].map((wx, wi) => (
        <g key={wx}>
          <rect
            x={wx}
            y={32}
            width={94}
            height={68}
            rx={9}
            fill={winFill}
            opacity={ghost ? 0.55 : 0.85}
            stroke={strokeC}
            strokeWidth={4}
          />
          {/* Silhouette passengers inside windows */}
          {idx === 2 && wi === 0 && showOlderInLastCar ? (
            <g transform={`translate(${wx + 47} 78)`}>
              {/* Older Tariq pressed against last car glass */}
              <circle cx={0} cy={-16} r={19} fill="#E6D8C5" stroke={NOIR.ink} strokeWidth={3} />
              <path d="M -22 4 Q 0 -4 22 4 L 26 22 L -26 22 Z" fill="#1D1C26" />
              <circle cx={-6} cy={-18} r={2.6} fill="#141522" />
              <circle cx={7} cy={-18} r={2.6} fill="#141522" />
              {/* Bloody palm print on glass */}
              <circle cx={26} cy={-6} r={9} fill="#9E1F28" opacity={0.85} />
            </g>
          ) : idx === 2 && wi === 0 && showDeadInLastCar ? (
            <g transform={`translate(${wx + 47} 82)`}>
              {/* Slumped dead Tariq + weeping Sara beside him */}
              <circle cx={-16} cy={-4} r={14} fill="#D9E8F5" stroke="#183254" strokeWidth={2.5} />
              <circle cx={18} cy={-10} r={14} fill="#C2DCF2" stroke="#183254" strokeWidth={2.5} />
            </g>
          ) : (
            <g opacity={ghost ? 0.7 : 0.45}>
              <circle cx={wx + 34 + (wi % 2) * 14} cy={66} r={13} fill="#1A1A26" />
              <path
                d={`M ${wx + 16 + (wi % 2) * 14} 100 Q ${wx + 34 + (wi % 2) * 14} 76 ${wx + 52 + (wi % 2) * 14} 100 Z`}
                fill="#1A1A26"
              />
            </g>
          )}
          {/* Window reflection */}
          <path d={`M ${wx + 8} 36 L ${wx + 32} 36 L ${wx + 10} 94 Z`} fill="#FFFFFF" opacity={0.18} />
        </g>
      ))}

      {/* Front nose windshield & headlamp on lead car */}
      {idx === 0 ? (
        <g>
          <path
            d={`M ${carW - 58} 24 L ${carW - 16} 24 L ${carW + 4} 84 L ${carW - 58} 84 Z`}
            fill={ghost ? '#B5E2FF' : '#263448'}
            stroke={strokeC}
            strokeWidth={4}
          />
          <circle cx={carW + 10} cy={148} r={12} fill={ghost ? '#D6F0FF' : '#FFF1C2'} />
          <path
            d={`M ${carW + 16} 140 L ${carW + 510} 52 L ${carW + 510} 252 L ${carW + 16} 158 Z`}
            fill={ghost ? 'url(#afBlue)' : 'url(#afWarm)'}
            opacity={ghost ? 0.24 : 0.3}
            filter="url(#afConeSoft)"
            style={{ mixBlendMode: 'screen' }}
          />
        </g>
      ) : null}
    </g>
  );

  const d0 = derail * -16;
  const d1 = derail * 11;
  const d2 = derail * -6;

  return (
    <g transform={`translate(${x} ${y}) scale(${facing * scale} ${scale})`} opacity={op}>
      {/* Car 2 (Last carriage — furthest left when moving left->right) */}
      {renderCar(2, -(carW + 14) * 2, d2, derail * -12)}
      {/* Car 1 (Middle carriage) */}
      {renderCar(1, -(carW + 14), d1, derail * -28)}
      {/* Car 0 (Lead locomotive — furthest right) */}
      {renderCar(0, 0, d0, derail * -44)}

      {/* Violent wheel sparks during derailment */}
      {derail > 0.05 && !ghost ? (
        <g>
          {Array.from({ length: 16 }).map((_, i) => {
            const p = ((sparksT * 3.8 + rnd(19, i)) % 1);
            const sx = 220 + rnd(7, i) * 260 - p * 180;
            const sy = carH - p * (60 + rnd(13, i) * 110);
            return (
              <line
                key={i}
                x1={sx}
                y1={sy}
                x2={sx + 18}
                y2={sy + 9}
                stroke={i % 2 === 0 ? '#FFE8A3' : '#FF8C3B'}
                strokeWidth={3.5}
                strokeLinecap="round"
                opacity={(1 - p) * clamp(derail * 2)}
              />
            );
          })}
        </g>
      ) : null}
    </g>
  );
};

/** Cobalt Blue Temporal Rift — jagged spatial tear with electric arcs. */
export const BlueRift: React.FC<{
  x: number;
  y: number;
  scale?: number;
  open?: number; // 0..1
  t: number;
  rotate?: number;
}> = ({ x, y, scale = 1, open = 1, t, rotate = 0 }) => {
  if (open <= 0.01) return null;
  const s = open * scale;
  const pulse = 1 + Math.sin(t * 9) * 0.04;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s * pulse})`}>
      <circle r={340} fill="url(#afBlue)" opacity={0.55 * open} style={{ mixBlendMode: 'screen' }} />
      {/* Outer fractured blue energy */}
      <path
        d="M -22 -270 L 38 -150 L 95 -90 L 62 18 L 112 128 L 18 275 L -44 156 L -102 72 L -56 -38 L -98 -164 Z"
        fill="#1E6BF0"
        opacity={0.78}
        stroke="#A9DEFF"
        strokeWidth={5}
      />
      {/* Inner blinding cobalt-white core */}
      <path
        d="M -8 -210 L 22 -108 L 54 -52 L 32 22 L 58 98 L 6 212 L -24 114 L -56 46 L -28 -32 L -46 -118 Z"
        fill="#D6F2FF"
        opacity={0.94}
      />
      {/* Crackling lightning branches */}
      {Array.from({ length: 8 }).map((_, i) => {
        const ang = (i / 8) * 360 + Math.sin(t * 7 + i * 2) * 12;
        const len = 130 + rnd(41, i) * 150;
        const midX = len * 0.5;
        const midY = (rnd(53, i) - 0.5) * 60;
        return (
          <path
            key={i}
            transform={`rotate(${ang})`}
            d={`M 0 0 L ${midX} ${midY} L ${len} ${(rnd(67, i) - 0.5) * 36}`}
            stroke={i % 2 === 0 ? '#E8F7FF' : '#5BB6FF'}
            strokeWidth={3.5}
            fill="none"
            strokeLinecap="round"
            opacity={0.72 + 0.25 * Math.sin(t * 16 + i)}
          />
        );
      })}
    </g>
  );
};

/** Airborne Shattered Glass & Fire Embers — freezes cleanly on a single frame when `t` freezes! */
export const ShatteredDebris: React.FC<{
  t: number;
  originX?: number;
  originY?: number;
  progress: number; // 0..1 explosion expansion
}> = ({ t, originX = 1480, originY = 580, progress }) => {
  if (progress <= 0.01) return null;
  return (
    <g>
      {Array.from({ length: 34 }).map((_, i) => {
        const ang = lerp(130, 245, rnd(11, i)) * (Math.PI / 180);
        const speed = 320 + rnd(17, i) * 980;
        const dist = speed * progress;
        const sx = originX + Math.cos(ang) * dist;
        const sy = originY + Math.sin(ang) * dist + progress * progress * 90;
        const sz = 10 + rnd(23, i) * 28;
        const rot = rnd(29, i) * 360 + t * (80 + rnd(31, i) * 140);
        const isGlass = i % 3 !== 0;
        return isGlass ? (
          <polygon
            key={i}
            transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${rot.toFixed(1)})`}
            points={`0,${-sz} ${sz * 0.7},${sz * 0.3} ${-sz * 0.6},${sz * 0.7}`}
            fill="#CFE6FA"
            fillOpacity={0.78}
            stroke="#141824"
            strokeWidth={2.5}
          />
        ) : (
          <circle
            key={i}
            cx={sx}
            cy={sy}
            r={3 + rnd(37, i) * 7}
            fill={i % 2 === 0 ? '#FFD27A' : '#FF5C2B'}
            opacity={0.92}
          />
        );
      })}
    </g>
  );
};

/** Silver Briefcase & Open Metallic Heart Temporal Core (+15 Years / 2041). */
export const SilverBriefcaseProp: React.FC<{
  x: number;
  y: number;
  scale?: number;
  glow?: number;
}> = ({ x, y, scale = 1, glow = 0.7 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    {glow > 0 ? <circle cx={0} cy={0} r={62} fill="url(#afBlue)" opacity={0.45 * glow} /> : null}
    <path d="M -18 -24 L -18 -34 Q 0 -38 18 -34 L 18 -24" fill="none" stroke="#9EA6B8" strokeWidth={5} />
    <rect x={-44} y={-24} width={88} height={58} rx={7} fill="#A9B2C2" stroke={NOIR.ink} strokeWidth={4} />
    <rect x={-38} y={-18} width={76} height={46} rx={4} fill="#8892A6" />
    {/* Glowing cobalt seam */}
    <line x1={-40} y1={5} x2={40} y2={5} stroke="#72CCFF" strokeWidth={4} opacity={glow} />
    <rect x={-26} y={-24} width={10} height={8} fill="#D9E0EC" stroke={NOIR.ink} strokeWidth={2} />
    <rect x={16} y={-24} width={10} height={8} fill="#D9E0EC" stroke={NOIR.ink} strokeWidth={2} />
  </g>
);

export const MetallicHeartCore: React.FC<{ cx?: number; cy?: number; scale?: number; t: number }> = ({
  cx = 960,
  cy = 560,
  scale = 1,
  t,
}) => {
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.5);
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      {/* Open silver case interior */}
      <rect x={-380} y={-240} width={760} height={480} rx={26} fill="#181A24" stroke="#9EA8BA" strokeWidth={10} />
      <rect x={-344} y={-204} width={688} height={408} rx={16} fill="#10121A" stroke="#2D3347" strokeWidth={4} />
      {/* Blue radial energy */}
      <circle r={240 + pulse * 30} fill="url(#afBlue)" opacity={0.55 + pulse * 0.25} style={{ mixBlendMode: 'screen' }} />
      {/* Conduits */}
      {[-180, -90, 90, 180].map((dx) => (
        <path
          key={dx}
          d={`M ${dx} 180 L ${dx * 0.45} 40`}
          stroke="#49536B"
          strokeWidth={12}
          strokeLinecap="round"
        />
      ))}
      {/* Sculpted Metallic Heart */}
      <g transform={`scale(${1 + pulse * 0.045})`}>
        <path
          d="M 0 112 C -125 32 -156 -68 -86 -122 C -38 -158 0 -106 0 -76 C 0 -106 38 -158 86 -122 C 156 -68 125 32 0 112 Z"
          fill="#515D78"
          stroke={NOIR.ink}
          strokeWidth={8}
        />
        <path
          d="M 0 88 C -94 24 -118 -54 -64 -94 C -30 -120 0 -80 0 -58 C 0 -80 30 -120 64 -94 C 118 -54 94 24 0 88 Z"
          fill="#222C42"
          stroke="#75C8FF"
          strokeWidth={4}
        />
        {/* Pulsing core crystal */}
        <polygon
          points="0,-54 44,-6 0,60 -44,-6"
          fill="#7AD0FF"
          stroke="#E5F7FF"
          strokeWidth={4}
          opacity={0.78 + pulse * 0.22}
        />
      </g>
      {/* Future timestamp plate (+15 years) */}
      <rect x={-176} y={-190} width={352} height={48} rx={8} fill="#090C14" stroke="#4DA6FF" strokeWidth={2.5} />
      <text x={0} y={-158} textAnchor="middle" fill="#9BD8FF" fontSize={26} fontWeight={700} className="font-mono-tab">
        2041 · +15 YEARS · CORE-04
      </text>
    </g>
  );
};
