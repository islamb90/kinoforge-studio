import {
  Clapperboard,
  Download,
  Film,
  Flame,
  Frame,
  KeyRound,
  Layers,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Sliders,
  UserSquare2,
  Volume2,
  VolumeX,
  Workflow,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AvatarInspector } from './components/AvatarInspector';
import { CinemaInspector, type CloudVideoModelWithStatus } from './components/CinemaInspector';
import { ExportModal } from './components/ExportModal';
import { MotionInspector } from './components/MotionInspector';
import { PipelineInspector } from './components/PipelineInspector';
import { ProvidersModal } from './components/ProvidersModal';
import { ShortsInspector } from './components/ShortsInspector';
import { TimelineDock } from './components/TimelineDock';
import {
  StudioAudioBed,
  formatTimecode,
  getCachedVideo,
  preloadStudioImages,
  renderStudioFrame,
  syncTimelineVideos,
} from './engine/canvasCompositor';
import { MOVIE_TRAILER_PRESETS, type MovieTrailerPreset } from './engine/moviePresets';
import type {
  AspectRatio,
  AudioMood,
  AvatarConfig,
  CameraMotion,
  CaptionStyle,
  ColorGrade,
  MotionConfig,
  ProviderId,
  ProviderInfo,
  RenderJob,
  ShortsScene,
  StudioMode,
  TimelineClip,
} from './types/studio';
import { ASPECT_RESOLUTIONS } from './types/studio';

const INITIAL_PRESET = MOVIE_TRAILER_PRESETS[0];
const INITIAL_CLIPS: TimelineClip[] = INITIAL_PRESET.clips;

function repackVideoTrack(clips: TimelineClip[]): TimelineClip[] {
  const video = clips
    .filter((c) => c.track === 'video')
    .sort((a, b) => a.startTime - b.startTime);
  let cursor = 0;
  const packedVideo = video.map((clip) => {
    const next = { ...clip, startTime: Number(cursor.toFixed(2)) };
    cursor += clip.duration;
    return next;
  });
  const others = clips.filter((c) => c.track !== 'video').map((c) => {
    if (c.track === 'audio' && c.sourceType === 'audio-bed') {
      return { ...c, startTime: 0, duration: Math.max(4, Number(cursor.toFixed(2))) };
    }
    return c;
  });
  return [...packedVideo, ...others];
}

