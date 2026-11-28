import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Maximize2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AmberSoundEngine,
  FOURTH_RETURN_AUDIO_CONFIG,
  REWIND_AUDIO_CONFIG,
  SoundtrackMode,
  WWI_AUDIO_CONFIG,
} from './audio/soundEngine';
import { CastSheet } from './components/CastSheet';
import { ExportStudioModal } from './components/ExportStudioModal';
import { XeroAgentPanel } from './components/XeroAgentPanel';
import { XeroProductionPanel } from './components/XeroProductionPanel';
import { loadW22Session } from './agent/w22Session';
import { FPS } from './engine/anim';
import {
  FULL_SUBTITLE_POLICY,
  SubtitlePolicy,
  THIRTY_SECOND_CUTOFF_POLICY,
} from './engine/subtitles';
import { EpisodeId, EpisodeStage } from './episode/EpisodeStage';
import {
  getRewindShotAt,
  REWIND_ACTS,
  REWIND_BOOKMARKS,
  REWIND_DEFAULT_SUBTITLE_POLICY,
  REWIND_DURATION,
  REWIND_SHOTS,
  REWIND_VOICE_URL,
} from './episode/rewindEpisode';
import {
  ACTS,
  DEFAULT_EPISODE_SUBTITLE_POLICY,
  EPISODE_DURATION,
  getShotAt,
  SHOTS,
  VERIFICATION_BOOKMARKS,
  VOICEOVER_ORIGINAL_URL,
  VOICEOVER_VOICED_URL,
} from './episode/timelineData';
import {
  getWwiShotAt,
  WWI_ACTS,
  WWI_BOOKMARKS,
  WWI_DEFAULT_SUBTITLE_POLICY,
  WWI_DURATION,
  WWI_HISTORICAL_SOURCES,
  WWI_SFX_CUES,
  WWI_SHOTS,
  WWI_VOICEOVER_URL,
} from './episode/wwiTimelineData';

type WorkspaceView = 'player' | 'storyboard' | 'cast' | 'agent' | 'production';
type VoiceTrackMode = 'voiced' | 'original';

const formatTimecode = (sec: number, maxDur: number): string => {
  const s = Math.max(0, Math.min(maxDur, sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
};

declare global {
  interface Window {
    __AMBERFRAME_EXPORT_READY__?: boolean;
    __AMBERFRAME_SET_FRAME__?: (t: number) => Promise<number>;
  }
}

/**
 * Dedicated zero-chrome 1920x1080 native vector render stage used exclusively
 * by the local FFmpeg frame-by-frame export pipeline (`/?exportFrame=1&...`).
 */
const ExportFrameStage: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const rawEp = params.get('episode');
  const ep: EpisodeId =
    rawEp === 'rewind'
      ? 'rewind'
      : rawEp === 'wwi-homecoming'
        ? 'wwi-homecoming'
        : 'fourth-return';
  const showSubs = params.get('subs') !== '0';
  const subPolicy: SubtitlePolicy = useMemo(
    () => ({
      mode: params.get('subMode') === 'windowed' ? 'windowed' : 'full',
      maxDurationSec: Number(params.get('subMax')) || 30,
    }),
    [params],
  );
  const [frameTime, setFrameTime] = useState<number>(() => Number(params.get('t')) || 0);

  useEffect(() => {
    window.__AMBERFRAME_SET_FRAME__ = (nextT: number) =>
      new Promise<number>((resolve) => {
        setFrameTime(nextT);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve(nextT));
        });
      });
    window.__AMBERFRAME_EXPORT_READY__ = true;
    return () => {
      window.__AMBERFRAME_EXPORT_READY__ = false;
      delete window.__AMBERFRAME_SET_FRAME__;
    };
  }, []);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-[#09090D]">
      <EpisodeStage
        t={frameTime}
        episodeId={ep}
        showSubtitles={showSubs}
        subtitlePolicy={subPolicy}
      />
    </div>
  );
};

export default function App() {
  const isExportFrameMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('exportFrame') === '1';

  if (isExportFrameMode) {
    return <ExportFrameStage />;
  }

  return <AmberFrameStudio />;
}

