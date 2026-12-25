import cors from 'cors';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import type {
  AspectRatio,
  AudioMood,
  CameraMotion,
  ColorGrade,
  ProviderId,
  TimelineClip,
} from '../src/types/studio.js';
import { ASPECT_RESOLUTIONS } from '../src/types/studio.js';
import {
  CLOUD_VIDEO_MODELS,
  startCloudAiVideoJob,
} from './adapters/cloudVideo.js';
import {
  dispatchExternalVideoProvider,
  dispatchHeyGenAvatar,
  generateShortsStoryboard,
  getProviderKey,
  listProviders,
  removeProviderKey,
  saveProviderKey,
  synthesizeElevenLabsVoice,
  testProviderConnection,
  translateDubScript,
} from './adapters/providers.js';
import {
  RENDERS_DIR,
  UPLOADS_DIR,
  buildSrtContent,
  getFfmpegVersion,
  getRenderJob,
  listRenderJobs,
  registerRenderJob,
  renderCinemaClip,
  renderTimelineServerSide,
  resolveAssetPath,
  transcodeCanvasCaptureToMp4,
} from './ffmpegEngine.js';
import {
  generateConnectedPipeline,
  generateViralSeoPack,
  inspectFinalVideoMp4,
} from './pipelineEngine.js';

