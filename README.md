# KinoForge Studio

An all-in-one full-stack AI & FFmpeg video generation studio built with **React + TypeScript + Vite**, an **Express 5** render API, a **60fps HTML5 Canvas + WebAudio compositor**, and a real **FFmpeg H.264 MP4 mastering engine** with pluggable BYOK AI adapters.

## Studio Modes

1. **Cinema AI (Text-to-Video & Image-to-Video)**
   - Shot prompt director, reference keyframe picker + custom image uploads (`/api/upload`).
   - Camera trajectories (`Dolly In/Out`, `Pan Left/Right`, `Crane Up`, `Orbit Drift`), Kodak 2383 / Portra / Teal Tungsten / Noir Silver LUTs, 35mm film grain, and 24/30/60fps controls.
   - Pluggable BYOK router for **Google Veo (Gemini API)**, **OpenAI Sora**, **Runway Gen-4 Turbo**, and **Kling AI**, plus the built-in **Local FFmpeg Cinema Engine** for instant zero-key H.264 MP4 shot rendering.

2. **Viral Shorts / Faceless Engine**
   - Topic-to-storyboard generator (`/api/generate/shorts`) with tone presets (`Viral Hook`, `Documentary`, `Luxury Editorial`, `Tech Explainer`).
   - Word-by-word kinetic karaoke captions (`Hormozi Bold`, `Amber Highlight`, `Editorial Serif`, `Minimal Bar`), browser voiceover preview, optional ElevenLabs multilingual TTS, and `.SRT` subtitle download.

3. **Programmatic Motion Lab**
   - Five deterministic 60fps animated motion templates (`Kinetic Title`, `KPI Data Reveal`, `Product Launch`, `Split Compare`, `Lower Third`) with easing curves (`Expo Out`, `Cubic Smooth`, `Spring Snap`), live JSON props editing, and surface palettes.

4. **AI Avatar & Multilingual Dubbing**
   - Studio presenter portrait upload, `Studio Close-Up` and `B-Roll + PiP Host` framing, audio-reactive waveform visualization, lower-third nameplate, and multilingual dub localization (`EN`, `ES`, `FR`, `AR`, `DE`, `JA`) with HeyGen & ElevenLabs adapters.

5. **Unified Multi-Track Timeline & Master Export**
   - Interactive `V1 Video`, `T1 Overlay`, and `A1 Audio` tracks with playhead scrubbing, clip trimming, duplication, zoom, and keyboard shortcuts (`Space` Play/Pause, `←/→` step frame).
   - Dual MP4 export: **Direct Server FFmpeg Timeline Render** (`/api/render/timeline`) and **Frame-Exact Canvas Capture + FFmpeg libx264 Transcode** (`/api/render/transcode`), plus `.SRT` export (`/api/export/srt`).

## Quick Start

### Prerequisites
- Node.js 20+
- FFmpeg installed on `PATH` (`ffmpeg -version`)

### Install & Run
```bash
npm install
npm run dev
```

- Frontend Studio UI: `http://localhost:5173`
- Backend FFmpeg Render API: `http://localhost:3001`

### Optional BYOK Environment Variables
You can configure keys inside the UI (**Providers** modal) or export environment variables before running the server:
- `GEMINI_API_KEY` — Google Veo 2.0
- `OPENAI_API_KEY` — OpenAI Sora
- `RUNWAY_API_KEY` — Runway Gen-4 Turbo
- `KLING_API_KEY` — Kling AI
- `ELEVENLABS_API_KEY` — ElevenLabs Multilingual Voice
- `HEYGEN_API_KEY` — HeyGen Avatar & Lip-Sync
