import React from 'react';
import { clamp, lerp, rnd } from '../anim';
import { Dust, Glow, LightVeil } from '../light';
import { NOIR } from '../room';
import { BlueRift, ExpressTrain } from './stationProps';

export interface ControlRoomProps {
  id: string;
  t: number;
  /** Train radar progress 0..1 toward switch (0.92 = halted just before switch!) */
  radarTrainProgress: number;
  /** Alert status on big wall screen */
  screenAlert?: 'normal' | 'autoDisabled' | 'braking' | 'stopped';
  speedKmh?: number;
  /** Emergency lever box state */
  glassBroken?: boolean;
  leverPull?: number; // 0 = up, 1 = pulled all the way down
  signalGreen?: boolean;
  /** Climax blue temporal rift inside room */
  riftOpen?: number; // 0..1
  ghostTrainX?: number;
  showDeadInGhost?: boolean;
  /** Flying papers intensity driven by rift suction */
  papersFly?: number;
  children?: React.ReactNode;
}

/**
 * Station Control Room Set:
 * - Left/Center: Massive Wall Track Radar Monitor + Console Desk + Radio Handset
 * - Right Wall: Red Glass Emergency Brake Lever Box + Signal Lamp
 * - Center/Left Back: Observation glass & Climax Blue Rift tearing inside the room
 */
