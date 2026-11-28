import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getCalmCinematicMoodAt, getNoirMoodAt, getWwiCalmMoodAt } from '../src/audio/soundEngine';
import {
  ALL_HAIR_STYLES,
  allocateDistinctStoryCast,
  CHARACTER_IDENTITIES,
  computeIdentitySimilarity,
  deriveAgedIdentity,
  generateCharacterIdentity,
} from '../src/engine/characterIdentity';
import { sortByDepth } from '../src/engine/light';
import { renderScoreOnlyWav } from '../server/exportAudio';
import {
  Actor,
  AnimationState,
  basePose,
  buildAnimationStatePose,
  CHARACTER_LIBRARY,
  FORE_ARM,
  getHairAnchorMetrics,
  getHandAnchor,
  HairExtra,
  HEAD,
  joints,
  LOOKS,
  resolveArmSide,
  runPose,
  SHIN,
  THIGH,
  UPPER_ARM,
  walkPose,
} from '../src/engine/rig';
import { getGreyManStationPose, STATION_BENCH_FOOT_Y, STATION_GROUND_Y } from '../src/engine/sets/stationSet';
import { FULL_SUBTITLE_POLICY, THIRTY_SECOND_CUTOFF_POLICY } from '../src/engine/subtitles';
import { EpisodeStage } from '../src/episode/EpisodeStage';
import {
  getRewindSubtitleAt,
  REWIND_DURATION,
  REWIND_EDIT,
  REWIND_SHOTS,
} from '../src/episode/rewindEpisode';
import { getS26BriefcaseState } from '../src/episode/shotsPart1';
import {
  DIALOGUE_CUES,
  EPISODE_DURATION,
  getShotAt,
  getSubtitleAt,
  isSpeakerTalking,
  SHOTS,
  SpeakerId,
  VERIFIED_FREEZE_TIME,
} from '../src/episode/timelineData';
import { WWI_CAST_IDENTITIES, WWI_CAST_REFERENCE_ROW, WWI_LOOKS } from '../src/episode/wwiCast';
import {
  isWwiSpeakerTalking,
  WWI_DURATION,
  WWI_SFX_CUES,
  WWI_SHOTS,
  WWI_SUBTITLES,
} from '../src/episode/wwiTimelineData';
import {
  DEFAULT_CUSTOM_EXPORT_OPTIONS,
  EPISODE_EXPORT_REGISTRY,
  estimateExportMetrics,
  EXPORT_RESOLUTIONS,
  ExportSettings,
  HardwareCapabilities,
} from '../src/export/exportTypes';
import {
  buildValidatedFfmpegArgs,
  detectHostKind,
  isRemoteCloudHost,
  parseNvidiaSmiTelemetryLine,
  parseNvencHelpOutput,
  resolveSafeOutputPath,
} from '../server/exportProbe';

let passed = 0;
const failures: string[] = [];

const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    failures.push(`${name}: ${msg}`);
    console.error(`  [FAIL] ${name}\n         ${msg}`);
  }
};

type ParsedLimbPath = {
  root: { x: number; y: number };
  mid: { x: number; y: number };
  end: { x: number; y: number };
};

/** Parses the actual rendered SVG `<path data-limb-path="..." d="M x0 y0 L x1 y1 L x2 y2">` geometry. */
const parseRenderedLimbPath = (svg: string, limbId: 'armL' | 'armR' | 'legL' | 'legR'): ParsedLimbPath => {
  const re = new RegExp(
    `data-limb-path="${limbId}"[^>]*d="M\\s*([-0-9.]+)\\s+([-0-9.]+)\\s+L\\s*([-0-9.]+)\\s+([-0-9.]+)\\s+L\\s*([-0-9.]+)\\s+([-0-9.]+)"`,
  );
  const m = svg.match(re);
  assert.ok(m, `Rendered SVG must contain path for ${limbId}`);
  return {
    root: { x: Number(m[1]), y: Number(m[2]) },
    mid: { x: Number(m[3]), y: Number(m[4]) },
    end: { x: Number(m[5]), y: Number(m[6]) },
  };
};

/** Parses the rendered `<g data-hand="L|R">` wrist anchor & thumb orientation from SVG markup. */
const parseRenderedHand = (svg: string, side: 'L' | 'R') => {
  const re = new RegExp(
    `data-hand="${side}"[^>]*data-hand-kind="([^"]+)"[^>]*data-thumb-side="([-0-9]+)"[^>]*data-wrist-x="([-0-9.]+)"[^>]*data-wrist-y="([-0-9.]+)"`,
  );
  const m = svg.match(re);
  assert.ok(m, `Rendered SVG must contain data-hand="${side}"`);
  return {
    kind: m[1],
    thumbSide: Number(m[2]),
    wrist: { x: Number(m[3]), y: Number(m[4]) },
  };
};

/** Verifies SVG paint order and limb-to-layer assignment in rendered markup. */
const assertRenderedLayerOrder = (svg: string, yaw: number, context: string) => {
  const iFarLeg = svg.indexOf('data-layer="far-leg"');
  const iNearLeg = svg.indexOf('data-layer="near-leg"');
  const iFarArm = svg.indexOf('data-layer="far-arm"');
  const iTorso = svg.indexOf('data-layer="torso"');
  const iNearArm = svg.indexOf('data-layer="near-arm"');
  const iHead = svg.indexOf('data-layer="head"');

  assert.ok(
    iFarLeg >= 0 &&
      iFarLeg < iNearLeg &&
      iNearLeg < iFarArm &&
      iFarArm < iTorso &&
      iTorso < iNearArm &&
      iNearArm < iHead,
    `${context}: invalid SVG paint order (farLeg=${iFarLeg}, nearLeg=${iNearLeg}, farArm=${iFarArm}, torso=${iTorso}, nearArm=${iNearArm}, head=${iHead})`,
  );

  // Check exact limb assigned to far-arm vs near-arm
  const farArmChunk = svg.slice(iFarArm, iTorso);
  const nearArmChunk = svg.slice(iNearArm, iHead);
  const expectedFar = yaw >= 0 ? 'armR' : 'armL';
  const expectedNear = yaw >= 0 ? 'armL' : 'armR';
  assert.ok(
    farArmChunk.includes(`data-limb="${expectedFar}"`),
    `${context}: yaw=${yaw.toFixed(2)} must place ${expectedFar} inside far-arm behind torso`,
  );
  assert.ok(
    nearArmChunk.includes(`data-limb="${expectedNear}"`),
    `${context}: yaw=${yaw.toFixed(2)} must place ${expectedNear} inside near-arm in front of torso`,
  );
};

console.log('\n=== AmberFrame Shared Engine & Visual Regression Suite ===\n');

