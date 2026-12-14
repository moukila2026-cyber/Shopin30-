"""Voix off du spot sac (20 s) -> video-assets/build/promo_sac.wav + cues.json

Même chaîne que promo_voice.py (silences resserrés à 0,10 s, réplique posée sur
son plan, lit musical baissé sous la voix) mais sur 20 s et avec les impacts
calés sur les 6 plans du spot sac.
"""
import os
import sys
import json
import wave
import subprocess

import numpy as np
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
sys.path.insert(0, BASE)
sys.path.insert(0, HERE)

from make_audio import SR, music          # noqa: E402
from promo_audio import impact, whoosh, ding, riser, add, write  # noqa: E402

VO = os.path.join(HERE, "assets", "vo-sac")
DUR = 20.0

# (fichier, ancre dans le spot, texte des sous-titres)
LINES = [
    ("01", 0.30, "Ce sac, on le remarque tout de suite."),
    ("02", 3.15, "Quatre boucles carrées, un cuir grainé bordeaux."),
    ("03", 6.80, "Anse solide, bandoulière incluse."),
    ("04", 9.90, "Il existe aussi en vert forêt et en noir."),
    ("05", 12.85, "Quinze mille francs. Livraison à Daloa : mille francs."),
    ("06", 16.45, "Perokado.com, on livre chez vous."),
]


def load(name):
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    raw = subprocess.run([ff, "-v", "error", "-i", os.path.join(VO, name + ".mp3"),
                          "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype="<f4").astype(np.float32)


def clean(x, thr=.012, keep=.10):
    """Coupe les silences de tête/queue et ramène les trous internes à `keep` s."""
    win = int(.01 * SR)
    env = np.convolve(np.abs(x), np.ones(win) / win, "same")
    on = env > thr
    segs, s = [], None
    for k, v in enumerate(on):
        if v and s is None:
            s = k
        elif not v and s is not None:
            segs.append((s, k))
            s = None
    if s is not None:
        segs.append((s, len(on)))
    if not segs:
        return x
    merged = []
    for a, b in segs:
        if merged and (a - merged[-1][1]) < .09 * SR:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    keep_s = int(keep * SR)
    out = [x[merged[0][0]:merged[0][1]]]
    for j in range(len(merged) - 1):
        a, b = merged[j][1], merged[j + 1][0]
        out.append(np.zeros(min(b - a, keep_s), dtype=np.float32))
        out.append(x[merged[j + 1][0]:merged[j + 1][1]])
    y = np.concatenate(out)
    f = int(.008 * SR)
    y[:f] *= np.linspace(0, 1, f)
    y[-f:] *= np.linspace(1, 0, f)
    return y


def rms(x):
    return float(np.sqrt(np.mean(x ** 2))) or 1e-6


def bed(music_gain=.085):
    """Musique + sound design 20 s, impacts sur les 6 plans du spot sac."""
    n = int((DUR + .5) * SR)
    buf = np.zeros((n, 2), dtype=np.float32)
    m = music(DUR + .4)
    m = m / (float(np.sqrt(np.mean(m ** 2))) or 1.0) * music_gain
    fi = int(.35 * SR)
    m[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(1.4 * SR)
    m[-fo:] *= np.linspace(1, 0, fo)[:, None]
    buf[:min(len(m), n)] += m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0)))

    for at, g in [(0.36, .50), (3.00, .30), (6.70, .30), (9.70, .30), (12.70, .40), (16.20, .46)]:
        add(buf, impact(), at, g)
    for at in [2.74, 6.44, 9.44, 12.44, 15.94]:
        add(buf, whoosh(), at, .28, pan=-.3 if int(at) % 2 else .3)
    add(buf, ding(1568), 12.72, .20)
    add(buf, ding(2093), 12.84, .14)
    add(buf, riser(1.15), 15.02, .28)
    add(buf, impact(.9, 110, 34, 5), 16.20, .44)
    return buf


def build(out_name="promo_sac.wav", cues_name="cues.json"):
    n = int((DUR + .5) * SR)
    clips = []
    for name, anchor, text in LINES:
        y = clean(load(name))
        clips.append({"name": name, "anchor": anchor, "text": text, "sig": y})
        print("  %s  %.2f s" % (name, len(y) / SR))

    ref = np.median([rms(c["sig"]) for c in clips])
    for c in clips:
        c["sig"] = c["sig"] / rms(c["sig"]) * ref

    t = 0.0
    for c in clips:
        c["start"] = max(c["anchor"], t + .08)
        c["end"] = c["start"] + len(c["sig"]) / SR
        t = c["end"]
    if clips[-1]["end"] > DUR - .1:
        raise SystemExit("VO trop longue : %.2f s" % clips[-1]["end"])

    mix = bed().copy()
    gain = .55
    for c in clips:
        i = int(c["start"] * SR)
        s = c["sig"] * gain
        L = min(len(s), n - i)
        mix[i:i + L, 0] += s[:L]
        mix[i:i + L, 1] += s[:L]

    # écrit dans video-assets/build
    out = write(mix, out_name, peak=.95)

    cues = [{"start": round(c["start"], 2), "end": round(c["end"] + .16, 2), "text": c["text"]}
            for c in clips]
    for k in range(len(cues) - 1):
        cues[k]["end"] = min(cues[k]["end"], cues[k + 1]["start"] - .02)
    with open(os.path.join(VO, cues_name), "w", encoding="utf-8") as f:
        json.dump(cues, f, ensure_ascii=False, indent=1)

    with wave.open(out) as w:
        print("mix", round(w.getnframes() / w.getframerate(), 2), "s")
    for c in cues:
        print("%5.2f -> %5.2f  %s" % (c["start"], c["end"], c["text"]))
    return cues


if __name__ == "__main__":
    build()
