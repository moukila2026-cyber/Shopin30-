#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PEROKADO — rendu des cartes motion design (1080x1920).
Chaque scene produit deux images :
  build/bg_XX.png   fond (photo / degrade) qui sera anime par ffmpeg (zoom lent)
  build/card_XX.png calque RGBA (textes, telephone, cartes UI) fixe, apparition en fondu
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

BASE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(BASE, "build")
SHOTS = os.path.join(BASE, "screenshots")
BG = os.path.join(BASE, "bg")
FONTS = os.path.join(BASE, "fonts")
os.makedirs(BUILD, exist_ok=True)

W, H = 1080, 1920

NAVY   = (13, 21, 32)
NAVY2  = (22, 33, 48)
AMBER  = (255, 153, 0)
AMBER2 = (255, 184, 77)
CREAM  = (247, 244, 239)
CREAM2 = (235, 228, 217)
WHITE  = (255, 255, 255)
GREEN  = (18, 161, 80)
MUTED  = (150, 163, 181)
INK    = (24, 32, 44)

_fcache = {}
def f(size, weight="Regular"):
    key = (int(size), weight)
    if key not in _fcache:
        _fcache[key] = ImageFont.truetype(os.path.join(FONTS, f"Poppins-{weight}.ttf"), int(size))
    return _fcache[key]


# ---------------------------------------------------------------- helpers
def vgrad(top, bottom, size=(W, H)):
    a = np.zeros((size[1], 3), dtype=np.float32)
    t = np.linspace(0, 1, size[1])[:, None]
    a[:] = np.array(top) * (1 - t) + np.array(bottom) * t
    return Image.fromarray(np.repeat(a[:, None, :], size[0], axis=1).astype("uint8"))


def glow(base, cx, cy, r, color, strength):
    yy, xx = np.mgrid[0:base.height, 0:base.width]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2).astype(np.float32)
    mask = np.clip(1 - dist / r, 0, 1) ** 2 * strength
    arr = np.asarray(base).astype(np.float32)
    arr = arr * (1 - mask[..., None]) + np.array(color, dtype=np.float32) * mask[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype("uint8"))


def grain(img, amount=0.030):
    rng = np.random.default_rng(11)
    n = rng.integers(-9, 10, (img.height, img.width, 1)).repeat(3, axis=2).astype(np.float32)
    arr = np.asarray(img).astype(np.float32) * (1 - amount) + (np.asarray(img).astype(np.float32) + n) * amount
    return Image.fromarray(np.clip(arr, 0, 255).astype("uint8"))


def cover(path, size=(W, H), centering=(0.5, 0.4)):
    im = Image.open(path).convert("RGB")
    return ImageOps.fit(im, size, method=Image.LANCZOS, centering=centering)


def scrim(img, top=0.0, bottom=0.72, color=(9, 14, 22)):
    """degrade vertical transparent -> couleur, par le bas"""
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(img.height):
        t = y / img.height
        if t < 0.35:
            a = int(255 * top * (1 - t / 0.35)) if top else 0
        else:
            a = int(255 * (bottom - top) * ((t - 0.35) / 0.65))
        d.line([(0, y), (img.width, y)], fill=color + (max(0, min(255, a)),))
    return Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")


def rgba(img):
    return img.convert("RGBA") if img.mode != "RGBA" else img


def paste(base, im, pos):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    layer.paste(im, (int(pos[0]), int(pos[1])), im if im.mode == "RGBA" else None)
    return Image.alpha_composite(rgba(base), layer)


def shadow(base, box, radius=40, blur=30, offset=(0, 18), opacity=150):
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(sh)
    d.rounded_rectangle([box[0] + offset[0], box[1] + offset[1], box[2] + offset[0], box[3] + offset[1]],
                        radius, fill=(0, 0, 0, opacity))
    return Image.alpha_composite(rgba(base), sh.filter(ImageFilter.GaussianBlur(blur)))


def tw(d, text, font):
    return d.textlength(text, font=font)


def wrap(text, font, maxw, d):
    out = []
    for para in text.split("\n"):
        words, line = para.split(" "), ""
        for w_ in words:
            test = (line + " " + w_).strip()
            if tw(d, test, font) <= maxw or not line:
                line = test
            else:
                out.append(line)
                line = w_
        out.append(line)
    return out


def fit(text, weight, maxw, size, d, minsize=44):
    lines = text.split("\n")
    while size > minsize:
        ft = f(size, weight)
        if max(tw(d, l, ft) for l in lines) <= maxw:
            return ft
        size -= 2
    return f(minsize, weight)


def block(d, xy, text, font, fill, spacing=1.18, align="left", anchor="la"):
    d.multiline_text(xy, text, font=font, fill=fill, anchor=anchor,
                     spacing=int(font.size * (spacing - 1)), align=align)


def chip(d, x, y, label, font, fg=NAVY, bg=WHITE, pad=26, h=58, r=29, dot=None, outline=None):
    w = tw(d, label, font) + pad * 2 + (26 if dot else 0)
    d.rounded_rectangle([x, y, x + w, y + h], r, fill=bg, outline=outline, width=2 if outline else 1)
    tx = x + pad
    if dot:
        d.ellipse([tx, y + h / 2 - 7, tx + 14, y + h / 2 + 7], fill=dot)
        tx += 26
    d.text((tx, y + h / 2), label, font=font, fill=fg, anchor="lm")
    return w


def chip_row(d, y, labels, font, maxw=920, gap=16, **kw):
    widths = [tw(d, l, font) + kw.get("pad", 26) * 2 + (26 if kw.get("dot") else 0) for l in labels]
    total = sum(widths) + gap * (len(labels) - 1)
    x = (W - total) / 2
    for l, w_ in zip(labels, widths):
        chip(d, x, y, l, font, **kw)
        x += w_ + gap


def pill_label(d, xy, text, font, fg=WHITE, bg=(255, 255, 255, 26)):
    x, y = xy
    w = tw(d, text, font) + 56
    d.rounded_rectangle([x, y, x + w, y + 58], 29, fill=bg)
    d.text((x + 28, y + 29), text, font=font, fill=fg, anchor="lm")
    return w


# ---------------------------------------------------------------- icones
def _stroke(d, pts, color, w):
    d.line(pts, fill=color, width=w, joint="curve")


