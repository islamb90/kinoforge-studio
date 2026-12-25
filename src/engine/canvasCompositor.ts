import type {
  AudioMood,
  CameraMotion,
  CameraRig,
  CaptionStyle,
  ColorGrade,
  MotionConfig,
  TimelineClip,
} from '../types/studio';
import {
  computeCameraRigOffset,
  drawAnamorphicFlare,
  drawAtmosphereParticles,
  drawLightLeakTransition,
} from './cinemaFx';

const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();

export function preloadStudioImages(urls: string[]): void {
  for (const url of urls) {
    if (!url || imageCache.has(url)) continue;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageCache.set(url, img);
  }
}

export function getCachedImage(url?: string): HTMLImageElement | null {
  if (!url) return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function getCachedVideo(url?: string): HTMLVideoElement | null {
  if (!url) return null;
  let vid = videoCache.get(url);
  if (!vid) {
    vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.src = url;
    vid.playsInline = true;
    vid.loop = true;
    vid.muted = true;
    vid.preload = 'auto';
    vid.load();
    videoCache.set(url, vid);
  }
  return vid;
}

/**
 * Keeps HTML5 <video> elements synchronized with the timeline playhead during playback and scrubbing.
 */
export function syncTimelineVideos(
  clips: TimelineClip[],
  timeSec: number,
  isPlaying: boolean,
  muted: boolean,
): void {
  const videoClips = clips.filter((c) => c.track === 'video' && c.videoUrl);
  const activeClip = videoClips.find(
    (c) => timeSec >= c.startTime && timeSec < c.startTime + c.duration,
  );

  for (const [url, vid] of videoCache.entries()) {
    const isActive = activeClip?.videoUrl === url;
    if (!isActive) {
      if (!vid.paused) vid.pause();
      vid.muted = true;
      continue;
    }

    const localTime = Math.max(0, timeSec - activeClip!.startTime);
    const targetTime =
      vid.duration && Number.isFinite(vid.duration) && vid.duration > 0
        ? localTime % vid.duration
        : localTime;

    vid.muted = muted;
    if (isPlaying) {
      if (Math.abs(vid.currentTime - targetTime) > 0.35 && vid.readyState >= 1) {
        vid.currentTime = targetTime;
      }
      if (vid.paused && vid.readyState >= 2) {
        void vid.play().catch(() => {
          vid.muted = true;
          void vid.play().catch(() => {});
        });
      }
    } else {
      if (!vid.paused) vid.pause();
      if (Math.abs(vid.currentTime - targetTime) > 0.05 && vid.readyState >= 1) {
        vid.currentTime = targetTime;
      }
    }
  }
}

function easeValue(t: number, mode: MotionConfig['easing'] = 'expo-out'): number {
  const x = Math.max(0, Math.min(1, t));
  if (mode === 'cubic-in-out') {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
  if (mode === 'spring-snap') {
    const c4 = (2 * Math.PI) / 3;
    return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
  }
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function applyColorGradeFilter(grade: ColorGrade = 'kodak-2383', rackBlurPx = 0): string {
  const blurStr = rackBlurPx > 0.15 ? ` blur(${rackBlurPx.toFixed(1)}px)` : '';
  switch (grade) {
    case 'kodak-2383':
      return `contrast(1.09) saturate(1.12) sepia(0.09)${blurStr}`;
    case 'dune-amber':
      return `contrast(1.14) saturate(1.18) sepia(0.24) brightness(0.98)${blurStr}`;
    case 'bleach-bypass':
      return `contrast(1.32) saturate(0.62) brightness(0.94)${blurStr}`;
    case 'portra-warm':
      return `contrast(1.03) saturate(1.06) sepia(0.14) brightness(1.04)${blurStr}`;
    case 'noir-silver':
      return `grayscale(1) contrast(1.28) brightness(0.95)${blurStr}`;
    case 'teal-tungsten':
      return `contrast(1.14) saturate(1.18) hue-rotate(-6deg)${blurStr}`;
    case 'clean-rec709':
    default:
      return blurStr ? blurStr.trim() : 'none';
  }
}

function drawCoverImageWithMotion(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  progress: number,
  motion: CameraMotion = 'dolly-in',
  grade: ColorGrade = 'kodak-2383',
  rig: CameraRig = 'steadicam',
  timeSec = 0,
  rackFocus = false,
): void {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = width / height;

  let baseW = width;
  let baseH = height;
  if (imgRatio > canvasRatio) {
    baseH = height;
    baseW = height * imgRatio;
  } else {
    baseW = width;
    baseH = width / imgRatio;
  }

  const rigDelta = computeCameraRigOffset(rig, timeSec, width, height);
  let scale = 1.08 + rigDelta.extraScale;
  let offsetX = rigDelta.dx;
  let offsetY = rigDelta.dy;

  switch (motion) {
    case 'dolly-in':
      scale = 1.04 + 0.2 * progress + rigDelta.extraScale;
      break;
    case 'dolly-out':
      scale = 1.24 - 0.18 * progress + rigDelta.extraScale;
      break;
    case 'pan-left':
      scale = 1.18 + rigDelta.extraScale;
      offsetX += (0.5 - progress) * width * 0.13;
      break;
    case 'pan-right':
      scale = 1.18 + rigDelta.extraScale;
      offsetX += (progress - 0.5) * width * 0.13;
      break;
    case 'crane-up':
      scale = 1.18 + rigDelta.extraScale;
      offsetY += (0.5 - progress) * height * 0.13;
      break;
    case 'orbit-drift':
      scale = 1.12 + 0.06 * Math.sin(progress * Math.PI) + rigDelta.extraScale;
      offsetX += Math.sin(progress * Math.PI * 1.5) * width * 0.05;
      offsetY += Math.cos(progress * Math.PI) * height * 0.035;
      break;
    case 'vertigo-zoom':
      scale = 1.04 + 0.34 * Math.pow(progress, 1.35) + rigDelta.extraScale;
      offsetY += (progress - 0.5) * height * 0.06;
      break;
    case 'whip-pan': {
      const whip = progress < 0.22 ? Math.pow(1 - progress / 0.22, 2) : 0;
      scale = 1.22 + rigDelta.extraScale;
      offsetX += (progress - 0.5) * width * 0.12 + whip * width * 0.26;
      break;
    }
    case 'static':
    default:
      scale = 1.03 + rigDelta.extraScale;
      break;
  }

  // Opening rack-focus depth pull (cinematic bokeh -> tack sharp over first 1.1s)
  const rackBlur =
    rackFocus && progress < 0.28 ? Math.pow(1 - progress / 0.28, 1.8) * 6.5 : 0;

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const x = -drawW / 2 + offsetX;
  const y = -drawH / 2 + offsetY;

  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (rigDelta.rotRad !== 0) {
    ctx.rotate(rigDelta.rotRad);
  }
  ctx.filter = applyColorGradeFilter(grade, rackBlur);
  ctx.drawImage(img, x, y, drawW, drawH);
  ctx.restore();

  // Subtle film vignette & tungsten tonal polish
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.26,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

function drawMotionTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  localTime: number,
  duration: number,
  cfg: MotionConfig,
): void {
  const enterProgress = easeValue(Math.min(1, localTime / 0.85), cfg.easing);
  const exitFactor = localTime > duration - 0.45 ? Math.max(0, (duration - localTime) / 0.45) : 1;
  const alpha = Math.min(1, enterProgress * 1.4) * exitFactor;

  const palettes: Record<MotionConfig['bgTone'], { bg1: string; bg2: string; ink: string; muted: string }> = {
    obsidian: { bg1: '#14161a', bg2: '#090a0c', ink: '#f4f2ee', muted: '#999ea8' },
    'warm-film': { bg1: '#231b14', bg2: '#0d0b09', ink: '#f7f1e6', muted: '#bfa992' },
    'blueprint-dark': { bg1: '#111e29', bg2: '#091017', ink: '#edf4f9', muted: '#89a7bd' },
    alabaster: { bg1: '#f4f1ea', bg2: '#e4dfd5', ink: '#121315', muted: '#5a5d64' },
  };
  const pal = palettes[cfg.bgTone] ?? palettes.obsidian;

  // Base background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, pal.bg1);
  grad.addColorStop(1, pal.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Architectural framing hairline
  const pad = Math.round(Math.min(width, height) * 0.06);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = cfg.bgTone === 'alabaster' ? 'rgba(18,19,21,0.12)' : 'rgba(255,255,255,0.1)';
  ctx.lineWidth = Math.max(1, width * 0.0014);
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Subtle moving accent progress bar along top frame
  ctx.fillStyle = cfg.accentColor;
  ctx.fillRect(pad, pad, (width - pad * 2) * Math.min(1, localTime / Math.max(0.1, duration)), Math.max(3, height * 0.005));

  const titleSize = Math.round(Math.min(width, height) * 0.088);
  const subSize = Math.round(Math.min(width, height) * 0.032);
  const monoSize = Math.round(Math.min(width, height) * 0.022);

  if (cfg.templateId === 'kpi-showcase') {
    // Parse numeric value for animated counter
    const numericMatch = cfg.metricValue.match(/[\d,.]+/);
    const rawNum = numericMatch ? parseFloat(numericMatch[0].replace(/,/g, '')) : 0;
    const counterProgress = easeValue(Math.min(1, localTime / 1.4), cfg.easing);
    const displayNum =
      numericMatch && !Number.isNaN(rawNum)
        ? cfg.metricValue.replace(
            numericMatch[0],
            rawNum >= 100
              ? Math.round(rawNum * counterProgress).toLocaleString()
              : (rawNum * counterProgress).toFixed(rawNum % 1 === 0 ? 0 : 1),
          )
        : cfg.metricValue;

    ctx.textAlign = 'center';
    ctx.fillStyle = cfg.accentColor;
    ctx.font = `600 ${monoSize}px "JetBrains Mono", monospace`;
    ctx.fillText(cfg.eyebrow.toUpperCase(), width / 2, height * 0.3);

    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${Math.round(titleSize * 1.45)}px "Space Grotesk", sans-serif`;
    ctx.fillText(displayNum, width / 2, height * 0.52 + (1 - enterProgress) * 28);

    ctx.fillStyle = pal.muted;
    ctx.font = `500 ${subSize}px "Inter", sans-serif`;
    ctx.fillText(cfg.metricLabel, width / 2, height * 0.63);

    // Minimal animated data bars below KPI
    const barCount = 12;
    const barGroupW = width * 0.44;
    const startX = (width - barGroupW) / 2;
    const gap = barGroupW / barCount;
    for (let i = 0; i < barCount; i++) {
      const targetH = (0.28 + 0.72 * Math.abs(Math.sin(i * 0.72 + 0.4))) * height * 0.11;
      const curH = targetH * easeValue(Math.max(0, (localTime - i * 0.04) / 0.7), 'expo-out');
      ctx.fillStyle = i >= barCount - 3 ? cfg.accentColor : pal.muted;
      ctx.globalAlpha = alpha * (i >= barCount - 3 ? 0.95 : 0.35);
      ctx.fillRect(startX + i * gap + 4, height * 0.82 - curH, gap - 8, curH);
    }
  } else if (cfg.templateId === 'split-compare') {
    const splitX = width * (0.5 + 0.04 * Math.sin(localTime * 1.2));
    ctx.fillStyle = cfg.accentColor;
    ctx.fillRect(splitX - 2, pad * 1.4, 4, height - pad * 2.8);

    ctx.textAlign = 'center';
    ctx.fillStyle = pal.muted;
    ctx.font = `600 ${monoSize}px "JetBrains Mono", monospace`;
    ctx.fillText((cfg.compareLeftLabel || 'BEFORE').toUpperCase(), splitX * 0.5, height * 0.34);
    ctx.fillStyle = cfg.accentColor;
    ctx.fillText((cfg.compareRightLabel || 'AFTER').toUpperCase(), splitX + (width - splitX) * 0.5, height * 0.34);

    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${Math.round(titleSize * 0.72)}px "Space Grotesk", sans-serif`;
    ctx.fillText(cfg.headline, width * 0.5, height * 0.54 + (1 - enterProgress) * 24);

    ctx.fillStyle = pal.muted;
    ctx.font = `400 ${subSize}px "Inter", sans-serif`;
    ctx.fillText(cfg.subheadline, width * 0.5, height * 0.65);
  } else if (cfg.templateId === 'lower-third') {
    const boxW = width * 0.58 * enterProgress;
    const boxH = height * 0.16;
    const bx = pad * 1.4;
    const by = height - pad * 1.6 - boxH;
    ctx.fillStyle = 'rgba(12, 14, 18, 0.86)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = cfg.accentColor;
    ctx.fillRect(bx, by, 6, boxH);

    if (enterProgress > 0.45) {
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(subSize * 1.3)}px "Space Grotesk", sans-serif`;
      ctx.fillText(cfg.headline, bx + 26, by + boxH * 0.48);
      ctx.fillStyle = cfg.accentColor;
      ctx.font = `500 ${monoSize}px "JetBrains Mono", monospace`;
      ctx.fillText(cfg.subheadline.toUpperCase(), bx + 26, by + boxH * 0.78);
    }
  } else {
    // kinetic-title & product-launch
    const slideY = (1 - enterProgress) * 42;
    ctx.textAlign = 'left';
    const leftX = pad * 1.6;

    ctx.fillStyle = cfg.accentColor;
    ctx.font = `600 ${monoSize}px "JetBrains Mono", monospace`;
    ctx.fillText(cfg.eyebrow.toUpperCase(), leftX, height * 0.34 + slideY * 0.5);

    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${titleSize}px "Space Grotesk", sans-serif`;
    const words = cfg.headline.split(' ');
    const lines: string[] = [];
    let current = '';
    const maxW = width - leftX * 2;
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxW && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    lines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, leftX, height * 0.46 + idx * (titleSize * 1.08) + slideY);
    });

    ctx.fillStyle = pal.muted;
    ctx.font = `400 ${subSize}px "Inter", sans-serif`;
    ctx.fillText(cfg.subheadline, leftX, height * 0.46 + lines.slice(0, 3).length * (titleSize * 1.08) + 22 + slideY * 0.6);

    if (cfg.templateId === 'product-launch') {
      const pillY = height - pad * 2.1;
      ctx.fillStyle = cfg.accentColor;
      ctx.fillRect(leftX, pillY, Math.min(260, width * 0.25) * enterProgress, 4);
      ctx.fillStyle = pal.ink;
      ctx.font = `600 ${monoSize}px "JetBrains Mono", monospace`;
      ctx.fillText(`${cfg.metricValue}  ·  ${cfg.metricLabel}`, leftX, pillY - 12);
    }
  }

  ctx.restore();
}

function drawAvatarScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  localTime: number,
  duration: number,
  clip: TimelineClip,
): void {
  const cfg = clip.avatarConfig;
  if (!cfg) return;

  const img = getCachedImage(cfg.presenterUrl || '/assets/avatar-host.jpg');

  // Subtle studio backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#17191d');
  bg.addColorStop(1, '#0b0c0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle breathing + speaking cadence micro-motion on presenter portrait
  const speechEnergy =
    0.35 +
    0.35 * Math.abs(Math.sin(localTime * 7.4)) +
    0.3 * Math.abs(Math.sin(localTime * 12.1 + 1.2));

  if (img) {
    if (cfg.framing === 'split-pip') {
      // B-roll background + circular/rounded studio presenter card
      const bgStill = getCachedImage('/assets/cinema-pavilion.jpg');
      if (bgStill) {
        drawCoverImageWithMotion(ctx, bgStill, width, height, localTime / Math.max(0.1, duration), 'dolly-in', 'clean-rec709');
      }
      const pipSize = Math.round(Math.min(width, height) * 0.34);
      const px = width - pipSize - width * 0.05;
      const py = height - pipSize - height * 0.14;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pipSize, pipSize, 16);
      ctx.clip();
      ctx.drawImage(img, px - speechEnergy * 3, py - speechEnergy * 3, pipSize + speechEnergy * 6, pipSize + speechEnergy * 6);
      ctx.restore();
      ctx.strokeStyle = '#e59a3c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(px, py, pipSize, pipSize, 16);
      ctx.stroke();
    } else {
      drawCoverImageWithMotion(
        ctx,
        img,
        width,
        height,
        (localTime / Math.max(0.1, duration)) * 0.45,
        'dolly-in',
        clip.colorGrade || 'portra-warm',
      );
    }
  }

  // Audio-reactive studio waveform & dub language telemetry
  if (cfg.showWaveform) {
    const barCount = 32;
    const waveW = width * 0.38;
    const startX = (width - waveW) / 2;
    const baseY = height * 0.87;
    ctx.save();
    for (let i = 0; i < barCount; i++) {
      const distCenter = 1 - Math.abs(i - barCount / 2) / (barCount / 2);
      const amp =
        (0.2 + 0.8 * Math.abs(Math.sin(localTime * 9.5 + i * 0.62))) *
        speechEnergy *
        distCenter *
        height *
        0.055;
      const bw = Math.max(2, waveW / barCount - 3);
      ctx.fillStyle = i % 3 === 0 ? '#e59a3c' : 'rgba(242, 239, 233, 0.85)';
      ctx.fillRect(startX + i * (waveW / barCount), baseY - amp, bw, amp * 2);
    }
    ctx.restore();
  }

  // Lower-third studio nameplate + dubbing indicator
  if (cfg.showLowerThird) {
    const padX = width * 0.05;
    const cardH = Math.max(58, Math.round(height * 0.11));
    const cardW = Math.min(400, Math.round(width * 0.48));
    const padY = height * 0.62;
    ctx.save();
    ctx.fillStyle = 'rgba(11, 12, 14, 0.84)';
    ctx.beginPath();
    ctx.roundRect(padX, padY, cardW, cardH, 6);
    ctx.fill();
    ctx.fillStyle = '#e59a3c';
    ctx.fillRect(padX, padY, 4, cardH);

    ctx.fillStyle = '#f2efe9';
    ctx.font = `700 ${Math.max(15, Math.round(height * 0.03))}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(cfg.presenterName, padX + 16, padY + cardH * 0.44);

    ctx.fillStyle = '#d4d6dc';
    ctx.font = `500 ${Math.max(11, Math.round(height * 0.021))}px "JetBrains Mono", monospace`;
    ctx.fillText(`${cfg.presenterRole} · DUB ${cfg.dubLanguage.toUpperCase()}`, padX + 16, padY + cardH * 0.78);
    ctx.restore();
  }

  // Spoken subtitle caption bar synced to playback progress
  const activeText = cfg.dubbedScript || cfg.script;
  if (activeText) {
    drawKineticCaption(ctx, width, height, activeText, localTime / Math.max(0.1, duration), 'minimal-sub');
  }
}

export function drawKineticCaption(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  progress: number,
  style: CaptionStyle = 'hormozi-bold',
): void {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIdx = Math.min(words.length - 1, Math.floor(progress * words.length));

  // Chunk into 4-word windows for snappy viral shorts readability
  const windowSize = style === 'minimal-sub' ? 8 : 4;
  const chunkIdx = Math.floor(activeWordIdx / windowSize);
  const chunkWords = words.slice(chunkIdx * windowSize, (chunkIdx + 1) * windowSize);
  const localActive = activeWordIdx - chunkIdx * windowSize;

  ctx.save();
  const baseFont =
    style === 'editorial-serif'
      ? `italic 600 ${Math.round(height * 0.056)}px "Instrument Serif", Georgia, serif`
      : style === 'minimal-sub'
        ? `500 ${Math.round(height * 0.032)}px "Inter", sans-serif`
        : `700 ${Math.round(height * 0.052)}px "Space Grotesk", sans-serif`;

  ctx.font = baseFont;
  ctx.textBaseline = 'middle';

  const renderedWords = style === 'hormozi-bold' || style === 'kinetic-amber'
    ? chunkWords.map((w) => w.toUpperCase())
    : chunkWords;

  let spaceW = ctx.measureText(' ').width;
  let wordWidths = renderedWords.map((w) => ctx.measureText(w).width);
  let totalW = wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, renderedWords.length - 1);

  const maxLineW = width * 0.86;
  if (totalW > maxLineW && totalW > 0) {
    const scaleRatio = maxLineW / totalW;
    const basePx =
      style === 'editorial-serif'
        ? height * 0.056
        : style === 'minimal-sub'
          ? height * 0.032
          : height * 0.052;
    const fittedPx = Math.max(16, Math.floor(basePx * scaleRatio));
    ctx.font =
      style === 'editorial-serif'
        ? `italic 600 ${fittedPx}px "Instrument Serif", Georgia, serif`
        : style === 'minimal-sub'
          ? `500 ${fittedPx}px "Inter", sans-serif`
          : `700 ${fittedPx}px "Space Grotesk", sans-serif`;
    spaceW = ctx.measureText(' ').width;
    wordWidths = renderedWords.map((w) => ctx.measureText(w).width);
    totalW = wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, renderedWords.length - 1);
  }

  const centerY =
    style === 'minimal-sub' || style === 'broadcast-lower' ? height * 0.8 : height * 0.72;
  let curX = (width - totalW) / 2;

  // Backing pill for readability
  if (style === 'minimal-sub' || style === 'broadcast-lower') {
    const padX = 20;
    const padY = 14;
    ctx.fillStyle = 'rgba(10, 11, 14, 0.78)';
    ctx.beginPath();
    ctx.roundRect(curX - padX, centerY - height * 0.028 - padY * 0.5, totalW + padX * 2, height * 0.056 + padY, 8);
    ctx.fill();
  }

  renderedWords.forEach((word, i) => {
    const isActive = i === localActive;
    const wWidth = wordWidths[i];

    if (style === 'kinetic-amber' && isActive) {
      ctx.fillStyle = '#e59a3c';
      ctx.beginPath();
      ctx.roundRect(curX - 8, centerY - height * 0.034, wWidth + 16, height * 0.068, 6);
      ctx.fill();
      ctx.fillStyle = '#110d07';
    } else if (style === 'hormozi-bold') {
      ctx.lineWidth = Math.max(4, height * 0.008);
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      ctx.strokeText(word, curX, centerY);
      ctx.fillStyle = isActive ? '#e59a3c' : '#f4f2ee';
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = isActive ? '#e59a3c' : '#f4f2ee';
    }

    ctx.fillText(word, curX, centerY);
    curX += wWidth + spaceW;
  });

  ctx.restore();
}

function drawSubtleFilmGrain(ctx: CanvasRenderingContext2D, width: number, height: number, intensity = 0.08): void {
  if (intensity <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${intensity * 0.14})`;
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}

/**
 * Renders the exact composite frame at timestamp `timeSec` from the multi-track timeline.
 */
export function renderStudioFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clips: TimelineClip[],
  timeSec: number,
  showLetterbox = false,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#070809';
  ctx.fillRect(0, 0, width, height);

  const videoClips = clips
    .filter((c) => c.track === 'video')
    .sort((a, b) => a.startTime - b.startTime);

  const activeClip =
    videoClips.find((c) => timeSec >= c.startTime && timeSec < c.startTime + c.duration) ??
    videoClips[videoClips.length - 1];

  if (!activeClip) {
    ctx.fillStyle = '#676c76';
    ctx.font = `500 ${Math.round(height * 0.026)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('NO CLIPS ON TIMELINE — GENERATE OR ADD A SCENE', width / 2, height / 2);
    return;
  }

  const localTime = Math.max(0, timeSec - activeClip.startTime);
  const progress = Math.min(1, localTime / Math.max(0.1, activeClip.duration));

  // Primary visual layer
  if (activeClip.sourceType === 'motion' && activeClip.motionConfig) {
    drawMotionTemplate(ctx, width, height, localTime, activeClip.duration, activeClip.motionConfig);
  } else if (activeClip.sourceType === 'avatar' && activeClip.avatarConfig) {
    drawAvatarScene(ctx, width, height, localTime, activeClip.duration, activeClip);
  } else if (activeClip.videoUrl) {
    const vid = getCachedVideo(activeClip.videoUrl);
    if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
      const vidRatio = vid.videoWidth / vid.videoHeight;
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      if (vidRatio > canvasRatio) {
        drawH = height;
        drawW = height * vidRatio;
      } else {
        drawW = width;
        drawH = width / vidRatio;
      }
      ctx.save();
      ctx.filter = applyColorGradeFilter(activeClip.colorGrade ?? 'clean-rec709');
      ctx.drawImage(vid, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
      ctx.restore();
    } else {
      const fallbackImg = getCachedImage(activeClip.assetUrl || '/assets/movie-mars-citadel.jpg');
      if (fallbackImg) {
        drawCoverImageWithMotion(
          ctx,
          fallbackImg,
          width,
          height,
          progress,
          activeClip.cameraMotion ?? 'static',
          activeClip.colorGrade ?? 'clean-rec709',
          'tripod',
          timeSec,
          false,
        );
      }
    }
    if (activeClip.atmosphereFx && activeClip.atmosphereFx !== 'none') {
      drawAtmosphereParticles(ctx, width, height, timeSec, activeClip.atmosphereFx);
    }
    if (activeClip.anamorphicFlare) {
      drawAnamorphicFlare(ctx, width, height, progress, true);
    }
  } else {
    const img = getCachedImage(activeClip.assetUrl || '/assets/cinema-desert.jpg');
    if (img) {
      drawCoverImageWithMotion(
        ctx,
        img,
        width,
        height,
        progress,
        activeClip.cameraMotion ?? 'dolly-in',
        activeClip.colorGrade ?? 'kodak-2383',
        activeClip.cameraRig ?? 'steadicam',
        timeSec,
        Boolean(activeClip.rackFocus),
      );
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#1e2228');
      grad.addColorStop(1, '#0d0e10');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Multi-layer deterministic atmospheric weather particles
    if (activeClip.atmosphereFx && activeClip.atmosphereFx !== 'none') {
      drawAtmosphereParticles(ctx, width, height, timeSec, activeClip.atmosphereFx);
    }

    // Horizontal anamorphic optical lens flare
    if (activeClip.anamorphicFlare) {
      drawAnamorphicFlare(
        ctx,
        width,
        height,
        progress,
        activeClip.colorGrade !== 'teal-tungsten' && activeClip.colorGrade !== 'noir-silver',
      );
    }
  }

  // Transitions: Dip-to-black, crossfade, or 35mm warm light-leak film burn
  if (activeClip.transition === 'light-leak') {
    const leakDur = 0.42;
    let leakStrength = 0;
    if (localTime < leakDur) {
      leakStrength = 1 - localTime / leakDur;
    } else if (localTime > activeClip.duration - leakDur) {
      leakStrength = 1 - (activeClip.duration - localTime) / leakDur;
    }
    if (leakStrength > 0.01) {
      drawLightLeakTransition(ctx, width, height, leakStrength);
    }
  } else if (activeClip.transition === 'dip-black' || activeClip.transition === 'crossfade') {
    const fadeDur = 0.4;
    let blackAlpha = 0;
    if (localTime < fadeDur) {
      blackAlpha = 1 - localTime / fadeDur;
    } else if (localTime > activeClip.duration - fadeDur) {
      blackAlpha = 1 - (activeClip.duration - localTime) / fadeDur;
    }
    if (blackAlpha > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, blackAlpha * (activeClip.transition === 'dip-black' ? 0.95 : 0.45))})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Caption layer (either directly on clip or on overlay track)
  const overlayClip = clips.find(
    (c) => c.track === 'overlay' && timeSec >= c.startTime && timeSec < c.startTime + c.duration,
  );
  if (overlayClip?.motionConfig) {
    drawMotionTemplate(
      ctx,
      width,
      height,
      timeSec - overlayClip.startTime,
      overlayClip.duration,
      overlayClip.motionConfig,
    );
  }

  const captionText = overlayClip?.captionText || activeClip.captionText;
  if (captionText && activeClip.sourceType !== 'avatar') {
    const capDur = overlayClip ? overlayClip.duration : activeClip.duration;
    const capLocal = overlayClip ? timeSec - overlayClip.startTime : localTime;
    drawKineticCaption(
      ctx,
      width,
      height,
      captionText,
      Math.min(1, capLocal / Math.max(0.1, capDur)),
      overlayClip?.captionStyle || activeClip.captionStyle || 'hormozi-bold',
    );
  }

  // Optional 2.39:1 cinema letterbox bars
  if (showLetterbox && width > height) {
    const barH = Math.round(height * 0.115);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  if ((activeClip.filmGrain ?? 0.2) > 0) {
    drawSubtleFilmGrain(ctx, width, height, activeClip.filmGrain ?? 0.2);
  }
}

/**
 * Real-time WebAudio ambient synthesizer so previews have living sound even without external audio files.
 */
export class StudioAudioBed {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private playing = false;

  start(mood: AudioMood, volume = 0.25): void {
    this.stop();
    if (mood === 'none') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.gain = this.ctx.createGain();
      this.gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
      this.gain.gain.exponentialRampToValueAtTime(Math.max(0.01, volume * 0.25), this.ctx.currentTime + 0.7);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mood === 'zimmer-braam' ? 280 : mood === 'pulse-synth' ? 680 : 420;

      filter.connect(this.gain);
      this.gain.connect(this.ctx.destination);

      const freqs =
        mood === 'zimmer-braam'
          ? [55, 82.41, 110, 164.81]
          : mood === 'pulse-synth'
            ? [110, 164.81, 220]
            : mood === 'warm-documentary'
              ? [146.83, 220, 293.66]
              : [98, 146.83, 196];

      this.oscs = freqs.map((f, idx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = mood === 'zimmer-braam' ? (idx < 2 ? 'sawtooth' : 'triangle') : idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        osc.connect(filter);
        osc.start();
        return osc;
      });
      this.playing = true;
    } catch {
      this.playing = false;
    }
  }

  stop(): void {
    if (!this.playing && !this.ctx) return;
    try {
      this.oscs.forEach((o) => o.stop());
      this.oscs = [];
      this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
    this.gain = null;
    this.playing = false;
  }
}

export function formatTimecode(sec: number, fps = 24): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}
