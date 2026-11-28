import React from 'react';
import { lerp } from '../engine/anim';
import { ControlRoomSet } from '../engine/sets/controlRoomSet';
import { StationSet } from '../engine/sets/stationSet';
import { UndergroundStairwell } from '../engine/sets/vaultSet';
import { ArchivalMapFrame, BeirutPrintshopSet, DesertFrontSet, FieldHospitalSet } from '../engine/sets/wwiSets';
import type { Beat } from './schema';

const ink = '#151219';
export const DOOR_X = 1225;
export const KNOB_X = 1208;
export const KNOB_Y = 657;
export const SUPPORT_Y = 804;

export function StorySet({ beat, id, time, period, opening, actionProgress, drawerOpening }: {
  beat: Beat; id: string; time: number; period: 'modern' | 'historic';
  opening: number; actionProgress: number; drawerOpening: number;
}) {
  switch (beat.place) {
    case 'station':
      return <StationSet id={id} worldT={time} showCrowd veil={.22} clockS={Math.floor(time) % 60}
        trainX={beat.action === 'enter' ? lerp(-1150, 100, actionProgress) : -1050} />;
    case 'stairs':
      return <UndergroundStairwell id={id} t={time} vibe={.12} />;
    case 'control':
      return <ControlRoomSet id={id} t={time} radarTrainProgress={actionProgress * .8} />;
    case 'hospital':
      return <FieldHospitalSet t={time} />;
    case 'field':
      return <DesertFrontSet t={time} mode={beat.mood === 'tense' ? 'gazaAutumn' : 'sinaiDay'} />;
    case 'printshop':
      return <BeirutPrintshopSet t={time} era={period === 'historic' ? '1914' : '1939'} />;
    case 'archive':
      return <ArchivalMapFrame title="" yearLabel="" hideHeader>{null}</ArchivalMapFrame>;
    case 'street':
    case 'cemetery': {
      const cemetery = beat.place === 'cemetery';
      return <g data-production-set={beat.place}>
        <rect width={1920} height={1080} fill="#1B2130" />
        <circle cx={1440} cy={245} r={68} fill="#CFBEA6" opacity=".52" />
        <path d="M0 520 Q300 380 650 510 T1320 465 Q1620 405 1920 508 V830 H0Z" fill="#303344" />
        {!cemetery && Array.from({ length: 6 }, (_, i) => (
          <g key={i} transform={`translate(${i * 337} ${i % 3 * 34})`}>
            <path d="M-50 485 L125 360 L314 485 V770 H-50Z" fill={i % 2 ? '#403039' : '#30313B'} stroke={ink} strokeWidth={7} />
            <rect x={72} y={530} width={63} height={88} fill={i % 2 ? '#493B3E' : '#96704A'} stroke={ink} strokeWidth={7} />
            <rect x={190} y={625} width={62} height={144} fill="#28242C" stroke={ink} strokeWidth={6} />
          </g>
        ))}
        <path d="M0 781 H1920 V1080 H0Z" fill={cemetery ? '#383634' : '#32323E'} />
        <path d="M0 886 H1920" stroke="#55515B" strokeWidth={5} />
        {cemetery ? Array.from({ length: Math.max(3, beat.roomProps + 2) }, (_, i) => {
          const x = 155 + i * 254;
          return <g key={x} transform={`translate(${x} ${713 + (i % 2) * 26})`}>
            <path d="M0 55 V4 Q35 -44 70 4 V55Z" fill="#6B655F" stroke={ink} strokeWidth={5} />
            <rect x={-12} y={54} width={94} height={12} rx={3} fill="#4D4C4A" />
          </g>;
        }) : beat.roomProps >= 2 ? [327, 1590].map((x) => <g key={x}>
          <rect x={x} y={404} width={12} height={420} fill="#252128" />
          <circle cx={x + 5} cy={408} r={21} fill="#FFD7A0" />
          <ellipse cx={x} cy={826} rx={126} ry={27} fill="#DCA763" opacity=".16" />
        </g>) : null}
      </g>;
    }
    default:
      return <g data-production-set="home">
        <rect width={1920} height={1080} fill={period === 'historic' ? '#39302B' : '#2B2936'} />
        <rect y={750} width={1920} height={330} fill="#372D32" />
        <path d="M0 760H1920M0 871H1920M0 988H1920" stroke="#231F27" strokeWidth={5} />
        <rect x={295} y={235} width={431} height={278} rx={8} fill="#202533" stroke="#14131B" strokeWidth={13} />
        <path d="M316 460 Q407 396 501 454 T707 429 V494H316Z" fill="#414256" />
        <path d="M506 238V508M300 371H720" stroke="#61566A" strokeWidth={9} />
        <rect x={DOOR_X - 34} y={265} width={333} height={580} rx={7} fill={ink} />
        <rect x={DOOR_X - 10} y={286} width={291} height={543} rx={4} fill="#0E121A" />
        <rect x={DOOR_X - 10 + opening * 274} y={286} width={291 - opening * 274} height={543} rx={4} fill="#64473C" stroke="#221922" strokeWidth={7} />
        <circle cx={KNOB_X + opening * 274} cy={KNOB_Y} r={8} fill="#D9AD6E" />
        {beat.roomProps >= 2 ? <g>
          <rect x={330} y={692} width={463} height={23} rx={6} fill="#775746" stroke={ink} strokeWidth={5} />
          <path d="M371 709V852M757 709V852" stroke="#3C2C2A" strokeWidth={23} />
          <rect x={460} y={713} width={184} height={31} rx={4} fill="#312626" stroke={ink} strokeWidth={5} />
          <g transform={`translate(${drawerOpening * 37} ${drawerOpening * 12})`}>
            <rect x={460} y={713} width={184} height={30} rx={4} fill="#6D4C40" stroke={ink} strokeWidth={5} />
            <circle cx={552} cy={728} r={6} fill="#CFA76B" />
          </g>
          <path d="M415 680 Q420 629 452 626 Q483 629 487 680Z" fill="#8E6B59" stroke={ink} strokeWidth={4} />
        </g> : null}
        {beat.roomProps >= 3 ? <g>
          <rect x={1552} y={505} width={238} height={19} fill="#76584F" stroke={ink} strokeWidth={4} />
          <rect x={1572} y={471} width={17} height={34} fill="#7D7C8B" />
          <rect x={1591} y={460} width={14} height={45} fill="#94654F" />
          <path d="M1739 505Q1719 479 1741 460H1771Q1794 477 1775 505Z" fill="#A47E65" />
        </g> : null}
      </g>;
  }
}

export function SupportSurface({ stretcher }: { stretcher: boolean }) {
  return <g data-production-support={stretcher ? 'stretcher' : 'bed'}>
    <rect data-contact-surface="production" x={682} y={SUPPORT_Y} width={450} height={25} rx={7} fill={stretcher ? '#A58B6F' : '#BFBAA4'} stroke={ink} strokeWidth={5} />
    {stretcher ? <path d={`M621 ${SUPPORT_Y + 16}H1194`} stroke="#583F31" strokeWidth={12} strokeLinecap="round" />
      : <path d={`M675 ${SUPPORT_Y - 43}V858M1136 ${SUPPORT_Y - 16}V858`} stroke="#554B56" strokeWidth={12} />}
  </g>;
}
