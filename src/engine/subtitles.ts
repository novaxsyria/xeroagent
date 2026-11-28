/**
 * Shared Per-Episode Configurable Subtitle System.
 *
 * Design contract:
 * - Subtitle cutoff behavior is ALWAYS configured per episode (never hardcoded globally
 *   onto long-form episodes unless explicitly configured).
 * - When `policy.mode === 'windowed'` with `maxDurationSec` (e.g., 30.000s for the
 *   «الرجعة الرابعة» acceptance test), any cue crossing the boundary is cleanly clamped at
 *   `maxDurationSec` and ALL subtitles are hidden for `t >= maxDurationSec` across normal
 *   playback, forward/backward seeking, and replay.
 * - When `policy.mode === 'full'`, subtitles remain active across the entire episode duration.
 */

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
  speaker?: string;
}

export interface SubtitlePolicy {
  mode: 'full' | 'windowed';
  /** Exclusive upper time boundary in seconds when mode === 'windowed' (e.g., 30.000). */
  maxDurationSec?: number;
}

export const DEFAULT_FULL_SUBTITLE_POLICY: SubtitlePolicy = {
  mode: 'full',
};
export const FULL_SUBTITLE_POLICY: SubtitlePolicy = DEFAULT_FULL_SUBTITLE_POLICY;

export const THIRTY_SECOND_CUTOFF_POLICY: SubtitlePolicy = {
  mode: 'windowed',
  maxDurationSec: 30.0,
};

/**
 * Returns the effective list of subtitle cues clamped to the episode's policy.
 * Any cue starting at or after `maxDurationSec` is excluded; any cue crossing
 * `maxDurationSec` has its `end` cleanly clamped to `maxDurationSec`.
 */
export const applySubtitlePolicy = (
  cues: SubtitleCue[],
  policy: SubtitlePolicy = DEFAULT_FULL_SUBTITLE_POLICY,
): SubtitleCue[] => {
  if (policy.mode !== 'windowed' || policy.maxDurationSec === undefined) {
    return cues;
  }
  const limit = Math.max(0, policy.maxDurationSec);
  const clamped: SubtitleCue[] = [];
  for (const cue of cues) {
    if (cue.start >= limit) continue;
    const end = Math.min(cue.end, limit);
    if (end > cue.start) {
      clamped.push({ ...cue, end });
    }
  }
  return clamped;
};

/**
 * Deterministic subtitle resolver safe for playback, bidirectional seeking, and replay.
 * Returns `null` when disabled, outside the configured cutoff window, or between cues.
 */
export const resolveSubtitleAt = (
  cues: SubtitleCue[],
  t: number,
  policy: SubtitlePolicy = DEFAULT_FULL_SUBTITLE_POLICY,
  enabled = true,
): SubtitleCue | null => {
  if (!enabled || !Number.isFinite(t) || t < 0) return null;
  if (policy.mode === 'windowed' && policy.maxDurationSec !== undefined) {
    if (t >= policy.maxDurationSec) return null;
  }
  const activeCues = applySubtitlePolicy(cues, policy);
  for (let i = 0; i < activeCues.length; i++) {
    const cue = activeCues[i];
    if (t >= cue.start && t < cue.end) {
      return cue;
    }
  }
  return null;
};
