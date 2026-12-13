#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Assemble la video PEROKADO : timeline, rendu des plans, encodage, 16:9, SRT."""
import os, json, math, subprocess, sys
import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(BASE, "build")
OUT = os.path.join(BASE, "..", "video-perokado")
os.makedirs(OUT, exist_ok=True)
FPS = 30
W, H = 1080, 1920
GAP = 1.2

import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()

# ---------------------------------------------------------------- narration -> scenes
# (scene, poids = nombre de caracteres de la phrase correspondante)
GROUPS = [
    [(1, 61), (2, 162), (3, 145), (4, 110)],
    [(5, 28), (6, 127), (7, 139), (8, 145), (9, 187), (10, 158), (11, 166)],
    [(12, 78), (13, 55), (14, 176), (15, 200), (16, 80), (17, 235), (18, 163), (19, 158)],
    [(20, 153), (21, 113), (22, 85)],
]

TEXTS = {
    1: ("La boutique en ligne de Daloa", "Achetez. Vendez. On livre."),
    2: ("Tout ce qu'il vous faut", "Électroménager, quincaillerie, outillage, motos, mode, beauté."),
    3: ("On livre chez vous", "Daloa, périphérie et expédition partout en Côte d'Ivoire."),
    4: ("Tout, de A à Z", "Comment acheter, puis comment vendre."),
    5: ("Comment acheter", "5 étapes, sans compte."),
    6: ("Étape 1 — Trouvez l'article", "Recherche par nom ou par rayon."),
    7: ("Étape 2 — Choisissez le produit", "Photos, prix, stock, quantité, panier."),
    8: ("Étape 3 — Passez commande", "Nom, téléphone, ville, quartier, repère."),
    9: ("Étape 4 — Vérifiez le total", "Livraison 1 000 / 1 500 / 2 000 F, affichée avant paiement."),
    10: ("Étape 4 — Payez en mobile money", "Wave, Orange Money, MTN, Moov ou Djamo."),
    11: ("Étape 5 — Suivez le colis", "Référence + téléphone, ou code QR."),
    12: ("Comment vendre", "6 étapes, gratuit, commission de 10 %."),
    13: ("Étape 1 — Cliquez sur Vendre", "En haut du site, à droite."),
    14: ("Étape 2 — Créez votre boutique", "Nom, téléphone, mot de passe."),
    15: ("Étape 3 — Publiez votre article", "Nom, prix, stock, description, photos."),
    16: ("Étape 4 — Vous fixez votre prix", "Le prix que vous voulez recevoir."),
    17: ("La commission de 10 %", "25 000 F vendeur = 27 500 F client."),
    18: ("Étape 5 — Préparez le colis", "Déposez sous 12 h, on livre et on encaisse."),
    19: ("Étape 6 — Votre argent sur Wave", "Reversé dès paiement et livraison validés."),
    20: ("Achetez en confiance", "Prix clairs, paiement sécurisé, colis suivi, support WhatsApp."),
    21: ("Passez à l'action", "perokado.com — acheter ou vendre."),
    22: ("Commandez en ligne, on livre chez vous", "Daloa · Côte d'Ivoire — +225 05 01 30 33 43"),
}


def run(cmd, **kw):
    p = subprocess.run(cmd, capture_output=True, **kw)
    if p.returncode != 0:
        print(" ".join(cmd)[:400])
        print(p.stderr.decode()[-3000:])
        raise SystemExit(1)
    return p


