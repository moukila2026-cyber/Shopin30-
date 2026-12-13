import os, sys, wave
import numpy as np
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, BASE)
from make_audio import music, SR

DUR = 30.0

def add(buf, sig, at, gain=1.0, pan=0.0):
    n = len(buf)
    i = int(at * SR)
    if i >= n: return
    s = sig[: n - i] * gain
    l = (1 - max(0, pan)) ** .5
    r = (1 + min(0, pan)) ** .5
    buf[i:i + len(s), 0] += s * l
    buf[i:i + len(s), 1] += s * r

def impact(dur=.7, f0=95, f1=36, k=7.0):
    t = np.arange(int(dur * SR)) / SR
    f = np.geomspace(f0, f1, len(t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * k)
    m = int(.012 * SR)
    s[:m] += np.random.randn(m) * .35
    return s.astype(np.float32)

def whoosh(dur=.34):
    m = int(dur * SR)
    x = np.random.randn(m).astype(np.float32)
    k = np.ones(48, dtype=np.float32) / 48
    x = np.convolve(x, k, 'same')
    e = (np.linspace(0, 1, m) ** 2.2) * (np.linspace(1, 0, m) ** .35)
    return (x * e * 2.2).astype(np.float32)

def ding(f=1568.0, dur=.55):
    t = np.arange(int(dur * SR)) / SR
    s = (np.sin(2*np.pi*f*t) * .6 + np.sin(2*np.pi*f*1.5*t) * .25) * np.exp(-t * 6)
    return s.astype(np.float32)

def riser(dur=1.3):
    m = int(dur * SR)
    x = np.random.randn(m).astype(np.float32)
    k = np.ones(24, dtype=np.float32) / 24
    x = np.convolve(x, k, 'same')
    e = np.linspace(0, 1, m) ** 2.6
    f = np.geomspace(180, 900, m)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * .22
    return ((x * .7 + tone) * e).astype(np.float32)

def build_bed(music_gain=0.052, sfx_gain=1.0):
    """Musique + sound design seuls (sans voix), 30 s stéréo."""
    n = int((DUR + .5) * SR)
    buf = np.zeros((n, 2), dtype=np.float32)

    m = music(DUR + .4)
    rms = float(np.sqrt(np.mean(m ** 2))) or 1.0
    m = m / rms * music_gain
    fi = int(.35 * SR)
    m[:fi] *= np.linspace(0, 1, fi)[:, None]
    fo = int(1.4 * SR)
    m[-fo:] *= np.linspace(1, 0, fo)[:, None]
    buf[:min(len(m), n)] += (m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0))))

    # impacts aux changements de plan
    for at, g in [(0.42, .55), (3.0, .30), (6.4, .30), (10.2, .28), (13.2, .34),
                  (16.8, .30), (20.0, .34), (23.2, .50), (26.8, .42)]:
        add(buf, impact(), at, g * sfx_gain)
    # whooshs juste avant
    for at in [2.72, 6.12, 9.92, 12.92, 16.52, 19.72, 22.92, 26.52]:
        add(buf, whoosh(), at, .30 * sfx_gain, pan=-.3 if int(at) % 2 else .3)
    # prix + CTA
    add(buf, ding(1568), 13.2, .20)
    add(buf, ding(2093), 13.32, .14)
    add(buf, riser(1.25), 21.95, .30)
    add(buf, impact(.9, 110, 34, 5), 23.2, .50)
    return buf


def write(buf, name='promo_airmax.wav', peak=.92):
    mix = np.clip(buf, -1, 1)
    pk = float(np.max(np.abs(mix))) or 1.0
    mix = mix / pk * peak
    pcm = (mix * 32767).astype('<i2')
    out = os.path.join(BASE, 'build', name)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return out


if __name__ == '__main__':
    out = write(build_bed())
    print('ok', out, round(os.path.getsize(out) / 4 / SR, 2), 's')
