import argparse
import concurrent.futures
import json
import math
import pathlib
import random
import struct
import subprocess
import sys
import wave
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/home/antigravity/kinoforge-studio")
RENDERS_DIR = ROOT / "server" / "renders"
AUDIO_DIR = RENDERS_DIR / "longform_audio"
ASSETS_DIR = RENDERS_DIR / "pixar_long_assets"
HUD_DIR = RENDERS_DIR / "longform_huds"
HUD_DIR.mkdir(parents=True, exist_ok=True)
BUNNY_SELFIE = pathlib.Path("/home/antigravity/upload/4a879aab-bb3f-4dae-8300-845bb5d36134/photo-1.jpg")

FPS = 24


def probe_duration(path: pathlib.Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def prepare_bunny_selfie_asset() -> pathlib.Path:
    """Normalizes the user's adorable Hamza + Anas + White Bunny portrait to 1280x720 16:9
    with warm blurred bokeh side-pillars so it fits seamlessly into both 9:16 and 16:9 cuts."""
    out = ASSETS_DIR / "shot_bunny_selfie.jpg"
    if out.exists():
        return out
    if not BUNNY_SELFIE.exists():
        return ASSETS_DIR / "shot_09.jpg"
    src = Image.open(BUNNY_SELFIE).convert("RGB")
    # Warm blurred 16:9 background
    from PIL import ImageFilter
    bg = src.resize((1280, 720), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(radius=24))
    fg = src.resize((720, 720), Image.Resampling.LANCZOS)
    bg.paste(fg, (280, 0))
    bg.save(out, quality=94)
    return out


def render_arabic_overlays(overlays: list[dict], width: int, height: int, prefix: str) -> dict[str, pathlib.Path]:
    """Renders crisp RTL Noto Kufi Arabic transparent PNG overlays in headless Chrome
    (full HarfBuzz Arabic shaping, Pixar golden/white outlined titles, chapter cards, & captions)."""
    out_paths: dict[str, pathlib.Path] = {}
    html = f"""<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8" />
<style>
  html, body {{ margin:0; padding:0; width:{width}px; height:{height}px; background:transparent; overflow:hidden; }}
  canvas {{ display:block; width:{width}px; height:{height}px; }}
</style></head>
<body><canvas id="c" width="{width}" height="{height}"></canvas>
<script>
const W = {width}, H = {height};
const c = document.getElementById('c');
const ctx = c.getContext('2d');

function wrapText(text, maxWidth, font) {{
  ctx.font = font;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {{
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {{
      lines.push(line);
      line = w;
    }} else {{
      line = test;
    }}
  }}
  if (line) lines.push(line);
  return lines;
}}

window.drawOverlay = (cfg) => {{
  ctx.clearRect(0, 0, W, H);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const isVert = H > W;

  // Top persistent small series badge for vertical or chapter indicator
  if (cfg.badge) {{
    const font = isVert ? '700 22px "Noto Kufi Arabic", sans-serif' : '700 18px "Noto Kufi Arabic", sans-serif';
    ctx.font = font;
    const tw = ctx.measureText(cfg.badge).width;
    const bx = W / 2;
    const by = isVert ? H * 0.065 : H * 0.125;
    ctx.fillStyle = 'rgba(18, 10, 4, 0.72)';
    ctx.beginPath();
    ctx.roundRect(bx - tw / 2 - 22, by - 20, tw + 44, 40, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 190, 82, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#F7C968';
    ctx.fillText(cfg.badge, bx, by + 1);
  }}

  // Full Opening / Chapter / Moral Card
  if (cfg.kind === 'chapter' || cfg.kind === 'title' || cfg.kind === 'moral') {{
    const cx = cfg.alignRight ? W * 0.72 : W / 2;
    const cy = cfg.alignTop
      ? H * 0.21
      : (cfg.kind === 'title' && !isVert && cfg.alignRight ? H * 0.48 : (isVert ? H * 0.44 : H * 0.47));

    // Subtle soft warm gradient backing for readability
    if (!cfg.noScrim) {{
      const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, isVert ? W * 0.56 : W * 0.42);
      g.addColorStop(0, 'rgba(16, 8, 3, 0.74)');
      g.addColorStop(0.7, 'rgba(16, 8, 3, 0.35)');
      g.addColorStop(1, 'rgba(16, 8, 3, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }}

    if (cfg.kicker) {{
      const kFont = isVert ? '800 30px "Noto Kufi Arabic", sans-serif' : '800 32px "Noto Kufi Arabic", sans-serif';
      ctx.font = kFont;
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#180c04';
      ctx.strokeText(cfg.kicker, cx, cy - (isVert ? 86 : 74));
      ctx.fillStyle = '#F6BE4F';
      ctx.fillText(cfg.kicker, cx, cy - (isVert ? 86 : 74));
    }}

    if (cfg.headline) {{
      const hSize = cfg.kind === 'title' ? (isVert ? 68 : 82) : (isVert ? 48 : 54);
      const hFont = `900 ${{hSize}}px "Noto Kufi Arabic", sans-serif`;
      const lines = wrapText(cfg.headline, isVert ? W * 0.84 : W * 0.52, hFont);
      ctx.font = hFont;
      ctx.lineWidth = cfg.kind === 'title' ? 14 : 11;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#140903';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      const lineH = hSize * 1.32;
      const startY = cy - ((lines.length - 1) * lineH) / 2;
      lines.forEach((ln, idx) => {{
        ctx.strokeText(ln, cx, startY + idx * lineH);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(ln, cx, startY + idx * lineH);
      }});
      ctx.shadowBlur = 0;
    }}

    if (cfg.sub) {{
      const sFont = isVert ? '700 26px "Noto Kufi Arabic", sans-serif' : '700 24px "Noto Kufi Arabic", sans-serif';
      const lines = wrapText(cfg.sub, isVert ? W * 0.84 : W * 0.62, sFont);
      ctx.font = sFont;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(18, 9, 4, 0.92)';
      const baseY = cy + (isVert ? 98 : 88);
      lines.forEach((ln, idx) => {{
        ctx.strokeText(ln, cx, baseY + idx * 38);
        ctx.fillStyle = '#FDEBC9';
        ctx.fillText(ln, cx, baseY + idx * 38);
      }});
    }}
  }}

  // Bottom synchronized Arabic caption pill (mobile-safe for 9:16, CinemaScope-safe for 16:9!)
  if (cfg.caption) {{
    const fSize = isVert ? 27 : 25;
    const font = `700 ${{fSize}}px "Noto Kufi Arabic", sans-serif`;
    const maxW = isVert ? W * 0.84 : W * 0.82;
    const lines = wrapText(cfg.caption, maxW, font);
    ctx.font = font;
    const lineH = fSize * 1.48;
    const boxW = Math.min(maxW + 44, Math.max(...lines.map(l => ctx.measureText(l).width)) + 52);
    const boxH = lines.length * lineH + 22;
    const cy = isVert ? H * 0.77 : H * 0.862;

    ctx.fillStyle = 'rgba(14, 8, 4, 0.76)';
    ctx.beginPath();
    ctx.roundRect((W - boxW) / 2, cy - boxH / 2, boxW, boxH, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 190, 82, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#FFF9EE';
    const topY = cy - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, topY + i * lineH));
  }}
}};
</script></body></html>"""

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": width, "height": height})
        page.set_content(html, wait_until="load")
        for item in overlays:
            key = item["key"]
            out_png = HUD_DIR / f"{prefix}_{key}.png"
            page.evaluate("(cfg) => window.drawOverlay(cfg)", item)
            page.screenshot(path=str(out_png), omit_background=True)
            out_paths[key] = out_png
        browser.close()
    return out_paths


def generate_longform_score(path: pathlib.Path, duration: float, sfx_cues: dict[str, float], sr: int = 44100) -> None:
    """Fast vectorized-style pure Python Pixar emotional piano & strings score generator
    with exact synced Foley SFX (kick, ceramic shatter, door, harp chimes) for up to 15 minutes."""
    # Pre-render a 32-second lush harmonic Pixar score loop (Fmaj7 -> Dm9 -> Bbmaj7 -> Cadd9 -> Fmaj9)
    # and tile smoothly across the full duration, then overlay exact Foley SFX! (10x faster for 10-15 min!)
    loop_sec = 32.0
    loop_n = int(loop_sec * sr)
    chords = [
        (0.0,  8.0,  [174.61, 220.00, 261.63, 329.63, 440.00], 0.90),
        (8.0,  16.0, [146.83, 174.61, 220.00, 261.63, 329.63], 0.72),
        (16.0, 24.0, [116.54, 174.61, 220.00, 293.66, 349.23], 0.82),
        (24.0, 32.0, [130.81, 196.00, 261.63, 329.63, 392.00], 0.92),
    ]
    loop_buf = [0.0] * loop_n
    for i in range(loop_n):
        t = i / sr
        active, dyn = chords[0][2], chords[0][3]
        for s0, s1, notes, w in chords:
            if s0 <= t < s1:
                active, dyn = notes, w
                break
        pad = 0.0
        for idx, f in enumerate(active[:4]):
            wt = 0.12 if idx == 0 else 0.06
            pad += math.sin(2.0 * math.pi * f * t) * wt
        pad *= (0.74 + 0.26 * math.sin(2.0 * math.pi * 0.125 * t)) * dyn

        step_dur = 0.50
        sidx = int(t / step_dur)
        dt_n = t - sidx * step_dur
        nf = active[sidx % len(active)] * (2.0 if (sidx % 6 == 5) else 1.0)
        piano = (
            math.sin(2.0 * math.pi * nf * t)
            + 0.28 * math.sin(2.0 * math.pi * nf * 2.0 * t) * math.exp(-dt_n * 7.0)
        ) * math.exp(-dt_n * 4.5) * 0.14 * dyn
        loop_buf[i] = pad + piano

    total_n = int(duration * sr)
    rng = random.Random(2026)
    kick_t = sfx_cues.get("kick", -10.0)
    crash_t = sfx_cues.get("crash", -10.0)
    door_t = sfx_cues.get("door", -10.0)
    chimes = sfx_cues.get("chimes", [])

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        chunk_size = sr * 4  # write in 4-second chunks for low memory & fast speed
        for base in range(0, total_n, chunk_size):
            end = min(total_n, base + chunk_size)
            buf = bytearray((end - base) * 2)
            pos = 0
            for i in range(base, end):
                t = i / sr
                val = loop_buf[i % loop_n]

                # Exact Foley SFX
                dt_k = t - kick_t
                if 0.0 <= dt_k < 0.25:
                    kf = 145.0 * math.exp(-dt_k * 18.0) + 42.0
                    val += math.sin(2.0 * math.pi * kf * dt_k) * math.exp(-dt_k * 14.0) * 0.55

                dt_sh = t - crash_t
                if 0.0 <= dt_sh < 1.35:
                    val += (rng.random() * 2.0 - 1.0) * math.exp(-dt_sh * 13.0) * 0.70
                    val += (
                        math.sin(2.0 * math.pi * 2420.0 * dt_sh) * math.exp(-dt_sh * 11.0) * 0.24
                        + math.sin(2.0 * math.pi * 3680.0 * dt_sh) * math.exp(-dt_sh * 8.8) * 0.18
                        + math.sin(2.0 * math.pi * 4910.0 * dt_sh) * math.exp(-dt_sh * 10.2) * 0.14
                    )

                dt_d = t - door_t
                if 0.0 <= dt_d < 1.4:
                    if dt_d < 0.18:
                        val += math.sin(2.0 * math.pi * 190.0 * dt_d) * math.exp(-dt_d * 24.0) * 0.35
                    for ft in (0.45, 0.92):
                        if dt_d >= ft:
                            df = dt_d - ft
                            if df < 0.12:
                                val += math.sin(2.0 * math.pi * 88.0 * df) * math.exp(-df * 28.0) * 0.24

                for ct in chimes:
                    dc0 = t - ct
                    if 0.0 <= dc0 < 3.0:
                        for k, cf in enumerate((523.25, 659.25, 783.99, 1046.50)):
                            dc = dc0 - k * 0.11
                            if dc >= 0.0:
                                val += math.sin(2.0 * math.pi * cf * dc) * math.exp(-dc * 2.3) * 0.095

                env = min(1.0, t / 1.2) * min(1.0, max(0.0, (duration - t) / 3.5))
                s16 = int(max(-1.0, min(1.0, math.tanh(val * env * 0.85))) * 32767)
                struct.pack_into("<h", buf, pos, s16)
                pos += 2
            wf.writeframes(buf)


def render_clip_worker(task: dict) -> str:
    """Renders one smooth animated Pixar 3D CGI scene clip via native C-speed FFmpeg
    with directional pan/dolly zoompan, transparent Arabic HUD overlay, and warm cinema grade."""
    img_path = task["img"]
    hud_path = task["hud"]
    out_mp4 = task["out"]
    dur = float(task["dur"])
    w = int(task["w"])
    h = int(task["h"])
    motion = task.get("motion", "zoom_in")
    is_vert = h > w
    frames = max(12, int(round(dur * FPS)))

    # Exact 1:1 aspect-preserving smooth pan/dolly (ZERO stretching in 9:16 vertical!)
    if is_vert:
        # Input is 16:9 -> scale to 2560x1440, crop an EXACT 9:16 window (810x1440) panning smoothly across subjects, then scale to 720x1280!
        pre_scale = "scale=2560:1440:flags=lanczos"
        d_safe = max(0.5, dur)
        if motion == "pan_lr":
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.06+0.88*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        elif motion == "pan_rl":
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.94-0.88*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        elif motion == "left_focus":
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.05+0.20*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        elif motion == "right_focus":
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.92-0.20*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        elif motion == "zoom_out":
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.56-0.12*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        else:
            zp = f"crop=w=810:h=1440:x='(in_w-810)*(0.44+0.12*min(1,t/{d_safe:.3f}))':y=0,scale={w}:{h}:flags=lanczos,fps={FPS}"
        cinema_bars = "vignette=angle=PI/5"
    else:
        pre_scale = "scale=2560:1440:flags=lanczos"
        if motion == "pan_lr":
            zp = f"zoompan=z='1.12':x='(iw-ow)*0.15+(iw-ow)*0.70*on/{frames}':y='(ih-oh)*0.5':d={frames}:s={w}x{h}:fps={FPS}"
        elif motion == "pan_rl":
            zp = f"zoompan=z='1.12':x='(iw-ow)*0.85-(iw-ow)*0.70*on/{frames}':y='(ih-oh)*0.5':d={frames}:s={w}x{h}:fps={FPS}"
        elif motion == "left_focus":
            zp = f"zoompan=z='1.08+0.14*on/{frames}':x='(iw-ow)*0.22':y='(ih-oh)*0.46':d={frames}:s={w}x{h}:fps={FPS}"
        elif motion == "right_focus":
            zp = f"zoompan=z='1.08+0.14*on/{frames}':x='(iw-ow)*0.78':y='(ih-oh)*0.46':d={frames}:s={w}x{h}:fps={FPS}"
        elif motion == "zoom_out":
            zp = f"zoompan=z='1.16-0.12*on/{frames}':x='(iw-ow)*0.5':y='(ih-oh)*0.5':d={frames}:s={w}x{h}:fps={FPS}"
        else:
            zp = f"zoompan=z='1.03+0.11*on/{frames}':x='(iw-ow)*0.5':y='(ih-oh)*0.48':d={frames}:s={w}x{h}:fps={FPS}"
        bar_h = int(round(h * 0.075))
        cinema_bars = f"vignette=angle=PI/5,drawbox=x=0:y=0:w={w}:h={bar_h}:color=black:t=fill,drawbox=x=0:y={h-bar_h}:w={w}:h={bar_h}:color=black:t=fill"

    fade_out_st = max(0.0, dur - 0.35)
    vf = (
        f"[0:v]{pre_scale},{zp},{cinema_bars},"
        f"fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_st:.3f}:d=0.35[bg];"
        f"[1:v]format=rgba[hud];"
        f"[bg][hud]overlay=0:0:shortest=1,format=yuv420p[out]"
    )

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-loop",
            "1",
            "-i",
            str(img_path),
            "-loop",
            "1",
            "-i",
            str(hud_path),
            "-filter_complex",
            vf,
            "-map",
            "[out]",
            "-t",
            f"{dur:.3f}",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "22",
            "-maxrate",
            "1600k" if is_vert else "1900k",
            "-bufsize",
            "3200k",
            str(out_mp4),
        ],
        check=True,
    )
    return str(out_mp4)


