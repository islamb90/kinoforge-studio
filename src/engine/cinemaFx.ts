import type { AtmosphereFx, CameraRig } from '../types/studio';

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Computes organic cinema camera rig displacement (handheld breathing / action impact shake)
 * deterministically from timestamp so scrubbing and rendering stay smooth.
 */
export function computeCameraRigOffset(
  rig: CameraRig = 'steadicam',
  timeSec: number,
  width: number,
  height: number,
): { dx: number; dy: number; rotRad: number; extraScale: number } {
  if (rig === 'tripod') {
    return { dx: 0, dy: 0, rotRad: 0, extraScale: 0 };
  }
  if (rig === 'steadicam') {
    return {
      dx: Math.sin(timeSec * 0.9) * width * 0.004,
      dy: Math.cos(timeSec * 0.7) * height * 0.004,
      rotRad: Math.sin(timeSec * 0.55) * 0.0035,
      extraScale: 0.015,
    };
  }
  if (rig === 'handheld-35mm') {
    return {
      dx: (Math.sin(timeSec * 2.4) * 0.6 + Math.sin(timeSec * 5.7) * 0.4) * width * 0.009,
      dy: (Math.cos(timeSec * 2.1) * 0.65 + Math.sin(timeSec * 4.9) * 0.35) * height * 0.01,
      rotRad: Math.sin(timeSec * 1.9) * 0.0085,
      extraScale: 0.035,
    };
  }
  // action-shake
  return {
    dx:
      (Math.sin(timeSec * 11.5) * 0.45 + Math.cos(timeSec * 19.3) * 0.35 + Math.sin(timeSec * 3.8) * 0.2) *
      width *
      0.015,
    dy:
      (Math.cos(timeSec * 13.1) * 0.45 + Math.sin(timeSec * 21.7) * 0.35 + Math.cos(timeSec * 4.2) * 0.2) *
      height *
      0.016,
    rotRad: (Math.sin(timeSec * 8.4) * 0.6 + Math.cos(timeSec * 14.2) * 0.4) * 0.014,
    extraScale: 0.055,
  };
}

/**
 * Renders deterministic multi-depth atmospheric weather & cinema particle physics.
 */
