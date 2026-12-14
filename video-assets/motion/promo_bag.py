"""PEROKADO — spot 20 s « Sac à Main Quatre Boucles — Bordeaux » (full motion design, 9:16).

Même grammaire que les spots Air Max 95 / Casio Edifice : hook, reveal, détails,
coloris, prix, CTA QR — thème clair crème + bordeaux, la photo du commerçant est
le seul visuel produit, tout le reste est dessiné image par image à 30 i/s.

  python3 video-assets/motion/promo_bag.py preview 1.0 4.0 8.0 11.0 14.5 18.0
  python3 video-assets/motion/promo_bag.py            # rendu complet
"""
import os
import sys
import json
import time
import subprocess

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(os.path.dirname(HERE), "build")
OUT = os.path.abspath(os.path.join(os.path.dirname(HERE), "..", "video-perokado"))
ASSETS = os.path.join(HERE, "assets")
sys.path.insert(0, HERE)
from core import *          # noqa: F401,F403
import core                  # noqa: E402
import imageio_ffmpeg        # noqa: E402

os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
DUR = 20.0

# ------------------------------------------------------------------ config
PRODUIT = "SAC QUATRE BOUCLES"
SOUS = "Cuir grainé · Bordeaux"
PRIX = 15000
LIVRAISON = 1000
URL = "perokado.com"
WA = "+225 05 01 30 33 43"
COLORIS = [("Bordeaux", (122, 31, 48)), ("Vert forêt", (26, 78, 54)), ("Noir", (26, 26, 28))]

CREAM = (247, 244, 239)
CREAM2 = (233, 226, 214)
NAVY = (19, 25, 33)
INK = (33, 40, 50)
MUTED = (118, 126, 138)
LINE = (214, 208, 198)
WHITE2 = (252, 251, 248)
AMBER2 = (255, 153, 0)
AMBER_D = (140, 78, 0)
WINE = (122, 31, 48)
WINE_D = (86, 19, 33)
WINE_L = (170, 76, 96)
GREEN = (16, 122, 66)

SRC = Image.open(os.path.join(ASSETS, "sac-bordeaux.jpg")).convert("RGB")
QR = Image.open(os.path.join(ASSETS, "qr-mode.png")).convert("RGB")

# zones dans la photo 2160 x 2160
Z_SCENE = (20, 150, 1940, 2030)
Z_BAG = (570, 185, 1945, 2010)
Z_BUCK = (575, 1080, 1700, 1305)
Z_HANDLE = (790, 195, 1290, 940)
Z_WALLET = (105, 1390, 790, 1880)
Z_CARDS = (480, 1700, 1075, 1990)
Z_ACC = (60, 1340, 1100, 2010)
Z_SIDE = (1470, 980, 1935, 1830)
Z_TOP = (700, 620, 1560, 1060)

CUES = []
_cp = os.path.join(ASSETS, "vo-sac", "cues.json")
if os.path.exists(_cp):
    with open(_cp, encoding="utf-8") as _f:
        CUES = json.load(_f)


# ------------------------------------------------------------------ helpers
_BG = {}


def cream_bg():
    """fond crème, halo chaud en haut, fines diagonales, cache mémoire."""
    if "c" in _BG:
        return _BG["c"].copy()
    w, h = W // 4, H // 4
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.stack([np.full((h, w), 247.0), np.full((h, w), 243.0), np.full((h, w), 238.0)], -1)
    grad = (yy / h)[..., None] * np.array([-10.0, -12.0, -14.0])
    base = base + grad
    d = np.sqrt(((xx - w * .5) / (w * .62)) ** 2 + ((yy - h * .14) / (h * .5)) ** 2)
    light = np.clip(1 - d, 0, 1) ** 2 * 12.0
    base = base + light[..., None] * np.array([1.0, .95, .88])
    im = Image.fromarray(np.clip(base, 0, 255).astype("uint8")).resize((W, H), Image.BICUBIC)
    d2 = ImageDraw.Draw(im)
    for x in range(-500, W + 600, 88):
        d2.line([(x, 0), (x - 300, H)], fill=(240, 233, 224), width=2)
    _BG["c"] = im
    return im.copy()


def pc(img, box, zone, r=34, zoom=1.0, focus=(.5, .5), shade=0.0, ring=None, ring_w=3):
    """photo produit recadrée dans une carte arrondie."""
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    crop = SRC.crop(zone) if zone else SRC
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


