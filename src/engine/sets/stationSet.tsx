import React from 'react';
import { clamp, lerp } from '../anim';
import { Cone, DepthItem, Dust, Foreground, Glow, LightPool, LightVeil, sortByDepth } from '../light';
import { Actor, LEG_LEN, LOOKS, Pose, walkPose } from '../rig';
import { NOIR } from '../room';
import { BlueRift, ExpressTrain, ShatteredDebris, StationClock } from './stationProps';

export const STATION_GROUND_Y = 855;
export const STATION_BACK_GROUND_Y = 742;
export const STATION_BENCH_FOOT_Y = 827;

/**
 * Shared deterministic pose builder for the Grey Coat Man carrying the silver briefcase
 * across the station platform (used in S20 around 02:05.4, S21 around 02:12.6, S22, and automated QA).
 * Attaches the silver briefcase directly into his camera-facing near hand socket (`loadedArm: 'near'`).
 */
export const getGreyManStationPose = (
  greyManX: number,
  facing: 1 | -1 = -1,
  groundY = STATION_GROUND_Y - 10,
): Pose =>
  walkPose(
    greyManX,
    groundY,
    0.78,
    facing,
    {
      expr: 'determined',
      envLight: 'warm',
    },
    108,
    0,
    {
      loadedArm: 'near',
      heldProp: {
        kind: 'silverBriefcase',
        gripState: 'gripping',
        scale: 0.92,
        glow: 0.9,
        gravityAligned: true,
      },
    },
  );

export interface StationSetProps {
  id: string;
  /** World simulation clock — freeze this value to lock train, crowd, clock, dust & debris on one exact frame! */
  worldT: number;
  /** Clock hours/mins/secs displayed on the giant platform wall clock */
  clockH?: number;
  clockM?: number;
  clockS?: number;
  /** Train X position in world space (-1200 off-left, 900 at platform, 1580 colliding wall) */
  trainX?: number;
  trainDerail?: number;
  showOlderInTrain?: boolean;
  /** Fireball intensity (0..1) emerging from right abutment */
  fireball?: number;
  debrisProgress?: number;
  /** Show inhabited platform commuters walking different paths */
  showCrowd?: boolean;
  crowdPanic?: number;
  /** Optional Grey Coat Man crossing the platform with hand-socketed silver briefcase */
  greyManX?: number;
  greyManFacing?: 1 | -1;
  /** Optional Officer standing near control room door */
  showOfficer?: boolean;
  /** Blue temporal cracks/rift in Loop 1 */
  riftCrack?: number;
  platformVanish?: number;
  /** Rescue lighting / emergency exit doors open in Finale */
  rescueMode?: boolean;
  /** Ad screen content override */
  adScreenMode?: 'departures' | 'saraRift' | 'trainSafe';
  /** Veil darkness (keep ~0.30 so floor & crowd read cleanly) */
  veil?: number;
  children?: React.ReactNode;
}

/**
 * Main A6 Amber Noir Railway Station Set:
 * - Soft feathered practical lamp beams + warm platform bounce pools (zero sharp triangular streaks)
 * - Strictly Y-sorted platform layer: benches, background commuters, mother & child, officer,
 *   Mo, Grey Coat Man (with socket-attached silver briefcase), and foreground hero actors
 */
