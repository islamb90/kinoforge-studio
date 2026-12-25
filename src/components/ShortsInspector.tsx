import { Copy, Download, Flame, Hash, Layers, Sparkles, Volume2 } from 'lucide-react';
import React, { useState } from 'react';
import type { CaptionStyle, ShortsScene } from '../types/studio';

interface ViralSeoPackView {
  engine: string;
  recentSearchedQueries: string[];
  youtubeHorizontal: {
    titles: string[];
    tags: string[];
    topHashtags: string[];
    pinnedComment: string;
  };
  verticalShortsReelsTikTok: {
    hookCaption: string;
    tiktokHashtags: string[];
    reelsHashtags: string[];
    youtubeShortsHashtags: string[];
  };
  bestPostingTimesCairo: string[];
}

interface ShortsInspectorProps {
  onLoadShortToTimeline: (scenes: ShortsScene[], captionStyle: CaptionStyle, title: string) => void;
  onExportSrt: () => Promise<void>;
  onToast: (msg: string) => void;
}

const DEFAULT_SCENES: ShortsScene[] = [
  {
    id: 'short-init-1',
    narration: 'Nobody talks about why 24 frames per second still feels more cinematic than 60.',
    visualPrompt: 'Rain-soaked Tokyo alleyway with warm lantern glow, slow dolly-in',
    assetUrl: '/assets/shorts-tokyo.jpg',
    duration: 4.5,
    cameraMotion: 'dolly-in',
    highlightWords: ['24', 'frames', 'cinematic'],
  },
  {
    id: 'short-init-2',
    narration: 'The slight motion blur tricks the human brain into filling in the movement itself.',
    visualPrompt: 'Lone explorer walking across volcanic dunes at golden hour',
    assetUrl: '/assets/cinema-desert.jpg',
    duration: 4.5,
    cameraMotion: 'pan-right',
    highlightWords: ['motion', 'blur', 'brain'],
  },
  {
    id: 'short-init-3',
    narration: 'Combine warm tungsten highlights with deep matte shadows and every frame holds attention.',
    visualPrompt: 'Alpine glass pavilion glowing softly at twilight',
    assetUrl: '/assets/cinema-pavilion.jpg',
    duration: 4.5,
    cameraMotion: 'crane-up',
    highlightWords: ['tungsten', 'shadows', 'attention'],
  },
];