def icon(d, kind, cx, cy, s, color, w=7):
    if kind == "cart":
        _stroke(d, [(cx - s * .9, cy - s * .55), (cx - s * .62, cy - s * .55), (cx - s * .35, cy + s * .25)],
                color, w)
        _stroke(d, [(cx - s * .55, cy - s * .2), (cx + s * .8, cy - s * .2), (cx + s * .62, cy + s * .25),
                    (cx - s * .35, cy + s * .25)], color, w)
        d.ellipse([cx - s * .3, cy + s * .55, cx - s * .02, cy + s * .83], fill=color)
        d.ellipse([cx + s * .35, cy + s * .55, cx + s * .63, cy + s * .83], fill=color)
    elif kind == "store":
        _stroke(d, [(cx - s * .9, cy + s * .8), (cx - s * .9, cy - s * .15), (cx + s * .9, cy - s * .15),
                    (cx + s * .9, cy + s * .8), (cx - s * .9, cy + s * .8)], color, w)
        d.line([(cx - s, cy - s * .15), (cx + s, cy - s * .15)], fill=color, width=w)
        for i in range(4):
            x0 = cx - s + i * s * .5
            d.arc([x0, cy - s * .5, x0 + s * .5, cy + s * .1], 180, 360, fill=color, width=w)
        d.rounded_rectangle([cx - s * .22, cy + s * .25, cx + s * .22, cy + s * .8], 5, outline=color, width=w)
    elif kind == "truck":
        d.rounded_rectangle([cx - s * .95, cy - s * .45, cx + s * .25, cy + s * .4], 8, outline=color, width=w)
        _stroke(d, [(cx + s * .25, cy - s * .1), (cx + s * .6, cy - s * .1), (cx + s * .85, cy + s * .15),
                    (cx + s * .85, cy + s * .4), (cx + s * .25, cy + s * .4)], color, w)
        d.ellipse([cx - s * .62, cy + s * .3, cx - s * .2, cy + s * .72], fill=(0, 0, 0, 0), outline=color, width=w)
        d.ellipse([cx + s * .42, cy + s * .3, cx + s * .84, cy + s * .72], fill=(0, 0, 0, 0), outline=color, width=w)
    elif kind == "shield":
        pts = [(cx, cy - s), (cx + s * .8, cy - s * .65), (cx + s * .7, cy + s * .3), (cx, cy + s),
               (cx - s * .7, cy + s * .3), (cx - s * .8, cy - s * .65)]
        d.polygon(pts, outline=color, width=w)
        _stroke(d, [(cx - s * .35, cy), (cx - s * .05, cy + s * .3), (cx + s * .4, cy - s * .25)], color, w)
    elif kind == "phone":
        d.rounded_rectangle([cx - s * .45, cy - s, cx + s * .45, cy + s], 14, outline=color, width=w)
        d.ellipse([cx - 5, cy + s * .62, cx + 5, cy + s * .62 + 10], fill=color)
    elif kind == "pin":
        d.ellipse([cx - s * .55, cy - s * .85, cx + s * .55, cy + s * .25], outline=color, width=w)
        d.polygon([(cx - s * .38, cy + s * .05), (cx + s * .38, cy + s * .05), (cx, cy + s)], fill=color)
        d.ellipse([cx - s * .18, cy - s * .48, cx + s * .18, cy - s * .12], fill=color)
    elif kind == "check":
        _stroke(d, [(cx - s * .7, cy), (cx - s * .18, cy + s * .5), (cx + s * .75, cy - s * .5)], color, w)
    elif kind == "qr":
        for ox, oy in [(-1, -1), (1, -1), (-1, 1)]:
            x0, y0 = cx + ox * s * .45 - s * .35, cy + oy * s * .45 - s * .35
            d.rounded_rectangle([x0, y0, x0 + s * .7, y0 + s * .7], 5, outline=color, width=w)
            d.rectangle([x0 + s * .22, y0 + s * .22, x0 + s * .48, y0 + s * .48], fill=color)
        for i in range(3):
            for j in range(3):
                if (i + j) % 2 == 0:
                    d.rectangle([cx + s * .1 + i * s * .16, cy + s * .1 + j * s * .16,
                                 cx + s * .22 + i * s * .16, cy + s * .22 + j * s * .16], fill=color)
    elif kind == "chat":
        d.rounded_rectangle([cx - s, cy - s * .8, cx + s, cy + s * .35], int(s * .4), fill=color)
        d.polygon([(cx - s * .25, cy + s * .3), (cx - s * .05, cy + s * .3), (cx - s * .35, cy + s * .8)], fill=color)
        for k in (-1, 0, 1):
            d.ellipse([cx + k * s * .38 - 6, cy - s * .25 - 6, cx + k * s * .38 + 6, cy - s * .25 + 6], fill=NAVY)
    elif kind == "wallet":
        d.rounded_rectangle([cx - s, cy - s * .7, cx + s, cy + s * .7], int(s * .25), fill=color)
        d.rounded_rectangle([cx + s * .15, cy - s * .25, cx + s * .9, cy + s * .25], int(s * .15), fill=NAVY)
    elif kind == "tag":
        d.polygon([(cx - s * .85, cy - s * .2), (cx - s * .2, cy - s * .85), (cx + s * .85, cy + s * .2),
                   (cx + s * .2, cy + s * .85)], outline=color, width=w)
        d.ellipse([cx - s * .45, cy - s * .5, cx - s * .18, cy - s * .23], fill=color)


def logo(size=96, tile=AMBER, mark=NAVY):
    """petit logo carre arrondi avec un P et un sourire"""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, size - 1, size - 1], int(size * .26), fill=tile)
    ft = f(int(size * .62), "Bold")
    d.text((size * .38, size * .40), "P", font=ft, fill=mark, anchor="mm")
    d.arc([size * .22, size * .52, size * .62, size * .82], 20, 160, fill=mark, width=max(3, int(size * .06)))
    return im


def wordmark(d, x, y, scale=1.0, color=WHITE):
    im = logo(78 * scale)
    d._image.paste(im, (int(x), int(y)), im) if hasattr(d, "_image") else None


# ---------------------------------------------------------------- fonds
_navy_cache = None
def bg_navy(watermark=None, wm_size=520, wm_alpha=18, wm_xy=None):
    global _navy_cache
    if _navy_cache is None:
        im = vgrad((10, 16, 25), (20, 31, 46))
        im = glow(im, W * .88, H * .12, 780, AMBER, .16)
        im = glow(im, W * .05, H * .82, 820, (30, 90, 210), .16)
        im = grain(im)
        _navy_cache = im
    im = _navy_cache.copy()
    if watermark:
        ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        ft = f(wm_size, "Bold")
        x, y = wm_xy or (W + 40, H * .12)
        d.text((x, y), watermark, font=ft, fill=(255, 255, 255, wm_alpha), anchor="ra")
        im = Image.alpha_composite(rgba(im), ov).convert("RGB")
    return im