export const StationSet: React.FC<StationSetProps> = ({
  id,
  worldT,
  clockH = 9,
  clockM = 16,
  clockS = 0,
  trainX = -900,
  trainDerail = 0,
  showOlderInTrain = false,
  fireball = 0,
  debrisProgress = 0,
  showCrowd = true,
  crowdPanic = 0,
  greyManX,
  greyManFacing = -1,
  showOfficer = false,
  riftCrack = 0,
  platformVanish = 0,
  rescueMode = false,
  adScreenMode = 'departures',
  veil = 0.3,
  children,
}) => {
  const groundY = STATION_GROUND_Y;
  const backGroundY = STATION_BACK_GROUND_Y;

  // Deterministic inhabited commuter paths (driven purely by worldT -> freeze cleanly!)
  const commA_x = ((260 + worldT * 62) % 1580) + 120;
  const commB_x = 1620 - ((worldT * 54 + 340) % 1460);
  const mo_x = ((540 + worldT * 46) % 1320) + 180;
  const fgPass_x = ((worldT * 145 + 90) % 2400) - 240;

  // Build Y-sorted depth layer for benches, commuters, officer, and grey coat man
  const depthItems: DepthItem[] = [];

  // Station wooden benches (leg feet touch platform at Y = 827)
  for (const bx of [370, 1120]) {
    depthItems.push({
      key: `bench-${bx}`,
      y: STATION_BENCH_FOOT_Y,
      node: (
        <g key={`bench-${bx}`} transform={`translate(${bx} 775)`}>
          <ellipse cx={110} cy={52} rx={124} ry={12} fill="#06050A" opacity={0.38} />
          <rect x={16} y={24} width={12} height={28} fill="#1B1924" stroke={NOIR.ink} strokeWidth={2.5} />
          <rect x={192} y={24} width={12} height={28} fill="#1B1924" stroke={NOIR.ink} strokeWidth={2.5} />
          <rect x={0} y={10} width={220} height={18} rx={4} fill="#5C4136" stroke={NOIR.ink} strokeWidth={3} />
          <rect x={6} y={-24} width={208} height={22} rx={4} fill="#6B4D3F" stroke={NOIR.ink} strokeWidth={3} />
        </g>
      ),
    });
  }

  if (showCrowd) {
    // Commuter A walking left-to-right behind benches (foot Y = 776)
    const commAY = backGroundY + 34;
    depthItems.push({
      key: 'commuterA',
      y: commAY,
      node: (
        <Actor
          key="commuterA"
          look={LOOKS.commuterA}
          pose={walkPose(commA_x, commAY, 0.62, 1, {
            expr: crowdPanic > 0.3 ? 'shock' : 'neutral',
            ...(crowdPanic > 0.3 ? { armR: { a: 118, b: 28 } } : {}),
          })}
        />
      ),
    });

    // Commuter B walking right-to-left behind benches (foot Y = 788)
    const commBY = backGroundY + 46;
    depthItems.push({
      key: 'commuterB',
      y: commBY,
      node: (
        <Actor
          key="commuterB"
          look={LOOKS.commuterB}
          pose={walkPose(commB_x, commBY, 0.65, -1, {
            expr: crowdPanic > 0.3 ? 'worried' : 'neutral',
          })}
        />
      ),
    });

    // Mother & Child standing cleanly beside left bench (foot Y = 816 / 820, behind bench front edge 827)
    const momY = 816;
    depthItems.push({
      key: 'mom',
      y: momY,
      node: (
        <Actor
          key="mom"
          look={LOOKS.mom}
          pose={{
            ...walkPose(315, momY, 0.68, 1),
            legL: { a: 4, b: 0 },
            legR: { a: -4, b: 0 },
            armL: { a: -6, b: 10 },
            armR: { a: 18, b: 16 },
            yaw: 0.42,
            tilt: 0,
            expr: crowdPanic > 0.3 ? 'shock' : 'neutral',
            y: momY - LEG_LEN * 0.68,
            groundY: momY,
          }}
        />
      ),
    });

    const childY = 820;
    depthItems.push({
      key: 'child',
      y: childY,
      node: (
        <Actor
          key="child"
          look={LOOKS.child}
          pose={{
            ...walkPose(358, childY, 0.44, -1),
            legL: { a: 3, b: 0 },
            legR: { a: -3, b: 0 },
            armL: { a: 14, b: 10 },
            armR: { a: -6, b: 8 },
            yaw: -0.35,
            tilt: 0,
            expr: crowdPanic > 0.3 ? 'worried' : 'neutral',
            y: childY - LEG_LEN * 0.44,
            groundY: childY,
          }}
        />
      ),
    });

    // Mo walking in front of benches (foot Y = 836)
    const moY = groundY - 19;
    depthItems.push({
      key: 'mo',
      y: moY,
      node: (
        <Actor
          key="mo"
          look={LOOKS.mo}
          pose={walkPose(mo_x, moY, 0.74, 1, {
            expr: crowdPanic > 0.3 ? 'shock' : 'neutral',
          })}
        />
      ),
    });
  }

  // Station Officer near Control Room booth (foot Y = 819)
  if (showOfficer) {
    const officerY = groundY - 36;
    depthItems.push({
      key: 'officer',
      y: officerY,
      node: (
        <Actor
          key="officer"
          look={LOOKS.officer}
          pose={{
            ...walkPose(1485, officerY, 0.78, -1),
            legL: { a: 4, b: 0 },
            legR: { a: -4, b: 0 },
            armL: { a: 10, b: 12 },
            armR: { a: -6, b: 10 },
            yaw: -0.5,
            tilt: 0,
            y: officerY - LEG_LEN * 0.78,
            groundY: officerY,
            expr: crowdPanic > 0.3 ? 'shock' : 'neutral',
          }}
        />
      ),
    });
  }

  // Grey Coat Man carrying silver briefcase ATTACHED TO RIG HAND SOCKET (foot Y = 845, in front of benches!)
  if (greyManX !== undefined) {
    const greyY = groundY - 10;
    depthItems.push({
      key: 'greyMan',
      y: greyY,
      node: (
        <Actor
          key="greyMan"
          look={LOOKS.greyMan}
          pose={getGreyManStationPose(greyManX, greyManFacing, greyY)}
        />
      ),
    });
  }

  const sortedPlatform = sortByDepth(depthItems);

  return (
    <g>
      {/* Dusk sky peeking through vaulted station glass arch */}
      <rect x={-300} y={-200} width={2520} height={1400} fill="url(#afDuskSky)" />

      {/* Vaulted noir iron-and-concrete canopy ceiling */}
      <path d="M -250 -120 L 2170 -120 L 2170 330 L -250 330 Z" fill={NOIR.ceiling} />
      {[120, 480, 840, 1200, 1560, 1920].map((rx) => (
        <path
          key={rx}
          d={`M ${rx} -60 L ${rx - 140} 330 L ${rx - 105} 330 L ${rx + 30} -60 Z`}
          fill="#221D2D"
          stroke={NOIR.ink}
          strokeWidth={3}
        />
      ))}
      <rect x={-250} y={310} width={2420} height={26} fill="#14111C" stroke={NOIR.ink} strokeWidth={3} />

      {/* Back concourse wall */}
      <rect x={-250} y={336} width={2420} height={365} fill={NOIR.wall} />
      <rect x={-250} y={336} width={2420} height={365} fill="#000" filter="url(#afWallTex)" />

      {/* Architectural pilaster columns along back wall */}
      {[90, 420, 770, 1180, 1520, 1860].map((cx) => (
        <g key={cx}>
          <rect x={cx} y={336} width={34} height={365} fill={NOIR.wallSide} stroke={NOIR.ink} strokeWidth={3} />
          <rect x={cx + 26} y={336} width={6} height={365} fill="#463D52" opacity={0.4} />
        </g>
      ))}

      {/* LEFT: Tunnel mouth arch & steel track bed */}
      <g>
        <rect x={-250} y={530} width={2420} height={185} fill="#131019" />
        <path
          d="M -180 715 L -180 420 Q 120 350 320 465 L 320 715 Z"
          fill="#09070F"
          stroke={NOIR.ink}
          strokeWidth={5}
        />
        <path d="M -180 420 Q 120 350 320 465" fill="none" stroke="#3E3647" strokeWidth={16} />
        {rescueMode ? (
          <g>
            <rect x={140} y={478} width={120} height={34} rx={5} fill="#154D32" stroke={NOIR.ink} strokeWidth={3} />
            <text x={200} y={502} textAnchor="middle" fill="#6EE7B7" fontSize={20} fontWeight={700} className="font-ar">
              مخرج طوارئ
            </text>
          </g>
        ) : null}

        <line x1={-200} y1={684} x2={1980} y2={684} stroke="#5B596A" strokeWidth={6} />
        <line x1={-200} y1={704} x2={1980} y2={704} stroke="#78758A" strokeWidth={7} />
        {Array.from({ length: 34 }).map((_, i) => (
          <rect key={i} x={-160 + i * 64} y={678} width={22} height={34} fill="#1E1924" opacity={0.7} />
        ))}
        <rect x={1740} y={336} width={260} height={382} fill={NOIR.concreteDark} stroke={NOIR.ink} strokeWidth={5} />
        <path d="M 1740 560 L 1785 560 L 1785 715 L 1740 715 Z" fill="#C97E2A" opacity={0.8} stroke={NOIR.ink} strokeWidth={3} />
        {[580, 616, 652, 688].map((y) => (
          <line key={y} x1={1740} y1={y} x2={1785} y2={y + 18} stroke={NOIR.ink} strokeWidth={8} />
        ))}
      </g>

      {/* LANDMARK 1: Maintenance Door 6 */}
      <g transform="translate(335 378)">
        <rect x={0} y={0} width={72} height={138} rx={3} fill="#2A2B36" stroke={NOIR.ink} strokeWidth={4} />
        <rect x={10} y={12} width={52} height={114} fill="#20212B" stroke="#3E4050" strokeWidth={2} />
        <rect x={16} y={-28} width={40} height={24} rx={4} fill="#191822" stroke={NOIR.amberDim} strokeWidth={2} />
        <text x={36} y={-10} textAnchor="middle" fill={NOIR.amber} fontSize={18} fontWeight={700} className="font-mono-tab">
          6
        </text>
        <circle cx={56} cy={74} r={4} fill="#9CA3AF" />
      </g>

      {/* LANDMARK 2: Arched Station Entrance Doors (09:09 Reset Landmark) */}
      <g transform="translate(500 356)">
        <path d="M 0 164 L 0 42 Q 110 -12 220 42 L 220 164 Z" fill="#181A26" stroke={NOIR.ink} strokeWidth={5} />
        <path d="M 14 164 L 14 48 Q 110 2 206 48 L 206 164 Z" fill="#292338" />
        <path d="M 24 164 L 24 54 Q 110 14 196 54 L 196 164 Z" fill="#D48B4B" opacity={0.28} />
        <line x1={110} y1={22} x2={110} y2={164} stroke={NOIR.ink} strokeWidth={5} />
        <line x1={20} y1={95} x2={200} y2={95} stroke={NOIR.ink} strokeWidth={4} />
      </g>

      {/* LANDMARK 3: Station Ad / Departure Display Board */}
      <g transform="translate(835 352)">
        <rect x={0} y={0} width={310} height={142} rx={8} fill="#11131C" stroke={NOIR.ink} strokeWidth={5} />
        <rect x={10} y={10} width={290} height={122} rx={4} fill="#0B0E17" />
        {adScreenMode === 'departures' ? (
          <g>
            <text x={282} y={40} textAnchor="end" fill={NOIR.amber} fontSize={20} fontWeight={700} className="font-ar">
              الرصيف ٣ — القطار السريع
            </text>
            <line x1={20} y1={52} x2={290} y2={52} stroke="#F5A64A" opacity={0.35} strokeWidth={1.5} />
            <text x={282} y={82} textAnchor="end" fill="#E8DFD0" fontSize={18} className="font-ar">
              الوصول: 09:17 · المسار الشرقي
            </text>
            <text x={282} y={114} textAnchor="end" fill="#9CA3AF" fontSize={16} className="font-ar">
              المحطة السابقة: المحطة المركزية
            </text>
          </g>
        ) : adScreenMode === 'trainSafe' ? (
          <g>
            <rect x={14} y={14} width={282} height={114} fill="#0F1F2E" />
            <line x1={26} y1={86} x2={284} y2={86} stroke="#3FD68B" strokeWidth={4} />
            <rect x={78} y={64} width={110} height={20} rx={4} fill="#3FD68B" />
            <text x={282} y={42} textAnchor="end" fill="#6EE7B7" fontSize={19} fontWeight={700} className="font-ar">
              المحطة السابقة — توقف القطار
            </text>
            <text x={282} y={114} textAnchor="end" fill="#D1FAE5" fontSize={16} className="font-ar">
              الركاب يغادرون الرصيف بسلام
            </text>
          </g>
        ) : (
          <g>
            <rect x={14} y={14} width={282} height={114} fill="#101A2E" />
            <circle cx={195} cy={70} r={46} fill="url(#afBlue)" opacity={0.85} />
            <path d="M 192 26 L 208 64 L 186 116 L 178 68 Z" fill="#D6F2FF" />
            <circle cx={136} cy={66} r={11} fill="#F4EAE0" stroke={NOIR.ink} strokeWidth={2} />
            <rect x={126} y={77} width={20} height={36} rx={5} fill="#357D78" stroke={NOIR.ink} strokeWidth={2} />
            <text x={282} y={36} textAnchor="end" fill="#93C5FD" fontSize={16} fontWeight={700} className="font-ar">
              بث مباشر — المحطة الثانية
            </text>
          </g>
        )}
      </g>

      {/* LANDMARK 4: Giant Railway Wall Clock */}
      <StationClock x={1275} y={424} r={54} hours={clockH} minutes={clockM} seconds={clockS} />

      {/* LANDMARK 5: Glass-walled Control Room Booth */}
      <g transform="translate(1410 348)">
        <rect x={0} y={0} width={295} height={176} rx={6} fill="#1A2230" stroke={NOIR.ink} strokeWidth={5} />
        <rect x={14} y={16} width={267} height={112} rx={4} fill="#121C2B" stroke="#364257" strokeWidth={3} />
        <rect x={28} y={88} width={238} height={34} fill="#252E3E" />
        <rect x={54} y={40} width={96} height={42} rx={3} fill="#0F2A38" stroke="#3F788C" strokeWidth={2} />
        <line x1={62} y1={62} x2={140} y2={62} stroke="#F5A64A" strokeWidth={2.5} />
        <text x={148} y={156} textAnchor="middle" fill={NOIR.amber} fontSize={18} fontWeight={700} className="font-ar">
          غرفة التحكم
        </text>
      </g>

      {/* Hanging practical amber station globe lamps + SOFT FEATHERED volumetric cones (no sharp triangles!) */}
      {[290, 740, 1180, 1610].map((lx, i) => (
        <g key={lx}>
          <line x1={lx} y1={310} x2={lx} y2={364} stroke={NOIR.ink} strokeWidth={4} />
          <path d={`M ${lx - 26} 364 Q ${lx} 348 ${lx + 26} 364 Z`} fill="#241E2B" stroke={NOIR.ink} strokeWidth={3} />
          <circle cx={lx} cy={372} r={12} fill="#FFE6B5" />
          <Cone
            d={`M ${lx - 30} 376 L ${lx - 170} 865 L ${lx + 170} 865 L ${lx + 30} 376 Z`}
            o={0.26 + (i % 2) * 0.04}
          />
        </g>
      ))}

      {/* EXPRESS TRAIN moving along continuous track plane (behind platform edge!) */}
      {trainX > -1900 && trainX < 2900 ? (
        <ExpressTrain
          x={trainX}
          y={505}
          scale={0.96}
          derail={trainDerail}
          showOlderInLastCar={showOlderInTrain}
          sparksT={worldT}
        />
      ) : null}

      {/* PLATFORM DECK */}
      <g>
        <polygon
          points={`-250,712 ${lerp(2170, 960, platformVanish)},712 ${lerp(2170, 1120, platformVanish)},1150 -250,1150`}
          fill={NOIR.floor}
          stroke={NOIR.ink}
          strokeWidth={4}
        />
        <rect
          x={-250}
          y={704}
          width={lerp(2420, 1210, platformVanish)}
          height={18}
          fill="#4A4154"
          stroke={NOIR.ink}
          strokeWidth={3}
        />
        <rect
          x={-250}
          y={732}
          width={lerp(2420, 1180, platformVanish)}
          height={11}
          fill="#B68032"
          opacity={0.78}
        />
        {Array.from({ length: 14 }).map((_, i) => {
          const xTop = -120 + i * 175;
          const xBot = (xTop - 960) * 1.45 + 960;
          return (
            <line
              key={i}
              x1={xTop}
              y1={712}
              x2={xBot}
              y2={1120}
              stroke="#17131D"
              strokeWidth={2.5}
              opacity={0.55}
            />
          );
        })}

        {/* Soft warm floor pools grounding lamp illumination onto platform surface */}
        {[290, 740, 1180, 1610].map((lx) => (
          <LightPool key={`pool-${lx}`} x={lx} y={842} rx={190} ry={46} o={0.52} />
        ))}

        {platformVanish > 0.02 ? (
          <g>
            <polygon
              points={`${lerp(2170, 960, platformVanish)},704 2170,704 2170,1150 ${lerp(2170, 1120, platformVanish)},1150`}
              fill="#071024"
            />
            <BlueRift x={1380} y={760} scale={1.35} open={platformVanish} t={worldT} rotate={-22} />
          </g>
        ) : null}
      </g>

      {/* Y-SORTED PLATFORM LAYER: Benches, Commuters, Officer, and Grey Coat Man (with socket briefcase) */}
      <g>{sortedPlatform.map((item) => item.node)}</g>

      {/* Overhead Blue Temporal Cracks in ceiling (Loop 1 fracture) */}
      {riftCrack > 0.02 ? (
        <g opacity={clamp(riftCrack)}>
          <path
            d="M 620 260 L 790 380 L 940 340 L 1160 470 L 1350 420 L 1540 540"
            stroke="#58B6FF"
            strokeWidth={12}
            fill="none"
            strokeLinecap="round"
            opacity={0.45}
          />
          <path
            d="M 620 260 L 790 380 L 940 340 L 1160 470 L 1350 420 L 1540 540 M 940 340 L 1010 510 M 1160 470 L 1090 610"
            stroke="#DCF3FF"
            strokeWidth={4}
            fill="none"
            strokeLinecap="round"
          />
          <Glow x={1080} y={440} r={340} kind="blue" o={0.4 * riftCrack} />
        </g>
      ) : null}

      {/* Fireball erupting from derailed train collision */}
      {fireball > 0.01 ? (
        <g>
          <circle cx={1520} cy={570} r={160 + fireball * 440} fill="url(#afFire)" opacity={clamp(fireball * 1.15)} />
          <circle
            cx={1390 - fireball * 160}
            cy={610}
            r={90 + fireball * 250}
            fill="url(#afFire)"
            opacity={clamp(fireball)}
          />
          <Glow x={1350} y={590} r={540} kind="fire" o={0.55 * fireball} />
        </g>
      ) : null}

      {/* Shot-specific foreground hero actors (Tariq, Sara, etc. standing at Y ~855-862) */}
      {children}

      {/* Airborne shattered glass & embers (freezes with worldT & debrisProgress!) */}
      {debrisProgress > 0.01 ? (
        <ShatteredDebris t={worldT} originX={1480} originY={575} progress={debrisProgress} />
      ) : null}

      {/* A6 Amber Noir contrast veil leaving practical lamp pools luminous */}
      <LightVeil
        id={id}
        o={veil}
        lights={[
          [290, 500, 340],
          [740, 540, 380],
          [1180, 540, 380],
          [1610, 500, 340],
          [960, 790, 500],
        ]}
      />

      {/* Soft amber glows & drifting station dust */}
      {[290, 740, 1180, 1610].map((lx) => (
        <Glow key={lx} x={lx} y={372} r={145} kind="warm" o={0.32} />
      ))}
      <Dust t={worldT} seed={17} x0={140} y0={360} w={1640} h={520} n={26} o={0.4} />

      {/* Blurred dark foreground commuter silhouette for depth-of-field parallax */}
      {showCrowd ? (
        <Foreground blur={10}>
          <g transform={`translate(${fgPass_x} 955)`} opacity={0.44}>
            <circle cx={0} cy={-165} r={54} fill="#09070F" />
            <path d="M -70 -100 Q 0 -122 70 -100 L 86 190 L -86 190 Z" fill="#09070F" />
          </g>
        </Foreground>
      ) : null}
    </g>
  );
};