def rms_profile(x, sr=44100, win=0.03):
    n = int(win * sr)
    x = np.abs(x[: (len(x) // n) * n]).reshape(-1, n)
    r = np.sqrt((x ** 2).mean(axis=1))
    return r, win


def timeline():
    voice = np.load(os.path.join(BUILD, "voice.npy"))
    meta = json.load(open(os.path.join(BUILD, "audio.json")))
    marks = meta["marks"]
    r, win = rms_profile(voice)
    scenes = []
    for si, (group, (a, b)) in enumerate(zip(GROUPS, marks)):
        tot = sum(w for _, w in group)
        bounds = [a]
        acc = 0
        for k, (_, w) in enumerate(group[:-1]):
            acc += w
            exp = a + (b - a) * acc / tot
            i0 = max(0, int((exp - 0.6) / win))
            i1 = min(len(r), int((exp + 0.6) / win))
            idx = i0 + int(np.argmin(r[i0:i1]))
            cand = idx * win
            lo = bounds[-1] + 3.0
            cand = max(lo, min(cand, b - 2.8 - 2.4 * (len(group) - k - 2)))
            bounds.append(cand)
        bounds.append(b)
        start = 0.0 if si == 0 else a - GAP / 2
        end = meta["duration"] if si == len(marks) - 1 else b + GAP / 2
        # etire le premier/dernier plan sur les marges
        bounds_local = [start] + bounds[1:]
        bounds_local[-1] = end
        for (n, _), s0, s1 in zip(group, bounds_local[:-1], bounds_local[1:]):
            scenes.append({"n": n, "start": round(s0, 3), "end": round(s1, 3),
                           "dur": round(s1 - s0, 3)})
    # securite : pas de trou
    scenes.sort(key=lambda s: s["start"])
    for i in range(len(scenes) - 1):
        if abs(scenes[i]["end"] - scenes[i + 1]["start"]) > 1e-3:
            scenes[i + 1]["start"] = scenes[i]["end"]
    scenes[-1]["end"] = meta["duration"]
    scenes[-1]["dur"] = round(scenes[-1]["end"] - scenes[-1]["start"], 3)
    return scenes, meta


def segment(sc):
    n = sc["n"]
    frames = max(2, int(round(sc["dur"] * FPS)))
    zoom_in = n % 2 == 1
    if zoom_in:
        z = "1+0.00042*on"
        x = "iw/2-(iw/zoom/2)"
        y = "ih/2-(ih/zoom/2)"
    else:
        z = "1.055-0.00042*on"
        x = "iw/2-(iw/zoom/2)"
        y = "ih/2-(ih/zoom/2)"
    vf = (
        f"[0:v]scale=2160:3840:flags=lanczos,"
        f"zoompan=z='max(1.0,{z})':x='{x}':y='{y}':d={frames}:s={W}x{H}:fps={FPS}[bg];"
        f"[1:v]format=rgba,fade=t=in:st=0:d=0.45:alpha=1[ov];"
        f"[bg][ov]overlay=x=0:y='if(lt(t,0.45),26-26*(t/0.45),0)':eval=frame,format=yuv420p[v]"
    )
    out = os.path.join(BUILD, f"seg_{n:02d}.mp4")
    run([FF, "-y", "-v", "error",
         "-i", os.path.join(BUILD, f"bg_{n:02d}.png"),
         "-loop", "1", "-i", os.path.join(BUILD, f"card_{n:02d}.png"),
         "-filter_complex", vf, "-map", "[v]", "-frames:v", str(frames),
         "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "17",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", out])
    return out, frames


def main():
    scenes, meta = timeline()
    json.dump(scenes, open(os.path.join(BUILD, "scenes.json"), "w"), indent=1)
    for s in scenes:
        print(f'{s["n"]:2d}  {s["start"]:7.2f} -> {s["end"]:7.2f}  ({s["dur"]:5.2f}s)')
    total_frames = sum(int(round(s["dur"] * FPS)) for s in scenes)
    print("total", total_frames, "frames =", total_frames / FPS, "s")

    only = sys.argv[1:] if len(sys.argv) > 1 else None
    segs = []
    for s in scenes:
        if only and str(s["n"]) not in only:
            continue
        out, fr = segment(s)
        segs.append(out)
        print("seg", s["n"], fr, flush=True)

    if only:
        return
    lst = os.path.join(BUILD, "list.txt")
    with open(lst, "w") as fh:
        for s in scenes:
            name = "seg_%02d.mp4" % s["n"]
            fh.write("file '%s'\n" % os.path.join(BUILD, name))
    master = os.path.join(OUT, "PEROKADO-3min-1080x1920.mp4")
    run([FF, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
         "-i", os.path.join(BUILD, "mix.wav"),
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
         "-shortest", "-movflags", "+faststart", master])
    print("master", master)

    # 16:9
    wide = os.path.join(OUT, "PEROKADO-3min-1920x1080.mp4")
    run([FF, "-y", "-v", "error", "-i", master, "-filter_complex",
         "[0:v]split=2[a][b];"
         "[a]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
         "boxblur=42:3,eq=brightness=-0.16:saturation=0.85[bgc];"
         "[b]scale=-1:1080[fgc];"
         "[bgc][fgc]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]",
         "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast",
         "-crf", "18", "-c:a", "copy", "-movflags", "+faststart", wide])
    print("wide", wide)

    # cover + srt
    run([FF, "-y", "-v", "error", "-ss", "4.0", "-i", master, "-frames:v", "1",
         os.path.join(OUT, "couverture.jpg")])
    write_srt(scenes)


def ts(t):
    h = int(t // 3600); m = int((t % 3600) // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


def write_srt(scenes):
    lines = []
    for i, s in enumerate(scenes, 1):
        t, sub = TEXTS[s["n"]]
        lines += [str(i), f"{ts(s['start'])} --> {ts(s['end'])}", t, sub, ""]
    open(os.path.join(OUT, "sous-titres-fr.srt"), "w", encoding="utf-8").write("\n".join(lines))
    print("srt ok")


if __name__ == "__main__":
    main()
