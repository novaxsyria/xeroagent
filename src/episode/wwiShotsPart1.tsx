import React from 'react';
import { clamp, easeInOut, lerp } from '../engine/anim';
import { Camera } from '../engine/room';
import {
  Actor,
  FORE_ARM,
  HAND_GRIP_OFFSET,
  idlePose,
  LEG_LEN,
  limbSpread,
  UPPER_ARM,
  walkPose,
} from '../engine/rig';
import {
  ArchivalMapFrame,
  ArchivalMapHeader,
  BeirutHomeSet,
  BeirutPrintshopSet,
  DesertFrontSet,
  getBeirutDrawerKnobPos,
  HistoricalDramaBadge,
  LocationCard,
  MapArrow,
  RtlCard,
  RtlText,
  WesternTrenchSet,
} from '../engine/sets/wwiSets';
import { WWI_LOOKS } from './wwiCast';
import { isWwiSpeakerTalking } from './wwiTimelineData';

const INK = '#131118';

/**
 * Exact 2-bone arm IK solver matching `rig.tsx` shoulder & grip-center geometry.
 * Ensures hands physically contact props/knobs/surfaces (drawer knob, letter, mattress edge)
 * without hovering or clipping.
 */
export const solveArmToWorldTarget = (
  actorX: number,
  feetY: number,
  scale: number,
  facing: 1 | -1,
  yaw: number,
  side: 'L' | 'R',
  targetX: number,
  targetY: number,
  tiltDeg = 0,
  poseYOverride?: number,
): { a: number; b: number } => {
  const poseY = poseYOverride ?? feetY - LEG_LEN * scale;
  const sp = limbSpread(clamp(yaw, -1, 1));
  const shLocalX = (side === 'L' ? -40 : 40) * sp + clamp(yaw, -1, 1) * 5;
  const shLocalY = -104;

  // Express target in hip-local space, then inverse-rotate by -tiltDeg into un-tilted torso space
  const hx = (targetX - actorX) / scale;
  const hy = (targetY - poseY) / scale;
  const r = (-tiltDeg * Math.PI) / 180;
  const tx = hx * Math.cos(r) - hy * Math.sin(r);
  const ty = hx * Math.sin(r) + hy * Math.cos(r);

  const dx = tx - shLocalX;
  const dy = ty - shLocalY;
  const l1 = UPPER_ARM;
  const l2 = FORE_ARM + HAND_GRIP_OFFSET;
  const dist = clamp(Math.hypot(dx, dy), 22, l1 + l2 - 0.5);

  const baseAngle = Math.atan2(facing * dx, dy);
  const cosAlpha = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const cosBeta = clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);

  const aRad = baseAngle - Math.acos(cosAlpha);
  const bRad = Math.PI - Math.acos(cosBeta);
  return {
    a: (aRad * 180) / Math.PI,
    b: (bRad * 180) / Math.PI,
  };
};

/**
 * Renders WWI Episode Acts 1–4 (Shots W01–W19, 00:00.0 – 03:41.5).
 * Every shot enforces:
 * - Shared RTL text/card engine (`RtlText`/`RtlCard`/`ArchivalMapHeader`) with zero clipping
 * - Locked period character identities (zero beard on Mother, zero glasses on Yusuf)
 * - Meaningful narration-synced visual progression every ~3s (strictly <= 5s max)
 */
