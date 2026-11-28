import React from 'react';
import { clamp, easeInOut, lerp } from '../engine/anim';
import { Camera } from '../engine/room';
import { Actor, basePose, walkPose } from '../engine/rig';
import { DesertFrontSet } from '../engine/sets/wwiSets';
import { WWI_LOOKS } from './wwiCast';
import { solveArmToWorldTarget } from './wwiShotsPart1';

const GROUND_Y = 855;
const DECK_REST_Y = 851;
const PATIENT_X = 910;
const HANDLE_DISTANCE = 226;
const INK = '#131118';

// The rig spins around a point above the hips. Offset its origin so the
// back of the coat, rather than the spin pivot, sits on the support.
const lyingPose = (centerX: number, surfaceY: number, scale: number, backWidth: number) => ({
  ...basePose,
  x: centerX - 90 * scale,
  y: surfaceY + (90 - backWidth) * scale,
  scale,
  yaw: 0,
  spin: -90,
  envLight: 'none' as const,
});

export const salemGroundPose = (x: number) => ({
  ...lyingPose(x, GROUND_Y, 0.94, 56),
  expr: 'tired' as const,
  blink: 1,
});

const progress = (time: number, start: number, end: number) =>
  easeInOut(clamp((time - start) / (end - start), 0, 1));

function bearerPose(x: number, handX: number, handY: number, facing: 1 | -1, stepBlend: number, crouch: number) {
  const scale = 0.92;
  const side = facing === 1 ? 'L' : 'R';
  const yaw = facing * 0.56;
  const gait = walkPose(x, GROUND_Y, scale, facing, { expr: 'determined', yaw });
  const hipY = lerp(GROUND_Y - 140 * scale, gait.y, stepBlend) + 108 * crouch;
  const tilt = 50 * facing * crouch;
  const supportingArm = solveArmToWorldTarget(x, GROUND_Y, scale, facing, yaw, side, handX, handY, tilt, hipY);
  return {
    ...gait,
    y: hipY,
    tilt,
    legL: { a: lerp(81 * crouch, gait.legL.a, stepBlend), b: lerp(-156 * crouch, gait.legL.b, stepBlend) },
    legR: { a: lerp(85 * crouch, gait.legR.a, stepBlend), b: lerp(-165 * crouch, gait.legR.b, stepBlend) },
    ...(side === 'L'
      ? { armL: supportingArm, handL: 'grip' as const }
      : { armR: supportingArm, handR: 'grip' as const }),
  };
}

export function WwiEvacuation({ t, lt, patientOffset = 0 }: {
  t: number;
  lt: number;
  /** Vertical perturbation used to generate labelled training clips. */
  patientOffset?: number;
}) {
  const approach = progress(lt, 0, 1.6);
  const lower = progress(lt, 0.95, 1.75);
  const rise = progress(lt, 2.85, 3.7);
  const depart = clamp((lt - 3.7) / 4.8, 0, 1);
  const stepBlend = 1 - lower + rise * progress(lt, 3.7, 4.15);
  const deckX = lerp(390, PATIENT_X + 38, approach) - 720 * depart;
  const deckY = DECK_REST_Y - 132 * (1 - lower + rise);
  const settle = progress(lt, 1.75, 2.85);
  const patientX = lerp(PATIENT_X, deckX - 38, settle);
  const patientY = lerp(GROUND_Y, deckY, settle) + patientOffset * settle;
  const patient = {
    ...lyingPose(patientX, patientY, 0.86, 48),
    expr: 'strain' as const,
    headTilt: -5,
    armL: { a: 7, b: 40 },
    armR: { a: 7, b: 22 },
    legL: { a: 4, b: -8 },
    legR: { a: -2, b: -6 },
  };

  return (
    <g data-evacuation-shot="W22">
      <Camera x={lerp(922, 960, depart)} y={lerp(565, 540, depart)} z={lerp(1.08, 1, depart)}>
        <DesertFrontSet t={t} mode="gazaAutumn" />
        <g data-evacuation-role="salem">
          <Actor look={WWI_LOOKS.salem} pose={salemGroundPose(1415)} shadow={0} />
        </g>
        <Actor look={WWI_LOOKS.medicA} pose={bearerPose(deckX - 252, deckX - HANDLE_DISTANCE, deckY + 12, 1, stepBlend, lower - rise)} />
        <g transform={`translate(${deckX} ${deckY})`}>
          <line x1={-HANDLE_DISTANCE} y1={12} x2={HANDLE_DISTANCE} y2={12} stroke="#4C3926" strokeWidth={12} strokeLinecap="round" />
          <rect data-contact-surface="stretcher" x={-203} y={0} width={406} height={20} rx={5} fill="#C6B89E" stroke={INK} strokeWidth={3} />
        </g>
        <g data-evacuation-role="yusuf">
          <Actor look={WWI_LOOKS.yusufInjured} pose={patient} shadow={0} />
        </g>
        <Actor look={WWI_LOOKS.medicB} pose={bearerPose(deckX + 252, deckX + HANDLE_DISTANCE, deckY + 12, -1, stepBlend, lower - rise)} />
      </Camera>
      <rect x={0} y={0} width={1920} height={1080} fill="#18191D" opacity={0.78 * progress(lt, 6.6, 8.5)} />
    </g>
  );
}
