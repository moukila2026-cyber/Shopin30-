#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Concat des plans + audio, version 16:9, couverture, sous-titres."""
import os, json, subprocess
import imageio_ffmpeg

BASE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(BASE, "build")
OUT = os.path.abspath(os.path.join(BASE, "..", "video-perokado"))
os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()


def run(cmd):
    print(" ".join(cmd)[:180], "...")
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode != 0:
        print(p.stderr.decode()[-3000:])
        raise SystemExit(1)


scenes = json.load(open(os.path.join(BUILD, "scenes.json")))
lst = os.path.join(BUILD, "list.txt")
with open(lst, "w") as fh:
    for s in scenes:
        fh.write("file '%s'\n" % os.path.join(BUILD, "seg_%02d.mp4" % s["n"]))

master = os.path.join(OUT, "PEROKADO-3min-1080x1920.mp4")
run([FF, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
     "-i", os.path.join(BUILD, "mix.wav"), "-c:v", "copy", "-c:a", "aac",
     "-b:a", "192k", "-ar", "44100", "-shortest", "-movflags", "+faststart", master])
print("master ok")

wide = os.path.join(OUT, "PEROKADO-3min-1920x1080.mp4")
run([FF, "-y", "-v", "error", "-i", master, "-filter_complex",
     "[0:v]split=2[a][b];"
     "[a]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,"
     "boxblur=42:3,eq=brightness=-0.16:saturation=0.85[bgc];"
     "[b]scale=-1:1080[fgc];"
     "[bgc][fgc]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]",
     "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast",
     "-crf", "18", "-c:a", "copy", "-movflags", "+faststart", wide])
print("wide ok")

run([FF, "-y", "-v", "error", "-ss", "4.0", "-i", master, "-frames:v", "1",
     os.path.join(OUT, "couverture.jpg")])

# sous-titres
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


def ts(t):
    h = int(t // 3600); m = int((t % 3600) // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


lines = []
for i, s in enumerate(scenes, 1):
    t, sub = TEXTS[s["n"]]
    lines += [str(i), f"{ts(s['start'])} --> {ts(s['end'])}", t, sub, ""]
open(os.path.join(OUT, "sous-titres-fr.srt"), "w", encoding="utf-8").write("\n".join(lines))
print("srt ok")