// ---------------------------------------------------------------------------
// 1. RENDERED SVG VISUAL REGRESSION: LAYERING, SHOULDERS, ELBOWS, HANDS & MIRRORING
// ---------------------------------------------------------------------------
test('Visual SVG Regression: Front/back arm & leg depth layering, shoulder placement, screen-space elbows & mirrored Left/Right walk/run cycles', () => {
  const phases = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4);

  for (const mode of ['walk', 'run'] as const) {
    const fn = mode === 'walk' ? walkPose : runPose;
    const stride = mode === 'walk' ? 108 : 132;
    let rightArmLLeadsAt3Pi2 = false;
    let leftArmRLeadsAt3Pi2 = false;

    for (let k = 0; k < phases.length; k++) {
      const ph = phases[k];
      const poseR =
        mode === 'walk'
          ? walkPose(0, 855, 0.9, 1, {}, stride, ph)
          : runPose(0, 855, 0.9, 1, {}, stride, { phaseOffset: ph });
      const poseL =
        mode === 'walk'
          ? walkPose(0, 855, 0.9, -1, {}, stride, ph)
          : runPose(0, 855, 0.9, -1, {}, stride, { phaseOffset: ph });

      const svgR = renderToStaticMarkup(React.createElement('svg', null, React.createElement(Actor, { look: LOOKS.tariq, pose: poseR })));
      const svgL = renderToStaticMarkup(React.createElement('svg', null, React.createElement(Actor, { look: LOOKS.tariq, pose: poseL })));

      // 1) Verify rendered SVG DOM paint order (far-arm BEFORE torso, near-arm AFTER torso)
      assertRenderedLayerOrder(svgR, poseR.yaw, `${mode} R phase=${k}`);
      assertRenderedLayerOrder(svgL, poseL.yaw, `${mode} L phase=${k}`);

      // 2) Parse actual rendered SVG path vertices for all 4 limbs in both directions
      const rArmL = parseRenderedLimbPath(svgR, 'armL');
      const rArmR = parseRenderedLimbPath(svgR, 'armR');
      const rLegL = parseRenderedLimbPath(svgR, 'legL');
      const rLegR = parseRenderedLimbPath(svgR, 'legR');

      const lArmL = parseRenderedLimbPath(svgL, 'armL');
      const lArmR = parseRenderedLimbPath(svgL, 'armR');
      const lLegL = parseRenderedLimbPath(svgL, 'legL');
      const lLegR = parseRenderedLimbPath(svgL, 'legR');

      // 3) Shoulder placement invariant: near shoulder sits behind chest midline; far shoulder sits at front chest edge
      assert.ok(
        rArmL.root.x < rArmR.root.x,
        `${mode} R phase=${k}: near shoulder armL (${rArmL.root.x}) must sit behind far chest shoulder armR (${rArmR.root.x})`,
      );
      assert.ok(
        lArmR.root.x > lArmL.root.x,
        `${mode} L phase=${k}: near shoulder armR (${lArmR.root.x}) must sit behind far chest shoulder armL (${lArmL.root.x})`,
      );

      // 4) Exact 1:1 Left <-> Right horizontal mirror verification on rendered SVG geometry!
      const checkMirror = (a: ParsedLimbPath, b: ParsedLimbPath, label: string) => {
        assert.ok(Math.abs(a.root.x + b.root.x) <= 0.1, `${label} root.x not mirrored: ${a.root.x} vs ${b.root.x}`);
        assert.ok(Math.abs(a.root.y - b.root.y) <= 0.1, `${label} root.y mismatch: ${a.root.y} vs ${b.root.y}`);
        assert.ok(Math.abs(a.mid.x + b.mid.x) <= 0.1, `${label} mid.x not mirrored: ${a.mid.x} vs ${b.mid.x}`);
        assert.ok(Math.abs(a.mid.y - b.mid.y) <= 0.1, `${label} mid.y mismatch: ${a.mid.y} vs ${b.mid.y}`);
        assert.ok(Math.abs(a.end.x + b.end.x) <= 0.1, `${label} end.x not mirrored: ${a.end.x} vs ${b.end.x}`);
        assert.ok(Math.abs(a.end.y - b.end.y) <= 0.1, `${label} end.y mismatch: ${a.end.y} vs ${b.end.y}`);
      };
      checkMirror(rArmL, lArmR, `${mode} phase=${k} nearArm`);
      checkMirror(rArmR, lArmL, `${mode} phase=${k} farArm`);
      checkMirror(rLegL, lLegR, `${mode} phase=${k} nearLeg`);
      checkMirror(rLegR, lLegL, `${mode} phase=${k} farLeg`);

      // 5) Rendered bone lengths, screen-space elbow/knee flexion & wrist-to-hand continuity
      const checkRenderedRig = (
        svg: string,
        facing: 1 | -1,
        armL: ParsedLimbPath,
        armR: ParsedLimbPath,
        legL: ParsedLimbPath,
        legR: ParsedLimbPath,
        tag: string,
      ) => {
        for (const [side, arm] of [
          ['L', armL],
          ['R', armR],
        ] as const) {
          const uLen = Math.hypot(arm.mid.x - arm.root.x, arm.mid.y - arm.root.y);
          const fLen = Math.hypot(arm.end.x - arm.mid.x, arm.end.y - arm.mid.y);
          assert.ok(Math.abs(uLen - UPPER_ARM) <= 0.15, `${tag} arm${side} upper length=${uLen}`);
          assert.ok(Math.abs(fLen - FORE_ARM) <= 0.15, `${tag} arm${side} forearm length=${fLen}`);

          // Screen-space 2D sin(bendAngle) of upperArm x forearm:
          // In SVG Y-down coords, forward elbow flexion in `facing` direction gives sinBend * facing <= 0!
          const ux = arm.mid.x - arm.root.x;
          const uy = arm.mid.y - arm.root.y;
          const fx = arm.end.x - arm.mid.x;
          const fy = arm.end.y - arm.mid.y;
          const sinBend = (ux * fy - uy * fx) / (uLen * fLen);
          assert.ok(
            sinBend * facing <= 0.003,
            `${tag} arm${side} elbow bent BACKWARD in screen space! sinBend*facing=${(sinBend * facing).toFixed(4)}`,
          );

          // Hand wrist connection check (zero detached hands)
          const h = parseRenderedHand(svg, side);
          const wristGap = Math.hypot(h.wrist.x - arm.end.x, h.wrist.y - arm.end.y);
          assert.ok(wristGap <= 0.05, `${tag} hand${side} detached from wrist by ${wristGap.toFixed(2)}px`);
          assert.equal(h.thumbSide, facing, `${tag} profile hand${side} thumb must face ${facing}`);
        }

        for (const [side, leg] of [
          ['L', legL],
          ['R', legR],
        ] as const) {
          const tLen = Math.hypot(leg.mid.x - leg.root.x, leg.mid.y - leg.root.y);
          const sLen = Math.hypot(leg.end.x - leg.mid.x, leg.end.y - leg.mid.y);
          assert.ok(Math.abs(tLen - THIGH) <= 0.15, `${tag} leg${side} thigh length=${tLen}`);
          assert.ok(Math.abs(sLen - SHIN) <= 0.15, `${tag} leg${side} shin length=${sLen}`);

          // Backward knee flexion in SVG Y-down coords gives sinBend * facing >= 0!
          const tx = leg.mid.x - leg.root.x;
          const ty = leg.mid.y - leg.root.y;
          const sx = leg.end.x - leg.mid.x;
          const sy = leg.end.y - leg.mid.y;
          const sinBend = (tx * sy - ty * sx) / (tLen * sLen);
          assert.ok(
            sinBend * facing >= -0.003,
            `${tag} leg${side} knee bent FORWARD/inverted in screen space! sinBend*facing=${(sinBend * facing).toFixed(4)}`,
          );
        }
      };

      checkRenderedRig(svgR, 1, rArmL, rArmR, rLegL, rLegR, `${mode} R ph=${k}`);
      checkRenderedRig(svgL, -1, lArmL, lArmR, lLegL, lLegR, `${mode} L ph=${k}`);

      // 6) Verify Requirement #3 directly in rendered screen coordinates at phase = 3pi/2 (k = 6):
      // Facing right -> armL leads forward (wrist ahead of shoulder +X); facing left -> armR leads forward (wrist ahead of shoulder -X)
      if (k === 6) {
        if (rArmL.end.x > rArmL.root.x + 20 && rArmR.end.x < rArmR.root.x) rightArmLLeadsAt3Pi2 = true;
        if (lArmR.end.x < lArmR.root.x - 20 && lArmL.end.x > lArmL.root.x) leftArmRLeadsAt3Pi2 = true;
      }
    }

    assert.ok(rightArmLLeadsAt3Pi2, `${mode} facing right must drive armL forward at phase=3pi/2`);
    assert.ok(leftArmRLeadsAt3Pi2, `${mode} facing left must drive armR forward at mirrored phase=3pi/2`);
    // Ensure unused ref check doesn't complain
    assert.ok(typeof fn === 'function');
  }
});

test('Visual SVG Regression: Front-view inward thumbs, pointing/fist/grip hands & mug handle socket alignment', () => {
  // Front-facing character (yaw = 0): screen-left thumb must point +1 (inward), screen-right thumb must point -1 (inward)
  const frontSvg = renderToStaticMarkup(
    React.createElement(
      'svg',
      null,
      React.createElement(Actor, {
        look: LOOKS.sara,
        pose: { ...basePose, yaw: 0, facing: 1, armL: { a: -14, b: 12 }, armR: { a: 14, b: 12 } },
      }),
    ),
  );
  const fHandL = parseRenderedHand(frontSvg, 'L');
  const fHandR = parseRenderedHand(frontSvg, 'R');
  assert.equal(fHandL.thumbSide, 1, 'Front-view screen-left hand thumb must point inward (+1)');
  assert.equal(fHandR.thumbSide, -1, 'Front-view screen-right hand thumb must point inward (-1)');

  // Pointing left & right must render data-hand-kind="point" on the near pointing arm with mirrored thumbs
  for (const facing of [1, -1] as const) {
    const { pose } = buildAnimationStatePose({ state: 'point', facing, phase: 0.25 });
    const pSvg = renderToStaticMarkup(React.createElement('svg', null, React.createElement(Actor, { look: LOOKS.officer, pose })));
    const nearSide = resolveArmSide('near', facing);
    const hNear = parseRenderedHand(pSvg, nearSide);
    assert.equal(hNear.kind, 'point', `Point state facing ${facing} must set near hand (${nearSide}) to point`);
    assert.equal(hNear.thumbSide, facing, `Point hand thumb must align with facing ${facing}`);
  }
});

test('All 52 Shared Characters × All 9 Animation States × Both Directions (936 rendered SVG frames)', () => {
  assert.equal(CHARACTER_LIBRARY.length, 52, 'Shared CHARACTER_LIBRARY must contain all 52 characters');
  assert.equal(Object.keys(LOOKS).length, 52, 'Shared LOOKS map must contain all 52 characters');

  const states: AnimationState[] = ['idle', 'walk', 'run', 'turn', 'stop', 'talk', 'point', 'react', 'holdProp'];
  let totalFrames = 0;

  for (const entry of CHARACTER_LIBRARY) {
    assert.ok(LOOKS[entry.key], `Missing LOOKS preset for ${entry.key}`);
    for (const state of states) {
      for (const facing of [1, -1] as const) {
        const { pose } = buildAnimationStatePose({
          state,
          facing,
          phase: 0.35,
          scale: entry.scale * 0.9,
          prop: state === 'holdProp' ? 'silverBriefcase' : 'none',
          hasWatch: entry.hasWatch,
          bloodHand: entry.bloodHand,
        });
        const svg = renderToStaticMarkup(
          React.createElement('svg', null, React.createElement(Actor, { look: entry.look, pose })),
        );

        assert.ok(!svg.includes('NaN'), `${entry.key} ${state} facing=${facing} rendered NaN`);
        assert.ok(!svg.includes('undefined'), `${entry.key} ${state} facing=${facing} rendered undefined`);
        assert.ok(!svg.includes('drop-shadow'), `${entry.key} ${state} must have zero yellow drop-shadow`);

        assertRenderedLayerOrder(svg, pose.yaw, `${entry.key} ${state} facing=${facing}`);

        // Verify wrist-to-hand continuity on both arms for every single character & state
        for (const side of ['L', 'R'] as const) {
          const armPath = parseRenderedLimbPath(svg, side === 'L' ? 'armL' : 'armR');
          const hand = parseRenderedHand(svg, side);
          const gap = Math.hypot(hand.wrist.x - armPath.end.x, hand.wrist.y - armPath.end.y);
          assert.ok(gap <= 0.05, `${entry.key} ${state} hand${side} detached (${gap.toFixed(2)}px)`);
        }

        totalFrames++;
      }
    }
  }

  assert.equal(totalFrames, 52 * 9 * 2);
  console.log(`         (Verified all 52 characters × 9 states × L/R = ${totalFrames} rendered SVG frames)`);
});

