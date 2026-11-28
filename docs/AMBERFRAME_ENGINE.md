# AmberFrame / WHAT IF Shared 2D Animation Engine

This document describes the upgraded shared engine architecture used by **«الرجعة الرابعة»** ("The Fourth Return"), the reference episode **Rewind**, and all future AmberFrame episodes.

## 1. Shared Rig, Depth Layering & Kinematics (`src/engine/rig.tsx`)

- **Camera-Depth Front/Back Layering (`Actor`, `resolveArmSide`)**:
  - Strict SVG painter's order: `far-leg` → `near-leg` → `far-arm` → `torso` (including chest details & hoodie drawstrings) → `near-arm` → `hood-shell` → `head`.
  - **Facing Right (`yaw >= 0`, `facing = +1`)**: Screen-left slot `'L'` sits rear-center on the side torso as the **NEAR** camera-facing arm/leg (drawn IN FRONT of torso); screen-right slot `'R'` sits at the front chest edge as the **FAR** arm/leg (drawn BEHIND torso).
  - **Facing Left (`yaw < 0`, `facing = -1`)**: Screen-right slot `'R'` sits rear-center as the **NEAR** arm/leg (drawn IN FRONT of torso); screen-left slot `'L'` sits at the front chest edge as the **FAR** arm/leg (drawn BEHIND torso).
  - Hoodie drawstrings render inside `torso` so the near arm sweeps cleanly in front of the chest without clipping.
- **Unified Facing & Exact Mirrored Gait Cycles (`walkPose`, `runPose`)**:
  - Both arms and legs derive forward/backward orientation from `pose.facing` (`+1` right, `-1` left) with `b >= 0` (forward elbow flexion) and `b <= 0` (backward knee flexion).
  - Stride phase advances from `x * facing / (stridePixels * scale)` and is computed in camera-relative near/far pairs so left-facing and right-facing walk/run cycles are exact 1:1 horizontal mirrors across the full `0..2π` cycle:
    - When facing right (`+1`), `armL` leads forward opposite `legR` during the `3π/2` half-cycle (and `armR` leads opposite `legL` during `π/2`).
    - When facing left (`-1`), `armR` leads forward opposite `legL` during the corresponding mirrored `3π/2` half-cycle (and `armL` leads opposite `legR` during `π/2`).
  - `LocomotionOptions.loadedArm` accepts `'near' | 'far' | 'L' | 'R'` so carried loads (`'near'`) automatically ride on the camera-facing side in front of the coat in both directions.
- **Hand Geometry, Wrist Continuity & Prop Sockets (`getHandAnchor`, `heldPropL`, `heldPropR`)**:
  - Supports `silverBriefcase`, `phone`, `mug`, `accessCard`, `ironKey`, and `radio` with handle-centered sockets (including mug handle directly at `(0, 0)` inside closed fingers).
  - Seamless wrist cap at `(0, 0)` keeps hands locked within `<= 0.05px` of forearm endpoints at all elbow/wrist angles.
  - Anatomically mirrored thumbs: inward toward the torso in front view (`|yaw| < 0.35`: `'L' → +1`, `'R' → -1`) and forward in `pose.facing` direction in 3/4 and profile views (`|yaw| >= 0.35`), including `open`, `point`, `fist`, and `grip` hands.
  - Explicit `gripState: 'gripping' | 'releasing'` states allow clean hand-to-floor handoffs (e.g., Shot `S26` releases the briefcase from exact `getHandAnchor(pose, 'R').world` before dropping to the floor).
- **Scalp-Anchored Hair (`getHairAnchorMetrics`), Ground-Locked Shadows & Clean Outlines**:
  - Clamps all 8 hairstyle classes (`hood`, `olderHood`, `bunches`, `bob`, `suit`, `greyCoat`, `curls`, `child`) within skull radius `HEAD.r = 62` across full head turns (`yaw ∈ [-1, 1]`).
  - `pose.groundY` pins contact shadows strictly to the platform plane; dark ink outlines (`#111018`) with zero stray yellow halos.