def bg_cream(watermark=None):
    im = vgrad((250, 247, 241), (234, 226, 214))
    im = glow(im, W * .9, H * .08, 700, AMBER, .10)
    im = grain(im)
    if watermark:
        ov = Image.new("RGBA", im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.text((W - 20, H * .08), watermark, font=f(460, "Bold"), fill=(20, 30, 45, 14), anchor="ra")
        im = Image.alpha_composite(rgba(im), ov).convert("RGB")
    return im


def bg_photo(name, top=0.0, bottom=0.86, dim=0.0):
    im = cover(os.path.join(BG, name))
    if dim:
        im = Image.fromarray((np.asarray(im).astype(np.float32) * (1 - dim)).astype("uint8"))
    return scrim(im, top=top, bottom=bottom)


# ---------------------------------------------------------------- telephone
def shot_img(name, crop=(0, 215, 720, 1495), width=640, ring=None):
    im = Image.open(os.path.join(SHOTS, name)).convert("RGB").crop(crop)
    s = width / im.width
    im = im.resize((width, int(im.height * s)), Image.LANCZOS)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.width, im.height], int(34), fill=255)
    im = im.convert("RGBA")
    im.putalpha(mask)
    fw, fh = width + 26, im.height + 26
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    d = ImageDraw.Draw(frame)
    d.rounded_rectangle([0, 0, fw - 1, fh - 1], 46, fill=(8, 13, 20, 255))
    d.rounded_rectangle([4, 4, fw - 5, fh - 5], 42, outline=(255, 255, 255, 46), width=2)
    frame.paste(im, (13, 13), im)
    return frame


def phone_scene(card, name, y=560, width=640, crop=(0, 215, 720, 1495), ring=None, arrow=False):
    ph = shot_img(name, crop=crop, width=width)
    x = (W - ph.width) // 2
    card = shadow(card, (x, y, x + ph.width, y + ph.height), 46, 34, (0, 22), 160)
    card = paste(card, ph, (x, y))
    if ring:
        d = ImageDraw.Draw(card)
        # ring = (x0,y0,x1,y1) dans les coordonnees de la capture d'origine
        s = width / 720
        def px(v): return x + 13 + (v[0]) * s
        def py(v): return y + 13 + (v[1] - crop[1]) * s
        box = [px((ring[0], 0)), py((0, ring[1])), px((ring[2], 0)), py((0, ring[3]))]
        d.rounded_rectangle(box, 26, outline=AMBER, width=6)
        d.rounded_rectangle([box[0] - 7, box[1] - 7, box[2] + 7, box[3] + 7], 32,
                            outline=(255, 153, 0, 70), width=3)
    return card


def spot(card, x, y, r=18, color=AMBER):
    d = ImageDraw.Draw(card)
    d.ellipse([x - r, y - r, x + r, y + r], fill=color + (60,))
    d.ellipse([x - r * .55, y - r * .55, x + r * .55, y + r * .55], fill=color)


# ---------------------------------------------------------------- elements communs
def top_meta(card, part=None, badge=None, step=None):
    d = ImageDraw.Draw(card)
    if part:
        ft = f(26, "SemiBold")
        w_ = tw(d, part, ft) + 58
        d.rounded_rectangle([W - 80 - w_, 96, W - 80, 154], 29, fill=(255, 255, 255, 22))
        d.ellipse([W - 80 - w_ + 26, 118, W - 80 - w_ + 38, 130], fill=AMBER if part == "ACHETER" else GREEN)
        d.text((W - 80 - w_ + 48, 125), part, font=ft, fill=WHITE, anchor="lm")
    if badge:
        ft = f(30, "SemiBold")
        w_ = tw(d, badge, ft) + 60
        d.rounded_rectangle([80, 186, 80 + w_, 250], 32, fill=AMBER)
        d.text((80 + 30, 218), badge, font=ft, fill=NAVY, anchor="lm")


def footer(card, idx, total, label="PEROKADO · DALOA", dark=False):
    d = ImageDraw.Draw(card)
    fg = (20, 30, 45, 150) if dark else (255, 255, 255, 120)
    track = (10, 18, 30, 30) if dark else (255, 255, 255, 38)
    d.text((80, 1812), label, font=f(24, "SemiBold"), fill=fg)
    d.text((W - 80, 1812), "perokado.com", font=f(24, "SemiBold"), fill=fg, anchor="ra")
    d.rounded_rectangle([80, 1862, W - 80, 1870], 4, fill=track)
    p = (idx + 1) / total
    d.rounded_rectangle([80, 1862, 80 + (W - 160) * p, 1870], 4, fill=AMBER)


def title_block(card, title, sub=None, y=280, size=78, maxw=920, color=WHITE, sub_color=MUTED):
    d = ImageDraw.Draw(card)
    ft = fit(title, "Bold", maxw, size, d)
    d.text((80, y), title, font=ft, fill=color)
    yy = y + ft.size + 18
    if sub:
        fs = f(34, "Regular")
        lines = wrap(sub, fs, maxw, d)
        block(d, (80, yy), "\n".join(lines), fs, sub_color, 1.3)
        yy += len(lines) * 44 + 6
    return yy


# ================================================================ SCENES
def scene_01(idx, total):
    bg = bg_photo("hero-daloa.jpg", top=0.18, bottom=0.94, dim=0.12)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    card = paste(card, logo(88), (80, 96))
    d = ImageDraw.Draw(card)
    d.text((188, 112), "pèrôkadô", font=f(58, "Bold"), fill=WHITE)
    d.text((190, 178), "Daloa & expédition", font=f(25, "Regular"), fill=(255, 255, 255, 190))
    pill_label(d, (80, 940), "DALOA · CÔTE D'IVOIRE", f(28, "SemiBold"), AMBER,
               bg=(255, 153, 0, 34))
    ft = fit("La boutique\nen ligne de Daloa", "Bold", 900, 100, d)
    block(d, (80, 1030), "La boutique\nen ligne de Daloa", ft, WHITE, 1.06)
    d.text((80, 1300), "Achetez malin. Vendez facilement.", font=f(40, "Regular"), fill=(255, 255, 255, 215))
    d.rounded_rectangle([80, 1392, 610, 1496], 52, fill=AMBER)
    d.text((124, 1444), "perokado.com", font=f(42, "Bold"), fill=NAVY, anchor="lm")
    icon(d, "check", 552, 1444, 20, NAVY, 8)
    d.text((80, 1552), "Achat · Vente · Livraison", font=f(30, "SemiBold"), fill=(255, 255, 255, 170))
    footer(card, idx, total)
    return bg, card


