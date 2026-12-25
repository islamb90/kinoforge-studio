import { Clapperboard, Film, Play, Plus, Sparkles, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { MOVIE_TRAILER_PRESETS, type MovieTrailerPreset } from '../engine/moviePresets';
import type {
  AspectRatio,
  AtmosphereFx,
  AudioMood,
  CameraMotion,
  CameraRig,
  ClipTransition,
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
  { url: '/assets/cinema-desert.jpg', label: 'Volcanic Dunes 65mm' },
  { url: '/assets/cinema-pavilion.jpg', label: 'Alpine Glass Pavilion' },
];

const PROMPT_PRESETS = [
  'Colossal brutalist monolith rising from Mars dust storm, hovering recon craft casting volumetric amber searchlights, 70mm IMAX',
  'Matte-black futuristic interceptor drifting through rain-drenched concrete highway tunnel at night, glowing sparks, Roger Deakins lighting',
  'Lone dark-armored samurai standing beneath snowy cedars at twilight carrying a glowing lantern, slow 65mm anamorphic dolly-in',
  'Weathered steel research vessel pitching over a towering North Atlantic storm wave under lightning and sea spray, 65mm film',
];

interface CinemaInspectorProps {
  aspectRatio: AspectRatio;
  audioMood: AudioMood;
  providers: ProviderInfo[];
  onAddClip: (clip: Omit<TimelineClip, 'id' | 'startTime'>) => void;
  onLoadMoviePreset: (preset: MovieTrailerPreset) => void;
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
}

export const CinemaInspector: React.FC<CinemaInspectorProps> = ({
  providers,
  onAddClip,
  onLoadMoviePreset,
  onRenderCinemaShot,
  isBusy,
  onUploadFile,
}) => {
  const [prompt, setPrompt] = useState(PROMPT_PRESETS[0]);
  const [provider, setProvider] = useState<ProviderId>('local-ffmpeg');
  const [assetUrl, setAssetUrl] = useState('/assets/movie-mars-citadel.jpg');
  const [cameraMotion, setCameraMotion] = useState<CameraMotion>('dolly-in');
  const [cameraRig, setCameraRig] = useState<CameraRig>('steadicam');
  const [atmosphereFx, setAtmosphereFx] = useState<AtmosphereFx>('volumetric-dust');
  const [colorGrade, setColorGrade] = useState<ColorGrade>('dune-amber');
  const [transition, setTransition] = useState<ClipTransition>('light-leak');
  const [anamorphicFlare, setAnamorphicFlare] = useState(true);
  const [rackFocus, setRackFocus] = useState(true);
  const [duration, setDuration] = useState(4.5);
  const [fps, setFps] = useState(24);
  const [filmGrain, setFilmGrain] = useState(0.28);
  const [customUploads, setCustomUploads] = useState<Array<{ url: string; label: string }>>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const videoProviders = providers.filter((p) => p.category === 'engine' || p.category === 'video');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploadedUrl = await onUploadFile(file);
    if (uploadedUrl) {
      setCustomUploads((prev) => [{ url: uploadedUrl, label: file.name.slice(0, 18) }, ...prev]);
      setAssetUrl(uploadedUrl);
    }
    e.target.value = '';
  };

  const handleAddToTimeline = () => {
    onAddClip({
      name: prompt.slice(0, 26) || 'Cinema Shot',
      track: 'video',
      sourceType: 'cinema',
      duration,
      assetUrl,
      prompt,
      provider,
      cameraMotion,
      cameraRig,
      atmosphereFx,
      anamorphicFlare,
      rackFocus,
      colorGrade,
      transition,
      filmGrain,
    });
  };

  const handleGenerateShot = async () => {
    await onRenderCinemaShot({
      prompt,
      provider,
      cameraMotion,
      colorGrade,
      duration,
      assetUrl,
      fps,
      letterbox: true,
    });
  };

  const allStills = [...customUploads, ...STUDIO_STILLS];

  return (
    <div className="pane-body">
      {/* Hollywood One-Click Movie Trailer Presets */}
      <div className="control-group">
        <div className="control-label">
          <span>Movie Trailer Sequences</span>
          <span className="control-value">2.39:1 SCOPE</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {MOVIE_TRAILER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              id={`btn-preset-${preset.id}`}
              type="button"
              className="scene-item"
              style={{
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'border-color 140ms ease, background 140ms ease',
              }}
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

      <div className="divider" />

      <div className="control-group">
        <label className="control-label" htmlFor="cinema-provider">
          <span>Generation Engine</span>
          <span className="control-value">{provider === 'local-ffmpeg' ? 'ZERO-KEY READY' : 'BYOK ROUTER'}</span>
        </label>
        <select
          id="cinema-provider"
          className="field-select"
          value={provider}
          onChange={(e) => setProvider(e.target.value as ProviderId)}
        >
          {videoProviders.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} {p.configured ? '● Ready' : '○ Local Fallback'}
            </option>
          ))}
        </select>
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="cinema-prompt">
          <span>Director Shot Prompt</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '1px 5px', fontSize: 10 }}
            onClick={() => {
              const nextIdx = (PROMPT_PRESETS.indexOf(prompt) + 1) % PROMPT_PRESETS.length;
              setPrompt(PROMPT_PRESETS[nextIdx]);
            }}
          >
            Cycle Idea
          </button>
        </label>
        <textarea
          id="cinema-prompt"
          className="field-textarea"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe lighting, lens focal length, camera move, and weather..."
        />
      </div>

      <div className="control-group">
        <div className="control-label">
          <span>65mm Movie Keyframe</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '2px 6px', fontSize: 10.5 }}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={11} /> Upload
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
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

      <div className="control-group">
        <span className="control-label">Camera Choreography</span>
        <div className="option-grid cols-3">
          {(
            [
              ['dolly-in', 'Dolly In'],
              ['dolly-out', 'Pull Back'],
              ['vertigo-zoom', 'Vertigo'],
              ['pan-left', 'Track L'],
              ['pan-right', 'Track R'],
              ['crane-up', 'Crane Rise'],
              ['orbit-drift', 'Orbit'],
              ['whip-pan', 'Whip Pan'],
              ['static', 'Locked'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${cameraMotion === id ? 'active' : ''}`}
              onClick={() => setCameraMotion(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Camera Rig Physics</span>
        <div className="option-grid">
          {(
            [
              ['steadicam', 'Steadicam Float'],
              ['handheld-35mm', 'Handheld 35mm'],
              ['action-shake', 'Action Impact'],
              ['tripod', 'Locked Tripod'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${cameraRig === id ? 'active' : ''}`}
              onClick={() => setCameraRig(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Atmospheric Weather & Particle FX</span>
        <div className="option-grid cols-3">
          {(
            [
              ['volumetric-dust', 'Gold Dust'],
              ['cinema-rain', 'Storm Rain'],
              ['fire-embers', 'Fire Embers'],
              ['heavy-snow', 'Heavy Snow'],
              ['none', 'Clean Air'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${atmosphereFx === id ? 'active' : ''}`}
              onClick={() => setAtmosphereFx(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Director Film LUT</span>
        <div className="option-grid cols-3">
          {(
            [
              ['dune-amber', 'Dune Amber'],
              ['kodak-2383', 'Kodak 2383'],
              ['bleach-bypass', 'Bleach Bypass'],
              ['teal-tungsten', 'Teal Tungsten'],
              ['portra-warm', 'Portra Warm'],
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

      <div className="control-row">
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={anamorphicFlare}
            onChange={(e) => setAnamorphicFlare(e.target.checked)}
          />
          Anamorphic Flare
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={rackFocus}
            onChange={(e) => setRackFocus(e.target.checked)}
          />
          Opening Rack Focus
        </label>
      </div>

      <div className="control-row">
        <div className="control-group">
          <label className="control-label" htmlFor="cinema-duration">
            <span>Duration</span>
            <span className="control-value">{duration}s</span>
          </label>
          <input
            id="cinema-duration"
            type="range"
            className="field-range"
            min={2}
            max={12}
            step={0.5}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          />
        </div>
        <div className="control-group">
          <label className="control-label" htmlFor="cinema-grain">
            <span>65mm Grain</span>
            <span className="control-value">{Math.round(filmGrain * 100)}%</span>
          </label>
          <input
            id="cinema-grain"
            type="range"
            className="field-range"
            min={0}
            max={1}
            step={0.05}
            value={filmGrain}
            onChange={(e) => setFilmGrain(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Frame Rate</span>
        <div className="option-grid cols-3">
          {[24, 30, 60].map((rate) => (
            <button
              key={rate}
              type="button"
              className={`option-chip ${fps === rate ? 'active' : ''}`}
              onClick={() => setFps(rate)}
            >
              {rate} fps
            </button>
          ))}
        </div>
      </div>

      <div className="divider" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          id="btn-render-cinema-shot"
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={handleGenerateShot}
        >
          <Sparkles size={14} />
          {isBusy ? 'Mastering 2.39:1 MP4...' : 'Render CinemaScope H.264 Shot'}
        </button>
        <button
          id="btn-add-cinema-timeline"
          type="button"
          className="btn"
          onClick={handleAddToTimeline}
        >
          <Plus size={14} />
          Append Movie Shot to Timeline
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 11 }}>
        <Film size={12} />
        <span>Includes weather physics, rack focus, anamorphic lens flare, and 2.39:1 CinemaScope delivery.</span>
      </div>
    </div>
  );
};

export const CinemaModeIcon = Clapperboard;
