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
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/home/antigravity/kinoforge-studio")
RENDERS_DIR = ROOT / "server" / "renders"
RENDERS_DIR.mkdir(parents=True, exist_ok=True)

WIDTH = 1280
HEIGHT = 720
FPS = 24
DURATION = 28.0
ACT_LEN = 7.0
SHATTER_T = 3.55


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


def generate_pixar_story_score(path: pathlib.Path, duration: float = 28.0, sr: int = 44100) -> None:
    """Synthesizes a warm emotional Pixar-style acoustic piano/harp/strings score
    plus a crisp ceramic-shatter SFX synced EXACTLY at t=3.55s and warm golden finale chords."""
    n = int(duration * sr)
    frames = bytearray()
    rng = random.Random(42)

    # Emotional chord progression across the 4 story acts (Warm F major -> D minor tension -> Bb/C resolution -> Warm Fmaj9 finale)
    # Frequencies in Hz
    chords = [
        (0.0, 3.55, [174.61, 220.00, 261.63, 349.23, 440.00]),   # Playful bright F major
        (3.55, 7.0, [146.83, 174.61, 220.00, 293.66, 329.63]),   # Shocked D minor 9
        (7.0, 14.0, [146.83, 174.61, 220.00, 261.63, 349.23]),   # Gentle reflective Dm7 -> reassurance
        (14.0, 18.0, [116.54, 174.61, 220.00, 293.66, 349.23]),  # Courageous Bbmaj7 swelling
        (18.0, 21.0, [130.81, 196.00, 261.63, 329.63, 392.00]),  # Loving Dad hug Cadd9
        (21.0, 28.0, [174.61, 220.00, 261.63, 329.63, 523.25]),  # Heartwarming triumphant Fmaj7 finale!
    ]

    # Gentle piano arpeggio pattern
    for i in range(n):
        t = i / sr
        active = chords[-1][2]
        for s0, s1, notes in chords:
            if s0 <= t < s1:
                active = notes
                break

        # Warm orchestral strings pad
        pad = 0.0
        for idx, freq in enumerate(active[:4]):
            weight = 0.14 if idx == 0 else 0.075
            pad += math.sin(2.0 * math.pi * freq * t) * weight
            pad += math.sin(2.0 * math.pi * freq * 2.0 * t) * (weight * 0.22)
        pad *= 0.72 + 0.28 * math.sin(2.0 * math.pi * 0.22 * t)

        # Delicate Pixar music-box / piano arpeggio notes every 0.45s
        step_dur = 0.45
        step_idx = int(t / step_dur)
        dt_note = t - step_idx * step_dur
        note_f = active[step_idx % len(active)] * (2.0 if (step_idx % 5 == 4) else 1.0)
        piano_env = math.exp(-dt_note * 5.2) * (0.24 if t >= 21.0 else 0.17)
        piano = (
            math.sin(2.0 * math.pi * note_f * t)
            + 0.35 * math.sin(2.0 * math.pi * note_f * 2.0 * t) * math.exp(-dt_note * 8.0)
        ) * piano_env

        # Real Ceramic Vase Shatter SFX synced EXACTLY at t = 3.55s!
        shatter = 0.0
        dt_sh = t - SHATTER_T
        if 0.0 <= dt_sh < 1.15:
            # Sharp burst + tinkling high-frequency ceramic shard rings
            noise_burst = (rng.random() * 2.0 - 1.0) * math.exp(-dt_sh * 14.0) * 0.65
            tinkle = (
                math.sin(2.0 * math.pi * 2420.0 * dt_sh) * math.exp(-dt_sh * 12.0) * 0.22
                + math.sin(2.0 * math.pi * 3680.0 * dt_sh) * math.exp(-dt_sh * 9.5) * 0.18
                + math.sin(2.0 * math.pi * 4910.0 * dt_sh) * math.exp(-dt_sh * 11.0) * 0.14
            )
            # Secondary ceramic shard bounces at +0.28s and +0.52s
            for bt, bf in [(0.28, 3150.0), (0.52, 4120.0), (0.71, 2890.0)]:
                if dt_sh >= bt:
                    d2 = dt_sh - bt
                    tinkle += math.sin(2.0 * math.pi * bf * d2) * math.exp(-d2 * 18.0) * 0.15
            shatter = noise_burst + tinkle

        # Gentle warm harp chime swell at Act IV title reveal (t = 21.4s)
        chime = 0.0
        dt_c = t - 21.4
        if 0.0 <= dt_c < 3.5:
            for k, cf in enumerate([523.25, 659.25, 783.99, 1046.50]):
                dc = dt_c - k * 0.11
                if dc >= 0.0:
                    chime += math.sin(2.0 * math.pi * cf * dc) * math.exp(-dc * 2.4) * 0.11

        env = min(1.0, t / 0.45) * min(1.0, max(0.0, (duration - t) / 1.1))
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
    seg_path = RENDERS_DIR / f"alsidq_act_{act_idx}.mp4"
    if seg_path.exists() and seg_path.stat().st_size > 120_000:
        print(f"   Story Act {act_idx + 1}/4 reused from completed render ({seg_path.stat().st_size / 1024:.0f} KB)", flush=True)
        return str(seg_path)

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
            "21",
            "-maxrate",
            "2400k",
            "-bufsize",
            "4800k",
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
        page.goto(f"http://127.0.0.1:{port}/server/webgl3d/story_alsidq.html", wait_until="domcontentloaded", timeout=90000)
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
        raise RuntimeError(f"Alsidq Act {act_idx} FFmpeg failed: {ret}")
    print(f"   Story Act {act_idx + 1}/4 rendered ({frame_count} frames @ 1280x720)", flush=True)
    return str(seg_path)