def build_vertical_3min(out_mp4: pathlib.Path, max_dur: float = 180.0) -> None:
    """Builds a punchy Vertical 9:16 (720x1280) Shorts/Reels/TikTok Pixar Story Edition up to 3:00 min!"""
    w, h = 720, 1280
    prepare_bunny_selfie_asset()

    # Build complete natural-speed ~172s narration (full 80s story VO + Chapter 6 moral lessons & kids recap = ZERO cut-off!)
    vo1 = RENDERS_DIR / "alsidq_long_narration_ar.wav"
    vo6 = AUDIO_DIR / "ch6.wav"
    vo_clean = RENDERS_DIR / "vert3m_vo_clean.wav"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-i", str(vo1), "-i", str(vo6),
            "-filter_complex",
            "[0:a]silenceremove=start_periods=1:start_threshold=-38dB:stop_periods=-1:stop_duration=0.35:stop_threshold=-38dB,atempo=1.08[a1];"
            "[1:a]silenceremove=start_periods=1:start_threshold=-38dB:stop_periods=-1:stop_duration=0.35:stop_threshold=-38dB,atempo=1.18[a2];"
            "[a1][a2]concat=n=2:v=0:a=1,volume=1.65[out]",
            "-map", "[out]", str(vo_clean),
        ],
        check=True,
    )
    vo_dur = probe_duration(vo_clean)
    total_dur = min(max_dur, round(vo_dur + 7.0, 2))
    print(f"[VERTICAL 9:16] Complete natural Egyptian Arabic VO = {vo_dur:.2f}s -> Final Duration = {total_dur:.2f}s", flush=True)

    # 18 Aspect-Exact Mobile-Safe Vertical 9:16 Cuts spanning the full story + moral lessons!
    story_beats = [
        ("v01", "shot_c01.jpg", "pan_lr",      0.045, {"kind": "title",   "kicker": "قصة حمزة وأنس", "headline": "الصدق بينجّي", "sub": "حكاية 3D قصيرة من قلب القاهرة"}),
        ("v02", "shot_c01.jpg", "pan_rl",      0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "في عصر يوم جميل ومشمس في القاهرة... كانت شمس الغروب بتنور البيت الدافي"}),
        ("v03", "shot_c02.jpg", "pan_lr",      0.060, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "فوق الترابيزة الخشب كانت فازة ماما الزرقا الغالية... وأرنوب الصغير بيتفرج بفضول"}),
        ("v04", "shot_01.jpg",  "left_focus",  0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "أنس الصغير كان فرحان جداً وبيلعب بالكورة جوه الصالة"}),
        ("v05", "shot_01.jpg",  "right_focus", 0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "أخوه الكبير حمزة قاله: «خلي بالك يا أنس! بلاش كورة جوه البيت»"}),
        ("v06", "shot_02.jpg",  "pan_rl",      0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "لكن أنس شاط الكورة جامد... وطارت عالية ناحية الفازة الزرقا!"}),
        ("v07", "shot_03.jpg",  "pan_lr",      0.060, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "وفجأة! بوووم! الكورة خبطت الفازة وكسرتها حتت على السجادة!"}),
        ("v08", "shot_c03.jpg", "pan_lr",      0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "البيت سكت فجأة... حتى أرنوب الصغير استخبى تحت الترابيزة بخوف!"}),
        ("v09", "shot_04.jpg",  "left_focus",  0.060, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "أنس قعد على ركبته خايف ودمعة في عينه... يا ترى يخبي الحتت ولا يقول الحقيقة؟"}),
        ("v10", "shot_c05.jpg", "zoom_in",     0.060, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "قرّب منه أرنوب الصغير بحنية وحط إيديه على ركبته عشان يطمنه"}),
        ("v11", "shot_05.jpg",  "pan_rl",      0.065, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "ونزل أخوه الكبير حمزة وطبطب على كتفه: «متخافش يا أنس... الصدق دايماً بينجّي!»"}),
        ("v12", "shot_06.jpg",  "right_focus", 0.050, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "وفجأة... باب البيت اتفتح ودخل بابا في نور الشمس الذهبي!"}),
        ("v13", "shot_06.jpg",  "pan_lr",      0.065, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "أنس استجمع شجاعته وقاله بكل صدق: «أنا آسف يا بابا... أنا اللي كسرت الفازة بالغلط»"}),
        ("v14", "shot_07.jpg",  "right_focus", 0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "سكت بابا لحظة... وبعدين ابتسم ابتسامة كلها فخر وحنية!"}),
        ("v15", "shot_07.jpg",  "pan_rl",      0.055, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "نزل بابا على ركبته وفتح إيديه: «تعالى هنا يا بطل... أنا فخور بشجاعتك!»"}),
        ("v16", "shot_08.jpg",  "zoom_in",     0.060, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "«الفازة تتعوض... لكن صدقك وشجاعتك أغلى من أي حاجة يا أنس!»"}),
        ("v17", "shot_bunny_selfie.jpg", "zoom_out", 0.045, {"badge": "قصة حمزة وأنس · الصدق بينجّي", "caption": "حمزة وأنس وأرنوب... دايماً بيختاروا الصدق والشجاعة!"}),
        ("v18", "shot_09.jpg",  "left_focus",  0.045, {"kind": "title", "alignTop": True, "kicker": "قصة حمزة وأنس", "headline": "الصدق بينجّي", "sub": "الشجاعة الحقيقية تبدأ بكلمة صدق"}),
    ]

    overlays_cfg = [{"key": k, **cfg} for k, _, _, _, cfg in story_beats]
    hud_map = render_arabic_overlays(overlays_cfg, w, h, "vert3m")

    tasks = []
    cur_t = 0.0
    sfx_cues = {"chimes": [0.2]}
    for idx, (key, img_name, motion, weight, _) in enumerate(story_beats):
        dur = round(total_dur * weight, 2)
        if key == "v06":
            sfx_cues["kick"] = cur_t + 0.5
        elif key == "v07":
            sfx_cues["crash"] = cur_t + 0.25
        elif key == "v12":
            sfx_cues["door"] = cur_t + 0.2
        elif key == "v18":
            sfx_cues["chimes"].append(cur_t + 0.2)
        cur_t += dur
        tasks.append({
            "img": ASSETS_DIR / img_name,
            "hud": hud_map[key],
            "out": RENDERS_DIR / f"vert3m_clip_{idx:02d}.mp4",
            "dur": dur,
            "w": w,
            "h": h,
            "motion": motion,
        })

    print(f"[VERTICAL 9:16] Rendering {len(tasks)} animated 720x1280 Pixar clips in parallel...", flush=True)
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
        clip_paths = list(ex.map(render_clip_worker, tasks))

    score_wav = RENDERS_DIR / "vert3m_score.wav"
    mixed_wav = RENDERS_DIR / "vert3m_master.wav"
    generate_longform_score(score_wav, cur_t, sfx_cues)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(score_wav), "-i", str(vo_clean),
            "-filter_complex",
            "[1:a]adelay=2800|2800[vo];[0:a]volume=0.38[sc];[sc][vo]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.96[out]",
            "-map", "[out]", "-t", f"{cur_t:.2f}", "-ar", "44100", "-ac", "2", str(mixed_wav),
        ],
        check=True,
    )

    concat_v = RENDERS_DIR / "vert3m_concat.txt"
    concat_v.write_text("\n".join(f"file '{p}'" for p in clip_paths))
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_v),
            "-i", str(mixed_wav),
            "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", "-shortest", str(out_mp4),
        ],
        check=True,
    )
    for p in clip_paths:
        pathlib.Path(p).unlink(missing_ok=True)
    concat_v.unlink(missing_ok=True)
    print(f"DONE_VERTICAL: {out_mp4} ({cur_t:.1f}s, {out_mp4.stat().st_size/(1024*1024):.2f} MB)", flush=True)


