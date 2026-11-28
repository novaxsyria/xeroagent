import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Gauge,
  HardDrive,
  Laptop,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Terminal,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { SubtitlePolicy } from '../engine/subtitles';
import { EpisodeId } from '../episode/EpisodeStage';
import {
  buildDefaultFilename,
  CpuPreset,
  DEFAULT_CUSTOM_EXPORT_OPTIONS,
  EPISODE_EXPORT_REGISTRY,
  EpisodeExportManifest,
  estimateExportMetrics,
  EXPORT_RESOLUTIONS,
  ExportEncoder,
  ExportJobStatus,
  ExportQualityPreset,
  ExportResolution,
  ExportSettings,
  ExportVoiceMode,
  HardwareCapabilities,
  LOCAL_WINDOWS_WORKER_URL,
  MultipassMode,
  NvencPreset,
  PreflightReport,
} from '../export/exportTypes';

interface ExportStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialEpisodeId: EpisodeId;
  initialVoiceMode: ExportVoiceMode;
  initialShowSubtitles: boolean;
  initialSubtitlePolicy: SubtitlePolicy;
  initialVoVolume: number;
  initialSfxVolume: number;
  initialMusicVolume: number;
  initialSoundtrackMode?: 'calm-cinematic' | 'legacy-noir';
}