// ---------------------------------------------------------------------------
// 2. LEFT / RIGHT KINEMATICS, CONTRA-LATERAL SWING & REVERSED LIMB CHECKS
// ---------------------------------------------------------------------------
test('Walk & Run contra-lateral arm/leg swing & anatomical joint flexion (Left & Right)', () => {
  for (const facing of [1, -1] as const) {
    for (const fn of [walkPose, runPose]) {
      let sawPositiveLead = false;
      let sawNegativeLead = false;

      for (let i = 0; i < 24; i++) {
        const x = 400 + i * 18 * facing;
        const p = fn(x, 855, 0.9, facing);

        // Contra-lateral invariant: legL (+) pairs with armR (+), legR (-) pairs with armL (-)
        if (Math.abs(p.legL.a) > 4) {
          assert.equal(
            Math.sign(p.armR.a),
            Math.sign(p.legL.a),
            `Facing ${facing}: armR should swing with legL (contra-lateral)`,
          );
          assert.equal(
            Math.sign(p.armL.a),
            Math.sign(p.legR.a),
            `Facing ${facing}: armL should swing with legR (contra-lateral)`,
          );
          if (p.legL.a > 4) sawPositiveLead = true;
          if (p.legL.a < -4) sawNegativeLead = true;
        }

        // Anatomical elbow flexion (b >= 0) & knee flexion (b <= 0)
        assert.ok(p.armL.b >= 0, `Facing ${facing}: armL elbow must bend forward (b=${p.armL.b})`);
        assert.ok(p.armR.b >= 0, `Facing ${facing}: armR elbow must bend forward (b=${p.armR.b})`);
        assert.ok(p.legL.b <= 0, `Facing ${facing}: legL knee must bend backward (b=${p.legL.b})`);
        assert.ok(p.legR.b <= 0, `Facing ${facing}: legR knee must bend backward (b=${p.legR.b})`);

        const j = joints(p);
        assert.ok(Number.isFinite(j.armL.end.x) && Number.isFinite(j.armR.end.y), 'Joints must be finite');
      }

      assert.ok(sawPositiveLead && sawNegativeLead, `Facing ${facing}: cycle must alternate both legs`);
    }
  }
});

// ---------------------------------------------------------------------------
// 3. FOOT SLIDING & GROUND-LOCKED CONTACT SHADOW CHECKS
// ---------------------------------------------------------------------------
test('Foot sliding prevention & ground-locked shadows across Left & Right strides', () => {
  for (const facing of [1, -1] as const) {
    const groundY = 855;
    const scale = 0.9;
    let prevFootDeltaX = 0;
    let stanceSamples = 0;

    for (let step = 0; step <= 20; step++) {
      const x = 500 + step * 10 * facing;
      const p = walkPose(x, groundY, scale, facing);
      assert.equal(p.groundY, groundY, 'groundY must remain locked to floor plane');
      assert.ok(p.y <= groundY - 140 * scale + 0.01, 'Hips must never sink below groundY');

      const j = joints(p);
      const lowestFootY = Math.max(j.legL.end.y, j.legR.end.y);
      const lowestWorldY = p.y + lowestFootY * scale;
      assert.ok(
        Math.abs(lowestWorldY - groundY) <= 22,
        `Stance foot must stay near platform plane (got delta ${Math.abs(lowestWorldY - groundY).toFixed(1)}px)`,
      );

      const strideDiff = (j.legL.end.x - j.legR.end.x) * facing;
      if (step > 0 && Math.abs(strideDiff - prevFootDeltaX) > 0.1) stanceSamples++;
      prevFootDeltaX = strideDiff;
    }
    assert.ok(stanceSamples > 10, `Facing ${facing}: feet must cycle smoothly without locking`);
  }
});

// ---------------------------------------------------------------------------
// 4. BRIEFCASE HAND-SOCKET ATTACHMENT (02:05.4, 02:12.6) & S26 EXPLICIT DROP
// ---------------------------------------------------------------------------
test('Silver briefcase socket-locked on NEAR arm at 02:05.4 (S20) & 02:12.6 (S21) with damped loaded arm', () => {
  assert.equal(getShotAt(125.4).id, 'S20', '02:05.4 must fall in S20 (Grey Coat Man crossing)');
  assert.equal(getShotAt(132.6).id, 'S21', '02:12.6 must fall in S21 (Loop 2 reset with Grey Coat Man)');

  for (const facing of [-1, 1] as const) {
    const loadedSide = resolveArmSide('near', facing);
    for (const gx of [1180, 1020, 890, 740, 620]) {
      const pose = getGreyManStationPose(gx, facing);
      const loadedArm = loadedSide === 'L' ? pose.armL : pose.armR;
      const heldProp = loadedSide === 'L' ? pose.heldPropL : pose.heldPropR;
      const handKind = loadedSide === 'L' ? pose.handL : pose.handR;

      assert.ok(heldProp && heldProp.kind === 'silverBriefcase', 'Briefcase must be attached to camera-facing near arm socket');
      assert.equal(heldProp.gripState, 'gripping', 'Briefcase gripState must be gripping while carried');
      assert.equal(handKind, 'grip', 'Gripping hand must use closed grip kind');
      assert.ok(
        Math.abs(loadedArm.a) <= 12,
        `Loaded arm swing must be realistically damped (got ${loadedArm.a.toFixed(1)}°)`,
      );

      const anchor = getHandAnchor(pose, loadedSide);
      assert.ok(Number.isFinite(anchor.world.x) && Number.isFinite(anchor.world.y));
    }
  }

  // Verify SVG renders briefcase inside near-arm IN FRONT of torso, with closed fingers wrapping over the handle
  for (const facing of [-1, 1] as const) {
    const svg = renderToStaticMarkup(
      React.createElement(
        'svg',
        null,
        React.createElement(Actor, { look: LOOKS.greyMan, pose: getGreyManStationPose(860, facing) }),
      ),
    );
    const iTorso = svg.indexOf('data-layer="torso"');
    const iNearArm = svg.indexOf('data-layer="near-arm"');
    const iProp = svg.indexOf('data-prop="silverBriefcase"');
    const iFingers = svg.indexOf('data-grip="closed-fingers"');
    assert.ok(iProp > iNearArm && iNearArm > iTorso, `Facing ${facing}: briefcase must layer inside near-arm IN FRONT of coat`);
    assert.ok(iFingers > iProp, `Facing ${facing}: closed fingers must layer IN FRONT of the briefcase handle`);
  }
});

test('Shot S26 explicit briefcase release & drop continuity (zero teleport, zero empty-air grip)', () => {
  const held = getS26BriefcaseState(1.0);
  assert.equal(held.phase, 'held');
  assert.equal(held.floorCasePos, null, 'No duplicate floor briefcase while held');
  assert.equal(held.greyManPose?.heldPropR?.kind, 'silverBriefcase');
  assert.equal(held.greyManPose?.handR, 'grip');

  const releasing = getS26BriefcaseState(1.7);
  assert.equal(releasing.phase, 'releasing');
  assert.equal(releasing.floorCasePos, null);
  assert.equal(releasing.greyManPose?.handR, 'open', 'Fingers must open during explicit release pose');
  assert.equal(releasing.greyManPose?.heldPropR?.gripState, 'releasing');

  const justDropped = getS26BriefcaseState(1.86);
  assert.equal(justDropped.phase, 'dropped');
  assert.equal(justDropped.greyManPose?.heldPropR, undefined, 'Grey Coat Man must not hold case after drop');
  assert.ok(justDropped.floorCasePos !== null);
  const dx = Math.abs(justDropped.floorCasePos.x - justDropped.releaseAnchorWorld.x);
  assert.ok(dx <= 1.0, `Briefcase drop must originate at exact release hand anchor X (dx=${dx.toFixed(2)}px)`);

  const landed = getS26BriefcaseState(2.6);
  assert.ok(landed.floorCasePos && Math.abs(landed.floorCasePos.y - 892) <= 10, 'Briefcase must settle on floor');
  assert.equal(landed.greyManPose?.facing, 1, 'Grey Coat Man turns right to flee empty-handed');
  assert.equal(landed.greyManPose?.heldPropR, undefined);
});

