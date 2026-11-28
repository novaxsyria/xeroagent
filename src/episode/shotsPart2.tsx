import React from 'react';
import { autoBlink, breath, camT, clamp, easeIn, easeInOut, easeOut, kf, lerp, lipCycle, shake } from '../engine/anim';
import { Glow, TapeLines } from '../engine/light';
import { Actor, basePose, LOOKS, runPose, walkPose } from '../engine/rig';
import { NOIR } from '../engine/room';
import { ControlRoomSet } from '../engine/sets/controlRoomSet';
import {
  BlackWatchMacro,
  BlueRift,
  MetallicHeartCore,
  SmartphoneMacro,
  StationClock,
} from '../engine/sets/stationProps';
import { StationSet } from '../engine/sets/stationSet';
import { TemporalVaultSet } from '../engine/sets/vaultSet';
import { isSpeakerTalking } from './timelineData';

/**
 * Renders Shots S28 through S57 (Acts 4, 5, and 6).
 * Strict lip-sync gating, full continuity, climax ghost train, reunion, and the 4th Return twist.
 */
export const renderShotPart2 = (shotId: string, t: number, lt: number): React.ReactNode | null => {
  const blinkT = autoBlink(t, 3.9, 0.7);
  const brT = breath(t, 2.3, 2.0);
  const tariqTalk = lipCycle(t, isSpeakerTalking('tariq', t), 1);
  const olderTalk = lipCycle(t, isSpeakerTalking('olderTariq', t), 2);
  const saraTalk = lipCycle(t, isSpeakerTalking('sara', t), 3);
  const officerTalk = lipCycle(t, isSpeakerTalking('officer', t), 4);
  const childTalk = lipCycle(t, isSpeakerTalking('child', t), 5);

  switch (shotId) {
    // -------------------------------------------------------------------------
    // ACT 4: MEETING OLDER SELF & THE TRUTH OF THE RIFTS (03:02.8 - 05:01.8)
    // -------------------------------------------------------------------------
    case 'S28': {
      // Intercom crackles to life with Tariq's own older voice: Tariq freezes hand inches from core!
      const stopHand = clamp((lt - 1.2) / 0.45);
      return (
        <g transform={camT(840, 490, lerp(1.18, 1.32, clamp(lt / 5.7)))}>
          <TemporalVaultSet id="s28" t={t} intercomActive={lt > 0.4} countdownSec={41 - lt}>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 680,
                y: 895 - 140 * 0.88,
                scale: 0.88,
                facing: 1,
                yaw: lerp(0.55, 0.25, stopHand),
                headTilt: lerp(12, -14, stopHand),
                armR: { a: lerp(64, 48, stopHand), b: lerp(22, 40, stopHand) },
                expr: 'shock',
                blink: blinkT,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
            <MetallicHeartCore cx={775} cy={875} scale={0.22} t={t} />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S29': {
      // Turns around -> Older Self standing behind thick glass with matching brow scar!
      // Older Self lip-syncs (195.2-197.4) & raises palm to halt Tariq stepping forward!
      const stepForward = clamp((lt - 8.5) / 1.5);
      const haltHand = clamp((lt - 9.4) / 0.7);
      return (
        <g transform={camT(lerp(1160, 1240, clamp(lt / 12.0)), 520, lerp(1.16, 1.34, clamp(lt / 12.0)))}>
          <TemporalVaultSet
            id="s29"
            t={t}
            countdownSec={36}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 780 - 140 * 1.18,
                  groundY: 780,
                  scale: 1.18,
                  facing: -1,
                  yaw: -0.35,
                  look: -0.3,
                  armL: { a: lerp(16, 98, haltHand), b: lerp(8, 22, haltHand) },
                  expr: 'tired',
                  blink: autoBlink(t, 4.8, 0.9),
                  breathOffset: breath(t, 2.1, 2.0),
                  mouthOpen: olderTalk,
                }}
              />
            }
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: lerp(830, 955, stepForward),
                y: 895 - 140 * 0.92,
                groundY: 895,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                expr: 'shock',
                blink: blinkT,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S30': {
      // Shot / Reverse-Shot Dialogue through thick glass (Tariq & Older Tariq lip-synced!)
      const focusOlder = isSpeakerTalking('olderTariq', t) || lt > 9.5;
      const cx = focusOlder ? 1310 : 880;
      return (
        <g transform={camT(cx, 530, 1.48)}>
          <TemporalVaultSet
            id="s30"
            t={t}
            countdownSec={34}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 785 - 140 * 1.18,
                  scale: 1.18,
                  facing: -1,
                  yaw: -0.45,
                  look: -0.35,
                  armL: { a: 34, b: 22 },
                  expr: 'sad',
                  blink: autoBlink(t, 4.5, 1.2),
                  breathOffset: brT,
                  mouthOpen: olderTalk,
                }}
              />
            }
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 910,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.75,
                armR: { a: isSpeakerTalking('tariq', t) ? 62 : 24, b: 32 },
                expr: 'worried',
                blink: blinkT,
                breathOffset: brT,
                hasWatch: true,
                mouthOpen: tariqTalk,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S31': {
      // Amber Noir Schematic: 15 years building the device -> Branching timelines leaving trapped worlds behind!
      const p = clamp(lt / 12.0);
      const b1 = clamp((lt - 3.5) / 1.5);
      const b2 = clamp((lt - 6.0) / 1.5);
      const b3 = clamp((lt - 8.2) / 1.5);
      return (
        <g>
          <rect x={0} y={0} width={1920} height={1080} fill="#0B0E17" />
          {/* Blueprint Grid */}
          {Array.from({ length: 24 }).map((_, i) => (
            <line key={`v${i}`} x1={i * 80} y1={0} x2={i * 80} y2={1080} stroke="#1B2840" strokeWidth={1.5} opacity={0.55} />
          ))}
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`h${i}`} x1={0} y1={i * 80} x2={1920} y2={i * 80} stroke="#1B2840" strokeWidth={1.5} opacity={0.55} />
          ))}
          <Glow x={420} y={540} r={420} kind="blue" o={0.32} />

          {/* Header */}
          <text x={1760} y={135} textAnchor="end" fill="#F5A64A" fontSize={44} fontWeight={800} className="font-ar">
            تشقق الأزمنة — المسارات العالقة
          </text>
          <text x={1760} y={180} textAnchor="end" fill="#93C5FD" fontSize={24} className="font-mono-tab">
            +15 YEARS BUILD · TIMELINE FORK ANALYSIS
          </text>

          {/* Origin Timeline (Horizontal main spine) */}
          <line x1={180} y1={540} x2={lerp(180, 1740, clamp(p * 1.4))} y2={540} stroke="#F5A64A" strokeWidth={8} strokeLinecap="round" />
          <circle cx={220} cy={540} r={18} fill="#F5A64A" stroke="#0B0E17" strokeWidth={4} />
          <text x={220} y={596} textAnchor="middle" fill="#F4ECDE" fontSize={24} fontWeight={700} className="font-ar">
            الزمن الأصلي
          </text>

          {/* Branch 1: World 1 left trapped */}
          {b1 > 0.01 ? (
            <g opacity={b1}>
              <path d="M 620 540 Q 740 330 1120 310" fill="none" stroke="#FF5454" strokeWidth={6} strokeDasharray="12 8" />
              <circle cx={1120} cy={310} r={24} fill="#5C1317" stroke="#FF5454" strokeWidth={4} />
              <text x={1170} y={318} fill="#FECACA" fontSize={26} fontWeight={700} className="font-ar">
                العالم ١ — عالق في الحادث
              </text>
            </g>
          ) : null}

          {/* Branch 2: World 2 left trapped */}
          {b2 > 0.01 ? (
            <g opacity={b2}>
              <path d="M 880 540 Q 1020 740 1320 755" fill="none" stroke="#4DA6FF" strokeWidth={6} strokeDasharray="12 8" />
              <circle cx={1320} cy={755} r={24} fill="#10294E" stroke="#4DA6FF" strokeWidth={4} />
              <text x={1370} y={763} fill="#BAE6FD" fontSize={26} fontWeight={700} className="font-ar">
                العالم ٢ — ابتلعه الشق الأزرق
              </text>
            </g>
          ) : null}

          {/* Branch 3: Unstable current fork */}
          {b3 > 0.01 ? (
            <g opacity={b3}>
              <BlueRift x={620} y={540} scale={0.45} open={b3} t={t} />
              <BlueRift x={880} y={540} scale={0.55} open={b3} t={t} />
              <text x={1520} y={510} textAnchor="middle" fill="#FDE68A" fontSize={28} fontWeight={800} className="font-ar">
                كل رجعة تترك عالماً عالقاً خلفك
              </text>
            </g>
          ) : null}
        </g>
      );
    }

    case 'S32': {
      // Three Tragic Monitors reveal (World 1: 230s, World 2: 232.8s, World 3: 236s)
      const worldIdx: 1 | 2 | 3 = t < 232.5 ? 1 : t < 235.6 ? 2 : 3;
      const worldLabels: Record<1 | 2 | 3, string> = {
        1: 'العالم الأول: سارة داخل القطار المحترق',
        2: 'العالم الثاني: الشق الأزرق لحقها للمحطة الثانية',
        3: 'العالم الثالث: كل شيء حولكم يختفي للعدم',
      };
      return (
        <g transform={camT(510, 440, 1.38)}>
          <TemporalVaultSet id="s32" t={t} highlightWorld={worldIdx} countdownSec={31}>
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 680,
                y: 895 - 140 * 0.88,
                scale: 0.88,
                facing: -1,
                yaw: -0.65,
                expr: 'shock',
                blink: 0,
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </TemporalVaultSet>
          <g transform="translate(500 715)">
            <rect x={-310} y={-34} width={620} height={68} rx={10} fill="#0A0C14" fillOpacity={0.9} stroke="#F5A64A" strokeWidth={2.5} />
            <text x={0} y={10} textAnchor="middle" fill="#F4ECDE" fontSize={24} fontWeight={700} className="font-ar">
              {worldLabels[worldIdx]}
            </text>
          </g>
        </g>
      );
    }

    case 'S33': {
      // Two-Shot through glass: «يعني ما فيه طريق تنجو فيه؟» — «فيه طريق واحد. بس لازم نسويه سوا.»
      return (
        <g transform={camT(1120, 520, 1.36)}>
          <TemporalVaultSet
            id="s33"
            t={t}
            countdownSec={28}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 785 - 140 * 1.16,
                  scale: 1.16,
                  facing: -1,
                  yaw: -0.45,
                  expr: 'determined',
                  blink: autoBlink(t, 4.4, 0.3),
                  mouthOpen: olderTalk,
                }}
              />
            }
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 920,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                expr: 'worried',
                blink: blinkT,
                hasWatch: true,
                mouthOpen: tariqTalk,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S34': {
      // Blueprint etched on observation glass: Stop Train in Control Room + Hold Blue Rift Key!
      return (
        <g transform={camT(1340, 405, lerp(1.22, 1.36, clamp(lt / 13.7)))}>
          <TemporalVaultSet
            id="s34"
            t={t}
            showBlueprint
            countdownSec={26 - lt * 0.4}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1420,
                  y: 790 - 140 * 1.14,
                  scale: 1.14,
                  facing: -1,
                  yaw: -0.5,
                  armL: { a: 74, b: 18 },
                  expr: 'determined',
                  mouthOpen: 0,
                }}
              />
            }
          />
        </g>
      );
    }

    case 'S35': {
      // Sacrifice reveal: «اللي يمسك المفتاح من جهتي، ما يقدر يرجع.»
      return (
        <g transform={camT(1240, 500, lerp(1.42, 1.56, clamp(lt / 6.3)))}>
          <TemporalVaultSet
            id="s35"
            t={t}
            countdownSec={20}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 785 - 140 * 1.18,
                  scale: 1.18,
                  facing: -1,
                  yaw: -0.32,
                  headTilt: 5,
                  expr: 'sad',
                  blink: autoBlink(t, 4.2, 0.4),
                  mouthOpen: olderTalk,
                }}
              />
            }
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 930,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                expr: lt > 3.2 ? 'shock' : 'determined',
                blink: blinkT,
                hasWatch: true,
                mouthOpen: tariqTalk,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S36': {
      // Power cuts out, screens crack/shatter, countdown plunges, Access Card slides through slot!
      const cardSlide = easeOut(clamp((lt - 6.0) / 1.8));
      const sh = shake(lt, 2.4, 0.8, 12);
      return (
        <g transform={camT(1060 + sh.x, 540 + sh.y, lerp(1.02, 1.18, clamp(lt / 9.7)))}>
          <TemporalVaultSet
            id="s36"
            t={t}
            lightsOut={lt > 0.4}
            screensCracked={lt > 2.2}
            countdownSec={Math.max(5, 19 - lt * 1.4)}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1330,
                  y: 785 - 140 * 1.15,
                  groundY: 785,
                  scale: 1.15,
                  facing: -1,
                  yaw: -0.55,
                  tilt: -8,
                  armR: { a: 45, b: 18 },
                  handR: cardSlide < 0.05 ? 'grip' : 'open',
                  heldPropR:
                    cardSlide < 0.05
                      ? { kind: 'accessCard', gripState: 'gripping' }
                      : undefined,
                  expr: 'determined',
                  mouthOpen: 0,
                }}
              />
            }
          >
            {/* Glowing Control Room Access Card sliding out of bottom slot */}
            {cardSlide > 0.01 ? (
              <g transform={`translate(${lerp(1320, 1140, cardSlide)} ${lerp(752, 875, cardSlide)}) rotate(${lerp(0, -14, cardSlide)})`}>
                <rect x={-38} y={-24} width={76} height={48} rx={6} fill="#F4ECDE" stroke={NOIR.ink} strokeWidth={4} />
                <rect x={-28} y={-12} width={56} height={10} fill="#F5A64A" />
                <rect x={-28} y={4} width={28} height={8} fill="#252836" />
              </g>
            ) : null}
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 910,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                tilt: cardSlide > 0.4 ? 12 : 0,
                armR: { a: cardSlide > 0.4 ? 54 : 20, b: 22 },
                expr: 'shock',
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </TemporalVaultSet>
        </g>
      );
    }

    case 'S37': {
      // Close-Up Older Self urgent final instructions through glass (lip-sync active!)
      return (
        <g transform={camT(1320, 485, lerp(1.5, 1.66, clamp(lt / 9.5)))}>
          <TemporalVaultSet
            id="s37"
            t={t}
            lightsOut
            screensCracked
            countdownSec={Math.max(3, 9 - lt * 0.5)}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 785 - 140 * 1.2,
                  scale: 1.2,
                  facing: -1,
                  yaw: -0.22,
                  armL: { a: 84, b: 28 },
                  expr: 'determined',
                  blink: autoBlink(t, 4.0, 0.2),
                  mouthOpen: olderTalk,
                }}
              />
            }
          />
        </g>
      );
    }

    case 'S38': {
      // Farewell bittersweet smile: «أنا ضيعت خمسطعش عام... لا تضيع اللي باقي لك.»
      return (
        <g transform={camT(1320, 470, lerp(1.58, 1.72, clamp(lt / 8.0)))}>
          <TemporalVaultSet
            id="s38"
            t={t}
            lightsOut
            screensCracked
            countdownSec={4}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                pose={{
                  ...basePose,
                  x: 1320,
                  y: 785 - 140 * 1.22,
                  scale: 1.22,
                  facing: -1,
                  yaw: -0.14,
                  headTilt: 4,
                  expr: 'calmSmile',
                  blink: autoBlink(t, 3.6, 1.1),
                  mouthOpen: olderTalk,
                }}
              />
            }
          />
        </g>
      );
    }

    case 'S39': {
      // Older Self grips iron key -> Watch flashes «رجعة أخيرة» -> Blue wave engulfs him on rewind!
      const watchBeat = lt >= 1.8 && lt < 4.1;
      const waveP = clamp((lt - 4.1) / 2.4);
      if (watchBeat) {
        return (
          <g transform={camT(960, 540, 1.12)}>
            <rect x={-100} y={-100} width={2120} height={1280} fill="#0D0B14" />
            <BlackWatchMacro
              cx={960}
              cy={540}
              scale={1.15}
              label="رجعة أخيرة"
              sublabel="FINAL RETURN"
              pulseT={t}
              buttonPressed={lt > 3.6 ? 1 : 0}
              accentColor="#FF5454"
            />
          </g>
        );
      }
      return (
        <g transform={camT(1380, 515, lerp(1.26, 1.12, waveP))}>
          <TemporalVaultSet
            id="s39"
            t={t}
            lightsOut
            screensCracked
            countdownSec={1}
            blueWave={waveP}
            olderChildren={
              <Actor
                look={LOOKS.olderTariq}
                opacity={clamp(1 - waveP * 1.1)}
                pose={{
                  ...basePose,
                  x: 1475,
                  y: 785 - 140 * 1.16,
                  groundY: 785,
                  scale: 1.16,
                  facing: 1,
                  yaw: 0.45,
                  armR: { a: 62, b: 14 },
                  handR: 'grip',
                  heldPropR: { kind: 'ironKey', gripState: 'gripping', scale: 1.0 },
                  expr: 'calmSmile',
                  mouthOpen: 0,
                }}
              />
            }
          />
          {waveP > 0.1 ? <TapeLines t={t} intensity={1.3} /> : null}
        </g>
      );
    }

    // -------------------------------------------------------------------------
    // ACT 5: LOOP 3 CLIMAX — CONTROL ROOM & THE PHANTOM TRAIN (05:01.8 - 07:13.0)
    // -------------------------------------------------------------------------
    case 'S40': {
      // RESET LANDMARK #3: 09:09 Entrance -> Instant sprint & split-screen urgent warning to Sara!
      if (lt < 3.6) {
        const tx = lerp(615, 1180, easeIn(clamp(lt / 3.6)));
        return (
          <g transform={camT(lerp(760, 1080, clamp(lt / 3.6)), 555, 1.14)}>
            <StationSet id="s40" worldT={t - 301.8} clockH={9} clockM={9} clockS={Math.floor(lt)} showOfficer>
              <Actor
                look={LOOKS.tariq}
                pose={runPose(tx, 855, 0.9, 1, { expr: 'determined', hasWatch: true })}
              />
            </StationSet>
          </g>
        );
      }
      // Split call while sprinting (Tariq & Sara lip-synced!)
      return (
        <g>
          <g>
            <rect x={0} y={0} width={960} height={1080} fill="#191623" />
            <Glow x={480} y={260} r={420} kind="warm" o={0.35} />
            <Actor
              look={LOOKS.tariq}
              shadow={0}
              pose={{
                ...basePose,
                x: 470,
                y: 1090 + Math.abs(Math.sin(t * 10)) * 18,
                scale: 2.85,
                facing: 1,
                yaw: 0.45,
                tilt: 8,
                armR: { a: 84, b: 86 },
                expr: 'determined',
                blink: blinkT,
                mouthOpen: tariqTalk,
                hasWatch: true,
              }}
            />
          </g>
          <g transform="translate(960 0)">
            <rect x={0} y={0} width={960} height={1080} fill="#242030" />
            <rect x={110} y={140} width={740} height={410} rx={24} fill="#36283E" stroke={NOIR.ink} strokeWidth={10} />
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
                armL: { a: 82, b: 86 },
                expr: 'worried',
                blink: autoBlink(t, 4.0, 0.6),
                mouthOpen: saraTalk,
              }}
            />
          </g>
          <line x1={960} y1={0} x2={960} y2={1080} stroke={NOIR.ink} strokeWidth={12} />
          <line x1={960} y1={0} x2={960} y2={1080} stroke="#FF5454" strokeWidth={3} opacity={0.7} />
        </g>
      );
    }

    case 'S41': {
      // Card swipe opens Control Room -> Wide reveal of huge Radar Screen with train approaching switch!
      const p = clamp(lt / 7.7);
      return (
        <g transform={camT(lerp(760, 860, p), 500, lerp(1.02, 1.12, p))}>
          <ControlRoomSet id="s41" t={t} radarTrainProgress={lerp(0.26, 0.44, p)} speedKmh={108}>
            <Actor
              look={LOOKS.tariq}
              pose={
                lt < 2.8
                  ? runPose(lerp(180, 620, lt / 2.8), 895, 0.92, 1, { expr: 'determined', hasWatch: true })
                  : {
                      ...basePose,
                      x: 620,
                      y: 895 - 140 * 0.92,
                      scale: 0.92,
                      facing: 1,
                      yaw: 0.5,
                      armR: { a: 58, b: 22 },
                      expr: 'determined',
                      hasWatch: true,
                      mouthOpen: 0,
                    }
              }
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S42': {
      // Console flashes «التحكم الآلي مفصول» -> Tariq smashes glass box & hauls red Emergency Lever!
      const smash = lt > 8.2;
      const pull = easeOut(clamp((lt - 8.6) / 2.2));
      const sh = shake(lt, 8.2, 0.45, 16);
      const tx = lt < 5.4 ? 640 : lerp(640, 1410, easeInOut(clamp((lt - 5.4) / 2.2)));
      return (
        <g transform={camT(lerp(780, 1440, clamp((lt - 5.0) / 3.0)) + sh.x, 515 + sh.y, lerp(1.12, 1.32, clamp((lt - 5.0) / 4.0)))}>
          <ControlRoomSet
            id="s42"
            t={t}
            radarTrainProgress={lerp(0.44, 0.62, clamp(lt / 13.6))}
            screenAlert={lt > 2.4 ? 'autoDisabled' : 'normal'}
            speedKmh={106}
            glassBroken={smash}
            leverPull={pull}
          >
            <Actor
              look={LOOKS.tariq}
              pose={
                lt > 5.4 && lt < 7.6
                  ? runPose(tx, 895, 0.92, 1, { expr: 'determined', hasWatch: true })
                  : {
                      ...basePose,
                      x: tx,
                      y: 895 - 140 * 0.92,
                      scale: 0.92,
                      facing: 1,
                      yaw: 0.72,
                      tilt: pull > 0.1 ? -14 * pull : 6,
                      armR: { a: smash ? 105 - pull * 45 : 64, b: 36 },
                      armL: { a: smash ? 96 - pull * 40 : 48, b: 30 },
                      expr: pull > 0.1 ? 'strain' : 'worried',
                      hasWatch: true,
                      mouthOpen: 0,
                    }
              }
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S43': {
      // Officer bursts in (339.2-340.6 lip-sync), Tariq explains (341.0-344.8), Officer radios emergency brake!
      const p = clamp(lt / 17.2);
      const radioBeat = lt > 10.2;
      const offX = lerp(180, 820, easeOut(clamp(lt / 3.0)));
      return (
        <g transform={camT(lerp(1160, 890, clamp((lt - 6.0) / 5.0)), 520, lerp(1.1, 1.18, p))}>
          <ControlRoomSet
            id="s43"
            t={t}
            radarTrainProgress={lerp(0.62, 0.76, p)}
            screenAlert="braking"
            speedKmh={lerp(106, 68, clamp((lt - 11.0) / 6.0))}
            glassBroken
            leverPull={0.9}
          >
            {/* Officer entering & then grabbing radio handset */}
            <Actor
              look={LOOKS.officer}
              pose={
                lt < 2.8
                  ? runPose(offX, 895, 0.92, 1, { expr: 'shock' })
                  : {
                      ...basePose,
                      x: 820,
                      y: 895 - 140 * 0.92,
                      groundY: 895,
                      scale: 0.92,
                      facing: radioBeat ? -1 : 1,
                      yaw: radioBeat ? -0.35 : 0.65,
                      armR: { a: radioBeat ? 86 : 44, b: radioBeat ? 78 : 22 },
                      handR: radioBeat ? 'grip' : 'open',
                      heldPropR: radioBeat ? { kind: 'radio', gripState: 'gripping' } : undefined,
                      expr: 'worried',
                      blink: autoBlink(t, 4.1, 0.4),
                      mouthOpen: officerTalk,
                    }
              }
            />
            {/* Tariq gripping emergency lever (right arm reaching back-right to lever while facing Officer left) */}
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 1410,
                y: 895 - 140 * 0.92,
                groundY: 895,
                scale: 0.92,
                facing: -1,
                yaw: -0.65,
                tilt: -10,
                armL: { a: 46, b: 28 },
                armR: { a: -68, b: 18 },
                handR: 'grip',
                expr: 'strain',
                hasWatch: true,
                mouthOpen: tariqTalk,
              }}
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S44': {
      // CLIMAX: Blue Rift tears open INSIDE Control Room! Papers fly, Officer slides, Tariq catches him with 1 hand & holds lever with other!
      const riftP = easeOut(clamp(lt / 2.2));
      const slideP = easeInOut(clamp((lt - 4.8) / 3.0));
      const sh = shake(lt, 0.5, 14.5, 9);
      const showWatchBanner = lt > 12.0;
      return (
        <g transform={camT(980 + sh.x, 535 + sh.y, 1.04)}>
          <ControlRoomSet
            id="s44"
            t={t}
            radarTrainProgress={lerp(0.76, 0.84, clamp(lt / 15.5))}
            screenAlert="braking"
            speedKmh={lerp(68, 44, clamp(lt / 15.5))}
            glassBroken
            leverPull={0.92}
            riftOpen={riftP}
            papersFly={riftP}
          >
            {/* Officer slipping horizontally toward left rift, caught by Tariq's outstretched hand! */}
            <Actor
              look={LOOKS.officer}
              pose={{
                ...basePose,
                x: lerp(960, 1185, slideP),
                y: lerp(895 - 140 * 0.92, 865 - 140 * 0.92, slideP),
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                tilt: lerp(-18, -54, slideP),
                armR: { a: 112, b: 14 },
                expr: 'shock',
                mouthOpen: 0,
              }}
            />
            {/* Tariq bridging between Officer's wrist (left arm forward-left) & Emergency Lever (right arm back-right)! */}
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 1395,
                y: 895 - 140 * 0.92,
                groundY: 895,
                scale: 0.92,
                facing: -1,
                yaw: -0.35,
                tilt: -14,
                armL: { a: 98, b: 12 }, // Reaching forward-left to grab Officer
                armR: { a: -76, b: 14 }, // Reaching backward-right to hold Emergency Lever
                handL: 'grip',
                handR: 'grip',
                expr: 'strain',
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </ControlRoomSet>
          {/* Watch alert inset: «الجانب الثاني مفتوح» */}
          {showWatchBanner ? (
            <g transform="translate(1520 150)" opacity={clamp((lt - 12.0) * 2.5)}>
              <rect x={-230} y={-46} width={460} height={92} rx={14} fill="#0A0D16" fillOpacity={0.92} stroke="#4DA6FF" strokeWidth={3} />
              <text x={0} y={12} textAnchor="middle" fill="#BAE6FD" fontSize={30} fontWeight={800} className="font-ar">
                الجانب الثاني مفتوح
              </text>
            </g>
          ) : null}
        </g>
      );
    }

    case 'S45': {
      // Brief intense cut to Older Self straining at the Iron Key in the cobalt rift! (Lip Sync: 371.6-374.1)
      const sh = shake(lt, 0, 4.5, 11);
      return (
        <g transform={camT(960 + sh.x, 520 + sh.y, lerp(1.12, 1.24, clamp(lt / 4.7)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#081326" />
          <BlueRift x={960} y={540} scale={2.2} open={1} t={t} />
          <Actor
            look={LOOKS.olderTariq}
            shadow={0}
            pose={{
              ...basePose,
              x: 960,
              y: 1120,
              scale: 3.0,
              facing: 1,
              yaw: 0.12,
              tilt: -6,
              armR: { a: 86, b: 48 },
              armL: { a: 78, b: 42 },
              handR: 'grip',
              heldPropR: { kind: 'ironKey', gripState: 'gripping', scale: 1.05 },
              expr: 'strain',
              blink: 0,
              mouthOpen: olderTalk,
            }}
          />
        </g>
      );
    }

    case 'S46': {
      // SPECTRAL TRANSLUCENT GHOST TRAIN emerging backwards from the rift! Dead Tariq & weeping Sara in last car!
      const p = clamp(lt / 12.0);
      const ghostX = lerp(380, 1280, easeOut(p));
      const zoomToDead = easeInOut(clamp((lt - 6.2) / 3.0));
      return (
        <g transform={camT(lerp(820, 720, zoomToDead), lerp(520, 495, zoomToDead), lerp(1.06, 1.38, zoomToDead))}>
          <ControlRoomSet
            id="s46"
            t={t}
            radarTrainProgress={lerp(0.84, 0.89, p)}
            screenAlert="braking"
            speedKmh={lerp(44, 28, p)}
            glassBroken
            leverPull={0.9}
            riftOpen={1}
            ghostTrainX={ghostX}
            showDeadInGhost
            papersFly={0.85}
          >
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 1395,
                y: 895 - 140 * 0.92,
                groundY: 895,
                scale: 0.92,
                facing: -1,
                yaw: -0.68,
                tilt: -10,
                armL: { a: 26, b: 22 },
                armR: { a: -76, b: 16 },
                handR: 'grip',
                expr: 'shock',
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S47': {
      // Split: Real Sara calling on speakerphone («أنا هنا! القطار يهتز!») + Tariq screaming «امسكي الكرسي!»
      const sh = shake(lt, 0, 8.0, 8);
      return (
        <g>
          {/* Left: Tariq straining at lever screaming to speakerphone */}
          <g transform={`translate(${sh.x * 0.5} ${sh.y * 0.5})`}>
            <rect x={0} y={0} width={960} height={1080} fill="#181726" />
            <Glow x={220} y={480} r={420} kind="blue" o={0.45} />
            <Actor
              look={LOOKS.tariq}
              shadow={0}
              pose={{
                ...basePose,
                x: 490,
                y: 1090,
                scale: 2.85,
                facing: -1,
                yaw: -0.35,
                tilt: -10,
                armR: { a: 88, b: 44 },
                expr: 'strain',
                mouthOpen: tariqTalk,
                hasWatch: true,
              }}
            />
          </g>
          {/* Right: Real Sara clinging to train seat as car shakes! */}
          <g transform={`translate(${960 + sh.x} ${sh.y})`}>
            <rect x={0} y={0} width={960} height={1080} fill="#252130" />
            <rect x={90} y={140} width={780} height={420} rx={24} fill="#392A3D" stroke={NOIR.ink} strokeWidth={10} />
            <Actor
              look={LOOKS.sara}
              shadow={0}
              pose={{
                ...basePose,
                x: 480,
                y: 1090,
                scale: 2.75,
                facing: -1,
                yaw: -0.25,
                tilt: Math.sin(t * 16) * 5,
                armL: { a: 76, b: 74 },
                armR: { a: 62, b: 58 },
                expr: 'shock',
                mouthOpen: saraTalk,
              }}
            />
          </g>
          <line x1={960} y1={0} x2={960} y2={1080} stroke={NOIR.ink} strokeWidth={12} />
        </g>
      );
    }

    case 'S48': {
      // Bleeding hands on bucking lever -> Officer climbs up to pull together with both hands!
      const officerHelp = easeOut(clamp((lt - 3.0) / 2.2));
      const sh = shake(lt, 0, 7.2, 10);
      return (
        <g transform={camT(1420 + sh.x, 535 + sh.y, 1.38)}>
          <ControlRoomSet
            id="s48"
            t={t}
            radarTrainProgress={lerp(0.89, 0.93, clamp(lt / 7.3))}
            screenAlert="braking"
            speedKmh={lerp(28, 14, clamp(lt / 7.3))}
            glassBroken
            leverPull={lerp(0.75, 1.0, officerHelp)}
            riftOpen={0.95}
            papersFly={0.8}
          >
            <Actor
              look={LOOKS.officer}
              pose={{
                ...basePose,
                x: lerp(1180, 1300, officerHelp),
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.72,
                tilt: lerp(-22, 10, officerHelp),
                armR: { a: 86, b: 36 },
                armL: { a: 74, b: 32 },
                expr: 'strain',
                mouthOpen: 0,
              }}
            />
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 1410,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: 1,
                yaw: 0.55,
                tilt: -14,
                armR: { a: 88, b: 34 },
                armL: { a: 84, b: 34 },
                expr: 'strain',
                bloodHand: 'both',
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S49': {
      // Final Exchange («سامحني...» / «أنت اللي قاعد تنهيه») -> Quiet laugh -> Heavy Iron Key CLANKS LOCKED!
      const keyTurn = easeInOut(clamp((lt - 9.2) / 1.4));
      return (
        <g>
          {/* Left: Older Self fading inside cobalt rift, turning the heavy iron key */}
          <g>
            <rect x={0} y={0} width={960} height={1080} fill="#091326" />
            <BlueRift x={480} y={540} scale={1.8} open={1 - keyTurn * 0.4} t={t} />
            <Actor
              look={LOOKS.olderTariq}
              shadow={0}
              opacity={clamp(1 - keyTurn * 0.75)}
              pose={{
                ...basePose,
                x: 480,
                y: 1100,
                scale: 2.9,
                facing: 1,
                yaw: 0.25,
                armR: { a: 58, b: 28 },
                handR: 'grip',
                heldPropR: { kind: 'ironKey', gripState: 'gripping', scale: 1.05 },
                expr: lt > 7.8 ? 'calmSmile' : 'sad',
                mouthOpen: olderTalk,
              }}
            />
            {/* Key lock turning macro graphic */}
            {lt > 8.5 ? (
              <g transform={`translate(480 860) rotate(${lerp(0, 90, keyTurn)})`}>
                <circle r={68} fill="#121826" stroke="#93C5FD" strokeWidth={5} />
                <rect x={-12} y={-44} width={24} height={88} rx={6} fill="#DCE5F2" stroke={NOIR.ink} strokeWidth={4} />
              </g>
            ) : null}
          </g>
          {/* Right: Tariq holding lever with tearful resolve */}
          <g transform="translate(960 0)">
            <rect x={0} y={0} width={960} height={1080} fill="#191826" />
            <Glow x={480} y={240} r={420} kind="warm" o={0.3} />
            <Actor
              look={LOOKS.tariq}
              shadow={0}
              pose={{
                ...basePose,
                x: 480,
                y: 1100,
                scale: 2.9,
                facing: -1,
                yaw: -0.3,
                expr: 'sad',
                bloodHand: 'both',
                hasWatch: true,
                mouthOpen: tariqTalk,
              }}
            />
          </g>
          <line x1={960} y1={0} x2={960} y2={1080} stroke={NOIR.ink} strokeWidth={12} />
          {/* Blinding seal flash at 412.6s */}
          {lt > 10.6 ? (
            <rect x={0} y={0} width={1920} height={1080} fill="#E0F2FE" opacity={clamp((lt - 10.6) * 1.6)} />
          ) : null}
        </g>
      );
    }

    case 'S50': {
      // Rift snaps shut, calm air returns, Radar shows Sara's train HALTED meters short of the broken switch!
      const sealP = clamp(lt / 2.2);
      return (
        <g transform={camT(lerp(960, 680, clamp((lt - 3.5) / 4.0)), lerp(520, 380, clamp((lt - 3.5) / 4.0)), lerp(1.02, 1.32, clamp((lt - 3.5) / 4.0)))}>
          <ControlRoomSet
            id="s50"
            t={t}
            radarTrainProgress={0.86}
            screenAlert="stopped"
            speedKmh={0}
            glassBroken
            leverPull={1}
            signalGreen
            riftOpen={clamp(1 - sealP * 1.4)}
            papersFly={clamp(1 - sealP * 1.2) * 0.4}
          >
            <Actor
              look={LOOKS.officer}
              pose={{
                ...basePose,
                x: 1240,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: -1,
                yaw: -0.65,
                expr: 'happy',
                mouthOpen: 0,
              }}
            />
            <Actor
              look={LOOKS.tariq}
              pose={{
                ...basePose,
                x: 1380,
                y: 895 - 140 * 0.92,
                scale: 0.92,
                facing: -1,
                yaw: -0.7,
                expr: 'calmSmile',
                breathOffset: breath(t, 1.8, 2.5),
                hasWatch: true,
                mouthOpen: 0,
              }}
            />
          </ControlRoomSet>
        </g>
      );
    }

    case 'S51': {
      // Watch Close-Up: «تم إغلاق المسارات» -> powers dark!
      const off = lt > 6.8;
      return (
        <g transform={camT(960, 540, lerp(1.02, 1.12, clamp(lt / 8.5)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#0F0E16" />
          <BlackWatchMacro
            cx={960}
            cy={540}
            scale={1.14}
            label="تم إغلاق المسارات"
            sublabel="TIMELINES SEALED"
            pulseT={t}
            screenOn={!off}
            accentColor="#3FD68B"
          />
        </g>
      );
    }

    // -------------------------------------------------------------------------
    // ACT 6: REUNION & THE FOURTH RETURN TWIST (07:13.0 - 08:04.6)
    // -------------------------------------------------------------------------
    case 'S52': {
      // Rescue tunnel opens -> commuters emerge -> Tariq runs to Sara and embraces her!
      // Sara lip-sync (441.8-444.2) & Tariq lip-sync (446.2-447.8)!
      const runP = easeOut(clamp((lt - 3.6) / 3.4));
      const hugged = lt >= 7.0;
      return (
        <g transform={camT(lerp(660, 820, runP), 610, lerp(1.06, 1.38, runP))}>
          <StationSet id="s52" worldT={t - 433} clockH={9} clockM={22} clockS={Math.floor(lt)} rescueMode showCrowd>
            {/* Sara emerging from tunnel rescue exit */}
            <Actor
              look={LOOKS.sara}
              pose={
                hugged
                  ? {
                      ...basePose,
                      x: 785,
                      y: 855 - 140 * 0.88,
                      scale: 0.88,
                      facing: 1,
                      yaw: 0.6,
                      armR: { a: 62, b: 36 },
                      expr: 'happy',
                      blink: autoBlink(t, 3.8, 0.4),
                      mouthOpen: saraTalk,
                    }
                  : walkPose(lerp(360, 785, clamp(lt / 6.5)), 855, 0.88, 1, { expr: 'happy' })
              }
            />
            {/* Tariq sprinting in from right and hugging Sara */}
            <Actor
              look={LOOKS.tariq}
              pose={
                !hugged
                  ? runPose(lerp(1320, 845, runP), 855, 0.92, -1, { expr: 'happy', hasWatch: true })
                  : {
                      ...basePose,
                      x: 842,
                      y: 855 - 140 * 0.92,
                      scale: 0.92,
                      facing: -1,
                      yaw: -0.65,
                      armL: { a: 68, b: 42 },
                      expr: 'happy',
                      blink: blinkT,
                      breathOffset: brT,
                      hasWatch: true,
                      mouthOpen: tariqTalk,
                    }
              }
            />
          </StationSet>
        </g>
      );
    }

    case 'S53': {
      // Quiet warm walk toward exit — Tariq pauses a glance back toward empty Control Room glass.
      const p = clamp(lt / 6.2);
      const tx = lerp(940, 720, p);
      return (
        <g transform={camT(lerp(900, 760, p), 610, 1.24)}>
          <StationSet id="s53" worldT={t - 433} clockH={9} clockM={24} clockS={10 + Math.floor(lt)} showCrowd>
            <Actor look={LOOKS.sara} pose={walkPose(tx - 88, 855, 0.88, -1, { expr: 'calmSmile' })} />
            <Actor
              look={LOOKS.tariq}
              pose={walkPose(tx, 855, 0.92, -1, {
                expr: 'sad',
                look: 0.85,
                hasWatch: true,
                mouthOpen: 0,
              })}
            />
          </StationSet>
        </g>
      );
    }

    case 'S54': {
      // Child asks mother (456.2-458.9 lip-sync: «يمه، ليش ساعة المحطة تمشي بالعكس؟»)
      // -> Macro cut to giant Station Wall Clock ticking BACKWARDS TWICE!
      if (lt < 5.0) {
        return (
          <g transform={camT(540, 650, 1.48)}>
            <StationSet id="s54a" worldT={t - 433} clockH={9} clockM={25} clockS={30} showCrowd={false}>
              <Actor
                look={LOOKS.mom}
                pose={{
                  ...basePose,
                  x: 470,
                  y: 855 - 140 * 0.86,
                  scale: 0.86,
                  facing: 1,
                  yaw: 0.45,
                  headTilt: -10,
                  expr: 'neutral',
                  mouthOpen: 0,
                }}
              />
              <Actor
                look={LOOKS.child}
                pose={{
                  ...basePose,
                  x: 545,
                  y: 855 - 140 * 0.56,
                  scale: 0.56,
                  facing: 1,
                  yaw: 0.35,
                  headTilt: -18,
                  armR: { a: 122, b: 14 }, // Pointing up at clock!
                  handR: 'point',
                  expr: 'neutral',
                  mouthOpen: childTalk,
                }}
              />
              <Actor
                look={LOOKS.tariq}
                pose={{
                  ...basePose,
                  x: 720,
                  y: 855 - 140 * 0.92,
                  scale: 0.92,
                  facing: -1,
                  yaw: -0.45,
                  headTilt: lt > 3.6 ? -20 : 0,
                  expr: lt > 3.6 ? 'shock' : 'neutral',
                  hasWatch: true,
                  mouthOpen: 0,
                }}
              />
            </StationSet>
          </g>
        );
      }
      // MACRO WALL CLOCK TICKING BACKWARDS (step 1 at lt=5.9s, step 2 at lt=7.2s!)
      const tick1 = lt >= 5.9 ? 1 : 0;
      const tick2 = lt >= 7.2 ? 1 : 0;
      const secVal = 30 - tick1 - tick2;
      return (
        <g transform={camT(960, 540, lerp(1.04, 1.18, clamp((lt - 5.0) / 3.6)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#14111D" />
          <StationClock x={960} y={540} r={330} hours={9} minutes={25} seconds={secVal} />
        </g>
      );
    }

    case 'S55': {
      // Unknown Number SMS Insert: «مبروك. أنقذت سارة. بس نسيت تسأل نفسك، مين عطاك أول ساعة؟»
      return (
        <g transform={camT(960, 540, lerp(0.98, 1.08, clamp(lt / 7.4)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#0B0A12" />
          <SmartphoneMacro
            cx={960}
            cy={540}
            scale={1.14}
            sender="رقم مجهول"
            message={'مبروك. أنقذت سارة.\nبس نسيت تسأل نفسك،\nمين عطاك أول ساعة؟'}
            timeText="09:25"
            buzzT={lt < 1.2 ? t : 0}
            danger
          />
        </g>
      );
    }

    case 'S56': {
      // Dead black watch wakes up glowing crimson-amber: «الرجعة الرابعة»!
      const ignite = lt >= 3.2;
      return (
        <g transform={camT(960, 540, lerp(1.0, 1.18, clamp(lt / 7.8)))}>
          <rect x={-100} y={-100} width={2120} height={1280} fill="#0A0911" />
          {ignite ? <Glow x={960} y={540} r={540} kind="red" o={0.32} /> : null}
          <BlackWatchMacro
            cx={960}
            cy={540}
            scale={1.15}
            label="الرجعة الرابعة"
            sublabel="04 / ??"
            pulseT={t}
            screenOn={ignite}
            accentColor="#FF5454"
          />
        </g>
      );
    }

    case 'S57': {
      // FINAL TWIST: Far end of platform — Child holding a second black watch, raises head, smiles calmly, PRESSES RED BUTTON!
      const pushIn = easeInOut(clamp(lt / 5.4));
      const press = lt >= 5.35;
      const blackout = lt >= 6.15;
      if (blackout) {
        return (
          <g>
            <rect x={0} y={0} width={1920} height={1080} fill="#050408" />
            <text x={960} y={540} textAnchor="middle" fill="#F4ECDE" fontSize={78} fontWeight={800} className="font-ar" opacity={clamp((lt - 6.15) * 3)}>
              الرجعة الرابعة
            </text>
          </g>
        );
      }
      return (
        <g transform={camT(lerp(1220, 1420, pushIn), lerp(640, 680, pushIn), lerp(1.12, 2.35, pushIn))}>
          <StationSet id="s57" worldT={t - 433} clockH={9} clockM={25} clockS={28} showCrowd>
            {/* Child standing calm at the far end of the platform holding the second black watch */}
            <Actor
              look={LOOKS.child}
              pose={{
                ...basePose,
                x: 1420,
                y: 855 - 140 * 0.62,
                scale: 0.62,
                facing: -1,
                yaw: -0.15,
                headTilt: lerp(14, -2, clamp((lt - 2.6) / 1.4)),
                armL: { a: 54, b: 64 },
                armR: { a: press ? 62 : 42, b: press ? 74 : 52 },
                expr: lt > 3.6 ? 'calmSmile' : 'neutral',
                blink: 0,
                hasWatch: true,
                watchColor: '#FF3B3B',
                mouthOpen: 0,
              }}
            />
            {/* Glowing red pulse on child's watch */}
            <Glow x={1416} y={766} r={press ? 120 : 42} kind="red" o={press ? 0.95 : 0.6} />
          </StationSet>
          {press ? (
            <rect x={0} y={0} width={1920} height={1080} fill="#DC2626" opacity={clamp((lt - 5.35) * 1.4) * 0.65} />
          ) : null}
        </g>
      );
    }

    default:
      return null;
  }
};
