export type StudioMode = 'pipeline' | 'cinema' | 'shorts' | 'motion' | 'avatar' | 'timeline';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type ProviderId =
  | 'fal-ai'
  | 'replicate'
  | 'google-veo'
  | 'openai-sora'
  | 'runway-gen4'
  | 'kling-ai'
  | 'elevenlabs'
  | 'heygen'
  | 'local-ffmpeg';

export interface CloudVideoModel {
  id: string;
  provider: 'fal-ai' | 'replicate';
  name: string;
  endpoint: string;
  mode: 'text-to-video' | 'image-to-video';
  supportsAudio?: boolean;
  defaultDuration: number;
  tagline: string;
}

export type CameraMotion =
  | 'dolly-in'
  | 'dolly-out'
  | 'pan-left'
  | 'pan-right'
  | 'crane-up'
  | 'orbit-drift'
  | 'vertigo-zoom'
  | 'whip-pan'
  | 'static';

export type CameraRig = 'steadicam' | 'handheld-35mm' | 'action-shake' | 'tripod';

export type AtmosphereFx =
  | 'none'
  | 'volumetric-dust'
  | 'cinema-rain'
  | 'fire-embers'
  | 'heavy-snow';

export type ColorGrade =
  | 'kodak-2383'
  | 'dune-amber'
  | 'bleach-bypass'
  | 'portra-warm'
  | 'noir-silver'
  | 'teal-tungsten'
  | 'clean-rec709';

export type CaptionStyle =
  | 'hormozi-bold'
  | 'editorial-serif'
  | 'kinetic-amber'
  | 'broadcast-lower'
  | 'minimal-sub';

export type MotionTemplateId =
  | 'kinetic-title'
  | 'kpi-showcase'
  | 'product-launch'
  | 'split-compare'
  | 'lower-third';

export type AudioMood =
  | 'zimmer-braam'
  | 'ambient-cinema'
  | 'pulse-synth'
  | 'warm-documentary'
  | 'none';

export type ClipTransition = 'cut' | 'crossfade' | 'dip-black' | 'light-leak';

export interface MotionConfig {
  templateId: MotionTemplateId;
  headline: string;
  subheadline: string;
  eyebrow: string;
  metricValue: string;
  metricLabel: string;
  compareLeftLabel?: string;
  compareRightLabel?: string;
  accentColor: string;
  bgTone: 'obsidian' | 'warm-film' | 'blueprint-dark' | 'alabaster';
  easing: 'expo-out' | 'cubic-in-out' | 'spring-snap';
}

export interface AvatarConfig {
  presenterName: string;
  presenterRole: string;
  presenterUrl: string;
  script: string;
  sourceLanguage: string;
  dubLanguage: string;
  dubbedScript: string;
  voiceId: string;
  speakingRate: number;
  showWaveform: boolean;
  showLowerThird: boolean;
  framing: 'studio-center' | 'split-pip' | 'editorial-card';
}

export interface ShortsScene {
  id: string;
  narration: string;
  visualPrompt: string;
  assetUrl: string;
  duration: number;
  cameraMotion: CameraMotion;
  highlightWords: string[];
}

export interface TimelineClip {
  id: string;
  name: string;
  track: 'video' | 'overlay' | 'audio';
  sourceType: 'cinema' | 'shorts' | 'motion' | 'avatar' | 'upload' | 'audio-bed';
  startTime: number;
  duration: number;
  assetUrl?: string;
  videoUrl?: string;
  prompt?: string;
  provider?: ProviderId;
  cameraMotion?: CameraMotion;
  cameraRig?: CameraRig;
  atmosphereFx?: AtmosphereFx;
  anamorphicFlare?: boolean;
  rackFocus?: boolean;
  colorGrade?: ColorGrade;
  transition?: ClipTransition;
  captionText?: string;
  captionStyle?: CaptionStyle;
  motionConfig?: MotionConfig;
  avatarConfig?: AvatarConfig;
  audioMood?: AudioMood;
  volume?: number;
  filmGrain?: number;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  category: 'video' | 'voice' | 'avatar' | 'engine';
  configured: boolean;
  isLocal?: boolean;
  maskedKey?: string;
  modelName: string;
  docsUrl: string;
  description: string;
  envVar: string;
}

export interface RenderJob {
  id: string;
  title: string;
  status: 'queued' | 'rendering' | 'completed' | 'failed';
  progress: number;
  format: 'mp4' | 'webm' | 'srt';
  width: number;
  height: number;
  fps: number;
  engine: 'ffmpeg-timeline' | 'ffmpeg-transcode' | 'ffmpeg-cinema' | 'provider-api';
  outputUrl?: string;
  fileSizeBytes?: number;
  durationSec?: number;
  ffmpegCommand?: string;
  logs: string[];
  createdAt: string;
  completedAt?: string;
  error?: string;
}

export interface ResolutionSpec {
  width: number;
  height: number;
  label: string;
}

export const ASPECT_RESOLUTIONS: Record<AspectRatio, { hd: ResolutionSpec; fhd: ResolutionSpec }> = {
  '16:9': {
    hd: { width: 1280, height: 720, label: '720p HD' },
    fhd: { width: 1920, height: 1080, label: '1080p Full HD' },
  },
  '9:16': {
    hd: { width: 720, height: 1280, label: '720x1280 Vertical' },
    fhd: { width: 1080, height: 1920, label: '1080x1920 Vertical' },
  },
  '1:1': {
    hd: { width: 720, height: 720, label: '720x720 Square' },
    fhd: { width: 1080, height: 1080, label: '1080x1080 Square' },
  },
};
