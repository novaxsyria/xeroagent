import React from 'react';
import { autoBlink, breath, camT, clamp, easeIn, easeInOut, easeOut, kf, lerp, lipCycle, settle, shake } from '../engine/anim';
import { Foreground, Glow, TapeLines } from '../engine/light';
import { Actor, basePose, getHandAnchor, LOOKS, Pose, runPose, walkPose } from '../engine/rig';
import { NOIR } from '../engine/room';
import {
  BlackWatchMacro,
  BlueRift,
  MetallicHeartCore,
  SilverBriefcaseProp,
  SmartphoneMacro,
  StationClock,
} from '../engine/sets/stationProps';
import { StationSet } from '../engine/sets/stationSet';
import { TemporalVaultSet, UndergroundStairwell } from '../engine/sets/vaultSet';
import { isSpeakerTalking } from './timelineData';

export interface S26BriefcaseState {
  phase: 'held' | 'releasing' | 'dropped';
  greyManPose: Pose | null;
  floorCasePos: { x: number; y: number } | null;
  releaseAnchorWorld: { x: number; y: number };
}

/**
 * Pure pose + briefcase continuity solver for Shot S26 (Grey Coat Man drops briefcase & flees).
 * Exported for automated regression testing of explicit placement/release poses and zero teleporting.
 */
export const getS26BriefcaseState = (lt: number): S26BriefcaseState => {
  const lowerP = clamp(lt / 1.55);
  const releasePose: Pose = {
    ...basePose,
    x: 820,
    y: 880 - 140 * 0.86,
    groundY: 880,
    scale: 0.86,
    facing: -1,
    yaw: -0.78,
    tilt: lerp(0, 8, lowerP),
    armL: { a: -6, b: 14 },
    armR: { a: lerp(8, 22, lowerP), b: lerp(12, 18, lowerP) },
    handR: lt < 1.55 ? 'grip' : 'open',
    heldPropR:
      lt < 1.85
        ? {
            kind: 'silverBriefcase',
            gripState: lt < 1.55 ? 'gripping' : 'releasing',
            scale: 0.92,
            glow: 1,
            gravityAligned: true,
          }
        : undefined,
    expr: lt < 1.2 ? 'determined' : 'shock',
    mouthOpen: 0,
  };

  // Exact world-space grip center at the exact moment fingers release the handle (lt = 1.85)
  const releaseMomentPose: Pose = {
    ...basePose,
    x: 820,
    y: 880 - 140 * 0.86,
    groundY: 880,
    scale: 0.86,
    facing: -1,
    yaw: -0.78,
    tilt: 8,
    armL: { a: -6, b: 14 },
    armR: { a: 22, b: 18 },
    handR: 'open',
    expr: 'shock',
    mouthOpen: 0,
  };
  const releaseAnchorWorld = getHandAnchor(releaseMomentPose, 'R').world;

  if (lt < 1.55) {
    return { phase: 'held', greyManPose: releasePose, floorCasePos: null, releaseAnchorWorld };
  }
  if (lt < 1.85) {
    return { phase: 'releasing', greyManPose: releasePose, floorCasePos: null, releaseAnchorWorld };
  }

  // Case drops cleanly from exact release hand anchor to floor (y = 892) with damped settle
  const dropP = clamp((lt - 1.85) / 0.45);
  const startCaseCenterY = releaseAnchorWorld.y + 38 * 0.86;
  const floorCasePos = {
    x: releaseAnchorWorld.x,
    y: lerp(startCaseCenterY, 892, easeIn(dropP)) + (lt >= 2.3 ? settle(lt - 2.3, 8) : 0),
  };

  const fleeP = clamp((lt - 2.2) / 2.6);
  let greyManPose: Pose | null = null;
  if (fleeP < 0.98) {
    if (fleeP > 0.01) {
      greyManPose = runPose(lerp(820, 1280, easeIn(fleeP)), 880, 0.86, 1, { expr: 'worried' });
    } else {
      // Explicit turn-away pivot pose between release (1.85s) and sprint launch (2.2s)
      const turnP = clamp((lt - 1.85) / 0.35);
      greyManPose = {
        ...basePose,
        x: 820,
        y: 880 - 140 * 0.86,
        groundY: 880,
        scale: 0.86,
        facing: turnP < 0.5 ? -1 : 1,
        yaw: lerp(-0.78, 0.72, turnP),
        tilt: lerp(8, 12, turnP),
        armL: { a: lerp(22, -14, turnP), b: 22 },
        armR: { a: lerp(-6, 26, turnP), b: 24 },
        handL: 'open',
        handR: 'open',
        expr: 'worried',
        mouthOpen: 0,
      };
    }
  }

  return { phase: 'dropped', greyManPose, floorCasePos, releaseAnchorWorld };
};

/**
 * Renders Shots S01 through S27 (Acts 0, 1, 2, and 3).
 * Every shot derives purely from global episode time `t` (seconds) and local shot time `lt`.
 */