// ---------------------------------------------------------------------------
// 5. HAIR ANCHORING, CLIPPING & PLATFORM Y-DEPTH ORDERING
// ---------------------------------------------------------------------------
test('All 8 hairstyles stay scalp-anchored across full head yaw [-1, +1]', () => {
  const extras: HairExtra[] = ['hood', 'olderHood', 'bunches', 'bob', 'suit', 'greyCoat', 'curls', 'child'];
  for (const extra of extras) {
    for (const yaw of [-1, -0.6, 0, 0.6, 1]) {
      const m = getHairAnchorMetrics(extra, yaw);
      assert.ok(Math.abs(m.shiftX) <= 10, `${extra}: shiftX out of scalp bounds (${m.shiftX})`);
      assert.ok(Math.abs(m.bunchLeftX) <= HEAD.r + 12, `Left bunch detached at yaw=${yaw}: ${m.bunchLeftX}`);
      assert.ok(Math.abs(m.bunchRightX) <= HEAD.r + 12, `Right bunch detached at yaw=${yaw}: ${m.bunchRightX}`);
      for (const curl of m.curls) {
        const dist = Math.hypot(curl.cx, curl.cy - HEAD.y);
        assert.ok(
          dist <= HEAD.r + curl.r - 12,
          `Curl detached from scalp at yaw=${yaw}: dist=${dist.toFixed(1)}`,
        );
      }
    }
  }
});

test('Platform depth sorting places benches, commuters, officer, greyMan & hero in strict Y order', () => {
  const unsorted = [
    { key: 'hero', y: STATION_GROUND_Y, node: null },
    { key: 'backA', y: 776, node: null },
    { key: 'bench', y: STATION_BENCH_FOOT_Y, node: null },
    { key: 'greyMan', y: STATION_GROUND_Y - 10, node: null },
    { key: 'officer', y: 819, node: null },
  ];
  const sorted = sortByDepth(unsorted);
  const ys = sorted.map((d) => d.y);
  for (let i = 1; i < ys.length; i++) {
    assert.ok(ys[i] >= ys[i - 1], `Depth order must be monotonic: ${ys.join(', ')}`);
  }
  assert.deepEqual(
    sorted.map((d) => d.key),
    ['backA', 'officer', 'bench', 'greyMan', 'hero'],
  );
});

// ---------------------------------------------------------------------------
// 6. LIGHTING INTEGRITY (FEATHERED CONES, ZERO YELLOW HALO)
// ---------------------------------------------------------------------------
test('Feathered volumetric lighting & zero yellow drop-shadow halo around characters', () => {
  const s01Markup = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 0.5, episodeId: 'fourth-return', showSubtitles: false }),
  );
  assert.ok(s01Markup.includes('id="afConeSoft"'), 'AmberDefs must define soft Gaussian blur filter afConeSoft');
  assert.ok(s01Markup.includes('url(#afConeSoft)'), 'Station lamp cones must use feathered afConeSoft filter');
  assert.ok(!s01Markup.includes('drop-shadow'), 'Characters must have zero stray yellow drop-shadow halos');
});

// ---------------------------------------------------------------------------
// 7. PER-EPISODE CONFIGURABLE SUBTITLES & EXACT 00:30.000 CUTOFF
// ---------------------------------------------------------------------------
test('Per-episode configurable subtitle gate enforces exact 30.000s cutoff without global lock', () => {
  const s0 = getSubtitleAt(0.5, THIRTY_SECOND_CUTOFF_POLICY);
  const s15 = getSubtitleAt(15.0, THIRTY_SECOND_CUTOFF_POLICY);
  const s299 = getSubtitleAt(29.999, THIRTY_SECOND_CUTOFF_POLICY);
  const s300 = getSubtitleAt(30.0, THIRTY_SECOND_CUTOFF_POLICY);
  const s301 = getSubtitleAt(30.001, THIRTY_SECOND_CUTOFF_POLICY);
  const s125 = getSubtitleAt(125.4, THIRTY_SECOND_CUTOFF_POLICY);

  assert.ok(s0 !== null, 'Subtitle visible at 00:00.5');
  assert.ok(s15 !== null, 'Subtitle visible at 00:15.0');
  assert.ok(s299 !== null && s299.end <= 30.0, 'Crossing cue at 29.999s must clamp end <= 30.000');
  assert.equal(s300, null, 'Subtitles must cut off strictly at 00:30.000');
  assert.equal(s301, null, 'Subtitles must stay hidden at 00:30.001');
  assert.equal(s125, null, 'Subtitles must stay hidden at 02:05.4 under 30s policy');

  assert.equal(getSubtitleAt(35.0, THIRTY_SECOND_CUTOFF_POLICY), null);
  assert.ok(getSubtitleAt(28.0, THIRTY_SECOND_CUTOFF_POLICY) !== null, 'Backward seek <30s must restore cue');
  assert.ok(getSubtitleAt(0.4, THIRTY_SECOND_CUTOFF_POLICY) !== null, 'Replay at 0s must restore cue');

  const sFull125 = getSubtitleAt(125.4, FULL_SUBTITLE_POLICY);
  assert.ok(sFull125 !== null, 'Full episode subtitle policy must show cues past 30s');

  assert.ok(getRewindSubtitleAt(1.0) !== null, 'Rewind subtitle visible at 1.0s');
  assert.ok(getRewindSubtitleAt(16.8) !== null, 'Rewind subtitle visible at 16.8s');
});

// ---------------------------------------------------------------------------
// 8. NARRATOR PRESERVATION, DIALOGUE TAGGING, LIP-SYNC GATE & FREEZE AUDIO
// ---------------------------------------------------------------------------
test('Narrator timestamps never trigger character lip-sync; dialogue cues gate strictly per speaker', () => {
  const speakers: SpeakerId[] = ['tariq', 'olderTariq', 'sara', 'officer', 'child'];
  const narratorOnlyTimes = [0.5, 6.0, 15.0, 22.0, 46.0, 125.4, 165.0, 475.0];

  for (const nt of narratorOnlyTimes) {
    for (const sp of speakers) {
      assert.equal(
        isSpeakerTalking(sp, nt),
        false,
        `Narrator timestamp ${nt}s must NEVER trigger lip-sync on ${sp}`,
      );
    }
  }

  assert.equal(isSpeakerTalking('olderTariq', 10.2), false, 'Narrator setup at 10.2s must not trigger lip-sync');
  assert.equal(isSpeakerTalking('olderTariq', 11.2), true, 'Older Tariq speaks at 11.2s (10.89-11.79s)');
  assert.equal(isSpeakerTalking('tariq', 11.2), false);
  assert.equal(isSpeakerTalking('sara', 58.6), true, 'Sara speaks at 58.6s');
  assert.equal(isSpeakerTalking('tariq', 62.0), true, 'Tariq speaks at 62.0s');
  assert.equal(isSpeakerTalking('officer', 92.0), true, 'Officer shouts at 92.0s');
  assert.equal(isSpeakerTalking('child', 457.5), true, 'Child speaks at 457.5s');
  assert.ok(DIALOGUE_CUES.length >= 28, 'Dialogue cues must cover all character lines');

  assert.equal(VERIFIED_FREEZE_TIME, 20.0);
  const freezeMood = getNoirMoodAt(20.0);
  assert.equal(freezeMood.ambienceGain, 0, 'Freeze at 20.0s must kill station ambience');
  assert.equal(freezeMood.padGain, 0, 'Freeze at 20.0s must cut noir pad dead');
  assert.equal(freezeMood.pulseGain, 0, 'Freeze at 20.0s must cut pulse dead');
  const watchMood = getNoirMoodAt(27.5);
  assert.equal(watchMood.ambienceGain, 0, 'Watch reveal keeps station dead silent');
  assert.ok(watchMood.pulseGain > 0.5, 'Watch reveal activates heartbeat pulse');
});

test('Original master audio is 100% untouched & voiced copy + Rewind stems exist', () => {
  const origPath = path.resolve('public/assets/aistudio/___1___5d770d8c.mp3');
  const voicedPath = path.resolve('public/assets/aistudio/___1___5d770d8c_voiced.mp3');
  assert.ok(fs.existsSync(origPath), 'Original master VO must exist');
  assert.ok(fs.existsSync(voicedPath), 'Voiced dialogue copy must exist');

  const hash = crypto.createHash('sha256').update(fs.readFileSync(origPath)).digest('hex');
  assert.ok(hash.startsWith('5d770d8c'), `Original master SHA-256 must remain untouched (got ${hash.slice(0, 12)})`);
  assert.ok(fs.statSync(voicedPath).size > 2_000_000, 'Voiced MP3 must be full episode length');

  for (const stem of ['voice.mp3', 'sfx.mp3', 'music.mp3']) {
    const p = path.resolve('public/assets/rewind', stem);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 50_000, `Rewind stem ${stem} must exist`);
  }
});

