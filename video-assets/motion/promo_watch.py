"""PEROKADO — spot 30 s « Montre Casio Edifice » (full motion design, 9:16).

Même structure que le spot Air Max 95 : hook, reveal, détails, poignet, prix,
specs, stock, CTA QR, carte de fin — mais sur un thème clair « acier » (crème,
navy, ambre) qui colle au cadran blanc.

La photo produit fournie par le commerçant (3 vues) est le seul visuel : tout le
reste est dessiné image par image à 30 i/s.

  python3 video-assets/motion/promo_watch.py preview 1.2 5 9 15 22 26
  python3 video-assets/motion/promo_watch.py            # rendu complet
"""
import os
import sys
import json
import math
import time
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(os.path.dirname(HERE), "build")
OUT = os.path.abspath(os.path.join(os.path.dirname(HERE), "..", "video-perokado"))
ASSETS = os.path.join(HERE, "assets")
sys.path.insert(0, HERE)
from core import *          # noqa: F401,F403  (F, T, TW, RR, C, A, seg, eo, eob, eio, lerp, mix, clamp, W, H, AMBER, WHITE)
import core                  # noqa: E402
import imageio_ffmpeg        # noqa: E402

os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
DUR = 30.0

# ------------------------------------------------------------------ config
PRODUIT = "CASIO EDIFICE"
SOUS = "Montre homme · Acier inoxydable"
PRIX = 15000
STOCK = 27
LIVRAISON = 1000
URL = "perokado.com"
WA = "+225 05 01 30 33 43"
BADGES = ["ACIER INOXYDABLE", "VERRE SAPHIRE", "ÉTANCHE 100 M"]

CREAM = (247, 244, 239)
CREAM2 = (233, 226, 214)
NAVY = (19, 25, 33)
INK = (33, 40, 50)
MUTED = (118, 126, 138)
LINE = (214, 208, 198)
WHITE2 = (252, 251, 248)
AMBER2 = (255, 153, 0)
AMBER_D = (140, 78, 0)
RED2 = (198, 18, 46)
GREEN = (16, 122, 66)

SRC = {
    "front": Image.open(os.path.join(ASSETS, "edifice-front.jpg")).convert("RGB"),
    "angle": Image.open(os.path.join(ASSETS, "edifice-angle.jpg")).convert("RGB"),
    "wrist": Image.open(os.path.join(ASSETS, "edifice-wrist.jpg")).convert("RGB"),
}
QR = Image.open(os.path.join(ASSETS, "qr-edifice.png")).convert("RGB")

CUES = []
_cp = os.path.join(ASSETS, "vo-edifice", "cues.json")
if os.path.exists(_cp):
    with open(_cp, encoding="utf-8") as _f:
        CUES = json.load(_f)

# zones dans la vue d'angle (621 x 618) et la vue poignet (621 x 632)
Z_DIAL = (150, 40, 520, 400)
Z_CASE = (300, 170, 600, 430)
Z_WRIST = (40, 60, 600, 600)
Z_WR = (150, 590, 470, 800)
Z_FRONT = (0, 0, 622, 1254)


# ------------------------------------------------------------------ helpers
_BG = {}


def cream_bg():
    """fond crème, halo doux en haut, fines diagonales, cache mémoire."""
    if "c" in _BG:
        return _BG["c"].copy()
    w, h = W // 4, H // 4
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.stack([np.full((h, w), 247.0), np.full((h, w), 244.0), np.full((h, w), 239.0)], -1)
    grad = (yy / h)[..., None] * np.array([-12.0, -14.0, -16.0])
    base = base + grad
    d = np.sqrt(((xx - w * .5) / (w * .62)) ** 2 + ((yy - h * .18) / (h * .55)) ** 2)
    light = np.clip(1 - d, 0, 1) ** 2 * 12.0
    base = base + light[..., None] * np.array([1.0, .97, .9])
    im = Image.fromarray(np.clip(base, 0, 255).astype("uint8")).resize((W, H), Image.BICUBIC)
    d2 = ImageDraw.Draw(im)
    for x in range(-500, W + 600, 88):
        d2.line([(x, 0), (x - 300, H)], fill=(238, 231, 220), width=2)
    _BG["c"] = im
    return im.copy()


