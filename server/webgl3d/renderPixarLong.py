import concurrent.futures
import http.server
import math
import pathlib
import random
import socketserver
import struct
import subprocess
import sys
import threading
import wave
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/home/antigravity/kinoforge-studio")
RENDERS_DIR = ROOT / "server" / "renders"
ASSETS_DIR = RENDERS_DIR / "pixar_long_assets"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
ART_DIR = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/09635e96-d2dd-4aef-b174-21f09aeaf8e6")

WIDTH = 1280
HEIGHT = 720
FPS = 24
DURATION = 80.0
SEG_LEN = 20.0  # 4 parallel workers x 20s = 80.0s (1,920 HD frames!)

# Exact Foley SFX cues matched to the 77.2s Egyptian Arabic narration!
KICK_T = 18.80
CRASH_T = 21.00
DOOR_T = 42.35
FINALE_T = 72.40

ASSET_MAP = [
    ("c01", "cine_01_cairo_opening_"),
    ("c02", "cine_02_vase_bunny_"),
    ("01",  "pixar_01_play_"),
    ("02",  "pixar_02_kick_"),
    ("03",  "pixar_03_crash_"),
    ("c03", "cine_03_bunny_shock_"),
    ("04",  "pixar_04_guilt_"),
    ("c05", "cine_05_bunny_comfort_"),
    ("05",  "pixar_05_advice_"),
    ("06",  "pixar_06_confess_"),
    ("07",  "pixar_07_dad_proud_"),
    ("08",  "pixar_08_hug_"),
    ("09",  "pixar_09_finale_"),
]


def prepare_all_assets() -> None:
    for aid, prefix in ASSET_MAP:
        matches = sorted(ART_DIR.glob(f"{prefix}*.jpg"))
        if not matches:
            raise FileNotFoundError(f"Missing generated Pixar shot {prefix}* in {ART_DIR}")
        src = matches[-1]
        dst_img = ASSETS_DIR / f"shot_{aid}.jpg"
        dst_depth = ASSETS_DIR / f"depth_{aid}.png"

        im = Image.open(src).convert("RGB").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
        im.save(dst_img, quality=93)

        dw, dh = 160, 90
        small = im.resize((dw, dh), Image.Resampling.BILINEAR)
        px = small.load()
        depth_im = Image.new("L", (dw, dh))
        dpx = depth_im.load()
        for y in range(dh):
            vy = y / (dh - 1)
            for x in range(dw):
                vx = x / (dw - 1)
                r, g, b = px[x, y]
                lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
                warmth = max(0.0, (r - b) / 255.0)
                center_bias = math.exp(-((vx - 0.48) ** 2 / 0.18 + (vy - 0.56) ** 2 / 0.22))
                window_far = 1.0 if (lum > 0.82 and vy < 0.48) else 0.0
                val = 0.28 + 0.42 * (vy ** 1.15) + 0.24 * center_bias + 0.12 * warmth - 0.34 * window_far
                dpx[x, y] = max(0, min(255, int(val * 255)))

        depth_im = depth_im.filter(ImageFilter.GaussianBlur(radius=6)).resize((320, 180), Image.Resampling.BICUBIC)
        depth_im.save(dst_depth)

    print(f"Prepared all {len(ASSET_MAP)} Pixar 3D CGI shots + depth maps in {ASSETS_DIR}", flush=True)