def main() -> None:
    out_mp4 = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RENDERS_DIR / "AL_SIDQ_YUNAJJI_3D_Movie.mp4"
    voice_wav = RENDERS_DIR / "alsidq_narration_ar.wav"
    score_wav = RENDERS_DIR / "alsidq_score.wav"
    mixed_wav = RENDERS_DIR / "alsidq_audio_master.wav"
    concat_txt = RENDERS_DIR / "alsidq_concat.txt"

    httpd, port = start_static_server()
    try:
        if "--preview-only" in sys.argv:
            preview_dir = pathlib.Path("/tmp/alsidq_preview")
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
                page.goto(f"http://127.0.0.1:{port}/server/webgl3d/story_alsidq.html", wait_until="networkidle")
                page.wait_for_function("window.__READY === true")
                for idx, ts in enumerate([3.95, 9.8, 18.8, 24.5], 1):
                    page.evaluate(f"window.renderAt({ts})")
                    page.screenshot(path=str(preview_dir / f"act{idx}.png"))
                    print(f"Preview Act {idx} (t={ts}s) -> /tmp/alsidq_preview/act{idx}.png", flush=True)
                browser.close()
            return

        print("1) Synthesizing Pixar acoustic score + synced ceramic shatter SFX & mixing Arabic voiceover...", flush=True)
        generate_pixar_story_score(score_wav, DURATION)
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
                    "[1:a]silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.35:stop_threshold=-40dB,atempo=1.22,volume=1.65,adelay=350|350[vo];"
                    "[0:a]volume=0.52[sc];"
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

        print("2) Rendering all 4 Pixar-style 3D acts in parallel (672 HD frames @ 24fps)...", flush=True)
        with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
            seg_paths = list(ex.map(render_act_worker, [(0, port), (1, port), (2, port), (3, port)]))

        concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_paths))

        print("3) Mastering final 1280x720 24fps H.264 + AAC MP4...", flush=True)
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

        print(f"DONE! Arabic 3D Story Movie saved at: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
