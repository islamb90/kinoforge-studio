import {
  CheckCircle2,
  ClipboardCopy,
  Eye,
  Film,
  Layers,
  Lock,
  Play,
  Sparkles,
  Volume2,
  Workflow,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AspectRatio, AudioMood, ColorGrade, RenderJob, TimelineClip } from '../types/studio';

interface IdentityBible {
  characterSpec: string;
  wardrobeAndProps: string;
  lightingAndColor: string;
  cameraAndLens: string;
  antiDistortionGuard: string;
}

interface PipelineShot {
  id: string;
  index: number;
  durationSec: number;
  shotType: string;
  spokenLine: string;
  visualScene: string;
  lockedImagePrompt: string;
  i2vMotionPrompt: string;
  motionStrength: number;
  cameraMotion: TimelineClip['cameraMotion'];
  assetUrl: string;
  videoUrl?: string;
  transition: 'cut' | 'crossfade' | 'dip-black' | 'light-leak';
}

interface VideoPipelinePlan {
  id: string;
  topic: string;
  language: 'en' | 'ar';
  generatedBy: 'gemini' | 'openai' | 'studio-director';
  hook3Sec: string;
  spokenScript: string;
  shots: PipelineShot[];
  identityBible: IdentityBible;
  voicePrep: {
    annotatedScript: string;
    toneDirection: string;
    speakingPace: string;
    pauseMarkers: string[];
    musicMood: AudioMood;
    sfxCues: Array<{ atSec: number; cue: string }>;
  };
  timelineMap: {
    aspectRatio: AspectRatio;
    colorGrade: ColorGrade;
    letterbox: boolean;
    musicVolumePct: number;
    voiceVolumePct: number;
    pacingSummary: string;
  };
}

interface VideoQcReport {
  engine: 'gemini-multimodal' | 'ffmpeg-technical-audit';
  modelUsed: string;
  videoUrl: string;
  overallScore: number;
  scores: {
    hook3Sec: number;
    visualConsistency: number;
    motionStability: number;
    audioAndPacing: number;
  };
  summary: string;
  technicalMetrics: {
    resolution: string;
    codec: string;
    fps: string;
    durationSec: number;
    hasAudio: boolean;
    meanVolumeDb?: string;
    maxVolumeDb?: string;
    fileSizeMb: number;
  };
  timestampedNotes: Array<{ timecode: string; category: string; finding: string; fix: string }>;
  aiStudioPrompt: string;
}

interface PipelineInspectorProps {
  aspectRatio: AspectRatio;
  renderJobs: RenderJob[];
  onLoadPipelineToTimeline: (clips: TimelineClip[], aspect: AspectRatio, letterbox: boolean, mood: AudioMood) => void;
  onAnimateShotCloud: (payload: {
    modelId: string;
    prompt: string;
    duration: number;
    assetUrl?: string;
  }) => Promise<void>;
  onOpenExport: () => void;
  onToast: (msg: string) => void;
}

const STEP_LABELS = [
  { num: '01', en: 'Script for Ear', ar: 'سكريبت للودن' },
  { num: '02', en: 'Shot List 2-4s', ar: 'جدول اللقطات' },
  { num: '03', en: 'Identity Lock', ar: 'تثبيت الهوية' },
  { num: '04', en: 'Calm I2V Motion', ar: 'تحريك الصور' },
  { num: '05', en: 'Voice & Pauses', ar: 'تجهيز الصوت' },
  { num: '06', en: 'Timeline Map', ar: 'خريطة التايملاين' },
  { num: '07', en: 'Final MP4 QC', ar: 'فحص MP4 النهائي' },
] as const;

