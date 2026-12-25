import { Cpu, Download, Film, FileText, X } from 'lucide-react';
import React, { useState } from 'react';
import type { AspectRatio, AudioMood } from '../types/studio';
import { ASPECT_RESOLUTIONS } from '../types/studio';

interface ExportModalProps {
  aspectRatio: AspectRatio;
  audioMood: AudioMood;
  totalDuration: number;
  isExporting: boolean;
  exportStage: string;
  onClose: () => void;
  onExportCanvasMaster: (opts: { title: string; quality: 'hd' | 'fhd'; fps: number; audioMood: AudioMood }) => Promise<void>;
  onExportServerTimeline: (opts: { title: string; quality: 'hd' | 'fhd'; fps: number; audioMood: AudioMood }) => Promise<void>;
  onExportSrt: () => Promise<void>;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  aspectRatio,
  audioMood: initialAudioMood,
  totalDuration,
  isExporting,
  exportStage,
  onClose,
  onExportCanvasMaster,
  onExportServerTimeline,
  onExportSrt,
}) => {
  const [title, setTitle] = useState('KinoForge Master Cut');
  const [quality, setQuality] = useState<'hd' | 'fhd'>('hd');
  const [fps, setFps] = useState(30);
  const [audioMood, setAudioMood] = useState<AudioMood>(initialAudioMood);

  const spec = ASPECT_RESOLUTIONS[aspectRatio][quality];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Film size={17} color="#e59a3c" />
            <h2 className="modal-title">Master Export & FFmpeg Delivery</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="control-group">
            <label className="control-label" htmlFor="export-title">
              <span>Output Filename / Title</span>
              <span className="control-value">
                {spec.width}×{spec.height} · {totalDuration.toFixed(1)}s
              </span>
            </label>
            <input
              id="export-title"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="control-row">
            <div className="control-group">
              <span className="control-label">Resolution</span>
              <div className="option-grid">
                <button
                  type="button"
                  className={`option-chip ${quality === 'hd' ? 'active' : ''}`}
                  onClick={() => setQuality('hd')}
                >
                  720p Fast
                </button>
                <button
                  type="button"
                  className={`option-chip ${quality === 'fhd' ? 'active' : ''}`}
                  onClick={() => setQuality('fhd')}
                >
                  1080p Master
                </button>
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
                    {rate}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">FFmpeg Master Sound Bed</span>
            <div className="option-grid">
              {(
                [
                  ['zimmer-braam', 'Cinema Sub-Bass'],
                  ['ambient-cinema', 'Ambient Cinema'],
                  ['pulse-synth', 'Pulse Synth'],
                  ['warm-documentary', 'Warm Documentary'],
                  ['none', 'Silent Video'],
                ] as Array<[AudioMood, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`option-chip ${audioMood === id ? 'active' : ''}`}
                  onClick={() => setAudioMood(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {isExporting && (
            <div className="job-card" style={{ borderColor: 'var(--accent-amber)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: 12.5 }}>{exportStage || 'Encoding H.264 MP4...'}</span>
                <span className="status-dot recording" />
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: '68%' }} />
              </div>
            </div>
          )}

          <div className="divider" />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <button
              id="btn-export-server-mp4"
              type="button"
              className="btn btn-primary"
              disabled={isExporting}
              onClick={() => onExportServerTimeline({ title, quality, fps, audioMood })}
            >
              <Cpu size={15} />
              Render H.264 MP4 on FFmpeg Server (Fast Direct)
            </button>

            <button
              id="btn-export-canvas-mp4"
              type="button"
              className="btn"
              disabled={isExporting}
              onClick={() => onExportCanvasMaster({ title, quality, fps, audioMood })}
            >
              <Download size={15} />
              Capture Frame-Exact Canvas + Transcode to MP4
            </button>

            <button type="button" className="btn btn-ghost" disabled={isExporting} onClick={onExportSrt}>
              <FileText size={14} />
              Download Timeline Subtitles (.SRT)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