export const ControlRoomSet: React.FC<ControlRoomProps> = ({
  id,
  t,
  radarTrainProgress,
  screenAlert = 'normal',
  speedKmh = 92,
  glassBroken = false,
  leverPull = 0,
  signalGreen = false,
  riftOpen = 0,
  ghostTrainX,
  showDeadInGhost = false,
  papersFly = 0,
  children,
}) => {
  const trainDotX = lerp(280, 960, clamp(radarTrainProgress));
  const leverAngle = lerp(-42, 46, clamp(leverPull));

  return (
    <g>
      {/* Room shell */}
      <rect x={-200} y={-100} width={2320} height={1280} fill="#1C1A26" />
      {/* Back steel-paneled wall */}
      <rect x={0} y={80} width={1920} height={680} fill="#252333" />
      <rect x={0} y={80} width={1920} height={680} fill="#000" filter="url(#afWallTex)" />
      {/* Ceiling beam */}
      <rect x={0} y={0} width={1920} height={92} fill="#14121D" stroke={NOIR.ink} strokeWidth={4} />
      {/* Floor */}
      <polygon points="0,760 1920,760 2100,1150 -180,1150" fill="#1A1722" stroke={NOIR.ink} strokeWidth={4} />

      {/* Hanging control room amber industrial fixtures */}
      {[420, 1280].map((lx) => (
        <g key={lx}>
          <rect x={lx - 90} y={78} width={180} height={22} rx={6} fill="#2B2838" stroke={NOIR.ink} strokeWidth={3} />
          <rect x={lx - 72} y={96} width={144} height={8} rx={3} fill="#FFE2AC" opacity={0.85} />
        </g>
      ))}

      {/* MASSIVE WALL RADAR MONITOR (Center-Left) */}
      <g transform="translate(170 155)">
        <rect x={0} y={0} width={960} height={410} rx={12} fill="#0D0F18" stroke={NOIR.ink} strokeWidth={7} />
        <rect x={18} y={18} width={924} height={374} rx={6} fill="#0A1520" stroke="#243548" strokeWidth={3} />

        {/* Radar grid */}
        {Array.from({ length: 11 }).map((_, i) => (
          <line key={`v${i}`} x1={18 + i * 92} y1={18} x2={18 + i * 92} y2={392} stroke="#1D364D" strokeWidth={1.5} opacity={0.5} />
        ))}
        {Array.from({ length: 6 }).map((_, i) => (
          <line key={`h${i}`} x1={18} y1={18 + i * 74} x2={942} y2={18 + i * 74} stroke="#1D364D" strokeWidth={1.5} opacity={0.5} />
        ))}

        {/* Track diagram & broken switch */}
        <path d="M 60 230 L 820 230" stroke="#3F6E8A" strokeWidth={10} strokeLinecap="round" />
        {/* Faulty turnout branch toward sealed tunnel */}
        <path d="M 740 230 L 895 162" stroke={signalGreen ? '#3FD68B' : '#E23B3B'} strokeWidth={9} strokeLinecap="round" strokeDasharray="16 10" />
        <circle cx={740} cy={230} r={16} fill={signalGreen ? '#3FD68B' : '#E23B3B'} stroke="#0A1520" strokeWidth={4} />
        <text x={740} y={272} textAnchor="middle" fill={signalGreen ? '#6EE7B7' : '#FCA5A5'} fontSize={20} fontWeight={700} className="font-ar">
          التحويلة
        </text>

        {/* Live train blip on radar */}
        <g transform={`translate(${trainDotX - 170} 230)`}>
          <rect x={-72} y={-14} width={144} height={28} rx={6} fill={signalGreen ? '#3FD68B' : '#F5A64A'} stroke="#091119" strokeWidth={3} />
          <text x={0} y={-24} textAnchor="middle" fill="#F4ECDE" fontSize={20} fontWeight={700} className="font-ar">
            قطار سارة
          </text>
        </g>

        {/* Speed readout */}
        <rect x={44} y={38} width={220} height={66} rx={8} fill="#071018" stroke="#28465E" strokeWidth={2} />
        <text x={154} y={84} textAnchor="middle" fill={signalGreen ? '#3FD68B' : '#F5A64A'} fontSize={36} fontWeight={700} className="font-mono-tab">
          {`${Math.round(speedKmh)} KM/H`}
        </text>

        {/* Alert banner */}
        {screenAlert === 'autoDisabled' ? (
          <g>
            <rect x={280} y={42} width={440} height={68} rx={8} fill="#5C1317" stroke="#FF5454" strokeWidth={3} />
            <text x={500} y={87} textAnchor="middle" fill="#FFE4E4" fontSize={30} fontWeight={800} className="font-ar">
              التحكم الآلي مفصول
            </text>
          </g>
        ) : screenAlert === 'stopped' ? (
          <g>
            <rect x={280} y={42} width={440} height={68} rx={8} fill="#11402B" stroke="#3FD68B" strokeWidth={3} />
            <text x={500} y={87} textAnchor="middle" fill="#D1FAE5" fontSize={30} fontWeight={800} className="font-ar">
              توقف القطار قبل التحويلة
            </text>
          </g>
        ) : (
          <text x={910} y={76} textAnchor="end" fill="#89B4CC" fontSize={22} fontWeight={700} className="font-ar">
            مراقبة المسار المباشر — القطاع ٣
          </text>
        )}
      </g>

      {/* Signal indicator light above emergency lever */}
      <g transform="translate(1520 220)">
        <rect x={-48} y={-32} width={96} height={64} rx={10} fill="#14141D" stroke={NOIR.ink} strokeWidth={4} />
        <circle
          cx={0}
          cy={0}
          r={20}
          fill={signalGreen ? '#3FD68B' : '#E23B3B'}
          stroke={NOIR.ink}
          strokeWidth={3}
        />
        <Glow x={0} y={0} r={85} kind={signalGreen ? 'blue' : 'red'} o={0.5} />
      </g>

      {/* EMERGENCY BRAKE LEVER GLASS BOX (Right Wall) */}
      <g transform="translate(1520 455)">
        <rect x={-110} y={-155} width={220} height={310} rx={12} fill="#2A1B22" stroke={NOIR.ink} strokeWidth={6} />
        <rect x={-90} y={-135} width={180} height={270} rx={6} fill="#18121A" stroke="#5E2B31" strokeWidth={3} />
        {/* Lever pivot & heavy steel arm */}
        <rect x={-18} y={-110} width={36} height={220} rx={8} fill="#0D0A10" />
        <g transform={`rotate(${leverAngle} 0 10)`}>
          <rect x={-10} y={-125} width={20} height={145} rx={6} fill="#A1A7B8" stroke={NOIR.ink} strokeWidth={4} />
          <circle cx={0} cy={-128} r={26} fill="#D92D2D" stroke={NOIR.ink} strokeWidth={4} />
          <circle cx={-7} cy={-136} r={7} fill="#FF9999" opacity={0.55} />
        </g>
        <circle cx={0} cy={10} r={22} fill="#36394A" stroke={NOIR.ink} strokeWidth={4} />

        {/* Intact or shattered safety glass cover */}
        {!glassBroken ? (
          <g>
            <rect x={-96} y={-140} width={192} height={280} rx={6} fill="#B8D8F0" opacity={0.22} stroke="#8CA8C0" strokeWidth={3} />
            <path d="M -85 -120 L -25 -120 L -85 -30 Z" fill="#FFFFFF" opacity={0.18} />
          </g>
        ) : (
          /* Jagged remaining glass corners */
          <g fill="#B8D8F0" opacity={0.45} stroke={NOIR.ink} strokeWidth={2}>
            <polygon points="-96,-140 -36,-140 -96,-72" />
            <polygon points="96,-140 42,-140 96,-84" />
            <polygon points="-96,140 -52,140 -96,86" />
            <polygon points="96,140 34,140 96,74" />
          </g>
        )}

        <text x={0} y={182} textAnchor="middle" fill="#FCA5A5" fontSize={22} fontWeight={800} className="font-ar">
          ذراع الطوارئ
        </text>
      </g>

      {/* CONTROL CONSOLE DESK */}
      <g transform="translate(150 615)">
        <rect x={0} y={0} width={1040} height={175} rx={8} fill="#252433" stroke={NOIR.ink} strokeWidth={5} />
        <polygon points="-14,0 1054,0 1020,-28 20,-28" fill="#353447" stroke={NOIR.ink} strokeWidth={4} />
        {/* Indicator buttons */}
        {Array.from({ length: 12 }).map((_, i) => (
          <rect
            key={i}
            x={64 + i * 74}
            y={28}
            width={42}
            height={18}
            rx={4}
            fill={i % 4 === 0 ? '#E23B3B' : i % 3 === 0 ? '#F5A64A' : '#3B82F6'}
            opacity={0.75}
            stroke={NOIR.ink}
            strokeWidth={2}
          />
        ))}
        {/* Radio transceiver unit */}
        <rect x={760} y={-54} width={110} height={36} rx={5} fill="#181924" stroke={NOIR.ink} strokeWidth={3} />
        <line x1={848} y1={-54} x2={848} y2={-112} stroke="#8E96A8" strokeWidth={4} />
      </g>

      {/* CLIMAX BLUE RIFT TEARING INSIDE THE CONTROL ROOM */}
      {riftOpen > 0.02 ? (
        <g>
          <BlueRift x={410} y={470} scale={1.55} open={riftOpen} t={t} rotate={12} />
          {/* Ghost train emerging backwards from rift */}
          {ghostTrainX !== undefined ? (
            <ExpressTrain
              x={ghostTrainX}
              y={395}
              scale={0.78}
              ghost
              facing={-1}
              showDeadInLastCar={showDeadInGhost}
            />
          ) : null}
        </g>
      ) : null}

      {/* Flying loose papers sucked toward the rift */}
      {papersFly > 0.02 ? (
        <g>
          {Array.from({ length: 14 }).map((_, i) => {
            const p = ((t * 0.85 + rnd(91, i)) % 1);
            const px = lerp(1380 - rnd(93, i) * 450, 410, p * papersFly);
            const py = lerp(650 + (rnd(97, i) - 0.5) * 260, 460 + Math.sin(t * 5 + i) * 70, p * papersFly);
            const rot = t * 140 + i * 47;
            return (
              <rect
                key={i}
                x={-22}
                y={-14}
                width={44}
                height={28}
                rx={2}
                fill="#EAE2D3"
                stroke={NOIR.ink}
                strokeWidth={2}
                opacity={0.85 * clamp(papersFly)}
                transform={`translate(${px} ${py}) rotate(${rot})`}
              />
            );
          })}
        </g>
      ) : null}

      {/* Actors inside Control Room */}
      {children}

      <LightVeil
        id={id}
        o={0.34}
        lights={[
          [650, 360, 480],
          [1520, 455, 360],
          [960, 680, 520],
          ...(riftOpen > 0.05 ? [[410, 470, 420] as [number, number, number]] : []),
        ]}
      />
      <Dust t={t} seed={43} x0={120} y0={160} w={1680} h={640} n={22} o={0.35} />
    </g>
  );
};