def pc(img, box, key, r=34, zoom=1.0, focus=(.5, .5), shade=0.0, ring=None, ring_w=3):
    """photo produit recadrée dans une carte arrondie."""
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    src = SRC[key[0]] if isinstance(key, tuple) else SRC[key]
    zone = key[1] if isinstance(key, tuple) else None
    crop = src.crop(zone) if zone else src
    sw, sh = crop.size
    scale = max(w / sw, h / sh) * zoom
    im = crop.resize((max(1, int(sw * scale)), max(1, int(sh * scale))), Image.LANCZOS)
    nw, nh = im.size
    left = int(max(0, min(nw - w, (nw - w) * focus[0])))
    top = int(max(0, min(nh - h, (nh - h) * focus[1])))
    im = im.crop((left, top, left + w, top + h))
    if shade > 0:
        im = Image.blend(im, Image.new("RGB", im.size, (12, 16, 22)), shade)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], r, fill=255)
    img.paste(im, (x0, y0), mask)
    if ring:
        dd = ImageDraw.Draw(img)
        dd.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], r, outline=ring, width=ring_w)


def card(d, box, r=26, fill=WHITE2, outline=LINE, w=2):
    RR(d, list(box), r, fill=fill, outline=outline, width=w)


def badge(d, x, y, label, fg=NAVY, bg=AMBER2, h=56, pad=26, font=None):
    f = font or F(23, "Bold")
    tw = TW(d, label, f)
    RR(d, [x, y, x + tw + pad * 2, y + h], h // 2, fill=bg)
    T(d, (x + pad, y + h / 2), label, f, fg, anchor="lm")
    return x + tw + pad * 2


def pill(d, x, y, label, fg=NAVY, bg=CREAM2, h=52, pad=22, font=None):
    f = font or F(21, "SemiBold")
    tw = TW(d, label, f)
    RR(d, [x, y, x + tw + pad * 2, y + h], h // 2, fill=bg)
    T(d, (x + pad, y + h / 2 + 1), label, f, fg, anchor="lm")
    return x + tw + pad * 2


def check(d, cx, cy, r=13, color=GREEN, bg=CREAM):
    C(d, cx, cy, r, fill=A(color, .14, bg))
    C(d, cx, cy, r - 2, outline=color, width=2)
    d.line([(cx - r * .42, cy + 1), (cx - r * .06, cy + r * .38), (cx + r * .46, cy - r * .34)],
           fill=color, width=3, joint="curve")


def hline(d, x0, x1, y, color=LINE, w=2):
    d.rectangle([x0, y, x1, y + w - 1], fill=color)


def wrap_text(d, text, font, maxw):
    lines, cur = [], ""
    for wd in text.split():
        test = (cur + " " + wd).strip()
        if not d.textlength(test, font=font) <= maxw and cur:
            lines.append(cur)
            cur = wd
        else:
            cur = test
    if cur:
        lines.append(cur)
    return lines


def subtitle(img, t):
    if not CUES or t >= 26.8:
        return img
    cue = None
    for c in CUES:
        if c["start"] - .04 <= t <= c["end"]:
            cue = c
    if cue is None:
        return img
    f = F(33, "SemiBold")
    probe = ImageDraw.Draw(img)
    lines = wrap_text(probe, cue["text"], f, 840)
    lh = 46
    hgt = len(lines) * lh + 34
    y1 = 1744
    y0 = y1 - hgt
    a = clamp((t - cue["start"]) / .10) * clamp((cue["end"] - t) / .10)
    pw = min(max(probe.textlength(l, font=f) for l in lines) + 64, W - 132)
    box = (int(W / 2 - pw / 2), y0, int(W / 2 + pw / 2), y1)
    reg = img.crop(box).convert("RGBA")
    ov = Image.new("RGBA", reg.size, (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle([0, 0, reg.size[0] - 1, reg.size[1] - 1], 26,
                                         fill=(16, 21, 28, int(212 * a)),
                                         outline=(255, 255, 255, int(28 * a)), width=2)
    img.paste(Image.alpha_composite(reg, ov).convert("RGB"), box[:2])
    d = ImageDraw.Draw(img)
    yy = y0 + 17 + lh / 2
    for ln in lines:
        T(d, (W / 2, yy), ln, f, A(WHITE, .97 * a, (16, 21, 28)), anchor="mm")
        yy += lh
    return img


def hud(d, t):
    y = 1876
    d.rectangle([80, y, W - 80, y + 4], fill=(226, 219, 207))
    d.rectangle([80, y, 80 + (W - 160) * clamp(t / DUR), y + 4], fill=AMBER2)
    T(d, (80, 1826), "PEROKADO", F(20, "SemiBold"), (150, 143, 133))
    T(d, (W - 80, 1826), URL, F(20, "SemiBold"), (150, 143, 133), anchor="ra")


def money(v):
    return f"{v:,}".replace(",", " ") + " F"


def flash(d, t, at, dur=.09, color=(255, 255, 255)):
    p = seg(t, at, dur)
    if 0 < p < 1:
        d.rectangle([0, 0, W, H], fill=A(color, .6 * (1 - p), CREAM))


# ------------------------------------------------------------------ scenes
def p01(img, d, t, dur):
    """HOOK — l'heure autrement."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    pl = eo(seg(t, .05, .35))
    if pl > 0:
        T(d, (80, 150), "C A S I O   ·   E D I F I C E", F(22, "Bold"), A(NAVY, .55 * pl, CREAM))
    p1 = eo(seg(t, .18, .45))
    if p1 > 0:
        y = lerp(420, 300, p1)
        T(d, (80, y), "L'HEURE", F(96, "Bold"), A(NAVY, p1, CREAM))
    p2 = eob(seg(t, .55, .5))
    if p2 > 0:
        s = 1 + .30 * (1 - p2)
        T(d, (78, 410), "AUTREMENT.", F(int(96 * s), "Bold"), A(AMBER2, min(1, p2 * 1.25), CREAM))
    p3 = eob(seg(t, .95, .8))
    if p3 > 0:
        y = lerp(1780, 620, p3)
        pc(img, (60, y, W - 60, y + 860), "front", r=40, zoom=1.02, focus=(.5, .42),
           ring=(206, 198, 186))
        d = ImageDraw.Draw(img)
    p4 = eob(seg(t, 1.6, .5))
    if p4 > 0:
        y = lerp(1560, 1494, p4)
        w = 430
        RR(d, [W / 2 - w / 2, y, W / 2 + w / 2, y + 132], 26, fill=AMBER2)
        T(d, (W / 2, y + 44), money(PRIX), F(52, "Bold"), NAVY, anchor="mm")
        T(d, (W / 2, y + 96), "SAPHIR · ACIER · 100 M", F(17, "Bold"), AMBER_D, anchor="mm")
    flash(d, t, .40)


def p02(img, d, t, dur):
    """REVEAL — la montre en entier."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    pn = eo(seg(t, .05, .4))
    if pn > 0:
        T(d, (80, 120), "N O U V E A U   ·   D A L O A", F(21, "Bold"), A(MUTED, .95 * pn, CREAM))
    p1 = eo(seg(t, .12, .45))
    if p1 > 0:
        T(d, (78, 168), PRODUIT, F(68, "Bold"), A(NAVY, p1, CREAM))
        T(d, (80, 256), SOUS, F(25, "Regular"), A(MUTED, p1, CREAM))
    p3 = eob(seg(t, .35, .7))
    if p3 > 0:
        y = lerp(1400, 330, p3)
        pc(img, (78, y, W - 78, y + 900), "front", r=34, zoom=1.02, focus=(.5, .45),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
    pb = eo(seg(t, .9, .45))
    if pb > 0:
        x = 80
        for i, lab in enumerate(BADGES):
            x = pill(d, x, 1272, lab, NAVY, (240, 234, 224)) + 14
    pp = eob(seg(t, 1.25, .5))
    if pp > 0:
        y = lerp(1560, 1380, pp)
        T(d, (80, y), money(PRIX), F(72, "Bold"), A(NAVY, pp, CREAM))
        T(d, (W - 80, y + 34), "sur perokado.com", F(23, "SemiBold"), A(MUTED, pp, CREAM),
          anchor="ra")


def p03(img, d, t, dur):
    """DÉTAILS — 3 zooms annotés."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "CE QUI FAIT LA DIFFÉRENCE", F(50, "Bold"), NAVY)
    T(d, (80, 206), "Trois détails qui changent tout au poignet.", F(25, "Regular"), MUTED)

    rows = [
        (("angle", Z_DIAL), "VERRE SAPHIR", "Antirayures : le cadran reste net."),
        (("angle", Z_CASE), "BOÎTIER ACIER", "Couronne vissée, finition polie."),
        (("front", Z_WR), "ÉTANCHE 100 M", "Marqué sur le cadran : douche, pluie, piscine."),
    ]
    for i, (key, title, sub) in enumerate(rows):
        p = eob(seg(t, .2 + i * .5, .5))
        if p <= 0:
            continue
        y = 292 + i * 312 + 40 * (1 - p)
        pc(img, (80, y, 420, y + 262), key, r=26, zoom=1.06, ring=(212, 205, 194))
        d = ImageDraw.Draw(img)
        card(d, [452, y, 1000, y + 262], 26, (252, 250, 246), (226, 219, 207))
        C(d, 486, y + 70, 6, fill=AMBER2)
        T(d, (508, y + 52), title, F(33, "Bold"), INK)
        T(d, (486, y + 132), sub, F(23, "Regular"), MUTED)

    p2 = eo(seg(t, 1.9, .5))
    if p2 > 0:
        T(d, (80, 1244), "LE DÉTAIL QUI COMPTE", F(21, "Bold"), A(MUTED, .95 * p2, CREAM))
        x = 80
        for lab in ["SAPHIR", "ACIER 316L", "100 M", "DATE À 3 H"]:
            x = pill(d, x, 1292, lab, NAVY, AMBER2) + 14
        T(d, (80, 1400), "Une montre habillée qui supporte le quotidien.",
          F(24, "Regular"), A(INK, .62 * p2, CREAM))


def p04(img, d, t, dur):
    """AU POIGNET."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "AU POIGNET", F(56, "Bold"), NAVY)
    T(d, (80, 208), "Elle passe partout, du bureau au maquis.", F(25, "Regular"), MUTED)
    p1 = eob(seg(t, .15, .75))
    if p1 > 0:
        y = lerp(1400, 300, p1)
        pc(img, (60, y, W - 60, y + 780), ("wrist", Z_WRIST), r=36, zoom=1.02,
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
    p2 = eo(seg(t, .85, .45))
    if p2 > 0:
        x = 80
        for lab in ["BRACELET ACIER", "CADRAN BLANC", "TROIS AIGUILLES"]:
            x = pill(d, x, 1120, lab, NAVY, (240, 234, 224)) + 14
    p3 = eo(seg(t, 1.2, .5))
    if p3 > 0:
        T(d, (80, 1230), "Avec une chemise comme avec un jean.", F(30, "SemiBold"),
          A(INK, .82 * p3, CREAM))
        T(d, (80, 1290), "Poids contenu, boucle déployante, maillons pleins.",
          F(23, "Regular"), A(MUTED, p3, CREAM))


def p05(img, d, t, dur):
    """PRIX — sans surprise."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "LE PRIX, SANS SURPRISE", F(24, "Bold"), MUTED)
    p = eio(seg(t, .05, .5))
    val = int(PRIX * p)
    T(d, (78, 186), money(val), F(88, "Bold"), NAVY)
    T(d, (80, 300), f"La montre, son bracelet acier, la livraison à Daloa.",
      F(25, "Regular"), MUTED)
    if t < .72:
        return
    y = 400
    card(d, [80, y, W - 80, y + 470], 30, WHITE2, (224, 217, 205))
    T(d, (116, y + 34), "RÉCAPITULATIF", F(20, "Bold"), MUTED)
    rows = [("Casio Edifice — acier", money(PRIX)),
            ("Livraison Daloa commune", money(LIVRAISON)),
            ("Paiement mobile money", "0 F")]
    yy = y + 100
    for lab, v in rows:
        T(d, (116, yy), lab, F(25, "Regular"), INK)
        T(d, (W - 116, yy), v, F(25, "Bold"), INK, anchor="ra")
        hline(d, 116, W - 116, yy + 46, (232, 226, 215))
        yy += 78
    hline(d, 116, W - 116, y + 350, (206, 198, 186), 3)
    T(d, (116, y + 386), "TOTAL À PAYER", F(24, "Bold"), MUTED)
    T(d, (W - 116, y + 372), money(PRIX + LIVRAISON), F(52, "Bold"), NAVY, anchor="ra")

    p2 = eo(seg(t, 1.1, .45))
    if p2 > 0:
        T(d, (80, 940), "PAYEZ COMME VOUS VOULEZ", F(21, "Bold"), A(MUTED, p2, CREAM))
        x = 80
        for lab in ["Wave", "Orange", "MTN", "Moov", "Djamo"]:
            x = pill(d, x, 994, lab, NAVY, (240, 234, 224), h=56) + 14
    p3 = eo(seg(t, 1.6, .45))
    if p3 > 0:
        card(d, [80, 1120, W - 80, 1240], 24, (232, 245, 238), (176, 214, 192))
        C(d, 132, 1180, 13, fill=A(GREEN, .16, (232, 245, 238)))
        C(d, 132, 1180, 11, outline=GREEN, width=3)
        T(d, (168, 1180), "Livré à Daloa en 1 000 F · périphérie 1 500 F",
          F(24, "SemiBold"), A(GREEN, p3, (232, 245, 238)), anchor="lm")


def p06(img, d, t, dur):
    """FICHE TECHNIQUE."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "LA FICHE TECHNIQUE", F(50, "Bold"), NAVY)
    T(d, (80, 206), "Tout ce qui est écrit sur le cadran.", F(25, "Regular"), MUTED)
    specs = [("Verre saphir", "Résistant aux rayures"),
             ("Étanche 100 m", "10 ATM — piscine, pluie"),
             ("Acier inoxydable", "Boîtier et bracelet"),
             ("Date à 3 heures", "Guichet simple, lisible"),
             ("Mouvement japonais", "Quartz, précision ±20 s/mois")]
    y = 300
    for i, (a, b) in enumerate(specs):
        p = eo(seg(t, .15 + i * .13, .4))
        if p <= 0:
            continue
        yy = y + i * 214 + 30 * (1 - p)
        card(d, [80, yy, W - 80, yy + 190], 24, WHITE2, (226, 219, 207))
        check(d, 136, yy + 95, 20, GREEN, WHITE2)
        T(d, (186, yy + 44), a, F(33, "Bold"), A(INK, p, CREAM))
        T(d, (186, yy + 102), b, F(24, "Regular"), A(MUTED, p, CREAM))


def p07(img, d, t, dur):
    """TOUT EST SIMPLE."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "TOUT EST SIMPLE", F(52, "Bold"), NAVY)
    T(d, (80, 206), "Quatre choses, et c'est réglé.", F(25, "Regular"), MUTED)
    rows = [("Paiement mobile money", "Wave · Orange · MTN · Moov · Djamo"),
            ("Livraison à Daloa", "1 000 F · périphérie 1 500 F"),
            ("Suivi de commande", "Un QR code, votre commande se suit"),
            ("Support WhatsApp", WA)]
    y = 300
    for i, (a, b) in enumerate(rows):
        p = eo(seg(t, .15 + i * .14, .4))
        if p <= 0:
            continue
        yy = y + i * 230 + 30 * (1 - p)
        card(d, [80, yy, W - 80, yy + 204], 24, WHITE2, (226, 219, 207))
        check(d, 136, yy + 102, 21, GREEN, WHITE2)
        T(d, (188, yy + 46), a, F(33, "Bold"), A(INK, p, CREAM))
        T(d, (188, yy + 106), b, F(24, "Regular"), A(MUTED, p, CREAM))
    p5 = eo(seg(t, 1.6, .5))
    if p5 > 0:
        card(d, [80, 1250, W - 80, 1360], 26, (240, 234, 224), (222, 214, 201))
        pc(img, (104, 1274, 210, 1336), ("angle", Z_DIAL), r=14, zoom=1.1)
        d = ImageDraw.Draw(img)
        T(d, (240, 1306), "Disponible à Daloa, prête à partir.",
          F(26, "SemiBold"), A(INK, p5, CREAM), anchor="lm")


def p08(img, d, t, dur):
    """CTA — QR."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 130), "COMMANDEZ MAINTENANT", F(52, "Bold"), NAVY)
    T(d, (80, 208), "La fiche est en ligne, le paiement prend 5 secondes.",
      F(24, "Regular"), MUTED)
    p = eob(seg(t, .15, .6))
    if p > 0:
        s = lerp(880, 760, min(1, p))
        box = (W / 2 - s / 2, 300, W / 2 + s / 2, 300 + s)
        card(d, box, 34, WHITE2, (222, 214, 201), 3)
        q = int(s - 96)
        img.paste(QR.resize((q, q), Image.LANCZOS), (int(W / 2 - q / 2), 348))
        d = ImageDraw.Draw(img)
    p2 = eo(seg(t, .75, .4))
    if p2 > 0:
        T(d, (W / 2, 1132), "Scannez : la fiche s'ouvre", F(27, "SemiBold"),
          A(INK, .8 * p2, CREAM), anchor="mm")
    p3 = eo(seg(t, 1.05, .45))
    if p3 > 0:
        T(d, (W / 2, 1216), URL, F(74, "Bold"), A(AMBER2, p3, CREAM), anchor="mm")
        T(d, (W / 2, 1282), "Rayon Mode  ·  Casio Edifice", F(24, "Regular"),
          A(MUTED, p3, CREAM), anchor="mm")
    p4 = eo(seg(t, 1.4, .45))
    if p4 > 0:
        card(d, [W / 2 - 330, 1360, W / 2 + 330, 1450], 45, (240, 234, 224), (222, 214, 201))
        T(d, (W / 2, 1405), f"WhatsApp  {WA}", F(27, "Bold"), A(NAVY, p4, CREAM), anchor="mm")


def p09(img, d, t, dur):
    """FIN."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p0 = eob(seg(t, .05, .55))
    if p0 > 0:
        s = 1 + .3 * (1 - p0)
        RR(d, [W / 2 - 74 * s, 470 - 74 * s, W / 2 + 74 * s, 470 + 74 * s], 34, fill=AMBER2)
        T(d, (W / 2, 470), "P", F(int(92 * s), "Bold"), NAVY, anchor="mm")
    p1 = eo(seg(t, .35, .5))
    if p1 > 0:
        T(d, (W / 2, 640), "PEROKADO", F(44, "Bold"), A(NAVY, p1, CREAM), anchor="mm")
        T(d, (W / 2, 700), "Daloa  ·  Côte d'Ivoire", F(24, "Regular"),
          A(MUTED, p1, CREAM), anchor="mm")
    p2 = eo(seg(t, .7, .55))
    if p2 > 0:
        for i, ln in enumerate(["Commandez en ligne,", "on livre chez vous."]):
            pi = eo(seg(t, .7 + i * .18, .45))
            if pi > 0:
                T(d, (W / 2, 860 + i * 74), ln, F(50, "Bold"), A(AMBER2, pi, CREAM), anchor="mm")
    p3 = eo(seg(t, 1.2, .5))
    if p3 > 0:
        card(d, [W / 2 - 330, 1050, W / 2 + 330, 1140], 45, (240, 234, 224), (222, 214, 201))
        T(d, (W / 2, 1095), f"WhatsApp  {WA}", F(27, "Bold"), A(NAVY, p3, CREAM), anchor="mm")
        T(d, (W / 2, 1200), URL, F(30, "Bold"), A(MUTED, p3, CREAM), anchor="mm")


SCENES = [
    (p01, 3.0), (p02, 3.4), (p03, 3.8), (p04, 3.0), (p05, 3.6),
    (p06, 3.2), (p07, 3.2), (p08, 3.6), (p09, 3.2),
]


def build_timeline():
    out, t = [], 0.0
    for fn, dur in SCENES:
        out.append({"fn": fn, "start": round(t, 4), "dur": dur, "name": fn.__name__})
        t += dur
    return out, round(t, 4)


def cut(d, t, idx):
    if idx == 0:
        return
    if t < .06:
        d.rectangle([0, 0, W, H], fill=A(WHITE, .55 * (1 - t / .06), CREAM))


def render_frame(t, tl=None):
    tl = tl or build_timeline()[0]
    sc = next(s for s in tl if s["start"] <= t < s["start"] + s["dur"])
    img = cream_bg()
    d = ImageDraw.Draw(img)
    sc["fn"](img, d, t - sc["start"], sc["dur"])
    d = ImageDraw.Draw(img)
    cut(d, t - sc["start"], tl.index(sc))
    img = subtitle(img, t)
    d = ImageDraw.Draw(img)
    hud(d, t)
    if t < .4:
        img = Image.blend(Image.new("RGB", (W, H), (255, 255, 255)), img, t / .4)
    if t > DUR - .6:
        img = Image.blend(img, Image.new("RGB", (W, H), (247, 244, 239)), clamp((t - (DUR - .6)) / .6))
    return img


def preview(times, outdir="/tmp/watch"):
    os.makedirs(outdir, exist_ok=True)
    tl, _ = build_timeline()
    for tt in times:
        render_frame(tt, tl).save(os.path.join(outdir, f"p_{tt:05.2f}.png"))
        print("preview", tt, next(s["name"] for s in tl if s["start"] <= tt < s["start"] + s["dur"]))


def render(out=None, audio=None, quiet=False):
    tl, total = build_timeline()
    out = out or os.path.join(OUT, "PEROKADO-Edifice-30s-1080x1920.mp4")
    audio = audio or os.path.join(BUILD, "promo_watch.wav")
    cmd = [FF, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-"]
    if os.path.exists(audio):
        cmd += ["-i", audio]
    cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]
    if os.path.exists(audio):
        cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-shortest"]
    cmd += ["-movflags", "+faststart", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    t0 = time.time()
    n = int(total * FPS)
    for f in range(n):
        proc.stdin.write(render_frame(f / FPS, tl).tobytes())
        if not quiet and f % 60 == 0:
            print(f"frame {f}/{n}  {time.time() - t0:.0f}s", flush=True)
    proc.stdin.close()
    proc.wait()
    el = time.time() - t0
    if proc.returncode != 0:
        raise SystemExit(proc.stderr.read().decode()[-800:])
    return out, el


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "preview":
        preview([float(a) for a in args[1:]])
    else:
        p, el = render()
        print("done", p, f"{el:.1f} s")
