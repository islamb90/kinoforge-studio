import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  AudioMood,
  CameraMotion,
  ColorGrade,
  RenderJob,
  TimelineClip,
} from '../../src/types/studio.js';

const execFileAsync = promisify(execFile);

export const RENDERS_DIR = path.resolve(process.cwd(), 'server', 'renders');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'uploads');
export const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

fs.mkdirSync(RENDERS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const jobs = new Map<string, RenderJob>();

export function registerRenderJob(job: RenderJob): void {
  jobs.set(job.id, job);
}

export function listRenderJobs(): RenderJob[] {
  return Array.from(jobs.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function getRenderJob(id: string): RenderJob | undefined {
  return jobs.get(id);
}

export async function getFfmpegVersion(): Promise<string> {
  try {
    const { stdout } = await execFileAsync('ffmpeg', ['-version']);
    return stdout.split('\n')[0] ?? 'ffmpeg available';
  } catch {
    return 'ffmpeg unavailable';
  }
}

export function resolveAssetPath(assetUrl?: string): string {
  const fallback = path.join(PUBLIC_DIR, 'assets', 'cinema-desert.jpg');
  if (!assetUrl) return fallback;

  if (assetUrl.startsWith('/assets/')) {
    const candidate = path.join(PUBLIC_DIR, assetUrl.slice(1));
    if (fs.existsSync(candidate)) return candidate;
  }
  if (assetUrl.startsWith('/uploads/')) {
    const candidate = path.join(UPLOADS_DIR, path.basename(assetUrl));
    if (fs.existsSync(candidate)) return candidate;
  }
  if (assetUrl.startsWith('/renders/')) {
    const candidate = path.join(RENDERS_DIR, path.basename(assetUrl));
    if (fs.existsSync(candidate)) return candidate;
  }
  return fallback;
}

function resolveRealVideoPath(videoUrl?: string): string | null {
  if (!videoUrl) return null;
  if (videoUrl.startsWith('/renders/')) {
    const p = path.join(RENDERS_DIR, path.basename(videoUrl));
    if (fs.existsSync(p)) return p;
  }
  if (videoUrl.startsWith('/uploads/')) {
    const p = path.join(UPLOADS_DIR, path.basename(videoUrl));
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function colorGradeFilter(grade: ColorGrade = 'kodak-2383'): string {
  switch (grade) {
    case 'kodak-2383':
      return 'eq=contrast=1.08:saturation=1.12:brightness=-0.02,colorbalance=rs=0.04:gs=0.01:bs=-0.04:rh=0.05:gh=0.02:bh=-0.03,vignette=PI/5';
    case 'dune-amber':
      return 'eq=contrast=1.14:saturation=1.16:brightness=-0.02,colorbalance=rs=0.09:gs=0.03:bs=-0.09:rm=0.06:bm=-0.07:rh=0.08:bh=-0.05,vignette=PI/4.5';
    case 'bleach-bypass':
      return 'eq=contrast=1.28:saturation=0.58:brightness=-0.03,colorbalance=rs=-0.03:gs=0.01:bs=0.05,vignette=PI/4.2';
    case 'portra-warm':
      return 'eq=contrast=1.03:saturation=1.06:brightness=0.02,colorbalance=rs=0.05:gs=0.03:bs=-0.02:rm=0.03:bm=-0.02,vignette=PI/6';
    case 'noir-silver':
      return 'hue=s=0,eq=contrast=1.24:brightness=-0.03,vignette=PI/4';
    case 'teal-tungsten':
      return 'eq=contrast=1.12:saturation=1.15,colorbalance=rs=-0.06:gs=0.02:bs=0.08:rh=0.08:gh=0.02:bh=-0.06,vignette=PI/5';
    case 'clean-rec709':
    default:
      return 'eq=contrast=1.02:saturation=1.02';
  }
}

function zoompanExpr(motion: CameraMotion, totalFrames: number, width: number, height: number, fps: number): string {
  const frames = Math.max(24, totalFrames);
  const progress = `on/${frames}`;

  switch (motion) {
    case 'dolly-in':
      return `zoompan=z='1+0.20*${progress}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'dolly-out':
      return `zoompan=z='1.20-0.20*${progress}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'vertigo-zoom':
      return `zoompan=z='1+0.34*pow(${progress},1.35)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)+ih*0.03*(${progress}-0.5)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'whip-pan':
      return `zoompan=z='1.22':x='(iw-iw/zoom)*(0.15+0.85*pow(${progress},0.45))':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'pan-left':
      return `zoompan=z='1.16':x='(iw-iw/zoom)*(1-${progress})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'pan-right':
      return `zoompan=z='1.16':x='(iw-iw/zoom)*(${progress})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'crane-up':
      return `zoompan=z='1.16':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-${progress})':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'orbit-drift':
      return `zoompan=z='1.12+0.06*sin(PI*${progress})':x='(iw-iw/zoom)*(0.5+0.38*sin(PI*${progress}))':y='(ih-ih/zoom)*(0.5-0.22*cos(PI*${progress}))':d=${frames}:s=${width}x${height}:fps=${fps}`;
    case 'static':
    default:
      return `zoompan=z='1.0':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
  }
}

function audioSynthFilter(mood: AudioMood, duration: number): string | null {
  if (mood === 'none') return null;
  if (mood === 'zimmer-braam') {
    // Deep IMAX cinema brass/sub-bass drone with slow rhythmic swell (55Hz A1 + 82.4Hz E2 + 110Hz A2 + 164.8Hz E3)
    return `aevalsrc=0.18*sin(2*PI*55*t)*(0.68+0.32*sin(2*PI*0.25*t))+0.11*sin(2*PI*82.41*t)*(0.7+0.3*cos(2*PI*0.5*t))+0.07*sin(2*PI*110*t)+0.04*sin(2*PI*164.81*t)*(0.5+0.5*sin(2*PI*0.18*t)):d=${duration}:s=44100`;
  }
  if (mood === 'pulse-synth') {
    return `aevalsrc=0.14*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*2*t))+0.07*sin(2*PI*220*t)+0.05*sin(2*PI*330*t):d=${duration}:s=44100`;
  }
  if (mood === 'warm-documentary') {
    return `aevalsrc=0.12*sin(2*PI*146.83*t)+0.08*sin(2*PI*220*t)*(0.75+0.25*cos(2*PI*0.35*t))+0.05*sin(2*PI*293.66*t):d=${duration}:s=44100`;
  }
  // ambient-cinema
  return `aevalsrc=0.14*sin(2*PI*98*t)+0.09*sin(2*PI*146.83*t)*(0.7+0.3*sin(2*PI*0.25*t))+0.05*sin(2*PI*196*t):d=${duration}:s=44100`;
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\n/g, ' ');
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtContent(clips: TimelineClip[]): string {
  const captionClips = clips
    .filter((c) => c.captionText || c.avatarConfig?.dubbedScript || c.avatarConfig?.script)
    .sort((a, b) => a.startTime - b.startTime);

  if (captionClips.length === 0) {
    return `1\n00:00:00,000 --> 00:00:04,000\nKinoForge Studio Master Export\n`;
  }

  return captionClips
    .map((clip, index) => {
      const text = clip.captionText || clip.avatarConfig?.dubbedScript || clip.avatarConfig?.script || '';
      const start = formatSrtTimestamp(clip.startTime);
      const end = formatSrtTimestamp(clip.startTime + clip.duration);
      return `${index + 1}\n${start} --> ${end}\n${text.trim()}\n`;
    })
    .join('\n');
}

function runFfmpegWithProgress(
  args: string[],
  durationSec: number,
  job: RenderJob,
): Promise<void> {
  return new Promise((resolve, reject) => {
    job.ffmpegCommand = `ffmpeg ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;
    job.status = 'rendering';
    job.progress = 8;

    const proc = spawn('ffmpeg', args);
    let stderrTail = '';

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderrTail = (stderrTail + text).slice(-2500);

      const timeMatch = text.match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (timeMatch && durationSec > 0) {
        const currentSec =
          Number(timeMatch[1]) * 3600 + Number(timeMatch[2]) * 60 + Number(timeMatch[3]);
        const pct = Math.min(96, Math.max(10, Math.round((currentSec / durationSec) * 100)));
        job.progress = pct;
      }

      const line = text.trim().split('\n').pop();
      if (line && (line.includes('frame=') || line.includes('Output #0') || line.includes('muxing'))) {
        job.logs = [...job.logs.slice(-14), line];
      }
    });

    proc.on('error', (err) => {
      job.status = 'failed';
      job.error = err.message;
      reject(err);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        job.progress = 100;
        job.status = 'completed';
        job.completedAt = new Date().toISOString();
        resolve();
      } else {
        job.status = 'failed';
        job.error = `FFmpeg exited with code ${code}: ${stderrTail.slice(-400)}`;
        reject(new Error(job.error));
      }
    });
  });
}

/**
 * Renders a real cinema MP4 clip from a still frame with smooth camera motion & color grade.
 */
export async function renderCinemaClip(params: {
  title: string;
  assetUrl?: string;
  cameraMotion: CameraMotion;
  colorGrade: ColorGrade;
  duration: number;
  width: number;
  height: number;
  fps: number;
  audioMood: AudioMood;
  captionOverlay?: string;
  letterbox?: boolean;
}): Promise<RenderJob> {
  const id = `cinema-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const filename = `${id}.mp4`;
  const outputPath = path.join(RENDERS_DIR, filename);

  const job: RenderJob = {
    id,
    title: params.title || 'Cinema Shot',
    status: 'queued',
    progress: 0,
    format: 'mp4',
    width: params.width,
    height: params.height,
    fps: params.fps,
    engine: 'ffmpeg-cinema',
    durationSec: params.duration,
    logs: ['Queued CinemaScope FFmpeg render pipeline...'],
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);

  const srcImage = resolveAssetPath(params.assetUrl);
  const totalFrames = Math.round(params.duration * params.fps);
  const scaleCover = `scale=${params.width * 2}:${params.height * 2}:force_original_aspect_ratio=increase,crop=${params.width * 2}:${params.height * 2}`;
  const zp = zoompanExpr(params.cameraMotion, totalFrames, params.width, params.height, params.fps);
  const grade = colorGradeFilter(params.colorGrade);

  const filters = [scaleCover, zp, grade, 'noise=alls=5:allf=t+u'];
  if (params.letterbox && params.width > params.height) {
    const barH = Math.round(params.height * 0.115);
    filters.push(
      `drawbox=x=0:y=0:w=iw:h=${barH}:color=black@1:t=fill`,
      `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@1:t=fill`,
    );
  }
  if (params.captionOverlay && params.captionOverlay.trim()) {
    const safe = escapeDrawtext(params.captionOverlay.trim().slice(0, 72));
    const yOff = params.letterbox && params.width > params.height ? Math.round(params.height * 0.16) : Math.round(params.height * 0.09);
    filters.push(
      `drawtext=text='${safe}':fontcolor=0xF4F2EE:fontsize=${Math.round(params.height * 0.038)}:x=(w-text_w)/2:y=h-text_h-${yOff}:box=1:boxcolor=black@0.55:boxborderw=12`,
    );
  }
  filters.push('format=yuv420p');

  const audioSrc = audioSynthFilter(params.audioMood, params.duration);
  const args: string[] = ['-y', '-loop', '1', '-i', srcImage];

  if (audioSrc) {
    args.push('-f', 'lavfi', '-i', audioSrc);
  }

  args.push(
    '-vf',
    filters.join(','),
    '-t',
    String(params.duration),
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
  );

  if (audioSrc) {
    args.push('-af', `afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0.5, params.duration - 0.8)}:d=0.8`, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  } else {
    args.push('-an');
  }

  args.push(outputPath);

  await runFfmpegWithProgress(args, params.duration, job);
  const stat = fs.statSync(outputPath);
  job.outputUrl = `/renders/${filename}`;
  job.fileSizeBytes = stat.size;
  job.logs.push(`Master MP4 ready (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  return job;
}

/**
 * Transcodes a browser Canvas WebM capture into broadcast-ready H.264 MP4 using FFmpeg.
 */
export async function transcodeCanvasCaptureToMp4(params: {
  inputPath: string;
  title: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  audioMood: AudioMood;
}): Promise<RenderJob> {
  const id = `master-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const filename = `${id}.mp4`;
  const outputPath = path.join(RENDERS_DIR, filename);

  const job: RenderJob = {
    id,
    title: params.title || 'Studio Master MP4',
    status: 'queued',
    progress: 0,
    format: 'mp4',
    width: params.width,
    height: params.height,
    fps: params.fps,
    engine: 'ffmpeg-transcode',
    durationSec: params.durationSec,
    logs: ['Received canvas master stream — transcoding via FFmpeg libx264...'],
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);

  // Ensure even dimensions for yuv420p H.264 compatibility
  const evenW = params.width % 2 === 0 ? params.width : params.width + 1;
  const evenH = params.height % 2 === 0 ? params.height : params.height + 1;

  const args: string[] = ['-y', '-i', params.inputPath];
  const audioSrc = audioSynthFilter(params.audioMood, Math.max(1, params.durationSec));
  if (audioSrc) {
    args.push('-f', 'lavfi', '-i', audioSrc);
  }

  args.push(
    '-vf',
    `scale=${evenW}:${evenH}:flags=lanczos,fps=${params.fps},format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
  );

  if (audioSrc) {
    args.push(
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-af',
      `afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(0.4, params.durationSec - 0.6)}:d=0.6`,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
    );
  } else {
    args.push('-c:a', 'aac', '-b:a', '192k');
  }

  args.push(outputPath);

  try {
    await runFfmpegWithProgress(args, Math.max(1, params.durationSec), job);
    const stat = fs.statSync(outputPath);
    job.outputUrl = `/renders/${filename}`;
    job.fileSizeBytes = stat.size;
    job.logs.push(`Transcode complete (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    fs.rmSync(params.inputPath, { force: true });
  }

  return job;
}

/**
 * Compiles an entire multi-clip timeline directly on the server into an H.264 MP4 via FFmpeg.
 */
export async function renderTimelineServerSide(params: {
  title: string;
  clips: TimelineClip[];
  width: number;
  height: number;
  fps: number;
  audioMood: AudioMood;
  letterbox?: boolean;
}): Promise<RenderJob> {
  const id = `timeline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const filename = `${id}.mp4`;
  const outputPath = path.join(RENDERS_DIR, filename);

  const videoClips = params.clips
    .filter((c) => c.track === 'video')
    .sort((a, b) => a.startTime - b.startTime);

  const totalDuration = Math.max(
    3,
    videoClips.reduce((acc, c) => acc + Math.max(1.5, c.duration), 0),
  );

  const job: RenderJob = {
    id,
    title: params.title || 'Timeline Master Cut',
    status: 'queued',
    progress: 0,
    format: 'mp4',
    width: params.width,
    height: params.height,
    fps: params.fps,
    engine: 'ffmpeg-timeline',
    durationSec: totalDuration,
    logs: [`Compiling ${videoClips.length} timeline clip(s) on FFmpeg server...`],
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);

  const segmentPaths: string[] = [];

  try {
    const activeClips: TimelineClip[] =
      videoClips.length > 0
        ? videoClips
        : [
            {
              id: 'default-frame',
              name: 'Studio Opening Frame',
              track: 'video',
              sourceType: 'cinema',
              startTime: 0,
              duration: 4,
              assetUrl: '/assets/movie-mars-citadel.jpg',
              cameraMotion: 'dolly-in',
              colorGrade: 'dune-amber',
              captionText: 'KinoForge Studio',
            },
          ];

    for (let i = 0; i < activeClips.length; i++) {
      const clip = activeClips[i];
      const segPath = path.join(RENDERS_DIR, `${id}-seg-${i}.mp4`);
      const dur = Math.max(1.5, Math.min(20, clip.duration || 4));
      const frames = Math.round(dur * params.fps);

      job.logs.push(`Rendering segment ${i + 1}/${activeClips.length}: ${clip.name}`);

      // True cinematic title card rendering for Motion clips
      if (clip.sourceType === 'motion' && clip.motionConfig) {
        const mc = clip.motionConfig;
        const eyebrow = escapeDrawtext((mc.eyebrow || 'KINOFORGE PRODUCTION').toUpperCase().slice(0, 48));
        const headline = escapeDrawtext((mc.headline || 'HORIZON ZERO').toUpperCase().slice(0, 38));
        const sub = escapeDrawtext((mc.subheadline || '').toUpperCase().slice(0, 62));

        const titleFilters = [
          `drawbox=x=(iw-220)/2:y=ih*0.36:w=220:h=3:color=0xE59A3C@0.9:t=fill`,
          `drawtext=text='${eyebrow}':fontcolor=0xE59A3C:fontsize=${Math.round(params.height * 0.026)}:x=(w-text_w)/2:y=h*0.29`,
          `drawtext=text='${headline}':fontcolor=0xF4F2EE:fontsize=${Math.round(params.height * 0.095)}:x=(w-text_w)/2:y=h*0.43`,
          `drawtext=text='${sub}':fontcolor=0x9A9EA8:fontsize=${Math.round(params.height * 0.026)}:x=(w-text_w)/2:y=h*0.60`,
          'noise=alls=4:allf=t+u',
          `fade=t=in:st=0:d=0.55,fade=t=out:st=${Math.max(0.6, dur - 0.6)}:d=0.6`,
          'format=yuv420p',
        ];

        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          `color=c=#0A0B0E:s=${params.width}x${params.height}:r=${params.fps}:d=${dur}`,
          '-vf',
          titleFilters.join(','),
          '-t',
          String(dur),
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '19',
          '-pix_fmt',
          'yuv420p',
          '-an',
          segPath,
        ]);

        segmentPaths.push(segPath);
        job.progress = Math.round(((i + 1) / (activeClips.length + 1)) * 80);
        continue;
      }

      const realVideoPath = resolveRealVideoPath(clip.videoUrl);
      const grade = colorGradeFilter(clip.colorGrade ?? 'kodak-2383');
      const vfParts: string[] = [];

      if (realVideoPath) {
        // Real moving AI/uploaded MP4 video ingestion: scale, crop, fps normalize, color grade
        vfParts.push(
          `scale=${params.width}:${params.height}:force_original_aspect_ratio=increase`,
          `crop=${params.width}:${params.height}`,
          `fps=${params.fps}`,
          grade,
        );
      } else {
        const srcImg = resolveAssetPath(clip.assetUrl || clip.avatarConfig?.presenterUrl);
        const scaleCover = `scale=${params.width * 2}:${params.height * 2}:force_original_aspect_ratio=increase,crop=${params.width * 2}:${params.height * 2}`;
        const zp = zoompanExpr(clip.cameraMotion ?? 'dolly-in', frames, params.width, params.height, params.fps);
        vfParts.push(scaleCover, zp, grade, 'noise=alls=6:allf=t+u');
        void srcImg;
      }

      if (params.letterbox && params.width > params.height) {
        const barH = Math.round(params.height * 0.115);
        vfParts.push(
          `drawbox=x=0:y=0:w=iw:h=${barH}:color=black@1:t=fill`,
          `drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@1:t=fill`,
        );
      }

      const overlayLine =
        clip.captionText ||
        clip.avatarConfig?.dubbedScript ||
        clip.avatarConfig?.script;

      if (overlayLine) {
        const safeText = escapeDrawtext(overlayLine.slice(0, 68));
        const yOff = params.letterbox && params.width > params.height ? Math.round(params.height * 0.155) : Math.round(params.height * 0.1);
        vfParts.push(
          `drawtext=text='${safeText}':fontcolor=0xF4F2EE:fontsize=${Math.round(params.height * 0.036)}:x=(w-text_w)/2:y=h-text_h-${yOff}:box=1:boxcolor=black@0.58:boxborderw=12`,
        );
      }

      if (clip.transition === 'dip-black') {
        vfParts.push(`fade=t=in:st=0:d=0.45,fade=t=out:st=${Math.max(0.5, dur - 0.45)}:d=0.45`);
      } else if (clip.transition === 'light-leak') {
        vfParts.push(`fade=t=in:st=0:d=0.22:color=0xD97B29,fade=t=out:st=${Math.max(0.4, dur - 0.22)}:d=0.22:color=0xD97B29`);
      }

      vfParts.push('format=yuv420p');

      const segInputArgs = realVideoPath
        ? ['-y', '-stream_loop', '-1', '-i', realVideoPath]
        : ['-y', '-loop', '1', '-i', resolveAssetPath(clip.assetUrl || clip.avatarConfig?.presenterUrl)];

      await execFileAsync('ffmpeg', [
        ...segInputArgs,
        '-vf',
        vfParts.join(','),
        '-t',
        String(dur),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        '-an',
        segPath,
      ]);

      segmentPaths.push(segPath);
      job.progress = Math.round(((i + 1) / (activeClips.length + 1)) * 80);
    }

    const concatListPath = path.join(RENDERS_DIR, `${id}-concat.txt`);
    fs.writeFileSync(
      concatListPath,
      segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
    );

    const audioSrc = audioSynthFilter(params.audioMood, totalDuration);
    const finalArgs = ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath];
    if (audioSrc) {
      finalArgs.push('-f', 'lavfi', '-i', audioSrc);
    }
    finalArgs.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    if (audioSrc) {
      finalArgs.push(
        '-af',
        `afade=t=in:st=0:d=0.5,afade=t=out:st=${Math.max(0.5, totalDuration - 0.7)}:d=0.7`,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
      );
    } else {
      finalArgs.push('-an');
    }
    finalArgs.push(outputPath);

    await runFfmpegWithProgress(finalArgs, totalDuration, job);

    const stat = fs.statSync(outputPath);
    job.outputUrl = `/renders/${filename}`;
    job.fileSizeBytes = stat.size;
    job.logs.push(`Timeline MP4 master complete (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);

    fs.rmSync(concatListPath, { force: true });
    for (const seg of segmentPaths) {
      fs.rmSync(seg, { force: true });
    }
  } catch (err) {
    job.status = 'failed';
    job.error = (err as Error).message;
    for (const seg of segmentPaths) {
      fs.rmSync(seg, { force: true });
    }
    throw err;
  }

  return job;
}
