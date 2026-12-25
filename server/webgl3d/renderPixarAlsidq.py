import concurrent.futures
import http.server
import math
import pathlib
import random
import shutil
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
ASSETS_DIR = RENDERS_DIR / "pixar_assets"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
ART_DIR = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/09635e96-d2dd-4aef-b174-21f09aeaf8e6")

WIDTH = 1280
HEIGHT = 720
FPS = 24
DURATION = 28.0
ACT_LEN = 7.0
IMPACT_T = 4.20

SHOT_PREFIXES = [
    ("01", "pixar_01_play_"),
    ("02", "pixar_02_kick_"),
    ("03", "pixar_03_crash_"),
    ("04", "pixar_04_guilt_"),
    ("05", "pixar_05_advice_"),
    ("06", "pixar_06_confess_"),
    ("07", "pixar_07_dad_proud_"),
    ("08", "pixar_08_hug_"),
    ("09", "pixar_09_finale_"),
]


def prepare_pixar_assets_and_depth_maps() -> None:
    """Copies the 9 studio Pixar 3D CGI shots to server/renders/pixar_assets and generates
    smooth foreground-salience + floor-gradient 3D depth displacement maps for genuine 3D parallax."""
    for sid, prefix in SHOT_PREFIXES:
        matches = sorted(ART_DIR.glob(f"{prefix}*.jpg"))
        if not matches:
            raise FileNotFoundError(f"Missing generated Pixar image with prefix {prefix} in {ART_DIR}")
        src = matches[-1]
        dst_img = ASSETS_DIR / f"shot_{sid}.jpg"
        dst_depth = ASSETS_DIR / f"depth_{sid}.png"

        # Normalize to crisp 1280x720 JPG
        im = Image.open(src).convert("RGB").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
        im.save(dst_img, quality=94)

        # Compute smooth 3D depth map (small resolution -> smooth Gaussian -> upscale = zero jagged mesh spikes!)
        dw, dh = 160, 90
        small = im.resize((dw, dh), Image.Resampling.BILINEAR)
        px = small.load()
        depth_im = Image.new("L", (dw, dh))
        dpx = depth_im.load()
        for y in range(dh):
            vy = y / (dh - 1)  # 0 at ceiling/window, 1 at foreground floor/rug
            for x in range(dw):
                vx = x / (dw - 1)
                r, g, b = px[x, y]
                lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
                # Foreground warm subjects & lower floor sit closer; bright window sky sits furthest back!
                warmth = max(0.0, (r - b) / 255.0)
                center_bias = math.exp(-((vx - 0.48) ** 2 / 0.18 + (vy - 0.56) ** 2 / 0.22))
                window_far = 1.0 if (lum > 0.82 and vy < 0.48) else 0.0
                val = 0.28 + 0.42 * (vy ** 1.15) + 0.24 * center_bias + 0.12 * warmth - 0.34 * window_far
                dpx[x, y] = max(0, min(255, int(val * 255)))

        depth_im = depth_im.filter(ImageFilter.GaussianBlur(radius=6))
        depth_im = depth_im.resize((320, 180), Image.Resampling.BICUBIC)
        depth_im.save(dst_depth)

    print(f"Prepared 9 Pixar 3D CGI shots + 3D depth displacement maps in {ASSETS_DIR}", flush=True)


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
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def generate_pixar_score_with_impact(path: pathlib.Path, duration: float = 28.0, sr: int = 44100) -> None:
    """Warm emotional Pixar acoustic piano + strings score with crisp ceramic shatter SFX at t=4.20s
    and warm golden harp chime swell on the 'الصدق بينجّي' finale reveal at t=23.25s."""
    n = int(duration * sr)
    frames = bytearray()
    rng = random.Random(77)

    chords = [
        (0.0, 4.2, [174.61, 220.00, 261.63, 349.23, 440.00]),    # Joyful sunny F major
        (4.2, 6.9, [146.83, 174.61, 220.00, 293.66, 329.63]),    # Shocked D minor 9
        (6.9, 14.0, [146.83, 174.61, 220.00, 261.63, 349.23]),   # Gentle reflective Dm7 -> Anas comfort
        (14.0, 17.0, [116.54, 174.61, 220.00, 293.66, 349.23]),  # Courageous Bbmaj7 confession
        (17.0, 23.0, [130.81, 196.00, 261.63, 329.63, 392.00]),  # Emotional loving Dad hug Cadd9
        (23.0, 28.0, [174.61, 220.00, 261.63, 329.63, 523.25]),  # Triumphant warm Fmaj7 family finale
    ]

    for i in range(n):
        t = i / sr
        active = chords[-1][2]
        for s0, s1, notes in chords:
            if s0 <= t < s1:
                active = notes
                break

        pad = 0.0
        for idx, freq in enumerate(active[:4]):
            w = 0.13 if idx == 0 else 0.07
            pad += math.sin(2.0 * math.pi * freq * t) * w
            pad += math.sin(2.0 * math.pi * freq * 2.0 * t) * (w * 0.2)
        pad *= 0.72 + 0.28 * math.sin(2.0 * math.pi * 0.22 * t)

        step_dur = 0.45
        step_idx = int(t / step_dur)
        dt_note = t - step_idx * step_dur
        note_f = active[step_idx % len(active)] * (2.0 if (step_idx % 5 == 4) else 1.0)
        piano_env = math.exp(-dt_note * 5.2) * (0.24 if t >= 23.0 else 0.16)
        piano = (
            math.sin(2.0 * math.pi * note_f * t)
            + 0.35 * math.sin(2.0 * math.pi * note_f * 2.0 * t) * math.exp(-dt_note * 8.0)
        ) * piano_env

        # Crisp Ceramic Vase Shatter SFX synced EXACTLY to Shot 3 impact (t = 4.20s)!
        shatter = 0.0
        dt_sh = t - IMPACT_T
        if 0.0 <= dt_sh < 1.2:
            noise_burst = (rng.random() * 2.0 - 1.0) * math.exp(-dt_sh * 13.5) * 0.68
            tinkle = (
                math.sin(2.0 * math.pi * 2420.0 * dt_sh) * math.exp(-dt_sh * 11.5) * 0.22
                + math.sin(2.0 * math.pi * 3680.0 * dt_sh) * math.exp(-dt_sh * 9.0) * 0.18
                + math.sin(2.0 * math.pi * 4910.0 * dt_sh) * math.exp(-dt_sh * 10.5) * 0.14
            )
            for bt, bf in [(0.26, 3150.0), (0.49, 4120.0), (0.72, 2890.0)]:
                if dt_sh >= bt:
                    d2 = dt_sh - bt
                    tinkle += math.sin(2.0 * math.pi * bf * d2) * math.exp(-d2 * 18.0) * 0.16
            shatter = noise_burst + tinkle

        # Warm harp chime swell right at 'الصدق بينجّي' finale title (t = 23.25s)
        chime = 0.0
        dt_c = t - 23.25
        if 0.0 <= dt_c < 3.5:
            for k, cf in enumerate([523.25, 659.25, 783.99, 1046.50]):
                dc = dt_c - k * 0.11
                if dc >= 0.0:
                    chime += math.sin(2.0 * math.pi * cf * dc) * math.exp(-dc * 2.4) * 0.12

        env = min(1.0, t / 0.45) * min(1.0, max(0.0, (duration - t) / 2.2))
        sample = math.tanh((pad + piano + shatter + chime) * env * 0.85)
        frames += struct.pack("<h", int(max(-1.0, min(1.0, sample)) * 32767))

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def render_act_worker(args: tuple[int, int]) -> str:
    act_idx, port = args
    start_sec = act_idx * ACT_LEN
    frame_count = int(ACT_LEN * FPS)
    seg_path = RENDERS_DIR / f"pixar_alsidq_act_{act_idx}.mp4"

    ff_proc = subprocess.Popen(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "20",
            "-maxrate",
            "3200k",
            "-bufsize",
            "6400k",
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
        page.goto(f"http://127.0.0.1:{port}/server/webgl3d/pixar_cinema_engine.html", wait_until="domcontentloaded", timeout=90000)
        page.wait_for_function("window.__READY === true", timeout=90000)

        for i in range(frame_count):
            t = start_sec + i / FPS
            page.evaluate(f"window.renderAt({t:.5f})")
            png_bytes = page.screenshot(type="png")
            assert ff_proc.stdin is not None
            ff_proc.stdin.write(png_bytes)

        browser.close()

    assert ff_proc.stdin is not None
    ff_proc.stdin.close()
    ret = ff_proc.wait()
    if ret != 0:
        raise RuntimeError(f"Pixar Act {act_idx} FFmpeg failed: {ret}")
    print(f"   Pixar 3D CGI Act {act_idx + 1}/4 rendered ({frame_count} frames @ 1280x720)", flush=True)
    return str(seg_path)


def main() -> None:
    out_mp4 = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RENDERS_DIR / "AL_SIDQ_PIXAR_3D_Movie.mp4"
    voice_wav = RENDERS_DIR / "alsidq_narration_ar.wav"
    score_wav = RENDERS_DIR / "pixar_alsidq_score.wav"
    mixed_wav = RENDERS_DIR / "pixar_alsidq_audio_master.wav"
    concat_txt = RENDERS_DIR / "pixar_alsidq_concat.txt"

    prepare_pixar_assets_and_depth_maps()
    httpd, port = start_static_server()

    try:
        if "--preview-only" in sys.argv:
            preview_dir = pathlib.Path("/tmp/pixar_preview")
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
                page.goto(f"http://127.0.0.1:{port}/server/webgl3d/pixar_cinema_engine.html", wait_until="domcontentloaded", timeout=90000)
                page.wait_for_function("window.__READY === true", timeout=90000)
                for idx, ts in enumerate([4.45, 11.8, 21.2, 25.5], 1):
                    page.evaluate(f"window.renderAt({ts})")
                    page.screenshot(path=str(preview_dir / f"p{idx}.png"))
                    print(f"Pixar Preview {idx} (t={ts}s) -> /tmp/pixar_preview/p{idx}.png", flush=True)
                browser.close()
            return

        print("1) Synthesizing Pixar acoustic score + synced ceramic shatter SFX & mixing Arabic voiceover...", flush=True)
        generate_pixar_score_with_impact(score_wav, DURATION)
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
                    "[1:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.35:stop_threshold=-40dB,atempo=1.22,volume=1.68,adelay=350|350[vo];"
                    "[0:a]volume=0.42[sc];"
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

        print("2) Rendering all 4 Pixar 3D CGI Depth-Parallax acts in parallel (672 HD frames @ 24fps)...", flush=True)
        with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
            seg_paths = list(ex.map(render_act_worker, [(0, port), (1, port), (2, port), (3, port)]))

        concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_paths))

        print("3) Mastering final 1280x720 24fps H.264 + AAC Pixar 3D Movie...", flush=True)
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

        print(f"DONE! Pixar 3D CGI Arabic Movie saved at: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
