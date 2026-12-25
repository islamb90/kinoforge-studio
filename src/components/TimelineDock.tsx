import { Copy, Film, Minus, Music, Plus, Trash2, Type } from 'lucide-react';
import React, { useRef, useState } from 'react';
import type { TimelineClip } from '../types/studio';

interface TimelineDockProps {
  clips: TimelineClip[];
  selectedClipId: string | null;
  currentTime: number;
  totalDuration: number;
  onSelectClip: (id: string | null) => void;
  onSeek: (sec: number) => void;
  onTrimClip: (id: string, deltaSec: number) => void;
  onDuplicateClip: (id: string) => void;
  onDeleteClip: (id: string) => void;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  clips,
  selectedClipId,
  currentTime,
  totalDuration,
  onSelectClip,
  onSeek,
  onTrimClip,
  onDuplicateClip,
  onDeleteClip,
}) => {
  const [pxPerSec, setPxPerSec] = useState(48);
  const lanesRef = useRef<HTMLDivElement>(null);

  const timelineLength = Math.max(20, Math.ceil(totalDuration + 4));
  const totalWidth = timelineLength * pxPerSec;

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;

  const handleRulerPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    const nextSec = Math.min(totalDuration, x / pxPerSec);
    onSeek(nextSec);
  };

  const renderTrackClips = (track: TimelineClip['track']) =>
    clips
      .filter((c) => c.track === track)
      .map((clip) => (
        <div
          key={clip.id}
          role="button"
          tabIndex={0}
          className={`timeline-clip type-${clip.sourceType} ${selectedClipId === clip.id ? 'selected' : ''}`}
          style={{
            left: `${clip.startTime * pxPerSec}px`,
            width: `${Math.max(48, clip.duration * pxPerSec - 3)}px`,
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectClip(clip.id);
            onSeek(clip.startTime + 0.05);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              onSelectClip(clip.id);
              onSeek(clip.startTime + 0.05);
            }
          }}
          title={`${clip.name} (${clip.duration.toFixed(1)}s)`}
        >
          <span className="clip-name">{clip.name}</span>
          <span className="clip-dur">{clip.duration.toFixed(1)}s</span>
        </div>
      ));

  const ticks: number[] = [];
  const step = pxPerSec < 36 ? 4 : 2;
  for (let s = 0; s <= timelineLength; s += step) {
    ticks.push(s);
  }

  return (
    <section className="timeline-dock" aria-label="Multi-track video timeline">
      <div className="timeline-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="pane-badge">SEQUENCE TIMELINE</span>
          {selectedClip ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 500 }}>
                {selectedClip.name}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                title="Shorten clip by 0.5s"
                onClick={() => onTrimClip(selectedClip.id, -0.5)}
              >
                <Minus size={11} /> 0.5s
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Extend clip by 0.5s"
                onClick={() => onTrimClip(selectedClip.id, 0.5)}
              >
                <Plus size={11} /> 0.5s
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Duplicate clip"
                onClick={() => onDuplicateClip(selectedClip.id)}
              >
                <Copy size={11} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Delete selected clip"
                onClick={() => onDeleteClip(selectedClip.id)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ) : (
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Click any clip to trim, duplicate, or scrub its start frame
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-muted)' }}>
            ZOOM
          </span>
          <input
            type="range"
            className="field-range"
            style={{ width: 96 }}
            min={24}
            max={92}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="timeline-body">
        <div className="track-headers">
          <div className="track-header-ruler">TIMECODE</div>
          <div className="track-label">
            <Film size={12} color="#e59a3c" /> V1 VIDEO
          </div>
          <div className="track-label">
            <Type size={12} color="#4d94b8" /> T1 OVERLAY
          </div>
          <div className="track-label">
            <Music size={12} color="#3ba574" /> A1 AUDIO
          </div>
        </div>

        <div className="timeline-lanes-scroll" ref={lanesRef}>
          <div className="timeline-lanes-inner" style={{ width: `${totalWidth}px` }}>
            <div className="timeline-ruler" onClick={handleRulerPointer}>
              {ticks.map((sec) => (
                <div key={sec} className="ruler-tick" style={{ left: `${sec * pxPerSec}px` }}>
                  00:{String(sec).padStart(2, '0')}
                </div>
              ))}
            </div>

            <div className="timeline-lane" onClick={() => onSelectClip(null)}>
              {renderTrackClips('video')}
            </div>
            <div className="timeline-lane" onClick={() => onSelectClip(null)}>
              {renderTrackClips('overlay')}
            </div>
            <div className="timeline-lane" onClick={() => onSelectClip(null)}>
              {renderTrackClips('audio')}
            </div>

            <div className="playhead-line" style={{ left: `${currentTime * pxPerSec}px` }}>
              <div className="playhead-head" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
