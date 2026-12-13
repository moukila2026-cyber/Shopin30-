"""Voix off FR + lit musical -> video-assets/build/promo_airmax.wav
et sous-titres calés sur les clips -> video-assets/motion/assets/vo/cues.json

Les 10 répliques sont générées séparément (voix masculine FR, ton pub), puis :
- silences de tête/queue coupés, trous internes ramenés à 0,10 s (débit naturel) ;
- chaque réplique est posée sur son plan ;
- le lit musical est baissé sous la voix.

Usage : python3 video-assets/motion/promo_voice.py
"""
import os
import sys
import json
import subprocess

import numpy as np
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
sys.path.insert(0, BASE)
sys.path.insert(0, HERE)

import wave  # noqa: E402
from make_audio import SR  # noqa: E402
from promo_audio import build_bed, write, DUR  # noqa: E402

VO = os.path.join(HERE, 'assets', 'vo')
DUR = 30.0
n = int((DUR + .5) * SR)

# (fichier, ancre dans le spot, texte des sous-titres)
LINES = [
    ('01', 0.28, "Elle est là."),
    ('02', 1.55, "La Nike Air Max 95, neuve, dans son carton d'origine."),
    ('03', 6.55, "Bulles d'air visibles, daim et mesh : le classique Nike, prêt à porter."),
    ('04', 10.55, "Pointures 40 à 45."),
    ('06', 13.35, "Trente mille francs. Livraison à Daloa : mille francs."),
    ('07', 16.72, "Vous payez avec Wave, Orange Money, MTN, Moov ou Djamo."),
    ('08', 21.45, "Il en reste dix."),
    ('09', 23.30, "Scannez le code : la fiche s'ouvre."),
    ('10', 26.40, "Perokado.com. Commandez en ligne, on livre chez vous."),
]


def load(name):
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    raw = subprocess.run([ff, '-v', 'error', '-i', os.path.join(VO, name + '.mp3'),
                          '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').astype(np.float32)


def clean(x, thr=.012, keep=.10):
    """Coupe les silences de tete/queue et ramene les trous internes a `keep` s."""
    win = int(.01 * SR)
    env = np.convolve(np.abs(x), np.ones(win) / win, 'same')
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
    # micro-fondu pour eviter les clics
    f = int(.008 * SR)
    y[:f] *= np.linspace(0, 1, f)
    y[-f:] *= np.linspace(1, 0, f)
    return y


def rms(x):
    return float(np.sqrt(np.mean(x ** 2))) or 1e-6


def build(vo_dir=None, lines=None, out_name="promo_airmax.wav", cues_name="cues.json"):
    global VO
    VO = vo_dir or VO
    lines = lines or LINES
    n = int((DUR + .5) * SR)
    clips = []
    for name, anchor, text in lines:
        y = clean(load(name))
        clips.append({'name': name, 'anchor': anchor, 'text': text, 'sig': y})

    # niveau commun : la voix domine le lit musical
    ref = np.median([rms(c['sig']) for c in clips])
    for c in clips:
        c['sig'] = c['sig'] / rms(c['sig']) * ref

    # placement sans chevauchement
    t = 0.0
    for c in clips:
        c['start'] = max(c['anchor'], t + .08)
        c['end'] = c['start'] + len(c['sig']) / SR
        t = c['end']
    if clips[-1]['end'] > DUR - .1:
        raise SystemExit('VO trop longue : %.2f s' % clips[-1]['end'])

    bed = build_bed(music_gain=.085, sfx_gain=1.0)
    mix = bed.copy()
    gain = .55  # voix ~ -18 dBFS RMS
    for c in clips:
        i = int(c['start'] * SR)
        s = c['sig'] * gain
        L = min(len(s), n - i)
        mix[i:i + L, 0] += s[:L]
        mix[i:i + L, 1] += s[:L]

    out = write(mix, out_name, peak=.95)

    cues = [{'start': round(c['start'], 2), 'end': round(c['end'] + .16, 2), 'text': c['text']}
            for c in clips]
    for k in range(len(cues) - 1):                      # pas de chevauchement
        cues[k]['end'] = min(cues[k]['end'], cues[k + 1]['start'] - .02)
    with open(os.path.join(VO, cues_name), 'w', encoding='utf-8') as f:
        json.dump(cues, f, ensure_ascii=False, indent=1)

    with wave.open(out) as w:
        print('mix', round(w.getnframes() / w.getframerate(), 2), 's')
    for c in cues:
        print('%5.2f -> %5.2f  %s' % (c['start'], c['end'], c['text']))
    return cues


def main():
    return build()


if __name__ == '__main__':
    main()
