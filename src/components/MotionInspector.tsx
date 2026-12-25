import { Code2, Layers, Plus, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import type { MotionConfig, MotionTemplateId, TimelineClip } from '../types/studio';

const ACCENT_SWATCHES = ['#e59a3c', '#3ba574', '#4d94b8', '#dc4c4c', '#f2efe9'];

const DEFAULT_MOTION: MotionConfig = {
  templateId: 'kinetic-title',
  eyebrow: 'KINOFORGE RELEASE 2.4',
  headline: 'Direct Cinema At Code Speed',
  subheadline: 'Deterministic 60fps motion templates with native H.264 FFmpeg mastering.',
  metricValue: '4.8M+',
  metricLabel: 'Frames Rendered Under 120ms',
  compareLeftLabel: 'Manual Keyframes',
  compareRightLabel: 'Programmatic Engine',
  accentColor: '#e59a3c',
  bgTone: 'obsidian',
  easing: 'expo-out',
};

interface MotionInspectorProps {
  onAddMotionClip: (clip: Omit<TimelineClip, 'id' | 'startTime'>) => void;
  onLivePreviewMotion: (config: MotionConfig, duration: number) => void;
}

export const MotionInspector: React.FC<MotionInspectorProps> = ({
  onAddMotionClip,
  onLivePreviewMotion,
}) => {
  const [config, setConfig] = useState<MotionConfig>(DEFAULT_MOTION);
  const [duration, setDuration] = useState(4.5);
  const [showJson, setShowJson] = useState(false);

  const patch = (partial: Partial<MotionConfig>) => {
    const next = { ...config, ...partial };
    setConfig(next);
    onLivePreviewMotion(next, duration);
  };

  const handleInsert = () => {
    onAddMotionClip({
      name: `Motion · ${config.templateId}`,
      track: 'video',
      sourceType: 'motion',
      duration,
      motionConfig: config,
      transition: 'crossfade',
      filmGrain: 0.08,
    });
  };

  return (
    <div className="pane-body">
      <div className="control-group">
        <div className="control-label">
          <span>Motion Template</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '1px 6px', fontSize: 10.5 }}
            onClick={() => setShowJson((v) => !v)}
          >
            <Code2 size={11} /> {showJson ? 'Visual UI' : 'JSON Props'}
          </button>
        </div>
        <div className="option-grid">
          {(
            [
              ['kinetic-title', 'Kinetic Title'],
              ['kpi-showcase', 'KPI Data Reveal'],
              ['product-launch', 'Product Launch'],
              ['split-compare', 'Split Compare'],
              ['lower-third', 'Lower Third'],
            ] as Array<[MotionTemplateId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${config.templateId === id ? 'active' : ''}`}
              onClick={() => patch({ templateId: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {showJson ? (
        <div className="control-group">
          <span className="control-label">Programmatic Composition Props (JSON)</span>
          <textarea
            className="field-textarea"
            style={{ minHeight: 240, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
            value={JSON.stringify(config, null, 2)}
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value) as MotionConfig;
                setConfig(parsed);
                onLivePreviewMotion(parsed, duration);
              } catch {
                // ignore intermediate JSON syntax while editing
              }
            }}
          />
        </div>
      ) : (
        <>
          <div className="control-group">
            <label className="control-label" htmlFor="motion-eyebrow">
              <span>Eyebrow / Kicker</span>
            </label>
            <input
              id="motion-eyebrow"
              type="text"
              className="field-input"
              value={config.eyebrow}
              onChange={(e) => patch({ eyebrow: e.target.value })}
            />
          </div>

          <div className="control-group">
            <label className="control-label" htmlFor="motion-headline">
              <span>Primary Headline</span>
            </label>
            <input
              id="motion-headline"
              type="text"
              className="field-input"
              value={config.headline}
              onChange={(e) => patch({ headline: e.target.value })}
            />
          </div>

          <div className="control-group">
            <label className="control-label" htmlFor="motion-sub">
              <span>Subheadline</span>
            </label>
            <textarea
              id="motion-sub"
              className="field-textarea"
              style={{ minHeight: 54 }}
              value={config.subheadline}
              onChange={(e) => patch({ subheadline: e.target.value })}
            />
          </div>

          <div className="control-row" style={{ gridTemplateColumns: '108px 1fr' }}>
            <div className="control-group">
              <label className="control-label" htmlFor="motion-metric-val">
                <span>Metric Value</span>
              </label>
              <input
                id="motion-metric-val"
                type="text"
                className="field-input"
                value={config.metricValue}
                onChange={(e) => patch({ metricValue: e.target.value })}
              />
            </div>
            <div className="control-group">
              <label className="control-label" htmlFor="motion-metric-label">
                <span>Metric Label</span>
              </label>
              <input
                id="motion-metric-label"
                type="text"
                className="field-input"
                value={config.metricLabel}
                onChange={(e) => patch({ metricLabel: e.target.value })}
              />
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">Surface Palette</span>
            <div className="option-grid">
              {(
                [
                  ['obsidian', 'Obsidian Slate'],
                  ['warm-film', 'Warm Film'],
                  ['blueprint-dark', 'Blueprint Dark'],
                  ['alabaster', 'Editorial Light'],
                ] as const
              ).map(([tone, label]) => (
                <button
                  key={tone}
                  type="button"
                  className={`option-chip ${config.bgTone === tone ? 'active' : ''}`}
                  onClick={() => patch({ bgTone: tone })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="control-row">
            <div className="control-group">
              <span className="control-label">Accent</span>
              <div style={{ display: 'flex', gap: 7, paddingTop: 4 }}>
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Accent ${hex}`}
                    onClick={() => patch({ accentColor: hex })}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 5,
                      background: hex,
                      border:
                        config.accentColor === hex
                          ? '2px solid #fff'
                          : '1px solid rgba(255,255,255,0.2)',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="control-group">
              <label className="control-label" htmlFor="motion-dur">
                <span>Duration</span>
                <span className="control-value">{duration}s</span>
              </label>
              <input
                id="motion-dur"
                type="range"
                className="field-range"
                min={2}
                max={10}
                step={0.5}
                value={duration}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDuration(val);
                  onLivePreviewMotion(config, val);
                }}
              />
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">Motion Easing Curve</span>
            <div className="option-grid cols-3">
              {(
                [
                  ['expo-out', 'Expo Out'],
                  ['cubic-in-out', 'Cubic Smooth'],
                  ['spring-snap', 'Spring Snap'],
                ] as const
              ).map(([ease, label]) => (
                <button
                  key={ease}
                  type="button"
                  className={`option-chip ${config.easing === ease ? 'active' : ''}`}
                  onClick={() => patch({ easing: ease })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="divider" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          id="btn-preview-motion"
          type="button"
          className="btn btn-primary"
          onClick={() => onLivePreviewMotion(config, duration)}
        >
          <Sparkles size={14} />
          Preview Motion Scene Live
        </button>
        <button id="btn-add-motion-timeline" type="button" className="btn" onClick={handleInsert}>
          <Plus size={14} />
          Append Motion Scene to Timeline
        </button>
      </div>
    </div>
  );
};

export const MotionModeIcon = Layers;