export function drawAtmosphereParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  fx: AtmosphereFx = 'none',
): void {
  if (fx === 'none') return;
  ctx.save();

  if (fx === 'volumetric-dust') {
    // Soft diagonal sunbeam shaft
    const beam = ctx.createLinearGradient(width * 0.1, 0, width * 0.78, height);
    beam.addColorStop(0, 'rgba(245, 195, 118, 0.12)');
    beam.addColorStop(0.5, 'rgba(245, 195, 118, 0.04)');
    beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, width, height);

    const count = 68;
    for (let i = 0; i < count; i++) {
      const seed = i + 1;
      const depth = 0.4 + hash(seed * 3.1) * 0.9;
      const x = ((hash(seed * 1.7) * width + timeSec * (18 * depth)) % (width + 40)) - 20;
      const y =
        ((hash(seed * 2.3) * height + Math.sin(timeSec * 0.9 + seed) * 22 - timeSec * (7 * depth)) %
          (height + 40) +
          (height + 40)) %
          (height + 40) -
        20;
      const r = (1.1 + hash(seed * 5.9) * 2.6) * depth;
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.3 + seed * 4.1));
      ctx.fillStyle = `rgba(255, 224, 168, ${twinkle.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fx === 'cinema-rain') {
    const count = 130;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const seed = i + 11;
      const depth = 0.5 + hash(seed * 4.1) * 1.0;
      const speedY = (520 + hash(seed * 7.3) * 420) * depth;
      const windX = -125 * depth;
      const rawX = hash(seed * 1.9) * width + timeSec * windX;
      const rawY = hash(seed * 2.7) * height + timeSec * speedY;
      const x = ((rawX % (width + 120)) + (width + 120)) % (width + 120) - 60;
      const y = ((rawY % (height + 120)) + (height + 120)) % (height + 120) - 60;
      const len = (18 + hash(seed * 3.3) * 24) * depth;

      ctx.strokeStyle = `rgba(218, 232, 246, ${(0.16 + 0.24 * depth).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, 1.35 * depth);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.22, y + len);
      ctx.stroke();
    }
    // Atmospheric wet mist near horizon
    const mist = ctx.createLinearGradient(0, height * 0.62, 0, height);
    mist.addColorStop(0, 'rgba(180, 200, 220, 0)');
    mist.addColorStop(1, 'rgba(170, 195, 215, 0.14)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, height * 0.62, width, height * 0.38);
  } else if (fx === 'fire-embers') {
    const count = 74;
    for (let i = 0; i < count; i++) {
      const seed = i + 31;
      const depth = 0.5 + hash(seed * 3.7) * 1.0;
      const speedY = (45 + hash(seed * 5.1) * 90) * depth;
      const driftX = (32 + hash(seed * 2.9) * 55) * depth;
      const x =
        ((hash(seed * 1.3) * width + timeSec * driftX + Math.sin(timeSec * 3.1 + seed) * 28) %
          (width + 60) +
          (width + 60)) %
          (width + 60) -
        30;
      const y =
        ((hash(seed * 2.1) * height - timeSec * speedY) % (height + 60) + (height + 60)) %
          (height + 60) -
        30;
      const r = (1.4 + hash(seed * 6.7) * 2.8) * depth;
      const flicker = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 7.5 + seed * 2.7));

      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      glow.addColorStop(0, `rgba(255, 225, 140, ${flicker.toFixed(3)})`);
      glow.addColorStop(0.45, `rgba(245, 118, 34, ${(flicker * 0.72).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(245, 80, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fx === 'heavy-snow') {
    const count = 110;
    for (let i = 0; i < count; i++) {
      const seed = i + 71;
      const depth = 0.35 + hash(seed * 4.3) * 1.15;
      const fall = (48 + hash(seed * 6.1) * 78) * depth;
      const sway = Math.sin(timeSec * (1.2 + depth * 0.8) + seed) * 34 * depth;
      const x =
        ((hash(seed * 1.5) * width - timeSec * 22 * depth + sway) % (width + 60) + (width + 60)) %
          (width + 60) -
        30;
      const y = ((hash(seed * 2.5) * height + timeSec * fall) % (height + 60)) - 30;
      const r = (1.2 + hash(seed * 5.3) * 3.2) * depth;

      ctx.fillStyle = `rgba(238, 245, 255, ${(0.3 + 0.5 * depth).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Draws a subtle horizontal anamorphic lens flare streak synced to camera drift.
 */
export function drawAnamorphicFlare(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  warm = true,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const cx = width * (0.28 + 0.44 * progress);
  const cy = height * (0.36 + 0.08 * Math.sin(progress * Math.PI));
  const intensity = 0.22 + 0.14 * Math.sin(progress * Math.PI);

  // Horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, cy, width, cy);
  if (warm) {
    streak.addColorStop(0, 'rgba(245, 174, 82, 0)');
    streak.addColorStop(Math.max(0.05, cx / width - 0.22), 'rgba(245, 174, 82, 0.06)');
    streak.addColorStop(cx / width, `rgba(255, 214, 148, ${intensity.toFixed(3)})`);
    streak.addColorStop(Math.min(0.95, cx / width + 0.22), 'rgba(130, 198, 245, 0.06)');
    streak.addColorStop(1, 'rgba(130, 198, 245, 0)');
  } else {
    streak.addColorStop(0, 'rgba(110, 195, 255, 0)');
    streak.addColorStop(cx / width, `rgba(170, 224, 255, ${intensity.toFixed(3)})`);
    streak.addColorStop(1, 'rgba(110, 195, 255, 0)');
  }
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - height * 0.018, width, height * 0.036);

  // Soft circular lens bloom
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.16);
  halo.addColorStop(0, `rgba(255, 234, 196, ${(intensity * 0.85).toFixed(3)})`);
  halo.addColorStop(0.35, `rgba(245, 165, 72, ${(intensity * 0.35).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(245, 165, 72, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, width * 0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws an authentic 35mm warm amber/crimson light-leak film burn on cut transitions.
 */
export function drawLightLeakTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength: number,
): void {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const g = ctx.createLinearGradient(0, 0, width, height * 0.6);
  g.addColorStop(0, `rgba(255, 92, 34, ${(strength * 0.82).toFixed(3)})`);
  g.addColorStop(0.45, `rgba(255, 190, 92, ${(strength * 0.72).toFixed(3)})`);
  g.addColorStop(0.85, `rgba(255, 240, 200, ${(strength * 0.45).toFixed(3)})`);
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