def scene_02(idx, total):
    bg = bg_photo("produits-flatlay.jpg", top=0.0, bottom=0.55, dim=0.05)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    card = shadow(card, (0, 1000, W, 1920), 54, 30, (0, -12), 130)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([0, 1000, W, 1920], 54, fill=NAVY)
    d.text((80, 1080), "LE CATALOGUE", font=f(28, "SemiBold"), fill=AMBER)
    ft = fit("Tout ce qu'il vous faut", "Bold", 920, 80, d)
    d.text((80, 1126), "Tout ce qu'il vous faut", font=ft, fill=WHITE)
    d.text((80, 1258), "Maison, chantier, boutique : tout est là.", font=f(34, "Regular"), fill=MUTED)
    chip_row(d, 1370, ["Électroménager", "Quincaillerie", "Outillage"], f(30, "SemiBold"),
             fg=NAVY, bg=WHITE)
    chip_row(d, 1450, ["Motos", "Mode", "Beauté"], f(30, "SemiBold"), fg=NAVY, bg=WHITE)
    d.text((80, 1566), "Nouveautés chaque semaine · prix en FCFA", font=f(30, "Regular"),
           fill=(255, 255, 255, 180))
    footer(card, idx, total)
    return bg, card


def scene_03(idx, total):
    bg = bg_photo("livraison-moto.jpg", top=0.05, bottom=0.95, dim=0.10)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 1000), "LIVRAISON", font=f(30, "SemiBold"), fill=AMBER)
    ft = fit("On livre chez vous", "Bold", 900, 92, d)
    d.text((80, 1050), "On livre chez vous", font=ft, fill=WHITE)
    d.text((80, 1180), "Daloa, sa périphérie, et tout le pays.", font=f(38, "Regular"), fill=(255, 255, 255, 220))
    chip_row(d, 1290, ["Daloa commune", "Périphérie", "Expédition"], f(30, "SemiBold"),
             fg=NAVY, bg=WHITE)
    d.text((80, 1410), "Lobia · Tazibouo · Commerce · Kennedy · Orly", font=f(30, "Regular"),
           fill=(255, 255, 255, 185))
    d.text((80, 1454), "Soleil · Gbeuliville · Air France · Zakoua · Gonaté", font=f(30, "Regular"),
           fill=(255, 255, 255, 185))
    d.rounded_rectangle([80, 1540, 640, 1604], 32, fill=(255, 255, 255, 26))
    icon(d, "truck", 120, 1572, 18, AMBER, 6)
    d.text((160, 1572), "Livraison suivie, de la commande à la porte", font=f(27, "Medium" if False else "Regular"),
           fill=WHITE, anchor="lm")
    footer(card, idx, total)
    return bg, card


def scene_04(idx, total):
    bg = bg_navy(watermark="A→Z", wm_size=430, wm_alpha=14, wm_xy=(W - 20, 60))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 250), "DANS CETTE VIDÉO", font=f(30, "SemiBold"), fill=AMBER)
    ft = fit("Tout, de A à Z", "Bold", 920, 100, d)
    d.text((80, 300), "Tout, de A à Z", font=ft, fill=WHITE)
    d.text((80, 440), "Acheter et vendre, étape par étape.", font=f(38, "Regular"), fill=MUTED)

    for i, (num, name, desc, kind, col) in enumerate([
            ("01", "ACHETER", "5 étapes — de la recherche à la livraison", "cart", AMBER),
            ("02", "VENDRE", "6 étapes — de la boutique au reversement", "store", GREEN)]):
        y = 600 + i * 430
        card = shadow(card, (80, y, W - 80, y + 370), 40, 26, (0, 16), 120)
        d = ImageDraw.Draw(card)
        d.rounded_rectangle([80, y, W - 80, y + 370], 40, fill=(255, 255, 255, 14))
        d.rounded_rectangle([80, y, 92, y + 370], 6, fill=col)
        d.text((136, y + 52), num, font=f(40, "Bold"), fill=col)
        d.text((136, y + 118), name, font=f(64, "Bold"), fill=WHITE)
        d.text((136, y + 210), desc, font=f(30, "Regular"), fill=(255, 255, 255, 200))
        d.rounded_rectangle([W - 250, y + 82, W - 110, y + 262], 40, fill=(255, 255, 255, 20))
        icon(d, kind, W - 180, y + 172, 44, col, 8)
    d.text((80, 1520), "3 minutes · 100 % pratique", font=f(32, "SemiBold"), fill=(255, 255, 255, 190))
    footer(card, idx, total)
    return bg, card


def fan_strip(card, shots, y=1180, w=250, h=430):
    """trois captures en eventail pour meubler les separateurs"""
    import math
    xs = [W / 2 - 300, W / 2 - w / 2, W / 2 + 50]
    angs = [-7, 0, 7]
    for shot, x, ang in zip(shots, xs, angs):
        ph = shot_img(shot, width=w)
        ph = ph.resize((w, h), Image.LANCZOS)
        rot = ph.rotate(ang, expand=True, resample=Image.BICUBIC)
        b = Image.new("RGBA", card.size, (0, 0, 0, 0))
        b.paste(rot, (int(x), int(y)), rot)
        card = Image.alpha_composite(card, b.filter(ImageFilter.GaussianBlur(0)))
    return card


def divider(idx, total, part, num, title, sub, steps, color=AMBER, shots=None, caption=""):
    bg = bg_navy(watermark=None)
    bg = glow(bg, W * .85, H * .32, 700, color, .12)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    pill_label(d, (80, 300), part, f(30, "SemiBold"), color, bg=(255, 255, 255, 22))
    ft = fit(title, "Bold", 940, 150, d)
    block(d, (80, 430), title, ft, WHITE, 1.03)
    d.text((80, 430 + int(ft.size * 2 * 1.16) + 22), sub, font=f(36, "Regular"),
           fill=(255, 255, 255, 205))
    y = 940
    for i in range(steps):
        cx = 130 + i * 116
        d.ellipse([cx - 40, y - 40, cx + 40, y + 40], outline=(255, 255, 255, 70), width=3)
        d.text((cx, y), str(i + 1), font=f(32, "SemiBold"),
               fill=WHITE if i == 0 else (255, 255, 255, 120), anchor="mm")
        if i:
            d.line([cx - 76, y, cx - 46, y], fill=(255, 255, 255, 50), width=3)
    d.text((80, 1010), caption or f"{steps} étapes, sans complication.", font=f(34, "Regular"), fill=color)
    if shots:
        card = fan_strip(card, shots, y=1130, w=250, h=430)
    footer(card, idx, total)
    return bg, card


