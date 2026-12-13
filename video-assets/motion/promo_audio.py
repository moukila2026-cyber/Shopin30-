import os, sys, wave
import numpy as np
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, BASE)
from make_audio import music, SR

DUR = 30.0
n = int((DUR + .5) * SR)
buf = np.zeros((n, 2), dtype=np.float32)

def add(sig, at, gain=1.0, pan=0.0):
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

# musique
m = music(DUR + .4)
rms = float(np.sqrt(np.mean(m ** 2))) or 1.0
m = m / rms * 0.085
fi = int(.35 * SR)
m[:fi] *= np.linspace(0, 1, fi)[:, None]
fo = int(1.4 * SR)
m[-fo:] *= np.linspace(1, 0, fo)[:, None]
buf[:len(m)] += m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0)))

# impacts aux changements de plan
for at, g in [(0.42, .55), (3.0, .30), (6.4, .30), (10.2, .28), (13.2, .34),
              (16.8, .30), (20.0, .34), (23.2, .50), (26.8, .42)]:
    add(impact(), at, g)
# whooshs juste avant
for at in [2.72, 6.12, 9.92, 12.92, 16.52, 19.72, 22.92, 26.52]:
    add(whoosh(), at, .35, pan=-.3 if int(at) % 2 else .3)
# prix + CTA
add(ding(1568), 13.2, .22)
add(ding(2093), 13.32, .16)
add(riser(1.25), 21.95, .35)
add(impact(.9, 110, 34, 5), 23.2, .55)

mix = np.clip(buf, -1, 1)
peak = float(np.max(np.abs(mix))) or 1.0
mix = mix / peak * .92
pcm = (mix * 32767).astype('<i2')
out = os.path.join(BASE, 'build', 'promo_airmax.wav')
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('ok', out, round(len(pcm)/SR, 2), 's')
