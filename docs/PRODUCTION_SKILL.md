# AmberFrame Reusable Production Skill

Follow these verified production rules whenever adapting a new story into an AmberFrame / WHAT IF 2D episode. Every rule below reflects engine-level fixes validated against both **«الرجعة الرابعة»** and **Rewind**.

## 1. Audio-First Timeline & Voice Rules
1. **Derive Timestamps from the Actual Waveform**: Run `ffmpeg silencedetect` on the supplied voiceover before locking shot cuts, freeze frames, or dialogue cues. Never hardcode guessed beat timestamps.
2. **Preserve the Original Narrator Master**: Keep the uploaded voiceover untouched. Keep narration off-screen (`mouthOpen: 0`); enable lip-sync strictly on `DIALOGUE_CUES` explicitly tagged to an on-screen speaker.
3. **Distinct Character Dialogue (Non-Destructive)**: When a story arrives as a single master voiceover, generate a separate voiced copy (`*_voiced.mp3`) using `ffmpeg` that processes ONLY verified dialogue slices while copying narrator slices untouched, and wire an instant **Original ↔ Processed** toggle in the player.
4. **Calm Cinematic Background Music & Freeze Sync**: Default permanently to `'calm-cinematic'` (warm low-pass ambient pads, sparse felt piano with generous silence, subtle sub-drone & restrained strings; zero harsh sawtooth or intrusive beats) at `14%` SFX and `14%` Music beneath `100%` VO (`-20` to `-32 dB` under narration with real-time RMS speech ducking). Preserve smooth `1.15s` mood crossfades and align dead-silence cuts to exact visual onsets (e.g., `00:20.0` freeze).

## 2. Shared Rig, Character Identity Diversity, Locomotion & Held-Prop Rules
1. **Distinct Character Identities & Silhouette Discipline**: Every cast member MUST have a distinct, stable `CharacterIdentity` (`src/engine/characterIdentity.ts`) with intentional restraint (avoid piling every accessory/detail onto one face). Allocate new story casts via `allocateDistinctStoryCast` so main characters stay visually distinct (`computeIdentitySimilarity < 0.60`) even as pure silhouettes (`<Actor silhouette />`) without clothing color.
2. **Age-Progression Continuity**: When the same character appears at multiple ages, derive older/younger variants via `deriveAgedIdentity` (`baseIdentityId`) so core head shape, eyes, nose, mouth, and ears remain unmistakably the same person while age markers evolve naturally.
3. **Camera-Depth Arm & Leg Layering**: Never bypass `Actor`'s near/far painter's order (`far-leg → near-leg → far-arm → torso → near-arm → head`). When facing right (`yaw >= 0`), `'L'` is the near camera-side arm; when facing left (`yaw < 0`), `'R'` is the near camera-side arm. Use `resolveArmSide('near', facing)` (or `loadedArm: 'near'`) so carried props stay cleanly visible in front of the torso in both directions.
4. **Mirrored Left/Right Gait Cycles**: Always use `walkPose` / `runPose` rather than hand-keyed limb swaps. Both cycles compute gait in near/far pairs so left and right walks/runs are exact 1:1 horizontal mirrors across all phases (`armL` leads forward facing right; `armR` leads forward on the mirrored phase facing left) with anatomical forward elbow flexion (`b >= 0`) and backward knee flexion (`b <= 0`).
5. **Never Detach Held Props**: Attach every carried prop (`silverBriefcase`, `phone`, `mug`, `radio`, `accessCard`, `ironKey`) through `pose.heldPropL` / `pose.heldPropR` and `handKind: 'grip'`. Every socketed prop places its handle directly at `(0, 0)` inside closed fingers.
6. **Explicit Release & Placement Continuity**: When a character sets down or drops a prop, transition cleanly across three states (`gripping` → `releasing` with `handKind: 'open'` → `dropped`), spawning the independent floor prop at exact `getHandAnchor(releasePose, side).world`.
7. **Anatomical Hands, Scalp-Anchored Hair & Clean Outlines**: Keep wrist caps continuous (`<= 0.05px` gap), thumbs inward in front view (`|yaw| < 0.35`) and facing-aligned in 3/4/profile views, hair clamped to `HEAD.r = 62`, and clean `#111018` outlines across all 52 shared characters.

## 3. Lighting, Depth & Storytelling Discipline
1. **Feathered Light Only**: Use `Cone` (backed by `afConeSoft`) paired with `LightPool` floor bounces. Avoid unfiltered sharp polygonal light streaks.
2. **Y-Sort Every Grounded Layer**: Pass benches, props, crowd characters, and foreground actors through `sortByDepth` keyed on true foot/base Y coordinates.
3. **3-Second Visual Progression**: Every shot longer than 3 seconds must include meaningful visual evolution at least every 3 seconds (camera push/pan, posture shift, gaze change, environmental beat, or insert reveal).
4. **Per-Episode Subtitle Policy**: Configure `SubtitlePolicy` (`full` vs `windowed`) per episode via `src/engine/subtitles.ts`. Never apply a 30-second cutoff globally across episodes unless explicitly requested for that episode.

## 4. Mandatory Pre-Delivery QA Gate
1. Run `npm test` (`tsx scripts/qa-regression.ts`) and verify 100% pass across rendered-SVG visual geometry checks, 52-character identity & silhouette diversity, age-progression continuity, Calm Cinematic acoustic headroom & freeze silence, both episodes, and read-only GPU export encoder validation.
2. Rasterize and visually inspect multi-frame contact sheets (face close-ups, pure silhouettes, left/right walk/run cycles, held props, and Cast & Rig Tester UI) in Chromium, plus measure rendered Calm Cinematic vs VO RMS/peak headroom via FFmpeg — mathematical checks alone are insufficient.
3. Run TypeScript lint (`npm run lint`) and production build (`npm run build`), and verify served Live Preview and read-only `/api/export/capabilities` routes (`200 OK`).
4. Never trigger automatic or background exports during Live Preview, code edits, or project reopen.

## 5. Local Windows PC Only — NVIDIA RTX 3060 Publishing Rules (Explicit Approval Only)
1. **Never Render on Remote Cloud Servers**: All Chromium frame rendering, audio mixing, FFmpeg encoding, and FFprobe verification MUST execute locally on the user's Windows PC (via `windows/Launch-AmberFrame-Studio.bat` or `windows/Start-AmberFrame-RTX3060-Worker.bat` connected on `127.0.0.1:47831`).
2. **Verify Both GPU Rendering & NVENC Encoding Separately**: Confirm Chromium WebGL hardware GPU acceleration (`UNMASKED_RENDERER_WEBGL` + `utilization.gpu`) separately from RTX 3060 NVENC hardware encoding (`h264_nvenc` + `utilization.encoder`). Never claim local GPU rendering works until verified on the actual Windows host.
3. **Register Every Episode**: Add new episodes to `EPISODE_EXPORT_REGISTRY` (`src/export/exportTypes.ts`) so `GET /api/export/episode-manifest/:episodeId` automatically serves them to the Local Windows Render Worker.
4. **Preserve Maximum YouTube Quality**: Export at native `24` fps without frame interpolation (`1080p` native 1:1 master, optional `1440p`/`4K` honestly labeled as Lanczos-upscaled), `h264_nvenc` `p7` uncapped `vbr` `cq 16`, `multipass fullres` if supported, `yuv420p`, BT.709 SDR, AAC-LC 320 kbps 48 kHz stereo, `+faststart`. Never silently fall back to CPU encoding or auto-export without explicit confirmation.