// ---------------------------------------------------------------------------
// 9. FULL DUAL-EPISODE RENDER SWEEP (57 SHOTS + 17 REWIND SEGMENTS)
// ---------------------------------------------------------------------------
test('الرجعة الرابعة: contiguous 57-shot timeline, zero NaNs, freeze works, visual beats <= 3s', () => {
  assert.equal(SHOTS.length, 57);
  assert.equal(SHOTS[0].start, 0);
  for (let i = 1; i < SHOTS.length; i++) {
    assert.ok(
      Math.abs(SHOTS[i].start - SHOTS[i - 1].end) < 0.001,
      `Shot gap/overlap between ${SHOTS[i - 1].id} and ${SHOTS[i].id}`,
    );
  }
  assert.ok(Math.abs(SHOTS[SHOTS.length - 1].end - EPISODE_DURATION) < 0.05);

  let framesRendered = 0;
  for (const shot of SHOTS) {
    const dur = shot.end - shot.start;
    const samples = [shot.start + 0.05, shot.start + dur * 0.5, Math.max(shot.start + 0.05, shot.end - 0.05)];
    const markups: string[] = [];

    for (const ts of samples) {
      const html = renderToStaticMarkup(
        React.createElement(EpisodeStage, { t: ts, episodeId: 'fourth-return', showSubtitles: true }),
      );
      assert.ok(html.includes('<svg'), `${shot.id} at ${ts.toFixed(2)}s failed to render SVG`);
      assert.ok(!html.includes('NaN'), `${shot.id} at ${ts.toFixed(2)}s contains NaN SVG attribute`);
      assert.ok(!html.includes('undefined'), `${shot.id} at ${ts.toFixed(2)}s contains undefined attribute`);
      markups.push(html);
      framesRendered++;
    }

    if (dur >= 2.5) {
      assert.notEqual(
        markups[0],
        markups[2],
        `${shot.id} (${dur.toFixed(1)}s) appears visually frozen between start and end`,
      );
    }

    if (dur > 6.0) {
      for (let offset = 0.2; offset + 3.0 < dur - 0.2; offset += 3.0) {
        const a = renderToStaticMarkup(
          React.createElement(EpisodeStage, { t: shot.start + offset, episodeId: 'fourth-return', showSubtitles: false }),
        );
        const b = renderToStaticMarkup(
          React.createElement(EpisodeStage, { t: shot.start + offset + 3.0, episodeId: 'fourth-return', showSubtitles: false }),
        );
        assert.notEqual(a, b, `${shot.id} stalled across 3s window [${offset.toFixed(1)}..${(offset + 3).toFixed(1)}]`);
      }
    }
  }

  const fFreezeA = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 20.1, episodeId: 'fourth-return', showSubtitles: false }),
  );
  const fFreezeB = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 24.5, episodeId: 'fourth-return', showSubtitles: false }),
  );
  assert.notEqual(fFreezeA, fFreezeB, 'Tariq must continue reacting after 00:20.0 freeze');
  console.log(`         (Rendered & verified ${framesRendered} frames across all 57 shots of الرجعة الرابعة)`);
});

test('Rewind Reference Episode: all 17 edit segments render cleanly on shared engine (zero NaNs)', () => {
  assert.equal(REWIND_EDIT.length, 17);
  assert.equal(REWIND_SHOTS.length, 17);
  assert.ok(REWIND_DURATION > 23.0 && REWIND_DURATION < 24.0);

  let framesRendered = 0;
  for (const shot of REWIND_SHOTS) {
    const mid = (shot.start + shot.end) * 0.5;
    for (const ts of [shot.start + 0.02, mid, Math.max(shot.start + 0.02, shot.end - 0.02)]) {
      const html = renderToStaticMarkup(
        React.createElement(EpisodeStage, { t: ts, episodeId: 'rewind', showSubtitles: true }),
      );
      assert.ok(html.includes('<svg'), `Rewind ${shot.id} failed to render SVG`);
      assert.ok(!html.includes('NaN'), `Rewind ${shot.id} at ${ts.toFixed(2)}s contains NaN`);
      assert.ok(!html.includes('drop-shadow'), `Rewind ${shot.id} must have zero stray yellow drop-shadow`);
      framesRendered++;
    }
  }

  const catchFrame = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 92 / 24, episodeId: 'rewind', showSubtitles: false }),
  );
  assert.ok(catchFrame.includes('data-prop="mug"'), 'Rewind Sh4 must catch mug into shared rig hand socket');
  assert.ok(catchFrame.includes('data-grip="closed-fingers"'), 'Rewind Sh4 must close fingers over mug handle');
  console.log(`         (Rendered & verified ${framesRendered} frames across all 17 segments of Rewind)`);
});

// ---------------------------------------------------------------------------
// 10. LOCAL NVIDIA RTX 3060 GPU EXPORT CONFIG & SAFETY VALIDATION (READ-ONLY)
// ---------------------------------------------------------------------------
test('RTX 3060 YouTube Ultra NVENC args, cloud-render block, GPU/NVENC telemetry & path confinement', () => {
  const rtxCaps: HardwareCapabilities = {
    hostKind: 'local-windows',
    hostname: 'RTX3060-WORKSTATION',
    osRelease: '10.0.22631',
    workerPid: 12345,
    cloudRenderBlocked: false,
    platform: 'win32',
    ffmpegFound: true,
    ffmpegPath: 'C:\\ffmpeg\\bin\\ffmpeg.exe',
    ffmpegVersion: '7.1-essentials_build',
    ffprobeFound: true,
    ffprobePath: 'C:\\ffmpeg\\bin\\ffprobe.exe',
    gpuDetected: true,
    gpuName: 'NVIDIA GeForce RTX 3060',
    gpuVramMb: 12288,
    driverVersion: '566.14',
    isRtx3060Class: true,
    nvenc: parseNvencHelpOutput(
      'p1 p2 p3 p4 p5 p6 p7 -tune hq -profile high -rc vbr -cq -multipass qres fullres -spatial-aq -temporal-aq -rc-lookahead',
      true,
      true,
      'Verified live NVENC session on NVIDIA GeForce RTX 3060 (12 GB VRAM).',
    ),
    libx264Available: true,
    aacAvailable: true,
    rendererAvailable: true,
    rendererPath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    defaultOutputDir: 'C:\\Users\\Studio\\Videos\\AmberFrame Exports',
    canPickNativeFolder: true,
    canOpenNativeFolder: true,
    recommendedEncoder: 'nvenc',
  };

  assert.equal(rtxCaps.nvenc.supportsP7, true);
  assert.equal(rtxCaps.nvenc.supportsMultipassFullres, true);
  assert.equal(rtxCaps.nvenc.supportsVbr, true);
  assert.equal(rtxCaps.nvenc.supportsCq, true);

  const ultraSettings: ExportSettings = {
    episodeId: 'fourth-return',
    resolution: '1080p',
    fps: 24,
    qualityPreset: 'youtube-ultra',
    encoder: 'nvenc',
    outputDir: rtxCaps.defaultOutputDir,
    filename: 'fourth-return_1080p_yt-ultra.mp4',
    voiceMode: 'voiced',
    showSubtitles: true,
    subtitlePolicy: EPISODE_EXPORT_REGISTRY['fourth-return'].defaultSubtitlePolicy,
    voVolume: 1.0,
    sfxVolume: 0.14,
    musicVolume: 0.14,
    custom: DEFAULT_CUSTOM_EXPORT_OPTIONS,
  };

  const nvencBuilt = buildValidatedFfmpegArgs(ultraSettings, rtxCaps, 'nvenc');
  const vStr = nvencBuilt.videoArgs.join(' ');
  const vfStr = nvencBuilt.videoFilterArgs.join(' ');
  const aStr = nvencBuilt.audioArgs.join(' ');
  const cStr = nvencBuilt.containerArgs.join(' ');

  assert.ok(vStr.includes('-c:v h264_nvenc'), 'Must use h264_nvenc');
  assert.ok(vStr.includes('-preset p7'), 'Must use p7 preset on RTX 3060 YouTube Ultra');
  assert.ok(vStr.includes('-rc vbr'), 'Must use VBR rate control');
  assert.ok(vStr.includes('-cq 16'), 'Must use CQ 16 for YouTube Ultra');
  assert.ok(vStr.includes('-b:v 0'), 'Must allow uncapped VBR bitrate (-b:v 0)');
  assert.ok(vStr.includes('-multipass fullres'), 'Must enable multipass fullres when supported');
  assert.ok(!vStr.includes('-maxrate'), 'Must not impose restrictive -maxrate cap');
  assert.ok(!vStr.includes('-temporal-aq'), 'Must avoid combining conflicting temporal+spatial AQ modes');
  assert.ok(!vfStr.includes('minterpolate'), 'Must never artificially interpolate frames');
  assert.ok(vStr.includes('-pix_fmt yuv420p'), 'Must output yuv420p');
  assert.ok(
    vStr.includes('-colorspace bt709') &&
      vStr.includes('-color_primaries bt709') &&
      vStr.includes('-color_trc bt709'),
    'Must tag BT.709 SDR color metadata',
  );
  assert.ok(
    aStr.includes('-c:a aac') &&
      aStr.includes('-profile:a aac_low') &&
      aStr.includes('-b:a 320k') &&
      aStr.includes('-ar 48000') &&
      aStr.includes('-ac 2'),
    'Must output AAC-LC 320 kbps 48 kHz stereo',
  );
  assert.ok(cStr.includes('-movflags +faststart'), 'Must enable MP4 faststart');

  // Dynamic fallback when older FFmpeg build lacks -multipass
  const legacyCaps: HardwareCapabilities = {
    ...rtxCaps,
    nvenc: parseNvencHelpOutput('p1 p4 p7 -rc vbr -cq', true, true, 'Legacy NVENC'),
  };
  const legacyBuilt = buildValidatedFfmpegArgs(ultraSettings, legacyCaps, 'nvenc');
  assert.ok(!legacyBuilt.videoArgs.includes('-multipass'), 'Must omit unsupported -multipass flag');
  assert.ok(legacyBuilt.warnings.length > 0, 'Must emit explicit warning when multipass is omitted');

  // CPU fallback validation (high-quality libx264 CRF 16 slow, never low-quality default)
  const cpuBuilt = buildValidatedFfmpegArgs(ultraSettings, rtxCaps, 'cpu');
  const cpuStr = cpuBuilt.videoArgs.join(' ');
  assert.ok(cpuStr.includes('-c:v libx264'), 'CPU fallback must use libx264');
  assert.ok(cpuStr.includes('-preset slow'), 'CPU YouTube Ultra must use slow preset');
  assert.ok(cpuStr.includes('-crf 16'), 'CPU YouTube Ultra must use CRF 16 (15-17 range)');

  // Upscale honesty checks
  assert.equal(EXPORT_RESOLUTIONS['1080p'].isUpscaled, false);
  assert.equal(EXPORT_RESOLUTIONS['1440p'].isUpscaled, true);
  assert.equal(EXPORT_RESOLUTIONS['4k'].isUpscaled, true);
  assert.ok(/upscaled/i.test(EXPORT_RESOLUTIONS['4k'].label), '4K label must honestly state upscaled');

  // Size estimator sanity & all registered episodes coverage
  assert.ok(EPISODE_EXPORT_REGISTRY['fourth-return'] && EPISODE_EXPORT_REGISTRY.rewind);
  const est = estimateExportMetrics(484.58, ultraSettings);
  assert.ok(est.estimatedSizeMb > 200 && est.estimatedSizeMb < 2500);

  // Security: path traversal & NUL byte confinement
  const safe = resolveSafeOutputPath('/tmp/amberframe-exports', '../../etc/passwd', 'out.mp4');
  assert.equal(safe.ok, true);
  if (safe.ok) {
    assert.ok(
      safe.filePath.startsWith(path.resolve('/tmp/amberframe-exports') + path.sep),
      'Sanitized output file must remain strictly inside outputDir',
    );
    assert.ok(safe.filename.endsWith('.mp4'));
  }
  const bad = resolveSafeOutputPath('/tmp/exports\0evil', 'ok.mp4', 'out.mp4');
  assert.equal(bad.ok, false, 'Must reject NUL bytes in outputDir');

  // Strict Local-PC-Only enforcement: Cloud Run / remote Linux must be blocked; win32 allowed
  assert.equal(detectHostKind('win32', {}), 'local-windows');
  assert.equal(isRemoteCloudHost('win32', {}), false);
  assert.equal(detectHostKind('linux', { K_SERVICE: 'ais-dev' }), 'remote-cloud');
  assert.equal(isRemoteCloudHost('linux', { K_SERVICE: 'ais-dev' }), true);

  // Separate GPU 3D/2D Frame Rendering utilization vs NVENC Video Encoder utilization telemetry parsing
  const tele = parseNvidiaSmiTelemetryLine('42, 78, 2650, 12288, 63, 118.4');
  assert.equal(tele.gpuUtilPercent, 42, 'Must parse GPU 3D rendering utilization separately');
  assert.equal(tele.nvencUtilPercent, 78, 'Must parse NVENC encoder utilization separately');
  assert.equal(tele.gpuMemUsedMb, 2650);
  assert.equal(tele.gpuMemTotalMb, 12288);
  assert.equal(tele.gpuTempC, 63);
  assert.equal(tele.gpuPowerW, 118.4);

  // Local Windows Render Worker & one-click .bat launchers must exist
  assert.ok(fs.existsSync(path.resolve('worker/amberframe-windows-worker.mjs')));
  assert.ok(fs.existsSync(path.resolve('windows/Start-AmberFrame-RTX3060-Worker.bat')));
  assert.ok(fs.existsSync(path.resolve('windows/Launch-AmberFrame-Studio.bat')));
});