def step_scene(idx, total, part, step, title, sub, chips, shot, ring=None, extra=None):
    bg = bg_navy()
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    top_meta(card, part=part, badge=f"ÉTAPE {step}")
    d = ImageDraw.Draw(card)
    ft = fit(title, "Bold", 920, 76, d)
    d.text((80, 286), title, font=ft, fill=WHITE)
    if sub:
        d.text((80, 286 + ft.size + 16), sub, font=f(33, "Regular"), fill=MUTED)
    if chips:
        chip_row(d, 470, chips, f(29, "SemiBold"), fg=WHITE, bg=(255, 255, 255, 22), maxw=940)
    card = phone_scene(card, shot, y=580, width=640, ring=ring)
    footer(card, idx, total)
    return bg, card


def scene_05(idx, total):
    return divider(idx, total, "PARTIE 1", "1", "COMMENT\nACHETER", "Sans compte, sans complication.", 5,
                   caption="De la recherche à la livraison.",
                   shots=["Screenshot_20261212-220020.png", "Screenshot_20261212-220414.png",
                          "Screenshot_20261212-220553.png"])


def scene_06(idx, total):
    return step_scene(idx, total, "ACHETER", "1/5", "Trouvez l'article",
                      "Recherchez par nom, ou choisissez un rayon.",
                      ["Barre de recherche", "Tous les rayons"],
                      "Screenshot_20261212-220020.png", ring=(25, 320, 690, 410))


def scene_07(idx, total):
    return step_scene(idx, total, "ACHETER", "2/5", "Choisissez le produit",
                      "Photos, prix, stock : tout est affiché.",
                      ["Photos", "Prix en FCFA", "Stock réel"],
                      "Screenshot_20261212-220414.png")


def scene_08(idx, total):
    return step_scene(idx, total, "ACHETER", "3/5", "Passez commande",
                      "Vos infos, votre quartier, un repère.",
                      ["Nom", "Téléphone", "Ville & quartier"],
                      "Screenshot_20261212-220828.png")


def scene_09(idx, total):
    bg = bg_cream(watermark="FCFA")
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 200), "ÉTAPE 4/5 · LE TOTAL", font=f(30, "SemiBold"), fill=(190, 110, 0))
    ft = fit("Des frais clairs", "Bold", 920, 92, d)
    d.text((80, 250), "Des frais clairs", font=ft, fill=NAVY)
    d.text((80, 390), "Affichés avant le paiement. Aucun frais caché.", font=f(34, "Regular"), fill=(90, 100, 115))

    rows = [("Daloa commune", "1 000 F", "Lobia, Tazibouo, Commerce, Kennedy…", AMBER),
            ("Périphérie", "1 500 F", "Soleil, Gbeuliville, Air France…", (235, 130, 20)),
            ("Expédition", "2 000 F", "Partout en Côte d'Ivoire", GREEN)]
    for i, (z, p, ex, col) in enumerate(rows):
        y = 520 + i * 190
        card = shadow(card, (80, y, W - 80, y + 160), 30, 18, (0, 10), 40)
        d = ImageDraw.Draw(card)
        d.rounded_rectangle([80, y, W - 80, y + 160], 30, fill=WHITE)
        d.rounded_rectangle([80, y, 92, y + 160], 6, fill=col)
        d.text((126, y + 38), z, font=f(38, "SemiBold"), fill=NAVY)
        d.text((126, y + 92), ex, font=f(26, "Regular"), fill=(120, 128, 140))
        d.text((W - 126, y + 62), p, font=f(46, "Bold"), fill=NAVY, anchor="rm")

    y = 1150
    d.rounded_rectangle([80, y, W - 80, y + 380], 36, fill=NAVY)
    d.text((126, y + 44), "EXEMPLE DE PANIER", font=f(26, "SemiBold"), fill=AMBER)
    d.text((126, y + 96), "Friteuse Air Fryer XXL", font=f(34, "Regular"), fill=(255, 255, 255, 220))
    d.text((W - 126, y + 96), "39 900 F", font=f(34, "SemiBold"), fill=WHITE, anchor="ra")
    d.text((126, y + 158), "Livraison Daloa commune", font=f(34, "Regular"), fill=(255, 255, 255, 220))
    d.text((W - 126, y + 158), "1 000 F", font=f(34, "SemiBold"), fill=WHITE, anchor="ra")
    d.line([126, y + 226, W - 126, y + 226], fill=(255, 255, 255, 50), width=2)
    d.text((126, y + 258), "Total à payer", font=f(34, "SemiBold"), fill=WHITE)
    d.text((W - 126, y + 250), "40 900 F", font=f(58, "Bold"), fill=AMBER, anchor="ra")
    d.text((80, 1600), "Le montant exact est confirmé avant le paiement.",
           font=f(28, "Regular"), fill=(110, 118, 130))
    footer(card, idx, total, dark=True)
    return bg, card


def scene_10(idx, total):
    bg = bg_navy(watermark="PAY", wm_size=380, wm_alpha=12, wm_xy=(W + 30, 120))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    top_meta(card, part="ACHETER", badge="ÉTAPE 4/5")
    d = ImageDraw.Draw(card)
    ft = fit("Payez en mobile money", "Bold", 920, 72, d)
    d.text((80, 286), "Payez en mobile money", font=ft, fill=WHITE)
    d.text((80, 286 + ft.size + 14), "Page sécurisée, validation sur votre téléphone.",
           font=f(32, "Regular"), fill=MUTED)
    labels = ["Wave", "Orange", "MTN", "Moov", "Djamo"]
    widths = [tw(d, l, f(27, "SemiBold")) + 52 for l in labels]
    total_w = sum(widths) + 14 * 4
    x = (W - total_w) / 2
    for l, w_ in zip(labels, widths):
        d.rounded_rectangle([x, 452, x + w_, 512], 30, fill=(255, 255, 255, 24))
        d.text((x + 26, 482), l, font=f(27, "SemiBold"), fill=WHITE, anchor="lm")
        x += w_ + 14
    card = phone_scene(card, "Screenshot_20261212-220836.png", y=560, width=640)
    d = ImageDraw.Draw(card)
    d.text((80, 1738), "Wave · Orange Money · MTN · Moov · Djamo", font=f(26, "Regular"),
           fill=(255, 255, 255, 140))
    footer(card, idx, total)
    return bg, card


