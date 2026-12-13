"""Voix off du spot montre -> video-assets/build/promo_watch.wav + cues.json

Même moteur que le spot Air Max (promo_voice.build) : silences resserrés à
0,10 s, répliques posées sur les plans, lit musical baissé sous la voix.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
sys.path.insert(0, BASE)
sys.path.insert(0, HERE)

import promo_voice as pv  # noqa: E402

VO = os.path.join(HERE, "assets", "vo-edifice")

# (fichier, ancre dans le spot, texte des sous-titres)
LINES = [
    ("w01", 0.28, "Regardez l'heure autrement."),
    ("w02", 1.60, "Casio Edifice : acier inoxydable, verre saphir, étanche 100 m."),
    ("w03", 6.60, "Cadran blanc, aiguille rouge, date à 3 heures."),
    ("w04", 10.45, "Au poignet, elle passe partout."),
    ("w05", 13.40, "15 000 F. Livraison à Daloa : 1 000 F."),
    ("w06", 16.80, "Boîtier acier, mouvement japonais, verre saphir."),
    ("w07", 19.95, "Vous payez avec Wave, Orange Money, MTN, Moov ou Djamo."),
    ("w08", 23.20, "Scannez le code : la fiche s'ouvre."),
    ("w09", 26.18, "Perokado.com. Commandez en ligne, on livre chez vous."),
]

if __name__ == "__main__":
    pv.build(vo_dir=VO, lines=LINES, out_name="promo_watch.wav")