export const renderWwiShotPart1 = (
  shotId: string,
  t: number,
  lt: number,
): React.ReactNode | null => {
  const talk = (sp: 'mother' | 'yusuf' | 'maryam' | 'newWorker') =>
    isWwiSpeakerTalking(sp, t) ? 0.52 + 0.35 * Math.abs(Math.sin(t * 15)) : 0;

  switch (shotId) {
    // W01 (0.0 - 4.8): Entering Beirut home holding warm loaf of bread, imagining sharing it with Maryam
    case 'W01': {
      const p = clamp(lt / 4.8, 0, 1);
      const yusufX = lerp(1640, 1385, easeInOut(p));
      const motherTurn = easeInOut(clamp((lt - 1.4) / 2.2, 0, 1));
      const yusufPose = walkPose(
        yusufX,
        855,
        1.0,
        -1,
        {
          expr: 'calmSmile',
          handR: 'grip',
          heldPropR: { kind: 'breadLoaf', scale: 1.06, gripState: 'gripping' },
        },
        185,
        0,
        { loadedArm: 'near' },
      );
      const motherPose = idlePose(1085, 848, 0.94, 1, t, {
        expr: 'sad',
        yaw: lerp(0.22, 0.62, motherTurn),
        look: lerp(0.1, 0.65, motherTurn),
        headTilt: lerp(5, 2, motherTurn),
        armR: { a: lerp(6, 20, motherTurn), b: lerp(14, 28, motherTurn) },
      });
      return (
        <Camera x={lerp(1080, 960, easeInOut(p))} y={540} z={lerp(1.12, 1.03, p)}>
          <BeirutHomeSet t={t} eraMute={0.85} drawerOpen={0} hasHeirloomLamp={false} flourLevel={0.18} />
          <Actor look={WWI_LOOKS.mother} pose={motherPose} />
          <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
          {/* Gentle thought vignette: splitting the warm loaf into two halves */}
          <g
            opacity={clamp((lt - 1.6) / 1.0, 0, 0.88) * (1 - clamp((lt - 4.1) / 0.7, 0, 1))}
            transform={`translate(930 ${lerp(245, 222, clamp((lt - 1.6) / 2.4, 0, 1))})`}
          >
            <ellipse cx={0} cy={0} rx={126} ry={52} fill="#161318" fillOpacity={0.82} stroke="#D9A86C" strokeOpacity={0.55} strokeWidth={2.2} />
            <ellipse cx={-32 - clamp((lt - 2.3) / 1.4, 0, 1) * 10} cy={0} rx={36} ry={17} fill="#C68443" stroke={INK} strokeWidth={2.5} />
            <ellipse cx={32 + clamp((lt - 2.3) / 1.4, 0, 1) * 10} cy={0} rx={36} ry={17} fill="#D49552" stroke={INK} strokeWidth={2.5} />
          </g>
        </Camera>
      );
    }

    // W02 (4.8 - 9.2): Yusuf extends bread loaf -> Mother's gaze & hand reach toward loaf -> «ليه جبت واحد كامل؟ إحنا اثنين»
    case 'W02': {
      const p = clamp(lt / 4.4, 0, 1);
      const offer = easeInOut(clamp(lt / 1.5, 0, 1));
      const reaction = easeInOut(clamp((lt - 1.8) / 1.6, 0, 1));
      // Mother reaches naturally toward the offered bread loaf while looking directly at it
      const motherReachArm = solveArmToWorldTarget(
        1020,
        850,
        1.0,
        1,
        0.65,
        'R',
        lerp(1110, 1178, offer * (1 - reaction * 0.25)),
        lerp(720, 672, offer),
      );
      const motherPose = idlePose(1020, 850, 1.0, 1, t, {
        expr: 'sad',
        yaw: 0.65,
        look: 0.75,
        headTilt: lerp(3, 8, reaction),
        mouthOpen: talk('mother'),
        armL: { a: 14, b: 26 },
        armR: motherReachArm,
        handR: 'open',
      });
      const yusufPose = idlePose(1335, 855, 1.02, -1, t, {
        expr: reaction > 0.45 ? 'worried' : 'calmSmile',
        yaw: -0.58,
        look: -0.5,
        headTilt: lerp(0, 6, reaction),
        armR: { a: lerp(28, 42, offer) - reaction * 10, b: lerp(48, 58, offer) },
        handR: 'grip',
        heldPropR: { kind: 'breadLoaf', scale: 1.06, gripState: 'gripping' },
      });
      return (
        <Camera x={lerp(1155, 1135, p)} y={525} z={lerp(1.18, 1.3, easeInOut(p))}>
          <BeirutHomeSet t={t} eraMute={0.88} drawerOpen={0} hasHeirloomLamp={false} flourLevel={0.18} />
          <Actor look={WWI_LOOKS.mother} pose={motherPose} />
          <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
        </Camera>
      );
    }

    // W03 (9.2 - 13.0): Yusuf turns to Maryam's empty chair by arched window — «وين مريم؟»
    case 'W03': {
      const p = clamp(lt / 3.8, 0, 1);
      const turnChair = easeInOut(clamp(lt / 1.4, 0, 1));
      const yusufPose = idlePose(1250, 855, 1.0, -1, t, {
        expr: 'worried',
        yaw: lerp(-0.5, -0.82, turnChair),
        look: -0.8,
        headTilt: 3,
        mouthOpen: talk('yusuf'),
        armR: { a: 22, b: 44 },
        heldPropR: { kind: 'breadLoaf', scale: 1.0, gripState: 'gripping' },
      });
      const motherPose = idlePose(1020, 848, 0.94, -1, t, {
        expr: 'sad',
        yaw: -0.4,
        headTilt: lerp(5, 11, p),
      });
      return (
        <Camera x={lerp(820, 490, easeInOut(p))} y={545} z={lerp(1.1, 1.35, easeInOut(p))}>
          <BeirutHomeSet t={t} eraMute={0.92} drawerOpen={0} hasHeirloomLamp={false} flourLevel={0.18} />
          <Actor look={WWI_LOOKS.mother} pose={motherPose} />
          <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
        </Camera>
      );
    }

    // W04 (13.0 - 19.6): Mother's hand grips exact brass knob, slides drawer open & lifts letter smoothly
    case 'W04': {
      const p = clamp(lt / 6.6, 0, 1);
      // 0..0.6s reach knob, 0.6..2.4s pull drawer open, 2.4..3.1s reach inside cavity, 3.1..4.2s lift envelope
      const reachToKnob = easeInOut(clamp(lt / 0.6, 0, 1));
      const drawerOpen = easeInOut(clamp((lt - 0.6) / 1.8, 0, 1));
      const grabLetter = easeInOut(clamp((lt - 2.4) / 0.65, 0, 1));
      const liftLetter = easeInOut(clamp((lt - 3.05) / 1.15, 0, 1));
      const letterLifted = lt >= 3.05;

      const knob = getBeirutDrawerKnobPos(drawerOpen);
      const cavityPos = { x: 1094, y: 710 };
      const heldPos = { x: 1126, y: 652 };

      let targetX = lerp(1062, knob.x, reachToKnob);
      let targetY = lerp(700, knob.y, reachToKnob);
      if (lt >= 2.4 && lt < 3.05) {
        targetX = lerp(knob.x, cavityPos.x, grabLetter);
        targetY = lerp(knob.y, cavityPos.y, grabLetter);
      } else if (lt >= 3.05) {
        targetX = lerp(cavityPos.x, heldPos.x, liftLetter);
        targetY = lerp(cavityPos.y, heldPos.y, liftLetter);
      }

      const motherArmR = solveArmToWorldTarget(1012, 848, 0.96, 1, 0.58, 'R', targetX, targetY);
      const motherPose = idlePose(1012, 848, 0.96, 1, t, {
        expr: 'sad',
        yaw: 0.58,
        look: 0.55,
        headTilt: lerp(6, 10, drawerOpen),
        armR: motherArmR,
        handR: lt >= 0.55 ? 'grip' : 'open',
        heldPropR: letterLifted ? { kind: 'letter', scale: 1.04, gripState: 'gripping' } : undefined,
      });
      const yusufPose = idlePose(1345, 855, 1.0, -1, t, {
        expr: 'worried',
        yaw: -0.58,
        look: -0.65,
        headTilt: lerp(3, 8, clamp((lt - 1.5) / 2.5, 0, 1)),
        armR: { a: 24, b: 48 },
        heldPropR: { kind: 'breadLoaf', scale: 1.0, gripState: 'gripping' },
      });
      const letterInsert = easeInOut(clamp((lt - 3.6) / 1.1, 0, 1));
      return (
        <g>
          <Camera x={lerp(1110, 1095, p)} y={lerp(600, 585, p)} z={lerp(1.24, 1.38, p)}>
            <BeirutHomeSet
              t={t}
              eraMute={0.92}
              drawerOpen={drawerOpen}
              hasHeirloomLamp={false}
              flourLevel={0.18}
              letterInDrawer={!letterLifted}
            />
            <Actor look={WWI_LOOKS.mother} pose={motherPose} />
            <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
          </Camera>
          {/* Archival envelope inset revealing Yusuf's name & date over a year earlier */}
          {letterInsert > 0.02 ? (
            <g
              opacity={letterInsert}
              transform={`translate(960 ${lerp(640, 480, letterInsert)}) scale(${lerp(0.86, 1, letterInsert)})`}
            >
              <rect x={-280} y={-145} width={560} height={290} rx={10} fill="#EFE1C2" stroke={INK} strokeWidth={5} />
              <path d="M -280 -145 L 0 22 L 280 -145" fill="none" stroke="#9A815E" strokeWidth={3.5} />
              <RtlText text="إلى أخي يوسف" x={0} y={-16} maxWidth={480} fontSize={38} fontWeight={800} fill="#2A2018" align="center" maxLines={1} />
              <RtlText text="بيروت — ١٩١٧ (قبل العودة بأكثر من عام)" x={0} y={64} maxWidth={500} fontSize={23} fontWeight={600} fill="#6F4C38" align="center" maxLines={1} />
            </g>
          ) : null}
        </g>
      );
    }

    // W05 (19.6 - 25.2): Macro letter in hands -> graphic match cut to lead type slug
    case 'W05': {
      const p = clamp(lt / 5.6, 0, 1);
      const cutToLead = easeInOut(clamp((p - 0.5) / 0.26, 0, 1));
      return (
        <g>
          <rect x={0} y={0} width={1920} height={1080} fill={cutToLead > 0.5 ? '#261D17' : '#1A1719'} />
          <g opacity={1 - cutToLead} transform={`translate(960 520) scale(${lerp(1.0, 1.18, p)})`}>
            <rect x={-330} y={-190} width={660} height={380} rx={10} fill="#EFE0BF" stroke={INK} strokeWidth={5} />
            <path d="M -330 -190 L 0 18 L 330 -190" fill="none" stroke="#9B8260" strokeWidth={4} />
            <RtlText text="إلى يوسف" x={0} y={-16} maxWidth={580} fontSize={44} fontWeight={800} fill="#231B14" align="center" maxLines={1} />
            <RtlText text="قبل العودة بأكثر من عام" x={0} y={74} maxWidth={580} fontSize={28} fontWeight={600} fill="#704B36" align="center" maxLines={1} />
          </g>
          {/* Graphic match cut: metallic lead type tray lifting single block */}
          <g opacity={cutToLead} transform={`translate(960 525) scale(${lerp(0.92, 1.06, cutToLead)})`}>
            <rect x={-460} y={-220} width={920} height={440} rx={10} fill="#3E2D21" stroke={INK} strokeWidth={5} />
            {Array.from({ length: 18 }).map((_, i) => {
              const col = i % 6;
              const row = Math.floor(i / 6);
              return (
                <rect
                  key={i}
                  x={-410 + col * 140}
                  y={-175 + row * 124}
                  width={122}
                  height={102}
                  rx={4}
                  fill="#5A606D"
                  stroke={INK}
                  strokeWidth={3}
                />
              );
            })}
            <g transform={`translate(${lerp(40, 0, cutToLead)} ${lerp(-20, -68, cutToLead)}) rotate(-6)`}>
              <rect x={-48} y={-78} width={96} height={156} rx={6} fill="#9EA6B5" stroke={INK} strokeWidth={4.5} />
              <rect x={-36} y={-64} width={72} height={106} rx={3} fill="#CFD6E3" />
              <text x={0} y={14} textAnchor="middle" fill="#1E2029" fontSize={74} fontWeight={800} fontFamily="Cairo, sans-serif">
                ح
              </text>
            </g>
          </g>
        </g>
      );
    }

    // W06 (25.2 - 34.4): Beirut 1914 Printshop + Historical Badge + 3-beat lead-type correction
    case 'W06': {
      const p = clamp(lt / 9.2, 0, 1);
      const inspectTray = easeInOut(clamp((lt - 3.6) / 1.2, 0, 1));
      const returnLetter = easeInOut(clamp((lt - 6.8) / 1.2, 0, 1));
      const fixWave = Math.sin(lt * 2.4);
      const yusufPose = idlePose(780, 855, 1.02, 1, t, {
        expr: returnLetter > 0.3 ? 'calmSmile' : 'neutral',
        yaw: lerp(0.42, 0.56, inspectTray),
        headTilt: 7 + fixWave * 3,
        armL: { a: 46 + fixWave * 9, b: 64 },
        armR: { a: 36 - fixWave * 8, b: 58 },
        heldPropL: { kind: 'leadType', scale: 1.12, gripState: 'gripping' },
      });
      const trayInsetOpacity = clamp((lt - 3.8) / 0.7, 0, 1) * (1 - clamp((lt - 8.4) / 0.7, 0, 1));
      return (
        <g>
          <Camera
            x={lerp(920, 770, inspectTray)}
            y={lerp(540, 565, inspectTray)}
            z={lerp(1.03, 1.24, inspectTray) - returnLetter * 0.08}
          >
            <BeirutPrintshopSet t={t} era="1914" bakerOpen bakerBreadCount={5} />
            <Actor look={WWI_LOOKS.yusuf1914} pose={yusufPose} />
          </Camera>
          {/* Beat 2 (3.8..8.4s): Composing-stick lead letter pull-out & correction inset */}
          {trayInsetOpacity > 0.02 ? (
            <g opacity={trayInsetOpacity} transform="translate(1310 215)">
              <rect x={0} y={0} width={510} height={240} rx={12} fill="#16141A" fillOpacity={0.92} stroke="#C89E5D" strokeWidth={2.5} />
              <RtlText text="صفّ حروف الرصاص يدويًا" x={482} y={44} maxWidth={440} fontSize={24} fontWeight={700} fill="#F2E4CB" align="right" maxLines={1} />
              {/* Lead line row with 1 lifted & re-slotted letter block */}
              <g transform="translate(55 110)">
                <rect x={0} y={40} width={400} height={46} rx={4} fill="#3E3228" stroke={INK} strokeWidth={3} />
                {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
                  const isFixed = idx === 3;
                  const liftY = isFixed ? -38 * Math.sin(clamp((lt - 4.4) / 3.2, 0, 1) * Math.PI) : 0;
                  return (
                    <g key={idx} transform={`translate(${18 + idx * 54} ${liftY})`}>
                      <rect
                        x={0}
                        y={6}
                        width={42}
                        height={66}
                        rx={3}
                        fill={isFixed ? '#C9A46B' : '#858D9C'}
                        stroke={INK}
                        strokeWidth={2.4}
                      />
                    </g>
                  );
                })}
              </g>
              <RtlText
                text={lt < 6.4 ? 'سحب الحرف الخاطئ من السطر…' : 'إرجاع الحرف الصحيح إلى مكانه'}
                x={482}
                y={222}
                maxWidth={440}
                fontSize={19}
                fontWeight={600}
                fill="#C8B9A2"
                align="right"
                maxLines={1}
              />
            </g>
          ) : null}
          <LocationCard title="بيروت، 1914" subtitle="مطبعة صغيرة وسط المدينة" opacity={clamp(lt / 0.8, 0, 1)} />
          <HistoricalDramaBadge opacity={clamp(lt / 0.8, 0, 1)} />
        </g>
      );
    }

    // W07 (34.4 - 48.8): Sarajevo printed sheet -> underline focus -> pan to Baker across street -> warm bread contrast
    case 'W07': {
      const p = clamp(lt / 14.4, 0, 1);
      const lookOutWindow = easeInOut(clamp((lt - 5.4) / 2.2, 0, 1));
      const bakeFocus = easeInOut(clamp((lt - 10.2) / 2.0, 0, 1));
      const yusufPose = idlePose(980, 855, 1.0, 1, t, {
        expr: lt > 10.5 ? 'worried' : 'neutral',
        yaw: lerp(0.32, 0.78, lookOutWindow),
        look: lerp(0.2, 0.8, lookOutWindow),
        armL: { a: lerp(44, 34, lookOutWindow), b: 62 },
        heldPropL: { kind: 'letter', scale: 1.25, gripState: 'gripping' },
      });
      const bakerPose = walkPose(
        lerp(1465, 1555, p),
        580,
        0.42,
        1,
        {
          expr: 'happy',
          handL: 'grip',
          heldPropL: { kind: 'breadLoaf', scale: 0.9, gripState: 'gripping' },
        },
        108,
        0,
        { loadedArm: 'near' },
      );
      const newsOpacity = clamp(lt / 0.7, 0, 1) * (1 - clamp((lt - 5.8) / 1.0, 0, 1));
      const highlightBar = clamp((lt - 2.6) / 1.2, 0, 1);
      return (
        <g>
          <Camera
            x={lerp(960, 1340, lookOutWindow) - bakeFocus * 90}
            y={lerp(540, 455, lookOutWindow)}
            z={lerp(1.04, 1.28, lookOutWindow) - bakeFocus * 0.08}
          >
            <BeirutPrintshopSet t={t} era="1914" bakerOpen bakerBreadCount={5} />
            <g opacity={0.92}>
              <Actor look={WWI_LOOKS.baker} pose={bakerPose} shadow={0.4} />
            </g>
            <Actor look={WWI_LOOKS.yusuf1914} pose={yusufPose} />
          </Camera>
          {/* Beat 1-2 (0..6.4s): Printed Sarajevo headline page held by Yusuf */}
          {newsOpacity > 0.02 ? (
            <g opacity={newsOpacity} transform={`translate(560 ${lerp(590, 500, clamp(lt / 1.2, 0, 1))}) rotate(-2.5)`}>
              <rect x={-340} y={-215} width={680} height={430} rx={8} fill="#EFE2C7" stroke={INK} strokeWidth={5} />
              <line x1={-295} y1={-136} x2={295} y2={-136} stroke="#2C241E" strokeWidth={4} />
              <RtlText text="جريدة بيروت — صيف 1914" x={0} y={-156} maxWidth={580} fontSize={26} fontWeight={700} fill="#2A2018" align="center" maxLines={1} />
              <RtlText text="اغتيال ولي عهد النمسا والمجر" x={0} y={-70} maxWidth={610} fontSize={36} fontWeight={800} fill="#7D231D" align="center" maxLines={1} />
              <RtlText text="فرانز فرديناند وزوجته في سراييفو" x={0} y={-10} maxWidth={600} fontSize={28} fontWeight={700} fill="#2B221B" align="center" maxLines={1} />
              <line x1={lerp(220, -220, highlightBar)} y1={14} x2={220} y2={14} stroke="#9E2D24" strokeWidth={4.5} opacity={highlightBar} />
              {[54, 88, 122, 156].map((ly) => (
                <line key={ly} x1={-260} y1={ly} x2={260} y2={ly} stroke="#5B4D3E" strokeWidth={4} opacity={0.42} />
              ))}
            </g>
          ) : null}
          {/* Beat 3-4 (7.4..14.4s): Bakery observation note inside safe zone */}
          {lt > 7.4 ? (
            <RtlCard
              title="مخبز الحي — صيف 1914"
              subtitle="لم يتخيّل يوسف أن خبرًا بعيدًا سيغيّر رائحة الخبز في شارعهم"
              x={80}
              y={66}
              width={540}
              accent="#D99B52"
              opacity={clamp((lt - 7.4) / 0.8, 0, 1)}
            />
          ) : null}
        </g>
      );
    }

    // W08 (48.8 - 57.0): Competing European Empires archival map (screen-space header + 3 beats)
    case 'W08': {
      const p = clamp(lt / 8.2, 0, 1);
      const alliances = clamp((lt - 2.6) / 2.2, 0, 1);
      const tensions = clamp((lt - 5.0) / 2.2, 0, 1);
      return (
        <g>
          <Camera x={lerp(970, 935, p)} y={lerp(560, 520, p)} z={lerp(1.0, 1.09, p)}>
            <ArchivalMapFrame title="أوروبا — صيف 1914" yearLabel="إمبراطوريات تتنافس على النفوذ" hideHeader>
              <path d="M 270 360 L 420 330 L 470 430 L 340 460 Z" fill="#A6B7C6" stroke="#3F342A" strokeWidth={3} />
              <RtlText text="بريطانيا" x={365} y={405} maxWidth={140} fontSize={26} fontWeight={800} fill="#1D2228" align="center" maxLines={1} />

              <path d="M 390 480 L 620 460 L 660 660 L 410 680 Z" fill="#9BB3C9" stroke="#3F342A" strokeWidth={3} />
              <RtlText text="فرنسا" x={525} y={585} maxWidth={180} fontSize={28} fontWeight={800} fill="#1D2228" align="center" maxLines={1} />

              <path d="M 630 430 L 940 400 L 980 570 L 660 590 Z" fill="#C49A6C" stroke="#3F342A" strokeWidth={3.5} />
              <RtlText text="ألمانيا" x={800} y={505} maxWidth={220} fontSize={30} fontWeight={800} fill="#2A1D12" align="center" maxLines={1} />

              <path d="M 730 585 L 1120 575 L 1140 745 L 760 755 Z" fill="#C98A68" stroke="#3F342A" strokeWidth={3.5} />
              <RtlText text="النمسا والمجر" x={935} y={675} maxWidth={290} fontSize={30} fontWeight={800} fill="#2A1810" align="center" maxLines={1} />

              <path d="M 960 240 L 1660 220 L 1680 650 L 1130 620 L 970 430 Z" fill="#9EB69E" stroke="#3F342A" strokeWidth={3.5} />
              <RtlText text="الإمبراطورية الروسية" x={1350} y={445} maxWidth={440} fontSize={34} fontWeight={800} fill="#1A261B" align="center" maxLines={1} />

              <path d="M 990 745 L 1110 745 L 1115 840 L 990 835 Z" fill="#B8C7AE" stroke="#3F342A" strokeWidth={3} />
              <RtlText text="صربيا" x={1052} y={800} maxWidth={110} fontSize={22} fontWeight={800} fill="#1D2618" align="center" maxLines={1} />

              {/* Beat 1: Sarajevo spark */}
              <circle cx={965} cy={748} r={14 + Math.sin(t * 5) * 4} fill="#B22E24" opacity={0.88} />
              <circle cx={965} cy={748} r={26 + Math.sin(t * 5) * 6} fill="none" stroke="#B22E24" strokeWidth={3} opacity={0.45} />
              <RtlText text="سراييفو" x={950} y={796} maxWidth={130} fontSize={22} fontWeight={800} fill="#7A1812" align="center" maxLines={1} />

              {/* Beat 2: Rival alliance links */}
              <MapArrow d="M 430 420 Q 480 465 510 505" progress={alliances} color="#28587D" width={6} dashed />
              <MapArrow d="M 600 505 Q 840 310 1120 350" progress={alliances} color="#28587D" width={6} dashed />
              <MapArrow d="M 815 550 L 875 610" progress={alliances} color="#8F3F1F" width={6} dashed />

              {/* Beat 3: Mutual fear mobilization friction markers */}
              {tensions > 0.05 ? (
                <g opacity={tensions}>
                  <MapArrow d="M 945 480 L 1045 450" progress={tensions} color="#A62B22" width={7} />
                  <MapArrow d="M 675 515 L 590 545" progress={tensions} color="#A62B22" width={7} />
                </g>
              ) : null}
            </ArchivalMapFrame>
          </Camera>
          <ArchivalMapHeader title="أوروبا — صيف 1914" yearLabel="إمبراطوريات تتنافس على النفوذ والتحالفات" />
        </g>
      );
    }

    // W09 (57.0 - 72.5): Animated Domino Chain of Declarations (screen-space header + safe RTL step banner)
    case 'W09': {
      const a1 = clamp((lt - 0.3) / 2.2, 0, 1);
      const a2 = clamp((lt - 3.6) / 2.0, 0, 1);
      const a3 = clamp((lt - 5.4) / 2.2, 0, 1);
      const a4 = clamp((lt - 8.2) / 2.0, 0, 1);
      const a5 = clamp((lt - 10.2) / 2.0, 0, 1);
      const focusX = a5 > 0.2 ? 840 : a4 > 0.2 ? 880 : a2 > 0.2 ? 1040 : 960;
      const stepTitle =
        a5 > 0.3
          ? '5) دخول بريطانيا بعد اجتياح بلجيكا المحايدة'
          : a4 > 0.3
            ? '4) الجيش الألماني يدخل بلجيكا المحايدة'
            : a3 > 0.3
              ? '3) ألمانيا تعلن الحرب على روسيا وفرنسا'
              : a2 > 0.3
                ? '2) روسيا تحشد جيشها دعمًا لصربيا'
                : '1) النمسا والمجر تعلن الحرب على صربيا بدعم ألمانيا';

      return (
        <g>
          <Camera x={lerp(960, focusX, 0.35)} y={540} z={lerp(1.02, 1.09, clamp(lt / 15.5, 0, 1))}>
            <ArchivalMapFrame title="سلسلة إعلانات الحرب" yearLabel="يوليو — أغسطس 1914" hideHeader>
              <rect x={250} y={320} width={200} height={110} rx={8} fill={a5 > 0.2 ? '#7C98B8' : '#B8C2CC'} stroke="#3A2F24" strokeWidth={3} />
              <RtlText text="بريطانيا" x={350} y={384} maxWidth={180} fontSize={28} fontWeight={800} fill="#161C24" align="center" maxLines={1} />

              <rect x={545} y={455} width={115} height={74} rx={6} fill={a4 > 0.3 ? '#D69F5C' : '#CFC6B2'} stroke="#3A2F24" strokeWidth={3} />
              <RtlText text="بلجيكا" x={602} y={500} maxWidth={105} fontSize={22} fontWeight={800} fill="#231B14" align="center" maxLines={1} />

              <rect x={370} y={545} width={250} height={165} rx={8} fill={a3 > 0.2 ? '#7E9EB8' : '#B5C4D0'} stroke="#3A2F24" strokeWidth={3} />
              <RtlText text="فرنسا" x={495} y={638} maxWidth={220} fontSize={30} fontWeight={800} fill="#161E26" align="center" maxLines={1} />

              <rect x={700} y={390} width={280} height={175} rx={8} fill="#C68D54" stroke="#3A2F24" strokeWidth={3.5} />
              <RtlText text="ألمانيا" x={840} y={488} maxWidth={240} fontSize={34} fontWeight={800} fill="#26180D" align="center" maxLines={1} />

              <rect x={760} y={600} width={330} height={150} rx={8} fill="#C87E5B" stroke="#3A2F24" strokeWidth={3.5} />
              <RtlText text="النمسا والمجر" x={925} y={686} maxWidth={300} fontSize={32} fontWeight={800} fill="#26140D" align="center" maxLines={1} />

              <rect x={970} y={785} width={160} height={95} rx={8} fill="#9DB694" stroke="#3A2F24" strokeWidth={3} />
              <RtlText text="صربيا" x={1050} y={842} maxWidth={140} fontSize={26} fontWeight={800} fill="#182216" align="center" maxLines={1} />

              <rect x={1120} y={260} width={520} height={310} rx={10} fill={a2 > 0.2 ? '#84A884' : '#AFC2AC'} stroke="#3A2F24" strokeWidth={3.5} />
              <RtlText text="روسيا" x={1380} y={428} maxWidth={440} fontSize={38} fontWeight={800} fill="#152216" align="center" maxLines={1} />

              <MapArrow d="M 980 730 Q 1030 755 1045 785" progress={a1} color="#A62A22" width={8} />
              <MapArrow d="M 850 565 L 870 605" progress={a1} color="#8D4C1E" width={6} />
              <MapArrow d="M 1220 480 Q 1100 540 1050 605" progress={a2} color="#285E3B" width={7} />
              <MapArrow d="M 980 445 Q 1060 420 1125 425" progress={a3} color="#A62A22" width={8} />
              <MapArrow d="M 705 530 Q 655 570 618 595" progress={a3} color="#A62A22" width={8} />
              <MapArrow d="M 705 478 L 655 488" progress={a4} color="#A62A22" width={8} />
              <MapArrow d="M 420 430 Q 490 465 550 482" progress={a5} color="#1E4A7A" width={8} />
            </ArchivalMapFrame>
          </Camera>
          <ArchivalMapHeader title="سلسلة إعلانات الحرب" yearLabel="يوليو — أغسطس 1914" />
          <RtlCard
            title={stepTitle}
            x={80}
            y={62}
            width={620}
            minHeight={72}
            accent="#C45344"
            titleSize={24}
          />
        </g>
      );
    }

    // W10 (72.5 - 81.6): Black Sea Naval Map & Ottoman Entry -> glides down to Beirut mobilization
    case 'W10': {
      const p = clamp(lt / 9.1, 0, 1);
      const raid = easeInOut(clamp((lt - 0.8) / 3.2, 0, 1));
      const panBeirut = easeInOut(clamp((lt - 5.2) / 2.8, 0, 1));
      return (
        <g>
          <Camera x={lerp(960, 910, panBeirut)} y={lerp(500, 620, panBeirut)} z={lerp(1.0, 1.15, p)}>
            <ArchivalMapFrame title="دخول الدولة العثمانية الحرب" yearLabel="أواخر أكتوبر 1914 — البحر الأسود" hideHeader>
              <ellipse cx={960} cy={475} rx={420} ry={175} fill="#8FA8B5" stroke="#3A4C56" strokeWidth={4} />
              <RtlText text="البحر الأسود" x={960} y={485} maxWidth={380} fontSize={36} fontWeight={800} fill="#1C2E38" align="center" maxLines={1} />
              <RtlText text="الموانئ الروسية (أوديسا — سيفاستوبول)" x={960} y={265} maxWidth={780} fontSize={30} fontWeight={800} fill="#213322" align="center" maxLines={1} />

              <path d="M 360 660 L 1540 660 L 1500 915 L 420 915 Z" fill="#C9A26B" stroke="#3F2E1E" strokeWidth={4} />
              <RtlText text="الدولة العثمانية" x={960} y={760} maxWidth={500} fontSize={40} fontWeight={800} fill="#2A1B0E" align="center" maxLines={1} />

              {/* Fixed Beirut mobilization marker using proper RTL alignment (never overflows right) */}
              <circle cx={910} cy={855} r={10 + panBeirut * 4} fill="#8C261E" />
              {panBeirut > 0.1 ? (
                <circle cx={910} cy={855} r={22 + Math.sin(t * 5) * 6} fill="none" stroke="#8C261E" strokeWidth={3} opacity={panBeirut * 0.7} />
              ) : null}
              <RtlText text="بيروت (التعبئة العامة)" x={885} y={864} maxWidth={340} fontSize={26} fontWeight={800} fill="#2A1B0E" align="right" maxLines={1} />

              <MapArrow d="M 690 620 Q 750 470 845 322" progress={raid} color="#9E2B22" width={8} />
              <MapArrow d="M 710 620 Q 920 480 1075 328" progress={raid} color="#9E2B22" width={8} />
              {raid > 0.85 ? (
                <g opacity={(raid - 0.85) / 0.15}>
                  <circle cx={845} cy={322} r={16 + Math.sin(t * 7) * 4} fill="none" stroke="#9E2B22" strokeWidth={4} />
                  <circle cx={1075} cy={328} r={16 + Math.sin(t * 7 + 1) * 4} fill="none" stroke="#9E2B22" strokeWidth={4} />
                </g>
              ) : null}
            </ArchivalMapFrame>
          </Camera>
          <ArchivalMapHeader title="دخول الدولة العثمانية الحرب" yearLabel="أواخر أكتوبر 1914 — البحر الأسود" />
        </g>
      );
    }

    // W11 (81.6 - 95.2): Mobilization in Beirut — 4 clear beats (notice -> tear -> speak -> handover)
    case 'W11': {
      const p = clamp(lt / 13.6, 0, 1);
      const tearBeat = easeInOut(clamp((lt - 3.2) / 1.1, 0, 1));
      const handingNote = lt > 4.2;
      const handedToYusuf = lt > 7.6;
      const yusufPose = idlePose(1160, 855, 1.0, -1, t, {
        expr: handedToYusuf ? 'calmSmile' : 'worried',
        yaw: -0.55,
        look: -0.55,
        armL: { a: handedToYusuf ? 32 : handingNote ? 44 : 16, b: handedToYusuf ? 62 : handingNote ? 48 : 22 },
        heldPropL: handedToYusuf ? { kind: 'letter', scale: 1.0, gripState: 'gripping' } : undefined,
      });
      const maryamPose = idlePose(890, 855, 0.8, 1, t, {
        expr: handedToYusuf ? 'calmSmile' : 'worried',
        yaw: 0.58,
        look: 0.55,
        mouthOpen: talk('maryam'),
        armR: { a: handingNote && !handedToYusuf ? 52 : 30, b: handingNote && !handedToYusuf ? 44 : 52 },
        heldPropR:
          !handedToYusuf
            ? { kind: handingNote ? 'letter' : 'notebook', scale: 1.0, gripState: 'gripping' }
            : { kind: 'notebook', scale: 0.95, gripState: 'gripping' },
      });
      const noteCardOpacity = clamp((lt - 4.4) / 0.7, 0, 1) * (1 - clamp((lt - 9.4) / 0.8, 0, 1));
      return (
        <g>
          <Camera x={lerp(1030, 1010, p)} y={lerp(540, 520, tearBeat)} z={lerp(1.05, 1.24, p)}>
            <BeirutHomeSet t={t} eraMute={0.22} drawerOpen={0} hasHeirloomLamp flourLevel={0.95} />
            <Actor look={WWI_LOOKS.maryam} pose={maryamPose} />
            <Actor look={WWI_LOOKS.yusufUniform} pose={yusufPose} />
          </Camera>
          <LocationCard
            title="التجنيد — بيروت 1914"
            subtitle="وداع البيت قبل الطريق إلى الجبهة"
            opacity={clamp(lt / 0.7, 0, 1) * (1 - clamp((lt - 4.0) / 0.7, 0, 1))}
          />
          {noteCardOpacity > 0.02 ? (
            <g opacity={noteCardOpacity} transform={`translate(960 ${lerp(245, 228, clamp((lt - 4.4) / 4.5, 0, 1))})`}>
              <rect x={-325} y={-90} width={650} height={180} rx={10} fill="#F3E7CC" stroke={INK} strokeWidth={4} />
              <line x1={-280} y1={-20} x2={280} y2={-20} stroke="#A8B4C2" strokeWidth={2} />
              <line x1={-280} y1={30} x2={280} y2={30} stroke="#A8B4C2" strokeWidth={2} />
              <RtlText text="«إذا وصلت، اكتب لي وش أكلت»" x={0} y={14} maxWidth={590} fontSize={36} fontWeight={800} fill="#2A2018" align="center" maxLines={1} />
            </g>
          ) : null}
        </g>
      );
    }

    // W12 (95.2 - 112.2): Road to front — walking with Salem -> night camp -> Salem stitches pocket -> tucking Maryam's letter
    case 'W12': {
      const p = clamp(lt / 17.0, 0, 1);
      const isNight = lt > 6.4;
      const stitchWave = Math.sin(lt * 5.2);
      const yusufPatched = lt > 10.6;
      const marchProg = clamp(lt / 6.2, 0, 1);

      const yusufPose = !isNight
        ? walkPose(lerp(560, 845, easeInOut(marchProg)), 855, 1.0, 1, { expr: 'neutral' }, 155, 0)
        : idlePose(845, 855, 1.0, 1, t, {
            expr: yusufPatched ? 'calmSmile' : 'neutral',
            yaw: 0.48,
            armL: { a: yusufPatched ? 38 : 16, b: yusufPatched ? 62 : 28 },
            heldPropL: yusufPatched ? { kind: 'letter', scale: 0.96, gripState: 'gripping' } : undefined,
          });
      const salemPose = !isNight
        ? walkPose(lerp(810, 1110, easeInOut(marchProg)), 855, 1.05, 1, { expr: 'calmSmile' }, 155, 1.1)
        : idlePose(1110, 855, 1.05, -1, t, {
            expr: 'calmSmile',
            yaw: -0.55,
            armL: { a: 40 + stitchWave * 8, b: 58 },
            armR: { a: 46 - stitchWave * 10, b: 64 },
          });
      return (
        <g>
          <Camera x={isNight ? 975 : lerp(740, 975, marchProg)} y={550} z={isNight ? lerp(1.12, 1.28, clamp((lt - 6.4) / 10.6, 0, 1)) : 1.04}>
            <DesertFrontSet t={t} mode={isNight ? 'nightCamp' : 'sinaiDay'} />
            <Actor look={yusufPatched ? WWI_LOOKS.yusufPatched : WWI_LOOKS.yusufUniform} pose={yusufPose} />
            <Actor look={WWI_LOOKS.salem} pose={salemPose} />
          </Camera>
          {/* Beat 3 (7.2..13.4s): Close-up inset of Salem's needle stitching the cloth patch onto Yusuf's pocket */}
          {lt > 7.2 && lt < 13.6 ? (
            <g
              opacity={clamp((lt - 7.2) / 0.7, 0, 1) * (1 - clamp((lt - 12.8) / 0.8, 0, 1))}
              transform="translate(1520 260)"
            >
              <circle cx={0} cy={0} r={148} fill="#5C553E" stroke="#E2C38E" strokeWidth={5} />
              <rect x={-52} y={-52} width={104} height={106} rx={8} fill="#8D7A5B" stroke={INK} strokeWidth={4} />
              <rect
                x={-40}
                y={-40}
                width={80}
                height={82}
                rx={5}
                fill="none"
                stroke="#EFE1BC"
                strokeWidth={3.5}
                strokeDasharray="10 8"
              />
              <line
                x1={25 + stitchWave * 16}
                y1={-10 - stitchWave * 14}
                x2={68 + stitchWave * 16}
                y2={-48 - stitchWave * 14}
                stroke="#D8DCE3"
                strokeWidth={4.5}
                strokeLinecap="round"
              />
              <path
                d={`M 40 6 Q ${65 + stitchWave * 12} -12 ${68 + stitchWave * 16} ${-48 - stitchWave * 14}`}
                fill="none"
                stroke="#EFE1BC"
                strokeWidth={2.5}
              />
            </g>
          ) : null}
          <LocationCard
            title="الطريق إلى الجبهة — سالم الخيّاط"
            subtitle={isNight ? 'ليلة باردة · رقعة الجيب لحفظ رسائل مريم' : 'خيط في كمه… وحلم دكان له ولأخوه'}
            opacity={clamp(lt / 0.8, 0, 1) * (1 - clamp((lt - 14.5) / 0.8, 0, 1))}
          />
        </g>
      );
    }

    // W13 (112.2 - 122.2): Sinai & Palestine — effortless pencil line on map vs carrying water on ground
    case 'W13': {
      const p = clamp(lt / 10.0, 0, 1);
      const cutToGround = easeInOut(clamp((lt - 4.8) / 0.8, 0, 1));
      const marchX = lerp(420, 1100, clamp((lt - 4.4) / 5.6, 0, 1));
      const yusufWalk = walkPose(
        marchX,
        855,
        0.96,
        1,
        {
          expr: 'tired',
          handL: 'grip',
          heldPropL: { kind: 'canteen', scale: 1.0, gripState: 'gripping', gravityAligned: true },
        },
        130,
        0,
        { loadedArm: 'near' },
      );
      const salemWalk = walkPose(
        marchX - 210,
        855,
        1.02,
        1,
        {
          expr: 'determined',
          handL: 'grip',
          heldPropL: { kind: 'canteen', scale: 1.0, gripState: 'gripping', gravityAligned: true },
        },
        130,
        1.2,
        { loadedArm: 'near' },
      );
      return (
        <g>
          <g opacity={1 - cutToGround}>
            <Camera x={lerp(920, 1020, clamp(lt / 4.8, 0, 1))} y={540} z={lerp(1.0, 1.12, clamp(lt / 4.8, 0, 1))}>
              <ArchivalMapFrame title="جبهة سيناء وفلسطين" yearLabel="على الخريطة خط… وعلى الأرض ماء ومؤن" hideHeader>
                <path d="M 350 720 Q 760 660 1160 440 L 1460 350" fill="none" stroke="#9A815E" strokeWidth={5} strokeDasharray="12 10" />
                <MapArrow d="M 420 690 Q 820 610 1240 410" progress={clamp((lt - 1.2) / 2.6, 0, 1)} color="#8F2820" width={9} />
                <RtlText text="سيناء" x={500} y={775} maxWidth={200} fontSize={34} fontWeight={800} fill="#2A1D12" align="center" maxLines={1} />
                <RtlText text="فلسطين — غزة" x={1260} y={375} maxWidth={300} fontSize={34} fontWeight={800} fill="#2A1D12" align="center" maxLines={1} />
              </ArchivalMapFrame>
            </Camera>
            <ArchivalMapHeader title="جبهة سيناء وفلسطين" yearLabel="على الخريطة خط… وعلى الأرض ماء ومؤن" />
          </g>
          <g opacity={cutToGround}>
            <Camera x={lerp(760, 980, p)} y={540} z={1.05}>
              <DesertFrontSet t={t} mode="sinaiDay" />
              <Actor look={WWI_LOOKS.salem} pose={salemWalk} />
              <Actor look={WWI_LOOKS.yusufPatched} pose={yusufWalk} />
            </Camera>
            <LocationCard title="جبهة سيناء وفلسطين" subtitle="كل زمزمية ماء لها ثمنها في الصحراء" opacity={cutToGround} />
          </g>
        </g>
      );
    }

    // W14 (122.2 - 135.0): British Sinai railway & water pipeline vs Ottoman delayed rations
    case 'W14': {
      const p = clamp(lt / 12.8, 0, 1);
      const railProg = clamp(lt / 4.2, 0, 1);
      const pipeProg = clamp((lt - 2.6) / 3.8, 0, 1);
      const showOttomanSide = easeInOut(clamp((lt - 6.8) / 0.9, 0, 1));
      const yusufDinner = idlePose(1335, 855, 0.98, -1, t, {
        expr: 'tired',
        yaw: -0.48,
        headTilt: lerp(6, 13, clamp((lt - 8.5) / 3.5, 0, 1)),
        armR: { a: 36, b: 64 },
        heldPropR: { kind: 'canteen', scale: 1.0, gripState: 'gripping' },
      });
      return (
        <g>
          <g opacity={1 - showOttomanSide}>
            <Camera x={lerp(860, 1040, clamp(lt / 6.8, 0, 1))} y={540} z={lerp(1.0, 1.09, clamp(lt / 6.8, 0, 1))}>
              <ArchivalMapFrame title="الإمداد عبر سيناء" yearLabel="سكة الحديد وأنابيب المياه البريطانية" hideHeader>
                <path d="M 140 820 Q 720 680 1280 560 Q 1560 500 1760 440 L 1760 940 L 140 940 Z" fill="#D2B686" opacity={0.6} />
                <MapArrow d="M 280 760 Q 820 640 1440 445" progress={railProg} color="#343840" width={12} />
                <MapArrow d="M 280 800 Q 820 680 1440 485" progress={pipeProg} color="#2B6DA3" width={9} />
                <RtlText text="سكة حديد سيناء البريطانية" x={580} y={645} maxWidth={420} fontSize={30} fontWeight={800} fill="#1E2026" align="center" maxLines={1} />
                <RtlText text="أنابيب المياه للجنود والحيوانات" x={880} y={760} maxWidth={460} fontSize={30} fontWeight={800} fill="#194B75" align="center" maxLines={1} opacity={clamp(pipeProg * 2, 0.25, 1)} />
              </ArchivalMapFrame>
            </Camera>
            <ArchivalMapHeader title="الإمداد عبر سيناء" yearLabel="سكة الحديد وأنابيب المياه البريطانية" />
          </g>
          <g opacity={showOttomanSide}>
            <Camera x={lerp(1060, 1140, clamp((lt - 6.8) / 6.0, 0, 1))} y={545} z={lerp(1.05, 1.22, clamp((lt - 6.8) / 6.0, 0, 1))}>
              <DesertFrontSet t={t} mode="sinaiDay" />
              {/* Delayed wooden supply crate & sparse tin dinner bowl */}
              <rect x={830} y={770} width={160} height={85} rx={4} fill="#5C442E" stroke={INK} strokeWidth={3.5} />
              <line x1={830} y1={812} x2={990} y2={812} stroke={INK} strokeWidth={2.5} />
              <ellipse cx={910} cy={765} rx={42} ry={12} fill="#7B8088" stroke={INK} strokeWidth={3} />
              <Actor look={WWI_LOOKS.yusufPatched} pose={yusufDinner} />
            </Camera>
            <LocationCard title="الجيش العثماني — نقص الإمداد" subtitle="نعرف تعطّل الطريق من حظّنا في العشاء" opacity={showOttomanSide} />
          </g>
        </g>
      );
    }

    // W15 (135.0 - 158.0): Western Front Mud Trenches — 5 distinct visual beats every ~4s
    case 'W15': {
      const p = clamp(lt / 23.0, 0, 1);
      const bridgeDone = easeInOut(clamp((lt - 2.6) / 0.9, 0, 1));
      const shellFlash = lt > 6.2 && lt < 7.8 ? Math.sin(clamp((lt - 6.2) / 1.6, 0, 1) * Math.PI) : 0;
      const duck = clamp(shellFlash * 1.4, 0, 1);
      const factoryBeat = clamp((lt - 11.4) / 0.9, 0, 1) * (1 - clamp((lt - 16.4) / 0.8, 0, 1));
      const stalemateBeat = clamp((lt - 16.2) / 0.9, 0, 1);

      const soldierA = idlePose(660, 845, 0.92, 1, t, {
        expr: duck > 0.2 ? 'shock' : 'tired',
        yaw: 0.4,
        tilt: lerp(4, 18, duck),
        headTilt: lerp(8, 20, duck),
      });
      const soldierB = idlePose(1180, 845, 0.94, -1, t, {
        expr: duck > 0.2 ? 'shock' : 'worried',
        yaw: -0.45,
        tilt: lerp(4, 16, duck),
        headTilt: lerp(6, 18, duck),
      });
      return (
        <g>
          <g opacity={bridgeDone}>
            <Camera x={lerp(920, 1020, p)} y={lerp(490, 560, p)} z={lerp(1.02, 1.14, p)}>
              <WesternTrenchSet t={t} />
              {/* Distant artillery flash on horizon (Beat 2: ~6.2s) */}
              {shellFlash > 0.02 ? (
                <ellipse cx={960} cy={385} rx={260 * shellFlash} ry={95 * shellFlash} fill="#F2D7A4" opacity={0.42 * shellFlash} />
              ) : null}
              <Actor look={WWI_LOOKS.salem} pose={soldierA} shadow={0.6} />
              <Actor look={WWI_LOOKS.yusufUniform} pose={soldierB} shadow={0.6} />
            </Camera>
          </g>
          {/* Beat 1 (0..3.5s): Editorial newspaper map bridge */}
          {bridgeDone < 0.98 ? (
            <g opacity={1 - bridgeDone}>
              <ArchivalMapFrame title="الجبهة الغربية — أوروبا" yearLabel="تقرير صحفي — حرب الخنادق" hideHeader>
                <line x1={680} y1={240} x2={860} y2={840} stroke="#8B2B22" strokeWidth={10} strokeDasharray="18 10" />
                <RtlText text="خط الخنادق الممتد عبر شمال فرنسا وبلجيكا" x={960} y={540} maxWidth={1200} fontSize={44} fontWeight={800} fill="#2A1C14" align="center" maxLines={1} />
              </ArchivalMapFrame>
              <ArchivalMapHeader title="الجبهة الغربية — أوروبا" yearLabel="تقرير صحفي — حرب الخنادق" />
            </g>
          ) : null}
          {/* Beat 4 (11.4..16.8s): Munitions factories cutaway panel */}
          {factoryBeat > 0.02 ? (
            <g opacity={factoryBeat} transform="translate(1220 76)">
              <rect x={0} y={0} width={616} height={240} rx={12} fill="#15141A" fillOpacity={0.93} stroke="#C69558" strokeWidth={2.4} />
              <RtlText text="مصانع الذخيرة والمدفعية (1914–1918)" x={588} y={44} maxWidth={550} fontSize={25} fontWeight={700} fill="#F2E4CB" align="right" maxLines={1} />
              {/* Factory roofline & shells conveyor */}
              <g transform="translate(46 84)">
                <path d="M 0 112 L 0 46 L 68 18 L 68 46 L 136 18 L 136 46 L 204 18 L 204 112 Z" fill="#2D2F37" stroke={INK} strokeWidth={3} />
                <rect x={26} y={-8} width={18} height={36} fill="#3C3E47" stroke={INK} strokeWidth={2.5} />
                <rect x={94} y={-12} width={18} height={40} fill="#3C3E47" stroke={INK} strokeWidth={2.5} />
                {/* Rolling brass shells silhouette */}
                {[0, 1, 2, 3, 4, 5].map((si) => (
                  <g key={si} transform={`translate(${240 + ((si * 46 + (t * 28) % 46)) % 270} 48)`}>
                    <path d="M 0 60 L 0 18 Q 10 0 20 18 L 20 60 Z" fill="#B89050" stroke={INK} strokeWidth={2.2} />
                  </g>
                ))}
              </g>
            </g>
          ) : null}
          {/* Beat 5 (16.2..23.0s): Fixed RTL 4-year stalemate scale */}
          {stalemateBeat > 0.02 ? (
            <RtlCard
              title="أربعة أعوام من الاستنزاف (1914–1918)"
              subtitle="ذخيرة ضخمة وموت كثير مقابل بضعة كيلومترات على الخريطة"
              x={1195}
              y={66}
              width={640}
              minHeight={156}
              accent="#C95842"
              opacity={stalemateBeat}
            >
              <line x1={36} y1={132} x2={590} y2={132} stroke="#5C5852" strokeWidth={5} />
              <line x1={290} y1={132} x2={290 + lerp(10, 48, clamp((lt - 16.2) / 6.5, 0, 1))} y2={132} stroke="#C94B38" strokeWidth={9} strokeLinecap="round" />
            </RtlCard>
          ) : null}
          {bridgeDone > 0.5 ? (
            <LocationCard title="الجبهة الغربية — أوروبا" subtitle="رسم توضيحي للخنادق" opacity={bridgeDone} />
          ) : null}
        </g>
      );
    }

    // W16 (158.0 - 184.5): Global War across continents (progressive pan beats) -> Yusuf waiting by camp lantern
    case 'W16': {
      const p = clamp(lt / 26.5, 0, 1);
      const backToCamp = easeInOut(clamp((lt - 17.6) / 1.4, 0, 1));
      const beat1 = clamp(lt / 4.2, 0, 1);
      const beat2 = clamp((lt - 4.2) / 4.2, 0, 1);
      const beat3 = clamp((lt - 8.4) / 4.2, 0, 1);
      const camX = lt < 4.5 ? lerp(880, 960, beat1) : lt < 9.5 ? lerp(960, 1180, beat2) : lerp(1180, 1020, beat3);
      const camY = lt < 4.5 ? 500 : lt < 9.5 ? lerp(500, 560, beat2) : lerp(560, 540, beat3);
      const camZ = lt < 4.5 ? 1.12 : lt < 12.6 ? 1.16 : lerp(1.16, 1.02, clamp((lt - 12.6) / 4.2, 0, 1));

      const yusufCamp = idlePose(960, 855, 1.02, 1, t, {
        expr: 'sad',
        yaw: 0.28,
        headTilt: lerp(6, 12, clamp((lt - 18.5) / 7.5, 0, 1)),
        armL: { a: 42, b: 64 },
        heldPropL: { kind: 'letter', scale: 1.05, gripState: 'gripping' },
      });
      return (
        <g>
          <g opacity={1 - backToCamp}>
            <Camera x={camX} y={camY} z={camZ}>
              <ArchivalMapFrame title="حرب عبر القارات والبحار" yearLabel="إمبراطوريات تعتمد على رجال وموارد العالم" hideHeader>
                <ellipse cx={860} cy={350} rx={170} ry={90} fill="#B89B72" stroke="#3F3224" strokeWidth={3} />
                <RtlText text="أوروبا" x={860} y={358} maxWidth={200} fontSize={28} fontWeight={800} fill="#231910" align="center" maxLines={1} />

                <ellipse cx={860} cy={620} rx={155} ry={175} fill={beat1 > 0.3 ? '#CCA672' : '#C6AB7E'} stroke="#3F3224" strokeWidth={3} />
                <RtlText text="أفريقيا" x={860} y={630} maxWidth={200} fontSize={30} fontWeight={800} fill="#231910" align="center" maxLines={1} />

                <ellipse cx={1120} cy={475} rx={135} ry={85} fill={beat2 > 0.1 ? '#D4A566' : '#CCA56F'} stroke="#3F3224" strokeWidth={3} />
                <RtlText text="الشرق الأوسط" x={1120} y={484} maxWidth={220} fontSize={26} fontWeight={800} fill="#231910" align="center" maxLines={1} />

                <ellipse cx={1360} cy={535} rx={110} ry={100} fill={beat3 > 0.1 ? '#CFA368' : '#BFA377'} stroke="#3F3224" strokeWidth={3} />
                <RtlText text="الهند" x={1360} y={544} maxWidth={180} fontSize={28} fontWeight={800} fill="#231910" align="center" maxLines={1} />

                <ellipse cx={1580} cy={790} rx={135} ry={88} fill={beat3 > 0.3 ? '#CFA368' : '#C4A87E'} stroke="#3F3224" strokeWidth={3} />
                <RtlText text="أستراليا" x={1580} y={798} maxWidth={200} fontSize={28} fontWeight={800} fill="#231910" align="center" maxLines={1} />

                <MapArrow d="M 860 540 Q 820 450 845 395" progress={beat1} color="#8E3228" width={7} />
                <MapArrow d="M 1310 505 Q 1120 430 960 390" progress={beat2} color="#28587B" width={7} />
                <MapArrow d="M 1520 740 Q 1340 660 1180 510" progress={beat3} color="#28587B" width={7} />
              </ArchivalMapFrame>
            </Camera>
            <ArchivalMapHeader title="حرب عبر القارات والبحار" yearLabel="إمبراطوريات تعتمد على رجال وموارد العالم" />
          </g>
          <g opacity={backToCamp}>
            <Camera x={960} y={540} z={lerp(1.06, 1.24, clamp((lt - 17.6) / 8.9, 0, 1))}>
              <DesertFrontSet t={t} mode="nightCamp" />
              <Actor look={WWI_LOOKS.yusufPatched} pose={yusufCamp} />
            </Camera>
            <LocationCard title="في انتظار رسالة من بيروت" opacity={backToCamp} />
          </g>
        </g>
      );
    }

    // W17 (184.5 - 197.2): Beirut letters degrade — synced to exact narration (home -> bakery empties & shuts -> sold lamp -> tiny flour sack)
    case 'W17': {
      // 0..4.0s home writing, 4.0..7.5s bakery empties & shuts, 7.5..10.2s lamp missing on shelf, 10.2..12.7s shrinking flour sack
      const stage = lt < 4.0 ? 0 : lt < 7.5 ? 1 : lt < 10.2 ? 2 : 3;
      const breadCount = lt < 5.2 ? 3 : lt < 6.4 ? 1 : 0;
      const bakerOpen = lt < 6.8;

      const motherPose = idlePose(1220, 850, 0.94, 1, t, {
        expr: 'sad',
        yaw: stage === 2 ? 0.52 : -0.45,
        headTilt: stage === 2 ? -6 : 8,
      });
      const maryamPose = idlePose(560, 855, 0.8, 1, t, {
        expr: 'tired',
        yaw: 0.45,
        headTilt: 10,
        armR: { a: 34, b: 56 },
        heldPropR: { kind: 'notebook', scale: 0.95, gripState: 'gripping' },
      });

      return (
        <g>
          {stage === 1 ? (
            <Camera x={1525} y={405} z={lerp(1.36, 1.56, clamp((lt - 4.0) / 3.5, 0, 1))}>
              <BeirutPrintshopSet t={t} era="1914" bakerOpen={bakerOpen} bakerBreadCount={breadCount} />
            </Camera>
          ) : stage === 2 ? (
            /* Focus directly on the wall shelf where Mother's heirloom brass lamp is now gone */
            <Camera x={lerp(1360, 1465, clamp((lt - 7.5) / 2.7, 0, 1))} y={lerp(480, 405, clamp((lt - 7.5) / 2.7, 0, 1))} z={lerp(1.22, 1.48, clamp((lt - 7.5) / 2.7, 0, 1))}>
              <BeirutHomeSet t={t} eraMute={0.78} hasHeirloomLamp={false} flourLevel={0.18} />
              <Actor look={WWI_LOOKS.mother} pose={motherPose} />
            </Camera>
          ) : stage === 3 ? (
            /* Focus on corner limp flour sack shrinking as Mother tries to buy flour */
            <Camera x={lerp(1380, 1520, clamp((lt - 10.2) / 2.5, 0, 1))} y={640} z={lerp(1.22, 1.42, clamp((lt - 10.2) / 2.5, 0, 1))}>
              <BeirutHomeSet t={t} eraMute={0.85} hasHeirloomLamp={false} flourLevel={0.14} />
              <Actor look={WWI_LOOKS.mother} pose={motherPose} />
            </Camera>
          ) : (
            <Camera x={960} y={540} z={lerp(1.04, 1.12, clamp(lt / 4.0, 0, 1))}>
              <BeirutHomeSet t={t} eraMute={0.35} hasHeirloomLamp flourLevel={0.68} />
              <Actor look={WWI_LOOKS.maryam} pose={maryamPose} />
              <Actor look={WWI_LOOKS.mother} pose={motherPose} />
            </Camera>
          )}
          <LocationCard
            title={
              stage === 0
                ? 'بيروت — رسائل مريم'
                : stage === 1
                  ? '«الخبّاز ما فتح اليوم»'
                  : stage === 2
                    ? 'باعت أمي مصباح البيت للطحين'
                    : 'الطحين يتناقص يومًا بعد يوم'
            }
            opacity={1}
          />
        </g>
      );
    }

    // W18 (197.2 - 214.0): Famine causes — dynamic narration-synced beats + ZERO clipped RTL titles!
    case 'W18': {
      // Exact narration sync:
      // 0..3.6s (197.2..200.8s): Naval blockade (البحر)
      // 3.6..7.0s (200.8..204.2s): Ottoman supply requisition cart (العربة)
      // 7.0..10.4s (204.2..207.6s): Rising prices & hoarding (الأسعار)
      // 10.4..13.8s (207.6..211.0s): 1915 Locust swarm (الجراد)
      // 13.8..16.8s (211.0..214.0s): Wheat nearby vs empty coastal home (الساحل)
      const phase = lt < 3.6 ? 0 : lt < 7.0 ? 1 : lt < 10.4 ? 2 : lt < 13.8 ? 3 : 4;
      const locustShift = (t * 230) % 1400;
      const cartX = lerp(180, 620, easeInOut(clamp((lt - 3.6) / 3.4, 0, 1)));
      const priceProg = easeInOut(clamp((lt - 7.0) / 3.0, 0, 1));

      const causes = [
        { idx: 0, label: '1. الحصار البحري', col: '#4F6C82' },
        { idx: 1, label: '2. مصادرة المؤن', col: '#8E6B47' },
        { idx: 2, label: '3. ارتفاع الأسعار', col: '#9B4D3C' },
        { idx: 3, label: '4. الجراد 1915', col: '#695C3F' },
      ];

      return (
        <g>
          <ArchivalMapFrame title="تراكم أسباب المجاعة — بيروت وجبل لبنان" yearLabel="1915 — 1917" hideHeader>
            {/* Left vertical cause index stack (inside safe zone x=126..480, fixed RTL text!) */}
            <g transform="translate(126 196)">
              {causes.map((c, i) => {
                const isActive = phase === i || (phase === 4);
                const isReached = phase >= i;
                return (
                  <g key={c.label} transform={`translate(0 ${i * 158})`} opacity={isReached ? 1 : 0.35}>
                    <rect
                      x={0}
                      y={0}
                      width={356}
                      height={134}
                      rx={10}
                      fill={isActive ? '#1C1819' : '#1A1718'}
                      fillOpacity={isActive ? 0.94 : 0.72}
                      stroke={c.col}
                      strokeWidth={isActive ? 4 : 2.2}
                    />
                    <rect x={342} y={14} width={6} height={106} rx={3} fill={c.col} />
                    <RtlText
                      text={c.label}
                      x={324}
                      y={58}
                      maxWidth={296}
                      fontSize={24}
                      fontWeight={700}
                      fill={isActive ? '#F6EAD4' : '#B8AA96'}
                      align="right"
                      maxLines={2}
                    />
                  </g>
                );
              })}
            </g>

            {/* Right large focused documentary illustration panel (x=518..1796, y=196..850) */}
            <g transform="translate(518 196)">
              <rect x={0} y={0} width={1276} height={636} rx={12} fill="#181517" stroke="#A68250" strokeWidth={3.5} />
              {/* Header strip inside focal panel (properly anchored RTL!) */}
              <rect x={0} y={0} width={1276} height={84} rx={12} fill="#241E1D" />
              <RtlText
                text={
                  phase === 0
                    ? '1. الحصار البحري للحلفاء على سواحل الشام'
                    : phase === 1
                      ? '2. مصادرة السلطات للمؤن لصالح الجيش وصعوبة النقل'
                      : phase === 2
                        ? '3. الاحتكار وارتفاع أسعار القمح والطحين'
                        : phase === 3
                          ? '4. أسراب الجراد عام 1915 تضرب المحاصيل'
                          : 'قمح في الداخل… وبيت على الساحل يعجز عن شرائه'
                }
                x={1242}
                y={52}
                maxWidth={1200}
                fontSize={30}
                fontWeight={800}
                fill="#F5E9D3"
                align="right"
                maxLines={1}
              />

              {/* PHASE 0: Naval Blockade (Sea + Warships + Red Barrier) */}
              {phase === 0 ? (
                <g transform="translate(68 124)">
                  <rect x={0} y={0} width={1140} height={460} rx={8} fill="#233240" stroke={INK} strokeWidth={3} />
                  <rect x={0} y={248} width={1140} height={212} fill="#2B465E" />
                  {/* Beirut coastline silhouette right */}
                  <path d="M 920 265 L 1140 210 L 1140 460 L 890 460 Z" fill="#7D6850" stroke={INK} strokeWidth={3} />
                  <RtlText text="ساحل بيروت" x={1035} y={345} maxWidth={180} fontSize={24} fontWeight={700} fill="#F2E4CB" align="center" maxLines={1} />
                  {/* Allied blockade warships */}
                  {[160, 470].map((sx, si) => (
                    <g key={sx} transform={`translate(${sx + Math.sin(t * 2 + si) * 8} 190)`}>
                      <path d="M 0 60 L 34 22 L 220 22 L 248 60 Z" fill="#464E56" stroke={INK} strokeWidth={3.5} />
                      <rect x={84} y={-14} width={22} height={36} fill="#343A40" stroke={INK} strokeWidth={2.5} />
                      <rect x={128} y={-22} width={24} height={44} fill="#343A40" stroke={INK} strokeWidth={2.5} />
                    </g>
                  ))}
                  {/* Animated blockade line */}
                  <line x1={760} y1={130} x2={760} y2={425} stroke="#D44D3D" strokeWidth={8} strokeDasharray="18 12" />
                  <RtlText text="خط الحصار البحري يمنع وصول السفن والمؤن" x={400} y={405} maxWidth={640} fontSize={25} fontWeight={700} fill="#F0D4C8" align="center" maxLines={1} />
                </g>
              ) : null}

              {/* PHASE 1: Requisitioned Supply Cart hauling grain away */}
              {phase === 1 ? (
                <g transform="translate(68 124)">
                  <rect x={0} y={0} width={1140} height={460} rx={8} fill="#322820" stroke={INK} strokeWidth={3} />
                  <rect x={0} y={325} width={1140} height={135} fill="#5C4834" />
                  {/* Moving military supply cart piled with grain sacks */}
                  <g transform={`translate(${cartX} 165)`}>
                    <rect x={0} y={50} width={310} height={95} rx={6} fill="#6E5238" stroke={INK} strokeWidth={3.5} />
                    {/* Stacked requisitioned grain sacks */}
                    <ellipse cx={82} cy={38} rx={58} ry={34} fill="#C7B493" stroke={INK} strokeWidth={3} />
                    <ellipse cx={182} cy={32} rx={62} ry={38} fill="#D2C09F" stroke={INK} strokeWidth={3} />
                    <ellipse cx={255} cy={44} rx={48} ry={30} fill="#BCA887" stroke={INK} strokeWidth={3} />
                    {/* Turning wooden wheels */}
                    <circle cx={72} cy={160} r={38} fill="#463324" stroke={INK} strokeWidth={4} />
                    <circle cx={238} cy={160} r={38} fill="#463324" stroke={INK} strokeWidth={4} />
                  </g>
                  <MapArrow d="M 160 112 L 960 112" progress={clamp((lt - 3.8) / 2.6, 0, 1)} color="#D9A86C" width={8} />
                  <RtlText text="تحويل القمح والمؤن نحو جبهات القتال" x={570} y={84} maxWidth={700} fontSize={26} fontWeight={700} fill="#F0DEC2" align="center" maxLines={1} />
                </g>
              ) : null}

              {/* PHASE 2: Rising prices curve + shrinking household flour sack */}
              {phase === 2 ? (
                <g transform="translate(68 124)">
                  <rect x={0} y={0} width={1140} height={460} rx={8} fill="#241918" stroke={INK} strokeWidth={3} />
                  {/* Rising price chart */}
                  <line x1={90} y1={360} x2={720} y2={360} stroke="#6E5D50" strokeWidth={4} />
                  <line x1={90} y1={75} x2={90} y2={360} stroke="#6E5D50" strokeWidth={4} />
                  <MapArrow d="M 110 340 L 260 308 L 410 232 L 560 138 L 690 78" progress={priceProg} color="#DF6246" width={10} />
                  <RtlText text="قفزات حادة في أسعار الطحين والخبز" x={400} y={415} maxWidth={600} fontSize={25} fontWeight={700} fill="#F0D8C8" align="center" maxLines={1} />
                  {/* Shrinking household flour sack on right */}
                  <g transform={`translate(930 350) scale(${lerp(1.25, 0.52, priceProg)})`}>
                    <path d="M -54 0 Q -66 -95 -20 -132 L 20 -132 Q 66 -95 54 0 Z" fill="#C7B698" stroke={INK} strokeWidth={4} />
                    <path d="M -24 -132 L -36 -156 L 36 -156 L 24 -132 Z" fill="#B5A181" stroke={INK} strokeWidth={3.5} />
                  </g>
                  <RtlText text="كيس الطحين في البيت" x={930} y={415} maxWidth={280} fontSize={23} fontWeight={700} fill="#E0CDB0" align="center" maxLines={1} />
                </g>
              ) : null}

              {/* PHASE 3: 1915 Locust swarm over coastal wheat fields */}
              {phase === 3 ? (
                <g transform="translate(68 124)">
                  <rect x={0} y={0} width={1140} height={460} rx={8} fill="#362F22" stroke={INK} strokeWidth={3} />
                  <rect x={0} y={320} width={1140} height={140} fill="#6E5A3A" />
                  {/* Bent wheat stalks */}
                  {Array.from({ length: 22 }).map((_, wi) => (
                    <path
                      key={wi}
                      d={`M ${48 + wi * 50} 345 Q ${58 + wi * 50} 290 ${72 + wi * 50} 265`}
                      fill="none"
                      stroke="#B89B5B"
                      strokeWidth={4}
                      opacity={0.75}
                    />
                  ))}
                  {/* Dense drifting locust cloud */}
                  {Array.from({ length: 38 }).map((_, li) => {
                    const lx = ((li * 67 + locustShift * 0.85) % 1080) + 28;
                    const ly = 44 + ((li * 43) % 245) + Math.sin(t * 10 + li) * 8;
                    return (
                      <ellipse
                        key={li}
                        cx={lx}
                        cy={ly}
                        rx={14}
                        ry={5}
                        fill="#221C14"
                        transform={`rotate(${-18 + (li % 3) * 12} ${lx} ${ly})`}
                      />
                    );
                  })}
                  <RtlText text="موجة الجراد — ربيع وصيف 1915" x={570} y={415} maxWidth={680} fontSize={27} fontWeight={800} fill="#F2E4C8" align="center" maxLines={1} />
                </g>
              ) : null}

              {/* PHASE 4: Inland wheat vs empty coastal household table */}
              {phase === 4 ? (
                <g transform="translate(68 124)">
                  <rect x={0} y={0} width={548} height={460} rx={8} fill="#3B3124" stroke="#B8965A" strokeWidth={3} />
                  <RtlText text="قمح متوفر في مناطق داخلية" x={274} y={64} maxWidth={490} fontSize={26} fontWeight={800} fill="#F2E4C8" align="center" maxLines={1} />
                  {[160, 274, 388].map((sx) => (
                    <path key={sx} d={`M ${sx - 42} 335 Q ${sx - 48} 230 ${sx - 16} 195 L ${sx + 16} 195 Q ${sx + 48} 230 ${sx + 42} 335 Z`} fill="#CBB692" stroke={INK} strokeWidth={3.5} />
                  ))}
                  <rect x={592} y={0} width={548} height={460} rx={8} fill="#1E1B1D" stroke="#A65042" strokeWidth={3} />
                  <RtlText text="بيت على الساحل عاجز عن الشراء" x={866} y={64} maxWidth={490} fontSize={26} fontWeight={800} fill="#F0D0C6" align="center" maxLines={1} />
                  {/* Empty household plate on bare wooden table */}
                  <rect x={680} y={290} width={372} height={24} rx={4} fill="#5C4430" stroke={INK} strokeWidth={3} />
                  <ellipse cx={866} cy={282} rx={78} ry={16} fill="#8C8B88" stroke={INK} strokeWidth={3} />
                </g>
              ) : null}
            </g>
          </ArchivalMapFrame>
          <ArchivalMapHeader title="أسباب المجاعة — بيروت وجبل لبنان" yearLabel="1915 — 1917" />
        </g>
      );
    }

    // W19 (214.0 - 221.5): Yusuf reads Maryam's flour line & tucks his leftover bread into Salem's patched pocket
    case 'W19': {
      const p = clamp(lt / 7.5, 0, 1);
      const tuck = easeInOut(clamp((lt - 2.6) / 2.2, 0, 1));
      const yusufPose = idlePose(960, 865, 1.15, 1, t, {
        expr: 'sad',
        yaw: 0.35,
        headTilt: lerp(8, 14, tuck),
        armL: { a: 40, b: 64 },
        armR: { a: lerp(46, 26, tuck), b: lerp(54, 72, tuck) },
        heldPropL: { kind: 'letter', scale: 1.05, gripState: 'gripping' },
        heldPropR: tuck < 0.85 ? { kind: 'breadLoaf', scale: 0.72, gripState: 'gripping' } : undefined,
      });
      return (
        <g>
          <Camera x={960} y={540} z={lerp(1.18, 1.34, p)}>
            <DesertFrontSet t={t} mode="nightCamp" />
            <Actor look={WWI_LOOKS.yusufPatched} pose={yusufPose} />
          </Camera>
          <RtlCard
            title="«أمي باعت غرضًا من البيت عشان تجيب طحين»"
            subtitle="يدسّ بقية خبزه في الجيب المرقع… ولا يستطيع أكله"
            x={80}
            y={64}
            width={580}
            accent="#C89558"
            opacity={clamp(lt / 0.8, 0, 1) * (1 - clamp((lt - 6.6) / 0.8, 0, 1))}
          />
        </g>
      );
    }

    default:
      return null;
  }
};