def scene_11(idx, total):
    bg = bg_navy(watermark="QR", wm_size=520, wm_alpha=12, wm_xy=(W + 20, 100))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    top_meta(card, part="ACHETER", badge="ÉTAPE 5/5")
    d = ImageDraw.Draw(card)
    ft = fit("Suivez le colis", "Bold", 920, 78, d)
    d.text((80, 286), "Suivez le colis", font=ft, fill=WHITE)
    d.text((80, 286 + ft.size + 14), "Référence + téléphone, ou code QR.", font=f(32, "Regular"), fill=MUTED)
    card = phone_scene(card, "Screenshot_20261212-220553.png", y=470, width=600)
    d = ImageDraw.Draw(card)
    # timeline
    y = 1630
    d.rounded_rectangle([80, y - 46, W - 80, y + 74], 28, fill=(255, 255, 255, 16))
    steps = ["Commandé", "Préparé", "En route", "Livré"]
    x0, x1 = 130, W - 130
    d.line([x0, y - 8, x1, y - 8], fill=(255, 255, 255, 55), width=3)
    for i, s in enumerate(steps):
        x = x0 + (x1 - x0) * i / 3
        col = GREEN if i < 3 else (255, 255, 255, 90)
        d.ellipse([x - 9, y - 17, x + 9, y + 1], fill=col)
        d.text((x, y + 24), s, font=f(24, "SemiBold"), fill=(255, 255, 255, 210), anchor="mm")
    footer(card, idx, total)
    return bg, card


def scene_12(idx, total):
    return divider(idx, total, "PARTIE 2", "2", "COMMENT\nVENDRE", "Gratuit · commission de 10 %.", 6,
                   color=GREEN, caption="De la boutique au reversement.",
                   shots=["Screenshot_20261212-220459.png", "Screenshot_20261212-220414.png",
                          "Screenshot_20261212-220520.png"])


def scene_13(idx, total):
    return step_scene(idx, total, "VENDRE", "1/6", "Cliquez sur Vendre",
                      "En haut du site, à droite.",
                      ["Boutique en ligne", "Sans publicité"],
                      "Screenshot_20261212-220020.png", ring=(490, 222, 645, 280))


def scene_14(idx, total):
    return step_scene(idx, total, "VENDRE", "2/6", "Créez votre boutique",
                      "Nom, téléphone, mot de passe : c'est prêt.",
                      ["Gratuit", "2 minutes", "Sans paperasse"],
                      "Screenshot_20261212-220459.png")


def scene_15(idx, total):
    bg = bg_navy(watermark="NEW", wm_size=460, wm_alpha=10, wm_xy=(W + 20, 120))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    top_meta(card, part="VENDRE", badge="ÉTAPE 3/6")
    d = ImageDraw.Draw(card)
    ft = fit("Publiez l'article", "Bold", 920, 76, d)
    d.text((80, 286), "Publiez l'article", font=ft, fill=WHITE)
    d.text((80, 286 + ft.size + 14), "Nom, prix, stock, description, photos.", font=f(32, "Regular"), fill=MUTED)
    chip_row(d, 470, ["3 photos", "Prix libre", "Visible partout"], f(29, "SemiBold"),
             fg=WHITE, bg=(255, 255, 255, 22))
    card = phone_scene(card, "Screenshot_20261212-220414.png", y=580, width=640)
    d = ImageDraw.Draw(card)
    # badge EN LIGNE
    bx, by = 648, 616
    d.rounded_rectangle([bx, by, bx + 250, by + 74], 37, fill=GREEN)
    icon(d, "check", bx + 38, by + 37, 16, WHITE, 7)
    d.text((bx + 66, by + 37), "EN LIGNE", font=f(28, "Bold"), fill=WHITE, anchor="lm")
    footer(card, idx, total)
    return bg, card


def scene_16(idx, total):
    bg = bg_navy()
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 250), "ÉTAPE 4/6 · VOTRE PRIX", font=f(30, "SemiBold"), fill=AMBER)
    ft = fit("Vous fixez\nvotre prix", "Bold", 920, 104, d)
    block(d, (80, 300), "Vous fixez\nvotre prix", ft, WHITE, 1.06)
    d.text((80, 620), "Le prix que VOUS voulez recevoir.", font=f(36, "Regular"), fill=MUTED)

    y = 760
    card = shadow(card, (80, y, W - 80, y + 300), 40, 30, (0, 18), 140)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([80, y, W - 80, y + 300], 40, fill=(255, 255, 255, 14))
    d.text((126, y + 46), "PRIX VENDEUR", font=f(26, "SemiBold"), fill=(255, 255, 255, 150))
    d.text((126, y + 96), "25 000 F", font=f(110, "Bold"), fill=AMBER)
    d.text((126, y + 224), "Modifiable à tout moment", font=f(28, "Regular"), fill=(255, 255, 255, 160))
    # slider
    sy = 1160
    d.rounded_rectangle([80, sy, W - 80, sy + 10], 5, fill=(255, 255, 255, 40))
    d.rounded_rectangle([80, sy, 560, sy + 10], 5, fill=AMBER)
    d.ellipse([528, sy - 26, 592, sy + 36], fill=WHITE)
    d.ellipse([546, sy - 8, 574, sy + 18], fill=AMBER)
    d.text((80, sy + 60), "Vous gardez la main sur votre marge.", font=f(30, "Regular"), fill=MUTED)
    d.text((80, 1310), "La commission est ajoutée AU-DESSUS de votre prix.", font=f(32, "SemiBold"),
           fill=(255, 255, 255, 200))
    d.rounded_rectangle([80, 1440, W - 80, 1610], 32, fill=(255, 255, 255, 14))
    icon(d, "tag", 140, 1525, 26, AMBER, 7)
    d.text((196, 1478), "0 F d'inscription", font=f(30, "SemiBold"), fill=WHITE)
    d.text((196, 1528), "0 F d'abonnement · 0 F de mise en ligne", font=f(28, "Regular"),
           fill=(255, 255, 255, 175))
    footer(card, idx, total)
    return bg, card