def start_static_server() -> tuple[socketserver.ThreadingTCPServer, int]:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, format, *args):
            pass

    class ReusableThreadingServer(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True

    httpd = ReusableThreadingServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def generate_80s_cinematic_pixar_score(path: pathlib.Path, duration: float = 80.0, sr: int = 44100) -> None:
    """Full 80-second 5-act Pixar orchestral piano, strings & oud-tinted cinematic score
    with exact synced Foley SFX: soccer kick (18.8s), ceramic vase shatter (21.0s),
    gentle heartbeat pulse (28.5-35s), wooden door knock/open (42.35s), and warm harp finale (72.4s)."""
    n = int(duration * sr)
    frames = bytearray()
    rng = random.Random(2026)

    # 5-Act emotional chord progression in F major / D minor (Disney/Pixar storytelling warmth!)
    chords = [
        (0.0,  11.7, [174.61, 220.00, 261.63, 329.63, 440.00], 0.85),  # Act I Golden Cairo Fmaj7
        (11.7, 21.0, [174.61, 220.00, 261.63, 349.23, 440.00], 0.95),  # Playful soccer F major
        (21.0, 28.5, [146.83, 174.61, 220.00, 293.66, 329.63], 0.55),  # Shocked hush Dm9
        (28.5, 35.1, [146.83, 174.61, 220.00, 261.63, 329.63], 0.62),  # Fear & temptation Dm7
        (35.1, 42.3, [116.54, 174.61, 220.00, 261.63, 349.23], 0.78),  # Bunny comfort & Hamza wisdom Bbmaj7
        (42.3, 45.6, [130.81, 174.61, 220.00, 293.66, 349.23], 0.70),  # Tension: Door opens Csus4
        (45.6, 55.2, [116.54, 174.61, 220.00, 293.66, 349.23], 0.82),  # Brave confession Bbmaj7
        (55.2, 59.0, [130.81, 196.00, 261.63, 329.63, 392.00], 0.75),  # Dad's pause -> proud smile Cadd9
        (59.0, 71.5, [174.61, 220.00, 261.63, 329.63, 440.00], 1.05),  # Emotional hug swell Fmaj9
        (71.5, 80.0, [174.61, 220.00, 261.63, 329.63, 523.25], 1.12),  # Grand Pixar finale Fmaj7
    ]

    for i in range(n):
        t = i / sr
        active, dyn = chords[-1][2], chords[-1][3]
        for s0, s1, notes, w in chords:
            if s0 <= t < s1:
                active, dyn = notes, w
                break

        # Lush warm strings bed
        pad = 0.0
        for idx, freq in enumerate(active[:4]):
            wt = 0.13 if idx == 0 else 0.068
            pad += math.sin(2.0 * math.pi * freq * t) * wt
            pad += math.sin(2.0 * math.pi * freq * 2.0 * t) * (wt * 0.20)
        pad *= (0.72 + 0.28 * math.sin(2.0 * math.pi * 0.19 * t)) * dyn

        # Expressive Pixar acoustic piano arpeggio (slows delicately in quiet hush 21-35s!)
        step_dur = 0.65 if (21.0 <= t < 35.1) else 0.44
        step_idx = int(t / step_dur)
        dt_n = t - step_idx * step_dur
        note_f = active[step_idx % len(active)] * (2.0 if (step_idx % 6 == 5) else 1.0)
        p_env = math.exp(-dt_n * 4.8) * 0.16 * dyn
        piano = (
            math.sin(2.0 * math.pi * note_f * t)
            + 0.32 * math.sin(2.0 * math.pi * note_f * 2.0 * t) * math.exp(-dt_n * 7.5)
        ) * p_env

        sfx = 0.0
        # 1) Soccer ball kick thump at 18.80s
        dt_k = t - KICK_T
        if 0.0 <= dt_k < 0.25:
            kf = 145.0 * math.exp(-dt_k * 18.0) + 42.0
            sfx += math.sin(2.0 * math.pi * kf * dt_k) * math.exp(-dt_k * 14.0) * 0.55

        # 2) Dramatic Ceramic Vase Shatter SFX right at 21.00s!
        dt_sh = t - CRASH_T
        if 0.0 <= dt_sh < 1.35:
            burst = (rng.random() * 2.0 - 1.0) * math.exp(-dt_sh * 13.0) * 0.72
            tinkle = (
                math.sin(2.0 * math.pi * 2420.0 * dt_sh) * math.exp(-dt_sh * 11.0) * 0.24
                + math.sin(2.0 * math.pi * 3680.0 * dt_sh) * math.exp(-dt_sh * 8.8) * 0.19
                + math.sin(2.0 * math.pi * 4910.0 * dt_sh) * math.exp(-dt_sh * 10.2) * 0.15
            )
            for bt, bf in [(0.26, 3150.0), (0.48, 4120.0), (0.74, 2890.0), (0.96, 3550.0)]:
                if dt_sh >= bt:
                    d2 = dt_sh - bt
                    tinkle += math.sin(2.0 * math.pi * bf * d2) * math.exp(-d2 * 18.0) * 0.15
            sfx += burst + tinkle

        # 3) Soft nervous heartbeat pulse during Anas's fear/temptation (28.5s - 35.0s)
        if 28.5 <= t < 35.0:
            hb = (t - 28.5) % 0.85
            if hb < 0.18:
                sfx += math.sin(2.0 * math.pi * 54.0 * hb) * math.exp(-hb * 18.0) * 0.22
            elif 0.22 <= hb < 0.36:
                d2 = hb - 0.22
                sfx += math.sin(2.0 * math.pi * 48.0 * d2) * math.exp(-d2 * 20.0) * 0.16

        # 4) Wooden door latch & footsteps as Dad enters at 42.35s
        dt_d = t - DOOR_T
        if 0.0 <= dt_d < 1.6:
            if dt_d < 0.18:
                sfx += math.sin(2.0 * math.pi * 190.0 * dt_d) * math.exp(-dt_d * 24.0) * 0.35
            for ft in (0.45, 0.95, 1.38):
                if dt_d >= ft:
                    df = dt_d - ft
                    if df < 0.12:
                        sfx += math.sin(2.0 * math.pi * 88.0 * df) * math.exp(-df * 28.0) * 0.24

        # 5) Warm Pixar golden harp arpeggio shimmer at Finale Title (72.40s)
        dt_f = t - FINALE_T
        if 0.0 <= dt_f < 4.5:
            for k, cf in enumerate([523.25, 659.25, 783.99, 1046.50, 1318.51]):
                dc = dt_f - k * 0.12
                if dc >= 0.0:
                    sfx += math.sin(2.0 * math.pi * cf * dc) * math.exp(-dc * 1.9) * 0.11

        # Smooth 2.8-second theatrical fade-out at end!
        env = min(1.0, t / 0.75) * min(1.0, max(0.0, (duration - t) / 2.8))
        sample = math.tanh((pad + piano + sfx) * env * 0.84)
        frames += struct.pack("<h", int(max(-1.0, min(1.0, sample)) * 32767))

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def render_seg_worker(args: tuple[int, int]) -> str:
    seg_idx, port = args
    start_sec = seg_idx * SEG_LEN
    frame_count = int(SEG_LEN * FPS)
    seg_path = RENDERS_DIR / f"pixar_long_seg_{seg_idx}.mp4"

    # Fast MJPEG pipe (4x faster than PNG screenshot encoding!) -> crisp H.264 segment
    ff_proc = subprocess.Popen(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "21",
            "-maxrate",
            "2200k",
            "-bufsize",
            "4400k",
            "-pix_fmt",
            "yuv420p",
            str(seg_path),
        ],
        stdin=subprocess.PIPE,
    )

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
            ],
        )
        page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
        page.goto(f"http://127.0.0.1:{port}/server/webgl3d/pixar_cinematic_long.html", wait_until="domcontentloaded", timeout=90000)
        page.wait_for_function("window.__READY === true", timeout=90000)

        for i in range(frame_count):
            t = start_sec + i / FPS
            page.evaluate(f"window.renderAt({t:.5f})")
            jpg_bytes = page.screenshot(type="jpeg", quality=92)
            assert ff_proc.stdin is not None
            ff_proc.stdin.write(jpg_bytes)

        browser.close()

    assert ff_proc.stdin is not None
    ff_proc.stdin.close()
    ret = ff_proc.wait()
    if ret != 0:
        raise RuntimeError(f"Long Pixar Segment {seg_idx} FFmpeg failed: {ret}")
    print(f"   Cinematic Segment {seg_idx + 1}/4 rendered ({frame_count} frames @ 1280x720)", flush=True)
    return str(seg_path)