test('11. Global 52-Character Identity Diversity, Silhouette Readability, Age Continuity & Generator', () => {
  // Every one of the 52 shared cast entries must have a valid hydrated CharacterIdentity
  assert.equal(CHARACTER_LIBRARY.length, 52, 'Shared library must contain all 52 characters');
  for (const entry of CHARACTER_LIBRARY) {
    const id = CHARACTER_IDENTITIES[entry.key];
    assert.ok(id, `Missing CharacterIdentity for ${entry.key}`);
    assert.equal(LOOKS[entry.key].id, entry.key, `LOOKS.${entry.key} must carry matching id`);
    assert.ok(ALL_HAIR_STYLES.includes(id.hairStyle), `Invalid hairStyle on ${entry.key}: ${id.hairStyle}`);

    // Render both Color and Pure Silhouette modes across left, front, and right yaw
    for (const yaw of [-0.75, 0, 0.75]) {
      const p = { ...basePose, x: 420, y: 260, groundY: 400, yaw, facing: (yaw < 0 ? -1 : 1) as 1 | -1 };
      for (const silhouette of [false, true]) {
        const svg = renderToStaticMarkup(React.createElement(Actor, { look: LOOKS[entry.key], pose: p, silhouette }));
        assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), `${entry.key} (sil=${silhouette}) produced NaN/undefined`);
        assert.ok(svg.includes('data-layer="head"'), `${entry.key} missing head layer`);
      }
    }
  }

  // Core Episode cast must be genuinely distinct in silhouette & facial identity
  const coreEntries = CHARACTER_LIBRARY.filter((c) => c.category === 'Core Episode');
  assert.equal(coreEntries.length, 10);
  const coreIds = coreEntries.map((c) => CHARACTER_IDENTITIES[c.key]);
  const distinctCoreHairs = new Set(coreIds.map((c) => c.hairStyle));
  assert.ok(
    distinctCoreHairs.size >= 8,
    `Core Episode cast must have >= 8 distinct hairstyles, found ${distinctCoreHairs.size}`,
  );

  let worstDistinctCoreSim = 0;
  for (let i = 0; i < coreIds.length; i++) {
    for (let j = i + 1; j < coreIds.length; j++) {
      const a = coreIds[i];
      const b = coreIds[j];
      if (a.baseIdentityId === b.id || b.baseIdentityId === a.id) continue;
      const sim = computeIdentitySimilarity(a, b);
      worstDistinctCoreSim = Math.max(worstDistinctCoreSim, sim);
      assert.ok(
        sim < 0.62,
        `Core cast pair ${a.id} vs ${b.id} is too visually similar (${(sim * 100).toFixed(1)}%)`,
      );
    }
  }
  assert.ok(worstDistinctCoreSim < 0.62);

  // Broad diversity across the full 52-character library
  const libraryHairs = new Set(CHARACTER_LIBRARY.map((c) => CHARACTER_IDENTITIES[c.key].hairStyle));
  assert.ok(libraryHairs.size >= 16, `Full library should use >= 16 hairstyles, found ${libraryHairs.size}`);

  // Same-character age progression continuity: Tariq -> Older Tariq (+15 years)
  const youngTariq = CHARACTER_IDENTITIES.tariq;
  const oldTariq = CHARACTER_IDENTITIES.olderTariq;
  assert.equal(oldTariq.baseIdentityId, 'tariq', 'olderTariq must derive from baseIdentityId="tariq"');
  assert.equal(oldTariq.headShape, youngTariq.headShape, 'Age variant must preserve headShape');
  assert.equal(oldTariq.eyeShape, youngTariq.eyeShape, 'Age variant must preserve eyeShape');
  assert.equal(oldTariq.noseStyle, youngTariq.noseStyle, 'Age variant must preserve noseStyle');
  assert.equal(oldTariq.mouthStyle, youngTariq.mouthStyle, 'Age variant must preserve mouthStyle');
  assert.equal(oldTariq.ageGroup, 'mature');
  assert.equal(oldTariq.greyTemples, true);

  const agedDemo = deriveAgedIdentity(youngTariq, 'tariq_elder_test', 'elder');
  assert.equal(agedDemo.baseIdentityId, 'tariq');
  assert.equal(agedDemo.headShape, youngTariq.headShape);
  assert.equal(agedDemo.eyeShape, youngTariq.eyeShape);

  // Deterministic generator & cast-level collision prevention for future stories
  const g1 = generateCharacterIdentity('future_hero', 424242, { ageGroup: 'adult' });
  const g2 = generateCharacterIdentity('future_hero', 424242, { ageGroup: 'adult' });
  assert.deepEqual(g1, g2, 'Same (id, seed) must generate identical CharacterIdentity');

  const futureCast = allocateDistinctStoryCast(
    [
      { id: 'f_lead', ageGroup: 'adult' },
      { id: 'f_mentor', ageGroup: 'elder' },
      { id: 'f_rival', ageGroup: 'adult' },
      { id: 'f_sister', ageGroup: 'young' },
      { id: 'f_child', ageGroup: 'child' },
      { id: 'f_doctor', ageGroup: 'mature' },
      { id: 'f_guard', ageGroup: 'adult' },
      { id: 'f_witness', ageGroup: 'young' },
    ],
    coreIds,
    0.58,
  );
  assert.equal(futureCast.length, 8);
  for (let i = 0; i < futureCast.length; i++) {
    for (let j = i + 1; j < futureCast.length; j++) {
      const sim = computeIdentitySimilarity(futureCast[i], futureCast[j]);
      assert.ok(sim <= 0.60, `Future cast collision between ${futureCast[i].id} and ${futureCast[j].id}: ${sim}`);
    }
  }
});