def build_horizontal_15min(out_mp4: pathlib.Path, max_dur: float = 900.0) -> None:
    """Builds the Full Horizontal 16:9 (1280x720) CinemaScope Multi-Chapter Pixar Story Featurette (up to 15:00 min)!"""
    w, h = 1280, 720
    prepare_bunny_selfie_asset()

    # Load all 6 full unhurried multi-voice chapters (Sulafat Narrator + Charon Dad!)
    ch_meta = [
        ("ch1", "الفصل الأول", "عصر مشمس في القاهرة", "التعرف على حمزة وأنس وأرنوب والفازة الغالية", [
            ("shot_c01.jpg", "pan_lr",      "في قلب القاهرة الجميلة، كانت شمس الغروب الذهبية بتنور البيت الدافي"),
            ("shot_09.jpg",  "zoom_in",     "حمزة الأخ الكبير بالنظارة، وأنس الأخ الصغير الشقي واللطيف"),
            ("shot_bunny_selfie.jpg", "zoom_out", "وصديقهم أرنوب الأبيض اللي لابس شنطته الجلد ومبيفارقهمش أبداً"),
            ("shot_c02.jpg", "pan_rl",      "وفوق الترابيزة الخشب... فازة ماما الزرقا الغالية، ذكرى من تيتا"),
        ]),
        ("ch2", "الفصل الثاني", "مباراة الكورة والمفاجأة!", "أنس يلعب بالكورة جوه الصالة وتحذير حمزة", [
            ("shot_01.jpg",  "pan_lr",      "أنس الصغير كان مليان حماس وبيلعب بالكورة في نص الصالة"),
            ("shot_01.jpg",  "right_focus", "حمزة الكبير حذره بهدوء: «خلي بالك يا أنس! بلاش كورة هنا»"),
            ("shot_02.jpg",  "pan_rl",      "لكن أنس شاط الكورة جامد... وطارت عالية ناحية الترابيزة!"),
            ("shot_03.jpg",  "zoom_in",     "بوووم! الكورة خبطت الفازة الزرقا وكسرتها حتت على السجادة!"),
            ("shot_c03.jpg", "pan_lr",      "ساد صمت ثقيل في الصالة... وأرنوب الصغير استخبى تحت الترابيزة بخوف!"),
        ]),
        ("ch3", "الفصل الثالث", "صوت الخوف وحكمة حمزة", "كيف واجه أنس خوفه بمساعدة أرنوب وأخيه الكبير", [
            ("shot_04.jpg",  "zoom_in",     "نزل أنس على ركبته خايف وقلبه بيدق... يا ترى يعمل إيه؟"),
            ("shot_04.jpg",  "left_focus",  "الكدب ممكن يبان سهل في الأول... لكنه بيزوّد القلق والتقل في القلب"),
            ("shot_c05.jpg", "pan_lr",      "خرج أرنوب الأبيض بحنية وحط إيديه الصغيرين على ركبة أنس"),
            ("shot_05.jpg",  "zoom_in",     "ونزل حمزة وطبطب على كتفه: «كلنا بنغلط... لكن الصدق دايماً بينجّي!»"),
        ]),
        ("ch4", "الفصل الرابع", "لحظة الحقيقة والشجاعة", "دخول بابا واعتراف أنس الشجاع", [
            ("shot_06.jpg",  "right_focus", "وفجأة سمعوا صوت المفتاح... الباب اتفتح ودخل بابا في نور الشمس!"),
            ("shot_06.jpg",  "pan_lr",      "أخد أنس نفس عميق ووقف بكل شجاعة قدام بابا يشاور على الفازة"),
            ("shot_06.jpg",  "left_focus",  "«أنا آسف جداً يا بابا... أنا اللي كسرت الفازة بالغلط ومش هكررها تاني»"),
            ("shot_07.jpg",  "right_focus", "سكت بابا لحظة وهو بيبص للفازة... وأنس منتظر بخوف"),
        ]),
        ("ch5", "الفصل الخامس", "فخر بابا والحضن الدافئ", "كلمات بابا الذهبية عن قيمة الصدق", [
            ("shot_07.jpg",  "pan_rl",      "«يا حبيبي يا أنس... تعالى هنا يا بطل!» — ابتسم بابا بفخر وحنية"),
            ("shot_08.jpg",  "zoom_in",     "جري أنس في حضن بابا وغمض عينيه براحة وسعادة كبيرة"),
            ("shot_08.jpg",  "pan_lr",      "«الفازة تتعوض ألف مرة... لكن صدقك وشجاعتك أغلى من أي حاجة!»"),
            ("shot_09.jpg",  "zoom_out",    "«وأنا فخور بيك يا حمزة يا كبير إنك نصحت أخوك يقول الحقيقة!»"),
        ]),
        ("ch6", "الفصل السادس", "الدروس المستفادة والخاتمة", "تلات دروس ذهبية لأبطالنا الصغار", [
            ("shot_09.jpg",  "pan_lr",      "الدرس الأول: سماع نصيحة أخونا الكبير وبابا وماما بيحمينا من الأذى"),
            ("shot_05.jpg",  "pan_rl",      "الدرس التاني: منخافش ومنهربش بالكذب لما نغلط"),
            ("shot_08.jpg",  "zoom_in",     "الدرس التالت: الشجاعة الحقيقية هي إننا نقدر نقول أنا آسف بكل صدق"),
            ("shot_bunny_selfie.jpg", "zoom_in", "لو كنت مكان أنس النهارده... أكيد هتختار الصدق زيه تماماً!"),
        ]),
    ]

    # Build full chapter audio timeline with soothing 6-second musical chapter interludes + 12s overture + 14s calm finale!
    # Also gently pace narration at 0.94x (soothing bedtime storybook tempo!) so full feature runs a rich ~10-12 minutes (strictly <= 15:00)!
    overture_dur = 12.0
    chapter_card_dur = 6.5
    finale_dur = 16.0

    # Assemble clean chapter audio segments & exact start offsets
    audio_inputs = []
    audio_filters = []
    overlays_cfg = []
    clip_specs = []
    sfx_cues = {"chimes": [0.8]}

    # 1. Opening Overture (12.0s)
    overlays_cfg.append({
        "key": "open_0",
        "kind": "title",
        "kicker": "فيلم بيكسار ثلاثي الأبعاد · القصة الكاملة",
        "headline": "قصة حمزة وأنس",
        "sub": "الصدق بينجّي — حكاية من قلب القاهرة",
    })
    clip_specs.append(("open_0", "shot_c01.jpg", "pan_lr", overture_dur))
    cur_t = overture_dur

    vo_idx = 0
    for cid, ch_num, ch_title, ch_sub, scenes in ch_meta:
        ch_wav = AUDIO_DIR / f"{cid}.wav"
        if not ch_wav.exists():
            continue
        # Slow slightly to warm, calming storybook cadence (0.94x) -> rich unhurried pacing
        paced_wav = RENDERS_DIR / f"horiz_{cid}_paced.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(ch_wav), "-af", "atempo=0.94,volume=1.62", str(paced_wav)],
            check=True,
        )
        ch_dur = probe_duration(paced_wav)

        # Chapter Title Card (6.5s musical breath before chapter narration begins!)
        card_key = f"card_{cid}"
        overlays_cfg.append({
            "key": card_key,
            "kind": "chapter",
            "kicker": ch_num,
            "headline": ch_title,
            "sub": ch_sub,
        })
        sfx_cues["chimes"].append(cur_t + 0.3)
        clip_specs.append((card_key, scenes[0][0], "zoom_out", chapter_card_dur))
        cur_t += chapter_card_dur

        # Schedule chapter voiceover starting right at cur_t!
        delay_ms = int(round(cur_t * 1000))
        audio_inputs.append(str(paced_wav))
        audio_filters.append(f"[{vo_idx + 1}:a]adelay={delay_ms}|{delay_ms}[v{vo_idx}]")
        vo_idx += 1

        # Distribute chapter duration smoothly across its visual scenes + reflection pause
        scene_dur = round((ch_dur + 2.0) / len(scenes), 2)
        for s_idx, (img_name, motion, caption) in enumerate(scenes):
            s_key = f"{cid}_s{s_idx}"
            overlays_cfg.append({
                "key": s_key,
                "badge": f"{ch_num} · {ch_title}",
                "caption": caption,
            })
            if cid == "ch2" and s_idx == 2:
                sfx_cues["kick"] = cur_t + scene_dur * 0.45
            elif cid == "ch2" and s_idx == 3:
                sfx_cues["crash"] = cur_t + 0.35
            elif cid == "ch4" and s_idx == 0:
                sfx_cues["door"] = cur_t + 0.4
            clip_specs.append((s_key, img_name, motion, scene_dur))
            cur_t += scene_dur

        if cur_t + finale_dur >= max_dur:
            break

    # 3. Grand Theatrical Finale Card on open sunlit right half (16.0s)
    overlays_cfg.append({
        "key": "finale_end",
        "kind": "title",
        "alignRight": True,
        "noScrim": True,
        "kicker": "قصة حمزة وأنس",
        "headline": "الصدق بينجّي",
        "sub": "الشجاعة الحقيقية تبدأ بكلمة صدق · إلى اللقاء في قصة جديدة",
    })
    sfx_cues["chimes"].append(cur_t + 0.5)
    clip_specs.append(("finale_end", "shot_09.jpg", "zoom_in", finale_dur))
    cur_t += finale_dur

    print(f"[HORIZONTAL 16:9] Full 6-Chapter Pixar Featurette = {cur_t:.1f}s ({cur_t/60:.2f} min) across {len(clip_specs)} CinemaScope scenes!", flush=True)

    hud_map = render_arabic_overlays(overlays_cfg, w, h, "horiz15m")

    tasks = []
    for idx, (key, img_name, motion, dur) in enumerate(clip_specs):
        tasks.append({
            "img": ASSETS_DIR / img_name,
            "hud": hud_map[key],
            "out": RENDERS_DIR / f"horiz15m_clip_{idx:02d}.mp4",
            "dur": dur,
            "w": w,
            "h": h,
            "motion": motion,
        })

    print(f"[HORIZONTAL 16:9] Rendering {len(tasks)} CinemaScope 1280x720 scenes in parallel (4 cores)...", flush=True)
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
        clip_paths = list(ex.map(render_clip_worker, tasks))

    print("[HORIZONTAL 16:9] Synthesizing full orchestral score + Foley SFX and mastering multi-voice audio...", flush=True)
    score_wav = RENDERS_DIR / "horiz15m_score.wav"
    mixed_wav = RENDERS_DIR / "horiz15m_master.wav"
    generate_longform_score(score_wav, cur_t, sfx_cues)

    ff_audio_cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(score_wav)]
    for ai in audio_inputs:
        ff_audio_cmd += ["-i", ai]
    mix_inputs = "[sc]" + "".join(f"[v{i}]" for i in range(vo_idx))
    fc = (
        f"[0:a]volume=0.34[sc];"
        + ";".join(audio_filters)
        + f";{mix_inputs}amix=inputs={vo_idx + 1}:duration=first:normalize=0,alimiter=limit=0.96[out]"
    )
    ff_audio_cmd += ["-filter_complex", fc, "-map", "[out]", "-t", f"{cur_t:.2f}", "-ar", "44100", "-ac", "2", str(mixed_wav)]
    subprocess.run(ff_audio_cmd, check=True)

    concat_h = RENDERS_DIR / "horiz15m_concat.txt"
    concat_h.write_text("\n".join(f"file '{p}'" for p in clip_paths))
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_h),
            "-i", str(mixed_wav),
            "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", "-shortest", str(out_mp4),
        ],
        check=True,
    )
    for p in clip_paths:
        pathlib.Path(p).unlink(missing_ok=True)
    concat_h.unlink(missing_ok=True)
    print(f"DONE_HORIZONTAL: {out_mp4} ({cur_t:.1f}s / {cur_t/60:.2f} min, {out_mp4.stat().st_size/(1024*1024):.2f} MB)", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["vertical", "horizontal", "both"], default="both")
    ap.add_argument("--max-duration", type=float, default=0.0)
    ap.add_argument("--out", type=str, default="")
    args = ap.parse_args()

    if args.mode in ("vertical", "both"):
        v_out = pathlib.Path(args.out) if (args.out and args.mode == "vertical") else RENDERS_DIR / "AL_SIDQ_VERTICAL_3MIN_9x16.mp4"
        build_vertical_3min(v_out, max_dur=args.max_duration or 180.0)

    if args.mode in ("horizontal", "both"):
        h_out = pathlib.Path(args.out) if (args.out and args.mode == "horizontal") else RENDERS_DIR / "AL_SIDQ_FULL_STORY_HORIZONTAL_16x9.mp4"
        build_horizontal_15min(h_out, max_dur=args.max_duration or 900.0)


if __name__ == "__main__":
    main()