def main() -> None:
    out_mp4 = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RENDERS_DIR / "AL_SIDQ_CINEMATIC_LONG_PIXAR_3D.mp4"
    voice_wav = RENDERS_DIR / "alsidq_long_narration_ar.wav"
    score_wav = RENDERS_DIR / "pixar_long_score.wav"
    mixed_wav = RENDERS_DIR / "pixar_long_audio_master.wav"
    concat_txt = RENDERS_DIR / "pixar_long_concat.txt"

    prepare_all_assets()
    httpd, port = start_static_server()

    try:
        if "--preview-only" in sys.argv:
            preview_dir = pathlib.Path("/tmp/pixar_long_preview")
            preview_dir.mkdir(exist_ok=True)
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path="/usr/bin/google-chrome",
                    headless=True,
                    args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"],
                )
                page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
                page.on("pageerror", lambda e: print("PAGEERR:", e, flush=True))
                page.on("console", lambda m: print("CONSOLE:", m.type, m.text, flush=True) if m.type == "error" else None)
                page.goto(f"http://127.0.0.1:{port}/server/webgl3d/pixar_cinematic_long.html", wait_until="domcontentloaded", timeout=90000)
                page.wait_for_function("window.__READY === true", timeout=90000)
                for idx, ts in enumerate([2.4, 8.2, 26.8, 36.8, 75.5], 1):
                    page.evaluate(f"window.renderAt({ts})")
                    page.screenshot(path=str(preview_dir / f"long_{idx}.png"))
                    print(f"Long Preview {idx} (t={ts}s) -> /tmp/pixar_long_preview/long_{idx}.png", flush=True)
                browser.close()
            return

        print("1) Synthesizing 80s 5-Act Pixar orchestral score + Foley SFX & mixing 77.2s Arabic narration...", flush=True)
        generate_80s_cinematic_pixar_score(score_wav, DURATION)
        if voice_wav.exists():
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-v",
                    "error",
                    "-i",
                    str(score_wav),
                    "-i",
                    str(voice_wav),
                    "-filter_complex",
                    "[1:a]silenceremove=start_periods=1:start_threshold=-38dB:stop_periods=-1:stop_duration=0.3:stop_threshold=-38dB,atempo=1.28,volume=1.68,adelay=500|500[vo];"
                    "[0:a]volume=0.44[sc];"
                    "[sc][vo]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.96[out]",
                    "-map",
                    "[out]",
                    "-t",
                    str(DURATION),
                    "-ar",
                    "44100",
                    "-ac",
                    "2",
                    str(mixed_wav),
                ],
                check=True,
            )
        else:
            mixed_wav = score_wav

        print("2) Rendering full 80-second CinemaScope Pixar 3D movie across 4 parallel workers (1,920 HD frames @ 24fps)...", flush=True)
        with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
            seg_paths = list(ex.map(render_seg_worker, [(0, port), (1, port), (2, port), (3, port)]))

        concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_paths))

        print("3) Mastering final 80s 1280x720 24fps H.264 + AAC CinemaScope Pixar Short Film...", flush=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_txt),
                "-i",
                str(mixed_wav),
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                "-shortest",
                str(out_mp4),
            ],
            check=True,
        )

        concat_txt.unlink(missing_ok=True)
        for sp in seg_paths:
            pathlib.Path(sp).unlink(missing_ok=True)

        print(f"DONE! 80s Cinematic Pixar 3D Short saved at: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
