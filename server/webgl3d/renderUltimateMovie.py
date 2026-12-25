import concurrent.futures
import http.server
import math
import pathlib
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
DURATION = 16.0


def start_static_server() -> tuple[socketserver.TCPServer, int]:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, format, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def generate_synced_ultimate_score(path: pathlib.Path, duration: float = 16.0, sr: int = 44100) -> None:
    """Synthesizes an epic trailer score with a rising tension whoosh into 12.00s
    and a massive Hans-Zimmer-style sub-bass BRAAM peaking EXACTLY on the HORIZON ZERO title slam."""
    n = int(duration * sr)
    frames = bytearray()
    cut_times = [0.02, 4.0, 8.0, 12.0]

    for i in range(n):
        t = i / sr
        # Warm cinema sub-bass brass bed
        swell = 0.62 + 0.38 * math.sin(2.0 * math.pi * 0.25 * t)
        sub = math.sin(2.0 * math.pi * 55.0 * t) * 0.36
        fifth = math.sin(2.0 * math.pi * 82.41 * t) * 0.22
        octv = math.sin(2.0 * math.pi * 110.0 * t) * 0.15
        # Tension orchestral string shimmer
        strings = (
            math.sin(2.0 * math.pi * 220.0 * t) * 0.06
            + math.sin(2.0 * math.pi * 261.63 * t) * 0.055
            + math.sin(2.0 * math.pi * 329.63 * t) * 0.045
        ) * (0.45 + 0.55 * math.sin(2.0 * math.pi * 0.18 * t))

        # High-energy chase/storm ostinato pulse (4s - 11.5s)
        pulse = 0.0
        if 4.0 <= t < 11.4:
            beat = (t * 2.5) % 1.0
            pulse = (
                math.sin(2.0 * math.pi * 73.42 * t) * 0.26
                + math.sin(2.0 * math.pi * 146.83 * t) * 0.12
            ) * math.exp(-beat * 6.0)

        # Rising tension riser sweeping cleanly from 10.6s -> 11.98s right into the title impact!
        riser = 0.0
        if 10.6 <= t < 12.0:
            rp = (t - 10.6) / 1.4
            rfreq = 120.0 + rp * rp * 680.0
            riser = math.sin(2.0 * math.pi * rfreq * t) * (rp * rp) * 0.32

        # Booming taiko cinema impacts on cuts (extra massive at 12.00s!)
        impact = 0.0
        for ct in cut_times:
            dt = t - ct
            if 0.0 <= dt < 2.2:
                weight = 1.05 if ct == 12.0 else 0.62
                pitch = 108.0 * math.exp(-dt * 4.5) + 32.0
                impact += math.sin(2.0 * math.pi * pitch * dt) * math.exp(-dt * 2.2) * weight

        # Massive exact-12.00s HORIZON ZERO brassy BRAAM crescendo
        finale = 0.0
        if t >= 12.0:
            ft = t - 12.0
            fenv = min(1.0, ft / 0.12) * max(0.0, (4.0 - ft) / 1.15)
            # Rich harmonic brass stack (A1 + E2 + A2 + C#3 + E3)
            finale = (
                math.sin(2.0 * math.pi * 55.0 * t) * 0.42
                + math.sin(2.0 * math.pi * 82.41 * t) * 0.26
                + math.sin(2.0 * math.pi * 110.0 * t) * 0.24
                + math.sin(2.0 * math.pi * 164.81 * t) * 0.16
                + math.sin(2.0 * math.pi * 220.0 * t) * 0.10
            ) * fenv

        env = min(1.0, t / 0.3) * min(1.0, max(0.0, (duration - t) / 0.85))
        sample = math.tanh(((sub + fifth + octv) * swell + strings + pulse + riser + impact + finale) * env * 0.78)
        frames += struct.pack("<h", int(max(-1.0, min(1.0, sample)) * 32767))

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def render_act_worker(args: tuple[int, int]) -> str:
    act_idx, port = args
    start_sec = act_idx * 4.0
    frame_count = int(4.0 * FPS)
    seg_path = RENDERS_DIR / f"ult_act_{act_idx}.mp4"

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
            "2600k",
            "-bufsize",
            "5200k",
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
        page.goto(f"http://127.0.0.1:{port}/server/webgl3d/cinema_ultimate.html", wait_until="networkidle")
        page.wait_for_function("window.__READY === true")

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
        raise RuntimeError(f"Ultimate Act {act_idx} FFmpeg failed: {ret}")
    print(f"   Ultimate Act {act_idx + 1}/4 rendered ({frame_count} frames @ 1280x720)", flush=True)
    return str(seg_path)


def main() -> None:
    out_mp4 = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RENDERS_DIR / "HORIZON_ZERO_ULTIMATE_3D.mp4"
    voice_wav = RENDERS_DIR / "movie_narration_charon.wav"
    score_wav = RENDERS_DIR / "ult_score.wav"
    mixed_wav = RENDERS_DIR / "ult_audio_master.wav"
    concat_txt = RENDERS_DIR / "ult_concat.txt"

    httpd, port = start_static_server()

    try:
        if "--preview-only" in sys.argv:
            preview_dir = pathlib.Path("/tmp/ult_preview")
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
                page.goto(f"http://127.0.0.1:{port}/server/webgl3d/cinema_ultimate.html", wait_until="networkidle")
                page.wait_for_function("window.__READY === true")
                for idx, ts in enumerate([1.8, 5.8, 9.8, 13.5], 1):
                    page.evaluate(f"window.renderAt({ts})")
                    page.screenshot(path=str(preview_dir / f"ult_act{idx}.png"))
                    print(f"Preview Act {idx} saved -> /tmp/ult_preview/ult_act{idx}.png", flush=True)
                browser.close()
            return

        print("1) Synthesizing exact-12.0s synced BRAAM score & mixing real Charon voiceover...", flush=True)
        generate_synced_ultimate_score(score_wav, DURATION)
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
                    "[1:a]silenceremove=start_periods=1:start_threshold=-42dB:stop_periods=-1:stop_duration=0.35:stop_threshold=-42dB,atempo=1.22,volume=1.55,adelay=300|300[vo];"
                    "[0:a]volume=0.45[sc];"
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

        print("2) Rendering all 4 Ultimate Three.js PBR + Bloom acts in parallel (384 HD frames)...", flush=True)
        with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
            seg_paths = list(ex.map(render_act_worker, [(0, port), (1, port), (2, port), (3, port)]))

        concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_paths))

        print("3) Mastering final 1280x720 24fps H.264 + AAC CinemaScope Ultimate MP4...", flush=True)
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

        print(f"DONE! Ultimate 3D Movie saved at: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
