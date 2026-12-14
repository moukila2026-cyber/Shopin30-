"""Voix off du spot bottes (30 s) -> video-assets/build/promo_boots.wav + cues.json

Même chaîne que les autres spots (silences resserrés à 0,10 s, réplique posée sur
son plan, lit musical baissé sous la voix) mais avec un lit plus feutré et des
impacts calés sur les 6 plans du film « collection ».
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

from make_audio import SR, music                    # noqa: E402
from promo_audio import impact, whoosh, ding, riser, add, write   # noqa: E402

VO = os.path.join(HERE, "assets", "vo-boots")
DUR = 30.0

LINES = [
    ("01", 0.70, "Il y a des pièces qu'on ne porte pas. On les collectionne."),
    ("02", 4.60, "Treize coloris. Une seule silhouette."),
    ("03", 10.30, "Daim, coutures apparentes, semelle crantée."),
    ("04", 15.40, "Un mur de couleurs, rien que pour vous."),
    ("05", 20.40, "Chaque détail compte."),
    ("06", 24.90, "Quarante-cinq mille francs. Perokado, Daloa."),
]


def load(name):
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    raw = subprocess.run([ff, "-v", "error", "-i", os.path.join(VO, name + ".mp3"),
                          "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype="<f4").astype(np.float32)


def clean(x, thr=.012, keep=.10):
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


def bed(music_gain=.105):
    """Lit musical feutré + sound design 30 s."""
    n = int((DUR + .5) * SR)
    buf = np.zeros((n, 2), dtype=np.float32)
    m = music(DUR + .4)
    m = m / (float(np.sqrt(np.mean(m ** 2))) or 1.0) * music_gain
    fi = int(.8 * SR)                       # entrée lente, très cinéma
    m[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(2.0 * SR)
    m[-fo:] *= np.linspace(1, 0, fo)[:, None]
    buf[:min(len(m), n)] += m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0)))

    for at, g in [(1.05, .34), (4.20, .28), (10.00, .36), (15.00, .30), (20.00, .30),
                  (24.50, .52), (28.60, .40)]:
        add(buf, impact(.9, 90, 34, 5), at, g)
    for at in [3.94, 9.72, 14.72, 19.72, 24.22]:
        add(buf, whoosh(), at, .22, pan=-.25 if int(at) % 2 else .25)
    add(buf, ding(1568), 24.55, .16)
    add(buf, ding(2093), 24.68, .11)
    add(buf, riser(1.6), 28.6, .22)
    return buf


def build(out_name="promo_boots.wav", cues_name="cues.json"):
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

    out = write(mix, out_name, peak=.95)

    cues = [{"start": round(c["start"], 2), "end": round(c["end"] + .18, 2), "text": c["text"]}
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
