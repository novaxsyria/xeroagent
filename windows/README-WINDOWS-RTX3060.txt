AmberFrame Animation Studio — Local Windows PC (RTX 3060 12GB) Setup Guide
===========================================================================

AmberFrame NEVER renders or encodes video on remote cloud servers.
Choose either Option A (Fastest — connects to the Studio already open in Chrome)
or Option B (Run the entire Studio locally on your Windows PC).

Prerequisites on your Windows PC:
  1. Node.js 22+ (https://nodejs.org/)
  2. FFmpeg with NVENC support (run: winget install Gyan.FFmpeg)
  3. NVIDIA RTX 3060 Game Ready or Studio Driver (nvidia-smi in PATH)
  4. Google Chrome or Microsoft Edge (for GPU-accelerated frame rendering)

OPTION A — Local Windows Render Worker (Works with Remote Studio URL)
  1. In AmberFrame Studio -> click "Export Video".
  2. Click "Download Worker (.mjs)" and "Download Launcher (.bat)" into the same folder.
  3. Double-click "Start-AmberFrame-RTX3060-Worker.bat".
  4. Copy the Pairing Token shown in the Windows console into the Export Studio modal
     and click "Connect to Local Windows PC".
  5. Verify your Windows hostname, RTX 3060 12GB GPU, NVENC p7/VBR/CQ 16 flags,
     click "Run Preflight & Review Export", then explicitly confirm to render locally.

OPTION B — Run the Entire AmberFrame Studio Locally on Windows
  1. Clone/extract the AmberFrame project on your Windows PC.
  2. Double-click "windows\Launch-AmberFrame-Studio.bat".
  3. Studio opens at http://localhost:3000 with direct local RTX 3060 access (no token needed).