- **Full 52-Character Shared Cast Library & Identity System (`src/engine/characterIdentity.ts`, `src/engine/characterVisuals.tsx`, `LOOKS`)**:
  - All 52 characters (10 «الرجعة الرابعة» core cast + 5 Rewind/AmberFrame reference presets + 37 station/world cast archetypes) share the single `Actor` rig and all 9 core animation states (`idle`, `walk`, `run`, `turn`, `stop`, `talk`, `point`, `react`, `holdProp`), while each carries a distinct, recognizable `CharacterIdentity`:
    - **19 hairstyles** (`texturedCrop`, `weatheredCrop`, `twinBunches`, `sidePart`, `slickBack`, `chinBob`, `tightCurls`, `childTuft`, `highPonytail`, `lowBun`, `longWavy`, `longStraight`, `messySweep`, `buzzCut`, `bald`, `recedingPart`, `curlyBob`, `wavyMedium`, `cleanRound`) with scalp-clamped attachment and optional subtle greying temples.
    - **6 head shapes**, **6 eye shapes** + varied sizes/spacing, **7 brow styles**, **6 nose styles**, **5 mouth styles** (strictly honoring `mouthOpen` lip-sync gating), **9 subtle facial details** (freckles, moles, scars, age lines, dimples, tired under-eyes), **6 facial hair styles**, **9 restrained accessories** (round/rectangular/half-rim glasses, cap, beanie, scarf, earrings, badge), and **8 outfit silhouettes** (`hoodie`, `trench`, `suit`, `jacket`, `cardigan`, `labCoat`, `turtleneck`, `utility`).
  - **Silhouette Readability**: Core episode characters are intentionally separated (`computeIdentitySimilarity < 0.62`, >= 8 distinct hairstyles across the 10 core roles) so every main character reads distinctly even in pure `<Actor silhouette />` mode without clothing color.
  - **Age-Progression Continuity (`deriveAgedIdentity`)**: Same-character age variants (e.g., `tariq` → `olderTariq` +15 years) preserve `baseIdentityId`, head contour, eye shape, nose, mouth, and ear proportions while applying natural aging (grey temples, age lines, weathered hair, scar).
  - **Deterministic Casting & Controlled Persistence**: `generateCharacterIdentity` and `allocateDistinctStoryCast` produce reproducible, collision-free identities for future stories. User customizations in **Cast & Rig Tester** persist via `localStorage` (`saveCharacterIdentityOverride`) and are never randomized during playback or export.

## 2. Visual & Lighting Integrity (`src/engine/light.tsx`, `src/engine/sets/stationSet.tsx`)

- **Feathered Volumetric Light Cones**: `AmberDefs` defines `afConeSoft` (`feGaussianBlur stdDeviation="24"`) applied to all `Cone` lamp beams and train headlamps, paired with soft `LightPool` floor bounce ellipses — eliminating harsh unfiltered triangular overlays.
- **Strict Y-Depth Layering (`sortByDepth`)**: Station benches (`y=827`), background commuters (`776–820`), Station Officer (`819`), Mo (`836`), Grey Coat Man (`845`), and foreground heroes (`855`) are Y-sorted into a single painter's-order list so characters stand naturally behind or in front of benches without clipping.

## 3. Per-Episode Subtitles, Dialogue Audio & Calm Cinematic Soundtrack

- **Configurable Per-Episode Subtitle Policy (`src/engine/subtitles.ts`)**:
  - Supports `{ mode: 'full' }` and `{ mode: 'windowed', maxDurationSec: 30 }`.
  - «الرجعة الرابعة» defaults to the 30-second acceptance window (`t >= 30.000` strictly hidden, crossing cues clamped cleanly at `30.000s`), while «Rewind» defaults to `full` — and the player allows toggling policy per episode without forcing a global cutoff on long stories.
