import React from 'react';
import { AmberDefs } from '../engine/light';
import { SubtitlePolicy } from '../engine/subtitles';
import {
  getRewindShotAt,
  getRewindSubtitleAt,
  renderRewindScene,
  REWIND_DEFAULT_SUBTITLE_POLICY,
} from './rewindEpisode';
import { renderShotPart1 } from './shotsPart1';
import { renderShotPart2 } from './shotsPart2';
import {
  DEFAULT_EPISODE_SUBTITLE_POLICY,
  getShotAt,
  getSubtitleAt,
} from './timelineData';
import { renderWwiShotPart1 } from './wwiShotsPart1';
import { renderWwiShotPart2 } from './wwiShotsPart2';
import {
  getWwiShotAt,
  getWwiSubtitleAt,
  WWI_DEFAULT_SUBTITLE_POLICY,
} from './wwiTimelineData';

export type EpisodeId = 'fourth-return' | 'wwi-homecoming' | 'rewind';

export interface EpisodeStageProps {
  t: number;
  episodeId?: EpisodeId;
  showSubtitles?: boolean;
  subtitlePolicy?: SubtitlePolicy;
  className?: string;
  w22PatientOffset?: number;
}

/**
 * 1920x1080 Shared AmberFrame A6 Amber Noir SVG Animation Renderer.
 * Drives «الرجعة الرابعة», «الحرب العالمية الأولى | رجعت للبيت… ولقيت العالم تغيّر»,
 * and reference episode «Rewind» as a pure function of time `t`.
 */
export const EpisodeStage: React.FC<EpisodeStageProps> = ({
  t,
  episodeId = 'fourth-return',
  showSubtitles = true,
  subtitlePolicy,
  className = 'w-full h-full block',
  w22PatientOffset = 0,
}) => {
  const isRewind = episodeId === 'rewind';
  const isWwi = episodeId === 'wwi-homecoming';
  const effectivePolicy =
    subtitlePolicy ??
    (isRewind
      ? REWIND_DEFAULT_SUBTITLE_POLICY
      : isWwi
        ? WWI_DEFAULT_SUBTITLE_POLICY
        : DEFAULT_EPISODE_SUBTITLE_POLICY);

  const shot = isRewind ? getRewindShotAt(t) : isWwi ? getWwiShotAt(t) : getShotAt(t);
  const lt = Math.max(0, t - shot.start);
  const sub = showSubtitles
    ? isRewind
      ? getRewindSubtitleAt(t, effectivePolicy)
      : isWwi
        ? getWwiSubtitleAt(t, effectivePolicy)
        : getSubtitleAt(t, effectivePolicy)
    : null;

  const scene = isRewind
    ? renderRewindScene(t)
    : isWwi
      ? renderWwiShotPart1(shot.id, t, lt) ?? renderWwiShotPart2(shot.id, t, lt, w22PatientOffset)
      : renderShotPart1(shot.id, t, lt) ?? renderShotPart2(shot.id, t, lt);

  const epTitle = isRewind
    ? 'Rewind'
    : isWwi
      ? 'الحرب العالمية الأولى'
      : 'الرجعة الرابعة';

  return (
    <div className="relative w-full aspect-video bg-[#08070D] overflow-hidden select-none">
      <svg
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid meet"
        className={className}
        aria-label={`${epTitle} — ${shot.id}: ${shot.title}`}
      >
        <AmberDefs />
        <rect x={0} y={0} width={1920} height={1080} fill="#0B0912" />
        {scene}
        {/* Subtle A6 Amber Noir vignette framing */}
        <rect x={0} y={0} width={1920} height={1080} fill="url(#afVig)" pointerEvents="none" />
      </svg>

      {/* Timed Subtitles in cinema safe zone (RTL for Arabic, LTR for English reference episode) */}
      {sub ? (
        <div
          dir={isRewind ? 'ltr' : 'rtl'}
          className="pointer-events-none absolute inset-x-0 bottom-[5.5%] flex justify-center px-6"
        >
          <div className="max-w-[82%] rounded-md bg-black/75 px-5 py-2 text-center shadow-lg backdrop-blur-[2px]">
            <p
              className={`${
                isRewind ? '' : 'font-ar'
              } text-[clamp(0.85rem,1.65vw,1.35rem)] font-semibold leading-relaxed text-[#F7F1E6]`}
            >
              {sub.text}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
};