const formatDurationClock = (sec: number): string => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const formatFileBytes = (bytes: number): string => {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const TOKEN_STORAGE_KEY = 'amberframe_local_worker_token';

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  open,
  onClose,
  initialEpisodeId,
  initialVoiceMode,
  initialShowSubtitles,
  initialSubtitlePolicy,
  initialVoVolume,
  initialSfxVolume,
  initialMusicVolume,
  initialSoundtrackMode = 'calm-cinematic',
}) => {
  const [studioCaps, setStudioCaps] = useState<HardwareCapabilities | null>(null);
  const [workerCaps, setWorkerCaps] = useState<HardwareCapabilities | null>(null);
  const [workerUrl, setWorkerUrl] = useState<string>(LOCAL_WINDOWS_WORKER_URL);
  const [pairingToken, setPairingToken] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [workerConnecting, setWorkerConnecting] = useState(false);
  const [workerConnectError, setWorkerConnectError] = useState<string | null>(null);

  const [capsLoading, setCapsLoading] = useState(false);
  const [capsError, setCapsError] = useState<string | null>(null);

  const [episodeId, setEpisodeId] = useState<EpisodeId>(initialEpisodeId);
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState<number>(EPISODE_EXPORT_REGISTRY[initialEpisodeId].nativeFps);
  const [qualityPreset, setQualityPreset] = useState<ExportQualityPreset>('youtube-ultra');
  const [encoder, setEncoder] = useState<ExportEncoder>('nvenc');
  const [outputDir, setOutputDir] = useState<string>('');
  const [filename, setFilename] = useState<string>(
    buildDefaultFilename(initialEpisodeId, '1080p', 'youtube-ultra'),
  );
  const [filenameEdited, setFilenameEdited] = useState(false);

  const [voiceMode, setVoiceMode] = useState<ExportVoiceMode>(initialVoiceMode);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(initialShowSubtitles);
  const [subtitlePolicy, setSubtitlePolicy] = useState<SubtitlePolicy>(initialSubtitlePolicy);
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_EXPORT_OPTIONS);

  const [preflight, setPreflight] = useState<PreflightReport | null>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState<string | null>(null);
  const [fallbackAck, setFallbackAck] = useState(false);
  const [showCmdPreview, setShowCmdPreview] = useState(false);

  const [job, setJob] = useState<ExportJobStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [folderNote, setFolderNote] = useState<string | null>(null);
  const [downloadingFile, setDownloadingFile] = useState<'worker' | 'launcher' | 'pack' | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [stagingStatus, setStagingStatus] = useState<string | null>(null);

  const pollRef = useRef<number | null>(null);
  const verifiedManifestRef = useRef<EpisodeExportManifest | null>(null);
  const isJobActive = Boolean(
    job &&
      (job.state === 'queued' ||
        job.state === 'preparing-audio' ||
        job.state === 'rendering' ||
        job.state === 'validating'),
  );

  // Determine active local PC target (either Studio running locally on Windows OR connected Local Windows Worker)
  const isLocalDirectHost = Boolean(studioCaps && !studioCaps.cloudRenderBlocked);
  const isConnectedToLocalWorker = Boolean(workerCaps && !workerCaps.cloudRenderBlocked);
  const activeCaps = isConnectedToLocalWorker ? workerCaps : studioCaps;
  const localPcReady = isLocalDirectHost || isConnectedToLocalWorker;

  const targetBaseUrl = isConnectedToLocalWorker ? workerUrl.replace(/\/+$/, '') : '';
  const buildTargetHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const h: Record<string, string> = {};
      if (includeJson) h['Content-Type'] = 'application/json';
      if (isConnectedToLocalWorker && pairingToken.trim()) {
        h['X-AmberFrame-Token'] = pairingToken.trim().toUpperCase();
      }
      return h;
    },
    [isConnectedToLocalWorker, pairingToken],
  );

  // Sync studio preview settings whenever modal opens
  useEffect(() => {
    if (!open || isJobActive) return;
    setEpisodeId(initialEpisodeId);
    setFps(EPISODE_EXPORT_REGISTRY[initialEpisodeId].nativeFps);
    setVoiceMode(initialVoiceMode);
    setShowSubtitles(initialShowSubtitles);
    setSubtitlePolicy(initialSubtitlePolicy);
    setFilename(buildDefaultFilename(initialEpisodeId, resolution, qualityPreset));
    setFilenameEdited(false);
    setPreflight(null);
    setPreflightError(null);
    setFallbackAck(false);
    setActionError(null);
    setFolderNote(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!filenameEdited) {
      setFilename(buildDefaultFilename(episodeId, resolution, qualityPreset));
    }
  }, [episodeId, resolution, qualityPreset, filenameEdited]);

  const isInsidePreviewIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const probeLocalWorker = useCallback(
    async (silent = false) => {
      const cleanUrl = workerUrl.replace(/\/+$/, '');
      const candidates = [cleanUrl];
      if (cleanUrl.includes('127.0.0.1')) {
        candidates.push(cleanUrl.replace('127.0.0.1', 'localhost'));
      }
      if (!silent) {
        setWorkerConnecting(true);
        setWorkerConnectError(null);
      }
      let lastErr = 'Failed to fetch';
      for (const candidate of candidates) {
        try {
          const res = await fetch(`${candidate}/api/export/capabilities?refresh=1`);
          if (!res.ok) throw new Error(`Worker responded with HTTP ${res.status}`);
          const data = (await res.json()) as HardwareCapabilities;
          if (candidate !== cleanUrl) setWorkerUrl(candidate);
          setWorkerCaps(data);
          setOutputDir(data.defaultOutputDir);
          setPreflight(null);
          setWorkerConnectError(null);
          try {
            if (pairingToken.trim()) {
              window.sessionStorage.setItem(TOKEN_STORAGE_KEY, pairingToken.trim().toUpperCase());
            }
          } catch {
            // Ignore storage restrictions
          }
          if (!silent) setWorkerConnecting(false);
          return;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : String(err);
        }
      }
      setWorkerCaps(null);
      if (!silent) {
        setWorkerConnectError(
          isInsidePreviewIframe
            ? `Browser blocked cross-origin iframe fetch to ${cleanUrl} (${lastErr}). Chrome/Brave blocks AI Studio preview iframes from calling 127.0.0.1 even with Shields down. Use Step 3 ("Download Episode Pack .afpack") and open your http://127.0.0.1:47831/ tab directly — it runs the full Local RTX 3060 Export Studio natively with zero iframe blocks.`
            : `No Local Windows Worker responded at ${cleanUrl} (${lastErr}). Confirm Start-AmberFrame-RTX3060-Worker.bat is open, or use Step 3 (.afpack) directly on http://127.0.0.1:47831/.`,
        );
        setWorkerConnecting(false);
      }
    },
    [workerUrl, pairingToken, isInsidePreviewIframe],
  );

  const handleDownloadWorkerFile = useCallback(async (kind: 'worker' | 'launcher') => {
    setDownloadingFile(kind);
    setDownloadFeedback(null);
    const endpoint =
      kind === 'worker'
        ? '/api/export/download-worker?format=json'
        : '/api/export/download-launcher?format=json';
    const expectedFilename =
      kind === 'worker' ? 'amberframe-windows-worker.mjs' : 'Start-AmberFrame-RTX3060-Worker.bat';
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      const rawText = await res.text();
      if (!res.ok) {
        throw new Error(`Studio server returned HTTP ${res.status} for ${expectedFilename}.`);
      }
      if (rawText.trimStart().startsWith('<')) {
        throw new Error(
          `Blocked corrupt HTML response instead of ${expectedFilename}. Refresh the Studio preview tab and retry.`,
        );
      }
      const payload = JSON.parse(rawText) as {
        filename?: string;
        content?: string;
        bytes?: number;
        sha256?: string;
      };
      const content = typeof payload.content === 'string' ? payload.content : '';
      if (!content || content.trimStart().startsWith('<')) {
        throw new Error(`Downloaded ${expectedFilename} failed integrity verification (unexpected HTML/empty body).`);
      }
      if (
        kind === 'worker' &&
        (!content.includes('AMBERFRAME_WORKER_SIGNATURE=') || !content.includes('http.createServer'))
      ) {
        throw new Error('Worker file signature check failed. Refresh the preview tab and try again.');
      }
      if (
        kind === 'launcher' &&
        (!content.toLowerCase().includes('@echo off') || !content.includes('amberframe-windows-worker.mjs'))
      ) {
        throw new Error('Windows launcher signature check failed. Refresh the preview tab and try again.');
      }

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = payload.filename || expectedFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

      const kb = Math.max(1, Math.round((payload.bytes || content.length) / 1024));
      setDownloadFeedback({
        kind: 'ok',
        text: `Verified ${payload.filename || expectedFilename} (${kb} KB · SHA ${String(payload.sha256 || '').slice(0, 8)}) saved. Replace any older copy in Downloads before launching.`,
      });
    } catch (err) {
      setDownloadFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : `Could not download ${expectedFilename}.`,
      });
    } finally {
      setDownloadingFile(null);
    }
  }, []);

  const handleDownloadEpisodePack = useCallback(async () => {
    setDownloadingFile('pack');
    setDownloadFeedback(null);
    const outFilename = `amberframe-${episodeId}.afpack`;
    try {
      const res = await fetch(
        `/api/export/episode-pack/${encodeURIComponent(episodeId)}?voiceMode=${encodeURIComponent(voiceMode)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) {
        throw new Error(`Studio server returned HTTP ${res.status} while building ${outFilename}.`);
      }
      const rawBuf = await res.arrayBuffer();
      const bytes = new Uint8Array(rawBuf);
      if (bytes.byteLength < 12) {
        throw new Error(`Received truncated ${outFilename} (${bytes.byteLength} bytes).`);
      }
      const magic = new TextDecoder('ascii').decode(bytes.subarray(0, 6));
      if (magic !== 'AFPK1\n') {
        throw new Error(
          `Blocked invalid ${outFilename} (expected AFPK1 binary pack, got "${magic.replace(/\s+/g, ' ')}"). Refresh the preview tab and retry.`,
        );
      }
      const dv = new DataView(rawBuf);
      const headerLen = dv.getUint32(6, false);
      const headerJson = new TextDecoder('utf-8').decode(bytes.subarray(10, 10 + headerLen));
      const headerObj = JSON.parse(headerJson) as Record<string, unknown>;
      const binaryTail = bytes.subarray(10 + headerLen);

      let characterOverrides: Record<string, unknown> | undefined;
      try {
        const rawOverrides = window.localStorage.getItem('amberframe.characterIdentityOverrides.v1');
        if (rawOverrides) {
          const parsed = JSON.parse(rawOverrides);
          if (parsed && typeof parsed === 'object') characterOverrides = parsed;
        }
      } catch {
        // Ignore storage restrictions
      }

      headerObj.defaultSettings = {
        resolution,
        fps,
        qualityPreset,
        encoder,
        voiceMode,
        showSubtitles,
        subtitlePolicy,
        voVolume: initialVoVolume,
        sfxVolume: initialSfxVolume,
        musicVolume: initialMusicVolume,
        soundtrackMode: initialSoundtrackMode,
        custom,
      };
      if (characterOverrides) {
        headerObj.characterOverrides = characterOverrides;
      }

      const nextHeaderBytes = new TextEncoder().encode(JSON.stringify(headerObj));
      const nextPrefix = new Uint8Array(10);
      nextPrefix.set([65, 70, 80, 75, 49, 10], 0); // "AFPK1\n"
      new DataView(nextPrefix.buffer).setUint32(6, nextHeaderBytes.byteLength, false);

      const blob = new Blob([nextPrefix, nextHeaderBytes, binaryTail], {
        type: 'application/octet-stream',
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = outFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      const mb = (blob.size / (1024 * 1024)).toFixed(1);
      setDownloadFeedback({
        kind: 'ok',
        text: `Verified ${outFilename} (${mb} MB) saved to Downloads! Switch to your http://127.0.0.1:47831/ tab and click "Scan Downloads Folder" to run Preflight & RTX 3060 Export 100% locally.`,
      });
    } catch (err) {
      setDownloadFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : `Could not build ${outFilename}.`,
      });
    } finally {
      setDownloadingFile(null);
    }
  }, [
    episodeId,
    voiceMode,
    resolution,
    fps,
    qualityPreset,
    encoder,
    showSubtitles,
    subtitlePolicy,
    initialVoVolume,
    initialSfxVolume,
    initialMusicVolume,
    initialSoundtrackMode,
    custom,
  ]);

  const loadCapabilities = useCallback(
    async (forceRefresh = false) => {
      setCapsLoading(true);
      setCapsError(null);
      try {
        const res = await fetch(`/api/export/capabilities${forceRefresh ? '?refresh=1' : ''}`);
        if (!res.ok) throw new Error(`Capability probe failed (${res.status})`);
        const data = (await res.json()) as HardwareCapabilities;
        setStudioCaps(data);
        if (!data.cloudRenderBlocked) {
          setOutputDir((prev) => prev || data.defaultOutputDir);
        } else {
          // Remote Cloud Studio detected -> automatically check if user's Local Windows Worker is listening on 127.0.0.1:47831
          await probeLocalWorker(true);
        }
      } catch (err) {
        setCapsError(
          err instanceof Error
            ? err.message
            : 'Could not reach Studio export API.',
        );
      } finally {
        setCapsLoading(false);
      }
    },
    [probeLocalWorker],
  );

  useEffect(() => {
    if (open) {
      void loadCapabilities(false);
    }
  }, [open, loadCapabilities]);

  // Poll active local PC export job progress + live GPU/NVENC/CPU telemetry
  useEffect(() => {
    if (!job || !isJobActive) {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    const poll = async () => {
      try {
        const res = await fetch(`${targetBaseUrl}/api/export/status/${job.jobId}`, {
          headers: buildTargetHeaders(false),
        });
        if (!res.ok) return;
        const next = (await res.json()) as ExportJobStatus;
        setJob(next);
      } catch {
        // Keep polling on transient read hiccup
      }
    };

    pollRef.current = window.setInterval(() => void poll(), 450);
    return () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [job?.jobId, isJobActive, targetBaseUrl, buildTargetHeaders]);

  const currentMeta = EPISODE_EXPORT_REGISTRY[episodeId];

  const currentSettings: ExportSettings = useMemo(
    () => ({
      episodeId,
      resolution,
      fps,
      qualityPreset,
      encoder,
      outputDir: outputDir || activeCaps?.defaultOutputDir || '',
      filename,
      voiceMode,
      showSubtitles,
      subtitlePolicy,
      voVolume: initialVoVolume,
      sfxVolume: initialSfxVolume,
      musicVolume: initialMusicVolume,
      soundtrackMode: initialSoundtrackMode,
      custom,
      studioBaseUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
    }),
    [
      episodeId,
      resolution,
      fps,
      qualityPreset,
      encoder,
      outputDir,
      activeCaps?.defaultOutputDir,
      filename,
      voiceMode,
      showSubtitles,
      subtitlePolicy,
      initialVoVolume,
      initialSfxVolume,
      initialMusicVolume,
      initialSoundtrackMode,
      custom,
    ],
  );

  const liveEstimate = useMemo(
    () =>
      estimateExportMetrics(currentMeta.durationSec, {
        resolution,
        qualityPreset,
        encoder,
        custom,
      }),
    [currentMeta.durationSec, resolution, qualityPreset, encoder, custom],
  );

  const handlePickFolder = async () => {
    setFolderNote(null);
    if (!localPcReady) {
      setFolderNote('Connect your Local Windows PC first to open the native Windows folder picker.');
      return;
    }
    try {
      const res = await fetch(`${targetBaseUrl}/api/export/pick-folder`, {
        method: 'POST',
        headers: buildTargetHeaders(false),
      });
      const data = (await res.json()) as {
        supported?: boolean;
        path?: string | null;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setFolderNote(data.error || 'Verify your Local Windows Worker Pairing Token first.');
        return;
      }
      if (data.path) {
        setOutputDir(data.path);
        setPreflight(null);
      } else if (data.supported === false && data.message) {
        setFolderNote(data.message);
      }
    } catch {
      setFolderNote('Enter your local Windows output path directly (e.g. D:\\Videos\\AmberFrame).');
    }
  };

  const fetchManifestInBrowser = useCallback(async (epId: EpisodeId): Promise<EpisodeExportManifest> => {
    const res = await fetch(`/api/export/episode-manifest/${encodeURIComponent(epId)}`, { cache: 'no-store' });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Could not load episode manifest from Studio (HTTP ${res.status}).`);
    }
    if (text.trimStart().startsWith('<')) {
      throw new Error('Studio returned HTML instead of episode manifest JSON. Refresh the preview tab and retry.');
    }
    return JSON.parse(text) as EpisodeExportManifest;
  }, []);

  const collectRequiredAudioAssets = (
    manifest: EpisodeExportManifest,
    settings: ExportSettings,
  ): string[] => {
    const assets = new Set<string>();
    const voiceRel =
      settings.voiceMode === 'voiced' && manifest.voicedAudioAsset
        ? manifest.voicedAudioAsset
        : manifest.originalVoiceAsset;
    if (voiceRel) assets.add(voiceRel);
    if (manifest.audioMode === 'stem-tracks') {
      if (manifest.sfxStemAsset && settings.sfxVolume > 0.001) assets.add(manifest.sfxStemAsset);
      if (manifest.musicStemAsset && settings.musicVolume > 0.001) assets.add(manifest.musicStemAsset);
    } else if (settings.sfxVolume > 0.001) {
      assets.add('/assets/sfx/room_tone-e711a45f.mp3');
      assets.add('/assets/sfx/class_murmur-9d579e51.mp3');
      for (const cue of manifest.sfxCues || []) {
        if (cue?.clip) assets.add(`/assets/sfx/${cue.clip}`);
      }
    }
    return Array.from(assets);
  };

  // Step 1: Read-only preflight check on the verified Local Windows PC
  const handleRunPreflight = async () => {
    if (!localPcReady) return;
    if (isConnectedToLocalWorker && !pairingToken.trim()) {
      setPreflightError('Paste the Pairing Token shown in your Windows worker terminal first.');
      return;
    }
    setPreflightLoading(true);
    setPreflightError(null);
    setActionError(null);
    setFallbackAck(false);
    try {
      if (isConnectedToLocalWorker && pairingToken.trim()) {
        try {
          window.sessionStorage.setItem(TOKEN_STORAGE_KEY, pairingToken.trim().toUpperCase());
        } catch {}
      }
      let payloadSettings: ExportSettings = currentSettings;
      if (isConnectedToLocalWorker) {
        const manifest = await fetchManifestInBrowser(episodeId);
        verifiedManifestRef.current = manifest;
        payloadSettings = { ...currentSettings, manifest };
      }
      const res = await fetch(`${targetBaseUrl}/api/export/preflight`, {
        method: 'POST',
        headers: buildTargetHeaders(true),
        body: JSON.stringify(payloadSettings),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Preflight validation failed.');
      }
      setPreflight(data as PreflightReport);
    } catch (err) {
      setPreflightError(err instanceof Error ? err.message : 'Preflight failed.');
    } finally {
      setPreflightLoading(false);
    }
  };

  // Step 2: Explicit user confirmation -> sync render stage & audio to Windows PC, then start 100% local export
  const handleConfirmStartExport = async () => {
    if (!localPcReady || !preflight || !preflight.canProceed) return;
    if (preflight.requiresFallbackAck && !fallbackAck) return;
    setActionError(null);
    setStagingStatus(null);
    try {
      let payloadSettings: ExportSettings = currentSettings;

      if (isConnectedToLocalWorker) {
        setStagingStatus('Loading episode manifest & compiled render stage...');
        const manifest =
          verifiedManifestRef.current && verifiedManifestRef.current.id === episodeId
            ? verifiedManifestRef.current
            : await fetchManifestInBrowser(episodeId);
        verifiedManifestRef.current = manifest;

        const bundleRes = await fetch('/api/export/render-bundle', { cache: 'no-store' });
        const bundleText = await bundleRes.text();
        if (!bundleRes.ok || bundleText.trimStart().startsWith('<')) {
          throw new Error(
            `Could not package compiled AmberFrame render bundle (HTTP ${bundleRes.status}).`,
          );
        }
        const bundle = JSON.parse(bundleText) as {
          version: string;
          fileCount: number;
          files: Array<{ path: string; content: string; encoding: 'utf8' | 'base64' }>;
        };

        const requiredAssets = collectRequiredAudioAssets(manifest, currentSettings);
        const prepRes = await fetch(`${targetBaseUrl}/api/export/prepare-stage`, {
          method: 'POST',
          headers: buildTargetHeaders(true),
          body: JSON.stringify({
            bundleVersion: bundle.version,
            requiredAssets,
          }),
        });
        const prepData = (await prepRes.json()) as {
          needsBundle?: boolean;
          missingAssets?: string[];
          error?: string;
        };
        if (!prepRes.ok) {
          throw new Error(prepData.error || 'Could not check Local Windows Worker stage cache.');
        }

        if (prepData.needsBundle) {
          setStagingStatus(`Syncing AmberFrame render app (${bundle.fileCount} files) to Local Windows PC...`);
          const stageRes = await fetch(`${targetBaseUrl}/api/export/stage-bundle`, {
            method: 'POST',
            headers: buildTargetHeaders(true),
            body: JSON.stringify(bundle),
          });
          const stageData = (await stageRes.json()) as { ok?: boolean; error?: string };
          if (!stageRes.ok || !stageData.ok) {
            throw new Error(stageData.error || 'Failed to sync render bundle to Local Windows PC.');
          }
        }

        const missingAssets = Array.isArray(prepData.missingAssets) ? prepData.missingAssets : [];
        for (let i = 0; i < missingAssets.length; i++) {
          const assetRel = missingAssets[i];
          setStagingStatus(
            `Syncing episode audio (${i + 1}/${missingAssets.length}): ${assetRel.split('/').pop()}...`,
          );
          const assetRes = await fetch(assetRel, { cache: 'no-store' });
          if (!assetRes.ok) {
            throw new Error(`Could not fetch episode audio asset '${assetRel}' (HTTP ${assetRes.status}).`);
          }
          const ct = String(assetRes.headers.get('content-type') || '').toLowerCase();
          const buf = await assetRes.arrayBuffer();
          const headByte = buf.byteLength > 0 ? new Uint8Array(buf)[0] : 0;
          if (ct.includes('text/html') || headByte === 60) {
            throw new Error(`Asset '${assetRel}' returned HTML instead of audio binary.`);
          }
          const upRes = await fetch(
            `${targetBaseUrl}/api/export/stage-asset?path=${encodeURIComponent(assetRel)}`,
            {
              method: 'POST',
              headers: {
                ...buildTargetHeaders(false),
                'Content-Type': 'application/octet-stream',
              },
              body: buf,
            },
          );
          const upData = (await upRes.json()) as { ok?: boolean; error?: string };
          if (!upRes.ok || !upData.ok) {
            throw new Error(upData.error || `Failed to stage audio asset '${assetRel}' on Windows PC.`);
          }
        }

        let characterOverrides: Record<string, unknown> | undefined;
        try {
          const rawOverrides = window.localStorage.getItem('amberframe.characterIdentityOverrides.v1');
          if (rawOverrides) {
            const parsed = JSON.parse(rawOverrides);
            if (parsed && typeof parsed === 'object') characterOverrides = parsed;
          }
        } catch {
          // Ignore storage read restrictions
        }

        payloadSettings = {
          ...currentSettings,
          manifest,
          characterOverrides,
        };
      }

      setStagingStatus('Starting local RTX 3060 export job...');
      const res = await fetch(`${targetBaseUrl}/api/export/start`, {
        method: 'POST',
        headers: buildTargetHeaders(true),
        body: JSON.stringify({
          confirmed: true,
          fallbackAcknowledged: fallbackAck,
          settings: payloadSettings,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start local export job.');
      }
      setJob(data as ExportJobStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to start local export.');
    } finally {
      setStagingStatus(null);
    }
  };

  const handleCancelExport = async () => {
    if (!job) return;
    try {
      await fetch(`${targetBaseUrl}/api/export/cancel/${job.jobId}`, {
        method: 'POST',
        headers: buildTargetHeaders(false),
      });
      const res = await fetch(`${targetBaseUrl}/api/export/status/${job.jobId}`, {
        headers: buildTargetHeaders(false),
      });
      if (res.ok) {
        setJob((await res.json()) as ExportJobStatus);
      }
    } catch {
      // Ignore
    }
  };

  const handleOpenOutputFolder = async () => {
    if (!job) return;
    setFolderNote(null);
    try {
      const res = await fetch(`${targetBaseUrl}/api/export/open-folder`, {
        method: 'POST',
        headers: buildTargetHeaders(true),
        body: JSON.stringify({ jobId: job.jobId }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!data.ok) {
        setFolderNote(data.message || data.error || 'Folder opened locally.');
      }
    } catch {
      setFolderNote('Could not trigger Windows Explorer.');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="amberframe-export-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0E0D14] text-[#F4EFE6] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#12101B] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/18 text-amber-400">
              <Download className="h-4 w-4" />
            </span>
            <div>
              <h2 id="amberframe-export-title" className="text-base font-semibold tracking-tight">
                Local Windows PC — RTX 3060 GPU Export Studio
              </h2>
              <p className="text-xs text-[#9D93A8]">
                100% Local Windows PC execution · GPU frame rendering + NVENC encoding · Cloud rendering disabled
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isJobActive}
            title={isJobActive ? 'Cancel or finish active export before closing' : 'Close Export Studio'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#ABA2B8] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 0. LOCAL WINDOWS PC HOST vs REMOTE CLOUD GATE */}
          {studioCaps?.cloudRenderBlocked && !isConnectedToLocalWorker ? (
            <section className="rounded-xl border border-red-400/40 bg-red-950/25 p-4 space-y-3.5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-red-300">
                      Cloud Rendering Blocked — Connect Your Local Windows PC (RTX 3060)
                    </h3>
                    <span className="font-mono-tab text-[11px] text-red-200/80">
                      Studio Host: Remote Cloud ({studioCaps.hostname})
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#E5DADF]">
                    AmberFrame is currently open from a remote web URL and will <strong>never</strong>{' '}
                    render video on cloud servers. Run the zero-dependency Local Windows Render Worker
                    on your RTX 3060 PC so Chrome/Edge, FFmpeg NVENC, and audio mixing execute 100% on
                    your Windows machine:
                  </p>
                </div>
              </div>

              {/* Verified 1-Click Local PC Export Files (100% Iframe-Proof via http://127.0.0.1:47831/) */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => void handleDownloadWorkerFile('worker')}
                  disabled={downloadingFile !== null}
                  className="flex items-center justify-between rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-2.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {downloadingFile === 'worker' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <span>1. Worker (.mjs)</span>
                  </span>
                  <span className="font-mono-tab text-[10px] text-amber-300/80">v2.1 UI</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadWorkerFile('launcher')}
                  disabled={downloadingFile !== null}
                  className="flex items-center justify-between rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-2.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {downloadingFile === 'launcher' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                    ) : (
                      <Laptop className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    <span>2. Launcher (.bat)</span>
                  </span>
                  <span className="font-mono-tab text-[10px] text-amber-300/80">Double-Click</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadEpisodePack()}
                  disabled={downloadingFile !== null}
                  className="flex items-center justify-between rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {downloadingFile === 'pack' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-300" />
                    ) : (
                      <HardDrive className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                    <span>3. Episode Pack (.afpack)</span>
                  </span>
                  <span className="font-mono-tab text-[10px] text-emerald-300/90">RTX Local</span>
                </button>
              </div>
              {downloadFeedback ? (
                <p
                  className={`text-xs ${
                    downloadFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-red-200'
                  }`}
                >
                  {downloadFeedback.text}
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-[#CFC7DC]">
                  <strong className="text-emerald-300">Recommended (Zero Brave/Iframe Blocks):</strong>{' '}
                  Save all 3 files into the same folder (e.g. <code className="text-amber-300">Downloads</code>),
                  double-click <code className="text-amber-300">Start-AmberFrame-RTX3060-Worker.bat</code>,
                  and open <code className="text-emerald-300">http://127.0.0.1:47831/</code> directly in
                  your browser to run Preflight &amp; RTX 3060 NVENC export locally.
                </p>
              )}

              {/* Pairing Connection Form */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_170px_auto]">
                <input
                  type="text"
                  value={workerUrl}
                  onChange={(e) => setWorkerUrl(e.target.value)}
                  placeholder="http://127.0.0.1:47831"
                  aria-label="Local Windows Worker URL"
                  className="rounded-lg border border-white/15 bg-[#0E0D15] px-3 py-2 font-mono-tab text-xs text-[#F4EFE6] focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={pairingToken}
                  onChange={(e) => setPairingToken(e.target.value.toUpperCase())}
                  placeholder="Pairing Token"
                  aria-label="Local Windows Worker Pairing Token"
                  className="rounded-lg border border-white/15 bg-[#0E0D15] px-3 py-2 font-mono-tab text-xs uppercase text-amber-300 placeholder:text-[#7E758C] focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void probeLocalWorker(false)}
                  disabled={workerConnecting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-[#09090D] hover:bg-amber-400 disabled:opacity-50"
                >
                  {workerConnecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  <span>Connect Windows PC</span>
                </button>
              </div>

              {workerConnectError ? (
                <p className="text-xs text-red-200">{workerConnectError}</p>
              ) : (
                <p className="text-[11px] text-[#BEB4C8]">
                  Save both files into the same folder on Windows, double-click{' '}
                  <code className="text-amber-300">Start-AmberFrame-RTX3060-Worker.bat</code>, paste
                  the Pairing Token from the Windows terminal, and click Connect. Or run the full
                  project locally via <code className="text-amber-300">windows\Launch-AmberFrame-Studio.bat</code>.
                </p>
              )}
            </section>
          ) : null}

          {/* 1. Verified Local Hardware & FFmpeg Capability Strip */}
          <section className="rounded-xl border border-white/10 bg-[#14121E] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {localPcReady ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Zap className="h-4 w-4 text-amber-400" />
                )}
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  {isConnectedToLocalWorker
                    ? `Connected Local Windows Worker (${activeCaps?.hostname} · PID ${activeCaps?.workerPid})`
                    : isLocalDirectHost
                      ? `Local Windows PC Host (${activeCaps?.hostname} · PID ${activeCaps?.workerPid})`
                      : 'Host & Hardware Status (Not Yet Connected to Local PC)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isConnectedToLocalWorker ? (
                  <input
                    type="text"
                    value={pairingToken}
                    onChange={(e) => setPairingToken(e.target.value.toUpperCase())}
                    placeholder="Pairing Token"
                    title="Local Windows Worker Pairing Token"
                    className="w-32 rounded-md border border-white/12 bg-[#0E0D15] px-2 py-1 font-mono-tab text-[11px] uppercase text-amber-300 focus:border-amber-500 focus:outline-none"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    void (isConnectedToLocalWorker ? probeLocalWorker(false) : loadCapabilities(true))
                  }
                  disabled={capsLoading || workerConnecting || isJobActive}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-[#D8D0E0] hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${capsLoading || workerConnecting ? 'animate-spin' : ''}`} />
                  <span>Re-probe</span>
                </button>
              </div>
            </div>

            {capsError ? (
              <p className="mt-2.5 text-xs text-red-300">{capsError}</p>
            ) : !activeCaps ? (
              <div className="mt-2.5 flex items-center gap-2 text-xs text-[#9D93A8]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                <span>Inspecting host identity, NVIDIA GPU drivers, and FFmpeg NVENC flags...</span>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-white/8 bg-[#0E0D15] px-3 py-2">
                    <div className="text-[11px] text-[#8D849B]">Execution Host</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                      {localPcReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                      )}
                      <span className="truncate font-mono-tab">
                        {localPcReady ? `${activeCaps.hostname} (${activeCaps.platform})` : 'Remote Cloud (Blocked)'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/8 bg-[#0E0D15] px-3 py-2">
                    <div className="text-[11px] text-[#8D849B]">NVIDIA GPU / NVENC</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                      {activeCaps.nvenc.hardwareReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      )}
                      <span className="truncate">
                        {activeCaps.gpuName
                          ? `${activeCaps.gpuName}${activeCaps.gpuVramMb ? ` (${Math.round(activeCaps.gpuVramMb / 1024)}GB)` : ''}`
                          : 'Waiting for Windows PC'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/8 bg-[#0E0D15] px-3 py-2">
                    <div className="text-[11px] text-[#8D849B]">FFmpeg / FFprobe</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                      {activeCaps.ffmpegFound && activeCaps.ffprobeFound ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                      )}
                      <span className="truncate font-mono-tab">
                        {activeCaps.ffmpegFound ? activeCaps.ffmpegVersion.split(' ')[0] : 'Not found'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/8 bg-[#0E0D15] px-3 py-2">
                    <div className="text-[11px] text-[#8D849B]">GPU Frame Renderer</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium">
                      {activeCaps.rendererAvailable ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                      )}
                      <span className="truncate">
                        {activeCaps.rendererAvailable
                          ? activeCaps.platform === 'win32'
                            ? 'Local Chrome/Edge/Brave (D3D11 GPU)'
                            : 'Chromium Ready'
                          : 'Browser missing'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dynamically validated NVENC capabilities */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#ABA2B8]">
                  <span className={activeCaps.nvenc.hasEncoderInBuild ? 'text-emerald-300' : 'text-[#8D849B]'}>
                    h264_nvenc: {activeCaps.nvenc.hardwareReady ? 'ACTIVE ON GPU' : activeCaps.nvenc.hasEncoderInBuild ? 'in build (no local GPU)' : 'missing'}
                  </span>
                  <span className={activeCaps.nvenc.supportsP7 ? 'text-emerald-300' : 'text-[#8D849B]'}>
                    p7 preset: {activeCaps.nvenc.supportsP7 ? 'supported' : 'fallback'}
                  </span>
                  <span className={activeCaps.nvenc.supportsVbr && activeCaps.nvenc.supportsCq ? 'text-emerald-300' : 'text-[#8D849B]'}>
                    VBR CQ 16: {activeCaps.nvenc.supportsVbr && activeCaps.nvenc.supportsCq ? 'supported' : 'limited'}
                  </span>
                  <span className={activeCaps.nvenc.supportsMultipassFullres ? 'text-emerald-300' : 'text-[#8D849B]'}>
                    multipass fullres: {activeCaps.nvenc.supportsMultipassFullres ? 'supported' : 'single-pass'}
                  </span>
                  {activeCaps.telemetry?.gpuTempC !== null && activeCaps.telemetry?.gpuTempC !== undefined ? (
                    <span className="font-mono-tab text-amber-300">
                      GPU Idle: {activeCaps.telemetry.gpuUtilPercent ?? 0}% · {activeCaps.telemetry.gpuTempC}°C
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] leading-relaxed text-[#9D93A8]">
                  {activeCaps.nvenc.probeDetail}
                </p>
              </div>
            )}
          </section>

          {/* 2. Active / Completed / Failed Export Job View */}
          {job ? (
            <section className="rounded-xl border border-white/12 bg-[#14121E] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {job.state === 'completed' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : job.state === 'failed' ? (
                    <XCircle className="h-5 w-5 text-red-400" />
                  ) : job.state === 'cancelled' ? (
                    <AlertTriangle className="h-5 w-5 text-amber-400" />
                  ) : (
                    <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                  )}
                  <div>
                    <h3 className="text-sm font-semibold text-[#F4EFE6]">{job.stageLabel}</h3>
                    <p className="font-mono-tab text-[11px] text-[#9D93A8]">{job.outputPath}</p>
                  </div>
                </div>

                {isJobActive ? (
                  <button
                    type="button"
                    onClick={() => void handleCancelExport()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Cancel Export</span>
                  </button>
                ) : null}
              </div>

              {/* Progress Bar + Timing */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-mono-tab">
                  <span className="text-amber-300 font-semibold">{job.percent}%</span>
                  <span className="text-[#ABA2B8]">
                    Frame {job.currentFrame.toLocaleString()} / {job.totalFrames.toLocaleString()}
                    {job.renderFps > 0 ? ` · ${job.renderFps} fps` : ''}
                  </span>
                  <span className="text-[#9D93A8]">
                    Elapsed {formatDurationClock(job.elapsedSec)}
                    {job.etaSec !== null && isJobActive ? ` · ETA ${formatDurationClock(job.etaSec)}` : ''}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, job.percent))}%` }}
                    className={`h-full transition-all duration-300 ${
                      job.state === 'completed'
                        ? 'bg-emerald-400'
                        : job.state === 'failed'
                          ? 'bg-red-500'
                          : job.state === 'cancelled'
                            ? 'bg-amber-500/60'
                            : 'bg-amber-500'
                    }`}
                  />
                </div>
              </div>

              {/* LIVE GPU FRAME RENDERING vs NVENC VIDEO ENCODING TELEMETRY */}
              {job.telemetry ? (
                <div className="rounded-lg border border-white/10 bg-[#0E0D15] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                      <Activity className="h-3.5 w-3.5" />
                      Live Local Host Verification ({job.telemetry.hostname} · {job.telemetry.platform})
                    </span>
                    <span className="font-mono-tab text-[#9D93A8]">
                      Worker PID {job.telemetry.workerPid}
                      {job.telemetry.chromiumPid ? ` · Chrome PID ${job.telemetry.chromiumPid}` : ''}
                      {job.telemetry.ffmpegPid ? ` · FFmpeg PID ${job.telemetry.ffmpegPid}` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                    {/* 1. Chromium GPU Frame Rendering */}
                    <div className="rounded-md border border-white/8 bg-[#14121E] p-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9D93A8]">
                        <span>GPU Frame Rendering (3D/2D)</span>
                        <span
                          className={
                            job.telemetry.chromiumGpuAccelerated ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          {job.telemetry.chromiumGpuAccelerated ? 'Hardware GPU' : 'Software / Probing'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono-tab text-sm font-semibold text-white">
                        {job.telemetry.gpuUtilPercent !== null ? `${job.telemetry.gpuUtilPercent}%` : '—'}
                        {job.telemetry.peakGpuUtilPercent !== null ? (
                          <span className="ml-1.5 text-[11px] font-normal text-[#9D93A8]">
                            (Peak {job.telemetry.peakGpuUtilPercent}%)
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 truncate font-mono-tab text-[10px] text-[#8D849B]" title={job.telemetry.chromiumGpuRenderer || ''}>
                        {job.telemetry.chromiumGpuRenderer || 'Detecting Chromium WebGL GPU...'}
                      </div>
                    </div>

                    {/* 2. Dedicated NVENC Hardware Video Encoding */}
                    <div className="rounded-md border border-white/8 bg-[#14121E] p-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9D93A8]">
                        <span>NVENC Video Encoding</span>
                        <span className="text-sky-300">
                          {job.effectiveEncoder === 'nvenc' ? 'h264_nvenc' : 'CPU libx264'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono-tab text-sm font-semibold text-white">
                        {job.telemetry.nvencUtilPercent !== null ? `${job.telemetry.nvencUtilPercent}%` : '—'}
                        {job.telemetry.peakNvencUtilPercent !== null ? (
                          <span className="ml-1.5 text-[11px] font-normal text-[#9D93A8]">
                            (Peak {job.telemetry.peakNvencUtilPercent}%)
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 font-mono-tab text-[10px] text-[#8D849B]">
                        VRAM:{' '}
                        {job.telemetry.gpuMemUsedMb !== null && job.telemetry.gpuMemTotalMb !== null
                          ? `${Math.round(job.telemetry.gpuMemUsedMb)} / ${Math.round(job.telemetry.gpuMemTotalMb)} MB`
                          : 'N/A'}
                      </div>
                    </div>

                    {/* 3. Host CPU & GPU Thermals */}
                    <div className="rounded-md border border-white/8 bg-[#14121E] p-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#9D93A8]">
                        <span>Windows CPU & Thermals</span>
                        <span className="font-mono-tab text-amber-300">
                          {job.telemetry.gpuTempC !== null ? `${job.telemetry.gpuTempC}°C` : '—'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono-tab text-sm font-semibold text-white">
                        CPU: {job.telemetry.cpuUtilPercent !== null ? `${job.telemetry.cpuUtilPercent}%` : '—'}
                      </div>
                      <div className="mt-1 font-mono-tab text-[10px] text-[#8D849B]">
                        Power: {job.telemetry.gpuPowerW !== null ? `${job.telemetry.gpuPowerW} W` : 'N/A'}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Detailed Error Report */}
              {job.error ? (
                <div className="rounded-lg border border-red-400/30 bg-red-950/35 p-3 text-xs text-red-200 space-y-2">
                  <div className="font-semibold text-red-300">Error Diagnostics</div>
                  <p className="whitespace-pre-wrap font-mono-tab text-[11px] leading-relaxed">
                    {job.error}
                  </p>
                  {job.stderrTail ? (
                    <pre className="max-h-40 overflow-auto rounded border border-red-400/20 bg-black/50 p-2 font-mono-tab text-[10px] leading-relaxed text-red-100/90">
                      {job.stderrTail}
                    </pre>
                  ) : null}
                </div>
              ) : null}

              {/* FFprobe Validation Card */}
              {job.validation ? (
                <div className="rounded-lg border border-emerald-400/25 bg-emerald-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <ShieldCheck className="h-4 w-4" />
                      FFprobe Final Master Verification
                    </span>
                    <span className="font-mono-tab text-xs text-[#F4EFE6]">
                      {formatFileBytes(job.validation.fileSizeBytes)} · {formatDurationClock(job.validation.durationSec)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#CFC7DC] sm:grid-cols-4 font-mono-tab">
                    <div>
                      Video: <span className="text-white">{job.validation.videoCodec}</span>
                    </div>
                    <div>
                      Size: <span className="text-white">{job.validation.width}×{job.validation.height}</span>
                    </div>
                    <div>
                      Pixel/Color: <span className="text-white">{job.validation.pixFmt} / {job.validation.colorSpace}</span>
                    </div>
                    <div>
                      Audio: <span className="text-white">{job.validation.audioCodec} {Math.round(job.validation.audioSampleRate / 1000)}kHz {job.validation.audioBitrateKbps ?? 320}k</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-emerald-300/90">
                    <span>Faststart moov: {job.validation.hasFaststart ? 'Verified' : 'Missing'}</span>
                    <span>Decodable Frames: {job.validation.decodableVerified ? 'Verified' : 'Failed'}</span>
                    <span>Duration Drift: ±{job.validation.durationDeltaSec.toFixed(2)}s</span>
                  </div>
                </div>
              ) : null}

              {folderNote ? <p className="text-xs text-amber-300">{folderNote}</p> : null}

              {!isJobActive ? (
                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setJob(null);
                      setPreflight(null);
                    }}
                    className="rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-[#D8D0E0] hover:bg-white/10"
                  >
                    Back to Settings
                  </button>
                  {job.state === 'completed' ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenOutputFolder()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#09090D] hover:bg-amber-400"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Open Windows Output Folder</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setJob(null);
                        void handleRunPreflight();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#09090D] hover:bg-amber-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Review & Retry Export</span>
                    </button>
                  )}
                </div>
              ) : null}
            </section>
          ) : (
            <>
              {/* 3. Export Configuration Controls */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#ABA2B8]">
                      Episode to Export
                    </label>
                    <select
                      value={episodeId}
                      onChange={(e) => {
                        const nextId = e.target.value as EpisodeId;
                        setEpisodeId(nextId);
                        setFps(EPISODE_EXPORT_REGISTRY[nextId].nativeFps);
                        setSubtitlePolicy(EPISODE_EXPORT_REGISTRY[nextId].defaultSubtitlePolicy);
                        setPreflight(null);
                      }}
                      className="w-full rounded-lg border border-white/12 bg-[#161422] px-3 py-2 text-xs text-[#F4EFE6] focus:border-amber-500 focus:outline-none"
                    >
                      {Object.values(EPISODE_EXPORT_REGISTRY).map((ep) => (
                        <option key={ep.id} value={ep.id}>
                          {ep.title} — {formatDurationClock(ep.durationSec)} ({ep.nativeFps} fps native)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#ABA2B8]">
                      Output Resolution
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['1080p', '1440p', '4k'] as ExportResolution[]).map((resId) => {
                        const spec = EXPORT_RESOLUTIONS[resId];
                        const active = resolution === resId;
                        return (
                          <button
                            key={resId}
                            type="button"
                            onClick={() => {
                              setResolution(resId);
                              setPreflight(null);
                            }}
                            className={`rounded-lg border p-2.5 text-left transition-colors ${
                              active
                                ? 'border-amber-500 bg-amber-500/14 text-[#F4EFE6]'
                                : 'border-white/10 bg-[#14121E] text-[#ABA2B8] hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold uppercase">{resId}</span>
                              <span
                                className={`text-[10px] font-medium ${
                                  spec.isUpscaled ? 'text-amber-300' : 'text-emerald-300'
                                }`}
                              >
                                {spec.badge}
                              </span>
                            </div>
                            <div className="mt-1 font-mono-tab text-[10px] text-[#8D849B]">
                              {spec.width}×{spec.height}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#9D93A8]">
                      {EXPORT_RESOLUTIONS[resolution].description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#ABA2B8]">
                        Frame Rate (No Interpolation)
                      </label>
                      <select
                        value={fps}
                        onChange={(e) => {
                          setFps(Number(e.target.value));
                          setPreflight(null);
                        }}
                        className="w-full rounded-lg border border-white/12 bg-[#161422] px-3 py-2 text-xs text-[#F4EFE6] focus:border-amber-500 focus:outline-none"
                      >
                        <option value={24}>24 fps (Native Project FPS)</option>
                        <option value={30}>30 fps (Native Vector Clock)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#ABA2B8]">
                        Video Encoder
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEncoder('nvenc');
                            setPreflight(null);
                          }}
                          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                            encoder === 'nvenc'
                              ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                              : 'border-white/10 bg-[#14121E] text-[#9D93A8]'
                          }`}
                        >
                          <Zap className="h-3.5 w-3.5" />
                          <span>RTX NVENC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEncoder('cpu');
                            setPreflight(null);
                          }}
                          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                            encoder === 'cpu'
                              ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                              : 'border-white/10 bg-[#14121E] text-[#9D93A8]'
                          }`}
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          <span>CPU x264</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#ABA2B8]">
                      Quality Preset
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['youtube-ultra', 'YouTube Ultra', 'CQ 16 · p7 · 320k'],
                          ['high', 'High', 'CQ 19 · p6 · 256k'],
                          ['custom', 'Custom', 'Tune CQ / Preset'],
                        ] as [ExportQualityPreset, string, string][]
                      ).map(([id, title, sub]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setQualityPreset(id);
                            setPreflight(null);
                          }}
                          className={`rounded-lg border p-2.5 text-left transition-colors ${
                            qualityPreset === id
                              ? 'border-amber-500 bg-amber-500/14 text-[#F4EFE6]'
                              : 'border-white/10 bg-[#14121E] text-[#ABA2B8] hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{title}</div>
                          <div className="mt-0.5 font-mono-tab text-[10px] text-[#8D849B]">{sub}</div>
                        </button>
                      ))}
                    </div>

                    {qualityPreset === 'custom' ? (
                      <div className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-lg border border-white/10 bg-[#14121E] p-3 text-xs">
                        <label className="space-y-1">
                          <span className="text-[11px] text-[#9D93A8]">
                            {encoder === 'nvenc' ? `NVENC CQ (${custom.cq})` : `x264 CRF (${custom.crf})`}
                          </span>
                          <input
                            type="range"
                            min={encoder === 'nvenc' ? 12 : 14}
                            max={encoder === 'nvenc' ? 24 : 22}
                            step={1}
                            value={encoder === 'nvenc' ? custom.cq : custom.crf}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setCustom((prev) =>
                                encoder === 'nvenc' ? { ...prev, cq: v } : { ...prev, crf: v },
                              );
                              setPreflight(null);
                            }}
                            className="amber-slider w-full"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-[#9D93A8]">Encoder Preset</span>
                          <select
                            value={encoder === 'nvenc' ? custom.nvencPreset : custom.cpuPreset}
                            onChange={(e) => {
                              const v = e.target.value;
                              setCustom((prev) =>
                                encoder === 'nvenc'
                                  ? { ...prev, nvencPreset: v as NvencPreset }
                                  : { ...prev, cpuPreset: v as CpuPreset },
                              );
                              setPreflight(null);
                            }}
                            className="w-full rounded border border-white/12 bg-[#0E0D15] px-2 py-1 text-xs"
                          >
                            {encoder === 'nvenc' ? (
                              <>
                                <option value="p7">p7 (Best Quality)</option>
                                <option value="p6">p6 (Slower / HQ)</option>
                                <option value="p5">p5 (Slow / Good)</option>
                              </>
                            ) : (
                              <>
                                <option value="slower">slower</option>
                                <option value="slow">slow (Recommended)</option>
                                <option value="medium">medium</option>
                              </>
                            )}
                          </select>
                        </label>
                        {encoder === 'nvenc' ? (
                          <label className="space-y-1">
                            <span className="text-[11px] text-[#9D93A8]">NVENC Multipass</span>
                            <select
                              value={custom.multipass}
                              onChange={(e) => {
                                setCustom((prev) => ({
                                  ...prev,
                                  multipass: e.target.value as MultipassMode,
                                }));
                                setPreflight(null);
                              }}
                              className="w-full rounded border border-white/12 bg-[#0E0D15] px-2 py-1 text-xs"
                            >
                              <option value="fullres">fullres (if supported)</option>
                              <option value="qres">qres (quarter-res)</option>
                              <option value="disabled">disabled (1-pass)</option>
                            </select>
                          </label>
                        ) : null}
                        <label className="space-y-1">
                          <span className="text-[11px] text-[#9D93A8]">AAC-LC Audio Bitrate</span>
                          <select
                            value={custom.audioBitrateKbps}
                            onChange={(e) => {
                              setCustom((prev) => ({
                                ...prev,
                                audioBitrateKbps: Number(e.target.value) as 192 | 256 | 320,
                              }));
                              setPreflight(null);
                            }}
                            className="w-full rounded border border-white/12 bg-[#0E0D15] px-2 py-1 text-xs"
                          >
                            <option value={320}>320 kbps (YouTube Master)</option>
                            <option value={256}>256 kbps</option>
                            <option value={192}>192 kbps</option>
                          </select>
                        </label>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#ABA2B8]">
                        Local Windows Output Folder
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={outputDir}
                          onChange={(e) => {
                            setOutputDir(e.target.value);
                            setPreflight(null);
                          }}
                          placeholder="C:\Users\...\Videos\AmberFrame Exports"
                          className="min-w-0 flex-1 rounded-lg border border-white/12 bg-[#161422] px-3 py-2 font-mono-tab text-xs text-[#F4EFE6] focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handlePickFolder()}
                          disabled={!localPcReady}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-[#D8D0E0] hover:bg-white/10 disabled:opacity-40"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Browse</span>
                        </button>
                      </div>
                      {folderNote ? <p className="mt-1 text-[11px] text-amber-300">{folderNote}</p> : null}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#ABA2B8]">
                        Output Filename (.mp4)
                      </label>
                      <input
                        type="text"
                        value={filename}
                        onChange={(e) => {
                          setFilename(e.target.value);
                          setFilenameEdited(true);
                          setPreflight(null);
                        }}
                        className="w-full rounded-lg border border-white/12 bg-[#161422] px-3 py-2 font-mono-tab text-xs text-[#F4EFE6] focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Audio Mix Parity, Subtitles & Size Estimate Strip */}
              <section className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#14121E] p-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#ABA2B8]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
                    <span>Synced Audio Mix (Live Parity)</span>
                  </div>
                  <p className="text-xs text-[#F4EFE6]">
                    VO {Math.round(initialVoVolume * 100)}% · SFX {Math.round(initialSfxVolume * 100)}% · Music{' '}
                    {Math.round(initialMusicVolume * 100)}%
                  </p>
                  {currentMeta.supportsVoiceModeToggle ? (
                    <div className="pt-0.5 flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceMode((m) => (m === 'voiced' ? 'original' : 'voiced'));
                          setPreflight(null);
                        }}
                        className="text-sky-300 underline decoration-sky-400/40 hover:text-sky-200"
                      >
                        Track: {voiceMode === 'voiced' ? 'Cast Voices (Narrator Untouched)' : 'Original Master VO'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8D849B]">Original voice + SFX + Music stems</p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[#ABA2B8]">Subtitles Burn-In</div>
                  <div className="flex items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showSubtitles}
                        onChange={(e) => {
                          setShowSubtitles(e.target.checked);
                          setPreflight(null);
                        }}
                        className="accent-amber-500"
                      />
                      <span>{showSubtitles ? 'Included' : 'Off'}</span>
                    </label>
                    {showSubtitles ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSubtitlePolicy((prev) =>
                            prev.mode === 'windowed'
                              ? { mode: 'full', maxDurationSec: 30 }
                              : { mode: 'windowed', maxDurationSec: 30 },
                          );
                          setPreflight(null);
                        }}
                        className="font-mono-tab text-[11px] text-amber-300 underline decoration-amber-400/40"
                      >
                        {subtitlePolicy.mode === 'windowed'
                          ? `Window 0–${subtitlePolicy.maxDurationSec}s`
                          : 'Full Episode'}
                      </button>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-[#8D849B]">BT.709 SDR · yuv420p · +faststart</p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#ABA2B8]">
                    <Gauge className="h-3.5 w-3.5 text-amber-400" />
                    <span>Estimated Output</span>
                  </div>
                  <p className="font-mono-tab text-sm font-semibold text-amber-300">
                    ~{liveEstimate.estimatedSizeMb} MB{' '}
                    <span className="text-xs font-normal text-[#9D93A8]">
                      (~{liveEstimate.estimatedBitrateMbps} Mbps VBR)
                    </span>
                  </p>
                  <p className="font-mono-tab text-[11px] text-[#8D849B]">
                    {Math.round(currentMeta.durationSec * fps).toLocaleString()} frames ·{' '}
                    {formatDurationClock(currentMeta.durationSec)}
                  </p>
                </div>
              </section>

              {/* 5. Preflight Verification & Explicit Confirmation Gate */}
              {preflightError ? (
                <div className="rounded-lg border border-red-400/35 bg-red-950/35 p-3 text-xs text-red-200">
                  {preflightError}
                </div>
              ) : null}

              {preflight ? (
                <section className="rounded-xl border border-amber-500/35 bg-[#15121F] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-amber-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Local PC Preflight Summary — Explicit Confirmation Required
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCmdPreview((s) => !s)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#ABA2B8] hover:text-white"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      <span>{showCmdPreview ? 'Hide FFmpeg Args' : 'Inspect Validated FFmpeg Args'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {preflight.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="flex items-start gap-2 rounded-lg border border-white/8 bg-[#0E0D15] px-3 py-2 text-xs"
                      >
                        {chk.status === 'ok' ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : chk.status === 'warn' ? (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        ) : (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-[#F4EFE6]">{chk.label}</div>
                          <div className="mt-0.5 break-all text-[11px] text-[#9D93A8]">
                            {chk.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {preflight.warnings.length > 0 ? (
                    <div className="space-y-1 rounded-lg border border-amber-400/25 bg-amber-950/25 p-3 text-xs text-amber-200">
                      {preflight.warnings.map((w, idx) => (
                        <p key={idx}>• {w}</p>
                      ))}
                    </div>
                  ) : null}

                  {preflight.errors.length > 0 ? (
                    <div className="space-y-1 rounded-lg border border-red-400/30 bg-red-950/35 p-3 text-xs text-red-200">
                      {preflight.errors.map((e, idx) => (
                        <p key={idx}>• {e}</p>
                      ))}
                    </div>
                  ) : null}

                  {showCmdPreview ? (
                    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/55 p-3 font-mono-tab text-[11px] leading-relaxed text-[#CFC7DC]">
                      {preflight.ffmpegCommandPreview}
                    </pre>
                  ) : null}

                  {preflight.requiresFallbackAck ? (
                    <label className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fallbackAck}
                        onChange={(e) => setFallbackAck(e.target.checked)}
                        className="mt-0.5 accent-amber-500"
                      />
                      <span>
                        NVIDIA NVENC is unavailable on this local PC. I explicitly confirm exporting
                        with CPU fallback (libx264 CRF{' '}
                        {qualityPreset === 'youtube-ultra' ? 16 : qualityPreset === 'high' ? 18 : custom.crf},{' '}
                        {qualityPreset === 'youtube-ultra' ? 'slow' : custom.cpuPreset}).
                      </span>
                    </label>
                  ) : null}

                  {stagingStatus ? (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-200">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                      <span>{stagingStatus}</span>
                    </div>
                  ) : null}

                  {actionError ? <p className="text-xs text-red-300">{actionError}</p> : null}
                </section>
              ) : null}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {!job ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#12101B] px-6 py-4">
            <span className="text-[11px] text-[#8D849B]">
              {localPcReady
                ? `Target: Local PC (${activeCaps?.hostname}) · Cloud rendering disabled.`
                : 'Cloud rendering disabled. Connect your Local Windows PC to enable export.'}
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={Boolean(stagingStatus)}
                className="rounded-lg border border-white/12 bg-white/5 px-4 py-2 text-xs font-medium text-[#D8D0E0] hover:bg-white/10 disabled:opacity-40"
              >
                Cancel
              </button>

              {!preflight ? (
                <button
                  type="button"
                  onClick={() => void handleRunPreflight()}
                  disabled={preflightLoading || !localPcReady}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#09090D] hover:bg-amber-400 disabled:opacity-40"
                >
                  {preflightLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>Run Local PC Preflight</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConfirmStartExport()}
                  disabled={
                    Boolean(stagingStatus) ||
                    !localPcReady ||
                    !preflight.canProceed ||
                    (preflight.requiresFallbackAck && !fallbackAck)
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#07110B] hover:bg-emerald-400 disabled:opacity-40"
                >
                  {stagingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {stagingStatus
                      ? 'Syncing to Windows PC...'
                      : `Confirm & Start Local ${preflight.effectiveEncoder === 'nvenc' ? 'RTX GPU' : 'CPU'} Export`}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