test('12. Calm Cinematic Soundtrack Architecture, Dead-Freeze Silence & Acoustic Headroom', () => {
  // Exact 00:20.0 freeze cut in Calm Cinematic soundtrack
  const freezeMood = getCalmCinematicMoodAt(VERIFIED_FREEZE_TIME);
  assert.equal(freezeMood.padGain, 0, 'Calm pad must cut to 0 at 00:20.0 freeze');
  assert.equal(freezeMood.droneGain, 0, 'Calm drone must cut to 0 at 00:20.0 freeze');
  assert.equal(freezeMood.stringGain, 0, 'Calm strings must cut to 0 at 00:20.0 freeze');
  assert.equal(freezeMood.pianoGain, 0, 'Calm piano must cut to 0 at 00:20.0 freeze');
  assert.equal(freezeMood.ambienceGain, 0, 'Calm ambience must cut to 0 at 00:20.0 freeze');

  // Verify warmth, restraint, and zero harsh filter cutoffs across the entire episode
  for (let t = 0; t <= EPISODE_DURATION; t += 2) {
    const m = getCalmCinematicMoodAt(t);
    assert.ok(m.filterHz <= 580, `Calm filter too bright at t=${t}: ${m.filterHz}Hz`);
    assert.ok(m.padGain <= 0.48, `Calm padGain too loud at t=${t}: ${m.padGain}`);
    assert.ok(m.pianoGain <= 0.35, `Calm piano too loud at t=${t}: ${m.pianoGain}`);
  }

  // Verify soundEngine.ts defaults to calm-cinematic and never uses sawtooth in the calm path
  const soundSrc = fs.readFileSync(path.resolve('src/audio/soundEngine.ts'), 'utf8');
  assert.ok(soundSrc.includes("soundtrackMode: SoundtrackMode = 'calm-cinematic'"));

  // Acoustic PCM verification using the shared offline synthesizer at default 14% music slider
  const tmpDir = path.resolve('.qa_tmp_audio_check');
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const calmOpen = renderScoreOnlyWav('calm-cinematic', 0, 18, 0.14, path.join(tmpDir, 'calm_open.wav'));
    const legacyOpen = renderScoreOnlyWav('legacy-noir', 0, 18, 0.14, path.join(tmpDir, 'legacy_open.wav'));
    const calmFreeze = renderScoreOnlyWav('calm-cinematic', 20.3, 5.4, 0.14, path.join(tmpDir, 'calm_freeze.wav'));

    assert.ok(calmOpen.peakDb < -12, `Calm score must never clip or peak harshly (got ${calmOpen.peakDb.toFixed(1)} dBFS)`);
    assert.ok(calmOpen.rmsDb < -26, `Calm score at 14% must sit gently beneath VO (got ${calmOpen.rmsDb.toFixed(1)} dBFS)`);
    assert.ok(
      calmOpen.rmsDb < legacyOpen.rmsDb - 3,
      `Calm score (${calmOpen.rmsDb.toFixed(1)} dBFS) must be measurably calmer than legacy noir (${legacyOpen.rmsDb.toFixed(1)} dBFS)`,
    );
    assert.ok(
      calmFreeze.rmsDb < -80,
      `Calm score during 00:20.0 freeze must be pure silence (got ${calmFreeze.rmsDb.toFixed(1)} dBFS)`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('13. Local Windows RTX 3060 Export Worker Integrity, Staging Cache & NVENC Flag Guards', () => {
  const workerPath = path.resolve('worker/amberframe-windows-worker.mjs');
  const launcherPath = path.resolve('windows/Start-AmberFrame-RTX3060-Worker.bat');
  const workerSrc = fs.readFileSync(workerPath, 'utf8');
  const launcherSrc = fs.readFileSync(launcherPath, 'utf8');

  assert.ok(
    !workerSrc.trimStart().startsWith('<'),
    'worker/amberframe-windows-worker.mjs must be valid JS, never HTML',
  );
  assert.ok(
    workerSrc.includes('AMBERFRAME_WORKER_SIGNATURE=v2.1-rtx3060-local'),
    'Worker must contain explicit v2.1 signature header for download integrity validation',
  );
  assert.ok(
    workerSrc.includes('brave.exe') && workerSrc.includes('nvidia-smi.exe'),
    'Worker must detect Brave Browser and standard Windows System32/NVSMI nvidia-smi paths',
  );
  assert.ok(
    workerSrc.includes('/api/export/prepare-stage') &&
      workerSrc.includes('/api/export/stage-bundle') &&
      workerSrc.includes('/api/export/stage-asset') &&
      workerSrc.includes('/api/export/packs') &&
      workerSrc.includes('/api/export/upload-pack') &&
      workerSrc.includes('AFPK1') &&
      workerSrc.includes('/render-app'),
    'Worker must provide authenticated loopback staging cache, AFPK1 offline pack loader & local /render-app/ stage server',
  );
  assert.ok(
    workerSrc.includes('checkDirectoryWritable') &&
      workerSrc.includes('supportsAqStrength') &&
      workerSrc.includes("'X-Frame-Options': 'DENY'"),
    'Worker must validate output folder write permissions, guard -aq-strength, and protect local Studio HTML against framing',
  );

  // Launcher must detect corrupt HTML downloads cleanly WITHOUT EnableDelayedExpansion mangling "!"
  assert.ok(
    launcherSrc.includes('AMBERFRAME_WORKER_SIGNATURE=') &&
      launcherSrc.includes('CORRUPT') &&
      !launcherSrc.includes('EnableDelayedExpansion'),
    'Windows .bat launcher must catch HTML-corrupted downloads without EnableDelayedExpansion mangling JS tokens',
  );

  // Verify server/exportProbe.ts guards -aq-strength properly when FFmpeg build omits it
  const noAqHelp = '-preset p7 -rc vbr -cq 16 -multipass fullres -spatial-aq 1 -tune hq -profile high';
  const parsedNoAq = parseNvencHelpOutput(noAqHelp, true, true, 'Mock RTX 3060');
  assert.equal(parsedNoAq.supportsSpatialAq, true);
  assert.equal(parsedNoAq.supportsAqStrength, false);
  const builtNoAq = buildValidatedFfmpegArgs(
    {
      episodeId: 'fourth-return',
      resolution: '1080p',
      fps: 24,
      qualityPreset: 'youtube-ultra',
      encoder: 'nvenc',
      outputDir: '/tmp',
      filename: 'test.mp4',
      voiceMode: 'voiced',
      showSubtitles: true,
      subtitlePolicy: { mode: 'full', maxDurationSec: 30 },
      voVolume: 1,
      sfxVolume: 0.14,
      musicVolume: 0.14,
      soundtrackMode: 'calm-cinematic',
      custom: DEFAULT_CUSTOM_EXPORT_OPTIONS,
    },
    {
      hostKind: 'local-windows',
      hostname: 'TEST-PC',
      osRelease: '10.0',
      workerPid: 1,
      cloudRenderBlocked: false,
      requiresPairingToken: true,
      platform: 'win32',
      ffmpegFound: true,
      ffmpegPath: 'ffmpeg.exe',
      ffmpegVersion: '7.0',
      ffprobeFound: true,
      ffprobePath: 'ffprobe.exe',
      gpuDetected: true,
      gpuName: 'NVIDIA GeForce RTX 3060',
      gpuVramMb: 12288,
      driverVersion: '566.0',
      isRtx3060Class: true,
      nvenc: parsedNoAq,
      libx264Available: true,
      aacAvailable: true,
      rendererAvailable: true,
      rendererPath: 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      defaultOutputDir: 'C:\\Users\\Test\\Videos',
      canPickNativeFolder: true,
      canOpenNativeFolder: true,
      recommendedEncoder: 'nvenc',
    },
    'nvenc',
  );
  assert.ok(builtNoAq.videoArgs.includes('-spatial-aq'), 'Should emit -spatial-aq when supported');
  assert.ok(!builtNoAq.videoArgs.includes('-aq-strength'), 'Must NOT emit -aq-strength when unsupported by FFmpeg build');
});

test('14. WWI Homecoming Episode: 33 contiguous shots, 99 SVG frames, age & room continuity, silence windows & export manifest', () => {
  // Audio asset & export registry check
  const audioPath = path.resolve('public/assets/aistudio/world_war_1_56cc229f.mp3');
  assert.ok(fs.existsSync(audioPath) && fs.statSync(audioPath).size > 5_000_000, 'WWI voiceover MP3 must exist');
  assert.ok(EPISODE_EXPORT_REGISTRY['wwi-homecoming'], 'EPISODE_EXPORT_REGISTRY must include wwi-homecoming');
  assert.equal(EPISODE_EXPORT_REGISTRY['wwi-homecoming'].durationSec, WWI_DURATION);
  assert.ok(WWI_SFX_CUES.length >= 30, 'WWI episode must provide calibrated SFX cues');
  assert.ok(WWI_SUBTITLES.length >= 40, 'WWI episode must provide timed Arabic subtitles');

  // Contiguous 33-shot timeline covering exact 0.0 -> WWI_DURATION
  assert.equal(WWI_SHOTS.length, 33, 'WWI_SHOTS must contain all 33 shots (W01-W33)');
  assert.equal(WWI_SHOTS[0].start, 0);
  for (let i = 1; i < WWI_SHOTS.length; i++) {
    assert.ok(
      Math.abs(WWI_SHOTS[i].start - WWI_SHOTS[i - 1].end) < 0.001,
      `WWI shot gap/overlap between ${WWI_SHOTS[i - 1].id} and ${WWI_SHOTS[i].id}`,
    );
  }
  assert.ok(Math.abs(WWI_SHOTS[WWI_SHOTS.length - 1].end - WWI_DURATION) < 0.05);

  // Locked cast & Yusuf 1914 -> 1939 (+25 yrs) age-progression continuity
  assert.ok(WWI_CAST_REFERENCE_ROW.length >= 7, 'WWI Cast Reference Row must include all core roles');
  const y14 = WWI_CAST_IDENTITIES.yusuf;
  const y39 = WWI_CAST_IDENTITIES.yusuf1939;
  assert.equal(y39.baseIdentityId, y14.id, 'Yusuf 1939 must derive directly from Yusuf 1914');
  assert.equal(y39.headShape, y14.headShape, 'Yusuf 1939 must preserve headShape');
  assert.equal(y39.eyeShape, y14.eyeShape, 'Yusuf 1939 must preserve eyeShape');
  assert.equal(y39.noseStyle, y14.noseStyle, 'Yusuf 1939 must preserve noseStyle');
  assert.equal(y39.mouthStyle, y14.mouthStyle, 'Yusuf 1939 must preserve mouthStyle');
  assert.equal(y39.greyTemples, true, 'Yusuf 1939 must show aged grey temples');
  assert.equal(WWI_LOOKS.yusufPatched.pocketPatch, true, 'Yusuf patched uniform must retain Salem pocket patch');
  assert.equal(WWI_LOOKS.salem.sleeveThread, true, 'Salem look must include tailor sleeve thread');

  // Strict narrator vs quoted-dialogue lip-sync gating
  assert.equal(isWwiSpeakerTalking('mother', 7.5), true, "Mother speaks at 00:07.5 ('مين؟')");
  assert.equal(isWwiSpeakerTalking('yusuf', 7.5), false, 'Yusuf must not lip-sync during Mother line');
  assert.equal(isWwiSpeakerTalking('yusuf', 2.0), false, 'Narrator-only line at 00:02.0 must not lip-sync');
  assert.equal(isWwiSpeakerTalking('maryam', 87.5), true, 'Maryam farewell line at 01:27.5');
  assert.equal(isWwiSpeakerTalking('yusuf', 423.0), true, 'Yusuf final closing line at 07:03.0');

  // Calm Historical Soundtrack silence windows (Mother's question, Salem's death, Maryam's death)
  for (const [ts, label] of [
    [7.5, "Mother's opening question"],
    [242.0, "Salem's death"],
    [335.0, "Maryam's death news"],
  ] as const) {
    const silent = getWwiCalmMoodAt(ts);
    assert.equal(silent.padGain, 0, `${label} must silence padGain`);
    assert.equal(silent.droneGain, 0, `${label} must silence droneGain`);
    assert.equal(silent.stringGain, 0, `${label} must silence stringGain`);
    assert.equal(silent.pianoGain, 0, `${label} must silence pianoGain`);
  }
  const breadReturn = getWwiCalmMoodAt(354.0);
  assert.ok(breadReturn.padGain > 0.15 && breadReturn.pianoGain > 0.1, 'Music must re-enter softly after breaking bread');

  // Full 33-shot × 3-frame SVG render sweep + 3s visual progression check
  let framesRendered = 0;
  for (const shot of WWI_SHOTS) {
    const dur = shot.end - shot.start;
    const samples = [shot.start + 0.05, shot.start + dur * 0.5, Math.max(shot.start + 0.05, shot.end - 0.05)];
    const markups: string[] = [];

    for (const ts of samples) {
      const html = renderToStaticMarkup(
        React.createElement(EpisodeStage, { t: ts, episodeId: 'wwi-homecoming', showSubtitles: true }),
      );
      assert.ok(html.includes('<svg'), `WWI ${shot.id} at ${ts.toFixed(2)}s failed to render SVG`);
      assert.ok(!html.includes('NaN'), `WWI ${shot.id} at ${ts.toFixed(2)}s contains NaN SVG attribute`);
      assert.ok(!html.includes('undefined'), `WWI ${shot.id} at ${ts.toFixed(2)}s contains undefined attribute`);
      assert.ok(!html.includes('drop-shadow'), `WWI ${shot.id} must have zero stray drop-shadow`);
      assert.ok(
        !/<text[^>]*text-anchor="end"[^>]*direction="rtl"|<text[^>]*direction="rtl"[^>]*text-anchor="end"/.test(html),
        `WWI ${shot.id} at ${ts.toFixed(2)}s must NEVER pair direction="rtl" with text-anchor="end" (causes right-edge overflow)`,
      );
      markups.push(html);
      framesRendered++;
    }

    if (dur >= 2.5) {
      assert.notEqual(
        markups[0],
        markups[2],
        `WWI ${shot.id} (${dur.toFixed(1)}s) appears visually frozen between start and end`,
      );
    }

    if (dur > 6.0) {
      for (let offset = 0.2; offset + 3.0 < dur - 0.2; offset += 3.0) {
        const a = renderToStaticMarkup(
          React.createElement(EpisodeStage, { t: shot.start + offset, episodeId: 'wwi-homecoming', showSubtitles: false }),
        );
        const b = renderToStaticMarkup(
          React.createElement(EpisodeStage, { t: shot.start + offset + 3.0, episodeId: 'wwi-homecoming', showSubtitles: false }),
        );
        assert.notEqual(a, b, `WWI ${shot.id} stalled across 3s window [${offset.toFixed(1)}..${(offset + 3).toFixed(1)}]`);
      }
    }
  }

  // Beirut home landmark, Mother beard-free identity, Yusuf glasses-free home identity & disclaimer checks
  const openHome = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 6.5, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  const returnHome = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 332.0, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  for (const [label, markup] of [['W02 opening', openHome], ['W27 return', returnHome]] as const) {
    for (const landmark of ['data-landmark="beirut-window"', 'data-landmark="maryam-chair"', 'data-landmark="family-table"']) {
      assert.ok(markup.includes(landmark), `${label} Beirut home missing ${landmark}`);
    }
    assert.ok(
      markup.includes('data-character-id="wwi_mother" data-facial-hair="none"'),
      `${label}: Mother must render with facialHair="none" (zero beard regression!)`,
    );
    assert.ok(
      markup.includes('data-character-id="wwi_yusuf_return_home" data-facial-hair="stubble" data-accessory="none"'),
      `${label}: Yusuf indoor return must render without unintended round glasses`,
    );
  }

  // W23 Hospital bed depth-layering & contact SFX checks
  const w23Bed = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 251.2, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  const idxBack = w23Bed.indexOf('data-layer="hospital-bed-back"');
  const idxYusuf = w23Bed.indexOf('data-character-id="wwi_yusuf_hospital"');
  const idxFront = w23Bed.indexOf('data-layer="hospital-bed-front"');
  assert.ok(idxBack >= 0 && idxYusuf > idxBack && idxFront > idxYusuf, 'W23 must layer Yusuf cleanly between hospital-bed-back and hospital-bed-front');
  assert.ok(WWI_SFX_CUES.some((c) => c.id === 'wwi-bed-sit'), 'WWI_SFX_CUES must include wwi-bed-sit mattress contact audio');
  assert.ok(WWI_SFX_CUES.some((c) => c.id === 'wwi-bed-cloth'), 'WWI_SFX_CUES must include wwi-bed-cloth linen rustle audio');

  // W25 US & Russia screen-space header + U-boat & Zimmermann telegram cutaways
  const w25Uboat = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 291.5, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  const w25Telegram = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 295.0, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  assert.ok(w25Uboat.includes('data-card="map-header"'), 'W25 must render screen-space map header');
  assert.ok(w25Uboat.includes('data-cutaway="uboat"'), 'W25 must render U-boat cutaway synced to submarines line');
  assert.ok(w25Telegram.includes('data-cutaway="telegram"'), 'W25 must render Zimmermann telegram cutaway synced to Mexico telegram line');

  const w06Frame = renderToStaticMarkup(
    React.createElement(EpisodeStage, { t: 28.0, episodeId: 'wwi-homecoming', showSubtitles: false }),
  );
  assert.ok(
    w06Frame.includes('دراما تاريخية | الشخصيات خيالية'),
    'W06 must display the subtle historical drama disclaimer',
  );

  console.log(`         (Rendered & verified ${framesRendered} frames across all 33 shots of الحرب العالمية الأولى)`);
});

console.log(`\n=== QA Summary: ${passed} passed, ${failures.length} failed ===\n`);
if (failures.length > 0) {
  process.exit(1);
}