export const renderShotPart1 = (shotId: string, t: number, lt: number): React.ReactNode | null => {
  const blinkT = autoBlink(t, 3.8, 0.5);
  const brT = breath(t, 2.2, 2.0);
  const tariqTalk = lipCycle(t, isSpeakerTalking('tariq', t), 1);
  const olderTalk = lipCycle(t, isSpeakerTalking('olderTariq', t), 2);
  const saraTalk = lipCycle(t, isSpeakerTalking('sara', t), 3);
  const officerTalk = lipCycle(t, isSpeakerTalking('officer', t), 4);

  switch (shotId) {
    // -------------------------------------------------------------------------
    // ACT 0: OPENING HOOK & DERAILMENT (00:00.0 - 00:18.5)
    // -------------------------------------------------------------------------
    case 'S01': {
      // Establishing wide: protagonist visibly waiting & checking phone, then turning head toward approaching train!
      const trainX = lerp(-760, 320, easeInOut(clamp(lt / 2.6)));
      const headLook = kf(lt, [[0, 0.3], [1.2, 0.3], [1.9, -0.85]]);
      const camZoom = lerp(1.02, 1.12, clamp(lt / 2.6));
      const camCx = lerp(960, 880, clamp(lt / 2.6));
      return (
        <g transform={camT(camCx, 560, camZoom)}>
          <StationSet id="s01" worldT={t} clockH={9} clockM={16} clockS={40 + lt} trainX={trainX} showOfficer>
            {/* Tariq established in frame 1: checking hand-socketed phone, shifting weight, turning as headlight hits */}
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 840,
                y: 862 - 140 * 0.92,
                groundY: 862,
                scale: 0.92,
                facing: -1,
                yaw: kf(lt, [[0, 0.25], [1.4, -0.55]]),
                look: headLook,
                headTilt: kf(lt, [[0, 10], [1.4, -3]]),
                armR: { a: kf(lt, [[0, 38], [1.6, 16]]), b: kf(lt, [[0, 72], [1.6, 20]]) },
                armL: { a: -6, b: 10 },
                handR: lt < 1.55 ? 'grip' : 'open',
                heldPropR:
                  lt < 1.8
                    ? { kind: 'phone', gripState: lt < 1.55 ? 'gripping' : 'releasing' }
                    : undefined,
                expr: lt > 1.7 ? 'worried' : 'neutral',
                blink: blinkT,
                breathOffset: brT,
                mouthOpen: 0,
              }}
            />
          </StationSet>
          {/* Subtle Amber Noir Opening Title in top-right safe area */}
          {lt > 0.35 ? (
            <g opacity={clamp((lt - 0.35) * 1.8) * clamp((2.6 - lt) * 2)}>
              <text
                x={1780}
                y={165}
                textAnchor="end"
                fill="#F4ECDE"
                fontSize={72}
                fontWeight={800}
                className="font-ar"
              >
                الرجعة الرابعة
              </text>
              <line x1={1540} y1={188} x2={1780} y2={188} stroke="#F5A64A" strokeWidth={4} />
            </g>
          ) : null}
        </g>
      );
    }

    case 'S02': {
      // <3s UNSETTLING DETAIL: Train continues smoothly left->right; Older Scarred Double stares from last car window!
      const trainX = lerp(320, 1260, easeOut(clamp(lt / 1.9)));
      const camZoom = lerp(1.38, 1.72, clamp(lt / 1.9));
      const camCx = lerp(820, 760, clamp(lt / 1.9));
      return (
        <g transform={camT(camCx, 595, camZoom)}>
          <StationSet id="s02" worldT={t} clockH={9} clockM={16} clockS={42.6 + lt} trainX={trainX} showOlderInTrain>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 840,
                y: 862 - 140 * 0.92,
                scale: 0.92,
                facing: -1,
                yaw: -0.65,
                look: -0.8,
                tilt: -4,
                armL: { a: 18, b: 14 },
                armR: { a: 14, b: 10 },
                expr: lt > 0.5 ? 'shock' : 'worried',
                blink: 0,
                breathOffset: brT,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S03': {
      // Close-Up through moving train window: Older Tariq (+15 yrs, brow scar, bloodied palm slamming glass!)
      const palmPress = clamp((lt - 2.3) / 0.45);
      const camZoom = lerp(1.0, 1.14, clamp(lt / 4.3));
      const sh = shake(lt, 2.35, 0.28, 9);
      return (
        <g transform={camT(960 + sh.x, 540 + sh.y, camZoom)}>
          {/* Moving train interior wall & dark exterior frame */}
          <rect x={-100} y={-100} width={2120} height={1280} fill="#171923" />
          {/* Station lamp reflections streaking left across glass */}
          <rect x={280} y={130} width={1360} height={820} rx={44} fill="#25202E" stroke={NOIR.ink} strokeWidth={18} />
          {/* Warm amber train cabin wall behind Older Tariq */}
          <rect x={310} y={160} width={1300} height={760} rx={28} fill="#3A2D36" />
          <Glow x={960} y={240} r={480} kind="warm" o={0.34} />

          {/* Older Tariq (+15 years) leaning close to window */}
          <Actor
            look={LOOKS.olderTariq}
            shadow={0}
            pose={{
              ...basePose,
              x: 940,
              y: 1120,
              scale: 3.1,
              facing: 1,
              yaw: 0.12,
              look: 0.1,
              tilt: lerp(-2, 3, clamp(lt / 3.5)),
              expr: lt > 1.8 ? 'worried' : 'determined',
              blink: autoBlink(t, 5.2, 1.1),
              breathOffset: breath(t, 3.1, 2.4),
              mouthOpen: 0,
              armR: { a: lerp(25, 118, palmPress), b: lerp(15, 34, palmPress) },
              bloodHand: 'both',
            }}
          />

          {/* Macro Blood-Stained Palm pressed against glass at 00:07.0+ */}
          {palmPress > 0.05 ? (
            <g transform={`translate(${lerp(1320, 1210, palmPress)} ${lerp(820, 590, palmPress)}) scale(${0.85 + palmPress * 0.25})`} opacity={palmPress}>
              {/* Bloody smear on glass */}
              <ellipse cx={0} cy={-10} rx={86} ry={108} fill="#7E161E" opacity={0.48} />
              <path d="M -20 55 L -24 140 M 18 65 L 22 155 M 48 45 L 54 115" stroke="#8C1A22" strokeWidth={9} strokeLinecap="round" opacity={0.7} />
              {/* Hand silhouette against glass */}
              <ellipse cx={0} cy={0} rx={68} ry={82} fill="#E6D8C5" stroke={NOIR.ink} strokeWidth={7} />
              {[-46, -18, 12, 42].map((fx, i) => (
                <rect key={i} x={fx - 12} y={-132 + Math.abs(i - 1.5) * 14} width={24} height={82} rx={12} fill="#E6D8C5" stroke={NOIR.ink} strokeWidth={6} />
              ))}
              <circle cx={-8} cy={-16} r={34} fill="#8E1A22" opacity={0.78} />
            </g>
          ) : null}

          {/* Moving glass reflection streaks */}
          {[0, 1, 2].map((i) => {
            const rx = 1800 - (((t * 1450 + i * 620) % 2100));
            return (
              <polygon
                key={i}
                points={`${rx},160 ${rx + 140},160 ${rx + 20},920 ${rx - 120},920`}
                fill="#FFE4B5"
                opacity={0.09}
              />
            );
          })}
          {/* Outer heavy train window gasket */}
          <rect x={280} y={130} width={1360} height={820} rx={44} fill="none" stroke="#101119" strokeWidth={28} />
        </g>
      );
    }

    case 'S04': {
      // Close-Up: Older Tariq POUNDING glass & SCREAMING «لا ترجع بالزمن!» (LIP SYNC ACTIVE at 10.1-11.6!)
      const pound1 = shake(lt, 0.15, 0.35, 16);
      const pound2 = shake(lt, 0.85, 0.32, 14);
      const camZoom = lerp(1.08, 1.24, clamp(lt / 3.0));
      return (
        <g transform={camT(960 + pound1.x + pound2.x, 530 + pound1.y + pound2.y, camZoom)}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#14151E" />
          <rect x={220} y={100} width={1480} height={880} rx={44} fill="#362832" stroke="#0E0F17" strokeWidth={24} />
          <Glow x={960} y={320} r={540} kind="warm" o={0.35} />
          <Actor
            look={LOOKS.olderTariq}
            shadow={0}
            pose={{
              ...basePose,
              x: 960,
              y: 1185,
              scale: 3.45,
              facing: 1,
              yaw: 0.04,
              look: 0,
              tilt: Math.sin(lt * 18) * 1.5,
              expr: 'strain',
              blink: 0,
              mouthOpen: olderTalk,
              bloodHand: 'both',
            }}
          />
          {/* Cracks spreading from bloody fist impact on window */}
          <g transform="translate(1230 560)" stroke="#D9ECFA" strokeWidth={3.5} opacity={0.85}>
            <path d="M 0 0 L -95 -75 M 0 0 L 110 -50 M 0 0 L 85 95 M 0 0 L -75 110 M 0 0 L 15 -135" />
            <circle cx={0} cy={0} r={44} fill="#8C1A22" opacity={0.55} stroke="none" />
          </g>
          <rect x={220} y={100} width={1480} height={880} rx={44} fill="none" stroke="#0E0F17" strokeWidth={30} />
        </g>
      );
    }

    case 'S05': {
      // Wide Continuous Train Path: Strictly continues forward from 1260 -> 1545 into right concrete abutment!
      const p = clamp(lt / 4.0);
      const trainX = lerp(1260, 1545, easeOut(p));
      const derail = clamp((lt - 0.5) / 1.5);
      const impactFire = clamp((lt - 2.15) / 1.4);
      const sh = shake(lt, 2.2, 0.85, 22);
      return (
        <g transform={camT(990 + sh.x, 540 + sh.y, lerp(1.0, 1.07, p))}>
          <StationSet
            id="s05"
            worldT={t}
            clockH={9}
            clockM={16}
            clockS={51.8 + lt}
            trainX={trainX}
            trainDerail={derail}
            fireball={impactFire * 0.72}
            debrisProgress={impactFire * 0.42}
            crowdPanic={clamp(lt / 1.2)}
            showOfficer
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: lerp(840, 790, clamp(lt / 2.8)),
                y: 862 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                tilt: lerp(0, -14, clamp((lt - 1.6) / 1.2)),
                armR: { a: lerp(20, 118, clamp((lt - 1.8) / 0.8)), b: 42 },
                armL: { a: lerp(15, 92, clamp((lt - 1.8) / 0.8)), b: 38 },
                expr: 'shock',
                blink: 0,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S06': {
      // Medium on Tariq: Orange fireball & glass shards surging straight toward him!
      const p = clamp(lt / 2.7);
      const sh = shake(lt, 0.0, 2.4, 14);
      return (
        <g transform={camT(880 + sh.x, 650 + sh.y, lerp(1.36, 1.56, p))}>
          <StationSet
            id="s06"
            worldT={t}
            clockH={9}
            clockM={16}
            clockS={55.8 + lt}
            trainX={1545}
            trainDerail={1}
            fireball={lerp(0.68, 1.0, p)}
            debrisProgress={lerp(0.38, 0.72, p)}
            crowdPanic={1}
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 785,
                y: 862 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.55,
                tilt: -18,
                headTilt: -10,
                armR: { a: 126, b: 56 },
                armL: { a: 108, b: 44 },
                expr: 'shock',
                blink: p > 0.65 ? 1 : 0,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    // -------------------------------------------------------------------------
    // ACT 1: EXACT FREEZE FRAME (00:20.0) & BLACK WATCH REVEAL (00:18.5 - 00:37.2)
    // -------------------------------------------------------------------------
    case 'S07': {
      // Motion runs 18.5..20.0, then FREEZES COMPLETELY ON THE EXACT SAME FRAME at t = 20.0!
      // Train, passengers, wall clock (09:16:58.5 -> 09:17:00.0), dust, and airborne shards LOCK DEAD.
      // ONLY Tariq continues reacting (lowering arms, blinking, looking around at frozen debris)!
      const isFrozen = t >= 20.0;
      const worldT = Math.min(t, 20.0);
      const preFreezeP = clamp((worldT - 18.5) / 1.5);
      const postFreezeT = Math.max(0, t - 20.0);
      const debrisP = lerp(0.72, 0.94, preFreezeP);
      const fireVal = lerp(0.95, 1.0, preFreezeP);

      // Tariq's independent live reaction AFTER time freezes at 20.0s
      const armLower = easeOut(clamp((postFreezeT - 0.6) / 1.6));
      const headScan = kf(postFreezeT, [[0, 0.8], [1.4, 0.8], [2.8, -0.75], [4.5, 0.55]]);
      const tariqYaw = kf(postFreezeT, [[0, 0.6], [1.8, 0.45], [3.2, -0.4], [5.0, 0.25]]);
      const camZoom = lerp(1.38, 1.04, easeInOut(clamp((postFreezeT - 0.8) / 3.8)));
      const camCx = lerp(890, 990, easeInOut(clamp((postFreezeT - 0.8) / 3.8)));

      return (
        <g transform={camT(camCx, 560, camZoom)}>
          <StationSet
            id="s07"
            worldT={worldT}
            clockH={9}
            clockM={isFrozen ? 17 : 16}
            clockS={isFrozen ? 0 : lerp(58.5, 59.99, preFreezeP)}
            trainX={1545}
            trainDerail={1}
            fireball={fireVal}
            debrisProgress={debrisP}
            crowdPanic={1}
            showOfficer
            veil={isFrozen ? 0.38 : 0.3}
          >
            {/* ONLY Tariq moves after 00:20.0! */}
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 785,
                y: 862 - 140 * 0.92,
                scale: 0.92,
                facing: tariqYaw >= 0 ? 1 : -1,
                yaw: tariqYaw,
                tilt: lerp(-18, 0, armLower),
                headTilt: lerp(-10, 3, armLower),
                look: headScan,
                armR: { a: lerp(126, 20, armLower), b: lerp(56, 12, armLower) },
                armL: { a: lerp(108, 28, armLower), b: lerp(44, 34, armLower) },
                expr: postFreezeT > 1.2 ? 'worried' : 'shock',
                blink: postFreezeT > 0.7 && postFreezeT < 0.86 ? 1 : autoBlink(postFreezeT, 3.0, 0.4),
                breathOffset: breath(t, 2.8, 2.2),
                mouthOpen: 0,
                hasWatch: postFreezeT > 2.5,
              }}
            />
          </StationSet>
          {/* Subtle cool stillness tint at exact freeze moment */}
          {isFrozen ? (
            <rect x={-200} y={-200} width={2320} height={1480} fill="#7CA8D8" opacity={0.07} />
          ) : null}
        </g>
      );
    }

    case 'S08': {
      // MACRO WATCH REVEAL (00:26.2 - 00:35.0): Black watch on wrist, "ثلاث رجعات", pulsing red heartbeat button!
      const camZoom = lerp(0.92, 1.08, easeOut(clamp(lt / 7.5)));
      const fingerApproach = easeInOut(clamp((lt - 7.2) / 1.5));
      return (
        <g transform={camT(960, 540, camZoom)}>
          {/* Softly blurred frozen amber station backdrop */}
          <g filter="url(#afBlur10)" opacity={0.55}>
            <rect x={-100} y={-100} width={2120} height={1280} fill="#14111D" />
            <circle cx={1420} cy={380} r={320} fill="url(#afFire)" opacity={0.5} />
            <circle cx={420} cy={280} r={260} fill="url(#afWarm)" opacity={0.35} />
          </g>
          <BlackWatchMacro
            cx={940}
            cy={540}
            scale={1.12}
            label="ثلاث رجعات"
            sublabel="03 / 03"
            pulseT={t}
            screenOn={lt > 0.9}
          />
          {/* Right hand reaching toward the pulsing red button at end of shot */}
          {fingerApproach > 0.01 ? (
            <g transform={`translate(${lerp(1780, 1080, fingerApproach)} ${lerp(820, 665, fingerApproach)})`}>
              <path d="M 40 -26 L 620 45 L 600 185 L 20 85 Z" fill="#2B2838" stroke={NOIR.ink} strokeWidth={8} />
              <ellipse cx={-35} cy={14} rx={72} ry={46} fill="#F3E9DB" stroke={NOIR.ink} strokeWidth={7} />
              <rect x={-135} y={-12} width={108} height={36} rx={18} fill="#F3E9DB" stroke={NOIR.ink} strokeWidth={7} />
            </g>
          ) : null}
        </g>
      );
    }

    case 'S09': {
      // Press red button (00:35.0) -> violent reverse rewind vortex!
      const press = clamp(lt / 0.25);
      const revP = clamp((lt - 0.35) / 1.85);
      return (
        <g>
          {lt < 0.55 ? (
            <g transform={camT(960, 560, lerp(1.12, 1.24, press))}>
              <rect x={-100} y={-100} width={2120} height={1280} fill="#100D18" />
              <BlackWatchMacro
                cx={940}
                cy={540}
                scale={1.14}
                label="ثلاث رجعات"
                sublabel="REWINDING"
                pulseT={t}
                buttonPressed={press}
              />
              <g transform={`translate(${lerp(1080, 1020, press)} ${lerp(665, 652, press)})`}>
                <rect x={-110} y={-12} width={120} height={36} rx={18} fill="#F3E9DB" stroke={NOIR.ink} strokeWidth={7} />
                <ellipse cx={12} cy={14} rx={70} ry={46} fill="#F3E9DB" stroke={NOIR.ink} strokeWidth={7} />
              </g>
            </g>
          ) : (
            /* World sucking backward in reverse! */
            <g transform={camT(960, 540, lerp(1.38, 0.96, revP), lerp(0, -4, Math.sin(revP * Math.PI)))}>
              <StationSet
                id="s09"
                worldT={lerp(20, 0, revP)}
                clockH={9}
                clockM={Math.floor(lerp(17, 9, revP))}
                clockS={Math.floor(lerp(60, 0, revP)) % 60}
                trainX={lerp(1525, -1350, easeInOut(revP))}
                trainDerail={lerp(1, 0, clamp(revP * 2.2))}
                fireball={lerp(1, 0, clamp(revP * 2.5))}
                debrisProgress={lerp(0.94, 0, clamp(revP * 2.2))}
              />
              <TapeLines t={t} intensity={1.2} />
            </g>
          )}
          {lt > 0.25 && lt < 0.65 ? (
            <rect x={0} y={0} width={1920} height={1080} fill="#FFE4B5" opacity={clamp(1 - Math.abs(lt - 0.42) * 5) * 0.72} />
          ) : null}
        </g>
      );
    }

    // -------------------------------------------------------------------------
    // ACT 2: LOOP 1 — SAVING SARA AT PREVIOUS STATION (00:37.2 - 02:10.5)
    // -------------------------------------------------------------------------
    case 'S10': {
      // RESET LANDMARK #1: Arched Station Entrance, wall clock clearly at 09:09!
      const openEyes = clamp(lt / 0.35);
      const camCx = kf(lt, [[0, 680], [2.4, 960], [6.0, 1080]]);
      const camZoom = kf(lt, [[0, 1.38], [2.8, 1.05], [6.0, 1.15]]);
      return (
        <g transform={camT(camCx, 540, camZoom)}>
          <StationSet id="s10" worldT={t - 37.2} clockH={9} clockM={9} clockS={Math.floor(lt)} showOfficer>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 615,
                y: 855 - 140 * 0.88,
                scale: 0.88,
                facing: 1,
                yaw: kf(lt, [[0, 0.2], [2.5, 0.65]]),
                look: kf(lt, [[0, 0], [1.8, 0.85]]),
                headTilt: kf(lt, [[0, 4], [2.0, -10]]),
                armL: { a: 20, b: 14 },
                armR: { a: 18, b: 10 },
                expr: 'shock',
                blink: 1 - openEyes,
                breathOffset: breath(t, 3.6, 2.5),
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </StationSet>
          {/* Highlight insert zoom cue on 09:09 clock */}
          {lt > 2.2 ? (
            <g transform="translate(1520 215)" opacity={clamp((lt - 2.2) * 2)}>
              <rect x={-165} y={-68} width={330} height={136} rx={14} fill="#0D0B14" fillOpacity={0.86} stroke="#F5A64A" strokeWidth={3} />
              <StationClock x={-96} y={0} r={44} hours={9} minutes={9} seconds={Math.floor(lt)} glow={false} />
              <text x={44} y={-4} textAnchor="middle" fill="#F5A64A" fontSize={36} fontWeight={700} className="font-mono-tab">
                09:09
              </text>
              <text x={44} y={32} textAnchor="middle" fill="#D8CFC2" fontSize={19} className="font-ar">
                باقي ٨ دقائق
              </text>
            </g>
          ) : null}
        </g>
      );
    }

    case 'S11': {
      // Phone Buzz Macro Insert: Sara SMS «أنا بالقطار، باقي شوي وأوصل»
      const buzz = lt < 2.2 ? t : 0;
      return (
        <g transform={camT(960, 540, lerp(0.95, 1.05, clamp(lt / 7.3)))}>
          <g filter="url(#afBlur10)" opacity={0.45}>
            <StationSet id="s11bg" worldT={t - 37.2} clockH={9} clockM={9} clockS={6} showCrowd={false} />
          </g>
          <SmartphoneMacro
            cx={960}
            cy={540}
            scale={1.12}
            sender="سارة"
            message={'أنا بالقطار،\nباقي شوي وأوصل'}
            timeText="09:09"
            buzzT={buzz}
          />
        </g>
      );
    }

    case 'S12': {
      // Macro Watch Update: «باقي رجعتين»
      return (
        <g transform={camT(960, 540, lerp(1.0, 1.1, clamp(lt / 4.5)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#100D17" />
          <Glow x={960} y={540} r={520} kind="warm" o={0.22} />
          <BlackWatchMacro
            cx={960}
            cy={540}
            scale={1.12}
            label="باقي رجعتين"
            sublabel="02 / 03"
            pulseT={t}
          />
        </g>
      );
    }

    case 'S13': {
      // SPLIT SCREEN: Tariq urgently calling Sara (seated on moving train)!
      // STRICT LIP SYNC on Sara (58.0-60.2, 66.8-67.9) and Tariq (61.0-63.6)!
      const saraWorried = t > 63.4;
      return (
        <g>
          {/* LEFT HALF: Tariq on station platform */}
          <g>
            <rect x={0} y={0} width={960} height={1080} fill="#1A1624" />
            <Glow x={480} y={240} r={420} kind="warm" o={0.34} />
            <Actor
              look={LOOKS.tariq}
              shadow={0}
              pose={{
                ...basePose,
                x: 470,
                y: 1090,
                scale: 2.85,
                facing: 1,
                yaw: 0.42,
                look: 0.35,
                armR: { a: 84, b: 86 },
                armL: { a: 28, b: 42 },
                expr: t > 60.5 ? 'determined' : 'worried',
                blink: blinkT,
                breathOffset: breath(t, 3.2, 2.2),
                mouthOpen: tariqTalk,
                hasWatch: true,
              }}
            />
            {/* Phone pressed by Tariq's ear */}
            <rect x={548} y={520} width={34} height={74} rx={8} fill="#11131C" stroke={NOIR.ink} strokeWidth={4} transform="rotate(-14 565 557)" />
          </g>

          {/* RIGHT HALF: Sara inside warm moving train carriage */}
          <g transform="translate(960 0)">
            <rect x={0} y={0} width={960} height={1080} fill="#252130" />
            {/* Moving dusk window behind Sara */}
            <rect x={110} y={140} width={740} height={410} rx={24} fill="#3B2B42" stroke={NOIR.ink} strokeWidth={10} />
            {[0, 1, 2].map((i) => {
              const bx = 900 - (((t * 480 + i * 340) % 1080));
              return <rect key={i} x={bx} y={260} width={75} height={290} fill="#1E182B" opacity={0.65} />;
            })}
            <Glow x={480} y={280} r={440} kind="warm" o={0.3} />
            <Actor
              look={LOOKS.sara}
              shadow={0}
              pose={{
                ...basePose,
                x: 490,
                y: 1090,
                scale: 2.75,
                facing: -1,
                yaw: -0.4,
                look: -0.3,
                armL: { a: 82, b: 86 },
                expr: saraWorried ? 'worried' : 'happy',
                blink: autoBlink(t, 4.1, 1.4),
                breathOffset: breath(t, 2.5, 1.8),
                mouthOpen: saraTalk,
              }}
            />
            <rect x={378} y={530} width={32} height={70} rx={8} fill="#141724" stroke={NOIR.ink} strokeWidth={4} transform="rotate(14 394 565)" />
          </g>

          {/* Clean noir center split divider */}
          <line x1={960} y1={0} x2={960} y2={1080} stroke={NOIR.ink} strokeWidth={12} />
          <line x1={960} y1={0} x2={960} y2={1080} stroke="#F5A64A" strokeWidth={2.5} opacity={0.55} />
        </g>
      );
    }

    case 'S14': {
      // Medium at Control Room Door: Tariq sprints up pleading; Officer dismisses him!
      const runP = clamp(lt / 1.8);
      const tariqX = lerp(920, 1345, easeOut(runP));
      const officerWave = clamp((lt - 2.6) / 1.4);
      return (
        <g transform={camT(1420, 620, lerp(1.32, 1.44, clamp(lt / 6.0)))}>
          <StationSet id="s14" worldT={t - 37.2} clockH={9} clockM={11} clockS={15 + Math.floor(lt)}>
            {/* Tariq running up and stopping to gesture urgently */}
            <Actor
              look={LOOKS.tariq}
              pose={
                runP < 0.96
                  ? runPose(tariqX, 850, 0.88, 1, { expr: 'worried', hasWatch: true })
                  : {
                      ...basePose,
                      x: 1345,
                      y: 850 - 140 * 0.88,
                      groundY: 850,
                      scale: 0.88,
                      facing: 1,
                      yaw: 0.75,
                      tilt: 6,
                      armR: { a: 74 + Math.sin(t * 7) * 8, b: 36 },
                      armL: { a: 40, b: 24 },
                      expr: 'worried',
                      blink: blinkT,
                      hasWatch: true,
                      mouthOpen: 0,
                    }
              }
            />
            {/* Officer blocking Control Room door, shaking head & waving him away */}
            <Actor
              look={LOOKS.officer}
              pose={{
                ...basePose,
                x: 1510,
                y: 846 - 140 * 0.9,
                groundY: 846,
                scale: 0.9,
                facing: -1,
                yaw: -0.7,
                headTilt: Math.sin(t * 5) * 6 * officerWave,
                armL: { a: lerp(16, 86, officerWave), b: lerp(8, 22, officerWave) },
                expr: 'determined',
                blink: autoBlink(t, 4.4, 2.0),
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S15': {
      // Wide False Relief: Departure monitor shows Sara's train stopped at previous station + SMS «نزلت»!
      const relief = clamp((lt - 4.4) / 0.8);
      return (
        <g transform={camT(980, 520, lerp(1.04, 1.18, clamp(lt / 8.0)))}>
          <StationSet id="s15" worldT={t - 37.2} clockH={9} clockM={13} clockS={Math.floor(lt)} adScreenMode="trainSafe" showOfficer>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 980,
                y: 858 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.25,
                look: 0.1,
                headTilt: lerp(-8, 2, relief),
                armR: { a: 42, b: 64 },
                expr: relief > 0.4 ? 'happy' : 'neutral',
                blink: blinkT,
                breathOffset: brT,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </StationSet>
          {/* Floating sleek SMS popup when Sara replies «نزلت» */}
          {lt > 4.2 ? (
            <g transform="translate(1320 610)" opacity={clamp((lt - 4.2) * 2.5)}>
              <rect x={-165} y={-52} width={330} height={104} rx={16} fill="#141824" stroke="#3FD68B" strokeWidth={3} />
              <text x={132} y={-10} textAnchor="end" fill="#6EE7B7" fontSize={22} fontWeight={700} className="font-ar">
                سارة
              </text>
              <text x={132} y={30} textAnchor="end" fill="#F4ECDE" fontSize={30} fontWeight={800} className="font-ar">
                نزلت.
              </text>
            </g>
          ) : null}
        </g>
      );
    }

    case 'S16': {
      // Temporal Fracture: Watch digits glitch wildly, then blue cracks spiderweb across ceiling!
      const glitchPhase = lt < 3.4;
      const crackP = clamp((lt - 3.4) / 4.2);
      const sh = shake(lt, 3.6, 0.5, 11);
      if (glitchPhase) {
        return (
          <g transform={camT(960, 540, lerp(1.06, 1.15, clamp(lt / 3.4)))}>
            <rect x={-100} y={-100} width={2120} height={1280} fill="#0F0D18" />
            <BlackWatchMacro
              cx={960}
              cy={540}
              scale={1.12}
              label={Math.floor(lt * 10) % 2 === 0 ? 'ERR // 88' : '؟؟ : ؟؟'}
              sublabel="TIMELINE DRIFT"
              pulseT={t}
              glitch={clamp((lt - 0.6) / 1.4)}
              accentColor="#60B5FF"
            />
          </g>
        );
      }
      return (
        <g transform={camT(990 + sh.x, 470 + sh.y, lerp(1.05, 1.16, crackP))}>
          <StationSet id="s16" worldT={t - 37.2} clockH={9} clockM={14} clockS={20} riftCrack={crackP} crowdPanic={crackP} showOfficer>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 920,
                y: 858 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.35,
                headTilt: -18,
                look: 0.2,
                armL: { a: 45, b: 36 },
                expr: 'shock',
                blink: 0,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S17': {
      // Platform edge vanishes under Officer's feet (Lip Sync: «الأرض!») & Blue Rift drags distant train!
      const vanish = easeInOut(clamp((lt - 1.2) / 4.8));
      const sh = shake(lt, 1.4, 2.2, 16);
      return (
        <g transform={camT(1060 + sh.x, 560 + sh.y, lerp(1.02, 1.1, clamp(lt / 8.4)))}>
          <StationSet
            id="s17"
            worldT={t - 37.2}
            clockH={9}
            clockM={14}
            clockS={32}
            riftCrack={1}
            platformVanish={vanish}
            trainX={lerp(-250, 960, easeIn(clamp((lt - 3.6) / 4.4)))}
            crowdPanic={1}
          >
            {/* Officer shouting «الأرض!» (91.6-92.6) and stumbling back from vanishing concrete */}
            <Actor
              look={LOOKS.officer}
              pose={{
                ...basePose,
                x: lerp(1420, 1210, vanish),
                y: 842 - 140 * 0.86,
                scale: 0.86,
                facing: -1,
                yaw: -0.65,
                tilt: lerp(0, -18, vanish),
                armL: { a: 112, b: 28 },
                armR: { a: 96, b: 20 },
                expr: 'shock',
                blink: 0,
                mouthOpen: officerTalk,
              }}
            />
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: lerp(880, 740, vanish),
                y: 858 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.65,
                tilt: -10,
                expr: 'shock',
                blink: 0,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S18': {
      // Ad Screen Close-Up: Live feed shows Sara at Station 2 with Blue Rift opening behind her!
      const riftGrow = clamp((lt - 1.4) / 4.5);
      const camZoom = lerp(1.02, 1.18, clamp(lt / 12.6));
      return (
        <g transform={camT(960, 540, camZoom)}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#0D0C14" />
          {/* Huge station digital display frame */}
          <rect x={240} y={120} width={1440} height={760} rx={22} fill="#121622" stroke="#30384D" strokeWidth={12} />
          <rect x={275} y={155} width={1370} height={690} rx={12} fill="#0D1626" />
          {/* Station 2 platform inside feed */}
          <rect x={275} y={620} width={1370} height={225} fill="#1E202C" />
          <BlueRift x={1180} y={480} scale={1.15} open={riftGrow} t={t} rotate={8} />
          {/* Sara turning in terror as blue light opens behind her */}
          <Actor
            look={LOOKS.sara}
            pose={{
              ...basePose,
              x: 780,
              y: 690 - 140 * 1.15,
              scale: 1.15,
              facing: 1,
              yaw: 0.6,
              look: 0.7,
              armR: { a: 94, b: 48 },
              expr: 'shock',
              blink: 0,
              mouthOpen: 0,
            }}
          />
          {/* Live feed corner header */}
          <rect x={1230} y={185} width={375} height={54} rx={8} fill="#0B0E18" opacity={0.85} />
          <text x={1580} y={221} textAnchor="end" fill="#93C5FD" fontSize={26} fontWeight={700} className="font-ar">
            المحطة الثانية — كاميرا الرصيف
          </text>
          {/* Foreground dark blurred Tariq silhouette holding phone in horror */}
          <Foreground blur={6}>
            <g transform="translate(260 950)" opacity={0.7}>
              <circle cx={0} cy={-180} r={75} fill="#0C0A12" />
              <path d="M -110 -100 Q 0 -130 110 -100 L 140 240 L -140 240 Z" fill="#0C0A12" />
            </g>
          </Foreground>
        </g>
      );
    }

    case 'S19': {
      // Behind Control Room Glass: Older Tariq silently mouths «اتبع الشنطة» (118.2-121.8)!
      const lightFlood = clamp(lt / 8.5) * 0.25;
      return (
        <g transform={camT(960, 520, lerp(1.0, 1.26, clamp(lt / 10.4)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#141824" />
          {/* Control room window frame */}
          <rect x={290} y={110} width={1340} height={830} rx={16} fill="#131D2D" stroke="#2D374B" strokeWidth={18} />
          <Glow x={960} y={480} r={480} kind="blue" o={0.32 + lightFlood} />
          <Actor
            look={LOOKS.olderTariq}
            shadow={0}
            pose={{
              ...basePose,
              x: 960,
              y: 1120,
              scale: 3.05,
              facing: 1,
              yaw: 0.08,
              look: 0,
              expr: 'determined',
              blink: autoBlink(t, 5.0, 0.2),
              mouthOpen: olderTalk, // Silent lip-read!
              breathOffset: breath(t, 2.2, 2.0),
            }}
          />
          {/* Thick glass reflection */}
          <path d="M 340 130 L 660 130 L 340 620 Z" fill="#FFFFFF" opacity={0.07} />
          {/* Subtle visual focus cue when silently mouthing «اتبع الشنطة» */}
          {t >= 118.0 ? (
            <g transform="translate(960 880)" opacity={clamp((t - 118.0) * 2)}>
              <rect x={-190} y={-42} width={380} height={84} rx={12} fill="#090B14" fillOpacity={0.82} stroke="#60B5FF" strokeWidth={2.5} />
              <text x={0} y={14} textAnchor="middle" fill="#D6F0FF" fontSize={36} fontWeight={800} className="font-ar">
                «اتبع الشنطة»
              </text>
            </g>
          ) : null}
        </g>
      );
    }

    case 'S20': {
      // Medium: Grey Coat Man weaving through panicked crowd with glowing silver briefcase -> Loop 2 Press!
      const greyX = lerp(1280, 620, clamp(lt / 6.2));
      const pressPhase = lt > 6.0;
      if (pressPhase) {
        const revP = clamp((lt - 6.3) / 2.0);
        return (
          <g>
            <g transform={camT(960, 540, lerp(1.08, 1.28, clamp((lt - 6.0) / 0.4)))}>
              <rect x={-100} y={-100} width={2120} height={1280} fill="#0E0D17" />
              <BlackWatchMacro
                cx={960}
                cy={540}
                scale={1.12}
                label="باقي رجعتين"
                sublabel="REWIND #2"
                pulseT={t}
                buttonPressed={1}
              />
            </g>
            {revP > 0 ? <TapeLines t={t} intensity={1.3} /> : null}
            {revP > 0.65 ? <rect x={0} y={0} width={1920} height={1080} fill="#93C5FD" opacity={(revP - 0.65) * 2.5} /> : null}
          </g>
        );
      }
      return (
        <g transform={camT(lerp(1160, 760, clamp(lt / 5.5)), 660, 1.38)}>
          <StationSet
            id="s20"
            worldT={t - 37.2}
            clockH={9}
            clockM={15}
            clockS={4}
            riftCrack={1}
            crowdPanic={1}
            greyManX={greyX}
          />
        </g>
      );
    }

    // -------------------------------------------------------------------------
    // ACT 3: LOOP 2 — FOLLOWING UNDERGROUND TO THE 10-MONITOR VAULT (02:10.5 - 03:02.8)
    // -------------------------------------------------------------------------
    case 'S21': {
      // RESET LANDMARK #2: Same 09:09 Entrance, Watch reads «باقي رجعة واحدة», Tariq scans with sharp focus!
      const watchCut = lt > 4.2;
      if (watchCut) {
        return (
          <g transform={camT(960, 540, lerp(1.0, 1.12, clamp((lt - 4.2) / 3.0)))}>
            <rect x={-100} y={-100} width={2120} height={1280} fill="#0F0D16" />
            <BlackWatchMacro
              cx={960}
              cy={540}
              scale={1.14}
              label="باقي رجعة واحدة"
              sublabel="01 / 03"
              pulseT={t}
              accentColor="#FF6B5A"
            />
          </g>
        );
      }
      return (
        <g transform={camT(lerp(720, 960, clamp(lt / 4.2)), 560, lerp(1.26, 1.04, clamp(lt / 4.2)))}>
          <StationSet
            id="s21"
            worldT={t - 130.5}
            clockH={9}
            clockM={9}
            clockS={Math.floor(lt)}
            greyManX={lerp(1120, 860, clamp(lt / 4.2))}
            showOfficer
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 615,
                y: 855 - 140 * 0.88,
                scale: 0.88,
                facing: 1,
                yaw: 0.72,
                look: 0.85,
                expr: 'determined', // Changed from shocked in Loop 1 -> focused in Loop 2!
                blink: blinkT,
                breathOffset: brT,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </StationSet>
        </g>
      );
    }

    case 'S22': {
      // Shadowing Grey Coat Man past Officer toward Maintenance Door 6!
      const p = clamp(lt / 7.4);
      const greyX = lerp(840, 385, easeInOut(p));
      const tariqX = lerp(1120, 585, easeInOut(p));
      return (
        <g transform={camT(lerp(960, 480, p), 590, lerp(1.12, 1.38, p))}>
          <StationSet id="s22" worldT={t - 130.5} clockH={9} clockM={10} clockS={12 + Math.floor(lt)} showOfficer greyManX={greyX}>
            <Actor
              look={LOOKS.tariq}
              pose={walkPose(tariqX, 855, 0.88, -1, { expr: 'determined', hasWatch: true })}
            />
          </StationSet>
        </g>
      );
    }

    case 'S23': {
      // Close-up on Maintenance Door 6 latching shut — bright cobalt glow leaking through crack!
      const gap = lerp(145, 18, easeInOut(clamp(lt / 5.2)));
      const pulse = 0.65 + 0.35 * Math.sin(t * 7.2);
      return (
        <g transform={camT(960, 540, lerp(1.0, 1.12, clamp(lt / 6.0)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#1B1926" />
          {/* Stenciled number 6 header */}
          <rect x={850} y={85} width={220} height={95} rx={10} fill="#13121B" stroke="#F5A64A" strokeWidth={4} />
          <text x={960} y={154} textAnchor="middle" fill="#F5A64A" fontSize={62} fontWeight={800} className="font-mono-tab">
            6
          </text>
          {/* Steel door frame */}
          <rect x={540} y={205} width={840} height={875} fill="#091324" stroke={NOIR.ink} strokeWidth={12} />
          {/* Blue glow pouring through narrow crack */}
          <rect x={540} y={205} width={gap} height={875} fill="#4DA6FF" opacity={0.75 * pulse} />
          <Glow x={540 + gap / 2} y={620} r={340} kind="blue" o={0.62 * pulse} />
          {/* Heavy closing steel door leaf */}
          <rect x={540 + gap} y={205} width={840 - gap} height={875} fill="#2A2C39" stroke={NOIR.ink} strokeWidth={10} />
          <rect x={590 + gap} y={265} width={720 - gap} height={740} fill="#21232F" stroke="#3D4052" strokeWidth={4} />
          {/* Metal handle */}
          <rect x={580 + gap} y={620} width={78} height={24} rx={8} fill="#8C94A8" stroke={NOIR.ink} strokeWidth={4} />
        </g>
      );
    }

    case 'S24': {
      // Descending claustrophobic underground concrete stairwell!
      const p = clamp(lt / 6.8);
      const tx = lerp(340, 1260, p);
      const stepGround = (x: number) => 320 + clamp((x - 260) / 150, 0, 9) * 74;
      const vibe = lerp(0.25, 1.0, p);
      return (
        <g transform={camT(lerp(560, 1180, p), lerp(390, 690, p), 1.14)}>
          <UndergroundStairwell id="s24" t={t} vibe={vibe}>
            <Actor
              look={LOOKS.tariq}
              pose={walkPose(tx, stepGround(tx), 0.85, 1, {
                expr: 'worried',
                tilt: 10,
                hasWatch: true,
              })}
            />
          </UndergroundStairwell>
        </g>
      );
    }

    case 'S25': {
      // Entering the 10-Monitor Underground Vault! Briefcase is socket-locked in Grey Coat Man's gripping hand.
      const camZoom = kf(lt, [[0, 1.0], [4.5, 1.05], [7.2, 1.45], [12.5, 1.32]]);
      const camCx = kf(lt, [[0, 920], [5.0, 560], [12.5, 620]]);
      const camCy = kf(lt, [[0, 540], [5.5, 430], [12.5, 470]]);
      const scanLook = kf(lt, [[0, 0.25], [3.2, 0.7], [6.4, -0.35], [9.6, 0.55], [12.5, 0.25]]);
      return (
        <g transform={camT(camCx, camCy, camZoom)}>
          <TemporalVaultSet id="s25" t={t} countdownSec={58 - lt}>
            <Actor
              look={LOOKS.tariq}
              pose={
                lt < 2.2
                  ? walkPose(lerp(140, 390, lt / 2.2), 895, 0.88, 1, { expr: 'shock', hasWatch: true })
                  : {
                      ...basePose,
                      x: 390,
                      y: 895 - 140 * 0.88,
                      groundY: 895,
                      scale: 0.88,
                      facing: 1,
                      yaw: 0.55,
                      look: scanLook,
                      headTilt: kf(lt, [[2.2, -10], [6.0, -4], [9.5, -12], [12.5, -6]]),
                      expr: 'shock',
                      blink: blinkT,
                      breathOffset: brT,
                      hasWatch: true,
                      mouthOpen: 0,
                    }
              }
            />
            <Actor
              look={LOOKS.greyMan}
              pose={{
                ...basePose,
                x: 820,
                y: 880 - 140 * 0.86,
                groundY: 880,
                scale: 0.86,
                facing: -1,
                yaw: -0.6,
                look: kf(lt, [[0, -0.2], [5.0, -0.65], [9.0, -0.4]]),
                armL: { a: -6, b: 14 },
                armR: { a: 8, b: 12 },
                handR: 'grip',
                heldPropR: {
                  kind: 'silverBriefcase',
                  gripState: 'gripping',
                  scale: 0.92,
                  glow: 0.95,
                  gravityAligned: true,
                },
                expr: 'determined',
                breathOffset: brT * 0.8,
                mouthOpen: 0,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S26': {
      // Grey Coat Man lowers briefcase, explicitly opens fingers to release it from exact hand anchor, turns, and bolts out!
      const s26 = getS26BriefcaseState(lt);
      const fleeP = clamp((lt - 2.2) / 2.6);
      return (
        <g transform={camT(lerp(720, 620, fleeP), 610, 1.24)}>
          <TemporalVaultSet id="s26" t={t} countdownSec={46 - lt}>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 420,
                y: 895 - 140 * 0.88,
                groundY: 895,
                scale: 0.88,
                facing: 1,
                yaw: 0.72,
                armR: { a: 68, b: 14 },
                expr: 'shock',
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
            {s26.greyManPose ? <Actor look={LOOKS.greyMan} pose={s26.greyManPose} /> : null}
            {/* Silver briefcase rendered independently ONLY after explicit finger release from exact world hand anchor */}
            {s26.floorCasePos ? (
              <SilverBriefcaseProp
                x={s26.floorCasePos.x}
                y={s26.floorCasePos.y}
                scale={0.92 * 0.86}
                glow={1}
              />
            ) : null}
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S27': {
      // MACRO INSERT: Open silver briefcase revealing pulsing Metallic Heart Core (+15 Years / 2041)!
      return (
        <g transform={camT(960, 540, lerp(0.96, 1.14, clamp(lt / 7.3)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#0D0F18" />
          <MetallicHeartCore cx={960} cy={555} scale={1.14} t={t} />
        </g>
      );
    }

    default:
      return null;
  }
};