export function App() {
  const [mode, setMode] = useState<StudioMode>('pipeline');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [clips, setClips] = useState<TimelineClip[]>(INITIAL_CLIPS);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(INITIAL_CLIPS[0].id);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [currentTime, setCurrentTime] = useState(1.2);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [showLetterbox, setShowLetterbox] = useState(true);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioMood, setAudioMood] = useState<AudioMood>(INITIAL_PRESET.audioMood);

  const [rightTab, setRightTab] = useState<'renders' | 'inspector'>('renders');
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [cloudModels, setCloudModels] = useState<CloudVideoModelWithStatus[]>([]);
  const [renderJobs, setRenderJobs] = useState<RenderJob[]>([]);
  const [serverFfmpeg, setServerFfmpeg] = useState<string>('Checking FFmpeg...');

  const [showProvidersModal, setShowProvidersModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [exportStage, setExportStage] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioBedRef = useRef<StudioAudioBed | null>(null);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const autoAddedJobsRef = useRef<Set<string>>(new Set());

  const totalDuration = useMemo(() => {
    const videoDur = clips
      .filter((c) => c.track === 'video')
      .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
    return Math.max(4, Number(videoDur.toFixed(2)));
  }, [clips]);

  const canvasSize = useMemo(() => {
    if (aspectRatio === '9:16') return { width: 540, height: 960 };
    if (aspectRatio === '1:1') return { width: 720, height: 720 };
    return { width: 960, height: 540 };
  }, [aspectRatio]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Preload built-in assets on mount
  useEffect(() => {
    preloadStudioImages([
      '/assets/movie-mars-citadel.jpg',
      '/assets/movie-cyber-chase.jpg',
      '/assets/movie-samurai-snow.jpg',
      '/assets/movie-ocean-storm.jpg',
      '/assets/cinema-desert.jpg',
      '/assets/cinema-pavilion.jpg',
      '/assets/shorts-tokyo.jpg',
      '/assets/avatar-host.jpg',
    ]);
    audioBedRef.current = new StudioAudioBed();
    return () => {
      audioBedRef.current?.stop();
    };
  }, []);

  const refreshBackendState = useCallback(async () => {
    try {
      const [healthRes, provRes, jobsRes, modelsRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/providers'),
        fetch('/api/render/jobs'),
        fetch('/api/models'),
      ]);
      if (healthRes.ok) {
        const h = await healthRes.json();
        setServerFfmpeg(h.ffmpeg || 'FFmpeg Ready');
      }
      if (provRes.ok) {
        const p = await provRes.json();
        setProviders(p.providers || []);
      }
      if (modelsRes.ok) {
        const m = await modelsRes.json();
        setCloudModels(m.models || []);
      }
      if (jobsRes.ok) {
        const j = await jobsRes.json();
        setRenderJobs(j.jobs || []);
      }
    } catch {
      setServerFfmpeg('API offline');
    }
  }, []);

  useEffect(() => {
    refreshBackendState();
  }, [refreshBackendState]);

  // Poll live GPU jobs every 2.5s while any cloud job is queued/rendering
  useEffect(() => {
    const hasActiveJob = renderJobs.some((j) => j.status === 'queued' || j.status === 'rendering');
    if (!hasActiveJob) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/render/jobs');
        if (!res.ok) return;
        const data = (await res.json()) as { jobs: RenderJob[] };
        const latest = data.jobs || [];
        setRenderJobs(latest);
        for (const job of latest) {
          if (
            job.engine === 'provider-api' &&
            job.status === 'completed' &&
            job.outputUrl &&
            !autoAddedJobsRef.current.has(job.id)
          ) {
            autoAddedJobsRef.current.add(job.id);
            getCachedVideo(job.outputUrl);
            const newId = `ai-vid-${Date.now()}`;
            setClips((prev) => {
              const end = prev
                .filter((c) => c.track === 'video')
                .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
              return repackVideoTrack([
                ...prev,
                {
                  id: newId,
                  name: job.title.slice(0, 26),
                  track: 'video',
                  sourceType: 'cinema',
                  startTime: end,
                  duration: job.durationSec || 5,
                  videoUrl: job.outputUrl,
                  colorGrade: 'clean-rec709',
                  transition: 'crossfade',
                },
              ]);
            });
            setSelectedClipId(newId);
            showToast(`Real AI video "${job.title}" completed and added to timeline!`);
          }
        }
      } catch {
        // ignore transient poll failures
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [renderJobs, showToast]);

  // Draw current frame whenever state updates
  const drawAtTime = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderStudioFrame(ctx, canvas.width, canvas.height, clips, timeSec, showLetterbox);
    },
    [clips, showLetterbox],
  );

  useEffect(() => {
    syncTimelineVideos(clips, currentTime, isPlaying, audioMuted);
    drawAtTime(currentTime);
    const t = window.setTimeout(() => drawAtTime(currentTimeRef.current), 260);
    return () => window.clearTimeout(t);
  }, [drawAtTime, currentTime, canvasSize, clips, isPlaying, audioMuted]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) {
      audioBedRef.current?.stop();
      syncTimelineVideos(clips, currentTimeRef.current, false, audioMuted);
      return;
    }
    const activeClipHasRealVideo = clips.some(
      (c) => c.track === 'video' && c.videoUrl && currentTimeRef.current >= c.startTime && currentTimeRef.current < c.startTime + c.duration,
    );
    if (!audioMuted && !activeClipHasRealVideo) {
      audioBedRef.current?.start(audioMood, 0.28);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      let next = currentTimeRef.current + dt;
      if (next >= totalDuration) {
        if (loopPlayback) {
          next = 0;
        } else {
          next = totalDuration;
          setIsPlaying(false);
        }
      }
      currentTimeRef.current = next;
      setCurrentTime(next);
      syncTimelineVideos(clips, next, true, audioMuted);
      drawAtTime(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      audioBedRef.current?.stop();
    };
  }, [isPlaying, totalDuration, loopPlayback, drawAtTime, audioMuted, audioMood, clips]);

  // Keyboard transport shortcuts (Space = Play/Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        setCurrentTime((t) => Math.min(totalDuration, t + 1 / 24));
      } else if (e.code === 'ArrowLeft') {
        setCurrentTime((t) => Math.max(0, t - 1 / 24));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalDuration]);

  const handleUploadFile = async (file: File): Promise<string | null> => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      preloadStudioImages([data.url]);
      return data.url as string;
    } catch (err) {
      showToast(`Upload error: ${(err as Error).message}`);
      return null;
    }
  };

  const handleUploadVideoClip = async (file: File): Promise<void> => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Video upload failed');
      const videoUrl = data.url as string;
      getCachedVideo(videoUrl);
      handleAddClip({
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 26) || 'Uploaded Video',
        track: 'video',
        sourceType: 'upload',
        duration: 6,
        videoUrl,
        colorGrade: 'clean-rec709',
        transition: 'crossfade',
      });
      showToast(`Imported real video "${file.name}" onto timeline.`);
    } catch (err) {
      showToast(`Video import error: ${(err as Error).message}`);
    }
  };

  const handleGenerateCloudVideo = async (payload: {
    modelId: string;
    prompt: string;
    duration: number;
    assetUrl?: string;
  }) => {
    setIsBusy(true);
    setRightTab('renders');
    try {
      const res = await fetch('/api/generate/cloud-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsKey) {
          setShowProvidersModal(true);
        }
        throw new Error(data.error || 'Cloud GPU generation failed');
      }
      await refreshBackendState();
      showToast(`Submitted real GPU video job (${data.job.title}) — polling live progress...`);
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddClip = (clip: Omit<TimelineClip, 'id' | 'startTime'>) => {
    const newId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setClips((prev) => {
      const end = prev
        .filter((c) => c.track === 'video')
        .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
      const next = repackVideoTrack([...prev, { ...clip, id: newId, startTime: end }]);
      setCurrentTime(Math.max(0, end + 0.08));
      return next;
    });
    setSelectedClipId(newId);
    showToast(`Added "${clip.name}" to timeline.`);
  };

  const handleLoadMoviePreset = (preset: MovieTrailerPreset) => {
    setAspectRatio('16:9');
    setShowLetterbox(preset.letterbox);
    setAudioMood(preset.audioMood);
    setClips(preset.clips);
    setSelectedClipId(preset.clips[0]?.id ?? null);
    setCurrentTime(0.6);
    setIsPlaying(true);
    showToast(`Loaded "${preset.title}" (${preset.genre}) onto 2.39:1 timeline.`);
  };

  const handleRenderCinemaShot = async (payload: {
    prompt: string;
    provider: ProviderId;
    cameraMotion: CameraMotion;
    colorGrade: ColorGrade;
    duration: number;
    assetUrl: string;
    fps: number;
    letterbox: boolean;
  }) => {
    setIsBusy(true);
    setRightTab('renders');
    try {
      const res = await fetch('/api/generate/cinema', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          aspectRatio,
          audioMood,
          quality: 'hd',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cinema render failed');
      await refreshBackendState();
      handleAddClip({
        name: payload.prompt.slice(0, 26) || 'Cinema Shot',
        track: 'video',
        sourceType: 'cinema',
        duration: payload.duration,
        assetUrl: payload.assetUrl,
        videoUrl: data.job?.outputUrl,
        prompt: payload.prompt,
        provider: payload.provider,
        cameraMotion: payload.cameraMotion,
        colorGrade: payload.colorGrade,
        transition: 'light-leak',
        filmGrain: 0.25,
      });
      showToast(data.providerNote || 'Rendered 2.39:1 CinemaScope MP4 shot.');
    } catch (err) {
      showToast(`Render error: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleLoadShortToTimeline = (scenes: ShortsScene[], captionStyle: CaptionStyle, title: string) => {
    setAspectRatio('9:16');
    let cursor = 0;
    const videoClips: TimelineClip[] = scenes.map((s, i) => {
      const clip: TimelineClip = {
        id: `short-clip-${Date.now()}-${i}`,
        name: `Short 0${i + 1} · ${title.slice(0, 14)}`,
        track: 'video',
        sourceType: 'shorts',
        startTime: cursor,
        duration: s.duration,
        assetUrl: s.assetUrl,
        cameraMotion: s.cameraMotion,
        colorGrade: i % 2 === 0 ? 'kodak-2383' : 'teal-tungsten',
        transition: 'crossfade',
        captionText: s.narration,
        captionStyle,
        filmGrain: 0.18,
      };
      cursor += s.duration;
      return clip;
    });
    const audioClip: TimelineClip = {
      id: `short-audio-${Date.now()}`,
      name: 'Pulse Synth Short Bed',
      track: 'audio',
      sourceType: 'audio-bed',
      startTime: 0,
      duration: cursor,
      audioMood: 'pulse-synth',
      volume: 0.35,
    };
    setAudioMood('pulse-synth');
    setClips([...videoClips, audioClip]);
    setSelectedClipId(videoClips[0]?.id ?? null);
    setCurrentTime(0.4);
    setIsPlaying(true);
  };

  const handleLivePreviewMotion = (motionConfig: MotionConfig, duration: number) => {
    setClips((prev) => {
      const existing = prev.find((c) => c.id === selectedClipId && c.sourceType === 'motion');
      if (existing) {
        return repackVideoTrack(
          prev.map((c) => (c.id === existing.id ? { ...c, motionConfig, duration } : c)),
        );
      }
      const motionClip = prev.find((c) => c.sourceType === 'motion');
      if (motionClip) {
        setSelectedClipId(motionClip.id);
        setCurrentTime(motionClip.startTime + 0.9);
        return repackVideoTrack(
          prev.map((c) => (c.id === motionClip.id ? { ...c, motionConfig, duration } : c)),
        );
      }
      const newId = `motion-${Date.now()}`;
      setSelectedClipId(newId);
      setCurrentTime(0.9);
      return repackVideoTrack([
        {
          id: newId,
          name: `Motion · ${motionConfig.templateId}`,
          track: 'video',
          sourceType: 'motion',
          startTime: 0,
          duration,
          motionConfig,
          transition: 'crossfade',
          filmGrain: 0.06,
        },
        ...prev,
      ]);
    });
  };

  const handleLivePreviewAvatar = (avatarConfig: AvatarConfig, duration: number) => {
    setClips((prev) => {
      const existing = prev.find((c) => c.sourceType === 'avatar');
      if (existing) {
        setSelectedClipId(existing.id);
        setCurrentTime(existing.startTime + 1.0);
        return repackVideoTrack(
          prev.map((c) =>
            c.id === existing.id
              ? { ...c, avatarConfig, assetUrl: avatarConfig.presenterUrl, duration }
              : c,
          ),
        );
      }
      const newId = `avatar-${Date.now()}`;
      const end = prev
        .filter((c) => c.track === 'video')
        .reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
      setSelectedClipId(newId);
      setCurrentTime(end + 0.8);
      return repackVideoTrack([
        ...prev,
        {
          id: newId,
          name: `Avatar · ${avatarConfig.presenterName}`,
          track: 'video',
          sourceType: 'avatar',
          startTime: end,
          duration,
          assetUrl: avatarConfig.presenterUrl,
          avatarConfig,
          colorGrade: 'portra-warm',
          transition: 'crossfade',
          filmGrain: 0.1,
        },
      ]);
    });
  };

  const handleTrimClip = (id: string, deltaSec: number) => {
    setClips((prev) =>
      repackVideoTrack(
        prev.map((c) =>
          c.id === id ? { ...c, duration: Math.max(1.5, Math.min(20, Number((c.duration + deltaSec).toFixed(1)))) } : c,
        ),
      ),
    );
  };

  const handleDuplicateClip = (id: string) => {
    const target = clips.find((c) => c.id === id);
    if (!target) return;
    const copyId = `clip-${Date.now()}`;
    setClips((prev) =>
      repackVideoTrack([
        ...prev,
        { ...target, id: copyId, name: `${target.name} (Copy)`, startTime: target.startTime + 0.01 },
      ]),
    );
    setSelectedClipId(copyId);
  };

  const handleDeleteClip = (id: string) => {
    setClips((prev) => repackVideoTrack(prev.filter((c) => c.id !== id)));
    if (selectedClipId === id) setSelectedClipId(null);
  };

  const handleExportSrt = async () => {
    try {
      const res = await fetch('/api/export/srt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clips }),
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kinoforge-subtitles.srt';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded timeline subtitles (.SRT).');
    } catch (err) {
      showToast(`SRT export error: ${(err as Error).message}`);
    }
  };

  const handleExportServerTimeline = async (opts: {
    title: string;
    quality: 'hd' | 'fhd';
    fps: number;
    audioMood: AudioMood;
  }) => {
    setIsBusy(true);
    setExportStage('Rendering H.264 MP4 directly on FFmpeg server...');
    try {
      const res = await fetch('/api/render/timeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: opts.title,
          clips,
          aspectRatio,
          quality: opts.quality,
          fps: opts.fps,
          audioMood: opts.audioMood,
          letterbox: showLetterbox,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Server timeline render failed');
      await refreshBackendState();
      setRightTab('renders');
      setShowExportModal(false);
      showToast(`Master MP4 complete (${data.job.width}×${data.job.height} H.264).`);
    } catch (err) {
      showToast(`Export failed: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
      setExportStage('');
    }
  };

  const handleExportCanvasMaster = async (opts: {
    title: string;
    quality: 'hd' | 'fhd';
    fps: number;
    audioMood: AudioMood;
  }) => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      showToast('Canvas capture unsupported in this browser — using Server FFmpeg instead.');
      await handleExportServerTimeline(opts);
      return;
    }

    setIsPlaying(false);
    setIsBusy(true);
    setExportStage('Capturing pixel-exact Canvas composition...');

    const spec = ASPECT_RESOLUTIONS[aspectRatio][opts.quality];
    const captureDuration = Math.min(20, totalDuration);

    try {
      const stream = canvas.captureStream(opts.fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 6_500_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start();
      const startPerf = performance.now();

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = (now - startPerf) / 1000;
          if (elapsed >= captureDuration) {
            drawAtTime(captureDuration);
            resolve();
            return;
          }
          setCurrentTime(elapsed);
          drawAtTime(elapsed);
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const webmBlob = await recordingDone;

      setExportStage('Transcoding captured master to H.264 MP4 via FFmpeg...');
      const fd = new FormData();
      fd.append('video', webmBlob, 'canvas-master.webm');
      fd.append('title', opts.title);
      fd.append('width', String(spec.width));
      fd.append('height', String(spec.height));
      fd.append('fps', String(opts.fps));
      fd.append('durationSec', String(captureDuration));
      fd.append('audioMood', opts.audioMood);

      const res = await fetch('/api/render/transcode', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'FFmpeg transcode failed');

      await refreshBackendState();
      setRightTab('renders');
      setShowExportModal(false);
      showToast(`Frame-exact Master MP4 ready (${spec.width}×${spec.height}).`);
    } catch (err) {
      showToast(`Capture export failed: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
      setExportStage('');
    }
  };

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;

  const updateSelectedClip = (partial: Partial<TimelineClip>) => {
    if (!selectedClip) return;
    setClips((prev) =>
      repackVideoTrack(prev.map((c) => (c.id === selectedClip.id ? { ...c, ...partial } : c))),
    );
  };

  const connectedProvidersCount = providers.filter((p) => p.configured && !p.isLocal).length;

  return (
    <div className="studio-shell">
      {/* Top Studio Navigation Bar */}
      <header className="studio-header">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Film size={16} />
          </div>
          <div>
            <h1 className="brand-title">KinoForge Studio</h1>
            <span className="brand-sub">AI + FFmpeg Master Suite</span>
          </div>
        </div>

        <nav className="mode-nav" aria-label="Video generation studio modes">
          <button
            id="tab-pipeline"
            type="button"
            className={`mode-tab ${mode === 'pipeline' ? 'active' : ''}`}
            onClick={() => setMode('pipeline')}
          >
            <Workflow size={14} /> 7-Step Pipeline
          </button>
          <button
            id="tab-cinema"
            type="button"
            className={`mode-tab ${mode === 'cinema' ? 'active' : ''}`}
            onClick={() => setMode('cinema')}
          >
            <Clapperboard size={14} /> Cinema AI
          </button>
          <button
            id="tab-shorts"
            type="button"
            className={`mode-tab ${mode === 'shorts' ? 'active' : ''}`}
            onClick={() => setMode('shorts')}
          >
            <Flame size={14} /> Shorts Engine
          </button>
          <button
            id="tab-motion"
            type="button"
            className={`mode-tab ${mode === 'motion' ? 'active' : ''}`}
            onClick={() => setMode('motion')}
          >
            <Layers size={14} /> Motion Lab
          </button>
          <button
            id="tab-avatar"
            type="button"
            className={`mode-tab ${mode === 'avatar' ? 'active' : ''}`}
            onClick={() => setMode('avatar')}
          >
            <UserSquare2 size={14} /> Avatar & Dub
          </button>
        </nav>

        <div className="header-actions">
          <div className="aspect-switcher" aria-label="Canvas aspect ratio">
            {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                className={`aspect-btn ${aspectRatio === ratio ? 'active' : ''}`}
                onClick={() => setAspectRatio(ratio)}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            id="btn-open-providers"
            type="button"
            className="btn btn-sm"
            onClick={() => setShowProvidersModal(true)}
          >
            <KeyRound size={13} />
            Providers {connectedProvidersCount > 0 ? `(${connectedProvidersCount})` : ''}
          </button>

          <button
            id="btn-open-export"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowExportModal(true)}
          >
            <Download size={13} /> Export MP4
          </button>
        </div>
      </header>

      {/* Main 3-Pane Workspace */}
      <main className="studio-workspace">
        {/* Left Mode Inspector */}
        <aside className="inspector-pane">
          <div className="pane-header">
            <h2 className="pane-title">
              {mode === 'pipeline' && '7-Step AI Pipeline'}
              {mode === 'cinema' && 'Cinema AI Director'}
              {mode === 'shorts' && 'Viral Shorts & Faceless'}
              {mode === 'motion' && 'Programmatic Motion Lab'}
              {mode === 'avatar' && 'AI Avatar & Dubbing'}
            </h2>
            <span className="pane-badge">{aspectRatio}</span>
          </div>

          {mode === 'pipeline' && (
            <PipelineInspector
              aspectRatio={aspectRatio}
              renderJobs={renderJobs}
              onLoadPipelineToTimeline={(nextClips, aspect, letterbox, mood) => {
                setAspectRatio(aspect);
                setShowLetterbox(letterbox);
                setAudioMood(mood);
                setClips(nextClips);
                setSelectedClipId(nextClips[0]?.id ?? null);
                setCurrentTime(0.4);
                setIsPlaying(true);
                showToast('Loaded 7-Step Pipeline cuts onto the sequence timeline.');
              }}
              onAnimateShotCloud={handleGenerateCloudVideo}
              onOpenExport={() => setShowExportModal(true)}
              onToast={showToast}
            />
          )}

          {mode === 'cinema' && (
            <CinemaInspector
              aspectRatio={aspectRatio}
              audioMood={audioMood}
              providers={providers}
              cloudModels={cloudModels}
              onAddClip={handleAddClip}
              onLoadMoviePreset={handleLoadMoviePreset}
              onGenerateCloudVideo={handleGenerateCloudVideo}
              onOpenProviders={() => setShowProvidersModal(true)}
              onRenderCinemaShot={handleRenderCinemaShot}
              isBusy={isBusy}
              onUploadFile={handleUploadFile}
              onUploadVideoClip={handleUploadVideoClip}
            />
          )}

          {mode === 'shorts' && (
            <ShortsInspector
              onLoadShortToTimeline={handleLoadShortToTimeline}
              onExportSrt={handleExportSrt}
              onToast={showToast}
            />
          )}

          {mode === 'motion' && (
            <MotionInspector
              onAddMotionClip={handleAddClip}
              onLivePreviewMotion={handleLivePreviewMotion}
            />
          )}

          {mode === 'avatar' && (
            <AvatarInspector
              onAddAvatarClip={handleAddClip}
              onLivePreviewAvatar={handleLivePreviewAvatar}
              onUploadFile={handleUploadFile}
              onToast={showToast}
            />
          )}
        </aside>

        {/* Center Live Studio Monitor */}
        <section className="monitor-pane" aria-label="Live program monitor">
          <div className="monitor-toolbar">
            <div className="monitor-meta">
              <span className={`status-dot ${isBusy ? 'recording' : ''}`} />
              <span>PROGRAM MONITOR</span>
              <span>·</span>
              <span>
                {canvasSize.width}×{canvasSize.height}
              </span>
              <span>·</span>
              <span>{serverFfmpeg.split(' ')[0]} {serverFfmpeg.split(' ')[2] || 'READY'}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${showSafeGuides ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setShowSafeGuides((v) => !v)}
                title="Toggle action & title safe guides"
              >
                <Frame size={12} /> Guides
              </button>
              <button
                type="button"
                className={`btn btn-sm ${showLetterbox ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setShowLetterbox((v) => !v)}
                title="Toggle 2.39:1 anamorphic letterbox"
              >
                2.39:1
              </button>
            </div>
          </div>

          <div className="monitor-stage">
            <div className="canvas-frame">
              <canvas
                ref={canvasRef}
                width={canvasSize.width}
                height={canvasSize.height}
                className="studio-canvas"
              />
              {showSafeGuides && (
                <div className="safe-guide-overlay">
                  <div className="safe-guide-action" />
                  <div className="safe-guide-title" />
                </div>
              )}
            </div>
          </div>

          <div className="transport-bar">
            <div className="timecode-readout">
              {formatTimecode(currentTime, 24)}{' '}
              <span className="timecode-total">/ {formatTimecode(totalDuration, 24)}</span>
            </div>

            <div className="transport-controls">
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setCurrentTime(0)}
                aria-label="Jump to start"
              >
                <SkipBack size={15} />
              </button>
              <button
                id="btn-play-toggle"
                type="button"
                className="play-btn"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 2 }} />}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setCurrentTime((t) => Math.min(totalDuration, t + 1))}
                aria-label="Step forward 1 second"
              >
                <SkipForward size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-icon ${loopPlayback ? '' : 'btn-ghost'}`}
                onClick={() => setLoopPlayback((v) => !v)}
                title="Loop sequence"
              >
                <Repeat size={14} color={loopPlayback ? '#e59a3c' : undefined} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setAudioMuted((v) => !v)}
                title={audioMuted ? 'Unmute ambient preview' : 'Mute ambient preview'}
              >
                {audioMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
            </div>
          </div>
        </section>

        {/* Right Render Queue & Selected Clip Inspector */}
        <aside className="queue-pane">
          <div className="queue-tabs">
            <button
              type="button"
              className={`queue-tab ${rightTab === 'renders' ? 'active' : ''}`}
              onClick={() => setRightTab('renders')}
            >
              MP4 Renders ({renderJobs.length})
            </button>
            <button
              type="button"
              className={`queue-tab ${rightTab === 'inspector' ? 'active' : ''}`}
              onClick={() => setRightTab('inspector')}
            >
              Clip Settings
            </button>
          </div>

          {rightTab === 'renders' ? (
            <div className="pane-body">
              {renderJobs.length === 0 ? (
                <div
                  className="job-card"
                  style={{ textAlign: 'center', padding: '22px 14px', color: 'var(--text-secondary)' }}
                >
                  <Film size={24} style={{ margin: '0 auto 6px', color: 'var(--accent-amber)' }} />
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No MP4 Masters Yet</div>
                  <div style={{ fontSize: 11.5 }}>
                    Click <strong>Generate & Render MP4 Shot</strong> or <strong>Export MP4</strong> to encode
                    broadcast-ready H.264 videos via FFmpeg.
                  </div>
                </div>
              ) : (
                renderJobs.map((job) => (
                  <div key={job.id} className="job-card">
                    <div className="job-head">
                      <div>
                        <div className="job-title">{job.title}</div>
                        <div className="job-meta">
                          {job.width}×{job.height} · {job.fps}fps ·{' '}
                          {job.fileSizeBytes ? `${(job.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : job.status}
                        </div>
                      </div>
                      <span className={job.status === 'completed' ? 'pill-ready' : 'pane-badge'}>
                        {job.status === 'completed' ? 'MP4' : `${job.progress}%`}
                      </span>
                    </div>

                    <div className="progress-track">
                      <div
                        className={`progress-fill ${job.status === 'completed' ? 'done' : ''}`}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>

                    {job.outputUrl && (
                      <>
                        <video
                          src={job.outputUrl}
                          controls
                          playsInline
                          className="job-video-preview"
                        />
                        <div style={{ display: 'flex', gap: 6 }}>
                          <a
                            href={job.outputUrl}
                            download={`${job.id}.mp4`}
                            className="btn btn-sm btn-primary"
                            style={{ textDecoration: 'none', flex: 1 }}
                          >
                            <Download size={12} /> Download MP4
                          </a>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              getCachedVideo(job.outputUrl);
                              handleAddClip({
                                name: job.title.slice(0, 26),
                                track: 'video',
                                sourceType: 'cinema',
                                duration: job.durationSec || 5,
                                videoUrl: job.outputUrl,
                                colorGrade: 'clean-rec709',
                                transition: 'crossfade',
                              });
                            }}
                          >
                            + Timeline
                          </button>
                        </div>
                      </>
                    )}

                    {job.logs.length > 0 && (
                      <div className="job-log" title={job.logs.join('\n')}>
                        {job.logs[job.logs.length - 1]}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="pane-body">
              {selectedClip ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Sliders size={14} color="#e59a3c" />
                    <strong style={{ fontSize: 13 }}>{selectedClip.name}</strong>
                  </div>

                  <div className="control-group">
                    <label className="control-label" htmlFor="sel-clip-name">
                      <span>Clip Name</span>
                    </label>
                    <input
                      id="sel-clip-name"
                      type="text"
                      className="field-input"
                      value={selectedClip.name}
                      onChange={(e) => updateSelectedClip({ name: e.target.value })}
                    />
                  </div>

                  <div className="control-group">
                    <label className="control-label" htmlFor="sel-clip-caption">
                      <span>Burned-in Caption / Subtitle</span>
                    </label>
                    <textarea
                      id="sel-clip-caption"
                      className="field-textarea"
                      style={{ minHeight: 58 }}
                      value={selectedClip.captionText ?? ''}
                      onChange={(e) => updateSelectedClip({ captionText: e.target.value })}
                      placeholder="Optional kinetic caption text..."
                    />
                  </div>

                  <div className="control-group">
                    <span className="control-label">Transition</span>
                    <div className="option-grid cols-3">
                      {(['cut', 'crossfade', 'dip-black'] as const).map((tr) => (
                        <button
                          key={tr}
                          type="button"
                          className={`option-chip ${(selectedClip.transition ?? 'cut') === tr ? 'active' : ''}`}
                          onClick={() => updateSelectedClip({ transition: tr })}
                        >
                          {tr}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="control-group">
                    <label className="control-label" htmlFor="sel-clip-dur">
                      <span>Clip Duration</span>
                      <span className="control-value">{selectedClip.duration.toFixed(1)}s</span>
                    </label>
                    <input
                      id="sel-clip-dur"
                      type="range"
                      className="field-range"
                      min={1.5}
                      max={15}
                      step={0.5}
                      value={selectedClip.duration}
                      onChange={(e) => updateSelectedClip({ duration: Number(e.target.value) })}
                    />
                  </div>
                </>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  Select any clip on the timeline below to fine-tune its name, caption text, duration, or transition.
                </div>
              )}
            </div>
          )}
        </aside>
      </main>

      {/* Bottom Multi-Track Timeline */}
      <TimelineDock
        clips={clips}
        selectedClipId={selectedClipId}
        currentTime={currentTime}
        totalDuration={totalDuration}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          if (id) setRightTab('inspector');
        }}
        onSeek={(sec) => {
          setCurrentTime(sec);
          drawAtTime(sec);
        }}
        onTrimClip={handleTrimClip}
        onDuplicateClip={handleDuplicateClip}
        onDeleteClip={handleDeleteClip}
      />

      {showProvidersModal && (
        <ProvidersModal
          providers={providers}
          onClose={() => setShowProvidersModal(false)}
          onRefresh={refreshBackendState}
          onToast={showToast}
        />
      )}

      {showExportModal && (
        <ExportModal
          aspectRatio={aspectRatio}
          audioMood={audioMood}
          totalDuration={totalDuration}
          isExporting={isBusy}
          exportStage={exportStage}
          onClose={() => setShowExportModal(false)}
          onExportCanvasMaster={handleExportCanvasMaster}
          onExportServerTimeline={handleExportServerTimeline}
          onExportSrt={handleExportSrt}
        />
      )}

      {toast && (
        <div className="toast-banner" role="status">
          <span className="status-dot" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
