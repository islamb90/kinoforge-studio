import concurrent.futures
import math
import pathlib
import struct
import subprocess
import sys
import wave
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/home/antigravity/kinoforge-studio")
HTML_PATH = ROOT / "server" / "webgl3d" / "cinema3d.html"
RENDERS_DIR = ROOT / "server" / "renders"
RENDERS_DIR.mkdir(parents=True, exist_ok=True)

RENDER_W = 960
RENDER_H = 540
OUT_W = 1280
OUT_H = 720
FPS = 24
DURATION = 16.0


def generate_trailer_score(path: pathlib.Path, duration: float = 16.0, sr: int = 44100) -> None:
    n = int(duration * sr)
    frames = bytearray()
    cut_times = [0.05, 4.0, 8.0, 12.0]

    for i in range(n):
        t = i / sr
        swell = 0.65 + 0.35 * math.sin(2.0 * math.pi * 0.25 * t)
        sub = math.sin(2.0 * math.pi * 55.0 * t) * 0.38
        fifth = math.sin(2.0 * math.pi * 82.41 * t) * 0.22
        octv = math.sin(2.0 * math.pi * 110.0 * t) * 0.14
        pad = (
            math.sin(2.0 * math.pi * 220.0 * t) * 0.06
            + math.sin(2.0 * math.pi * 261.63 * t) * 0.05
            + math.sin(2.0 * math.pi * 329.63 * t) * 0.04
        ) * (0.5 + 0.5 * math.sin(2.0 * math.pi * 0.125 * t))

        pulse = 0.0
        if 4.0 <= t < 12.0:
            beat = (t * 2.0) % 1.0
            pulse = math.sin(2.0 * math.pi * 73.42 * t) * math.exp(-beat * 6.5) * 0.28

        impact = 0.0
        for ct in cut_times:
            dt = t - ct
            if 0.0 <= dt < 1.8:
                pitch = 95.0 * math.exp(-dt * 4.2) + 34.0
                impact += math.sin(2.0 * math.pi * pitch * dt) * math.exp(-dt * 2.6) * 0.62

        finale = 0.0
        if t >= 12.0:
            ft = t - 12.0
            fenv = min(1.0, ft / 0.55) * max(0.0, (4.0 - ft) / 1.0)
            finale = (
                math.sin(2.0 * math.pi * 55.0 * t) * 0.34
                + math.sin(2.0 * math.pi * 110.0 * t) * 0.24
                + math.sin(2.0 * math.pi * 164.81 * t) * 0.14
            ) * fenv

        env = min(1.0, t / 0.35) * min(1.0, max(0.0, (duration - t) / 0.85))
        sample = math.tanh(((sub + fifth + octv) * swell + pad + pulse + impact + finale) * env * 0.72)
        frames += struct.pack("<h", int(max(-1.0, min(1.0, sample)) * 32767))

    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def render_act_worker(act_idx: int) -> str:
    start_sec = act_idx * 4.0
    frame_count = int(4.0 * FPS)
    seg_path = RENDERS_DIR / f"act3d_{act_idx}.mp4"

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
            "-vf",
            f"scale={OUT_W}:{OUT_H}:flags=lanczos",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "18",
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
        page = browser.new_page(viewport={"width": RENDER_W, "height": RENDER_H})
        page.goto(f"file://{HTML_PATH}")
        page.wait_for_function("typeof window.renderAt === 'function'")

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
        raise RuntimeError(f"Act {act_idx} FFmpeg failed: {ret}")
    print(f"   Act {act_idx + 1}/4 finished ({frame_count} frames)", flush=True)
    return str(seg_path)


def main() -> None:
    out_mp4 = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RENDERS_DIR / "horizon_zero_3d_movie.mp4"
    voice_wav = RENDERS_DIR / "movie_narration_charon.wav"
    score_wav = RENDERS_DIR / "movie_score_synth.wav"
    mixed_wav = RENDERS_DIR / "movie_audio_master.wav"
    concat_txt = RENDERS_DIR / "act3d_concat.txt"

    print("1) Synthesizing impact-synced trailer score & mixing real Gemini Charon voiceover...", flush=True)
    generate_trailer_score(score_wav, DURATION)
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
                "[1:a]silenceremove=start_periods=1:start_threshold=-42dB:stop_periods=-1:stop_duration=0.4:stop_threshold=-42dB,atempo=1.16,volume=1.45,adelay=350|350[vo];"
                "[0:a]volume=0.34[sc];"
                "[sc][vo]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[out]",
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

    print("2) Rendering all 4 3D WebGL acts in parallel (384 real 3D frames @ 24fps)...", flush=True)
    with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:
        seg_paths = list(ex.map(render_act_worker, [0, 1, 2, 3]))

    concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_paths))

    print("3) Mastering final 1280x720 2.39:1 CinemaScope 3D MP4 with audio...", flush=True)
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
            "192k",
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

    print(f"DONE! Master 3D Movie saved at: {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)


if __name__ == "__main__":
    main()
