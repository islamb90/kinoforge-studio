import { Globe, Plus, Upload, UserSquare2, Volume2 } from 'lucide-react';
import React, { useRef, useState } from 'react';
import type { AvatarConfig, TimelineClip } from '../types/studio';

const LANGUAGES = [
  { code: 'en-US', label: 'English (Original)' },
  { code: 'es-ES', label: 'Spanish (ES)' },
  { code: 'fr-FR', label: 'French (FR)' },
  { code: 'ar-EG', label: 'Arabic (Egypt)' },
  { code: 'de-DE', label: 'German (DE)' },
  { code: 'ja-JP', label: 'Japanese (JA)' },
];

const DEFAULT_AVATAR: AvatarConfig = {
  presenterName: 'Daniel Mercer',
  presenterRole: 'Creative Director · KinoForge',
  presenterUrl: '/assets/avatar-host.jpg',
  script:
    'Welcome to KinoForge Studio. In under sixty seconds, you can direct AI cinema shots, build kinetic shorts, and master broadcast H.264 MP4s.',
  sourceLanguage: 'en-US',
  dubLanguage: 'en-US',
  dubbedScript: '',
  voiceId: '21m00Tcm4TlvDq8ikWAM',
  speakingRate: 1.0,
  showWaveform: true,
  showLowerThird: true,
  framing: 'studio-center',
};

interface AvatarInspectorProps {
  onAddAvatarClip: (clip: Omit<TimelineClip, 'id' | 'startTime'>) => void;
  onLivePreviewAvatar: (config: AvatarConfig, duration: number) => void;
  onUploadFile: (file: File) => Promise<string | null>;
  onToast: (msg: string) => void;
}

export const AvatarInspector: React.FC<AvatarInspectorProps> = ({
  onAddAvatarClip,
  onLivePreviewAvatar,
  onUploadFile,
  onToast,
}) => {
  const [config, setConfig] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [duration, setDuration] = useState(6);
  const [dubbing, setDubbing] = useState(false);
  const [dubNote, setDubNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (partial: Partial<AvatarConfig>) => {
    const next = { ...config, ...partial };
    setConfig(next);
    onLivePreviewAvatar(next, duration);
  };

  const handleUploadPortrait = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await onUploadFile(file);
    if (url) {
      patch({ presenterUrl: url });
      onToast('Uploaded custom presenter portrait.');
    }
    e.target.value = '';
  };

  const handleDubTranslate = async () => {
    setDubbing(true);
    try {
      const res = await fetch('/api/generate/dub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: config.script,
          targetLanguage: config.dubLanguage,
          voiceId: config.voiceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dubbing failed');
      const updated = { ...config, dubbedScript: data.dubbedScript };
      setConfig(updated);
      setDubNote(data.voiceNote || '');
      onLivePreviewAvatar(updated, duration);
      onToast(`Localized dubbing track prepared for ${config.dubLanguage}.`);
    } catch (err) {
      onToast(`Dubbing error: ${(err as Error).message}`);
    } finally {
      setDubbing(false);
    }
  };

  const handleSpeakPreview = () => {
    if (!('speechSynthesis' in window)) {
      onToast('Browser speech synthesis unavailable.');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(config.dubbedScript || config.script);
    u.lang = config.dubLanguage;
    u.rate = config.speakingRate;
    window.speechSynthesis.speak(u);
    onToast(`Speaking live preview (${config.dubLanguage}).`);
  };

  const handleAppend = () => {
    onAddAvatarClip({
      name: `Avatar · ${config.presenterName}`,
      track: 'video',
      sourceType: 'avatar',
      duration,
      assetUrl: config.presenterUrl,
      avatarConfig: config,
      colorGrade: 'portra-warm',
      transition: 'crossfade',
      filmGrain: 0.12,
    });
  };

  return (
    <div className="pane-body">
      <div className="control-group">
        <div className="control-label">
          <span>Studio Presenter Portrait</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '2px 6px', fontSize: 10.5 }}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={11} /> Upload Face
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleUploadPortrait}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-panel)', padding: 8, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
          <img
            src={config.presenterUrl}
            alt={config.presenterName}
            style={{ width: 52, height: 52, borderRadius: 6, objectFit: 'cover' }}
          />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <input
              type="text"
              className="field-input"
              style={{ padding: '5px 8px', fontSize: 12 }}
              value={config.presenterName}
              onChange={(e) => patch({ presenterName: e.target.value })}
              placeholder="Presenter Name"
            />
            <input
              type="text"
              className="field-input"
              style={{ padding: '5px 8px', fontSize: 11.5 }}
              value={config.presenterRole}
              onChange={(e) => patch({ presenterRole: e.target.value })}
              placeholder="Role / Title"
            />
          </div>
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Camera Framing</span>
        <div className="option-grid">
          {(
            [
              ['studio-center', 'Studio Close-Up'],
              ['split-pip', 'B-Roll + PiP Host'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${config.framing === id ? 'active' : ''}`}
              onClick={() => patch({ framing: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="avatar-script">
          <span>Teleprompter Script</span>
          <span className="control-value">{duration}s</span>
        </label>
        <textarea
          id="avatar-script"
          className="field-textarea"
          style={{ minHeight: 96 }}
          value={config.script}
          onChange={(e) => patch({ script: e.target.value })}
        />
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="avatar-dub-lang">
          <span>Multilingual Dub & Lip-Sync Target</span>
        </label>
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            id="avatar-dub-lang"
            className="field-select"
            value={config.dubLanguage}
            onChange={(e) => patch({ dubLanguage: e.target.value })}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <button
            id="btn-dub-translate"
            type="button"
            className="btn btn-primary"
            disabled={dubbing}
            onClick={handleDubTranslate}
          >
            <Globe size={13} />
            {dubbing ? 'Dubbing...' : 'Dub'}
          </button>
        </div>
      </div>

      {config.dubbedScript && (
        <div className="control-group">
          <span className="control-label">Localized Dub Script ({config.dubLanguage})</span>
          <textarea
            className="field-textarea"
            style={{ minHeight: 58 }}
            value={config.dubbedScript}
            onChange={(e) => patch({ dubbedScript: e.target.value })}
          />
        </div>
      )}

      {dubNote && <div className="job-log">{dubNote}</div>}

      <div className="control-row">
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={config.showWaveform}
            onChange={(e) => patch({ showWaveform: e.target.checked })}
          />
          Audio Waveform
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={config.showLowerThird}
            onChange={(e) => patch({ showLowerThird: e.target.checked })}
          />
          Lower Third
        </label>
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor="avatar-dur">
          <span>Take Duration</span>
          <span className="control-value">{duration}s</span>
        </label>
        <input
          id="avatar-dur"
          type="range"
          className="field-range"
          min={3}
          max={15}
          step={0.5}
          value={duration}
          onChange={(e) => {
            const val = Number(e.target.value);
            setDuration(val);
            onLivePreviewAvatar(config, val);
          }}
        />
      </div>

      <div className="divider" />

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          id="btn-add-avatar-timeline"
          type="button"
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={handleAppend}
        >
          <Plus size={14} />
          Add Presenter to Timeline
        </button>
        <button type="button" className="btn" onClick={handleSpeakPreview} title="Hear spoken preview">
          <Volume2 size={14} />
        </button>
      </div>
    </div>
  );
};

export const AvatarModeIcon = UserSquare2;
