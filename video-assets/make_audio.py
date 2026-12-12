#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Voix off + musique originale + mixage pour la video PEROKADO 3 min."""
import os, wave, subprocess, json
import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
VOICE = os.path.join(BASE, "voice")
BUILD = os.path.join(BASE, "build")
os.makedirs(BUILD, exist_ok=True)
SR = 44100

LEAD, GAP, TAIL = 2.5, 1.2, 3.0
FILES = ["voix-01-intro.mp3", "voix-02-acheter.mp3", "voix-03-vendre.mp3", "voix-04-cta.mp3"]


def ffmpeg():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def decode(path):
    """mp3 -> float32 mono 44.1k via ffmpeg"""
    p = subprocess.run([ffmpeg(), "-v", "error", "-i", path, "-f", "f32le", "-ac", "1",
                        "-ar", str(SR), "-"], capture_output=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode()[:500])
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def build_voice():
    parts, marks = [], []
    t = 0.0
    parts.append(np.zeros(int(LEAD * SR), dtype=np.float32))
    t = LEAD
    for i, f in enumerate(FILES):
        a = decode(os.path.join(VOICE, f))
        marks.append((t, t + len(a) / SR))
        parts.append(a)
        t += len(a) / SR
        if i < len(FILES) - 1:
            parts.append(np.zeros(int(GAP * SR), dtype=np.float32))
            t += GAP
    parts.append(np.zeros(int(TAIL * SR), dtype=np.float32))
    t += TAIL
    voice = np.concatenate(parts)
    np.save(os.path.join(BUILD, "voice.npy"), voice)
    json.dump({"total": t, "marks": marks}, open(os.path.join(BUILD, "voice.json"), "w"))
    print("voix:", round(t, 2), "s", [(round(a, 1), round(b, 1)) for a, b in marks])
    return voice, t, marks


# ------------------------------------------------------------------ musique
def note(freq, dur, amp=1.0, attack=0.01, decay=None, sr=SR):
    n = int(dur * sr)
    t = np.arange(n) / sr
    env = np.minimum(1, t / max(attack, 1e-4))
    if decay:
        env *= np.exp(-t / decay)
    return np.sin(2 * np.pi * freq * t) * env * amp


def pad_note(freq, dur, amp):
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 1.4) * np.minimum(1, (dur - t) / 1.8)
    env = np.clip(env, 0, 1) ** 1.5
    out = np.zeros(n)
    for det in (-0.0016, 0, 0.0016):
        out += np.sin(2 * np.pi * freq * (1 + det) * t)
    out += 0.35 * np.sin(2 * np.pi * freq * 2 * t)
    return out / 3.3 * env * amp


def music(total):
    n = int((total + 1) * SR)
    buf = np.zeros((n, 2), dtype=np.float32)

    def add(sig, start, gain=1.0, pan=0.0):
        i = int(start * SR)
        if i >= n:
            return
        s = sig[: n - i]
        l = gain * (1 - max(0, pan)) ** .5
        r = gain * (1 + min(0, pan)) ** .5
        buf[i:i + len(s), 0] += s * l
        buf[i:i + len(s), 1] += s * r

    # Fmaj7 - Cmaj7 - G6 - Am7 (frequences en Hz)
    chords = [
        ([174.61, 261.63, 329.63, 440.00], 87.31),   # Fmaj7
        ([130.81, 261.63, 329.63, 392.00], 65.41),   # Cmaj7
        ([196.00, 246.94, 293.66, 392.00], 98.00),   # G
        ([220.00, 261.63, 329.63, 392.00], 110.00),  # Am7
    ]
    bar = 60 / 96 * 4          # 4 temps a 96 bpm = 2.5 s
    cycle = bar * 2            # 5 s par accord
    t = 0.0
    ci = 0
    while t < total + 1:
        notes, root = chords[ci % 4]
        for k, fr in enumerate(notes):
            add(pad_note(fr, cycle + 1.6, 0.16), t + (k % 2) * 0.05, 1.0, pan=(-.25 + .17 * k))
        # basse
        for b in range(2):
            add(note(root, 1.1, 0.22, 0.02, 0.9), t + b * bar * .5 + .02)
        # arpege
        arp = [notes[0] * 2, notes[2] * 2, notes[1] * 2, notes[3] * 2,
               notes[2] * 2, notes[1] * 2, notes[3] * 2, notes[0] * 2]
        for s8 in range(8):
            fr = arp[s8 % len(arp)]
            add(note(fr, .42, 0.075, 0.004, 0.11), t + s8 * bar / 8 + .01,
                pan=-.35 if s8 % 2 == 0 else .35)
        t += cycle
        ci += 1

    # percussion discrete
    rng = np.random.default_rng(5)
    beat = 60 / 96
    nb = int(total / beat)
    for b in range(nb):
        tt = b * beat
        if b % 4 in (0, 2):
            k = note(55, .22, .5, .002, .07)
            k2 = note(110, .1, .12, .001, .03)
            k[:len(k2)] += k2
            add(k, tt, .35)
        # shaker sur les contretemps
        sh = rng.normal(0, 1, int(.05 * SR)).astype(np.float32)
        sh = np.diff(sh, prepend=0) * np.exp(-np.arange(len(sh)) / (0.012 * SR))
        add(sh, tt + beat / 2, .018, pan=.2)

    # nappes de transition (whoosh) aux changements de partie
    for at in (0.2, 30.2, 86.0, 150.2):
        d = 1.6
        w = rng.normal(0, 1, int(d * SR)).astype(np.float32)
        w = np.diff(w, prepend=0)
        envw = np.sin(np.linspace(0, np.pi, len(w))) ** 2
        add(w * envw, at, .10)
    return buf


def smooth(x, w):
    k = np.ones(w, dtype=np.float32) / w
    return np.convolve(x, k, mode="same")


def main():
    voice, total, marks = build_voice()

    # normalisation voix
    peak = float(np.max(np.abs(voice))) or 1.0
    v = voice / peak * 0.92

    m = music(total)
    # niveau musique : RMS cible
    rms = float(np.sqrt(np.mean(m ** 2))) or 1.0
    m = m / rms * 0.055

    # ducking sous la voix
    env = smooth(np.abs(v), int(SR * 0.25))
    env = np.clip(env / (np.max(env) or 1) * 2.4, 0, 1)
    duck = (1 - 0.55 * env)[:, None]
    m = m[: len(v)] * duck if len(m) >= len(v) else np.pad(m, ((0, len(v) - len(m)), (0, 0))) * duck

    # fondu musique
    fi = int(2 * SR)
    m[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(4 * SR)
    m[-fo:] *= np.linspace(1, 0, fo)[:, None]

    mix = np.stack([v, v], axis=1) * 0.98 + m * 0.9
    peak = float(np.max(np.abs(mix))) or 1.0
    if peak > 0.97:
        mix = mix / peak * 0.97
    pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")

    out = os.path.join(BUILD, "mix.wav")
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print("mix:", out, round(len(pcm) / SR, 2), "s")
    json.dump({"total": total, "marks": marks, "duration": len(pcm) / SR},
              open(os.path.join(BUILD, "audio.json"), "w"))
    # srt / timings utiles
    print("marks", marks)


if __name__ == "__main__":
    main()
