import { Clapperboard, Cpu, Film, KeyRound, Play, Plus, Sparkles, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { MOVIE_TRAILER_PRESETS, type MovieTrailerPreset } from '../engine/moviePresets';
import type {
  AspectRatio,
  AudioMood,
  CameraMotion,
  ClipTransition,
  CloudVideoModel,
  ColorGrade,
  ProviderId,
  ProviderInfo,
  TimelineClip,
} from '../types/studio';

const STUDIO_STILLS = [
  { url: '/assets/movie-mars-citadel.jpg', label: 'Mars Monolith 70mm' },
  { url: '/assets/movie-cyber-chase.jpg', label: 'Tunnel Interceptor' },
  { url: '/assets/movie-samurai-snow.jpg', label: 'Samurai Snowfall' },
  { url: '/assets/movie-ocean-storm.jpg', label: 'North Atlantic Gale' },
];

const PROMPT_PRESETS = [
  'Matte-black futuristic interceptor sports car drifting aggressively through a rain-drenched concrete highway tunnel at night, glowing amber taillight streaks, flying sparks, dynamic tracking camera, 65mm anamorphic film',
  'Lone armored samurai walking steadily forward through falling snow in an ancient twilight cedar forest, warm lantern swaying in hand, snowflakes blowing across the lens, 65mm anamorphic cinematography',
  'Colossal dark monolith rising out of swirling Martian dust storms while a sleek reconnaissance craft flies past casting volumetric golden searchlights through the fog, 70mm IMAX tracking shot',
  'Weathered steel ship pitching violently over a massive dark North Atlantic wave under lightning and crashing sea spray, handheld action camera, Christopher Nolan film grain',
];

export type CloudVideoModelWithStatus = CloudVideoModel & { configured: boolean };

interface CinemaInspectorProps {
  aspectRatio: AspectRatio;
  audioMood: AudioMood;
  providers: ProviderInfo[];
  cloudModels: CloudVideoModelWithStatus[];
  onAddClip: (clip: Omit<TimelineClip, 'id' | 'startTime'>) => void;
  onLoadMoviePreset: (preset: MovieTrailerPreset) => void;
  onGenerateCloudVideo: (payload: {
    modelId: string;
    prompt: string;
    duration: number;
    assetUrl?: string;
  }) => Promise<void>;
  onOpenProviders: () => void;
  onRenderCinemaShot: (payload: {
    prompt: string;
    provider: ProviderId;
    cameraMotion: CameraMotion;
    colorGrade: ColorGrade;
    duration: number;
    assetUrl: string;
    fps: number;
    letterbox: boolean;
  }) => Promise<void>;
  isBusy: boolean;
  onUploadFile: (file: File) => Promise<string | null>;
  onUploadVideoClip: (file: File) => Promise<void>;
}

export const CinemaInspector: React.FC<CinemaInspectorProps> = ({
  cloudModels,
  onAddClip,
  onLoadMoviePreset,
  onGenerateCloudVideo,
  onOpenProviders,
  isBusy,
  onUploadFile,
  onUploadVideoClip,
}) => {
  const [modelId, setModelId] = useState<string>('fal-kling-21-t2v');
  const [prompt, setPrompt] = useState(PROMPT_PRESETS[0]);
  const [assetUrl, setAssetUrl] = useState('/assets/movie-cyber-chase.jpg');
  const [colorGrade, setColorGrade] = useState<ColorGrade>('kodak-2383');
  const [transition, setTransition] = useState<ClipTransition>('light-leak');
  const [duration, setDuration] = useState(5);
  const [customUploads, setCustomUploads] = useState<Array<{ url: string; label: string }>>([]);

  const imageFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);

  const selectedModel = cloudModels.find((m) => m.id === modelId) ?? cloudModels[0];
  const anyCloudReady = cloudModels.some((m) => m.configured);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploadedUrl = await onUploadFile(file);
    if (uploadedUrl) {
      setCustomUploads((prev) => [{ url: uploadedUrl, label: file.name.slice(0, 18) }, ...prev]);
      setAssetUrl(uploadedUrl);
    }
    e.target.value = '';
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadVideoClip(file);
    e.target.value = '';
  };

  const handleGenerateRealVideo = async () => {
    if (selectedModel && !selectedModel.configured) {
      onOpenProviders();
      return;
    }
    await onGenerateCloudVideo({
      modelId: selectedModel?.id ?? modelId,
      prompt,
      duration,
      assetUrl: selectedModel?.mode === 'image-to-video' ? assetUrl : undefined,
    });
  };

  const allStills = [...customUploads, ...STUDIO_STILLS];

  return (
    <div className="pane-body">
      {/* Real Generative GPU Video Section (fal.ai / Replicate) */}
      <div className="control-group">
        <label className="control-label" htmlFor="cloud-video-model">
          <span>Real AI Video Model (GPU)</span>
          <span
            className="control-value"
            style={{ color: selectedModel?.configured ? 'var(--status-ready)' : 'var(--accent-amber)' }}
          >
            {selectedModel?.configured ? '● GPU READY' : '○ KEY NEEDED'}
          </span>
        </label>
        <select
          id="cloud-video-model"
          className="field-select"
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
        >
          {cloudModels.length === 0 ? (
            <option value="fal-kling-21-t2v">Kling 2.1 Master T2V (via fal.ai)</option>
          ) : (
            cloudModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.configured ? '● Ready' : '○ Connect Key'}
              </option>
            ))
          )}
        </select>
        {selectedModel && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {selectedModel.tagline}
            {selectedModel.supportsAudio ? ' · Native AI Audio' : ''}
          </div>
        )}
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="cinema-prompt">
          <span>Scene Action & Camera Prompt</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '1px 5px', fontSize: 10 }}
            onClick={() => {
              const nextIdx = (PROMPT_PRESETS.indexOf(prompt) + 1) % PROMPT_PRESETS.length;
              setPrompt(PROMPT_PRESETS[nextIdx]);
            }}
          >
            Cycle Prompt
          </button>
        </label>
        <textarea
          id="cinema-prompt"
          className="field-textarea"
          style={{ minHeight: 88 }}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe real physical motion: subject action, camera tracking move, weather, lighting..."
        />
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="cinema-duration">
          <span>Clip Duration</span>
          <span className="control-value">{duration}s</span>
        </label>
        <input
          id="cinema-duration"
          type="range"
          className="field-range"
          min={4}
          max={10}
          step={1}
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          id="btn-generate-cloud-video"
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={handleGenerateRealVideo}
        >
          {selectedModel?.configured ? <Sparkles size={14} /> : <KeyRound size={14} />}
          {selectedModel?.configured
            ? isBusy
              ? 'Generating Real Video on GPU...'
              : `Generate Real AI Video (${selectedModel.name.split(' (')[0]})`
            : 'Connect fal.ai / Replicate Key for Real AI Video'}
        </button>

        <button
          id="btn-import-real-mp4"
          type="button"
          className="btn"
          onClick={() => videoFileRef.current?.click()}
        >
          <Upload size={14} />
          Import Real MP4 / WebM Clip to Timeline
        </button>
        <input
          ref={videoFileRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          style={{ display: 'none' }}
          onChange={handleVideoUpload}
        />
      </div>

      {!anyCloudReady && (
        <div
          className="job-card"
          style={{ padding: 10, borderColor: 'rgba(229, 154, 60, 0.35)', background: 'rgba(229, 154, 60, 0.06)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 11.5, color: 'var(--accent-amber)' }}>
            <Cpu size={13} /> 1 Key Unlocks Veo 3, Kling 2.1, Luma Ray 2 & Wan 2.1
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            Real moving AI video runs on cloud GPUs (no fake still-image fallback). Save a{' '}
            <strong>FAL_KEY</strong> or <strong>REPLICATE_API_TOKEN</strong> in{' '}
            <strong>Providers</strong>, or import your own MP4 footage above.
          </div>
        </div>
      )}

      <div className="divider" />

      {/* Reference Keyframe for Image-to-Video (Kling 2.1 I2V) */}
      <div className="control-group">
        <div className="control-label">
          <span>Keyframe (for Kling 2.1 Image-to-Video)</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '2px 6px', fontSize: 10.5 }}
            onClick={() => imageFileRef.current?.click()}
          >
            <Upload size={11} /> Upload
          </button>
          <input
            ref={imageFileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleImageUpload}
          />
        </div>
        <div className="asset-grid">
          {allStills.map((item) => (
            <button
              key={item.url}
              type="button"
              className={`asset-card ${assetUrl === item.url ? 'selected' : ''}`}
              onClick={() => setAssetUrl(item.url)}
            >
              <img src={item.url} alt={item.label} className="asset-thumb" />
              <div className="asset-caption">{item.label}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Color Grading & Post-FX applied on top of real video clips */}
      <div className="control-group">
        <span className="control-label">Film LUT (Applied Live to Video)</span>
        <div className="option-grid cols-3">
          {(
            [
              ['clean-rec709', 'Original'],
              ['kodak-2383', 'Kodak 2383'],
              ['dune-amber', 'Dune Amber'],
              ['bleach-bypass', 'Bleach Bypass'],
              ['teal-tungsten', 'Teal Tungsten'],
              ['noir-silver', 'Silver Noir'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${colorGrade === id ? 'active' : ''}`}
              onClick={() => setColorGrade(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Cut Transition</span>
        <div className="option-grid">
          {(
            [
              ['light-leak', '35mm Light Leak'],
              ['dip-black', 'Dip to Black'],
              ['crossfade', 'Crossfade'],
              ['cut', 'Hard Cut'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${transition === id ? 'active' : ''}`}
              onClick={() => setTransition(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="divider" />

      {/* Storyboard Templates */}
      <div className="control-group">
        <div className="control-label">
          <span>Storyboard Templates</span>
          <span className="control-value">2.39:1 SCOPE</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {MOVIE_TRAILER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              id={`btn-preset-${preset.id}`}
              type="button"
              className="scene-item"
              style={{ cursor: 'pointer', textAlign: 'left' }}
              onClick={() => onLoadMoviePreset(preset)}
            >
              <div className="scene-item-head">
                <span>{preset.title}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Play size={10} /> {preset.genre}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{preset.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      <button
        id="btn-add-cinema-timeline"
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() =>
          onAddClip({
            name: prompt.slice(0, 26) || 'Storyboard Frame',
            track: 'video',
            sourceType: 'cinema',
            duration,
            assetUrl,
            prompt,
            cameraMotion: 'dolly-in',
            cameraRig: 'steadicam',
            atmosphereFx: 'cinema-rain',
            colorGrade,
            transition,
            filmGrain: 0.22,
          })
        }
      >
        <Plus size={13} /> Add Storyboard Animatic Frame
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 11 }}>
        <Film size={12} />
        <span>Real cloud AI videos and uploaded MP4s play live on the timeline and stitch natively in FFmpeg.</span>
      </div>
    </div>
  );
};

export const CinemaModeIcon = Clapperboard;
