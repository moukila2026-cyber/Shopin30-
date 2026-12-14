"""PEROKADO — « LA COLLECTION » : spot 30 s Timberland 6-Inch (full motion design).

Aucun diaporama : chaque coloris est posé dans une **vitrine** qui tourne en
perspective 3D (lacet, tangage), avec un travelling continu à l'intérieur de la
photo, un reflet de verre qui balaie et une ombre portée. Fond noir, or, ivoire.

  python3 video-assets/motion/promo_boots.py preview 1.6 5.2 11.0 16.0 21.0 26.0
  python3 video-assets/motion/promo_boots.py           # rendu complet

Les 13 photos produit du commerçant sont le seul visuel : le décor, la lumière,
les ombres, la typographie et tous les mouvements sont calculés image par image.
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
from core import F, T, TW, RR, A, seg, eo, eob, eio, lerp, clamp   # noqa: E402
import imageio_ffmpeg                                              # noqa: E402

os.makedirs(OUT, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
DUR = 30.0
W, H = 1080, 1920

# ------------------------------------------------------------------ palette
INK = (9, 9, 10)
INK2 = (20, 19, 20)
GOLD = (198, 160, 92)
GOLD_L = (235, 208, 156)
GOLD_D = (120, 94, 52)
IVORY = (243, 238, 228)
GREY = (126, 121, 114)

PRIX = 45000
URL = "perokado.com"
WA = "+225 05 01 30 33 43"

ITEMS = [
    ("flag", "DRAPEAU AMÉRICAIN"),
    ("olive", "OLIVE"),
    ("rouge", "ROUGE"),
    ("marine", "MARINE"),
    ("patchwork", "PATCHWORK"),
    ("blanc", "BLANC"),
    ("noir", "NOIR"),
    ("gris", "GRIS"),
    ("miel", "MIEL"),
    ("bicolore", "BICOLORE"),
    ("blanc-noir", "BLANC COL NOIR"),
    ("camo", "CAMOUFLAGE"),
    ("brun", "MARRON FONCÉ"),
]
BOOTS = {}
BOOTS_BLUR = {}
for key, _ in ITEMS:
    im = Image.open(os.path.join(ASSETS, "boots", key + ".jpg")).convert("RGB")
    BOOTS[key] = im
    BOOTS_BLUR[key] = im.filter(ImageFilter.GaussianBlur(7))

CUES = []
_cp = os.path.join(ASSETS, "vo-boots", "cues.json")
if os.path.exists(_cp):
    with open(_cp, encoding="utf-8") as f:
        CUES = json.load(f)

# ------------------------------------------------------------------ géométrie 3D
def homography(src, dst):
    """H (3x3) qui envoie les 4 points src sur les 4 points dst."""
    A_ = []
    b = []
    for (x, y), (u, v) in zip(src, dst):
        A_.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        b.append(u)
        A_.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        b.append(v)
    h = np.linalg.solve(np.array(A_, dtype=np.float64), np.array(b, dtype=np.float64))
    return np.array([[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1.0]])


def project(cx, cy, pw, ph, yaw=0.0, pitch=0.0, dist=None):
    """4 coins du panneau (sens horaire, haut-gauche d'abord) après rotation 3D."""
    dist = dist or pw * 3.2
    ca, sa = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    out = []
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x = sx * pw / 2
        y = sy * ph / 2
        z = 0.0
        # lacet (axe vertical)
        X = x * ca
        z += x * sa
        # tangage (axe horizontal)
        Y = y * cp
        z += y * sp
        k = dist / (dist + z)
        out.append((cx + X * k, cy + Y * k))
    return out


def _mask_poly(size, quad, feather=1.6):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(quad, fill=255)
    if feather:
        m = m.filter(ImageFilter.GaussianBlur(feather))
    return m


_GRADE = {}


def _grade(cx, cy):
    """masque radial : net au centre du sujet, flou + sombre sur les bords."""
    w, h = cx.size
    key = (w, h)
    m = _GRADE.get(key)
    if m is None:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        r = np.sqrt(((xx / w - .5) / .62) ** 2 + ((yy / h - .60) / .70) ** 2)
        k = np.clip((r - .40) / .52, 0, 1) ** 1.25
        mk = np.clip(1 - k * .55, 0, 1)
        dark = np.clip(1 - k * .82, 0, 1)
        m = (Image.fromarray((mk * 255).astype("uint8")).convert("L"),
             Image.fromarray((dark * 255).astype("uint8")).convert("L"))
        _GRADE[key] = m
    sharp_m, dark_m = m
    out = Image.composite(cx, cy, sharp_m)                       # bords flous
    return Image.composite(out, Image.new("RGB", (w, h), (7, 7, 8)), dark_m)


def src_crop(key, box, aspect, zoom=1.0):
    """recadre la photo sur `box` (normalisé) au format demandé."""
    im = BOOTS[key]
    sw, sh = im.size
    x0, y0, x1, y1 = box
    bw, bh = (x1 - x0) * sw, (y1 - y0) * sh
    cx, cy = (x0 + x1) / 2 * sw, (y0 + y1) / 2 * sh
    # couverture du format
    if bw / bh > aspect:
        bw = bh * aspect
    else:
        bh = bw / aspect
    bw /= zoom
    bh /= zoom
    l = max(0, min(sw - bw, cx - bw / 2))
    t = max(0, min(sh - bh, cy - bh / 2))
    return (int(l), int(t), int(l + bw), int(t + bh))


def panel(canvas, key, cx, cy, pw, ph, box=None, yaw=0.0, pitch=0.0, zoom=1.0,
          drift=(0.0, 0.0), sheen=None, border=True, shadow=True, alpha=1.0,
          dim=0.0, radius=6, mirror=False):
    """pose une vitrine 3D (photo + reflet + filet doré + ombre) sur le canvas."""
    if alpha <= 0 or pw < 6 or ph < 6:
        return
    box = box or (0.26, 0.40, 1.0, 1.0)
    aspect = pw / ph
    rect = src_crop(key, box, aspect, zoom)
    lw = int(min(1000, max(120, pw * 1.35)))
    lh = int(max(60, lw / aspect))
    im = BOOTS[key].crop(rect).resize((lw, lh), Image.LANCZOS)
    im_b = BOOTS_BLUR[key].crop(rect).resize((lw, lh), Image.LANCZOS)
    if mirror:                                   # la botte montre son autre profil
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
        im_b = im_b.transpose(Image.FLIP_LEFT_RIGHT)
    im = _grade(im, im_b)
    if dim > 0:
        im = Image.blend(im, Image.new("RGB", im.size, (10, 10, 11)), dim)
    if sheen is not None and sheen > 0:
        ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
        d2 = ImageDraw.Draw(ov)
        band = int(lw * .34)
        pos = int(lerp(-band, lw + band, sheen))
        for i in range(band):
            a = int(70 * math.sin(math.pi * i / band) ** 1.4)
            if a <= 0:
                continue
            d2.line([(pos + i, 0), (pos + i - int(lh * .45), lh)],
                    fill=(255, 250, 238, a), width=2)
        im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")

    quad = project(cx, cy, pw, ph, yaw, pitch)
    xs = [p[0] for p in quad]
    ys = [p[1] for p in quad]
    pad = 6
    bx0, by0 = int(min(xs)) - pad, int(min(ys)) - pad
    bx1, by1 = int(max(xs)) + pad, int(max(ys)) + pad
    bx0c, by0c = max(0, bx0), max(0, by0)
    bx1c, by1c = min(W, bx1), min(H, by1)
    if bx1c - bx0c < 8 or by1c - by0c < 8:
        return
    size = (bx1c - bx0c, by1c - by0c)
    lquad = [(p[0] - bx0c, p[1] - by0c) for p in quad]
    local = [(0, 0), (lw, 0), (lw, lh), (0, lh)]
    Hm = homography(lquad, local)          # canvas -> image locale
    coeffs = (Hm[0, 0], Hm[0, 1], Hm[0, 2], Hm[1, 0], Hm[1, 1], Hm[1, 2], Hm[2, 0], Hm[2, 1])
    warped = im.transform(size, Image.PERSPECTIVE, coeffs, Image.BICUBIC)
    mask = _mask_poly(size, lquad)

    if shadow:
        sh = Image.new("RGBA", size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).polygon([(x + 10, y + 26) for x, y in lquad], fill=(0, 0, 0, 190))
        sh = sh.filter(ImageFilter.GaussianBlur(18))
        region = canvas.crop((bx0c, by0c, bx1c, by1c)).convert("RGBA")
        canvas.paste(Image.alpha_composite(region, sh).convert("RGB"), (bx0c, by0c))

    if alpha < 1:
        mask = mask.point(lambda v: int(v * alpha))
    region = canvas.crop((bx0c, by0c, bx1c, by1c)).convert("RGBA")
    canvas.paste(warped, (bx0c, by0c), mask)

    if border and alpha > .18:
        d = ImageDraw.Draw(canvas)
        a = int(150 * alpha)
        col = A(GOLD, a / 255, (20, 19, 20))
        d.line(list(quad) + [quad[0]], fill=col, width=2, joint="curve")


# ------------------------------------------------------------------ décor
_BG = {}


def backdrop():
    if "b" in _BG:
        return _BG["b"].copy()
    w, h = W // 3, H // 3
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * .5, h * .42
    d = np.sqrt(((xx - cx) / (w * .85)) ** 2 + ((yy - cy) / (h * .62)) ** 2)
    g = np.clip(1 - d, 0, 1) ** 2.1
    base = np.stack([np.full((h, w), 6.0), np.full((h, w), 6.0), np.full((h, w), 7.0)], -1)
    glow = g[..., None] * np.array([26.0, 21.0, 14.0])
    im = Image.fromarray(np.clip(base + glow, 0, 255).astype("uint8")).resize((W, H), Image.BICUBIC)
    im = spot(im, W * .5, H * .42, 820, .17)
    _BG["b"] = im
    return im.copy()


_NOISE = []


def noise_tile():
    if not _NOISE:
        rng = np.random.default_rng(7)
        n = rng.normal(0, 7.0, (H // 2, W // 2, 1))
        n = np.repeat(n, 3, axis=2) + 128
        _NOISE.append(Image.fromarray(np.clip(n, 0, 255).astype("uint8")))
    return _NOISE[0]


def grain(img, t):
    n = noise_tile()
    ox = int((t * 37) % (W // 2 - 1))
    oy = int((t * 53) % (H // 2 - 1))
    tile = n.crop((ox, oy, ox + W // 2, oy + H // 2)).resize((W, H), Image.BILINEAR)
    return Image.blend(img, tile, .045)


def vignette(img):
    if "v" in _BG:
        return Image.composite(img, Image.new("RGB", img.size, (0, 0, 0)), _BG["v"]) if False else img
    return img


_SPOT = {}


def spot(img, cx, cy, r, strength=.22):
    """halo chaud doux, précalculé puis additionné localement."""
    key = (int(r), round(strength, 3))
    lay = _SPOT.get(key)
    if lay is None:
        rr = int(r * 2)
        y, x = np.mgrid[0:rr, 0:rr].astype(np.float32)
        d = np.sqrt((x - rr / 2) ** 2 + (y - rr / 2) ** 2) / r
        g = np.clip(1 - d, 0, 1) ** 2.2 * strength
        lay = (g[..., None] * np.array([255, 232, 190], dtype=np.float32)).astype(np.float32)
        _SPOT[key] = lay
    rr = lay.shape[0]
    x0, y0 = int(cx - rr / 2), int(cy - rr / 2)
    xs0, ys0 = max(0, x0), max(0, y0)
    xs1, ys1 = min(W, x0 + rr), min(H, y0 + rr)
    if xs1 <= xs0 or ys1 <= ys0:
        return img
    sub = lay[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0]
    reg = np.asarray(img.crop((xs0, ys0, xs1, ys1)), dtype=np.float32)
    out = np.clip(reg + sub, 0, 255).astype("uint8")
    img.paste(Image.fromarray(out), (xs0, ys0))
    return img


def track(d, xy, text, font, fill, tracking=8, anchor="mm"):
    """texte espacé (tracking), centré sur xy si anchor commence par 'm'."""
    widths = [d.textlength(ch, font=font) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = xy[0] - total / 2 if anchor[0] == "m" else xy[0]
    for ch, w in zip(text, widths):
        d.text((x, xy[1]), ch, font=font, fill=fill, anchor="lm")
        x += w + tracking
    return total


def rule(d, cx, y, w, alpha=1.0, color=GOLD):
    if alpha <= 0:
        return
    col = A(color, alpha, INK)
    d.rectangle([cx - w / 2, y, cx + w / 2, y + 1], fill=col)


def subtitle(img, t):
    if not CUES or t > DUR - 1.2:
        return img
    cue = None
    for c in CUES:
        if c["start"] - .05 <= t <= c["end"]:
            cue = c
    if cue is None:
        return img
    f = F(30, "Regular")
    probe = ImageDraw.Draw(img)
    words, lines, cur = cue["text"].split(), [], ""
    for wd in words:
        test = (cur + " " + wd).strip()
        if probe.textlength(test, font=f) > 820 and cur:
            lines.append(cur)
            cur = wd
        else:
            cur = test
    if cur:
        lines.append(cur)
    a = clamp((t - cue["start"]) / .18) * clamp((cue["end"] - t) / .22)
    d = ImageDraw.Draw(img)
    y = 1730
    for ln in lines:
        track(d, (W / 2, y), ln, f, A(IVORY, .78 * a, INK), tracking=1.2, anchor="ma")
        y += 40
    return img


def signature(d, t, alpha=1.0):
    a = alpha * clamp(t / .8) * .55
    if a <= 0:
        return
    track(d, (W / 2, 1836), "PEROKADO", F(19, "SemiBold"), A(GOLD, a, INK), tracking=9)
    track(d, (W / 2, 1868), "DALOA  ·  CÔTE D'IVOIRE", F(13, "Regular"), A(GREY, a * .9, INK), tracking=5)


# ------------------------------------------------------------------ plans
def p01(img, d, t, dur):
    """OUVERTURE — la maison, l'icône."""
    p0 = eo(seg(t, .05, .5))
    if p0 > 0:
        hgt = 240 * p0
        d.rectangle([W / 2 - 1, 430 - hgt / 2, W / 2 + 1, 430 + hgt / 2], fill=A(GOLD, .9, INK))
    p1 = eo(seg(t, .45, .6))
    if p1 > 0:
        track(d, (W / 2, 430), "TIMBERLAND", F(20, "SemiBold"), A(IVORY, .85 * p1, INK), tracking=12)
    p2 = eo(seg(t, .8, .6))
    if p2 > 0:
        y = lerp(560, 500, p2)
        track(d, (W / 2, y), "L'ICÔNE", F(96, "Bold"), A(IVORY, p2, INK), tracking=14)
        track(d, (W / 2, y + 78), "6-INCH  ·  LA COLLECTION", F(17, "SemiBold"),
              A(GOLD, .9 * p2, INK), tracking=7)
    p3 = eo(seg(t, 1.5, .7))
    if p3 > 0:
        rule(d, W / 2, 700, 120 * p3, .8 * p3)
    p4 = eob(seg(t, .95, 1.5))
    if p4 > 0:
        cy = lerp(2080, 1120, p4)
        pw = 660 * lerp(.86, 1.0, p4)
        panel(img, "olive", W / 2, cy, pw, pw * 1.28,
              yaw=lerp(.42, -.05, p4), pitch=lerp(-.16, .02, p4),
              zoom=lerp(1.02, 1.14, clamp((t - 1.0) / 3.0)),
              drift=(0, 0), sheen=clamp((t - 2.2) / 1.1),
              alpha=clamp(p4 * 1.6))
    p5 = eo(seg(t, 2.9, .6))
    if p5 > 0:
        track(d, (W / 2, 1600), "T R E I Z E   C O L O R I S", F(19, "SemiBold"),
              A(GOLD, .85 * p5, INK), tracking=4)


def p02(img, d, t, dur):
    """DÉFILÉ — cinq coloris qui traversent l'écran."""
    order = ["olive", "rouge", "marine", "blanc", "patchwork"]
    step = dur / len(order)
    names = {"olive": "OLIVE", "rouge": "ROUGE", "marine": "MARINE",
             "blanc": "BLANC", "patchwork": "PATCHWORK"}
    i = min(len(order) - 1, int(t / step))
    lt = t - i * step
    ph = min(1.0, lt / step)
    key = order[i]
    # entrée / sortie : le panneau traverse
    x = lerp(W + 420, W / 2, eo(clamp(ph / .42)))
    if ph > .68:
        x = lerp(W / 2, -420, eio(clamp((ph - .68) / .32)))
    yaw = lerp(-.55, .06, eo(clamp(ph / .45)))
    if ph > .68:
        yaw = lerp(.06, .55, eio(clamp((ph - .68) / .32)))
    panel(img, key, x, 1040, 640, 800,
          yaw=yaw, pitch=.03, zoom=1.06 + .16 * ph,
          sheen=clamp((ph - .15) / .5),
          alpha=clamp(ph * 8))
    # textes
    pa = clamp((ph - .10) / .22) * clamp((.92 - ph) / .18)
    if pa > 0:
        track(d, (80, 480), "N° %02d / 13" % (i + 1), F(18, "SemiBold"), A(GOLD, pa, INK), tracking=6, anchor="la")
        track(d, (80, 560), names[key], F(64, "Bold"), A(IVORY, pa, INK), tracking=8, anchor="la")
        d.rectangle([78, 620, 78 + 90 * pa, 622], fill=A(GOLD, pa, INK))
    # rail de progression
    for k in range(len(order)):
        y = 980 + k * 26
        on = k == i
        d.rectangle([W - 74, y, W - 58, y + 3],
                    fill=A(GOLD if on else GREY, (.95 if on else .35) * clamp(t / .6), INK))


def p03(img, d, t, dur):
    """HÈROS — la botte fait un demi-tour dans sa vitrine, la lumière balaie."""
    lt = t
    pa = clamp(lt / .5)
    track(d, (80, 300), "PIÈCE MAÎTRESSE", F(18, "SemiBold"), A(GOLD, pa, INK), tracking=7, anchor="la")
    track(d, (80, 360), "DRAPEAU", F(58, "Bold"), A(IVORY, clamp((lt - .12) / .5), INK), tracking=6, anchor="la")
    track(d, (80, 424), "AMÉRICAIN", F(58, "Bold"), A(IVORY, clamp((lt - .22) / .5), INK), tracking=6, anchor="la")

    # demi-tour : on passe de chant à ~83°, on échange le profil, on revient
    turn = eio(clamp((lt - 1.05) / .85))
    back = eio(clamp((lt - 2.05) / .85))
    yaw = 1.48 * turn - 1.48 * back
    if lt < 1.9:
        yaw = 1.48 * turn
        mirror = False
    else:
        yaw = 1.48 * (1 - back)
        mirror = True
    yaw += .035 * math.sin(lt * 2.1) if lt > 2.9 else 0.0
    pitch = .045 * math.sin((lt - .3) / 2.2 * math.pi)
    panel(img, "flag", W / 2, 1100, 750, 850, box=(0.32, 0.42, 1.0, 1.0),
          yaw=yaw, pitch=pitch, zoom=1.02 + .05 * clamp(lt / dur),
          sheen=clamp((lt - .55) / .8) if lt < 2.9 else clamp((lt - 3.35) / .7),
          alpha=clamp((lt - .05) / .45), mirror=mirror)
    p3 = clamp((lt - .9) / .5)
    if p3 > 0:
        labels = ["DAIM", "COUTURES", "SEMELLE"]
        x = 80
        for lab in labels:
            tw = TW(d, lab, F(17, "SemiBold")) + 46
            RR(d, [x, 1566, x + tw, 1618], 26, fill=A(GOLD, .95 * p3, INK))
            T(d, (x + 23, 1592), lab, F(17, "SemiBold"), A(INK, p3, GOLD), anchor="lm")
            x += tw + 12


def p04(img, d, t, dur):
    """MUR DE COLORIS — les treize vitrines arrivent."""
    pa = clamp(t / .5)
    track(d, (80, 250), "TREIZE COLORIS", F(52, "Bold"), A(IVORY, pa, INK), tracking=7, anchor="la")
    track(d, (82, 318), "Une seule silhouette.", F(26, "Regular"), A(GREY, pa, INK), tracking=1, anchor="la")
    layout = [(0, 5, 600), (1, 4, 912), (2, 4, 1224)]
    pw, ph = 176, 226
    gx, gy = 26, 24
    idx = 0
    for r, n, ycen in layout:
        tot = n * pw + (n - 1) * gx
        x0 = (W - tot) / 2 + pw / 2
        for c in range(n):
            if idx >= len(ITEMS):
                break
            key, label = ITEMS[idx]
            p = clamp((t - .15 - idx * .05) / .6)
            e = eob(p) if p > 0 else 0
            cx = x0 + c * (pw + gx) + (1 - e) * (0 if idx % 2 else 190)
            cy = ycen + (1 - e) * 430
            yaw = (1 - e) * (0.85 if idx % 2 else -0.85) + .09 * math.sin((t + idx) * .9)
            panel(img, key, cx, cy, pw, ph,
                  box=(0.06, 0.32, 0.96, 0.96), yaw=yaw, pitch=.03,
                  zoom=1.0 + .05 * math.sin((t + idx * .7) * .8),
                  sheen=None, border=True, alpha=clamp(p * 2.4), dim=.04)
            idx += 1


def p05(img, d, t, dur):
    """DÉTAILS — trois gros plans qui poussent."""
    seq = [
        ("flag", (0.50, 0.43, 0.82, 0.68), "DAIM", "matière mate, toucher souple"),
        ("flag", (0.68, 0.68, 0.99, 0.94), "COUTURES", "apparentes, doubles sur le quartier"),
        ("flag", (0.20, 0.82, 0.74, 0.99), "SEMELLE", "crantée, adhérente"),
    ]
    step = dur / len(seq)
    i = min(len(seq) - 1, int(t / step))
    lt = t - i * step
    key, box, title, sub = seq[i]
    p = clamp(lt / (step * .8))
    panel(img, key, W / 2, 980, 900, 700, box=box,
          yaw=lerp(-.22, .16, p), pitch=.04, zoom=1.0 + .22 * p,
          sheen=clamp((lt - .1) / .55), alpha=clamp(lt * 6))
    pa = clamp((lt - .18) / .3)
    if pa > 0:
        y = lerp(1500, 1470, eo(pa))
        track(d, (W / 2, y), title, F(62, "Bold"), A(IVORY, pa, INK), tracking=10)
        track(d, (W / 2, y + 56), sub, F(22, "Regular"), A(GREY, pa, INK), tracking=1.4)
    for k in range(len(seq)):
        x = W / 2 - 30 + k * 30
        d.rectangle([x, 1630 if k == i else 1631, x + 18, 1633],
                    fill=A(GOLD if k == i else GREY, .95 if k == i else .4, INK))


def p06(img, d, t, dur):
    """PRIX + CTA."""
    pa = clamp(t / .45)
    track(d, (W / 2, 400), "LA PAIRE", F(18, "SemiBold"), A(GOLD, pa, INK), tracking=9)
    p1 = eob(seg(t, .05, .55))
    if p1 > 0:
        s = 1 + .07 * (1 - p1)
        track(d, (W / 2, 520), "45 000 F", F(int(104 * s), "Bold"), A(IVORY, p1, INK), tracking=4)
        track(d, (W / 2, 600), "le coloris de votre choix", F(22, "Regular"), A(GREY, p1, INK), tracking=2)
    p2 = eo(seg(t, .45, .5))
    if p2 > 0:
        rule(d, W / 2, 668, 150 * p2, .85 * p2)
    p3 = eo(seg(t, .7, .5))
    if p3 > 0:
        track(d, (W / 2, 780), "TREIZE COLORIS  ·  UNE SEULE SILHOUETTE", F(19, "SemiBold"),
              A(IVORY, .75 * p3, INK), tracking=5)
    p4 = eob(seg(t, .95, .8))
    if p4 > 0:
        six = ["olive", "rouge", "flag", "patchwork", "blanc", "noir"]
        for k, key in enumerate(six):
            cx = W / 2 + (k - 2.5) * 158
            cy = 1190 + (1 - p4) * 420 + (28 if k % 2 else 0)
            panel(img, key, cx, cy, 146, 186, yaw=(k - 2.5) * .07, pitch=.03,
                  zoom=1.0, sheen=None, border=True, alpha=clamp(p4 * 1.4), dim=.10)
    p5 = eo(seg(t, 1.5, .5))
    if p5 > 0:
        track(d, (W / 2, 1420), "perokado.com", F(46, "Bold"), A(GOLD_L, p5, INK), tracking=3)
        track(d, (W / 2, 1476), f"WhatsApp  {WA}", F(20, "SemiBold"), A(IVORY, .8 * p5, INK), tracking=2)
    p6 = eo(seg(t, 2.2, .6))
    if p6 > 0:
        track(d, (W / 2, 1560), "LIVRAISON À DALOA", F(16, "SemiBold"), A(GREY, .9 * p6, INK), tracking=7)


SCENES = [(p01, 4.2), (p02, 5.8), (p03, 5.0), (p04, 5.0), (p05, 4.5), (p06, 5.5)]


def build_timeline():
    out, t = [], 0.0
    for fn, dur in SCENES:
        out.append({"fn": fn, "start": round(t, 4), "dur": dur, "name": fn.__name__})
        t += dur
    return out, round(t, 4)


def render_frame(t, tl=None):
    tl = tl or build_timeline()[0]
    sc = next(s for s in tl if s["start"] <= t < s["start"] + s["dur"])
    img = backdrop()
    d = ImageDraw.Draw(img)
    sc["fn"](img, d, t - sc["start"], sc["dur"])
    img = grain(img, t)
    d = ImageDraw.Draw(img)
    # ressources : voile de coupe
    lt = t - sc["start"]
    if tl.index(sc) > 0 and lt < .10:
        img = Image.blend(img, Image.new("RGB", (W, H), (0, 0, 0)), .55 * (1 - lt / .10))
    img = subtitle(ImageDraw.Draw(img) and img, t)
    d = ImageDraw.Draw(img)
    signature(d, t)
    if t < .9:
        img = Image.blend(Image.new("RGB", (W, H), (0, 0, 0)), img, t / .9)
    if t > DUR - 1.4:
        img = Image.blend(img, Image.new("RGB", (W, H), (0, 0, 0)), clamp((t - (DUR - 1.4)) / 1.4))
    return img


def preview(times, outdir="/tmp/boots"):
    os.makedirs(outdir, exist_ok=True)
    tl, _ = build_timeline()
    for tt in times:
        render_frame(tt, tl).save(os.path.join(outdir, f"p_{tt:05.2f}.png"))
        print("preview", tt, next(s["name"] for s in tl if s["start"] <= tt < s["start"] + s["dur"]))


def render(out=None, audio=None, quiet=False):
    tl, total = build_timeline()
    out = out or os.path.join(OUT, "PEROKADO-Timberland-30s-1080x1920.mp4")
    audio = audio or os.path.join(BUILD, "promo_boots.wav")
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
        raise SystemExit(proc.stderr.read().decode()[-900:])
    return out, el


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "preview":
        preview([float(a) for a in args[1:]])
    else:
        p, el = render()
        print("done", p, f"{el:.1f} s")
