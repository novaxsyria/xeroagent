import React from 'react';
import { clamp, easeInOut, lerp } from '../engine/anim';
import { Camera } from '../engine/room';
import { Actor, idlePose, walkPose } from '../engine/rig';
import {
  ArchivalMapFrame,
  ArchivalMapHeader,
  BeirutHomeSet,
  BeirutPrintshopSet,
  DesertFrontSet,
  FieldHospitalBedFront,
  FieldHospitalSet,
  getBeirutDrawerKnobPos,
  LocationCard,
  MapArrow,
  RtlCard,
  RtlText,
} from '../engine/sets/wwiSets';
import { WWI_LOOKS } from './wwiCast';
import { salemGroundPose, WwiEvacuation } from './WwiEvacuation';
import { solveArmToWorldTarget } from './wwiShotsPart1';
import { isWwiSpeakerTalking } from './wwiTimelineData';

const INK = '#131118';

/**
 * Renders WWI Episode Acts 5–8 (Shots W20–W33, 03:41.5 – 07:04.132).
 * Every shot uses:
 * - Shared RTL text/card engine (`RtlText`/`RtlCard`/`ArchivalMapHeader`) with zero clipping
 * - Split front/back hospital bed layering + frame-by-frame crutch-to-mattress-to-pillow kinematics
 * - Exact 2-bone IK drawer grip in W27
 * - Narration-synced visual progression every ~3–4.5s (strictly <= 5s max)
 */