export const ShortsInspector: React.FC<ShortsInspectorProps> = ({
  onLoadShortToTimeline,
  onExportSrt,
  onToast,
}) => {
  const [topic, setTopic] = useState('قصة حمزة وأنس — الصدق بينجّي');
  const [tone, setTone] = useState<'viral-hook' | 'documentary' | 'luxury-editorial' | 'tech-explainer'>('viral-hook');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('hormozi-bold');
  const [scenes, setScenes] = useState<ShortsScene[]>(DEFAULT_SCENES);
  const [hookScore, setHookScore] = useState(94);
  const [voiceNote, setVoiceNote] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [seoLoading, setSeoLoading] = useState(false);
  const [seoPack, setSeoPack] = useState<ViralSeoPackView | null>(null);

  const handleGenerateSeoPack = async () => {
    setSeoLoading(true);
    try {
      const res = await fetch('/api/pipeline/seo-pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, language: 'ar', region: 'Egypt & MENA' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate SEO pack');
      setSeoPack(data.pack);
      onToast(`Generated live trending hashtags & SEO pack (${data.pack.engine}).`);
    } catch (err) {
      onToast(`SEO Pack error: ${(err as Error).message}`);
    } finally {
      setSeoLoading(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    onToast(`Copied ${label} to clipboard.`);
  };

  const handleGenerateStoryboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/generate/shorts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, tone, sceneCount: 4 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate storyboard');
      setScenes(data.scenes);
      setHookScore(data.hookScore ?? 92);
      setVoiceNote(data.voiceNote || '');
      onLoadShortToTimeline(data.scenes, captionStyle, data.title || topic);
      onToast(`Generated ${data.scenes.length}-scene viral short and loaded to 9:16 timeline.`);
    } catch (err) {
      onToast(`Storyboard error: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewVoice = () => {
    if (!('speechSynthesis' in window)) {
      onToast('Browser speech synthesis unavailable in this environment.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(scenes.map((s) => s.narration).join(' '));
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
    onToast('Playing browser narrator preview.');
  };

  const updateSceneNarration = (id: string, text: string) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, narration: text } : s)));
  };

  return (
    <div className="pane-body">
      <div className="control-group">
        <label className="control-label" htmlFor="shorts-topic">
          <span>Video Topic / Hook Idea</span>
          <span className="control-value">HOOK {hookScore}/100</span>
        </label>
        <input
          id="shorts-topic"
          type="text"
          className="field-input"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. How Film Directors Use Lighting Psychology"
        />
      </div>

      <div className="control-group">
        <span className="control-label">Pacing & Script Style</span>
        <div className="option-grid">
          {(
            [
              ['viral-hook', 'Viral Hook'],
              ['documentary', 'Documentary'],
              ['luxury-editorial', 'Luxury Editorial'],
              ['tech-explainer', 'Tech Explainer'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${tone === id ? 'active' : ''}`}
              onClick={() => setTone(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="control-group">
        <span className="control-label">Kinetic Caption Style</span>
        <div className="option-grid">
          {(
            [
              ['hormozi-bold', 'Hormozi Bold'],
              ['kinetic-amber', 'Amber Highlight'],
              ['editorial-serif', 'Editorial Serif'],
              ['minimal-sub', 'Minimal Bar'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`option-chip ${captionStyle === id ? 'active' : ''}`}
              onClick={() => setCaptionStyle(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          id="btn-generate-shorts"
          type="button"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={loading}
          onClick={handleGenerateStoryboard}
        >
          <Sparkles size={14} />
          {loading ? 'Directing Scenes...' : 'Generate Auto Short'}
        </button>
        <button
          type="button"
          className="btn"
          title="Preview narrator voiceover"
          onClick={handlePreviewVoice}
        >
          <Volume2 size={14} />
        </button>
      </div>

      {voiceNote && (
        <div className="job-log" title={voiceNote}>
          {voiceNote}
        </div>
      )}

      <div className="divider" />

      <div className="control-group">
        <div className="control-label">
          <span>Scene Breakdown ({scenes.length} Cuts)</span>
          <span className="control-value">
            {scenes.reduce((a, s) => a + s.duration, 0).toFixed(1)}s TOTAL
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {scenes.map((scene, idx) => (
            <div key={scene.id} className="scene-item">
              <div className="scene-item-head">
                <span>SCENE 0{idx + 1} · {scene.cameraMotion.toUpperCase()}</span>
                <span>{scene.duration}s</span>
              </div>
              <textarea
                className="field-textarea"
                style={{ minHeight: 54, fontSize: 12 }}
                value={scene.narration}
                onChange={(e) => updateSceneNarration(scene.id, e.target.value)}
              />
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          id="btn-apply-shorts-timeline"
          type="button"
          className="btn"
          style={{ flex: 1 }}
          onClick={() => {
            onLoadShortToTimeline(scenes, captionStyle, topic);
            onToast('Loaded 9:16 Shorts sequence onto the timeline.');
          }}
        >
          <Layers size={14} />
          Sync to Timeline
        </button>
        <button type="button" className="btn" onClick={onExportSrt}>
          <Download size={14} />
          .SRT
        </button>
      </div>

      <div className="divider" />

      <div className="control-group">
        <div className="control-label">
          <span>Pixar 3D Long-Form Story Engine</span>
          <span className="control-value">9:16 ≤ 3m · 16:9 ≤ 15m</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={async () => {
              const res = await fetch('/api/generate/pixar-longform', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'vertical', maxDurationSec: 180 }),
              });
              const data = await res.json();
              onToast(res.ok ? `Started 9:16 Vertical Pixar render (up to 3m): ${data.job?.id}` : data.error);
            }}
          >
            <Sparkles size={14} />
            Vertical 9:16 (3m)
          </button>
          <button
            type="button"
            className="btn"
            style={{ flex: 1 }}
            onClick={async () => {
              const res = await fetch('/api/generate/pixar-longform', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'horizontal', maxDurationSec: 900 }),
              });
              const data = await res.json();
              onToast(res.ok ? `Started 16:9 Full Story Pixar render (up to 15m): ${data.job?.id}` : data.error);
            }}
          >
            <Sparkles size={14} />
            Horizontal 16:9 (15m)
          </button>
        </div>
      </div>

      <div className="divider" />

      <div className="control-group">
        <div className="control-label">
          <span>Recent Searched Hashtags & SEO Pack</span>
          <span className="control-value">{seoPack ? seoPack.engine.toUpperCase() : 'LIVE SEARCH'}</span>
        </div>
        <button
          type="button"
          className="btn"
          style={{ width: '100%' }}
          disabled={seoLoading}
          onClick={handleGenerateSeoPack}
        >
          <Hash size={14} />
          {seoLoading ? 'Searching Trending Hashtags...' : 'Generate Recent Hashtags & YouTube/TikTok SEO'}
        </button>

        {seoPack && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            <div className="scene-item" dir="rtl">
              <div className="scene-item-head">
                <span>TIKTOK / REELS / SHORTS HASHTAGS</span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => copyText(seoPack.verticalShortsReelsTikTok.tiktokHashtags.join(' '), 'TikTok Hashtags')}
                >
                  <Copy size={11} /> Copy
                </button>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.6, color: '#e8c47a' }}>
                {seoPack.verticalShortsReelsTikTok.tiktokHashtags.join(' ')}
              </div>
            </div>

            <div className="scene-item" dir="rtl">
              <div className="scene-item-head">
                <span>YOUTUBE 16:9 SEARCH TAGS</span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => copyText(seoPack.youtubeHorizontal.tags.join(', '), 'YouTube Tags')}
                >
                  <Copy size={11} /> Copy
                </button>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.6 }}>
                {seoPack.youtubeHorizontal.tags.join(', ')}
              </div>
            </div>

            <div className="scene-item" dir="rtl">
              <div className="scene-item-head">
                <span>RECENT SEARCHED QUERIES (EGYPT & MENA)</span>
              </div>
              <div style={{ fontSize: 11.5, lineHeight: 1.6, opacity: 0.9 }}>
                {seoPack.recentSearchedQueries.join(' · ')}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ShortsModeIcon = Flame;