- **Non-Destructive Voice Processing (`scripts/build-voiced-audio.mjs`)**:
  - Original master recording (`public/assets/aistudio/___1___5d770d8c.mp3`) remains byte-for-byte untouched.
  - A sibling processed track (`___1___5d770d8c_voiced.mp3`) applies subtle speaker/channel EQ/pitch profiles strictly to waveform-verified `DIALOGUE_CUES`, keeping all narrator segments bit-identical to the master.
  - Live Preview includes an instant **Cast Voices ↔ Original VO** A/B toggle preserving exact timeline playback position.
- **Calm Cinematic Soundtrack Engine & Live VO Ducking (`src/audio/soundEngine.ts`, `server/exportAudio.ts`, `worker/amberframe-windows-worker.mjs`)**:
  - Defaults permanently to **`soundtrackMode: 'calm-cinematic'`** (with instant **Calm Score ↔ Legacy Noir** A/B toggle in Live Preview and full 1:1 parity in offline export & Windows RTX 3060 worker).
  - Replaces intense sawtooth/percussive synth loops with warm pure-sine/triangle ambient pads through a gentle low-pass filter (`240–500 Hz`), slow breathing LFO (`0.085 Hz`), subtle low sub-drone, restrained bowed string swells, and sparse velvety felt-piano notes with generous silence.
  - Defaults to `14%` SFX and `14%` Music beneath `100%` VO, sitting `-20` to `-32 dB` under narration with smooth real-time RMS speech ducking (`0.56` duck floor) and `1.15s` mood crossfades.
  - Cuts all station ambience and score layers cleanly to digital silence at the verified `00:20.0` time-freeze (`19.95s–26.15s`), introducing only the muted watch heartbeat pulse at `00:26.15`.
  - Supports calm procedural cinematic scoring («الرجعة الرابعة» + all future episodes) and synced stem tracks («Rewind»).

## 4. Verification & QA Workflow

- **Automated Regression Suite**: Run `npm test` (`tsx scripts/qa-regression.ts`) to validate:
  - Left/right contra-lateral kinematics, anatomical elbow/knee flexion, and foot-sliding limits.
  - Silver briefcase socket lock at `02:05.4` (`S20`), `02:12.6` (`S21`), and explicit drop continuity in `S26`.
  - Scalp-anchored hair bounds across `yaw ∈ [-1, 1]` and monotonic platform Y-depth sorting.
  - Feathered lighting (`afConeSoft`) and zero character yellow halos.
  - Per-episode subtitle windowing, `30.000s` cutoff, seeking in both directions, and replay.
  - Strict narrator vs dialogue lip-sync gating and `00:20.0` freeze silence.
  - Full 52-character identity diversity, Core Cast silhouette separation, `tariq` → `olderTariq` age-progression continuity, deterministic generator collision avoidance, and Calm Cinematic acoustic headroom & dead-freeze silence.
  - Full SVG render sweep across all **57 shots** of «الرجعة الرابعة» and all **17 edit segments** of **Rewind** (zero `NaN`s, zero frozen 3-second spans).
- **Interactive Rig, Identity & Silhouette Tester**: Available in the **Cast & Rig Tester** tab (`src/components/CastSheet.tsx`) with Color Full / Face Close-Up / Pure Silhouette audit modes, Controlled Identity Customizer, and Future Story Deterministic Character Generator.
- **Explicit-Only Export Safety**: Live Preview never triggers video rendering or encoding. Exports run only after explicit user confirmation in the **Export Video** modal or via `npm run test:gpu-export -- --confirm`.

## 5. Local Windows PC Only — NVIDIA RTX 3060 GPU Export System (`worker/`, `windows/`, `server/`, `src/export/`)