def scene_17(idx, total):
    bg = bg_navy(watermark="%", wm_size=980, wm_alpha=10, wm_xy=(W + 40, 420))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 220), "LA COMMISSION", font=f(30, "SemiBold"), fill=AMBER)
    ft = fit("10 % ajoutés au-dessus", "Bold", 920, 84, d)
    d.text((80, 270), "10 % ajoutés au-dessus", font=ft, fill=WHITE)
    d.text((80, 400), "Le client voit le prix final. Vous, vos 25 000 F.", font=f(33, "Regular"), fill=MUTED)

    rows = [("Votre prix", "25 000 F", (255, 255, 255, 200)),
            ("Commission PEROKADO 10 %", "+ 2 500 F", AMBER)]
    for i, (l, v, c) in enumerate(rows):
        y = 520 + i * 130
        d.text((80, y), l, font=f(34, "Regular"), fill=(255, 255, 255, 210))
        d.text((W - 80, y), v, font=f(40, "SemiBold"), fill=c, anchor="ra")
        d.line([80, y + 82, W - 80, y + 82], fill=(255, 255, 255, 32), width=2)

    y = 790
    card = shadow(card, (80, y, W - 80, y + 260), 40, 30, (0, 18), 150)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([80, y, W - 80, y + 260], 40, fill=AMBER)
    d.text((126, y + 40), "LE CLIENT PAIE", font=f(28, "Bold"), fill=(60, 40, 0))
    d.text((126, y + 82), "27 500 F", font=f(100, "Bold"), fill=NAVY)
    d.text((W - 126, y + 190), "prix vendeur + 10 %", font=f(26, "Regular"), fill=(70, 48, 0), anchor="ra")

    y = 1120
    d.rounded_rectangle([80, y, W - 80, y + 250], 36, fill=(255, 255, 255, 14))
    d.ellipse([116, y + 46, 196, y + 126], fill=GREEN)
    icon(d, "check", 156, y + 86, 26, WHITE, 9)
    d.text((220, y + 56), "Vous recevez", font=f(32, "Regular"), fill=(255, 255, 255, 200))
    d.text((220, y + 100), "25 000 F", font=f(72, "Bold"), fill=WHITE)
    d.text((220, y + 190), "au franc près, dès que la livraison est validée.", font=f(26, "Regular"),
           fill=(255, 255, 255, 180))

    d.text((80, 1470), "Zéro frais d'inscription. Zéro abonnement.", font=f(32, "SemiBold"),
           fill=(255, 255, 255, 200))
    footer(card, idx, total)
    return bg, card


def scene_18(idx, total):
    bg = bg_photo("commercante-colis.jpg", top=0.0, bottom=0.70, dim=0.05)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # panneau bas
    card = shadow(card, (0, 1080, W, 1920), 50, 30, (0, -10), 120)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([0, 1080, W, 1920], 50, fill=CREAM)
    d.text((80, 1160), "ÉTAPE 5/6", font=f(28, "SemiBold"), fill=(190, 110, 0))
    ft = fit("Préparez le colis", "Bold", 900, 84, d)
    d.text((80, 1200), "Préparez le colis", font=ft, fill=NAVY)
    d.text((80, 1330), "Déposez sous 12 h. On s'occupe du reste.", font=f(34, "Regular"), fill=(90, 100, 115))
    steps = [("Commande", "check"), ("Colis prêt", "tag"), ("Livraison", "truck"), ("Encaissement", "wallet")]
    y = 1420
    for i, (lab, k) in enumerate(steps):
        cx = 80 + 112 + i * 225
        d.ellipse([cx - 40, y - 40, cx + 40, y + 40], fill=WHITE, outline=(215, 205, 190), width=2)
        icon(d, k, cx, y, 18, AMBER if i < 2 else NAVY, 6)
        d.text((cx, y + 62), lab, font=f(23, "SemiBold"), fill=NAVY, anchor="ma")
    d.text((80, 1600), "PEROKADO livre et encaisse pour vous.", font=f(30, "SemiBold"), fill=(70, 82, 96))
    d.text((80, 1650), "Vous n'avez ni livreur ni caisse à gérer.", font=f(27, "Regular"), fill=(120, 128, 140))
    footer(card, idx, total, dark=True)
    return bg, card


def scene_19(idx, total):
    bg = bg_navy(watermark="F", wm_size=900, wm_alpha=10, wm_xy=(W + 60, 380))
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 200), "ÉTAPE 6/6", font=f(30, "SemiBold"), fill=GREEN)
    ft = fit("Votre argent, sur Wave", "Bold", 900, 78, d)
    d.text((80, 250), "Votre argent, sur Wave", font=ft, fill=WHITE)
    d.text((80, 386), "Reversé dès paiement et livraison validés.", font=f(33, "Regular"), fill=MUTED)

    y = 500
    card = shadow(card, (80, y, W - 80, y + 780), 44, 34, (0, 20), 160)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([80, y, W - 80, y + 780], 44, fill=(255, 255, 255, 15))
    d.rounded_rectangle([126, y + 40, 186, y + 100], 18, fill=AMBER)
    d.text((156, y + 70), "P", font=f(36, "Bold"), fill=NAVY, anchor="mm")
    d.text((206, y + 54), "Espace vendeur", font=f(34, "SemiBold"), fill=WHITE)
    d.text((206, y + 96), "Boutique Aya Fashion", font=f(26, "Regular"), fill=(255, 255, 255, 160))
    d.line([126, y + 136, W - 126, y + 136], fill=(255, 255, 255, 40), width=2)
    stats = [("Ventes du mois", "12"), ("Gains", "250 000 F"), ("Reversé", "225 000 F")]
    for i, (l, v) in enumerate(stats):
        yy = y + 176 + i * 128
        d.text((126, yy), l, font=f(30, "Regular"), fill=(255, 255, 255, 175))
        d.text((W - 126, yy - 6), v, font=f(46 if i else 40, "Bold"), fill=AMBER if i == 1 else WHITE, anchor="ra")
        d.line([126, yy + 86, W - 126, yy + 86], fill=(255, 255, 255, 26), width=2)
    d.rounded_rectangle([126, y + 590, W - 126, y + 700], 30, fill=GREEN)
    icon(d, "wallet", 170, y + 645, 18, WHITE, 6)
    d.text((206, y + 645), "Reversement Wave", font=f(32, "SemiBold"), fill=WHITE, anchor="lm")
    d.text((W - 150, y + 645), "225 000 F", font=f(36, "Bold"), fill=WHITE, anchor="rm")

    d.text((80, 1340), "Suivez vos ventes et vos reversements en temps réel.",
           font=f(30, "Regular"), fill=(255, 255, 255, 190))
    d.rounded_rectangle([80, 1420, 760, 1490], 35, fill=(255, 255, 255, 18))
    icon(d, "shield", 122, 1455, 17, GREEN, 6)
    d.text((160, 1455), "Paiement sécurisé · commission transparente", font=f(26, "Regular"),
           fill=(255, 255, 255, 210), anchor="lm")
    footer(card, idx, total)
    return bg, card