def pill(d, x, y, label, fg=NAVY, bg=CREAM2, h=52, pad=22, font=None):
    f = font or F(21, "SemiBold")
    tw = TW(d, label, f)
    RR(d, [x, y, x + tw + pad * 2, y + h], h // 2, fill=bg)
    T(d, (x + pad, y + h / 2 + 1), label, f, fg, anchor="lm")
    return x + tw + pad * 2


def money(v):
    return f"{v:,}".replace(",", " ") + " F"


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
    if not CUES or t >= DUR - .2:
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
    y1 = 1690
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


def flash(d, t, at, dur=.09, color=(255, 255, 255)):
    p = seg(t, at, dur)
    if 0 < p < 1:
        d.rectangle([0, 0, W, H], fill=A(color, .6 * (1 - p), CREAM))


def swatch(d, cx, cy, r, color, label, p=1.0, active=False):
    C(d, cx, cy, r + 6, fill=A(color, .16 * p, CREAM))
    C(d, cx, cy, r, fill=A(color, p, CREAM), outline=A(NAVY, .10 * p, color), width=2)
    if active:
        C(d, cx, cy, r + 10, outline=A(WINE, .55 * p, CREAM), width=3)
    T(d, (cx, cy + r + 34), label, F(22, "SemiBold"), A(INK, .9 * p, CREAM), anchor="mm")


# ------------------------------------------------------------------ scenes
def p01(img, d, t, dur):
    """HOOK — le sac qu'on remarque."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    pl = eo(seg(t, .05, .35))
    if pl > 0:
        T(d, (80, 150), "N O U V E A U   ·   D A L O A", F(22, "Bold"), A(MUTED, .95 * pl, CREAM))
    p1 = eo(seg(t, .18, .45))
    if p1 > 0:
        y = lerp(430, 300, p1)
        T(d, (80, y), "LE SAC", F(96, "Bold"), A(NAVY, p1, CREAM))
    p2 = eob(seg(t, .55, .5))
    if p2 > 0:
        s = 1 + .26 * (1 - p2)
        T(d, (78, 408), "QU'ON REMARQUE.", F(int(84 * s), "Bold"), A(WINE, min(1, p2 * 1.25), CREAM))
    p3 = eob(seg(t, .95, .85))
    if p3 > 0:
        y = lerp(1820, 560, p3)
        pc(img, (70, y, W - 70, y + 880), Z_SCENE, r=36, zoom=1.02, focus=(.52, .46),
           ring=(206, 198, 186))
        d = ImageDraw.Draw(img)
    p4 = eob(seg(t, 1.55, .5))
    if p4 > 0:
        y = lerp(1600, 1490, p4)
        w = 470
        RR(d, [W / 2 - w / 2, y, W / 2 + w / 2, y + 132], 26, fill=WINE)
        T(d, (W / 2, y + 44), money(PRIX), F(52, "Bold"), CREAM, anchor="mm")
        T(d, (W / 2, y + 96), "BORDEAUX · CUIR GRAINÉ", F(17, "Bold"), (243, 205, 213), anchor="mm")
    flash(d, t, .42)


def p02(img, d, t, dur):
    """FAÇADE — quatre boucles carrées."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p1 = eo(seg(t, .05, .45))
    if p1 > 0:
        T(d, (80, 120), "LA SIGNATURE", F(24, "Bold"), A(WINE, p1, CREAM))
        T(d, (80, 176), "QUATRE BOUCLES", F(64, "Bold"), A(NAVY, p1, CREAM))
        T(d, (82, 260), "Carrées, ton sur ton, sur bandes verticales.",
          F(24, "Regular"), A(MUTED, p1, CREAM))
    p3 = eob(seg(t, .25, .8))
    if p3 > 0:
        y = lerp(1500, 350, p3)
        z = 1.0 + .04 * clamp((t - .9) / 2.6)
        pc(img, (78, y, W - 78, y + 900), Z_BAG, r=34, zoom=z, focus=(.5, .30),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
    pb = eob(seg(t, .95, .5))
    if pb > 0:
        y = 1290
        card(d, [80, y, W - 80, y + 118], 26, (243, 236, 232), (226, 214, 208))
        pc(img, (104, y + 20, 224, y + 98), Z_BUCK, r=16, zoom=1.12)
        d = ImageDraw.Draw(img)
        T(d, (252, y + 42), "4 boucles carrées", F(27, "Bold"), A(WINE, pb, (243, 236, 232)))
        T(d, (252, y + 78), "Chacune sur sa bande cousue.", F(21, "Regular"),
          A(MUTED, pb, (243, 236, 232)))
    p5 = eo(seg(t, 1.5, .45))
    if p5 > 0:
        x = 80
        for lab in ["CUIR GRAINÉ", "RABAT À PASSEPOIL"]:
            x = pill(d, x, 1440, lab, WINE, (243, 236, 232)) + 14
    flash(d, t, .30)


def p03(img, d, t, dur):
    """TOUS LES CÔTÉS — façade, profil, dessus."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p1 = eo(seg(t, .05, .4))
    if p1 > 0:
        T(d, (80, 130), "TOUS LES CÔTÉS", F(58, "Bold"), A(NAVY, p1, CREAM))
        T(d, (82, 210), "Façade, profil, dessus : aucun angle oublié.",
          F(24, "Regular"), A(MUTED, p1, CREAM))
    items = [(Z_BAG, "FAÇADE", "Quatre boucles"),
             (Z_SIDE, "PROFIL", "Soufflet + mousqueton"),
             (Z_TOP, "DESSUS", "Anse + rabat")]
    cw, gap = 296, 22
    x = 80
    for i, (zone, title, sub) in enumerate(items):
        p = eob(seg(t, .22 + i * .28, .55))
        if p <= 0:
            continue
        y = lerp(1450, 360, p)
        pc(img, (x, y, x + cw, y + 400), zone, r=26, zoom=1.0, focus=(.5, .5),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
        T(d, (x + cw / 2, y + 432), title, F(24, "Bold"), A(NAVY, p, CREAM), anchor="mm")
        T(d, (x + cw / 2, y + 466), sub, F(18, "Regular"), A(MUTED, p, CREAM), anchor="mm")
        x += cw + gap
    p4 = eob(seg(t, 1.25, .55))
    if p4 > 0:
        y = 960
        pc(img, (80, y, W - 80, y + 430), Z_SIDE, r=30, zoom=1.05, focus=(.5, .45),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
        card(d, [80, y + 452, W - 80, y + 556], 24, (243, 236, 232), (226, 214, 208))
        T(d, (W / 2, y + 504), "Mousqueton doré : la bandoulière se clipse.",
          F(24, "SemiBold"), A(INK, p4, (243, 236, 232)), anchor="mm")
    flash(d, t, .24)


def p04(img, d, t, dur):
    """COLORIS — bordeaux, vert forêt, noir."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p1 = eo(seg(t, .05, .4))
    if p1 > 0:
        T(d, (80, 130), "TROIS COLORIS", F(58, "Bold"), A(NAVY, p1, CREAM))
        T(d, (82, 210), "Le même sac, en bordeaux, vert forêt ou noir.",
          F(24, "Regular"), A(MUTED, p1, CREAM))
    p2 = eob(seg(t, .2, .7))
    if p2 > 0:
        y = lerp(1350, 320, p2)
        pc(img, (130, y, W - 130, y + 700), Z_BAG, r=32, zoom=1.0, focus=(.5, .26),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
    p3 = eo(seg(t, .75, .5))
    if p3 > 0:
        xs = [W / 2 - 250, W / 2, W / 2 + 250]
        for i, (lab, col) in enumerate(COLORIS):
            pi = eo(seg(t, .75 + i * .16, .4))
            if pi > 0:
                swatch(d, xs[i], 1180, 46, col, lab, pi, active=(i == 0))
    p4 = eo(seg(t, 1.35, .45))
    if p4 > 0:
        x = 80
        for lab in ["POCHETTE ENVELOPPE", "PORTE-CARTES", "BANDOULIÈRE"]:
            x = pill(d, x, 1400, lab, NAVY, (240, 234, 224), h=50) + 12
    flash(d, t, .22)


def p05(img, d, t, dur):
    """PRIX — 15 000 F, livraison, accessoires assortis."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p1 = eo(seg(t, .03, .35))
    if p1 > 0:
        T(d, (80, 120), "LE PRIX, SANS SURPRISE", F(50, "Bold"), A(NAVY, p1, CREAM))
    p2 = eob(seg(t, .10, .5))
    if p2 > 0:
        s2 = 1 + .12 * (1 - p2)
        T(d, (78, 206), money(PRIX), F(int(112 * s2), "Bold"), A(WINE, p2, CREAM))
        T(d, (80, 344), "pochette + porte-cartes assortis inclus",
          F(24, "Regular"), A(MUTED, p2, CREAM))
    p3 = eob(seg(t, .22, .6))
    if p3 > 0:
        y = lerp(1320, 430, p3)
        pc(img, (80, y, W - 80, y + 580), Z_ACC, r=28, zoom=1.02, focus=(.5, .5),
           ring=(208, 201, 189))
        d = ImageDraw.Draw(img)
        T(d, (88, y + 604), "Pochette enveloppe + porte-cartes assortis",
          F(23, "SemiBold"), A(INK, p3, CREAM))
    p4 = eob(seg(t, .62, .5))
    if p4 > 0:
        y = 1100
        card(d, [80, y, W - 80, y + 150], 26, (243, 236, 232), (226, 214, 208))
        T(d, (112, y + 46), "Livraison Daloa", F(26, "SemiBold"), A(INK, p4, (243, 236, 232)))
        T(d, (W - 112, y + 46), money(LIVRAISON), F(34, "Bold"), A(WINE, p4, (243, 236, 232)),
          anchor="ra")
        T(d, (112, y + 100), "Paiement Wave, Orange Money, MTN, Moov, Djamo.",
          F(21, "Regular"), A(MUTED, p4, (243, 236, 232)))
    p5 = eo(seg(t, .95, .4))
    if p5 > 0:
        card(d, [80, 1290, W - 80, 1390], 24, WHITE2, (226, 214, 208))
        T(d, (112, 1340), "Disponible en bordeaux, vert forêt et noir.",
          F(25, "SemiBold"), A(INK, p5, WHITE2), anchor="lm")
    flash(d, t, .12)


def p06(img, d, t, dur):
    """CTA — QR, site, WhatsApp."""
    img.paste(cream_bg(), (0, 0))
    d = ImageDraw.Draw(img)
    p0 = eo(seg(t, .03, .35))
    if p0 > 0:
        T(d, (80, 120), "COMMANDEZ MAINTENANT", F(50, "Bold"), A(NAVY, p0, CREAM))
        T(d, (82, 196), "Le sac part de Daloa, on livre chez vous.",
          F(23, "Regular"), A(MUTED, p0, CREAM))
    p = eob(seg(t, .15, .6))
    if p > 0:
        s = lerp(820, 700, min(1, p))
        box = (W / 2 - s / 2, 290, W / 2 + s / 2, 290 + s)
        card(d, box, 34, WHITE2, (222, 214, 201), 3)
        q = int(s - 92)
        img.paste(QR.resize((q, q), Image.LANCZOS), (int(W / 2 - q / 2), 336))
        d = ImageDraw.Draw(img)
    p2 = eo(seg(t, .7, .4))
    if p2 > 0:
        T(d, (W / 2, 1042), "Scannez : le rayon Mode s'ouvre", F(26, "SemiBold"),
          A(INK, .82 * p2, CREAM), anchor="mm")
        T(d, (W / 2, 1120), URL, F(76, "Bold"), A(WINE, p2, CREAM), anchor="mm")
        T(d, (W / 2, 1186), "Rayon Mode · Sacs à main", F(24, "Regular"),
          A(MUTED, p2, CREAM), anchor="mm")
    p4 = eo(seg(t, 1.15, .45))
    if p4 > 0:
        card(d, [W / 2 - 340, 1260, W / 2 + 340, 1352], 45, (240, 234, 224), (222, 214, 201))
        T(d, (W / 2, 1306), f"WhatsApp  {WA}", F(27, "Bold"), A(NAVY, p4, CREAM), anchor="mm")
        T(d, (W / 2, 1410), "Bordeaux · vert forêt · noir", F(22, "Regular"),
          A(MUTED, p4, CREAM), anchor="mm")


SCENES = [(p01, 3.0), (p02, 3.7), (p03, 3.0), (p04, 3.0), (p05, 3.5), (p06, 3.8)]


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
        img = Image.blend(img, Image.new("RGB", (W, H), CREAM), clamp((t - (DUR - .6)) / .6))
    return img


def preview(times, outdir="/tmp/bag"):
    os.makedirs(outdir, exist_ok=True)
    tl, _ = build_timeline()
    for tt in times:
        render_frame(tt, tl).save(os.path.join(outdir, f"p_{tt:05.2f}.png"))
        print("preview", tt, next(s["name"] for s in tl if s["start"] <= tt < s["start"] + s["dur"]))


def render(out=None, audio=None, quiet=False):
    tl, total = build_timeline()
    out = out or os.path.join(OUT, "PEROKADO-SacBordeaux-20s-1080x1920.mp4")
    audio = audio or os.path.join(BUILD, "promo_sac.wav")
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