export const PipelineInspector: React.FC<PipelineInspectorProps> = ({
  aspectRatio,
  renderJobs,
  onLoadPipelineToTimeline,
  onAnimateShotCloud,
  onOpenExport,
  onToast,
}) => {
  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
  const [topic, setTopic] = useState('خط إنتاج فيلم سينمائي كامل بالذكاء الاصطناعي');
  const [style, setStyle] = useState<'cinema-trailer' | 'viral-story' | 'product-film' | 'documentary'>('cinema-trailer');
  const [activeStep, setActiveStep] = useState<number>(1);
  const [plan, setPlan] = useState<VideoPipelinePlan | null>(null);
  const [generating, setGenerating] = useState(false);

  const completedMp4s = renderJobs.filter((j) => j.status === 'completed' && j.outputUrl);
  const [qcVideoUrl, setQcVideoUrl] = useState<string>('');
  const [qcRunning, setQcRunning] = useState(false);
  const [qcReport, setQcReport] = useState<VideoQcReport | null>(null);

  useEffect(() => {
    if (!qcVideoUrl && completedMp4s.length > 0 && completedMp4s[0].outputUrl) {
      setQcVideoUrl(completedMp4s[0].outputUrl);
    }
  }, [completedMp4s, qcVideoUrl]);

  const handleGeneratePipeline = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/pipeline/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, language, aspectRatio, style }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pipeline generation failed');
      setPlan(data.plan);
      setActiveStep(1);
      onToast(
        language === 'ar'
          ? 'تم بناء خط الإنتاج المتصل من الخطوة 01 إلى 06 بنجاح.'
          : 'Generated connected 6-step AI video production pipeline.',
      );
    } catch (err) {
      onToast(`Pipeline error: ${(err as Error).message}`);
    } finally {
      setGenerating(false);
    }
  };

  // Auto-generate initial pipeline on first mount so Steps 01-07 are immediately populated
  useEffect(() => {
    if (!plan) {
      void handleGeneratePipeline();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSyncToTimeline = () => {
    if (!plan) return;
    let cursor = 0;
    const videoClips: TimelineClip[] = plan.shots.map((shot) => {
      const c: TimelineClip = {
        id: shot.id,
        name: `0${shot.index} · ${shot.shotType.slice(0, 18)}`,
        track: 'video',
        sourceType: 'cinema',
        startTime: Number(cursor.toFixed(2)),
        duration: shot.durationSec,
        assetUrl: shot.assetUrl,
        videoUrl: shot.videoUrl,
        prompt: shot.lockedImagePrompt,
        cameraMotion: shot.cameraMotion,
        cameraRig: 'steadicam',
        colorGrade: plan.timelineMap.colorGrade,
        transition: shot.transition,
        captionText: shot.spokenLine,
        captionStyle: language === 'ar' ? 'minimal-sub' : 'editorial-serif',
        filmGrain: 0.2,
      };
      cursor += shot.durationSec;
      return c;
    });
    const audioClip: TimelineClip = {
      id: `pipe-audio-${Date.now()}`,
      name: `Pipeline Score (${plan.voicePrep.musicMood})`,
      track: 'audio',
      sourceType: 'audio-bed',
      startTime: 0,
      duration: Number(cursor.toFixed(2)),
      audioMood: plan.voicePrep.musicMood,
      volume: plan.timelineMap.musicVolumePct / 100,
    };
    onLoadPipelineToTimeline(
      [...videoClips, audioClip],
      plan.timelineMap.aspectRatio,
      plan.timelineMap.letterbox,
      plan.voicePrep.musicMood,
    );
  };

  const handleRunQc = async () => {
    const targetUrl = qcVideoUrl || completedMp4s[0]?.outputUrl;
    if (!targetUrl) {
      onToast('Export an MP4 first (Step 06) before running Step 07 Final Video QC.');
      return;
    }
    setQcRunning(true);
    try {
      const res = await fetch('/api/pipeline/qc-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl: targetUrl, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'QC inspection failed');
      setQcReport(data.report);
      onToast(`Step 07 Final MP4 QC complete — Score: ${data.report.overallScore}/100`);
    } catch (err) {
      onToast(`QC error: ${(err as Error).message}`);
    } finally {
      setQcRunning(false);
    }
  };

  const handleSpeakVoicePrep = () => {
    if (!plan || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plan.spokenScript);
    u.lang = plan.language === 'ar' ? 'ar-EG' : 'en-US';
    u.rate = 0.96;
    window.speechSynthesis.speak(u);
    onToast('Playing Step 05 voice cadence preview.');
  };

  return (
    <div className="pane-body" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Pipeline Idea & Language Header */}
      <div className="control-group">
        <div className="control-label">
          <span>{language === 'ar' ? 'فكرة الفيديو (خط إنتاج 7 خطوات)' : '7-Step Connected Video Pipeline'}</span>
          <div style={{ display: 'inline-flex', gap: 4 }}>
            <button
              type="button"
              className={`aspect-btn ${language === 'ar' ? 'active' : ''}`}
              onClick={() => {
                setLanguage('ar');
                if (topic === 'How One Lone Explorer Crossed the Mars Frontier') {
                  setTopic('خط إنتاج فيلم سينمائي كامل بالذكاء الاصطناعي');
                }
              }}
            >
              عربي
            </button>
            <button
              type="button"
              className={`aspect-btn ${language === 'en' ? 'active' : ''}`}
              onClick={() => {
                setLanguage('en');
                if (topic === 'خط إنتاج فيلم سينمائي كامل بالذكاء الاصطناعي') {
                  setTopic('How One Lone Explorer Crossed the Mars Frontier');
                }
              }}
            >
              EN
            </button>
          </div>
        </div>

        <input
          id="pipeline-topic-input"
          type="text"
          className="field-input"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={language === 'ar' ? 'اكتب فكرة الفيديو...' : 'Enter your movie or video concept...'}
        />

        <div style={{ display: 'flex', gap: 6 }}>
          <select
            className="field-select"
            value={style}
            onChange={(e) => setStyle(e.target.value as typeof style)}
          >
            <option value="cinema-trailer">{language === 'ar' ? 'تريلر سينمائي 2.39:1' : 'Cinema Trailer'}</option>
            <option value="viral-story">{language === 'ar' ? 'قصة سريعة (Shorts)' : 'Viral Story'}</option>
            <option value="product-film">{language === 'ar' ? 'إعلان منتج فخم' : 'Luxury Product Film'}</option>
            <option value="documentary">{language === 'ar' ? 'وثائقي سينمائي' : 'Documentary'}</option>
          </select>
          <button
            id="btn-build-pipeline"
            type="button"
            className="btn btn-primary"
            disabled={generating}
            onClick={handleGeneratePipeline}
          >
            <Sparkles size={13} />
            {generating ? '...' : language === 'ar' ? 'بناء الخط' : 'Build'}
          </button>
        </div>
      </div>

      {/* Connected 01 -> 07 Step Navigator */}
      <div className="control-group">
        <div className="control-label">
          <span>{language === 'ar' ? 'من 01 إلى 06 جوه شات واحد ← 07 فحص MP4' : 'STEPS 01–06 UNIFIED → 07 MP4 QC'}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 5 }}>
          {STEP_LABELS.map((st, idx) => {
            const stepNum = idx + 1;
            const isQc = stepNum === 7;
            return (
              <button
                key={st.num}
                id={`btn-pipe-step-${st.num}`}
                type="button"
                className={`option-chip ${activeStep === stepNum ? 'active' : ''}`}
                style={{
                  gridColumn: isQc ? '1 / -1' : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '7px 9px',
                  borderColor: isQc && activeStep !== 7 ? 'rgba(229, 154, 60, 0.45)' : undefined,
                }}
                onClick={() => setActiveStep(stepNum)}
              >
                <span style={{ fontWeight: 600 }}>{language === 'ar' ? st.ar : st.en}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent-amber)' }}>
                  {st.num}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divider" />

      {/* Active Step Workspace */}
      {plan && activeStep === 1 && (
        <div className="control-group">
          <div className="control-label">
            <span>01 · {language === 'ar' ? 'سكريبت للودن (خطفة أول 3 ثواني)' : 'Script for the Ear (3s Hook)'}</span>
            <span className="control-value">0–3s HOOK</span>
          </div>
          <div className="scene-item" style={{ borderColor: 'rgba(229,154,60,0.4)' }}>
            <div className="scene-item-head">
              <span>{language === 'ar' ? 'خطفة أول 3 ثواني' : '3-SECOND HOOK'}</span>
              <span>3.0s</span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{plan.hook3Sec}</div>
          </div>
          <textarea
            className="field-textarea"
            style={{ minHeight: 112 }}
            value={plan.spokenScript}
            onChange={(e) => setPlan({ ...plan, spokenScript: e.target.value })}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveStep(2)}>
            {language === 'ar' ? 'التالي: 02 جدول اللقطات ←' : 'Next: 02 Shot List (2–4s) →'}
          </button>
        </div>
      )}

      {plan && activeStep === 2 && (
        <div className="control-group">
          <div className="control-label">
            <span>02 · {language === 'ar' ? 'جدول اللقطات (كل لقطة 2–4 ثواني)' : 'Shot List (2–4s Per Cut)'}</span>
            <span className="control-value">{plan.shots.length} CUTS</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {plan.shots.map((s) => (
              <div key={s.id} className="scene-item">
                <div className="scene-item-head">
                  <span>0{s.index} · {s.shotType}</span>
                  <span>{s.durationSec.toFixed(1)}s</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>{s.spokenLine}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.visualScene}</div>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveStep(3)}>
            {language === 'ar' ? 'التالي: 03 تثبيت الهوية ←' : 'Next: 03 Identity Lock →'}
          </button>
        </div>
      )}

      {plan && activeStep === 3 && (
        <div className="control-group">
          <div className="control-label">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Lock size={11} /> 03 · {language === 'ar' ? 'تثبيت الهوية (نفس الشخصية والإضاءة)' : 'Identity & Lighting Bible'}
            </span>
          </div>
          <label className="control-label">
            <span>{language === 'ar' ? 'الشخصية الثابتة' : 'Locked Character Spec'}</span>
          </label>
          <textarea
            className="field-textarea"
            style={{ minHeight: 58 }}
            value={plan.identityBible.characterSpec}
            onChange={(e) =>
              setPlan({
                ...plan,
                identityBible: { ...plan.identityBible, characterSpec: e.target.value },
              })
            }
          />
          <label className="control-label">
            <span>{language === 'ar' ? 'الإضاءة والألوان الموحدة' : 'Locked Lighting & LUT'}</span>
          </label>
          <textarea
            className="field-textarea"
            style={{ minHeight: 54 }}
            value={plan.identityBible.lightingAndColor}
            onChange={(e) =>
              setPlan({
                ...plan,
                identityBible: { ...plan.identityBible, lightingAndColor: e.target.value },
              })
            }
          />
          <label className="control-label">
            <span>{language === 'ar' ? 'حماية ضد التشويه' : 'Anti-Distortion Guard'}</span>
          </label>
          <input
            type="text"
            className="field-input"
            value={plan.identityBible.antiDistortionGuard}
            onChange={(e) =>
              setPlan({
                ...plan,
                identityBible: { ...plan.identityBible, antiDistortionGuard: e.target.value },
              })
            }
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveStep(4)}>
            {language === 'ar' ? 'التالي: 04 تحريك الصور بهدوء ←' : 'Next: 04 Calm I2V Motion →'}
          </button>
        </div>
      )}

      {plan && activeStep === 4 && (
        <div className="control-group">
          <div className="control-label">
            <span>04 · {language === 'ar' ? 'تحريك الصور (حركة هادية بدون تشويه)' : 'Distortion-Free I2V Motion'}</span>
            <span className="control-value">STRENGTH 0.35</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {plan.shots.map((shot) => (
              <div key={shot.id} className="scene-item">
                <div className="scene-item-head">
                  <span>SHOT 0{shot.index} · {shot.durationSec}s</span>
                  <span>MOTION {shot.motionStrength}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{shot.i2vMotionPrompt}</div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    onAnimateShotCloud({
                      modelId: 'fal-kling-21-i2v',
                      prompt: `${shot.lockedImagePrompt}. MOTION: ${shot.i2vMotionPrompt}`,
                      duration: Math.max(5, Math.round(shot.durationSec)),
                      assetUrl: shot.assetUrl,
                    })
                  }
                >
                  <Sparkles size={11} />
                  {language === 'ar' ? 'تحريك اللقطة بـ Kling 2.1 I2V (GPU)' : 'Animate via Kling 2.1 I2V (GPU)'}
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveStep(5)}>
            {language === 'ar' ? 'التالي: 05 تجهيز الصوت ←' : 'Next: 05 Voice & Pauses →'}
          </button>
        </div>
      )}

      {plan && activeStep === 5 && (
        <div className="control-group">
          <div className="control-label">
            <span>05 · {language === 'ar' ? 'تجهيز الصوت (نبرة ووقفات طبيعية)' : 'Voiceover & Natural Pauses'}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleSpeakVoicePrep}>
              <Volume2 size={12} /> {language === 'ar' ? 'اسمع' : 'Hear'}
            </button>
          </div>
          <div className="job-log" style={{ whiteSpace: 'normal' }}>
            {plan.voicePrep.toneDirection} ({plan.voicePrep.speakingPace})
          </div>
          <textarea
            className="field-textarea"
            style={{ minHeight: 110, fontFamily: 'var(--font-mono)', fontSize: 11 }}
            value={plan.voicePrep.annotatedScript}
            onChange={(e) =>
              setPlan({
                ...plan,
                voicePrep: { ...plan.voicePrep, annotatedScript: e.target.value },
              })
            }
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveStep(6)}>
            {language === 'ar' ? 'التالي: 06 خريطة التايملاين ←' : 'Next: 06 Timeline Blueprint →'}
          </button>
        </div>
      )}

      {plan && activeStep === 6 && (
        <div className="control-group">
          <div className="control-label">
            <span>06 · {language === 'ar' ? 'خريطة التايملاين (قطع ومزيكا وألوان)' : 'Timeline Map (Cuts, Music & LUT)'}</span>
          </div>
          <div className="scene-item">
            <div className="scene-item-head">
              <span>{plan.timelineMap.colorGrade.toUpperCase()}</span>
              <span>{plan.timelineMap.aspectRatio}</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {plan.timelineMap.pacingSummary} · Voice {plan.timelineMap.voiceVolumePct}% · Music Duck {plan.timelineMap.musicVolumePct}%
            </div>
          </div>
          <button id="btn-pipeline-to-timeline" type="button" className="btn btn-primary" onClick={handleSyncToTimeline}>
            <Layers size={14} />
            {language === 'ar' ? 'تحميل الـ 6 خطوات على التايملاين' : 'Load Connected Shots to Timeline'}
          </button>
          <button type="button" className="btn" onClick={onOpenExport}>
            <Film size={14} />
            {language === 'ar' ? 'تصدير ملف MP4 النهائي (FFmpeg)' : 'Export Final Master MP4'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveStep(7)}>
            <Eye size={13} />
            {language === 'ar' ? 'الانتقال للخطوة 07: فحص MP4 النهائي ←' : 'Proceed to Step 07: Final MP4 QC →'}
          </button>
        </div>
      )}

      {/* Step 07: Final MP4 Multimodal QC */}
      {activeStep === 7 && (
        <div className="control-group">
          <div className="control-label">
            <span style={{ color: 'var(--accent-amber)' }}>
              07 · {language === 'ar' ? 'فحص الفيديو النهائي (Gemini / AI Studio)' : 'Final MP4 QC (Gemini Watch + Listen)'}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            {language === 'ar'
              ? 'بعد تصدير ملف الـ MP4: ارفعه هنا لفحص الصورة والصوت بجد عبر Gemini 2.5 (أو انسخ برومبت AI Studio الجاهز).'
              : 'After exporting your MP4, inspect both the real video frames and audio mix via Gemini 2.5 multimodal QC + FFprobe loudness analysis.'}
          </p>

          <select
            id="qc-mp4-select"
            className="field-select"
            value={qcVideoUrl}
            onChange={(e) => setQcVideoUrl(e.target.value)}
          >
            {completedMp4s.length === 0 ? (
              <option value="">{language === 'ar' ? 'صدّر ملف MP4 أولاً...' : 'Export an MP4 first...'}</option>
            ) : (
              completedMp4s.map((j) => (
                <option key={j.id} value={j.outputUrl}>
                  {j.title} ({j.width}×{j.height})
                </option>
              ))
            )}
          </select>

          <button
            id="btn-run-mp4-qc"
            type="button"
            className="btn btn-primary"
            disabled={qcRunning || completedMp4s.length === 0}
            onClick={handleRunQc}
          >
            <Eye size={14} />
            {qcRunning
              ? language === 'ar'
                ? 'جاري فحص الصورة والصوت...'
                : 'Inspecting MP4 Video & Audio...'
              : language === 'ar'
                ? 'فحص ملف الـ MP4 النهائي الآن'
                : 'Inspect Final MP4 (Video + Audio QC)'}
          </button>

          {qcReport && (
            <div className="job-card" style={{ borderColor: 'rgba(59, 165, 116, 0.45)' }}>
              <div className="job-head">
                <div>
                  <div className="job-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={14} color="#3ba574" />
                    QC Score: {qcReport.overallScore}/100
                  </div>
                  <div className="job-meta">{qcReport.modelUsed}</div>
                </div>
                <span className="pill-ready">{qcReport.technicalMetrics.resolution}</span>
              </div>

              <div className="option-grid">
                <div className="job-log">Hook 3s: <strong>{qcReport.scores.hook3Sec}</strong></div>
                <div className="job-log">Identity: <strong>{qcReport.scores.visualConsistency}</strong></div>
                <div className="job-log">Motion: <strong>{qcReport.scores.motionStability}</strong></div>
                <div className="job-log">Audio: <strong>{qcReport.scores.audioAndPacing}</strong></div>
              </div>

              <div className="job-log" style={{ whiteSpace: 'normal', color: 'var(--text-primary)' }}>
                {qcReport.technicalMetrics.codec} · {qcReport.technicalMetrics.durationSec}s ·{' '}
                {qcReport.technicalMetrics.meanVolumeDb ? `Mean ${qcReport.technicalMetrics.meanVolumeDb}` : 'No audio'} ·{' '}
                {qcReport.technicalMetrics.fileSizeMb} MB
              </div>

              {qcReport.timestampedNotes.map((n, i) => (
                <div key={i} className="scene-item" style={{ padding: 8 }}>
                  <div className="scene-item-head">
                    <span>{n.category}</span>
                    <span>{n.timecode}</span>
                  </div>
                  <div style={{ fontSize: 11.5 }}>{n.finding}</div>
                  <div style={{ fontSize: 11, color: 'var(--accent-amber)' }}>Fix: {n.fix}</div>
                </div>
              ))}

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(qcReport.aiStudioPrompt);
                  onToast('Copied Google AI Studio QC prompt to clipboard.');
                }}
              >
                <ClipboardCopy size={12} /> Copy Google AI Studio Prompt
              </button>
            </div>
          )}
        </div>
      )}

      {plan && activeStep !== 6 && activeStep !== 7 && (
        <button type="button" className="btn btn-sm" onClick={handleSyncToTimeline}>
          <Play size={12} /> {language === 'ar' ? 'معاينة على التايملاين' : 'Preview on Timeline'}
        </button>
      )}
    </div>
  );
};

export const PipelineModeIcon = Workflow;