- **Zero Cloud Rendering (Hard Enforced)**: `detectHostKind` (`server/exportProbe.ts`) detects remote cloud containers (e.g., Cloud Run / AI Studio) and strictly blocks `POST /api/export/start` (`HTTP 403`) on remote servers. AmberFrame never silently falls back to cloud rendering or CPU encoding.
- **Two Local Windows PC Modes**:
  1. **Local Windows Render Worker (`worker/amberframe-windows-worker.mjs` + `windows/Start-AmberFrame-RTX3060-Worker.bat`)**: Zero-dependency Node.js 22+ worker that binds strictly to loopback `127.0.0.1:47831` with a per-session Pairing Token (`X-AmberFrame-Token`) and Chrome Private Network Access headers. Even when the Studio UI is open on a remote URL, all Chromium GPU frame rendering, synchronized 48 kHz audio mixing (including Calm Cinematic score parity), FFmpeg RTX 3060 NVENC encoding, and FFprobe validation execute 100% locally on the user's Windows PC. Downloadable in one click right inside the **Export Video** modal.
  2. **Full Local Windows Studio (`windows/Launch-AmberFrame-Studio.bat`)**: Launches the entire AmberFrame Studio directly on `http://localhost:3000` on the Windows PC with direct RTX 3060 access (no pairing token needed).
- **Clear Separation of GPU Frame Rendering vs NVENC Video Encoding**:
  - **GPU Frame Rendering**: Launches local Windows Chrome/Edge/Chromium with D3D11/ANGLE GPU rasterization flags (`--use-gl=angle --use-angle=d3d11 --enable-gpu-rasterization --enable-zero-copy --enable-accelerated-2d-canvas --ignore-gpu-blocklist`) and inspects WebGL `UNMASKED_RENDERER_WEBGL` inside the render page to verify hardware GPU vs software rasterizer, paired with live `nvidia-smi` `utilization.gpu` (%).
  - **NVENC Video Encoding**: Dynamically probes `ffmpeg -h encoder=h264_nvenc` and encodes with RTX 3060 **YouTube Ultra** (`h264_nvenc`, `-preset p7`, `-tune hq`, `-profile:v high`, `-rc vbr`, `-cq 16`, `-b:v 0`, `-multipass fullres` when supported, `-rc-lookahead 32`, `-spatial-aq 1`, `yuv420p`, BT.709 SDR, AAC-LC `320k` 48 kHz stereo, MP4 `+faststart`), paired with live `nvidia-smi` `utilization.encoder` (%), VRAM, temperature, power, host CPU %, and real Windows PIDs (`worker`, `Chrome`, `FFmpeg`).
- **Shared Across All Current & Future Episodes**: Driven by `EPISODE_EXPORT_REGISTRY` and `GET /api/export/episode-manifest/:episodeId` so every current and future episode automatically inherits the local Windows RTX 3060 pipeline.
- **Explicit-Only Export Safety & FFprobe Verification**: Exports never run automatically. Every finished MP4 is verified locally via `ffprobe` + decode check before reporting success.

## 6. Historical Drama Episode — «الحرب العالمية الأولى | رجعت للبيت… ولقيت العالم تغيّر» (`wwi-homecoming`)

- **Coexistence**: Registered alongside **«الرجعة الرابعة»** (`fourth-return`) and **Rewind** (`rewind`) across the Episode Switcher, Storyboard, Cast & Rig Tester, Live Preview Player, and Local RTX 3060 Export / `.afpack` pipeline.
- **Locked Story Cast & Age Continuity (`src/engine/characterIdentity.ts`, `src/episode/wwiCast.ts`)**: Uses `resolveStoryCast()` to deterministically lock Yusuf (1914 → 1939 +25 yrs via `agedFromRoleKey`), Maryam, Mother, Salem, Baker, and Field Doctor with strict visual separation, Salem's tailor `sleeveThread`, and Yusuf's Salem-mended `pocketPatch`.
- **Period Hand-Socket Props (`src/engine/rig.tsx`)**: Extends the shared hand-socket system with `'breadLoaf'`, `'letter'`, `'notebook'`, `'canteen'`, `'leadType'`, and `'crutch'`.
- **Calm Historical Score & Silence Discipline (`src/audio/soundEngine.ts`, `server/exportAudio.ts`, `worker/amberframe-windows-worker.mjs`)**: Muted felt piano and warm cello swells (`14%` SFX / `14%` Music, zero military drums) with complete musical silence during Mother's opening question (`00:04.8–00:13.0`), Salem's death (`03:58.5–04:08.0`), and Maryam's death letter (`05:28.0–05:50.2`).