export const renderWwiShotPart2 = (
  shotId: string,
  t: number,
  lt: number,
  w22PatientOffset = 0,
): React.ReactNode | null => {
  const talk = (sp: 'mother' | 'yusuf' | 'maryam' | 'newWorker') =>
    isWwiSpeakerTalking(sp, t) ? 0.52 + 0.35 * Math.abs(Math.sin(t * 15)) : 0;

  switch (shotId) {
    // W20 (221.5 - 231.0): Gaza, Autumn 1917 — march -> distant tension -> non-graphic concussion & fall
    case 'W20': {
      const hitAt = clamp((lt - 5.2) / 1.4, 0, 1);
      const subtleShake = lt > 5.2 && lt < 6.2 ? Math.sin(lt * 34) * 5 * (1 - (lt - 5.2)) : 0;
      const yusufPose =
        hitAt < 0.25
          ? walkPose(
              lerp(640, 910, clamp(lt / 5.2, 0, 1)),
              855,
              0.98,
              1,
              { expr: 'worried' },
              185,
              0,
            )
          : idlePose(915, lerp(855, 925, easeInOut(hitAt)), 0.98, 1, t, {
              expr: 'strain',
              yaw: 0.45,
              tilt: lerp(12, 34, hitAt),
              legL: { a: -24, b: -58 },
              legR: { a: 42, b: -16 },
              armL: { a: 48, b: 18 },
              armR: { a: 28, b: 44 },
            });
      const salemPose =
        hitAt < 0.2
          ? walkPose(lerp(1060, 1270, clamp(lt / 5.2, 0, 1)), 855, 1.04, 1, { expr: 'determined' }, 185, 1.0)
          : idlePose(1280, lerp(855, 932, easeInOut(hitAt)), 1.04, -1, t, {
              expr: 'tired',
              yaw: -0.5,
              tilt: lerp(8, -58, hitAt),
              legL: { a: 22, b: -24 },
              legR: { a: -20, b: -35 },
            });
      return (
        <g>
          <Camera x={960 + subtleShake} y={lerp(540, 615, hitAt)} z={lerp(1.03, 1.22, hitAt)}>
            <DesertFrontSet t={t} mode="gazaAutumn" />
            {hitAt > 0 ? (
              <ellipse
                cx={1480}
                cy={lerp(660, 560, hitAt)}
                rx={lerp(60, 240, hitAt)}
                ry={lerp(35, 135, hitAt)}
                fill="#A8967E"
                opacity={0.46 * (1 - hitAt * 0.4)}
              />
            ) : null}
            <Actor look={WWI_LOOKS.salem} pose={salemPose} />
            <Actor look={WWI_LOOKS.yusufPatched} pose={yusufPose} />
          </Camera>
          <LocationCard title="غزة، خريف 1917" subtitle="انكسار الخط العثماني" accent="#C4674E" opacity={clamp(lt / 0.8, 0, 1)} />
        </g>
      );
    }

    // W21 (231.0 - 239.5): Ground-level POV — Yusuf reaches toward Salem's stitched cuff thread
    case 'W21': {
      const p = clamp(lt / 8.5, 0, 1);
      const reach = easeInOut(clamp(lt / 3.8, 0, 1));
      const yusufPose = idlePose(740, 920, 1.06, 1, t, {
        expr: 'sad',
        yaw: 0.65,
        tilt: 38,
        armL: { a: lerp(52, 84, reach), b: 10 },
        armR: { a: 32, b: 36 },
        legL: { a: -35, b: -45 },
        legR: { a: 32, b: -20 },
      });
      const salemPose = salemGroundPose(1415);
      return (
        <g>
          <Camera x={960} y={660} z={lerp(1.25, 1.46, p)}>
            <DesertFrontSet t={t} mode="gazaAutumn" />
            <Actor look={WWI_LOOKS.salem} pose={salemPose} shadow={0} />
            <Actor look={WWI_LOOKS.yusufPatched} pose={yusufPose} />
          </Camera>
          {/* Focused macro medallion highlighting Salem's iconic stitched cuff thread */}
          <g opacity={clamp((lt - 1.2) / 0.9, 0, 0.96)} transform={`translate(1520 265) scale(${lerp(0.92, 1.04, clamp((lt - 1.2) / 6.5, 0, 1))})`}>
            <circle cx={0} cy={0} r={140} fill="#362F27" stroke="#D9BF93" strokeWidth={4.5} />
            <rect x={-95} y={-32} width={135} height={64} rx={12} fill="#615C44" stroke={INK} strokeWidth={4} />
            <line x1={20} y1={-28} x2={20} y2={28} stroke="#EFE1BC" strokeWidth={4} strokeDasharray="8 6" />
            <path d="M 22 -10 Q 52 -4 68 24" fill="none" stroke="#F4E7C3" strokeWidth={3.5} strokeLinecap="round" />
            <RtlText text="الخيط في كم سالم" x={0} y={96} maxWidth={220} fontSize={22} fontWeight={700} fill="#E8D8B8" align="center" maxLines={1} />
          </g>
        </g>
      );
    }

    // W22 (239.5 - 248.0): Stretcher evacuation in complete musical silence; Salem stays behind
    case 'W22':
      return <WwiEvacuation t={t} lt={lt} patientOffset={w22PatientOffset} />;

    // W23 (248.0 - 268.0): Frame-by-frame injured bed entry (crutch -> hand brace -> sit -> legs under blanket)
    // -> enamel tin plate drops at 252.2s -> flinch -> embarrassed look under bed -> Shell Shock RTL card!
    case 'W23': {
      // Phase 1 (0.0..1.05s): Approach bed on crutch (tip anchored to floor groundY=855)
      // Phase 2 (1.05..2.05s): Set crutch on stand, palm braces on mattress edge (y=702), pelvis lowers onto mattress
      // Phase 3 (2.05..3.35s): Legs lift cleanly behind draped blanket (FieldHospitalBedFront), torso reclines to pillow
      // Phase 4 (4.0..8.5s): Tin plate drops at lt=4.2s -> Yusuf jolts & shields head
      // Phase 5 (8.5..11.4s): Embarrassed recovery looking under bed; Doctor steps gently closer
      // Phase 6 (11.4..20.0s): Shell Shock RTL card cleanly displayed inside safe zone (zero clipping!)
      const approachP = easeInOut(clamp(lt / 1.05, 0, 1));
      const sitP = easeInOut(clamp((lt - 1.05) / 1.0, 0, 1));
      const reclineP = easeInOut(clamp((lt - 2.05) / 1.3, 0, 1));
      const dropped = lt >= 4.05;
      const flinch = clamp((lt - 4.15) / 0.28, 0, 1) * (1 - clamp((lt - 8.2) / 1.2, 0, 1));
      const lookUnder = clamp((lt - 8.2) / 0.9, 0, 1) * (1 - clamp((lt - 11.4) / 1.1, 0, 1));
      const plateY = dropped ? lerp(668, 845, easeInOut(clamp((lt - 4.05) / 0.32, 0, 1))) : 668;
      const bedSag = clamp(sitP * 0.75 + reclineP * 0.25, 0, 1);
      const blanketCover = reclineP;
      const crutchOnStand = lt >= 1.15;

      let yusufPose;
      if (lt < 1.05) {
        // Phase 1: Walking carefully right-to-left beside cot with crutch planted on floor
        const walkX = lerp(905, 795, approachP);
        yusufPose = walkPose(
          walkX,
          855,
          0.95,
          -1,
          {
            expr: 'tired',
            handR: 'grip',
            heldPropR: { kind: 'crutch', scale: 0.94, gripState: 'gripping' },
          },
          225,
          0,
          { loadedArm: 'near' },
        );
      } else if (lt < 2.05) {
        // Phase 2: Hand braces directly on mattress edge (742, 702) while hips lower onto bed edge
        const curX = lerp(795, 760, sitP);
        const curFeetY = lerp(855, 830, sitP);
        const braceArmL = solveArmToWorldTarget(curX, curFeetY, 0.95, 1, 0.45, 'L', 715, 702);
        const braceArmR = solveArmToWorldTarget(curX, curFeetY, 0.95, 1, 0.45, 'R', 812, 702);
        yusufPose = idlePose(curX, curFeetY, 0.95, 1, t, {
          expr: 'strain',
          yaw: 0.45,
          tilt: lerp(6, 12, sitP),
          headTilt: lerp(4, 10, sitP),
          armL: braceArmL,
          armR: braceArmR,
          legL: { a: lerp(8, 56, sitP), b: lerp(-8, -68, sitP) },
          legR: { a: lerp(-4, 44, sitP), b: lerp(-6, -54, sitP) },
          groundY: 855,
        });
      } else {
        // Phase 3-6: Seated/reclining comfortably INSIDE the bed layers (legs behind FieldHospitalBedFront!)
        const curX = lerp(760, 686, reclineP);
        const curFeetY = lerp(830, 818, reclineP);
        const baseTilt = lerp(12, -16, reclineP);
        const finalTilt = baseTilt + flinch * 38 + lookUnder * 32;
        const baseArmL = { a: lerp(18, 12, reclineP), b: lerp(38, 18, reclineP) };
        const baseArmR = { a: lerp(22, 16, reclineP), b: lerp(36, 20, reclineP) };

        yusufPose = idlePose(curX, curFeetY, 0.95, 1, t, {
          expr: flinch > 0.2 ? 'shock' : lt > 8.5 ? 'sad' : 'tired',
          yaw: 0.48,
          tilt: finalTilt,
          headTilt: lerp(4, -6, reclineP) + flinch * 22 + lookUnder * 20,
          armL: {
            a: lerp(baseArmL.a, 82, flinch) - lookUnder * 18,
            b: lerp(baseArmL.b, 96, flinch) - lookUnder * 22,
          },
          armR: {
            a: lerp(baseArmR.a, 74, flinch) + lookUnder * 24,
            b: lerp(baseArmR.b, 92, flinch) - lookUnder * 26,
          },
          // Legs tucked smoothly forward along mattress behind draped blanket
          legL: { a: lerp(56, 82, reclineP), b: lerp(-68, -14, reclineP) },
          legR: { a: lerp(44, 76, reclineP), b: lerp(-54, -18, reclineP) },
          groundY: 855,
        });
      }

      const doctorX = lerp(1360, 1225, easeInOut(clamp((lt - 7.5) / 4.5, 0, 1)));
      const doctorPose = idlePose(doctorX, 855, 0.98, -1, t, {
        expr: flinch > 0.2 ? 'worried' : 'neutral',
        yaw: -0.52,
        headTilt: flinch > 0.2 ? 6 : 2,
        armR: { a: 28, b: 56 },
        heldPropR: { kind: 'notebook', scale: 0.95, gripState: 'gripping' },
      });

      const shockCard = clamp((lt - 10.6) / 0.9, 0, 1);
      const camX = lt < 4.0 ? lerp(830, 880, lt / 4.0) : lt < 10.6 ? lerp(880, 935, (lt - 4.0) / 6.6) : lerp(935, 860, (lt - 10.6) / 9.4);
      const camZ = lt < 4.0 ? lerp(1.16, 1.12, lt / 4.0) : lerp(1.12, 1.24, clamp((lt - 4.0) / 16.0, 0, 1));

      return (
        <g>
          <Camera x={camX} y={548} z={camZ}>
            {/* BACK LAYER: Ward, iron headboard, mattress, pillow, bedside props, resting crutch */}
            <FieldHospitalSet t={t} bedSag={bedSag} crutchOnStand={crutchOnStand} />
            {/* ACTOR LAYER: Yusuf sits cleanly INSIDE bed layers */}
            <Actor look={WWI_LOOKS.yusufHospital} pose={yusufPose} shadow={reclineP > 0.35 ? 0 : 0.85} />
            {/* FRONT LAYER: Draped wool hospital blanket + front iron frame rail (zero clipping!) */}
            <FieldHospitalBedFront blanketCover={blanketCover} />
            <Actor look={WWI_LOOKS.doctor} pose={doctorPose} />
            {/* Enamel tin plate falling beside Yusuf's cot at 252.2s */}
            <ellipse
              cx={1068 + (dropped ? 26 : 0)}
              cy={plateY}
              rx={32}
              ry={9}
              fill="#BFC5CC"
              stroke={INK}
              strokeWidth={3}
              transform={dropped ? `rotate(${14 * Math.sin(clamp((lt - 4.05) * 14, 0, 3.14))} 1094 ${plateY})` : undefined}
            />
          </Camera>
          <LocationCard title="مستشفى الميدان — التعافي" opacity={clamp(lt / 0.8, 0, 1)} />
          {/* Fixed RTL Shell Shock Card (clean right alignment inside safe zone, zero overflow!) */}
          {shockCard > 0.02 ? (
            <RtlCard
              title="صدمة القصف (Shell Shock)"
              subtitle={
                lt < 15.2
                  ? 'وصف الأطباء وقتها ردّة الفعل اللاإرادية باسم صدمة القصف'
                  : 'آثار الصدمة النفسية تبقى في الجسد حتى بعد الخروج من الخطر'
              }
              x={1195}
              y={64}
              width={642}
              minHeight={122}
              accent="#8FA6BD"
              bg="#14161D"
              opacity={shockCard}
              dataCard="shell-shock"
            />
          ) : null}
        </g>
      );
    }

    // W24 (268.0 - 283.0): Narration-synced Hospital Medicine — X-Ray -> Blood Transfusion -> Crutch Weight-Bearing Step
    // FIXED RTL cards inside safe zone with generous padding and zero overflow!
    case 'W24': {
      // 0..4.8s (268.0..272.8s): X-Ray plate focus (Yusuf resting in layered bed + Doctor)
      // 4.8..9.6s (272.8..277.6s): Blood Preservation & Transfusion focus
      // 9.6..15.0s (277.6..283.0s): Yusuf stands & walks carefully with wooden crutch learning to bear weight
      const walkingStage = lt >= 9.4;
      const walkProg = easeInOut(clamp((lt - 9.4) / 5.6, 0, 1));
      const xrayOpacity = clamp(lt / 0.7, 0, 1) * (1 - clamp((lt - 9.4) / 0.7, 0, 1));
      const bloodOpacity = clamp((lt - 4.4) / 0.8, 0, 1) * (1 - clamp((lt - 9.8) / 0.7, 0, 1));

      const yusufResting = idlePose(686, 818, 0.95, 1, t, {
        expr: 'tired',
        yaw: 0.45,
        tilt: -14,
        headTilt: -4,
        armL: { a: 12, b: 18 },
        armR: { a: 16, b: 20 },
        legL: { a: 82, b: -14 },
        legR: { a: 76, b: -18 },
        groundY: 855,
      });
      const yusufCrutch = walkPose(
        lerp(560, 960, walkProg),
        855,
        0.96,
        1,
        {
          expr: 'determined',
          handL: 'grip',
          heldPropL: { kind: 'crutch', scale: 0.95, gripState: 'gripping' },
        },
        245,
        0,
        { loadedArm: 'near' },
      );
      const doctorPose = idlePose(945, 855, 0.94, -1, t, {
        expr: 'neutral',
        yaw: -0.5,
        armR: { a: 36, b: 56 },
        heldPropR: { kind: 'notebook', scale: 0.95, gripState: 'gripping' },
      });

      return (
        <g>
          <Camera
            x={walkingStage ? lerp(760, 920, walkProg) : lerp(920, 900, clamp(lt / 9.4, 0, 1))}
            y={540}
            z={walkingStage ? lerp(1.06, 1.16, walkProg) : 1.0}
          >
            <FieldHospitalSet t={t} bedSag={walkingStage ? 0 : 0.9} crutchOnStand={!walkingStage} />
            {!walkingStage ? (
              <>
                <Actor look={WWI_LOOKS.yusufHospital} pose={yusufResting} shadow={0} />
                <FieldHospitalBedFront blanketCover={1} />
                <Actor look={WWI_LOOKS.doctor} pose={doctorPose} />
              </>
            ) : (
              <>
                <FieldHospitalBedFront blanketCover={0} />
                <Actor look={WWI_LOOKS.yusufHospital} pose={yusufCrutch} />
              </>
            )}
          </Camera>

          <LocationCard
            title={walkingStage ? 'التعافي — أولى الخطوات بالعكّاز' : 'طب الحرب العالمية الأولى'}
            opacity={1}
          />

          {/* Vintage Medical Schematic Cards (right safe zone x=1208..1844, completely clear of Doctor's face!) */}
          <g transform="translate(1208 82)">
            {/* X-Ray Diagram Card */}
            {xrayOpacity > 0.02 ? (
              <g opacity={xrayOpacity} data-card="hospital-xray">
                <rect x={0} y={0} width={636} height={246} rx={12} fill="#121A24" fillOpacity={0.94} stroke="#7CA8CC" strokeWidth={2.5} />
                <rect x={622} y={14} width={5} height={218} rx={2.5} fill="#7CA8CC" />
                {/* Radiograph plate illustration (left side of card, cleanly separated from right-aligned Arabic!) */}
                <g transform="translate(110 124)">
                  <rect x={-86} y={-72} width={172} height={144} rx={8} fill="#0B131D" stroke="#5E8BB0" strokeWidth={2.5} />
                  <line x1={-28} y1={-50} x2={-15} y2={50} stroke="#CFE6F7" strokeWidth={11} strokeLinecap="round" opacity={0.86} />
                  <line x1={17} y1={-46} x2={10} y2={50} stroke="#CFE6F7" strokeWidth={8} strokeLinecap="round" opacity={0.72} />
                  <circle cx={32} cy={4} r={7 + Math.sin(t * 5) * 2.5} fill="#F2B866" />
                  <circle cx={32} cy={4} r={16} fill="none" stroke="#F2B866" strokeWidth={1.8} strokeDasharray="4 3" opacity={0.7} />
                </g>
                {/* Right-aligned Arabic text strictly inside x=214..606 */}
                <RtlText
                  text="الأشعة السينية (تحديد الشظايا)"
                  x={606}
                  y={52}
                  maxWidth={388}
                  fontSize={25}
                  fontWeight={800}
                  fill="#E8F2FC"
                  align="right"
                  maxLines={2}
                />
                <RtlText
                  text="ساعدت الأطباء على تحديد موضع الشظايا بدقة قبل الجراحة في مستشفيات الحرب."
                  x={606}
                  y={128}
                  maxWidth={388}
                  fontSize={19}
                  fontWeight={500}
                  fill="#B8CDE0"
                  align="right"
                  maxLines={3}
                />
              </g>
            ) : null}

            {/* Blood Preservation & Transfusion Card */}
            {bloodOpacity > 0.02 ? (
              <g transform="translate(0 272)" opacity={bloodOpacity} data-card="hospital-blood">
                <rect x={0} y={0} width={636} height={240} rx={12} fill="#1C1417" fillOpacity={0.94} stroke="#C2716A" strokeWidth={2.5} />
                <rect x={622} y={14} width={5} height={212} rx={2.5} fill="#C2716A" />
                {/* Glass blood preservation bottle & tubing (left side of card) */}
                <g transform="translate(110 118)">
                  <rect x={-30} y={-60} width={60} height={102} rx={12} fill="#2A1D21" stroke="#DFCFC8" strokeWidth={3} />
                  <rect x={-24} y={-12} width={48} height={48} rx={7} fill="#9C2E32" />
                  <circle cx={0} cy={46 + ((t * 28) % 24)} r={3.5} fill="#D4585B" />
                  <path d="M 0 42 L 0 74 Q 0 88 46 88" fill="none" stroke="#C7585B" strokeWidth={4} />
                </g>
                {/* Right-aligned Arabic text strictly inside x=214..606 */}
                <RtlText
                  text="حفظ الدم ونقله للمصابين"
                  x={606}
                  y={52}
                  maxWidth={388}
                  fontSize={25}
                  fontWeight={800}
                  fill="#F6EAE7"
                  align="right"
                  maxLines={2}
                />
                <RtlText
                  text="تطوير طرق حفظ الدم ونقله أنقذ حياة آلاف المصابين ليتعلموا كيف يعيشون يومهم من جديد."
                  x={606}
                  y={124}
                  maxWidth={388}
                  fontSize={19}
                  fontWeight={500}
                  fill="#DFC7C4"
                  align="right"
                  maxLines={3}
                />
              </g>
            ) : null}
          </g>
        </g>
      );
    }

    // W25 (283.0 - 310.8): US & Russia Turning Point (1917-1918) — EXPLICITLY CALLED OUT BY USER!
    // Screen-space ArchivalMapHeader (ZERO clipping at 05:06!) + 7 narration-synced dynamic visual beats!
    case 'W25': {
      // Exact narration beat map:
      // 0.0..3.4s  (283.0..286.4s): Wide Atlantic-to-Russia archival map
      // 3.4..7.2s  (286.4..290.2s): Zoom into US -> April 1917 entry highlighted
      // 7.2..10.4s (290.2..293.4s): U-boat submarine warfare cutaway panel
      // 10.4..13.6s(293.4..296.6s): Zimmermann / Mexico telegram cutaway panel
      // 13.6..18.0s(296.6..301.0s): Widen & pan right to Russia -> Tsar falls & Bolsheviks rise
      // 18.0..22.6s(301.0..305.6s): Separate peace & Russia exits war (March 1918) on map/timeline
      // 22.6..27.8s(305.6..310.8s): Widen across Atlantic -> Surge of US troop convoys arriving in Europe
      const usHighlight = clamp((lt - 3.0) / 1.5, 0, 1);
      const uboatOpacity = clamp((lt - 7.0) / 0.6, 0, 1) * (1 - clamp((lt - 10.2) / 0.6, 0, 1));
      const telegramOpacity = clamp((lt - 10.2) / 0.6, 0, 1) * (1 - clamp((lt - 13.5) / 0.6, 0, 1));
      const rusHighlight = clamp((lt - 13.5) / 1.8, 0, 1);
      const rusExit = clamp((lt - 17.8) / 2.2, 0, 1);
      const troopsSurge = clamp((lt - 22.2) / 3.4, 0, 1);

      // Purposeful camera choreography: Wide -> US zoom -> Pan across Europe to Russia -> Widen to Atlantic convoys
      let camX = 960;
      let camY = 530;
      let camZ = 1.0;
      if (lt < 3.4) {
        const u = easeInOut(lt / 3.4);
        camX = lerp(960, 920, u);
        camZ = lerp(1.0, 1.04, u);
      } else if (lt < 13.5) {
        const u = easeInOut(clamp((lt - 3.4) / 2.0, 0, 1));
        camX = lerp(920, 560, u);
        camY = lerp(530, 465, u);
        camZ = lerp(1.04, 1.24, u);
      } else if (lt < 22.4) {
        const u = easeInOut(clamp((lt - 13.5) / 2.2, 0, 1));
        camX = lerp(560, 1380, u);
        camY = lerp(465, 465, u);
        camZ = lerp(1.24, 1.22, u);
      } else {
        const u = easeInOut(clamp((lt - 22.4) / 2.2, 0, 1));
        camX = lerp(1380, 820, u);
        camY = lerp(465, 510, u);
        camZ = lerp(1.22, 1.04, u);
      }

      const stageBadge =
        lt < 3.4
          ? '1917 — موازين القوى قبل التحوّل الكبير'
          : lt < 7.2
            ? 'أبريل 1917 — دخول الولايات المتحدة الحرب'
            : lt < 10.4
              ? 'حرب الغواصات الألمانية في المحيط الأطلسي'
              : lt < 13.6
                ? 'برقية زيمرمان (المكسيك) — 1917'
                : lt < 18.0
                  ? 'روسيا 1917 — سقوط القيصر وصعود البلاشفة'
                  : lt < 22.6
                    ? 'مارس 1918 — صلح منفصل وخروج روسيا من الحرب'
                    : '1918 — تدفّق القوات الأمريكية نحو أوروبا';

      return (
        <g>
          <Camera x={camX} y={camY} z={camZ}>
            <ArchivalMapFrame title="تحوّل موازين الحرب" yearLabel="1917 — 1918" hideHeader>
              {/* Atlantic Ocean tint band */}
              <rect x={485} y={140} width={310} height={620} rx={12} fill="#9DB3C0" opacity={0.34} />
              <RtlText text="المحيط الأطلسي" x={640} y={670} maxWidth={260} fontSize={22} fontWeight={700} fill="#344B5A" align="center" maxLines={1} />

              {/* UNITED STATES (Left) */}
              <g data-map-region="us">
                <rect
                  x={150}
                  y={275}
                  width={345}
                  height={285}
                  rx={12}
                  fill={usHighlight > 0.15 ? '#6D93BE' : '#B5BEC8'}
                  stroke={usHighlight > 0.15 ? '#1D3E63' : '#362E25'}
                  strokeWidth={usHighlight > 0.15 ? 5 : 3.5}
                />
                <RtlText text="الولايات المتحدة" x={322} y={360} maxWidth={310} fontSize={32} fontWeight={800} fill="#101B29" align="center" maxLines={1} />
                <RtlText text="دخول الحرب — أبريل 1917" x={322} y={418} maxWidth={310} fontSize={23} fontWeight={700} fill="#172A40" align="center" maxLines={1} opacity={clamp(usHighlight * 1.6, 0.25, 1)} />
                <RtlText text="حرب الغواصات + برقية المكسيك" x={322} y={468} maxWidth={300} fontSize={19} fontWeight={600} fill="#243447" align="center" maxLines={2} opacity={usHighlight} />
              </g>

              {/* EUROPE (Center) */}
              <g data-map-region="europe">
                <rect x={785} y={310} width={330} height={280} rx={12} fill="#C6A070" stroke="#362E25" strokeWidth={3.5} />
                <RtlText text="أوروبا" x={950} y={445} maxWidth={280} fontSize={38} fontWeight={800} fill="#261A10" align="center" maxLines={1} />
                <RtlText text="الجبهة الغربية" x={950} y={495} maxWidth={260} fontSize={22} fontWeight={700} fill="#4A321F" align="center" maxLines={1} />
              </g>

              {/* RUSSIA (Right) */}
              <g data-map-region="russia">
                <rect
                  x={1235}
                  y={245}
                  width={520}
                  height={355}
                  rx={12}
                  fill={rusExit > 0.25 ? '#B8A096' : rusHighlight > 0.15 ? '#B8786C' : '#9EB69E'}
                  stroke={rusHighlight > 0.15 ? '#6E241C' : '#362E25'}
                  strokeWidth={rusHighlight > 0.15 ? 5 : 3.5}
                />
                <RtlText text="روسيا" x={1495} y={335} maxWidth={460} fontSize={40} fontWeight={800} fill="#241512" align="center" maxLines={1} />
                {rusHighlight > 0.1 ? (
                  <g opacity={rusHighlight}>
                    {/* Tilted/fallen imperial crown motif */}
                    <g transform={`translate(1495 385) rotate(${lerp(0, -34, rusHighlight)})`} opacity={lerp(0.95, 0.4, rusExit)}>
                      <path d="M -26 12 L -32 -12 L -12 0 L 0 -18 L 12 0 L 32 -12 L 26 12 Z" fill="#C99A44" stroke={INK} strokeWidth={2.4} />
                    </g>
                    <RtlText text="سقوط القيصر وصعود البلاشفة (1917)" x={1495} y={448} maxWidth={480} fontSize={24} fontWeight={800} fill="#3B1813" align="center" maxLines={1} />
                  </g>
                ) : null}
                {rusExit > 0.1 ? (
                  <g opacity={rusExit}>
                    <rect x={1272} y={480} width={446} height={92} rx={8} fill="#241614" fillOpacity={0.88} stroke="#C96454" strokeWidth={2.4} />
                    <RtlText text="صلح منفصل وخروج من الحرب" x={1495} y={518} maxWidth={420} fontSize={23} fontWeight={700} fill="#F5DFD6" align="center" maxLines={1} />
                    <RtlText text="مارس 1918" x={1495} y={552} maxWidth={420} fontSize={20} fontWeight={700} fill="#E2A496" align="center" maxLines={1} />
                  </g>
                ) : null}
              </g>

              {/* Russian Eastern Front withdrawal dashed arrow */}
              <MapArrow d="M 1118 445 L 1232 445" progress={rusExit} color="#8E2B22" width={8} dashed />

              {/* US -> Europe Atlantic Troop Convoy Arrows */}
              <MapArrow d="M 495 365 Q 640 310 785 375" progress={usHighlight} color="#1E4C80" width={9} />
              <MapArrow d="M 495 435 Q 640 420 785 440" progress={troopsSurge} color="#1A4575" width={11} />
              <MapArrow d="M 495 505 Q 640 530 785 505" progress={troopsSurge} color="#1A4575" width={11} />
              {troopsSurge > 0.3 ? (
                <g opacity={troopsSurge}>
                  {/* Small convoy transport silhouettes crossing Atlantic */}
                  {[0, 1, 2].map((ci) => {
                    const cx = lerp(520, 745, clamp(troopsSurge - ci * 0.12, 0, 1));
                    const cy = 370 + ci * 66;
                    return (
                      <g key={ci} transform={`translate(${cx} ${cy})`}>
                        <path d="M -18 6 L -12 -6 L 14 -6 L 20 6 Z" fill="#1D3E63" stroke="#E8E0D0" strokeWidth={1.8} />
                      </g>
                    );
                  })}
                </g>
              ) : null}

              {/* Clean 1917-1918 Timeline strip elevated cleanly above bottom subtitle band */}
              <g transform="translate(190 668)">
                <line x1={0} y1={24} x2={1540} y2={24} stroke="#6E5A44" strokeWidth={5} />
                {[
                  { x: 180, label: 'أبريل 1917 — دخول أمريكا', active: usHighlight > 0.2 },
                  { x: 770, label: '1917 — سقوط القيصر والبلاشفة', active: rusHighlight > 0.2 },
                  { x: 1360, label: '1918 — خروج روسيا وتدفّق القوات', active: rusExit > 0.2 || troopsSurge > 0.2 },
                ].map((node) => (
                  <g key={node.label} transform={`translate(${node.x} 24)`}>
                    <circle cx={0} cy={0} r={node.active ? 14 : 9} fill={node.active ? '#9E3226' : '#8A765C'} stroke="#1B1614" strokeWidth={3} />
                    <RtlText text={node.label} x={0} y={44} maxWidth={420} fontSize={21} fontWeight={700} fill={node.active ? '#231610' : '#6A5844'} align="center" maxLines={1} />
                  </g>
                ))}
              </g>
            </ArchivalMapFrame>
          </Camera>

          {/* SCREEN-SPACE HEADER & ACTIVE BEAT BADGE (OUTSIDE <Camera> -> ZERO CLIPPING AT 05:06!) */}
          <ArchivalMapHeader title="تحوّل موازين الحرب — أمريكا وروسيا" yearLabel="1917 — 1918" />
          <RtlCard
            title={stageBadge}
            x={80}
            y={62}
            width={620}
            minHeight={74}
            accent={lt >= 13.5 && lt < 22.5 ? '#B84D3E' : '#4E82B5'}
            titleSize={24}
          />

          {/* Beat 3 Cutaway (7.0..10.4s): German U-Boat Submarine Warfare */}
          {uboatOpacity > 0.02 ? (
            <g opacity={uboatOpacity} transform="translate(1150 205)" data-cutaway="uboat">
              <rect x={0} y={0} width={686} height={356} rx={12} fill="#121A22" fillOpacity={0.95} stroke="#5F8FB8" strokeWidth={3} />
              <RtlText text="حرب الغواصات في المحيط الأطلسي" x={652} y={48} maxWidth={610} fontSize={26} fontWeight={800} fill="#EAF2FA" align="right" maxLines={1} />
              {/* Ocean horizon & submerged U-boat illustration */}
              <g transform="translate(36 74)">
                <rect x={0} y={0} width={614} height={248} rx={8} fill="#1B2E3E" stroke={INK} strokeWidth={2.5} />
                <rect x={0} y={0} width={614} height={92} fill="#2B3D4D" />
                {/* Merchant ship silhouette on surface */}
                <path d="M 410 92 L 430 62 L 550 62 L 570 92 Z" fill="#3B4248" stroke={INK} strokeWidth={2.5} />
                <rect x={472} y={38} width={18} height={24} fill="#2A2F35" />
                {/* Submerged U-boat silhouette + periscope */}
                <g transform={`translate(${lerp(60, 125, clamp((lt - 7.0) / 3.2, 0, 1))} 154)`}>
                  <ellipse cx={110} cy={22} rx={105} ry={22} fill="#2D363F" stroke={INK} strokeWidth={3} />
                  <rect x={82} y={-14} width={44} height={24} rx={4} fill="#36414B" stroke={INK} strokeWidth={2.5} />
                  <line x1={104} y1={-14} x2={104} y2={-66} stroke="#9BB0C2" strokeWidth={4} />
                  <line x1={104} y1={-66} x2={122} y2={-66} stroke="#9BB0C2" strokeWidth={4} />
                </g>
                {/* Dashed torpedo wake line */}
                <line x1={270} y1={174} x2={455} y2={106} stroke="#E27B58" strokeWidth={4} strokeDasharray="10 8" />
              </g>
            </g>
          ) : null}

          {/* Beat 4 Cutaway (10.2..13.6s): Zimmermann Cipher Telegram (Mexico) */}
          {telegramOpacity > 0.02 ? (
            <g opacity={telegramOpacity} transform="translate(1150 205)" data-cutaway="telegram">
              <rect x={0} y={0} width={686} height={356} rx={12} fill="#1E1814" fillOpacity={0.95} stroke="#D4A15A" strokeWidth={3} />
              <RtlText text="برقية زيمرمان — المكسيك (1917)" x={652} y={48} maxWidth={610} fontSize={26} fontWeight={800} fill="#F5E9D3" align="right" maxLines={1} />
              <g transform="translate(46 78)">
                <rect x={0} y={0} width={594} height={242} rx={6} fill="#EFE2C5" stroke={INK} strokeWidth={3.5} />
                <line x1={24} y1={52} x2={570} y2={52} stroke="#4A3A2B" strokeWidth={3} />
                <RtlText text="برقية مشفّرة سرّية — يناير 1917" x={562} y={36} maxWidth={520} fontSize={21} fontWeight={800} fill="#5C3B24" align="right" maxLines={1} />
                <text x={32} y={92} fill="#362D24" fontSize={18} fontFamily="monospace" fontWeight={700}>
                  13042  13401  8501  115  3528  416  17214
                </text>
                <RtlText text="عرض تحالف ألماني مع المكسيك ضد الولايات المتحدة" x={562} y={142} maxWidth={530} fontSize={22} fontWeight={700} fill="#231912" align="right" maxLines={2} />
                {/* Red intercepted seal */}
                <g transform="translate(115 186) rotate(-10)">
                  <rect x={-82} y={-24} width={164} height={48} rx={4} fill="none" stroke="#9E2A22" strokeWidth={4} />
                  <RtlText text="تم اعتراضها" x={0} y={8} maxWidth={150} fontSize={21} fontWeight={800} fill="#9E2A22" align="center" maxLines={1} />
                </g>
              </g>
            </g>
          ) : null}
        </g>
      );
    }

    // W26 (310.8 - 327.5): Dual Armistices — Mudros (Oct 30, 1918) & Nov 11, 1918 (FIXED RTL cards!) + sunlit Beirut daydream
    case 'W26': {
      const p = clamp(lt / 16.7, 0, 1);
      const card1 = clamp((lt - 0.3) / 0.9, 0, 1);
      const card2 = clamp((lt - 5.2) / 0.9, 0, 1);
      const bridgeLine = easeInOut(clamp((lt - 6.0) / 3.8, 0, 1));
      const daydream = easeInOut(clamp((lt - 10.4) / 1.4, 0, 1));
      const plateScale = lerp(0.98, 1.04, clamp(lt / 10.4, 0, 1));
      return (
        <g>
          <rect x={0} y={0} width={1920} height={1080} fill="#141216" />
          <g
            opacity={1 - daydream * 0.85}
            transform={`translate(960 410) scale(${plateScale}) translate(-960 -410)`}
          >
            {/* Mudros Armistice Card (Right, properly right-anchored RTL!) */}
            <g opacity={card1} transform={`translate(1000 185) scale(${lerp(0.96, 1.0, card1)})`} data-card="armistice-mudros">
              <rect x={0} y={0} width={780} height={310} rx={12} fill="#231D1A" stroke="#D49A52" strokeWidth={3.5} />
              <rect x={764} y={18} width={6} height={274} rx={3} fill="#D49A52" />
              <RtlText text="الدولة العثمانية" x={742} y={76} maxWidth={700} fontSize={26} fontWeight={700} fill="#D9A45B" align="right" maxLines={1} />
              <RtlText text="مودروس، 30 أكتوبر 1918" x={742} y={162} maxWidth={700} fontSize={42} fontWeight={800} fill="#F5E9D3" align="right" maxLines={1} />
              <RtlText text="توقيع الهدنة وإنهاء القتال في الشرق الأوسط" x={742} y={232} maxWidth={700} fontSize={24} fontWeight={500} fill="#C4B5A0" align="right" maxLines={2} />
            </g>

            {/* Nov 11 Armistice Card (Left, properly right-anchored RTL!) */}
            <g opacity={card2} transform={`translate(140 185) scale(${lerp(0.96, 1.0, card2)})`} data-card="armistice-nov11">
              <rect x={0} y={0} width={780} height={310} rx={12} fill="#1B2028" stroke="#7EA4C4" strokeWidth={3.5} />
              <rect x={764} y={18} width={6} height={274} rx={3} fill="#7EA4C4" />
              <RtlText text="الجبهة الغربية — ألمانيا" x={742} y={76} maxWidth={700} fontSize={26} fontWeight={700} fill="#8AB2D4" align="right" maxLines={1} />
              <RtlText text="11 نوفمبر 1918" x={742} y={162} maxWidth={700} fontSize={44} fontWeight={800} fill="#EEF3F8" align="right" maxLines={1} />
              <RtlText text="توقيع الهدنة وتوقف القتال على الجبهة الغربية" x={742} y={232} maxWidth={700} fontSize={24} fontWeight={500} fill="#B8C4D0" align="right" maxLines={2} />
            </g>

            {/* Connecting 12-day armistice timeline bridge (animates smoothly 6.0..10.2s) */}
            <g transform="translate(260 585)" opacity={clamp(card2, 0, 1)}>
              <line x1={0} y1={0} x2={1400} y2={0} stroke="#443D38" strokeWidth={5} strokeLinecap="round" />
              <line x1={1400} y1={0} x2={lerp(1400, 0, bridgeLine)} y2={0} stroke="#D49A52" strokeWidth={6} strokeLinecap="round" />
              <circle cx={1400} cy={0} r={11} fill="#D49A52" />
              <circle cx={0} cy={0} r={11} fill={bridgeLine > 0.9 ? '#7EA4C4' : '#443D38'} />
              <RtlText
                text="اثنا عشر يومًا فصلت بين الهدنتين لتنتهي الحرب العالمية الأولى"
                x={700}
                y={54}
                maxWidth={1100}
                fontSize={25}
                fontWeight={700}
                fill="#DDD0BC"
                align="center"
                maxLines={1}
                opacity={clamp(bridgeLine * 1.6, 0, 1)}
              />
            </g>
          </g>

          {/* Soft sunlit daydream of Beirut doors opening */}
          {daydream > 0.02 ? (
            <g opacity={daydream}>
              <Camera x={960} y={540} z={lerp(1.04, 1.15, p)}>
                <BeirutHomeSet t={t} eraMute={0.25} hasHeirloomLamp flourLevel={0.78} />
                <rect x={0} y={0} width={1920} height={1080} fill="#F2D7A8" opacity={0.16} />
              </Camera>
              <RtlCard
                title="تخيّلتُ للهدنة صوتًا…"
                subtitle="أبوابًا تُفتح وبيوتًا تعود كما كانت"
                x={80}
                y={64}
                width={510}
                accent="#E2B26B"
                opacity={daydream}
              />
            </g>
          ) : null}
        </g>
      );
    }

    // W27 (327.5 - 339.2): EXACT opening camera axis — 2-bone IK hand grips brass knob, pulls drawer, places Maryam's letter
    case 'W27': {
      const p = clamp(lt / 11.7, 0, 1);
      const reachKnob = easeInOut(clamp(lt / 0.8, 0, 1));
      const drawerOpen = easeInOut(clamp((lt - 0.8) / 2.4, 0, 1));
      const reachInside = easeInOut(clamp((lt - 3.2) / 0.8, 0, 1));
      const liftToTable = easeInOut(clamp((lt - 4.0) / 1.4, 0, 1));
      const withdrawHand = easeInOut(clamp((lt - 5.4) / 1.6, 0, 1));
      const letterInHand = lt >= 4.0 && lt < 5.4;
      const onTable = lt >= 5.4;

      const knob = getBeirutDrawerKnobPos(drawerOpen);
      const cavity = { x: 1094, y: 710 };
      const tableSpot = { x: 1104, y: 656 };
      const restSpot = { x: 1055, y: 705 };

      let tx = lerp(1060, knob.x, reachKnob);
      let ty = lerp(700, knob.y, reachKnob);
      if (lt >= 3.2 && lt < 4.0) {
        tx = lerp(knob.x, cavity.x, reachInside);
        ty = lerp(knob.y, cavity.y, reachInside);
      } else if (lt >= 4.0 && lt < 5.4) {
        tx = lerp(cavity.x, tableSpot.x, liftToTable);
        ty = lerp(cavity.y, tableSpot.y, liftToTable);
      } else if (lt >= 5.4) {
        tx = lerp(tableSpot.x, restSpot.x, withdrawHand);
        ty = lerp(tableSpot.y, restSpot.y, withdrawHand);
      }

      const motherArmR = solveArmToWorldTarget(1012, 848, 0.96, 1, 0.56, 'R', tx, ty);
      const motherPose = idlePose(1012, 848, 0.96, 1, t, {
        expr: 'sad',
        yaw: 0.56,
        look: 0.55,
        headTilt: lerp(6, 11, p),
        armR: motherArmR,
        handR: lt >= 0.75 && lt < 5.4 ? 'grip' : 'open',
        heldPropR: letterInHand ? { kind: 'letter', scale: 1.0, gripState: 'gripping' } : undefined,
      });
      const yusufPose = idlePose(1345, 855, 1.0, -1, t, {
        expr: 'sad',
        yaw: -0.58,
        look: -0.6,
        headTilt: lerp(5, 11, p),
      });
      return (
        <Camera x={lerp(1105, 1095, p)} y={lerp(592, 608, p)} z={lerp(1.22, 1.4, p)}>
          <BeirutHomeSet
            t={t}
            eraMute={0.94}
            drawerOpen={drawerOpen}
            hasHeirloomLamp={false}
            flourLevel={0.18}
            letterInDrawer={!letterInHand && !onTable}
          />
          <Actor look={WWI_LOOKS.mother} pose={motherPose} />
          <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
          {onTable ? (
            <g transform="translate(1060 648)">
              <rect x={0} y={0} width={92} height={22} rx={2} fill="#EFE2C2" stroke={INK} strokeWidth={2.5} />
              <line x1={14} y1={11} x2={78} y2={11} stroke="#7A654A" strokeWidth={1.8} />
            </g>
          ) : null}
        </Camera>
      );
    }

    // W28 (339.2 - 349.0): Intimate macro on Maryam's final handwritten page — FIXED RTL alignment!
    case 'W28': {
      const p = clamp(lt / 9.8, 0, 1);
      const focusFinalLine = easeInOut(clamp((lt - 2.6) / 2.4, 0, 1));
      const strokeReveal = easeInOut(clamp((lt - 4.4) / 2.2, 0, 1));
      return (
        <g>
          <rect x={0} y={0} width={1920} height={1080} fill="#181517" />
          <Camera
            x={lerp(960, 1055, strokeReveal)}
            y={lerp(495, 595, focusFinalLine)}
            z={lerp(1.0, 1.24, p)}
          >
            <g transform="translate(960 540) rotate(-1.5)">
              <rect x={-460} y={-320} width={920} height={640} rx={8} fill="#F1E4C6" stroke={INK} strokeWidth={5} />
              {[-210, -140, -70, 0, 70, 140, 210].map((ly) => (
                <line key={ly} x1={-410} y1={ly} x2={410} y2={ly} stroke="#9EB0BE" strokeWidth={2} opacity={0.55} />
              ))}
              {/* Fixed RTL right-aligned lines inside x=-400..+390 */}
              <RtlText text="أخي يوسف.. إن شاء الله ترجع بالسلامة" x={390} y={-156} maxWidth={780} fontSize={32} fontWeight={600} fill="#5A4B3C" align="right" maxLines={1} opacity={0.56} />
              <RtlText text="أمي تنتظرك كل يوم عند الشباك.." x={390} y={-86} maxWidth={780} fontSize={32} fontWeight={600} fill="#5A4B3C" align="right" maxLines={1} opacity={0.64} />
              <RtlText text="اليوم الخبّاز فتح" x={390} y={56} maxWidth={780} fontSize={52} fontWeight={800} fill="#231912" align="right" maxLines={1} />
              {/* Tiny unfinished stroke where Maryam's pen stopped */}
              <g opacity={strokeReveal} transform="translate(362 126)">
                <path
                  d="M 10 0 Q -4 4 -18 2"
                  fill="none"
                  stroke="#2B1F16"
                  strokeWidth={4.8}
                  strokeLinecap="round"
                />
                <circle cx={-20} cy={3} r={3.5} fill="#2B1F16" opacity={0.78} />
              </g>
            </g>
          </Camera>
        </g>
      );
    }

    // W29 (349.0 - 354.5): Mother & Yusuf break the loaf together beside the empty window chair
    case 'W29': {
      const p = clamp(lt / 5.5, 0, 1);
      const splitGap = easeInOut(clamp((lt - 1.0) / 1.8, 0, 1)) * 30;
      const motherPose = idlePose(940, 848, 0.94, 1, t, {
        expr: 'sad',
        yaw: 0.45,
        armR: { a: 36, b: 54 },
      });
      const yusufPose = idlePose(1285, 855, 1.0, -1, t, {
        expr: 'sad',
        yaw: -0.5,
        headTilt: 6,
        armL: { a: 38, b: 56 },
      });
      return (
        <Camera x={lerp(940, 855, p)} y={540} z={lerp(1.1, 1.0, p)}>
          <BeirutHomeSet t={t} eraMute={0.86} drawerOpen={0.4} hasHeirloomLamp={false} flourLevel={0.18} />
          <Actor look={WWI_LOOKS.mother} pose={motherPose} />
          <Actor look={WWI_LOOKS.yusufReturnHome} pose={yusufPose} />
          <g transform="translate(1105 654)">
            <ellipse cx={-34 - splitGap} cy={0} rx={36} ry={16} fill="#B87A3C" stroke={INK} strokeWidth={3.2} />
            <ellipse cx={34 + splitGap} cy={0} rx={36} ry={16} fill="#C68848" stroke={INK} strokeWidth={3.2} />
          </g>
        </Camera>
      );
    }

    // W30 (354.5 - 383.0): Four fallen empires -> Czechoslovakia & Poland -> Greater Lebanon 1920 & Mandates (Screen-Space Headers!)
    case 'W30': {
      const p = clamp(lt / 28.5, 0, 1);
      const showLevant = easeInOut(clamp((lt - 14.2) / 1.2, 0, 1));
      const britishFocus = easeInOut(clamp((lt - 20.5) / 2.2, 0, 1));
      return (
        <g>
          <g opacity={1 - showLevant}>
            <Camera x={960} y={lerp(520, 560, clamp(lt / 14.2, 0, 1))} z={lerp(1.0, 1.06, clamp(lt / 14.2, 0, 1))}>
              <ArchivalMapFrame title="نهاية أربع إمبراطوريات ودول جديدة" yearLabel="1918 — 1920" hideHeader>
                {[
                  { x: 185, y: 230, name: 'الإمبراطورية الروسية', delay: 3.2 },
                  { x: 565, y: 230, name: 'الإمبراطورية الألمانية', delay: 4.8 },
                  { x: 945, y: 230, name: 'النمسا والمجر', delay: 6.4 },
                  { x: 1325, y: 230, name: 'الدولة العثمانية', delay: 8.0 },
                ].map((emp) => {
                  const fallen = clamp((lt - emp.delay) / 0.85, 0, 1);
                  return (
                    <g key={emp.name} transform={`translate(${emp.x} ${emp.y})`}>
                      <rect x={0} y={0} width={335} height={152} rx={10} fill="#251F1C" stroke="#8C6E4E" strokeWidth={3} />
                      <RtlText text={emp.name} x={168} y={84} maxWidth={300} fontSize={28} fontWeight={800} fill="#EFE0C6" align="center" maxLines={2} />
                      {fallen > 0.05 ? (
                        <line
                          x1={24}
                          y1={76}
                          x2={lerp(24, 310, fallen)}
                          y2={76}
                          stroke="#B83B2E"
                          strokeWidth={7}
                        />
                      ) : null}
                    </g>
                  );
                })}
                <g opacity={clamp((lt - 9.6) / 1.0, 0, 1)} transform="translate(260 500)">
                  <rect x={0} y={0} width={620} height={240} rx={10} fill="#96B29C" stroke="#2D3C30" strokeWidth={3.5} />
                  <RtlText text="تشيكوسلوفاكيا" x={310} y={106} maxWidth={560} fontSize={40} fontWeight={800} fill="#162218" align="center" maxLines={1} />
                  <RtlText text="دولة جديدة بعد تفكك النمسا والمجر" x={310} y={166} maxWidth={560} fontSize={24} fontWeight={600} fill="#243827" align="center" maxLines={1} />
                </g>
                <g opacity={clamp((lt - 11.4) / 1.0, 0, 1)} transform="translate(1000 500)">
                  <rect x={0} y={0} width={620} height={240} rx={10} fill="#A3B6C6" stroke="#2C3945" strokeWidth={3.5} />
                  <RtlText text="بولندا المستقلة" x={310} y={106} maxWidth={560} fontSize={40} fontWeight={800} fill="#16202A" align="center" maxLines={1} />
                  <RtlText text="عادت دولة مستقلة على خريطة أوروبا" x={310} y={166} maxWidth={560} fontSize={24} fontWeight={600} fill="#233240" align="center" maxLines={1} />
                </g>
              </ArchivalMapFrame>
            </Camera>
            <ArchivalMapHeader title="نهاية أربع إمبراطوريات ودول جديدة" yearLabel="1918 — 1920" />
          </g>

          {/* 1920 Greater Lebanon & French / British Mandates Map */}
          <g opacity={showLevant}>
            <Camera
              x={lerp(840, 960, britishFocus)}
              y={lerp(485, 580, britishFocus)}
              z={lerp(1.12, 1.04, clamp((lt - 24.0) / 4.2, 0, 1))}
            >
              <ArchivalMapFrame title="إعلان دولة لبنان الكبير والانتدابات" yearLabel="بيروت، 1920" hideHeader>
                <rect x={360} y={230} width={660} height={295} rx={12} fill="#8FA8C4" stroke="#2B3D52" strokeWidth={4} />
                <RtlText text="لبنان وسوريا" x={690} y={320} maxWidth={580} fontSize={36} fontWeight={800} fill="#14202E" align="center" maxLines={1} />
                <RtlText text="تحت الانتداب الفرنسي" x={690} y={376} maxWidth={580} fontSize={26} fontWeight={700} fill="#1D2E42" align="center" maxLines={1} />
                <rect x={415} y={412} width={550} height={82} rx={8} fill="#1B2636" stroke="#D9A860" strokeWidth={2.8} />
                <RtlText text="إعلان دولة لبنان الكبير — 1920 (بيروت)" x={690} y={464} maxWidth={520} fontSize={28} fontWeight={800} fill="#F6E6C6" align="center" maxLines={1} />

                <rect
                  x={540}
                  y={565}
                  width={860}
                  height={265}
                  rx={12}
                  fill={britishFocus > 0.2 ? '#CFA17C' : '#C69D7E'}
                  stroke="#4F3524"
                  strokeWidth={britishFocus > 0.2 ? 5 : 4}
                />
                <RtlText text="فلسطين والعراق" x={970} y={672} maxWidth={780} fontSize={36} fontWeight={800} fill="#28190E" align="center" maxLines={1} />
                <RtlText text="تحت الانتداب البريطاني" x={970} y={732} maxWidth={780} fontSize={26} fontWeight={700} fill="#3B2415" align="center" maxLines={1} />
              </ArchivalMapFrame>
            </Camera>
            <ArchivalMapHeader title="إعلان دولة لبنان الكبير والانتدابات" yearLabel="بيروت، 1920" />
          </g>
        </g>
      );
    }

    // W31 (383.0 - 405.0): Treaty of Versailles, League of Nations, Depression & Rise of Nazism (5 crisp <= 4.5s beats!)
    case 'W31': {
      const p = clamp(lt / 22.0, 0, 1);
      const card = lt < 4.8 ? 0 : lt < 9.4 ? 1 : lt < 13.8 ? 2 : lt < 18.0 ? 3 : 4;
      const meta = [
        { date: 'باريس — 1919', title: 'معاهدة فرساي على ألمانيا', body: 'خسارة أراضٍ · قيود على الجيش · تعويضات ثقيلة', accent: '#9E3D2E' },
        { date: 'جنيف — 1920', title: 'قيام عصبة الأمم', body: 'أمل بحل خلافات الدول سلميًا قبل أن تتقاتل', accent: '#3D6B8C' },
        { date: '1929 — ثلاثينيات القرن العشرين', title: 'الكساد والبطالة والأزمة الاقتصادية', body: 'انهيار الأسواق وتفاقم الفقر والصراع السياسي في أوروبا', accent: '#7D5B34' },
        { date: 'ألمانيا — 1933', title: 'استغلال الغضب وصعود النازيين', body: 'توظيف الهزيمة والمعاهدة مع البطالة لإشعال التطرف', accent: '#8C2D24' },
        { date: 'أوروبا — نحو 1939', title: 'طريق مفتوح نحو حرب جديدة', body: 'اجتماع الأزمات المتراكمة أعاد العالم إلى حافة الصدام', accent: '#6B2420' },
      ][card];

      return (
        <g>
          <ArchivalMapFrame title="من فرساي إلى طريق حرب جديدة" yearLabel="1919 — 1938" hideHeader>
            <g transform={`translate(960 545) scale(${lerp(0.98, 1.05, p)})`}>
              <rect x={-560} y={-245} width={1120} height={495} rx={12} fill="#EFE2C6" stroke={INK} strokeWidth={5} />
              <rect x={-560} y={-245} width={1120} height={18} rx={4} fill={meta.accent} />
              <line x1={-500} y1={-142} x2={500} y2={-142} stroke="#2B221B" strokeWidth={3.5} />
              <RtlText text={meta.date} x={0} y={-172} maxWidth={960} fontSize={28} fontWeight={700} fill="#6F4C36" align="center" maxLines={1} />
              <RtlText text={meta.title} x={0} y={-46} maxWidth={1020} fontSize={46} fontWeight={800} fill="#1D1612" align="center" maxLines={2} />
              <RtlText text={meta.body} x={0} y={48} maxWidth={980} fontSize={29} fontWeight={600} fill="#46392E" align="center" maxLines={2} />
              {[0, 1, 2, 3, 4].map((i) => (
                <circle
                  key={i}
                  cx={-160 + i * 80}
                  cy={168}
                  r={i === card ? 14 : 9}
                  fill={i <= card ? meta.accent : '#B5A68E'}
                />
              ))}
            </g>
          </ArchivalMapFrame>
          <ArchivalMapHeader title="من فرساي إلى طريق حرب جديدة" yearLabel="1919 — 1938" />
        </g>
      );
    }

    // W32 (405.0 - 415.0): Beirut, September 1939 — Aged Yusuf (+25 years) reads Poland invasion news
    case 'W32': {
      const p = clamp(lt / 10.0, 0, 1);
      const newsPop = clamp((lt - 2.2) / 0.7, 0, 1) * (1 - clamp((lt - 7.4) / 0.8, 0, 1));
      const somberPush = easeInOut(clamp((lt - 6.8) / 3.2, 0, 1));
      const yusufOld = idlePose(820, 855, 1.0, 1, t, {
        expr: 'sad',
        yaw: 0.42,
        headTilt: lerp(5, 11, p),
        armL: { a: 40, b: 62 },
        heldPropL: { kind: 'letter', scale: 1.25, gripState: 'gripping' },
      });
      const workerPose = idlePose(1140, 855, 0.96, -1, t, {
        expr: 'worried',
        yaw: -0.45,
      });
      return (
        <g>
          <Camera x={lerp(960, 860, somberPush)} y={lerp(540, 515, somberPush)} z={lerp(1.02, 1.22, p)}>
            <BeirutPrintshopSet t={t} era="1939" bakerOpen bakerBreadCount={4} />
            <Actor look={WWI_LOOKS.yusuf1939} pose={yusufOld} />
            <Actor look={WWI_LOOKS.newWorker} pose={workerPose} />
          </Camera>
          <LocationCard title="بيروت، سبتمبر 1939" subtitle="بعد خمسة وعشرين عامًا" accent="#8DA4BA" opacity={clamp(lt / 0.8, 0, 1)} />
          {newsPop > 0.02 ? (
            <g opacity={newsPop} transform="translate(1450 250) rotate(2)">
              <rect x={-325} y={-132} width={650} height={264} rx={10} fill="#EFE2C7" stroke={INK} strokeWidth={4.5} />
              <RtlText text="سبتمبر 1939 — برقية عاجلة من أوروبا" x={0} y={-68} maxWidth={590} fontSize={24} fontWeight={700} fill="#6F4C36" align="center" maxLines={1} />
              <RtlText text="ألمانيا غزت بولندا" x={0} y={4} maxWidth={590} fontSize={38} fontWeight={800} fill="#8A1E1A" align="center" maxLines={1} />
              <RtlText text="بريطانيا وفرنسا تعلنان الحرب على ألمانيا" x={0} y={64} maxWidth={590} fontSize={26} fontWeight={700} fill="#2A2018" align="center" maxLines={1} />
            </g>
          ) : null}
        </g>
      );
    }

    // W33 (415.0 - 424.132): Finale — Apprentice asks what to write to his sister -> «اكتب لها وش أكلت اليوم»
    case 'W33': {
      const p = clamp(lt / 9.132, 0, 1);
      const liftPaper = easeInOut(clamp(lt / 2.6, 0, 1));
      const yusufOld = idlePose(860, 855, 1.02, 1, t, {
        expr: 'calmSmile',
        yaw: 0.54,
        look: 0.5,
        headTilt: lerp(6, 2, p),
        mouthOpen: talk('yusuf'),
        armL: { a: lerp(28, 38, clamp((lt - 6.0) / 2.2, 0, 1)), b: 54 },
      });
      const workerPose = idlePose(1135, 855, 0.96, -1, t, {
        expr: 'worried',
        yaw: -0.54,
        look: -0.5,
        mouthOpen: talk('newWorker'),
        armR: { a: lerp(26, 46, liftPaper), b: lerp(42, 62, liftPaper) },
        heldPropR: { kind: 'letter', scale: 1.05, gripState: 'gripping' },
      });
      const endFade = clamp((lt - 8.2) / 0.9, 0, 1);
      return (
        <g>
          <Camera x={990} y={515} z={lerp(1.14, 1.28, easeInOut(p))}>
            <BeirutPrintshopSet t={t} era="1939" bakerOpen bakerBreadCount={4} />
            <Actor look={WWI_LOOKS.yusuf1939} pose={yusufOld} />
            <Actor look={WWI_LOOKS.newWorker} pose={workerPose} />
          </Camera>
          <rect x={0} y={0} width={1920} height={1080} fill="#09080C" opacity={endFade * 0.72} />
        </g>
      );
    }

    default:
      return null;
  }
};
