#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Rendu frame par frame de la vidéo full motion PEROKADO."""
import os, sys, json, subprocess, time
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
import core
import scenes as S
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BUILD = os.path.join(ROOT, "build")
OUT = os.path.abspath(os.path.join(ROOT, "..", "video-perokado"))
os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
GAP = 1.2

SECTIONS = [
    [(S.s01, 3.2), (S.s02, 9.7), (S.s03, 8.1), (S.s04, 6.8)],
    [(S.s05, 3.6), (S.s06, 5.6), (S.s07, 8.5), (S.s08, 8.0), (S.s09, 10.4), (S.s10, 9.1), (S.s11, 10.7)],
    [(S.s12, 5.0), (S.s13, 3.4), (S.s14, 9.8), (S.s15, 10.4), (S.s16, 4.4), (S.s17, 13.1), (S.s18, 9.2), (S.s19, 9.1)],
    [(S.s20, 8.5), (S.s21, 6.7), (S.s22, 7.8)],
]

LIGHT = {S.s09, S.s20, S.s21}
AMBER_BG = {S.s21}


def build_timeline():
    meta = json.load(open(os.path.join(BUILD, "audio.json")))
    marks = meta["marks"]
    total = meta["duration"]
    out = []
    for i, (group, (a, b)) in enumerate(zip(SECTIONS, marks)):
        start = 0.0 if i == 0 else a - GAP / 2
        end = total if i == len(marks) - 1 else b + GAP / 2
        span = end - start
        wsum = sum(w for _, w in group)
        t = start
        for fn, w in group:
            dur = span * w / wsum
            bg = "amber" if fn in AMBER_BG else ("cream" if fn in LIGHT else "navy")
            out.append({"fn": fn, "start": round(t, 4), "dur": round(dur, 4), "bg": bg,
                        "name": fn.__name__})
            t += dur
        out[-1]["dur"] = round(end - out[-1]["start"], 4)
    # arrondis : on recolle
    for i in range(len(out) - 1):
        out[i]["dur"] = round(out[i + 1]["start"] - out[i]["start"], 4)
    out[-1]["dur"] = round(total - out[-1]["start"], 4)
    return out, total


def get_bg(kind):
    if kind == "cream":
        return core.bg_cream()
    if kind == "amber":
        return core.bg_amber()
    return core.bg_navy()


def wipe(img, d, t, idx, kind):
    """ligne de balayage au debut de chaque plan"""
    if idx == 0 or t > 0.20:
        return
    p = eio(t / 0.20)
    panel = (247, 244, 239) if kind == "cream" else ((255, 153, 0) if kind == "amber" else (11, 18, 28))
    if idx % 2 == 0:
        x = -W * p
    else:
        x = W * p
    d.rectangle([x, 0, x + W, H], fill=panel)
    edge = x + W if idx % 2 == 0 else x
    d.rectangle([edge - 5, 0, edge + 5, H], fill=AMBER)


def draw_hud(img, d, t, total, light):
    if os.environ.get("NOHUD"):
        return
    fg = (20, 30, 45) if light else (255, 255, 255)
    a = .45 if light else .30
    T(d, (80, 1810), "PEROKADO · DALOA", F(20, "SemiBold"), A(fg, a, (247, 244, 239) if light else NAVY))
    T(d, (W - 80, 1810), "perokado.com", F(20, "SemiBold"),
      A(fg, a, (247, 244, 239) if light else NAVY), anchor="ra")
    y = 1862
    d.rectangle([80, y, W - 80, y + 5], fill=(210, 202, 190) if light else (34, 46, 62))
    d.rectangle([80, y, 80 + (W - 160) * clamp(t / total), y + 5], fill=AMBER)


def render_previews(times, outdir="/tmp/motion"):
    os.makedirs(outdir, exist_ok=True)
    tl, total = build_timeline()
    for tt in times:
        sc = next(s for s in tl if s["start"] <= tt < s["start"] + s["dur"])
        img = get_bg(sc["bg"]).copy()
        d = ImageDraw.Draw(img)
        local = tt - sc["start"]
        sc["fn"](img, d, local, sc["dur"])
        draw_hud(img, d, tt, total, sc["bg"] != "navy")
        img.save(os.path.join(outdir, f"f_{tt:06.2f}.png"))
        print("preview", tt, sc["name"])


def render_video(start=0.0, end=None, out=None, fps=FPS, quiet=False):
    tl, total = build_timeline()
    end = total if end is None else end
    f0, f1 = int(round(start * fps)), int(round(end * fps))
    out = out or os.path.join(OUT, "PEROKADO-3min-FULLMOTION-1080x1920.mp4")
    cmd = [FF, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
           "-i", os.path.join(BUILD, "mix.wav"),
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
           "-shortest", "-movflags", "+faststart", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    t0 = time.time()
    idx = 0
    for f in range(f0, f1):
        t = f / fps
        while idx + 1 < len(tl) and t >= tl[idx]["start"] + tl[idx]["dur"] - 1e-9:
            idx += 1
        sc = tl[idx]
        img = get_bg(sc["bg"]).copy()
        d = ImageDraw.Draw(img)
        local = t - sc["start"]
        sc["fn"](img, d, local, sc["dur"])
        wipe(img, d, local, idx, sc["bg"])
        draw_hud(img, d, t, total, sc["bg"] != "navy")
        if t < 0.5:
            img = Image.blend(Image.new("RGB", (W, H), (0, 0, 0)), img, t / 0.5)
        if t > total - 0.8:
            k = clamp((t - (total - 0.8)) / 0.8)
            img = Image.blend(img, Image.new("RGB", (W, H), (0, 0, 0)), k)
        try:
            proc.stdin.write(img.tobytes())
        except BrokenPipeError:
            break
        if not quiet and f % 150 == 0:
            el = time.time() - t0
            print(f"frame {f}/{f1}  {el:.0f}s", flush=True)
    proc.stdin.close()
    err = proc.stderr.read().decode()
    rc = proc.wait()
    if rc != 0:
        print(err[-2000:])
        raise SystemExit(1)
    print("done", out, round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "preview":
        times = [float(x) for x in args[1:]] or [2, 8, 16, 26, 34, 40, 50, 60, 70, 80, 92, 100, 112, 120, 130, 140, 150, 158, 165, 171]
        render_previews(times)
    elif args and args[0] == "partial":
        render_video(float(args[1]), float(args[2]), out=args[3])
    else:
        render_video()