const app = express();
const PORT = Number(process.env.API_PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use('/renders', express.static(RENDERS_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
    const safeBase = path
      .basename(file.originalname || 'upload', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 250 * 1024 * 1024 } });

app.get('/api/health', async (_req, res) => {
  const ffmpegVersion = await getFfmpegVersion();
  res.json({
    ok: true,
    service: 'KinoForge Studio Render Server',
    ffmpeg: ffmpegVersion,
    renderJobs: listRenderJobs().length,
  });
});

// 7-Step Connected AI Video Production Pipeline (Steps 01 -> 06)
app.post('/api/pipeline/generate', async (req, res) => {
  try {
    const {
      topic = '',
      language = 'ar',
      aspectRatio = '9:16',
      style = 'cinema-trailer',
    } = req.body as {
      topic?: string;
      language?: 'en' | 'ar';
      aspectRatio?: AspectRatio;
      style?: 'cinema-trailer' | 'viral-story' | 'product-film' | 'documentary';
    };

    const plan = await generateConnectedPipeline({
      topic,
      language,
      aspectRatio,
      style,
    });
    res.json({ plan });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 100% Free Real-Motion Three.js PBR + UnrealBloomPass 3D Cinema Movie Renderer (Zero Paid APIs, Zero Static Stills)
app.post('/api/generate/free-3d-movie', (_req, res) => {
  const id = `free3d-${Date.now()}`;
  const outFilename = `${id}.mp4`;
  const outPath = path.join(RENDERS_DIR, outFilename);
  const job = {
    id,
    title: 'HORIZON ZERO — Ultimate 3D PBR + Bloom CinemaScope (Free)',
    status: 'rendering' as const,
    progress: 12,
    format: 'mp4' as const,
    width: 1280,
    height: 720,
    fps: 24,
    engine: 'ffmpeg-cinema' as const,
    durationSec: 16,
    logs: ['Launching 4-way parallel Three.js PBR + UnrealBloomPass renderer (0% static stills)...'],
    createdAt: new Date().toISOString(),
  };
  registerRenderJob(job);

  const scriptPath = path.resolve(process.cwd(), 'server', 'webgl3d', 'renderUltimateMovie.py');
  import('node:child_process').then(({ spawn }) => {
    const proc = spawn('python3', [scriptPath, outPath]);
    proc.stdout.on('data', (chunk: Buffer) => {
      const line = chunk.toString().trim();
      if (line) {
        job.logs = [...job.logs.slice(-10), line];
        if (line.includes('Act ')) job.progress = Math.min(88, job.progress + 18);
      }
    });
    proc.on('close', (code) => {
      if (code === 0) {
        import('node:fs').then((fsMod) => {
          const stat = fsMod.statSync(outPath);
          job.outputUrl = `/renders/${outFilename}`;
          job.fileSizeBytes = stat.size;
          job.progress = 100;
          job.status = 'completed';
          job.completedAt = new Date().toISOString();
          job.logs.push(`Free 3D CinemaScope Movie ready (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
        });
      } else {
        job.status = 'failed';
        job.error = `3D renderer exited with code ${code}`;
      }
    });
  });

  res.status(202).json({ job });
});

// 100% Free Pixar 3D Long-Form Story Renderer (Vertical 9:16 up to 3 min / Horizontal 16:9 up to 15 min)
app.post('/api/generate/pixar-longform', (req, res) => {
  const { mode = 'vertical', maxDurationSec } = (req.body || {}) as {
    mode?: 'vertical' | 'horizontal';
    maxDurationSec?: number;
  };
  const safeMode = mode === 'horizontal' ? 'horizontal' : 'vertical';
  const maxLimit = safeMode === 'horizontal' ? 900 : 180;
  const clampedDur = Math.max(30, Math.min(maxLimit, Number(maxDurationSec) || maxLimit));
  const id = `pixar-${safeMode}-${Date.now()}`;
  const outFilename = `${id}.mp4`;
  const outPath = path.join(RENDERS_DIR, outFilename);

  const job = {
    id,
    title:
      safeMode === 'horizontal'
        ? `Pixar 3D Full Story (16:9 · up to ${Math.round(clampedDur / 60)}m)`
        : `Pixar 3D Vertical Story (9:16 · up to ${Math.round(clampedDur / 60)}m)`,
    status: 'rendering' as const,
    progress: 10,
    format: 'mp4' as const,
    width: safeMode === 'horizontal' ? 1280 : 720,
    height: safeMode === 'horizontal' ? 720 : 1280,
    fps: 24,
    engine: 'ffmpeg-cinema' as const,
    durationSec: clampedDur,
    logs: [`Launching 4-core Pixar 3D Long-Form renderer (${safeMode}, max ${clampedDur}s)...`],
    createdAt: new Date().toISOString(),
  };
  registerRenderJob(job);

  const scriptPath = path.resolve(process.cwd(), 'server', 'webgl3d', 'renderPixarLongForm.py');
  import('node:child_process').then(({ spawn }) => {
    const proc = spawn('python3', [
      scriptPath,
      '--mode',
      safeMode,
      '--max-duration',
      String(clampedDur),
      '--out',
      outPath,
    ]);
    proc.stdout.on('data', (chunk: Buffer) => {
      const line = chunk.toString().trim();
      if (line) {
        job.logs = [...job.logs.slice(-10), line];
        job.progress = Math.min(92, job.progress + 18);
      }
    });
    proc.on('close', (code) => {
      if (code === 0) {
        import('node:fs').then((fsMod) => {
          const stat = fsMod.statSync(outPath);
          job.outputUrl = `/renders/${outFilename}`;
          job.fileSizeBytes = stat.size;
          job.progress = 100;
          job.status = 'completed';
          job.completedAt = new Date().toISOString();
          job.logs.push(`Pixar 3D ${safeMode} MP4 ready (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
        });
      } else {
        job.status = 'failed';
        job.error = `Pixar long-form renderer exited with code ${code}`;
      }
    });
  });

  res.status(202).json({ job });
});

// Step 07: Final Exported MP4 Inspection (Gemini 3 Flash Video+Audio Multimodal QC + FFprobe Audit)
app.post('/api/pipeline/qc-video', async (req, res) => {
  try {
    const { videoUrl, language = 'ar' } = req.body as {
      videoUrl?: string;
      language?: 'en' | 'ar';
    };
    if (!videoUrl) {
      res.status(400).json({ error: 'videoUrl is required to run Step 07 MP4 QC.' });
      return;
    }
    const report = await inspectFinalVideoMp4({ videoUrl, language });
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Live Google-Search-Grounded Trending Hashtags & Viral SEO Publishing Pack (YouTube 16:9 + Shorts/Reels/TikTok 9:16)
app.post('/api/pipeline/seo-pack', async (req, res) => {
  try {
    const { topic = 'قصة حمزة وأنس — الصدق بينجّي', language = 'ar', region = 'Egypt & MENA' } = (req.body || {}) as {
      topic?: string;
      language?: 'ar' | 'en';
      region?: string;
    };
    const pack = await generateViralSeoPack({ topic, language, region });
    res.json({ pack });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Unified multi-model cloud AI video catalog (fal.ai + Replicate)
app.get('/api/models', (_req, res) => {
  const models = CLOUD_VIDEO_MODELS.map((m) => ({
    ...m,
    configured: Boolean(getProviderKey(m.provider)),
  }));
  res.json({ models });
});

// Real async generative AI video endpoint (NO fake still-image fallback)
app.post('/api/generate/cloud-video', async (req, res) => {
  const {
    modelId = 'fal-kling-21-t2v',
    prompt = '',
    aspectRatio = '16:9',
    duration = 5,
    assetUrl,
  } = req.body as {
    modelId?: string;
    prompt?: string;
    aspectRatio?: AspectRatio;
    duration?: number;
    assetUrl?: string;
  };

  if (!prompt.trim()) {
    res.status(400).json({ error: 'Prompt is required to generate real AI video.' });
    return;
  }

  const model = CLOUD_VIDEO_MODELS.find((m) => m.id === modelId);
  if (!model) {
    res.status(400).json({ error: `Unknown model: ${modelId}` });
    return;
  }

  if (!getProviderKey(model.provider)) {
    const envVar = model.provider === 'fal-ai' ? 'FAL_KEY' : 'REPLICATE_API_TOKEN';
    res.status(400).json({
      error: `${model.name} requires ${envVar}. Open Providers to add your key (no fake still-image fallback).`,
      needsKey: model.provider,
    });
    return;
  }

  const spec = ASPECT_RESOLUTIONS[aspectRatio]?.hd ?? ASPECT_RESOLUTIONS['16:9'].hd;
  const id = `ai-${model.id}-${Date.now()}`;
  const job = {
    id,
    title: `${model.name.split(' (')[0]} · ${prompt.slice(0, 32)}`,
    status: 'queued' as const,
    progress: 5,
    format: 'mp4' as const,
    width: spec.width,
    height: spec.height,
    fps: 24,
    engine: 'provider-api' as const,
    durationSec: duration,
    logs: [`Queued real GPU video generation on ${model.name}...`],
    createdAt: new Date().toISOString(),
  };
  registerRenderJob(job);

  const imageFilePath = model.mode === 'image-to-video' && assetUrl ? resolveAssetPath(assetUrl) : undefined;

  // Fire async GPU queue + polling loop without blocking HTTP response
  void startCloudAiVideoJob({
    modelId,
    prompt,
    aspectRatio,
    duration,
    imageFilePath,
    job,
    rendersDir: RENDERS_DIR,
  }).catch((err: Error) => {
    job.status = 'failed';
    job.error = err.message;
    job.logs.push(err.message);
  });

  res.status(202).json({ job });
});

// Provider vault endpoints
app.get('/api/providers', (_req, res) => {
  res.json({ providers: listProviders() });
});

app.post('/api/providers/configure', (req, res) => {
  try {
    const { id, apiKey } = req.body as { id?: ProviderId; apiKey?: string };
    if (!id || !apiKey) {
      res.status(400).json({ error: 'Provider id and apiKey are required.' });
      return;
    }
    const updated = saveProviderKey(id, apiKey);
    res.json({ provider: updated, providers: listProviders() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/providers/test', async (req, res) => {
  const { id } = req.body as { id?: ProviderId };
  if (!id) {
    res.status(400).json({ error: 'Provider id is required.' });
    return;
  }
  const result = await testProviderConnection(id);
  res.json(result);
});

app.delete('/api/providers/:id', (req, res) => {
  removeProviderKey(req.params.id as ProviderId);
  res.json({ providers: listProviders() });
});

// Avatar cloud/local MP4 generation
app.post('/api/generate/avatar', async (req, res) => {
  try {
    const {
      presenterName = 'Daniel Mercer',
      presenterUrl = '/assets/avatar-host.jpg',
      script = 'Welcome to KinoForge Studio.',
      duration = 6,
      aspectRatio = '16:9',
      quality = 'hd',
    } = req.body as {
      presenterName?: string;
      presenterUrl?: string;
      script?: string;
      duration?: number;
      aspectRatio?: AspectRatio;
      quality?: 'hd' | 'fhd';
    };

    const heygen = await dispatchHeyGenAvatar({ script });
    const spec = ASPECT_RESOLUTIONS[aspectRatio]?.[quality] ?? ASPECT_RESOLUTIONS['16:9'].hd;
    const job = await renderCinemaClip({
      title: `Avatar · ${presenterName}`,
      assetUrl: presenterUrl,
      cameraMotion: 'dolly-in',
      colorGrade: 'portra-warm',
      duration: Math.min(15, Math.max(3, Number(duration) || 6)),
      width: spec.width,
      height: spec.height,
      fps: 24,
      audioMood: 'warm-documentary',
      captionOverlay: script.slice(0, 68),
      letterbox: false,
    });
    job.logs.unshift(heygen.message);
    res.json({ job, providerNote: heygen.message, externalJobId: heygen.externalJobId });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Asset uploads (images, video B-roll, voiceover audio)
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file provided.' });
    return;
  }
  res.json({
    url: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
  });
});

// 1. Cinema AI shot generation (BYOK router + instant local FFmpeg H.264 clip)
app.post('/api/generate/cinema', async (req, res) => {
  try {
    const {
      prompt = 'Cinematic volcanic dunes at golden hour',
      provider = 'local-ffmpeg',
      aspectRatio = '16:9',
      cameraMotion = 'dolly-in',
      colorGrade = 'kodak-2383',
      duration = 5,
      fps = 24,
      assetUrl = '/assets/movie-mars-citadel.jpg',
      audioMood = 'zimmer-braam',
      quality = 'hd',
      letterbox = true,
    } = req.body as {
      prompt?: string;
      provider?: ProviderId;
      aspectRatio?: AspectRatio;
      cameraMotion?: CameraMotion;
      colorGrade?: ColorGrade;
      duration?: number;
      fps?: number;
      assetUrl?: string;
      audioMood?: AudioMood;
      quality?: 'hd' | 'fhd';
      letterbox?: boolean;
    };

    const spec = ASPECT_RESOLUTIONS[aspectRatio]?.[quality] ?? ASPECT_RESOLUTIONS['16:9'].hd;
    const providerDispatch = await dispatchExternalVideoProvider({
      provider,
      prompt,
      aspectRatio,
      duration,
      rendersDir: RENDERS_DIR,
    });

    const job = await renderCinemaClip({
      title: prompt.slice(0, 46),
      assetUrl,
      cameraMotion,
      colorGrade,
      duration: Math.min(15, Math.max(2, Number(duration) || 5)),
      width: spec.width,
      height: spec.height,
      fps: Number(fps) || 24,
      audioMood,
      letterbox,
    });

    job.logs.unshift(providerDispatch.message);

    res.json({
      job,
      providerNote: providerDispatch.message,
      externalJobId: providerDispatch.externalJobId,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 2. Shorts & Faceless script + storyboard generator
app.post('/api/generate/shorts', async (req, res) => {
  try {
    const { topic, tone = 'viral-hook', sceneCount = 4 } = req.body as {
      topic?: string;
      tone?: 'documentary' | 'viral-hook' | 'luxury-editorial' | 'tech-explainer';
      sceneCount?: number;
    };

    const result = generateShortsStoryboard({
      topic: topic || 'Why 24fps Cinema Still Feels Magical',
      tone,
      sceneCount,
    });

    const combinedNarration = result.scenes.map((s) => s.narration).join(' ');
    const voiceFile = `voice-${Date.now()}.mp3`;
    const voiceResult = await synthesizeElevenLabsVoice(
      combinedNarration,
      undefined,
      path.join(RENDERS_DIR, voiceFile),
    );

    res.json({
      ...result,
      voiceUrl: voiceResult.audioPath ? `/renders/${voiceFile}` : undefined,
      voiceProvider: voiceResult.usedProvider,
      voiceNote: voiceResult.note,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 3. Avatar & Dubbing translation + voiceover endpoint
app.post('/api/generate/dub', async (req, res) => {
  try {
    const { script = '', targetLanguage = 'es-ES', voiceId } = req.body as {
      script?: string;
      targetLanguage?: string;
      voiceId?: string;
    };

    const dubbedScript = translateDubScript(script, targetLanguage);
    const voiceFile = `dub-${Date.now()}.mp3`;
    const voiceResult = await synthesizeElevenLabsVoice(
      dubbedScript,
      voiceId,
      path.join(RENDERS_DIR, voiceFile),
    );

    res.json({
      targetLanguage,
      dubbedScript,
      voiceUrl: voiceResult.audioPath ? `/renders/${voiceFile}` : undefined,
      voiceProvider: voiceResult.usedProvider,
      voiceNote: voiceResult.note,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 4. Master Export: Browser Canvas WebM -> FFmpeg H.264 MP4
app.post('/api/render/transcode', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No canvas capture video uploaded.' });
      return;
    }

    const title = String(req.body.title || 'KinoForge Master Cut');
    const width = Number(req.body.width || 1280);
    const height = Number(req.body.height || 720);
    const fps = Number(req.body.fps || 30);
    const durationSec = Number(req.body.durationSec || 6);
    const audioMood = (req.body.audioMood as AudioMood) || 'zimmer-braam';

    const job = await transcodeCanvasCaptureToMp4({
      inputPath: req.file.path,
      title,
      width,
      height,
      fps,
      durationSec,
      audioMood,
    });

    res.json({ job });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 5. Server-side pure FFmpeg Timeline render (works headlessly too)
app.post('/api/render/timeline', async (req, res) => {
  try {
    const {
      title = 'Timeline Master Cut',
      clips = [],
      aspectRatio = '16:9',
      quality = 'hd',
      fps = 24,
      audioMood = 'zimmer-braam',
      letterbox = false,
    } = req.body as {
      title?: string;
      clips?: TimelineClip[];
      aspectRatio?: AspectRatio;
      quality?: 'hd' | 'fhd';
      fps?: number;
      audioMood?: AudioMood;
      letterbox?: boolean;
    };

    const spec = ASPECT_RESOLUTIONS[aspectRatio]?.[quality] ?? ASPECT_RESOLUTIONS['16:9'].hd;
    const job = await renderTimelineServerSide({
      title,
      clips,
      width: spec.width,
      height: spec.height,
      fps,
      audioMood,
      letterbox,
    });

    res.json({ job });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// 6. Export SRT subtitles
app.post('/api/export/srt', (req, res) => {
  const { clips = [] } = req.body as { clips?: TimelineClip[] };
  const srt = buildSrtContent(clips);
  res.setHeader('Content-Type', 'application/x-subrip; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kinoforge-subtitles.srt"');
  res.send(srt);
});

// Render jobs inspection
app.get('/api/render/jobs', (_req, res) => {
  res.json({ jobs: listRenderJobs() });
});

app.get('/api/render/jobs/:id', (req, res) => {
  const job = getRenderJob(req.params.id);
  if (!job) {
    res.status(404).json({ error: 'Render job not found.' });
    return;
  }
  res.json({ job });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[KinoForge API] Listening on http://127.0.0.1:${PORT}`);
});
