import React from 'react';
import { clamp, rnd } from '../anim';
import { Dust, Glow, LightVeil } from '../light';
import { NOIR } from '../room';

/**
 * Narrow Underground Concrete Stairwell beneath Maintenance Door 6.
 * Follows AmberFrame's continuous sawtooth stair geometry rule.
 */
export const UndergroundStairwell: React.FC<{
  id: string;
  t: number;
  vibe?: number;
  children?: React.ReactNode;
}> = ({ id, t, vibe = 0.4, children }) => {
  const vx = Math.sin(t * 48) * 3.5 * vibe;
  const vy = Math.cos(t * 53) * 2.5 * vibe;

  // Continuous sawtooth steps descending left -> right
  let stepD = 'M -100 320 L 260 320';
  for (let i = 0; i < 9; i++) {
    const x0 = 260 + i * 150;
    const y0 = 320 + i * 74;
    stepD += ` L ${x0} ${y0 + 74} L ${x0 + 150} ${y0 + 74}`;
  }
  stepD += ' L 2100 1160 L -100 1160 Z';

  return (
    <g transform={`translate(${vx} ${vy})`}>
      <rect x={-100} y={-100} width={2120} height={1280} fill="#181622" />
      <rect x={-100} y={-100} width={2120} height={1280} fill="#000" filter="url(#afWallTex)" />

      {/* Upper Maintenance Door 6 silhouette glowing faintly */}
      <rect x={40} y={90} width={130} height={230} fill="#0F141F" stroke={NOIR.ink} strokeWidth={5} />
      <rect x={54} y={102} width={102} height={206} fill="#3B82F6" opacity={0.14} />

      {/* Industrial conduit pipes along concrete wall */}
      <line x1={-40} y1={140} x2={1960} y2={880} stroke="#2E2D3D" strokeWidth={18} />
      <line x1={-40} y1={174} x2={1960} y2={914} stroke="#232230" strokeWidth={11} />

      {/* Bare hanging amber tungsten bulbs */}
      {[460, 1080, 1620].map((bx, i) => {
        const by = 175 + i * 215;
        const sway = Math.sin(t * 3.2 + i) * 4 * (0.4 + vibe);
        return (
          <g key={bx} transform={`translate(${bx} ${by - 120}) rotate(${sway})`}>
            <line x1={0} y1={0} x2={0} y2={110} stroke={NOIR.ink} strokeWidth={3.5} />
            <circle cx={0} cy={120} r={11} fill="#FFE2A8" />
            <Glow x={0} y={120} r={210} kind="warm" o={0.38} />
          </g>
        );
      })}

      {/* Continuous concrete stair mass + stringer */}
      <path d={stepD} fill="#2A2635" stroke={NOIR.ink} strokeWidth={5} />
      <path d="M 220 380 L 1660 1090" stroke="#1E1B28" strokeWidth={24} />

      {children}

      {/* Near iron handrail */}
      <line x1={210} y1={185} x2={1760} y2={950} stroke="#14131C" strokeWidth={14} strokeLinecap="round" />

      <LightVeil
        id={id}
        o={0.44}
        lights={[
          [460, 210, 320],
          [1080, 440, 340],
          [1620, 660, 360],
        ]}
      />
      <Dust t={t} seed={71} x0={200} y0={100} w={1520} h={840} n={32} o={0.5} />
    </g>
  );
};

/**
 * The Underground 10-Monitor Temporal Vault & Thick Observation Glass Partition.
 */