def scene_20(idx, total):
    bg = bg_cream(watermark="OK")
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 210), "POURQUOI PEROKADO", font=f(30, "SemiBold"), fill=(190, 110, 0))
    ft = fit("Achetez en confiance", "Bold", 920, 88, d)
    d.text((80, 260), "Achetez en confiance", font=ft, fill=NAVY)
    d.text((80, 400), "Tout est pensé pour vous protéger.", font=f(34, "Regular"), fill=(90, 100, 115))

    tiles = [("Prix affichés", "En FCFA, sans surprise", "tag"),
             ("Paiement sécurisé", "Mobile money", "shield"),
             ("Colis suivi", "Par QR code", "qr"),
             ("Support WhatsApp", "Une équipe à Daloa", "chat")]
    for i, (t, s, k) in enumerate(tiles):
        x = 80 + (i % 2) * 480
        y = 540 + (i // 2) * 400
        card = shadow(card, (x, y, x + 440, y + 350), 36, 20, (0, 12), 60)
        d = ImageDraw.Draw(card)
        d.rounded_rectangle([x, y, x + 440, y + 350], 36, fill=WHITE)
        d.rounded_rectangle([x + 40, y + 40, x + 140, y + 140], 28, fill=(255, 153, 0, 30))
        icon(d, k, x + 90, y + 90, 28, AMBER, 8)
        d.text((x + 40, y + 172), t, font=f(35, "SemiBold"), fill=NAVY)
        d.text((x + 40, y + 230), s, font=f(27, "Regular"), fill=(110, 118, 130))

    d.rounded_rectangle([80, 1400, W - 80, 1560], 32, fill=NAVY)
    d.text((126, 1450), "Daloa · Côte d'Ivoire", font=f(30, "SemiBold"), fill=AMBER)
    d.text((126, 1494), "Livraison suivie dans toute la ville et au-delà.", font=f(28, "Regular"),
           fill=(255, 255, 255, 210))
    footer(card, idx, total, dark=True)
    return bg, card


def scene_21(idx, total):
    bg = vgrad((255, 170, 40), (240, 132, 0))
    bg = glow(bg, W * .5, H * .2, 900, (255, 220, 150), .35)
    bg = grain(bg)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    d.text((80, 250), "ALORS, ON Y VA ?", font=f(32, "Bold"), fill=(80, 45, 0))
    ft = fit("Passez à l'action", "Bold", 920, 104, d)
    d.text((80, 310), "Passez à l'action", font=ft, fill=NAVY)
    d.text((80, 470), "Achetez en 5 étapes. Vendez en 6.", font=f(38, "Regular"), fill=(70, 45, 10))

    y = 640
    card = shadow(card, (80, y, W - 80, y + 330), 44, 34, (0, 22), 90)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([80, y, W - 80, y + 330], 44, fill=WHITE)
    d.text((126, y + 44), "LA BOUTIQUE", font=f(26, "SemiBold"), fill=(150, 105, 40))
    d.text((126, y + 84), "perokado.com", font=f(84, "Bold"), fill=NAVY)
    d.text((126, y + 200), "Ouvert 24 h/24 · livraison à Daloa", font=f(28, "Regular"), fill=(110, 118, 130))
    icon(d, "check", W - 170, y + 120, 34, GREEN, 10)

    d.rounded_rectangle([80, 1050, W - 80, 1170], 60, fill=NAVY)
    d.text((W / 2, 1110), "ACHETER", font=f(36, "Bold"), fill=WHITE, anchor="mm")
    d.rounded_rectangle([80, 1200, W - 80, 1320], 60, outline=NAVY, width=4)
    d.text((W / 2, 1260), "VENDRE", font=f(36, "Bold"), fill=NAVY, anchor="mm")

    d.text((80, 1420), "Un doute ? Écrivez-nous sur WhatsApp.", font=f(32, "Regular"), fill=(70, 45, 10))
    d.text((80, 1480), "+225 05 01 30 33 43", font=f(40, "Bold"), fill=NAVY)
    footer(card, idx, total, label="PEROKADO · DALOA", dark=True)
    return bg.convert("RGB"), card


def scene_22(idx, total):
    bg = bg_navy(watermark=None)
    bg = glow(bg, W * .5, H * .35, 800, AMBER, .10)
    card = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    card = paste(card, logo(130), ((W - 130) / 2, 560))
    d = ImageDraw.Draw(card)
    d.text((W / 2, 730), "PEROKADO", font=f(34, "SemiBold"), fill=AMBER, anchor="ma")
    ft = fit("Commandez en ligne,\non livre chez vous.", "Bold", 920, 88, d)
    block(d, (W / 2, 810), "Commandez en ligne,\non livre chez vous.", ft, WHITE, 1.1, align="center", anchor="ma")
    d.text((W / 2, 1120), "Daloa · Côte d'Ivoire", font=f(34, "Regular"), fill=MUTED, anchor="ma")
    d.rounded_rectangle([140, 1230, W - 140, 1370], 38, fill=(255, 255, 255, 16))
    icon(d, "chat", 200, 1300, 26, GREEN, 6)
    d.text((252, 1266), "WhatsApp", font=f(26, "Regular"), fill=(255, 255, 255, 170))
    d.text((252, 1310), "+225 05 01 30 33 43", font=f(38, "Bold"), fill=WHITE)
    d.text((W / 2, 1470), "perokado.com", font=f(46, "Bold"), fill=AMBER, anchor="ma")
    footer(card, idx, total)
    return bg, card


SCENES = [scene_01, scene_02, scene_03, scene_04, scene_05, scene_06, scene_07, scene_08,
          scene_09, scene_10, scene_11, scene_12, scene_13, scene_14, scene_15, scene_16,
          scene_17, scene_18, scene_19, scene_20, scene_21, scene_22]


def main():
    total = len(SCENES)
    for i, fn in enumerate(SCENES):
        bg, card = fn(i, total)
        bg.convert("RGB").save(os.path.join(BUILD, f"bg_{i+1:02d}.png"))
        card.save(os.path.join(BUILD, f"card_{i+1:02d}.png"))
        print("scene", i + 1, fn.__name__, bg.size, card.size)


if __name__ == "__main__":
    main()