function AmberFrameStudio() {
  const [episodeId, setEpisodeId] = useState<EpisodeId>('wwi-homecoming');
  const [view, setView] = useState<WorkspaceView>('player');
  const [xeroSession, setXeroSession] = useState(loadW22Session);
  const localAgent = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [subtitlePolicies, setSubtitlePolicies] = useState<Record<EpisodeId, SubtitlePolicy>>({
    'fourth-return': DEFAULT_EPISODE_SUBTITLE_POLICY,
    'wwi-homecoming': WWI_DEFAULT_SUBTITLE_POLICY,
    rewind: REWIND_DEFAULT_SUBTITLE_POLICY,
  });
  const [voiceMode, setVoiceMode] = useState<VoiceTrackMode>('voiced');
  const [soundtrackMode, setSoundtrackMode] = useState<SoundtrackMode>('calm-cinematic');
  const [voVolume, setVoVolume] = useState(1.0);
  const [sfxVolume, setSfxVolume] = useState(0.14); // 14% default
  const [musicVolume, setMusicVolume] = useState(0.14); // 14% default
  const [muted, setMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const soundRef = useRef<AmberSoundEngine | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const isRewind = episodeId === 'rewind';
  const isWwi = episodeId === 'wwi-homecoming';
  const duration = isRewind ? REWIND_DURATION : isWwi ? WWI_DURATION : EPISODE_DURATION;
  const activeActs = isRewind ? REWIND_ACTS : isWwi ? WWI_ACTS : ACTS;
  const activeShots = isRewind ? REWIND_SHOTS : isWwi ? WWI_SHOTS : SHOTS;
  const activeBookmarks = isRewind ? REWIND_BOOKMARKS : isWwi ? WWI_BOOKMARKS : VERIFICATION_BOOKMARKS;
  const activeSubtitlePolicy = subtitlePolicies[episodeId];
  const activeVoiceUrl = isRewind
    ? REWIND_VOICE_URL
    : isWwi
      ? WWI_VOICEOVER_URL
      : voiceMode === 'voiced'
        ? VOICEOVER_VOICED_URL
        : VOICEOVER_ORIGINAL_URL;

  // Initialize shared sound engine once (synced to initial episode config)
  useEffect(() => {
    const engine = new AmberSoundEngine();
    engine.setEpisodeConfig(WWI_AUDIO_CONFIG);
    soundRef.current = engine;
    return () => {
      engine.dispose();
      soundRef.current = null;
    };
  }, []);

  // Sync audio volumes & soundtrack mode across VO, SFX, Music
  useEffect(() => {
    const effVo = muted ? 0 : voVolume;
    const effSfx = muted ? 0 : sfxVolume;
    const effMusic = muted ? 0 : musicVolume;
    if (audioRef.current) {
      audioRef.current.volume = effVo;
    }
    soundRef.current?.setVolumes(effSfx, effMusic, effVo);
  }, [voVolume, sfxVolume, musicVolume, muted]);

  useEffect(() => {
    soundRef.current?.setSoundtrackMode(isWwi ? 'calm-cinematic' : soundtrackMode);
  }, [soundtrackMode, isWwi]);

  // Switch active episode cleanly
  const handleEpisodeSwitch = useCallback((nextId: EpisodeId) => {
    if (nextId === episodeId) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setEpisodeId(nextId);
    soundRef.current?.setEpisodeConfig(
      nextId === 'rewind'
        ? REWIND_AUDIO_CONFIG
        : nextId === 'wwi-homecoming'
          ? WWI_AUDIO_CONFIG
          : FOURTH_RETURN_AUDIO_CONFIG,
    );
  }, [episodeId]);

  // Instant Original <-> Processed Voice Track A/B comparison (fourth-return only)
  const toggleVoiceMode = useCallback(() => {
    if (episodeId !== 'fourth-return') return;
    const el = audioRef.current;
    const prevTime = el ? el.currentTime : currentTime;
    const wasPlaying = isPlaying;
    const nextMode: VoiceTrackMode = voiceMode === 'voiced' ? 'original' : 'voiced';
    setVoiceMode(nextMode);
    if (!el) return;

    const nextUrl = nextMode === 'voiced' ? VOICEOVER_VOICED_URL : VOICEOVER_ORIGINAL_URL;
    const restore = () => {
      el.currentTime = prevTime;
      if (wasPlaying) {
        void el.play().catch(() => undefined);
      }
      el.removeEventListener('loadedmetadata', restore);
    };
    el.addEventListener('loadedmetadata', restore);
    el.src = nextUrl;
    el.load();
  }, [episodeId, currentTime, isPlaying, voiceMode]);

  // Toggle per-episode subtitle window policy (never globally forced across episodes)
  const toggleSubtitlePolicy = useCallback(() => {
    setSubtitlePolicies((prev) => ({
      ...prev,
      [episodeId]:
        prev[episodeId].mode === 'windowed' ? FULL_SUBTITLE_POLICY : THIRTY_SECOND_CUTOFF_POLICY,
    }));
  }, [episodeId]);

  // Frame-accurate animation loop anchored strictly to the voiceover <audio> element
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }
    const tick = () => {
      const el = audioRef.current;
      if (el) {
        const t = el.currentTime;
        setCurrentTime(t);
        soundRef.current?.tick(t);
        if (el.ended || t >= duration) {
          setIsPlaying(false);
          soundRef.current?.onPause();
          return;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, duration]);

  const seekTo = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(duration, timeSec));
      setCurrentTime(clamped);
      if (audioRef.current) {
        audioRef.current.currentTime = clamped;
      }
      soundRef.current?.resetSeek(clamped);
    },
    [duration],
  );

  const togglePlay = useCallback(async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      soundRef.current?.onPause();
    } else {
      if (el.currentTime >= duration - 0.1) {
        el.currentTime = 0;
        setCurrentTime(0);
      }
      try {
        await el.play();
        setIsPlaying(true);
        soundRef.current?.onPlay(el.currentTime, el);
      } catch {
        // Ignore autoplay block if triggered programmatically without gesture
      }
    }
  }, [isPlaying, duration]);

  const stepFrame = useCallback(
    (deltaFrames: number) => {
      if (isPlaying && audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
        soundRef.current?.onPause();
      }
      seekTo(currentTime + deltaFrames / FPS);
    },
    [currentTime, isPlaying, seekTo],
  );

  const currentShot = useMemo(
    () => (isRewind ? getRewindShotAt(currentTime) : isWwi ? getWwiShotAt(currentTime) : getShotAt(currentTime)),
    [isRewind, isWwi, currentTime],
  );
  const currentShotIdx = useMemo(
    () => activeShots.findIndex((s) => s.id === currentShot.id),
    [activeShots, currentShot],
  );

  const jumpShot = useCallback(
    (delta: number) => {
      const nextIdx = Math.max(0, Math.min(activeShots.length - 1, currentShotIdx + delta));
      seekTo(activeShots[nextIdx].start + 0.02);
    },
    [activeShots, currentShotIdx, seekTo],
  );

  // Keyboard shortcuts for cinema review
  useEffect(() => {
    if (view !== 'player') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 2);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 2);
      } else if (e.key === '.') {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key === ',') {
        e.preventDefault();
        stepFrame(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, togglePlay, seekTo, stepFrame, currentTime]);

  const handleFullscreen = () => {
    if (!stageWrapRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void stageWrapRef.current.requestFullscreen();
    }
  };

  const frameNum = Math.floor(currentTime * FPS);
  const totalFrames = Math.floor(duration * FPS);

  return (
    <div className="min-h-screen bg-[#09090D] text-[#F4EFE6]">
      {/* Master Voiceover Audio Element (Single Source of Truth) */}
      <audio
        ref={audioRef}
        src={activeVoiceUrl}
        preload="auto"
        onEnded={() => {
          setIsPlaying(false);
          soundRef.current?.onPause();
        }}
      />

      {/* Top Bar: Brand, Workspace Views, Primary Action */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090D]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setView('player')}
            className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-[#F4EFE6] hover:text-amber-400 transition-colors"
          >
            AmberFrame
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['player', 'Preview Player'],
                ['storyboard', 'Storyboard'],
                ['cast', 'Cast & Rig Tester'],
                ...(localAgent ? [['production', 'Xero Studio'], ['agent', 'Xero Agent']] : []),
              ] as [WorkspaceView, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'agent' || id === 'production') {
                    audioRef.current?.pause();
                    setIsPlaying(false);
                    soundRef.current?.onPause();
                  }
                  setView(id);
                }}
                className={`shrink-0 whitespace-nowrap pb-0.5 transition-colors ${
                  view === id
                    ? 'border-b-2 border-amber-500 text-[#F4EFE6]'
                    : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (isPlaying && audioRef.current) {
                  audioRef.current.pause();
                  setIsPlaying(false);
                  soundRef.current?.onPause();
                }
                setExportModalOpen(true);
              }}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-amber-500/45 bg-amber-500/12 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/22 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Video</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (view !== 'player') setView('player');
                void togglePlay();
              }}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#0B090F] hover:bg-amber-400 transition-colors"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play Live Preview'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* VIEW 1: LIVE PREVIEW PLAYER */}
      {view === 'player' ? (
        <main className="mx-auto max-w-[1380px] px-4 py-5 sm:px-6">
          {/* Episode Switcher + Shot Metadata Row */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Episode Switcher for Cross-Episode Engine QA */}
              <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#12101A] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleEpisodeSwitch('wwi-homecoming')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    isWwi
                      ? 'bg-amber-500 text-[#09090D]'
                      : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  <span className="font-ar font-bold">الحرب العالمية الأولى</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEpisodeSwitch('fourth-return')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    episodeId === 'fourth-return'
                      ? 'bg-amber-500 text-[#09090D]'
                      : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  <span className="font-ar font-bold">الرجعة الرابعة</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleEpisodeSwitch('rewind')}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    isRewind
                      ? 'bg-amber-500 text-[#09090D]'
                      : 'text-[#9D93A8] hover:text-[#F4EFE6]'
                  }`}
                >
                  Rewind (Ref)
                </button>
              </div>

              <span className="font-mono-tab text-xs text-amber-400">
                {currentShot.id} · {currentShot.size} · {currentShot.loopLabel}
              </span>
            </div>

            <p className="text-xs text-[#9D93A8] truncate max-w-xl">
              {currentShot.title} — {currentShot.note}
            </p>
          </div>

          {/* 16:9 Cinema Stage */}
          <div
            ref={stageWrapRef}
            className="group relative overflow-hidden rounded-xl border border-white/10 bg-black shadow-2xl"
          >
            <div onClick={() => void togglePlay()} className="cursor-pointer">
              <EpisodeStage
                t={currentTime}
                episodeId={episodeId}
                showSubtitles={showSubtitles}
                w22PatientOffset={localAgent ? xeroSession.offset : 0}
                subtitlePolicy={activeSubtitlePolicy}
              />
            </div>

            {!isPlaying && currentTime < 0.05 ? (
              <button
                type="button"
                onClick={() => void togglePlay()}
                aria-label={`Play ${isRewind ? 'Rewind' : isWwi ? 'الحرب العالمية الأولى' : 'الرجعة الرابعة'} with sound`}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 transition-opacity hover:bg-black/25"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500 text-[#09090D] shadow-xl transition-transform hover:scale-105">
                  <Play className="ml-0.5 h-7 w-7 fill-current" />
                </span>
                <span className="mt-3 px-4 text-center text-sm font-medium text-[#F4EFE6]">
                  {isRewind
                    ? 'Watch Reference Episode «Rewind» on Shared Engine'
                    : isWwi
                      ? 'شاهد «الحرب العالمية الأولى | رجعت للبيت… ولقيت العالم تغيّر» — تعليق صوتي كامل مع موسيقى تاريخية هادئة (14%) ومؤثرات (14%)'
                      : 'Watch «الرجعة الرابعة» with Voiceover, SFX (14%) & Calm Cinematic Score (14%)'}
                </span>
              </button>
            ) : null}
          </div>

          {/* Transport, Timeline Scrub & Stem Mixer */}
          <div className="mt-4 rounded-xl border border-white/10 bg-[#111018] p-4">
            <div className="relative mb-3">
              <div className="mb-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                {activeActs.map((act, idx) => {
                  const nextStart =
                    idx < activeActs.length - 1 ? activeActs[idx + 1].start : duration;
                  const pct = ((nextStart - act.start) / duration) * 100;
                  return (
                    <div
                      key={act.id}
                      style={{ width: `${pct}%`, backgroundColor: act.color }}
                      className="h-full opacity-55 border-r border-[#09090D]"
                      title={`${act.label} (${formatTimecode(act.start, duration)})`}
                    />
                  );
                })}
              </div>
              <input
                type="range"
                min={0}
                max={duration}
                step={1 / FPS}
                value={currentTime}
                onChange={(e) => seekTo(parseFloat(e.target.value))}
                aria-label="Episode Timeline Scrubber"
                className="amber-slider w-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Left: Play, Shot & Frame Steppers, Timecode */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500 text-[#09090D] hover:bg-amber-400 transition-colors"
                  title="Play / Pause (Space)"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => jumpShot(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title="Previous Shot"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepFrame(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title="Step Back 1 Frame (,)"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepFrame(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title="Step Forward 1 Frame (.)"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpShot(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title="Next Shot"
                >
                  <SkipForward className="h-4 w-4" />
                </button>

                <div className="ml-2 flex items-center gap-2 font-mono-tab text-xs text-[#D8D0E0]">
                  <span className="text-[#F4EFE6] font-semibold">
                    {formatTimecode(currentTime, duration)}
                  </span>
                  <span className="text-[#6F677D]">/</span>
                  <span className="text-[#9D93A8]">{formatTimecode(duration, duration)}</span>
                  <span className="hidden sm:inline text-[#6F677D]">·</span>
                  <span className="hidden sm:inline text-[#8C8298]">
                    F {String(frameNum).padStart(5, '0')}/{totalFrames}
                  </span>
                </div>
              </div>

              {/* Right: Audio Mixer, Voice A/B Toggle, Subtitles & Per-Episode Window Policy */}
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title={muted ? 'Unmute' : 'Mute'}
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-red-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>

                <label className="flex items-center gap-1.5 text-[#ABA2B8]">
                  <span>VO</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={voVolume}
                    onChange={(e) => setVoVolume(parseFloat(e.target.value))}
                    className="amber-slider w-14"
                  />
                  <span className="font-mono-tab w-8 text-right text-[#F4EFE6]">
                    {Math.round(voVolume * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-1.5 text-[#ABA2B8]">
                  <span>SFX</span>
                  <input
                    type="range"
                    min={0}
                    max={0.5}
                    step={0.01}
                    value={sfxVolume}
                    onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
                    className="amber-slider w-14"
                  />
                  <span className="font-mono-tab w-8 text-right text-amber-400">
                    {Math.round(sfxVolume * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-1.5 text-[#ABA2B8]">
                  <span>Music</span>
                  <input
                    type="range"
                    min={0}
                    max={0.5}
                    step={0.01}
                    value={musicVolume}
                    onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                    className="amber-slider w-14"
                  />
                  <span className="font-mono-tab w-8 text-right text-amber-400">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </label>

                {/* Instant Calm Cinematic vs Legacy Noir Soundtrack A/B Comparison Toggle (fourth-return only) */}
                {episodeId === 'fourth-return' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSoundtrackMode((m) =>
                        m === 'calm-cinematic' ? 'legacy-noir' : 'calm-cinematic',
                      )
                    }
                    title="Instant A/B soundtrack comparison: Calm Cinematic ambient score (default) vs previous Legacy Noir synth"
                    className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      soundtrackMode === 'calm-cinematic'
                        ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-300'
                        : 'border-amber-400/45 bg-amber-500/12 text-amber-300'
                    }`}
                  >
                    <Music2 className="h-3.5 w-3.5" />
                    <span>{soundtrackMode === 'calm-cinematic' ? 'Calm Score' : 'Legacy Noir'}</span>
                  </button>
                ) : null}

                {/* Instant Original vs Processed Voice A/B Toggle (fourth-return only) */}
                {episodeId === 'fourth-return' ? (
                  <button
                    type="button"
                    onClick={toggleVoiceMode}
                    title="Compare original master recording vs speaker-processed character dialogue (narrator untouched)"
                    className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      voiceMode === 'voiced'
                        ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                        : 'border-white/15 bg-white/5 text-[#D8D0E0]'
                    }`}
                  >
                    <AudioLines className="h-3.5 w-3.5" />
                    <span>{voiceMode === 'voiced' ? 'Cast Voices' : 'Original VO'}</span>
                  </button>
                ) : null}

                {/* Subtitles Visibility + Per-Episode Policy Selector */}
                <div className="inline-flex h-9 items-center overflow-hidden rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setShowSubtitles((s) => !s)}
                    className={`flex h-full items-center gap-1.5 px-2.5 text-xs font-medium transition-colors ${
                      showSubtitles
                        ? 'bg-amber-500/18 text-amber-300'
                        : 'bg-white/5 text-[#9D93A8] hover:text-[#F4EFE6]'
                    }`}
                  >
                    <Subtitles className="h-3.5 w-3.5" />
                    <span>{isRewind ? 'Subtitles' : 'AR Subs'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleSubtitlePolicy}
                    title="Per-episode subtitle window policy (never applied globally)"
                    className="h-full border-l border-white/10 bg-[#181624] px-2 font-mono-tab text-[11px] text-[#ABA2B8] hover:text-[#F4EFE6]"
                  >
                    {activeSubtitlePolicy.mode === 'windowed'
                      ? `0–${activeSubtitlePolicy.maxDurationSec}s`
                      : 'Full'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#D8D0E0] hover:bg-white/10"
                  title="Fullscreen"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Key Story Beats & Verification Jump Strip */}
          <section className="mt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#9D93A8]">
                {isRewind
                  ? 'Rewind Reference Checkpoints'
                  : 'Key Story Beats & Verification Checkpoints'}
              </h2>
              <span className="font-mono-tab text-xs text-[#736A80]">
                {activeShots.length} Shots · {formatTimecode(duration, duration)} Master Timeline
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {activeBookmarks.map((bm) => {
                const active =
                  Math.abs(currentTime - bm.time) < 1.2 ||
                  (currentTime >= bm.time && currentTime < bm.time + 2.5);
                return (
                  <button
                    key={bm.label}
                    type="button"
                    onClick={() => seekTo(bm.time)}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/12 text-[#F4EFE6]'
                        : 'border-white/8 bg-[#111018] text-[#ABA2B8] hover:border-white/20 hover:text-[#F4EFE6]'
                    }`}
                  >
                    <span className="w-full truncate text-xs font-medium">{bm.label}</span>
                    <span className="mt-0.5 font-mono-tab text-[11px] text-amber-400/90">
                      {formatTimecode(bm.time, duration)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </main>
      ) : null}

      {/* VIEW 2: FULL STORYBOARD GRID (SUPPORTS ACTIVE EPISODE) */}
      {view === 'storyboard' ? (
        <section className="mx-auto max-w-[1440px] px-6 py-8">
          <div className="mb-6 flex flex-col gap-2 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-amber-400">
                {isRewind
                  ? `Rewind Reference · ${activeShots.length} Edit Segments`
                  : isWwi
                    ? `الحرب العالمية الأولى · ${activeShots.length}-Shot Board · 8 Acts · 07:04`
                    : `الرجعة الرابعة · ${activeShots.length}-Shot Board`}
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#F4EFE6]">
                Episode Storyboard
              </h2>
            </div>
            <p className="text-xs text-[#9D93A8]">
              Click any shot card to jump directly to its exact timestamp in the live preview player.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {activeShots.map((shot) => {
              const keyTime = shot.start + Math.min(1.6, (shot.end - shot.start) * 0.55);
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => {
                    seekTo(shot.start + 0.05);
                    setView('player');
                  }}
                  className="group overflow-hidden rounded-xl border border-white/10 bg-[#12101A] text-left transition-colors hover:border-amber-500/50"
                >
                  <div className="pointer-events-none">
                    <EpisodeStage
                      t={keyTime}
                      episodeId={episodeId}
                      showSubtitles={false}
                    />
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tab font-semibold text-amber-400">
                        {shot.id} · {shot.size}
                      </span>
                      <span className="font-mono-tab text-[#8C8298]">
                        {formatTimecode(shot.start, duration)} –{' '}
                        {formatTimecode(shot.end, duration)}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-[#F4EFE6] group-hover:text-amber-300 transition-colors">
                      {shot.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#9D93A8]">{shot.note}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* WWI Production Summary, Historical Sources & Key SFX Timing Reference */}
          {isWwi ? (
            <div className="mt-10 border-t border-white/10 pt-8">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <p className="text-xs font-medium text-amber-400">
                    Historical Drama Dossier · 1914–1939
                  </p>
                  <h3 className="mt-1 font-ar text-lg font-semibold text-[#F4EFE6]">
                    ملخّص الإنتاج والمصادر التاريخية
                  </h3>
                  <p className="mt-2 font-ar text-xs leading-relaxed text-[#ABA2B8]" dir="rtl">
                    دراما تاريخية بشخصيات خيالية («يوسف»، «مريم»، «الأم»، «سالم»، «الخبّاز»، «الطبيب») مبنية على أحداث وتواريخ حقيقية بين بيروت 1914، جبهة سيناء وغزة 1915–1917، والمجاعة الكبرى في جبل لبنان وبيروت. لوحة الألوان تنتقل تدريجياً من العنبر الدافئ (1914) إلى الرمادي/البني الباهت بعد الحرب (1918–1939) مع ثبات تخطيط بيت بيروت والمطبعة.
                  </p>
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9D93A8]">
                      Historical Reference Sources
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#CFC7DC]">
                      {WWI_HISTORICAL_SOURCES.map((src) => (
                        <li key={src.topic} className="flex items-start justify-between gap-3 border-b border-white/5 pb-1.5">
                          <span className="text-[#F4EFE6]">{src.topic}</span>
                          <span className="shrink-0 text-right text-[11px] text-[#8E849C]">{src.source}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-amber-400">
                        Calm Historical Sound Design · 14% SFX / 14% Music
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-[#F4EFE6]">
                        Key SFX &amp; Silence Cue Sheet ({WWI_SFX_CUES.length} Timed Cues)
                      </h3>
                    </div>
                    <span className="font-mono-tab text-[11px] text-[#8E849C]">
                      Silence: 00:04.8–13.0 · 03:58.5–04:08.0 · 05:28.0–05:50.2
                    </span>
                  </div>
                  <div className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-white/10 bg-[#111018]">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#171420] text-[11px] text-[#9D93A8]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Time</th>
                          <th className="px-3 py-2 font-medium">Cue ID</th>
                          <th className="px-3 py-2 font-medium">Clip</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {WWI_SFX_CUES.map((cue) => (
                          <tr
                            key={cue.id}
                            onClick={() => {
                              seekTo(Math.max(0, cue.at - 0.25));
                              setView('player');
                            }}
                            className="cursor-pointer hover:bg-white/5 transition-colors"
                          >
                            <td className="px-3 py-1.5 font-mono-tab text-amber-400">
                              {formatTimecode(cue.at, duration)}
                            </td>
                            <td className="px-3 py-1.5 font-mono-tab text-[#ABA2B8]">{cue.id}</td>
                            <td className="px-3 py-1.5 text-[#E5DADF]">
                              {cue.clip.replace(/-[a-f0-9]+\.mp3$/i, '').replace(/[_-]+/g, ' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* VIEW 3: CAST CONTINUITY & RIG POSE TESTER */}
      {view === 'cast' ? <CastSheet /> : null}

      {localAgent && view === 'production' ? <XeroProductionPanel /> : null}
      {localAgent && view === 'agent' ? <XeroAgentPanel session={xeroSession} onChange={setXeroSession} /> : null}

      {/* DEDICATED LOCAL NVIDIA GPU EXPORT STUDIO MODAL (SEPARATE FROM LIVE PREVIEW) */}
      <ExportStudioModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        initialEpisodeId={episodeId}
        initialVoiceMode={voiceMode}
        initialShowSubtitles={showSubtitles}
        initialSubtitlePolicy={activeSubtitlePolicy}
        initialVoVolume={voVolume}
        initialSfxVolume={sfxVolume}
        initialMusicVolume={musicVolume}
        initialSoundtrackMode={soundtrackMode}
      />
    </div>
  );
}
