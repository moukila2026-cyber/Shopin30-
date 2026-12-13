#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Spot 30 s « Nike Air Max 95 » — full motion design + photo produit.

Le produit vient de la fiche PEROKADO :
https://www.perokado.com/produit/nike-air-max-95-neuve-avec-carton-pointures-40-a-45
(30 000 F, pointures 40 à 45, stock 10, avec carton).

La photo fournie par le commerçant est utilisée comme visuel produit ; tout le
reste (fonds, typographie, formes, QR, transitions) est dessiné image par image.
"""
import os, sys, math, json, time, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
import core
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(os.path.dirname(HERE), "build")
OUT = os.path.abspath(os.path.join(os.path.dirname(HERE), "..", "video-perokado"))
ASSETS = os.path.join(HERE, "assets")
os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
CUES = []
_cp = os.path.join(HERE, "assets", "vo", "cues.json")
if os.path.exists(_cp):
    with open(_cp, encoding="utf-8") as _f:
        CUES = json.load(_f)
DUR = 30.0

RED2 = (228, 22, 48)
SRC = Image.open(os.path.join(ASSETS, "airmax-95.jpg")).convert("RGB")
QR = Image.open(os.path.join(ASSETS, "qr-airmax.png")).convert("RGB")
URL = "perokado.com"
WA = "+225 05 01 30 33 43"

# zones de la photo (960 x 1280)
BOX_CARTON = (120, 70, 880, 600)
Z_SHOES = (140, 460, 900, 1280)
Z_AIR = (170, 1060, 470, 1260)
Z_MESH = (300, 590, 640, 830)
Z_SOLE = (300, 950, 640, 1130)


# ------------------------------------------------------------------ helpers
def photo_card(img, box, src_box, r=34, zoom=1.0, focus=(.5, .5), shade=0.0, ring=None, ring_w=3):
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    crop = SRC.crop(src_box) if src_box else SRC
    sw, sh = crop.size
    scale = max(w / sw, h / sh) * zoom
    im = crop.resize((max(1, int(sw * scale)), max(1, int(sh * scale))), Image.LANCZOS)
    nw, nh = im.size
    left = int(max(0, min(nw - w, (nw - w) * focus[0])))
    top = int(max(0, min(nh - h, (nh - h) * focus[1])))
    im = im.crop((left, top, left + w, top + h))
    if shade > 0:
        im = Image.blend(im, Image.new("RGB", im.size, (8, 12, 20)), shade)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], r, fill=255)
    img.paste(im, (x0, y0), mask)
    if ring:
        dd = ImageDraw.Draw(img)
        dd.rounded_rectangle([x0, y0, x1 - 1, y1 - 1], r, outline=ring, width=ring_w)


def frame_lines(d, box, r=34, color=RED2, alpha=.9, w=3):
    RR(d, list(box), r, outline=A(color, alpha, NAVY), width=w)


def badge(d, x, y, label, fg=NAVY, bg=AMBER, font=None, h=56, pad=26):
    f = font or F(24, "Bold")
    tw = TW(d, label, f)
    RR(d, [x, y, x + tw + pad * 2, y + h], h // 2, fill=bg)
    T(d, (x + pad, y + h / 2), label, f, fg, anchor="lm")
    return x + tw + pad * 2


_GLOW = {}


def glow_bg(t, color=RED2, strength=1.0):
    """halo radial doux, mis en cache par (couleur, intensite)"""
    key = (color, round(strength, 2))
    if key in _GLOW:
        return _GLOW[key].copy()
    bg = core.bg_navy().copy()
    w, h = W // 4, H // 4
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * .5, h * .26
    d = np.sqrt(((xx - cx) / (w * .72)) ** 2 + ((yy - cy) / (h * .52)) ** 2)
    a = np.clip(1 - d, 0, 1) ** 2.3 * min(1.0, strength) * .62
    mask = Image.fromarray((a * 255).astype("uint8")).resize((W, H), Image.BILINEAR)
    bg.paste(Image.new("RGB", (W, H), color), (0, 0), mask)
    _GLOW[key] = bg
    return bg.copy()


def flash(d, t, at, dur=.10, color=WHITE):
    p = seg(t, at, dur)
    if 0 < p < 1:
        d.rectangle([0, 0, W, H], fill=A(color, .55 * (1 - p), NAVY))


def caret_line(d, x, y, w, p, color=AMBER, h=6):
    RR(d, [x, y, x + w, y + h], h // 2, fill=(38, 50, 68))
    if p > 0:
        RR(d, [x, y, x + max(8, w * p), y + h], h // 2, fill=color)


def wrap_text(d, text, font, maxw):
    lines, cur = [], ""
    for w in text.split():
        test = (cur + " " + w).strip()
        if not d.textlength(test, font=font) <= maxw and cur:
            lines.append(cur); cur = w
        else:
            cur = test
    if cur:
        lines.append(cur)
    return lines


def subtitle(img, t):
    """Voix off sous-titree : plaque translucide + Poppins SemiBold blanc."""
    if not CUES or t >= 26.8:
        return img                      # la carte de fin porte deja le message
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
                                         fill=(6, 11, 18, int(205 * a)),
                                         outline=(255, 255, 255, int(26 * a)), width=2)
    img.paste(Image.alpha_composite(reg, ov).convert("RGB"), box[:2])
    d = ImageDraw.Draw(img)
    yy = y0 + 17 + lh / 2
    for ln in lines:
        T(d, (W / 2, yy), ln, f, A(WHITE, .96 * a, (6, 11, 18)), anchor="mm")
        yy += lh
    return img


def hud(d, t):
    y = 1876
    d.rectangle([80, y, W - 80, y + 4], fill=(30, 42, 58))
    d.rectangle([80, y, 80 + (W - 160) * clamp(t / DUR), y + 4], fill=AMBER)
    T(d, (80, 1826), "PEROKADO", F(20, "SemiBold"), (108, 122, 140))
    T(d, (W - 80, 1826), URL, F(20, "SemiBold"), (108, 122, 140), anchor="ra")


# ------------------------------------------------------------------ scenes
def p01(img, d, t, dur):
    """HOOK — elle est là."""
    img.paste(glow_bg(t, RED2, 1.0), (0, 0))
    d = ImageDraw.Draw(img)
    if t < .55:
        a = seg(t, 0, .18) * (1 - seg(t, .38, .17))
        T(d, (W / 2, 760), "A R R I V A G E   ·   D A L O A", F(24, "SemiBold"),
          A(WHITE, .55 * a, NAVY), anchor="mm")
        caret_line(d, W / 2 - 90, 812, 180, seg(t, .05, .35))
    # nom du modele
    pn = eo(seg(t, .22, .4))
    if pn > 0:
        T(d, (80, 350), "N I K E   A I R   M A X   9 5", F(24, "Bold"),
          A((255, 126, 138), pn, NAVY))
    # titre
    p1 = eo(seg(t, .45, .45))
    p2 = eob(seg(t, .8, .5))
    if p1 > 0:
        y = lerp(560, 420, p1)
        T(d, (80, y), "ELLE EST", F(104, "Bold"), A(WHITE, p1, NAVY))
    if p2 > 0:
        s = 1 + .35 * (1 - p2)
        f = F(int(132 * s), "Bold")
        T(d, (78, 620), "LÀ.", f, A(AMBER, min(1, p2 * 1.3), NAVY))
    # la paire
    p3 = eob(seg(t, .95, .85))
    if p3 > 0:
        top = lerp(1780, 1010, p3)
        box = (60, top, W - 60, top + 800)
        photo_card(img, box, Z_SHOES, r=40, zoom=1.04, focus=(.5, .5), ring=A(RED2, .9, NAVY))
        d = ImageDraw.Draw(img)
    # prix
    p4 = eob(seg(t, 1.7, .55))
    if p4 > 0:
        y = lerp(1500, 828, p4)
        RR(d, [80, y, 610, y + 146], 30, fill=AMBER)
        T(d, (116, y + 36), "30 000 F", F(64, "Bold"), NAVY)
        T(d, (116, y + 106), "NEUVE · POINTURES 40 À 45", F(18, "SemiBold"), (120, 60, 0))
    flash(d, t, 0.42, .09)


def p02(img, d, t, dur):
    """REVEAL — nom + badges."""
    img.paste(glow_bg(t, RED2, .8), (0, 0))
    d = ImageDraw.Draw(img)
    p = eo(seg(t, .05, .5))
    T(d, (80, 150), "NIKE AIR MAX 95", F(76, "Bold"), A(WHITE, p, NAVY))
    T(d, (80, 250), "Neuve · pointures 40 à 45 · livrée avec son carton",
      F(28, "Regular"), A((255, 255, 255), .6 * p, NAVY))

    z = 1.02 + .06 * eo(seg(t, 0, dur))
    top = lerp(380, 360, eo(seg(t, 0, .6)))
    box = (60, top, W - 60, top + 900)
    photo_card(img, box, Z_SHOES, r=40, zoom=z, focus=(.5, .45), ring=A(RED2, .9, NAVY))
    d = ImageDraw.Draw(img)

    # badges
    x = 80
    for i, (lab, bg, fg) in enumerate([("NEUVE", AMBER, NAVY), ("AVEC CARTON", (255, 255, 255), NAVY),
                                      ("40 à 45", RED2, WHITE)]):
        pp = eob(seg(t, 1.0 + i * .13, .45))
        if pp > 0:
            y = 1350 + 40 * (1 - pp)
            a = A(bg, pp, NAVY)
            tw = TW(d, lab, F(26, "Bold"))
            RR(d, [x, y, x + tw + 52, y + 62], 31, fill=a)
            T(d, (x + 26, y + 31), lab, F(26, "Bold"), A(fg, pp, NAVY), anchor="lm")
            x += tw + 52 + 14

    # prix + lien
    p2 = eo(seg(t, 1.5, .5))
    if p2 > 0:
        T(d, (80, 1470), "30 000 F", F(96, "Bold"), A(AMBER, p2, NAVY))
        T(d, (W - 80, 1520), "sur perokado.com", F(26, "SemiBold"),
          A((255, 255, 255), .55 * p2, NAVY), anchor="ra")


def p03(img, d, t, dur):
    """DÉTAILS — 3 zooms annotés."""
    img.paste(core.bg_navy(), (0, 0))
    d = ImageDraw.Draw(img)
    dots(d, t, n=14, alpha=.05)
    T(d, (80, 130), "CE QUI CHANGE TOUT", F(56, "Bold"), WHITE)
    T(d, (80, 210), "Trois détails qui font la différence.", F(26, "Regular"), (150, 164, 182))

    rows = [
        (Z_AIR, "BULLES D'AIR VISIBLES", "Amorti Air Max au talon et à l'avant."),
        (Z_MESH, "MESH RESPIRANT", "Daim et mesh : léger, solide, respirant."),
        (Z_SOLE, "DAIM & COUTURES", "Les bandes suédées qui signent l'Air Max 95."),
    ]
    for i, (z, title, sub) in enumerate(rows):
        p = eob(seg(t, .2 + i * .5, .5))
        if p <= 0:
            continue
        y = 292 + i * 312 + 40 * (1 - p)
        photo_card(img, (80, y, 420, y + 262), z, r=26, zoom=1.06, ring=A(RED2, p, NAVY))
        d = ImageDraw.Draw(img)
        RR(d, [452, y, 1000, y + 262], 26, fill=A((255, 255, 255), .045 * p, NAVY))
        C(d, 486, y + 70, 6, fill=A(RED2, p, NAVY))
        T(d, (508, y + 52), title, F(33, "Bold"), A(WHITE, p, NAVY))
        T(d, (486, y + 132), sub, F(23, "Regular"), A((255, 255, 255), .62 * p, NAVY))

    # bandeau bas
    p2 = eo(seg(t, 1.9, .5))
    if p2 > 0:
        T(d, (80, 1244), "CE QUE VOUS RECEVEZ", F(22, "SemiBold"),
          A((255, 255, 255), .45 * p2, NAVY))
        x = 80
        for lab, bg, fg in [("NEUVE", AMBER, NAVY), ("CARTON D'ORIGINE", WHITE, NAVY),
                            ("40 à 45", RED2, WHITE)]:
            tw = TW(d, lab, F(24, "Bold"))
            RR(d, [x, 1292, x + tw + 48, 1354], 31, fill=A(bg, p2, NAVY))
            T(d, (x + 24, 1323), lab, F(24, "Bold"), A(fg, p2, NAVY), anchor="lm")
            x += tw + 48 + 16
        T(d, (80, 1400), "Pointures 40 à 45 · précisez la vôtre en note de commande.",
          F(24, "Regular"), A((255, 255, 255), .5 * p2, NAVY))


def p04(img, d, t, dur):
    """POINTURES — règle animée."""
    img.paste(glow_bg(t, AMBER, .3), (0, 0))
    d = ImageDraw.Draw(img)
    p = eo(seg(t, .05, .45))
    T(d, (80, 190), "DU 40 AU 45", F(86, "Bold"), A(WHITE, p, NAVY))
    T(d, (80, 318), "Six pointures disponibles, dans la même paire.",
      F(28, "Regular"), A((255, 255, 255), .6 * p, NAVY))

    # règle
    y0 = 560
    d.line([(120, y0), (W - 120, y0)], fill=(46, 60, 78), width=4)
    for i in range(6):
        pp = eob(seg(t, .4 + i * .12, .4))
        if pp <= 0:
            continue
        x = 120 + i * (W - 240) / 5
        h = 70 * pp
        d.line([(x, y0 - h), (x, y0)], fill=AMBER, width=6)
        C(d, x, y0 - h, 15, fill=A(AMBER, pp, NAVY))
        T(d, (x, y0 + 64), str(40 + i), F(54, "Bold"), A(WHITE, pp, NAVY), anchor="ma")

    # carte note
    p2 = eo(seg(t, 1.1, .5))
    if p2 > 0:
        RR(d, [80, 820, W - 80, 986], 30, fill=A((255, 255, 255), .05 * p2, NAVY))
        icon(d, "box", 158, 903, 32, A(AMBER, p2, NAVY), 6)
        T(d, (226, 862), "Neuve, dans son carton d'origine", F(34, "SemiBold"), A(WHITE, p2, NAVY))
        T(d, (226, 918), "Indiquez votre pointure dans la note de commande.",
          F(23, "Regular"), A((255, 255, 255), .55 * p2, NAVY))

    p3 = eo(seg(t, 1.45, .5))
    if p3 > 0:
        T(d, (80, 1076), "30 000 F", F(84, "Bold"), A(WHITE, p3, NAVY))
        T(d, (560, 1082), "Daloa 1 000 F", F(25, "SemiBold"), A(AMBER, p3, NAVY))
        T(d, (560, 1122), "périphérie 1 500 F", F(22, "Regular"),
          A((255, 255, 255), .5 * p3, NAVY))

    p4 = eob(seg(t, 1.8, .45))
    if p4 > 0:
        yy = 1216 + 26 * (1 - p4)
        RR(d, [80, yy, 610, yy + 84], 42, fill=A(RED2, .18 * p4, NAVY), outline=A(RED2, p4, NAVY), width=3)
        C(d, 130, yy + 42, 10, fill=A(RED2, p4, NAVY))
        T(d, (162, yy + 42), "Stock limité : 10 paires", F(27, "SemiBold"),
          A(WHITE, p4, NAVY), anchor="lm")
    p5 = eo(seg(t, 2.15, .5))
    if p5 > 0:
        T(d, (80, 1404), "Choisissez votre pointure, on s'occupe du reste.",
          F(30, "SemiBold"), A(WHITE, p5, NAVY))
        T(d, (80, 1462), "Commande en ligne, paiement mobile money, suivi par QR code.",
          F(24, "Regular"), A((255, 255, 255), .5 * p5, NAVY))


def p05(img, d, t, dur):
    """PRIX + livraison + paiement."""
    img.paste(glow_bg(t, AMBER, .5), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 170), "LE PRIX, SANS SURPRISE", F(26, "SemiBold"), (150, 164, 182))
    p = eio(seg(t, .05, .5))
    val = int(30000 * p)
    T(d, (80, 230), f"{val:,}".replace(",", " ") + " F", F(126, "Bold"), WHITE)
    T(d, (80, 400), "La paire, son carton, la pointure que vous choisissez.",
      F(26, "Regular"), A((255, 255, 255), .6, NAVY))

    # recapitulatif panier
    if t < .72:
        return
    y = 560
    RR(d, [80, y, W - 80, y + 470], 30, fill=(255, 255, 255))
    T(d, (120, y + 40), "RÉCAPITULATIF", F(22, "SemiBold"), (130, 138, 150))
    rows = [("Nike Air Max 95 · pointure 42", "30 000 F"),
            ("Livraison Daloa commune", "1 000 F"),
            ("Paiement mobile money", "0 F")]
    for i, (k, v) in enumerate(rows):
        yy = y + 100 + i * 74
        T(d, (120, yy), k, F(26, "Regular"), (40, 50, 66))
        T(d, (W - 120, yy), v, F(26, "SemiBold"), (20, 26, 38), anchor="ra")
        d.line([(120, yy + 46), (W - 120, yy + 46)], fill=(232, 236, 242), width=2)
    T(d, (120, y + 360), "TOTAL À PAYER", F(24, "SemiBold"), (110, 120, 134))
    T(d, (W - 120, y + 344), "31 000 F", F(58, "Bold"), (20, 26, 38), anchor="ra")

    p2 = eo(seg(t, 1.15, .5))
    if p2 > 0:
        T(d, (80, 1110), "PAYEZ COMME VOUS VOULEZ", F(24, "SemiBold"),
          A((255, 255, 255), .72 * p2, NAVY))
        x = 80
        for i, lab in enumerate(["Wave", "Orange", "MTN", "Moov", "Djamo"]):
            pp = eob(seg(t, 1.25 + i * .07, .4))
            if pp <= 0:
                continue
            tw = TW(d, lab, F(24, "SemiBold"))
            RR(d, [x, 1150, x + tw + 44, 1206], 28, fill=A((255, 255, 255), .16 * pp, NAVY))
            T(d, (x + 22, 1178), lab, F(24, "SemiBold"), A(WHITE, pp, NAVY), anchor="lm")
            x += tw + 58

    p3 = eo(seg(t, 1.8, .5))
    if p3 > 0:
        RR(d, [80, 1280, W - 80, 1400], 26, fill=A((18, 161, 80), .16 * p3, NAVY))
        icon(d, "truck", 140, 1340, 26, A(GREEN2, p3, NAVY), 6)
        T(d, (200, 1322), "Livré à Daloa en 1 000 F · périphérie 1 500 F",
          F(24, "Regular"), A(WHITE, p3, NAVY))


def p06(img, d, t, dur):
    """CARTON — preuve produit."""
    img.paste(core.bg_navy(), (0, 0))
    d = ImageDraw.Draw(img)
    p = eo(seg(t, .05, .5))
    T(d, (80, 150), "DANS SON CARTON", F(70, "Bold"), A(WHITE, p, NAVY))
    T(d, (80, 250), "Neuve, jamais portée, avec la boîte d'origine.",
      F(28, "Regular"), A((255, 255, 255), .6 * p, NAVY))

    z = 1.02 + .04 * eo(seg(t, 0, dur))
    photo_card(img, (60, 366, W - 60, 986), (150, 100, 850, 548), r=40, zoom=z,
               focus=(.5, .5), ring=A(AMBER, .85, NAVY))
    d = ImageDraw.Draw(img)

    # tampon
    p2 = eob(seg(t, .8, .5))
    if p2 > 0:
        yy = 1050 + 26 * (1 - p2)
        RR(d, [W - 500, yy, W - 80, yy + 96], 48, fill=A(AMBER, p2, NAVY))
        T(d, (W - 290, yy + 48), "CARTON INCLUS", F(31, "Bold"), A(NAVY, p2, NAVY), anchor="mm")

    p3 = eo(seg(t, 1.15, .5))
    if p3 > 0:
        T(d, (80, 1084), "Photo du produit, sans retouche.", F(24, "Regular"),
          A((255, 255, 255), .5 * p3, NAVY))

    p4 = eo(seg(t, 1.45, .5))
    if p4 > 0:
        RR(d, [80, 1176, W - 80, 1376], 30, fill=A((255, 255, 255), .05 * p4, NAVY))
        icon(d, "shield", 166, 1276, 34, A(GREEN2, p4, NAVY), 6)
        T(d, (244, 1236), "Paiement sécurisé", F(33, "SemiBold"), A(WHITE, p4, NAVY))
        T(d, (244, 1292), "Vous validez sur votre téléphone, en 5 secondes.",
          F(23, "Regular"), A((255, 255, 255), .55 * p4, NAVY))

    p5 = eo(seg(t, 1.9, .5))
    if p5 > 0:
        T(d, (80, 1460), "Livré à Daloa, ou expédié partout en Côte d'Ivoire.",
          F(28, "SemiBold"), A((255, 255, 255), .8 * p5, NAVY))


def p07(img, d, t, dur):
    """STOCK — 10 paires."""
    img.paste(glow_bg(t, RED2, .7), (0, 0))
    d = ImageDraw.Draw(img)
    T(d, (80, 190), "STOCK LIMITÉ", F(26, "SemiBold"), (255, 170, 160))
    p = eob(seg(t, .1, .6))
    if p > 0:
        T(d, (74, 236), "10", F(int(268 * (.85 + .15 * p)), "Bold"), A(WHITE, p, NAVY))
        T(d, (84, 654), "paires disponibles", F(58, "Bold"), A((255, 255, 255), .92 * p, NAVY))
        T(d, (84, 730), "toutes pointures confondues", F(26, "Regular"),
          A((255, 255, 255), .55 * p, NAVY))

    # 10 pastilles
    for i in range(10):
        pp = eob(seg(t, .5 + i * .06, .35))
        if pp <= 0:
            continue
        col, row = i % 5, i // 5
        x = 106 + col * 208
        y = 900 + row * 180
        C(d, x, y, 62 * pp, fill=A(RED2, .2 * pp, NAVY), outline=A(RED2, pp, NAVY), width=4)
        icon(d, "check", x, y, 24 * pp, A(WHITE, pp, NAVY), 7)

    p2 = eo(seg(t, 1.9, .5))
    if p2 > 0:
        RR(d, [80, 1270, W - 80, 1420], 28, fill=A((255, 255, 255), .05 * p2, NAVY))
        icon(d, "box", 160, 1345, 32, A(AMBER, p2, NAVY), 6)
        T(d, (230, 1308), "Stock réel, mis à jour sur la fiche.", F(28, "SemiBold"),
          A(WHITE, p2, NAVY))
        T(d, (230, 1362), "Quand c'est vendu, c'est retiré.", F(24, "Regular"),
          A((255, 255, 255), .5 * p2, NAVY))

    p3 = eo(seg(t, 2.4, .5))
    if p3 > 0:
        T(d, (80, 1490), "Ne laissez pas passer la bonne pointure.", F(32, "SemiBold"),
          A(AMBER, p3, NAVY))


def p08(img, d, t, dur):
    """CTA — QR + URL."""
    img.paste(glow_bg(t, AMBER, .7), (0, 0))
    d = ImageDraw.Draw(img)
    p = eo(seg(t, .05, .45))
    T(d, (80, 170), "COMMANDEZ MAINTENANT", F(64, "Bold"), A(WHITE, p, NAVY))
    T(d, (80, 270), "La fiche est en ligne, le paiement prend 5 secondes.",
      F(26, "Regular"), A((255, 255, 255), .6 * p, NAVY))

    # QR
    p2 = eob(seg(t, .35, .55))
    if p2 > 0:
        q = 620
        x, y = (W - q) / 2, 420
        RR(d, [x - 34, y - 34, x + q + 34, y + q + 34], 44, fill=WHITE)
        img.paste(QR.resize((q, q), Image.LANCZOS), (int(x), int(y)))
        d = ImageDraw.Draw(img)
        T(d, (W / 2, y + q + 90), "Scannez : la fiche s'ouvre", F(28, "SemiBold"),
          A(WHITE, p2, NAVY), anchor="ma")

    p3 = eo(seg(t, 1.1, .5))
    if p3 > 0:
        T(d, (W / 2, 1330), "perokado.com", F(72, "Bold"), A(AMBER, p3, NAVY), anchor="ma")
        T(d, (W / 2, 1430), "Rayon Mode  ·  Nike Air Max 95", F(30, "Regular"),
          A((255, 255, 255), .65 * p3, NAVY), anchor="ma")

    p4 = eo(seg(t, 1.8, .5))
    if p4 > 0:
        RR(d, [150, 1540, W - 150, 1652], 56, fill=A((255, 255, 255), .08 * p4, NAVY))
        icon(d, "chat", 220, 1596, 24, A(GREEN2, p4, NAVY), 4)
        T(d, (272, 1596), WA, F(32, "SemiBold"), A(WHITE, p4, NAVY), anchor="lm")


def p09(img, d, t, dur):
    """FIN — marque."""
    img.paste(core.bg_navy(), (0, 0))
    d = ImageDraw.Draw(img)
    p = eob(seg(t, .05, .6))
    if p > 0:
        s = 150 * (.9 + .1 * p)
        RR(d, [W / 2 - s / 2, 520 - s / 2, W / 2 + s / 2, 520 + s / 2], int(s * .3), fill=A(AMBER, p, NAVY))
        T(d, (W / 2, 520), "P", F(int(s * .78), "Bold"), A(NAVY, p, NAVY), anchor="mm")
    p2 = eo(seg(t, .35, .5))
    if p2 > 0:
        T(d, (W / 2, 660), "PEROKADO", F(34, "Bold"), A(WHITE, p2, NAVY), anchor="ma")
    p3 = eo(seg(t, .55, .55))
    if p3 > 0:
        T(d, (W / 2, 760), "Commandez en ligne,", F(76, "Bold"), A(WHITE, p3, NAVY), anchor="ma")
        T(d, (W / 2, 856), "on livre chez vous.", F(76, "Bold"), A(AMBER, p3, NAVY), anchor="ma")
    p4 = eo(seg(t, .95, .5))
    if p4 > 0:
        T(d, (W / 2, 990), "Daloa · Côte d'Ivoire", F(30, "Regular"),
          A((255, 255, 255), .55 * p4, NAVY), anchor="ma")
    p5 = eo(seg(t, 1.25, .5))
    if p5 > 0:
        RR(d, [110, 1120, W - 110, 1240], 60, fill=A((255, 255, 255), .07 * p5, NAVY))
        icon(d, "chat", 190, 1180, 26, A(GREEN2, p5, NAVY), 4)
        T(d, (250, 1180), WA, F(34, "SemiBold"), A(WHITE, p5, NAVY), anchor="lm")
    p6 = eo(seg(t, 1.5, .5))
    if p6 > 0:
        T(d, (W / 2, 1330), "perokado.com", F(54, "Bold"), A(AMBER, p6, NAVY), anchor="ma")
        T(d, (W / 2, 1410), "Achat · Vente · Livraison", F(24, "Regular"),
          A((255, 255, 255), .45 * p6, NAVY), anchor="ma")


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
    """micro flash + liseré au changement de plan"""
    if idx == 0:
        return
    if t < .06:
        d.rectangle([0, 0, W, H], fill=A(WHITE, .35 * (1 - t / .06), NAVY))


def render_frame(t, tl=None):
    tl = tl or build_timeline()[0]
    sc = next(s for s in tl if s["start"] <= t < s["start"] + s["dur"])
    img = core.bg_navy().copy()
    d = ImageDraw.Draw(img)
    local = t - sc["start"]
    sc["fn"](img, d, local, sc["dur"])
    d = ImageDraw.Draw(img)
    cut(d, local, tl.index(sc))
    img = subtitle(img, t)
    d = ImageDraw.Draw(img)
    hud(d, t)
    if t < .4:
        img = Image.blend(Image.new("RGB", (W, H), (0, 0, 0)), img, t / .4)
    if t > DUR - .6:
        img = Image.blend(img, Image.new("RGB", (W, H), (0, 0, 0)), clamp((t - (DUR - .6)) / .6))
    return img


def preview(times, outdir="/tmp/promo"):
    os.makedirs(outdir, exist_ok=True)
    tl, _ = build_timeline()
    for tt in times:
        render_frame(tt, tl).save(os.path.join(outdir, f"p_{tt:05.2f}.png"))
        print("preview", tt, next(s["name"] for s in tl if s["start"] <= tt < s["start"] + s["dur"]))


def render(out=None, audio=None, quiet=False):
    tl, total = build_timeline()
    out = out or os.path.join(OUT, "PEROKADO-AirMax95-30s-1080x1920.mp4")
    audio = audio or os.path.join(BUILD, "promo_airmax.wav")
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
            print(f"frame {f}/{n}  {int(time.time() - t0)}s", flush=True)
    proc.stdin.close()
    err = proc.stderr.read().decode()[-1500:]
    proc.wait()
    print("done", out, round(time.time() - t0, 1), "s", err if proc.returncode else "")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "preview":
        preview([float(x) for x in a[1:]])
    elif a and a[0] == "nosound":
        render(audio="/nonexistent")
    else:
        render()
