# Cyber Pantheon VTuber Studio

A PWA-capable 2D & 3D VTuber Studio built for **Cyber Pantheon** (`製作委員會`), inspired by VTube Studio (2D layered rigging) and VRoid / Reze Studio (3D WebGL stylized toon avatar).

## Features
- **Installable PWA**: `manifest.webmanifest` + offline Service Worker (`sw.js`).
- **Instant 2D / 3D Startup Flow**: Choose **2D Mode** or **3D Mode**, pick **V1: Gemini (哈基米)**, and enter the studio immediately.
- **Real-Time Tracking**: Local MediaPipe `FaceLandmarker` webcam tracking with graceful **Mouse Follow** and **Auto Demo** fallback when no webcam is present.
- **Stage Backgrounds**: Transparent alpha, Chroma Key Green (`#00FF00`), Magenta (`#FF00FF`), Solid Color, and Custom Image Upload.
- **Expression Hotkeys (`1`–`6`) & Sliders**: Smile, Wink, Surprised, Blush, Starry Hype, Physics Bounce, Zoom & Pan.
- **OBS Zero-Install Integration**: BroadcastChannel + PeerJS WebRTC Receiver URL (`?mode=receiver&room=XXXX`) with transparent background for OBS Browser Source, plus Window Capture + Chroma Key fallback instructions.
- **Pure Single-Language UI**: `zh-TW` / `en` / `ja` + Desktop & Mobile RWD.

## Development
```bash
npm install
npm run dev
npm run build
```