export const TemporalVaultSet: React.FC<{
  id: string;
  t: number;
  lightsOut?: boolean;
  screensCracked?: boolean;
  showBlueprint?: boolean;
  countdownSec?: number;
  highlightWorld?: 0 | 1 | 2 | 3; // 0 = all 10 monitors, 1..3 = tragic 3-world reveal
  intercomActive?: boolean;
  blueWave?: number; // 0..1 wave swallowing older self
  olderChildren?: React.ReactNode; // Rendered BEHIND thick glass!
  children?: React.ReactNode; // Rendered IN FRONT of glass!
}> = ({
  id,
  t,
  lightsOut = false,
  screensCracked = false,
  showBlueprint = false,
  countdownSec = 42,
  highlightWorld = 0,
  intercomActive = false,
  blueWave = 0,
  olderChildren,
  children,
}) => {
  const emergencyPulse = lightsOut ? 0.55 + 0.45 * Math.sin(t * 7.5) : 0;

  return (
    <g>
      <rect x={-120} y={-80} width={2160} height={1240} fill={lightsOut ? '#0B0912' : '#191724'} />

      {/* Back chamber behind thick observation glass (Older Tariq's side!) */}
      <rect x={920} y={140} width={860} height={630} fill="#141926" stroke={NOIR.ink} strokeWidth={5} />
      {/* Iron Dead-Man's Key Console on Older Tariq's side */}
      <g transform="translate(1545 555)">
        <rect x={-64} y={-90} width={128} height={240} rx={8} fill="#252938" stroke={NOIR.ink} strokeWidth={4} />
        <circle cx={0} cy={-26} r={24} fill="#121622" stroke="#5EA9E6" strokeWidth={3} />
        {/* Iron key inserted */}
        <rect x={-6} y={-44} width={12} height={36} rx={3} fill="#C2CAD8" stroke={NOIR.ink} strokeWidth={2} />
      </g>

      {/* Older Tariq standing behind reinforced glass */}
      {olderChildren}

      {/* Blue wave engulfing Older Tariq's chamber at end of Act 4 */}
      {blueWave > 0.02 ? (
        <rect
          x={920}
          y={140}
          width={860}
          height={630}
          fill="#3B9BFF"
          opacity={clamp(blueWave * 0.82)}
        />
      ) : null}

      {/* Thick Reinforced Observation Glass Partition */}
      <g>
        <rect x={920} y={140} width={860} height={630} fill="#6CA9D9" opacity={0.11} stroke="#364257" strokeWidth={14} />
        {/* Glass reflection streaks */}
        <path d="M 960 154 L 1110 154 L 960 440 Z" fill="#FFFFFF" opacity={0.06} />
        <path d="M 1520 154 L 1610 154 L 1380 755 L 1290 755 Z" fill="#FFFFFF" opacity={0.04} />
        {/* Pass-through slot for Access Card at bottom of glass */}
        <rect x={1230} y={736} width={220} height={30} rx={6} fill="#0D0F18" stroke="#4D576E" strokeWidth={3} />
      </g>

      {/* Holographic / Etched Blueprint on Observation Glass */}
      {showBlueprint ? (
        <g transform="translate(960 200)" opacity={0.92}>
          <rect x={0} y={0} width={780} height={340} rx={10} fill="#0B192C" fillOpacity={0.76} stroke="#60B5FF" strokeWidth={3} />
          {/* Track + sealed tunnel schematic */}
          <line x1={60} y1={170} x2={520} y2={170} stroke="#F5A64A" strokeWidth={6} />
          <path d="M 360 170 L 530 110" stroke="#FF5454" strokeWidth={5} strokeDasharray="10 8" />
          <rect x={530} y={84} width={160} height={52} rx={6} fill="#3E151B" stroke="#FF5454" strokeWidth={3} />
          <text x={610} y={118} textAnchor="middle" fill="#FECACA" fontSize={20} fontWeight={700} className="font-ar">
            نفق مسكر
          </text>
          {/* Side A Control Room Brake */}
          <circle cx={190} cy={170} r={22} fill="#F5A64A" opacity={0.28} stroke="#F5A64A" strokeWidth={3} />
          <text x={190} y={225} textAnchor="middle" fill="#FDE68A" fontSize={22} fontWeight={700} className="font-ar">
            ١. ذراع الطوارئ
          </text>
          {/* Side B Blue Rift Key */}
          <circle cx={610} cy={245} r={28} fill="#3B9BFF" opacity={0.32} stroke="#7DD3FC" strokeWidth={3} />
          <text x={610} y={304} textAnchor="middle" fill="#BAE6FD" fontSize={22} fontWeight={700} className="font-ar">
            ٢. قفل الشق بالمفتاح
          </text>
          {/* Sync arrow */}
          <path d="M 230 218 Q 410 265 568 245" fill="none" stroke="#93C5FD" strokeWidth={3} strokeDasharray="8 6" />
        </g>
      ) : null}

      {/* LEFT BANK OF 10 CRT MONITORS */}
      <g transform="translate(76 175)">
        <rect x={-18} y={-20} width={780} height={470} rx={12} fill="#14141F" stroke={NOIR.ink} strokeWidth={6} />
        {Array.from({ length: 10 }).map((_, idx) => {
          const col = idx % 5;
          const row = Math.floor(idx / 5);
          const mx = col * 150;
          const my = row * 218;
          const isLit = highlightWorld === 0 || (highlightWorld === 1 && idx === 0) || (highlightWorld === 2 && idx === 1) || (highlightWorld === 3 && idx === 2);
          const mode = idx % 3; // 0: Sara safe/train fire, 1: Blue rift, 2: Tariq pounding / void
          return (
            <g key={idx} transform={`translate(${mx} ${my})`}>
              <rect x={0} y={0} width={136} height={192} rx={8} fill="#0D0F18" stroke="#2D3244" strokeWidth={3} />
              <rect
                x={10}
                y={12}
                width={116}
                height={146}
                rx={4}
                fill={!isLit ? '#07080D' : mode === 0 ? '#2A1818' : mode === 1 ? '#0E1F38' : '#1E1B2B'}
              />
              {isLit ? (
                <g>
                  {mode === 0 ? (
                    /* Burning train or Sara safe */
                    <>
                      <rect x={20} y={96} width={96} height={30} rx={4} fill="#363B4D" />
                      <circle cx={88} cy={84} r={26} fill="url(#afFire)" opacity={0.85} />
                    </>
                  ) : mode === 1 ? (
                    /* Blue rift swallowing station */
                    <>
                      <circle cx={68} cy={82} r={34} fill="url(#afBlue)" opacity={0.85} />
                      <path d="M 66 42 L 76 80 L 62 126" stroke="#E0F2FE" strokeWidth={3} fill="none" />
                    </>
                  ) : (
                    /* Tariq at door or Tariq+Sara vanishing */
                    <>
                      <circle cx={54} cy={78} r={14} fill="#F3E9DB" opacity={highlightWorld === 3 ? clamp(1 - (t % 3) / 2.2) : 0.9} />
                      <circle cx={84} cy={80} r={12} fill="#357D78" opacity={highlightWorld === 3 ? clamp(1 - (t % 3) / 2.2) : 0.9} />
                    </>
                  )}
                  {/* Screen cracks during collapse */}
                  {screensCracked ? (
                    <path
                      d={`M 16 ${24 + rnd(idx, 1) * 40} L 68 82 L 122 ${45 + rnd(idx, 2) * 80} M 68 82 L 42 152`}
                      stroke="#E2E8F0"
                      strokeWidth={2.5}
                      fill="none"
                    />
                  ) : null}
                </g>
              ) : null}
              <circle cx={114} cy={174} r={4} fill={isLit ? (lightsOut ? '#EF4444' : '#3FD68B') : '#292935'} />
            </g>
          );
        })}
      </g>

      {/* Old Wall Intercom Speaker */}
      <g transform="translate(866 260)">
        <rect x={-36} y={-48} width={72} height={96} rx={8} fill="#2A2B36" stroke={NOIR.ink} strokeWidth={4} />
        {[-24, -12, 0, 12, 24].map((y) => (
          <line key={y} x1={-22} y1={y} x2={22} y2={y} stroke="#11121A" strokeWidth={4} strokeLinecap="round" />
        ))}
        {intercomActive ? (
          <g stroke={NOIR.amber} strokeWidth={3} fill="none" opacity={0.6 + 0.4 * Math.sin(t * 22)}>
            <path d="M -46 -18 Q -60 0 -46 18" />
            <path d="M -56 -28 Q -74 0 -56 28" />
          </g>
        ) : null}
      </g>

      {/* Digital LED Countdown above door */}
      <g transform="translate(1350 74)">
        <rect x={-110} y={-34} width={220} height={66} rx={8} fill="#0D0A10" stroke={NOIR.ink} strokeWidth={4} />
        <text
          x={0}
          y={14}
          textAnchor="middle"
          fill={lightsOut ? '#FF4D4D' : '#F5A64A'}
          fontSize={38}
          fontWeight={700}
          className="font-mono-tab"
        >
          {`00:${String(Math.max(0, Math.floor(countdownSec))).padStart(2, '0')}`}
        </text>
      </g>

      {/* Vault Concrete Floor */}
      <polygon points="-100,770 2020,770 2120,1150 -200,1150" fill="#1C1924" stroke={NOIR.ink} strokeWidth={4} />

      {/* Foreground actors (Tariq, Grey Coat Man, Briefcase) */}
      {children}

      {/* Emergency red strobe when lights cut out */}
      {lightsOut ? (
        <rect x={0} y={0} width={1920} height={1080} fill="#B91C1C" opacity={0.14 * emergencyPulse} />
      ) : null}

      <LightVeil
        id={id}
        o={lightsOut ? 0.56 : 0.36}
        lights={[
          [460, 400, 440],
          [1350, 460, 460],
          [960, 740, 420],
        ]}
      />
      <Dust t={t} seed={83} x0={140} y0={160} w={1640} h={640} n={24} o={0.38} color={lightsOut ? '#FCA5A5' : '#FFE0AA'} />
    </g>
  );
};
