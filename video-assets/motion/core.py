#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PEROKADO — moteur de motion design vectoriel (1080x1920, 30 i/s).
Aucune photo : tout est dessiné image par image (formes, typographie, UI)."""
import os
import math
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BASE)
FONTS = os.path.join(ROOT, "fonts")

NAVY   = (11, 18, 28)
NAVY2  = (18, 28, 42)
NAVY3  = (26, 38, 54)
AMBER  = (255, 153, 0)
AMBER2 = (255, 184, 77)
CREAM  = (247, 244, 239)
WHITE  = (255, 255, 255)
GREEN  = (18, 161, 80)
GREEN2 = (52, 199, 123)
MUTED  = (148, 162, 181)
INK    = (20, 28, 40)
RED    = (232, 76, 61)
BLUE   = (32, 120, 235)

_cache = {}
def F(size, weight="Regular"):
    k = (int(size), weight)
    if k not in _cache:
        _cache[k] = ImageFont.truetype(os.path.join(FONTS, f"Poppins-{weight}.ttf"), int(size))
    return _cache[k]


# ---------------------------------------------------------------- maths
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def seg(t, start, dur):
    if dur <= 0:
        return 1.0 if t >= start else 0.0
    return clamp((t - start) / dur)


def eo(x):            # ease out cubic
    x = clamp(x); return 1 - (1 - x) ** 3

def eio(x):           # ease in out
    x = clamp(x); return 3 * x * x - 2 * x * x * x

def eob(x):           # ease out back (rebond doux)
    x = clamp(x)
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    c1, c3 = 1.70158, 2.70158
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2

def lerp(a, b, t):
    return a + (b - a) * t

def mix(c1, c2, t):
    t = clamp(t)
    return tuple(int(round(a + (b - a) * t)) for a, b in zip(c1, c2))

def A(color, alpha, bg):
    """couleur 'color' a alpha par-dessus 'bg' (aplati, pas de transparence PIL)"""
    return mix(bg, color, alpha)


# ---------------------------------------------------------------- texte
def T(d, xy, s, font, fill, anchor="la", spacing=1.16, align="left"):
    d.multiline_text(xy, s, font=font, fill=fill, anchor=anchor,
                     spacing=int(font.size * (spacing - 1)), align=align)


def TW(d, s, font):
    return d.textlength(s, font=font)


def fit(text, weight, maxw, size, d, mini=40):
    while size > mini:
        ft = F(size, weight)
        if max(TW(d, line, ft) for line in text.split("\n")) <= maxw:
            return ft
        size -= 2
    return F(mini, weight)


def rise(xy, t, start, dur, dist=40, ease=eo):
    """position decalee vers le bas puis remontee"""
    p = ease(seg(t, start, dur))
    return (xy[0], xy[1] + dist * (1 - p)), p


# ---------------------------------------------------------------- formes
def RR(d, box, r, fill=None, outline=None, width=2):
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)


def C(d, cx, cy, r, fill=None, outline=None, width=2):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill, outline=outline, width=width)


def line(d, pts, color, w=3):
    d.line(pts, fill=color, width=w, joint="curve")


def chip(d, x, y, label, font, fg, bg, pad=24, h=56, r=28, dot=None):
    w = TW(d, label, font) + pad * 2 + (24 if dot else 0)
    RR(d, [x, y, x + w, y + h], r, fill=bg)
    tx = x + pad
    if dot:
        C(d, tx + 6, y + h / 2, 6, fill=dot); tx += 24
    T(d, (tx, y + h / 2), label, font, fg, anchor="lm")
    return w


def chip_row(d, y, labels, font, fg, bg, maxw=940, gap=14, pad=24):
    ws = [TW(d, l, font) + pad * 2 for l in labels]
    tot = sum(ws) + gap * (len(labels) - 1)
    x = (W - tot) / 2
    for l, w in zip(labels, ws):
        chip(d, x, y, l, font, fg, bg, pad=pad)
        x += w + gap


# ---------------------------------------------------------------- icones
def _s(d, pts, color, w):
    d.line(pts, fill=color, width=w, joint="curve")


def icon(d, kind, cx, cy, s, color, w=6):
    if kind == "cart":
        _s(d, [(cx - s * .95, cy - s * .62), (cx - s * .66, cy - s * .62), (cx - s * .38, cy + s * .22)], color, w)
        _s(d, [(cx - s * .58, cy - s * .22), (cx + s * .84, cy - s * .22), (cx + s * .64, cy + s * .22),
               (cx - s * .38, cy + s * .22)], color, w)
        C(d, cx - s * .28, cy + s * .62, s * .13, fill=color)
        C(d, cx + s * .46, cy + s * .62, s * .13, fill=color)
    elif kind == "store":
        _s(d, [(cx - s * .9, cy + s * .8), (cx - s * .9, cy - s * .18), (cx + s * .9, cy - s * .18),
               (cx + s * .9, cy + s * .8)], color, w)
        _s(d, [(cx - s, cy - s * .18), (cx + s, cy - s * .18)], color, w)
        for i in range(4):
            x0 = cx - s + i * s * .5
            d.arc([x0, cy - s * .52, x0 + s * .5, cy + s * .08], 180, 360, fill=color, width=w)
        d.rounded_rectangle([cx - s * .2, cy + s * .24, cx + s * .2, cy + s * .8], 4, outline=color, width=w)
    elif kind == "truck":
        d.rounded_rectangle([cx - s * .95, cy - s * .5, cx + s * .22, cy + s * .32], 6, outline=color, width=w)
        _s(d, [(cx + s * .22, cy - s * .18), (cx + s * .55, cy - s * .18), (cx + s * .82, cy + s * .08),
               (cx + s * .82, cy + s * .32), (cx + s * .22, cy + s * .32)], color, w)
        for ox in (-.5, .5):
            C(d, cx + ox * s * .62, cy + s * .42, s * .17, outline=color, width=w)
    elif kind == "box":
        _s(d, [(cx - s, cy - s * .45), (cx, cy - s * .83), (cx + s, cy - s * .45), (cx + s, cy + s * .42),
               (cx, cy + s * .82), (cx - s, cy + s * .42), (cx - s, cy - s * .45)], color, w)
        _s(d, [(cx - s, cy - s * .45), (cx, cy - s * .07), (cx + s, cy - s * .45)], color, w)
        _s(d, [(cx, cy - s * .07), (cx, cy + s * .8)], color, w)
    elif kind == "check":
        _s(d, [(cx - s * .72, cy + s * .02), (cx - s * .2, cy + s * .52), (cx + s * .76, cy - s * .5)], color, w)
    elif kind == "shield":
        d.polygon([(cx, cy - s), (cx + s * .82, cy - s * .62), (cx + s * .7, cy + s * .3), (cx, cy + s),
                   (cx - s * .7, cy + s * .3), (cx - s * .82, cy - s * .62)], outline=color, width=w)
        _s(d, [(cx - s * .34, cy), (cx - s * .04, cy + s * .3), (cx + s * .4, cy - s * .26)], color, w)
    elif kind == "qr":
        for ox, oy in [(-1, -1), (1, -1), (-1, 1)]:
            x0, y0 = cx + ox * s * .46 - s * .34, cy + oy * s * .46 - s * .34
            d.rounded_rectangle([x0, y0, x0 + s * .68, y0 + s * .68], 4, outline=color, width=w)
            d.rectangle([x0 + s * .22, y0 + s * .22, x0 + s * .46, y0 + s * .46], fill=color)
        for i in range(3):
            for j in range(3):
                if (i + j) % 2 == 0:
                    d.rectangle([cx + s * .12 + i * s * .17, cy + s * .12 + j * s * .17,
                                 cx + s * .24 + i * s * .17, cy + s * .24 + j * s * .17], fill=color)
    elif kind == "chat":
        d.rounded_rectangle([cx - s, cy - s * .8, cx + s, cy + s * .34], int(s * .38), fill=color)
        d.polygon([(cx - s * .22, cy + s * .3), (cx - s * .02, cy + s * .3), (cx - s * .32, cy + s * .8)], fill=color)
        for k in (-1, 0, 1):
            C(d, cx + k * s * .38, cy - s * .24, s * .1, fill=color if False else (11, 18, 28))
    elif kind == "phone":
        d.rounded_rectangle([cx - s * .45, cy - s, cx + s * .45, cy + s], 12, outline=color, width=w)
        C(d, cx, cy + s * .68, s * .08, fill=color)
    elif kind == "pin":
        C(d, cx, cy - s * .25, s * .55, outline=color, width=w)
        d.polygon([(cx - s * .36, cy + s * .05), (cx + s * .36, cy + s * .05), (cx, cy + s)], fill=color)
        C(d, cx, cy - s * .25, s * .17, fill=color)
    elif kind == "coin":
        C(d, cx, cy, s, fill=color)
        C(d, cx, cy, s * .72, outline=(255, 255, 255), width=max(2, int(w * .6)))
        T(d, (cx, cy - s * .05), "F", F(int(s * .95), "Bold"), (255, 255, 255), anchor="mm")
    elif kind == "scooter":
        C(d, cx - s * .62, cy + s * .5, s * .26, outline=color, width=w)
        C(d, cx + s * .62, cy + s * .5, s * .26, outline=color, width=w)
        _s(d, [(cx - s * .62, cy + s * .5), (cx - s * .2, cy + s * .05), (cx + s * .2, cy + s * .05),
               (cx + s * .5, cy + s * .5)], color, w)
        _s(d, [(cx + s * .16, cy + s * .05), (cx + s * .46, cy - s * .55)], color, w)
        _s(d, [(cx + s * .3, cy - s * .55), (cx + s * .65, cy - s * .55)], color, w)
    elif kind == "bell":
        d.arc([cx - s * .7, cy - s * .85, cx + s * .7, cy + s * .45], 180, 360, fill=color, width=w)
        _s(d, [(cx - s * .7, cy - s * .2), (cx - s * .7, cy + s * .25), (cx + s * .7, cy + s * .25),
               (cx + s * .7, cy - s * .2)], color, w)
        C(d, cx, cy + s * .55, s * .16, fill=color)
    elif kind == "tag":
        d.polygon([(cx - s * .85, cy - s * .2), (cx - s * .2, cy - s * .85), (cx + s * .85, cy + s * .2),
                   (cx + s * .2, cy + s * .85)], outline=color, width=w)
        C(d, cx - s * .32, cy - s * .37, s * .12, fill=color)
    elif kind == "search":
        C(d, cx - s * .15, cy - s * .15, s * .55, outline=color, width=w)
        _s(d, [(cx + s * .27, cy + s * .27), (cx + s * .8, cy + s * .8)], color, w)
    elif kind == "shop":
        _s(d, [(cx - s * .95, cy + s * .8), (cx - s * .95, cy - s * .1), (cx + s * .95, cy - s * .1),
               (cx + s * .95, cy + s * .8)], color, w)
        _s(d, [(cx - s * .95, cy - s * .1), (cx - s * .7, cy - s * .8), (cx + s * .7, cy - s * .8),
               (cx + s * .95, cy - s * .1)], color, w)
        _s(d, [(cx + s * .0, cy - s * .8), (cx, cy - s * .1)], color, w)
    elif kind == "wave":
        for i, r in enumerate((.35, .6, .85)):
            d.arc([cx - s * r, cy - s * r, cx + s * r, cy + s * r], 120, 240, fill=color, width=w)
    elif kind == "plus":
        _s(d, [(cx - s * .7, cy), (cx + s * .7, cy)], color, w)
        _s(d, [(cx, cy - s * .7), (cx, cy + s * .7)], color, w)
    elif kind == "minus":
        _s(d, [(cx - s * .7, cy), (cx + s * .7, cy)], color, w)


# ---------------------------------------------------------------- UI
def phone(d, x, y, w, h, screen=WHITE):
    RR(d, [x, y, x + w, y + h], 56, fill=(6, 10, 16))
    RR(d, [x + 5, y + 5, x + w - 5, y + h - 5], 50, outline=(52, 64, 82), width=2)
    RR(d, [x + 14, y + 14, x + w - 14, y + h - 14], 42, fill=screen)
    RR(d, [x + w / 2 - 52, y + 24, x + w / 2 + 52, y + 36], 6, fill=(6, 10, 16))


def cursor(d, x, y, scale=1.0, press=0.0):
    s = 1.0 - 0.16 * press
    pts = [(x, y), (x, y + 46 * s), (x + 13 * s, y + 33 * s), (x + 24 * s, y + 56 * s),
           (x + 35 * s, y + 50 * s), (x + 24 * s, y + 27 * s), (x + 43 * s, y + 24 * s)]
    d.polygon(pts, fill=WHITE, outline=(12, 18, 28))


def ripple(d, cx, cy, p, color=AMBER, bg=WHITE, rmax=62):
    if 0 <= p <= 1:
        r = 12 + rmax * p
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=A(color, 1 - p, bg), width=4)


def keycap(d, x, y, w, h, label, font, fill, fg, pressed=0.0):
    dy = 4 * pressed
    RR(d, [x, y + 5, x + w, y + h + 5], 14, fill=(0, 0, 0))
    RR(d, [x, y + dy, x + w, y + h + dy], 14, fill=fill)
    T(d, (x + w / 2, y + h / 2 + dy), label, font, fg, anchor="mm")


# ---------------------------------------------------------------- fonds
_bg_cache = {}
def bg_navy(with_grid=True, glow=True):
    key = (with_grid, glow)
    if key in _bg_cache:
        return _bg_cache[key]
    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    top, bot = 9, 30
    for y in range(H):
        c = mix((9, 15, 24), (20, 31, 46), y / H)
        d.line([(0, y), (W, y)], fill=c)
    # halos
    for cx, cy, r, col, a in [(W * .88, H * .1, 720, AMBER, .10), (W * .05, H * .8, 760, (30, 90, 210), .10)]:
        steps = 26
        for i in range(steps, 0, -1):
            rr = r * i / steps
            aa = a * (1 - i / steps) ** 1.4
            col2 = mix((20, 31, 46), col, aa * 3)
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=col2, width=2)
    if with_grid:
        for x in range(-200, W + 400, 90):
            d.line([(x, 0), (x - 300, H)], fill=(24, 36, 51), width=1)
    if glow:
        for x in range(0, W, 4):
            d.line([(x, 0), (x, 3)], fill=(255, 153, 0))
    _bg_cache[key] = im
    return im


_bg_cream = None
def bg_cream():
    global _bg_cream
    if _bg_cream is None:
        im = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(im)
        for y in range(H):
            d.line([(0, y), (W, y)], fill=mix((250, 247, 241), (233, 225, 213), y / H))
        for x in range(-300, W + 400, 96):
            d.line([(x, 0), (x - 260, H)], fill=(239, 232, 221), width=2)
        _bg_cream = im
    return _bg_cream


_bg_amber = None
def bg_amber():
    global _bg_amber
    if _bg_amber is None:
        im = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(im)
        for y in range(H):
            d.line([(0, y), (W, y)], fill=mix((255, 178, 54), (238, 128, 0), y / H))
        _bg_amber = im
    return _bg_amber


def dots(d, t, color=(255, 255, 255), n=26, alpha=.10, bg=NAVY, seed=7):
    import random
    rnd = random.Random(seed)
    for i in range(n):
        x = rnd.uniform(0, W)
        y0 = rnd.uniform(0, H)
        sp = rnd.uniform(6, 22)
        r = rnd.uniform(1.5, 4.5)
        y = (y0 - t * sp) % (H + 80) - 40
        d.ellipse([x - r, y - r, x + r, y + r], fill=A(color, alpha, bg))


def arc_deco(d, cx, cy, r, t, color=AMBER, bg=NAVY, width=6, n=3, alpha=.35):
    for i in range(n):
        rr = r + i * 46
        a0 = (t * 22 + i * 120) % 360
        d.arc([cx - rr, cy - rr, cx + rr, cy + rr], a0, a0 + 70,
              fill=A(color, alpha, bg), width=width)


# ---------------------------------------------------------------- rail d'etapes
def step_rail(d, y, labels, active, t_local, color=AMBER, fg_on=WHITE, fg_off=(120, 134, 152), bg=NAVY):
    n = len(labels)
    x0, x1 = 96, W - 96
    line(d, [(x0, y), (x1, y)], A((255, 255, 255), .12, bg), 3)
    # progression
    if active > 0:
        line(d, [(x0, y), (lerp(x0, x1, active / (n - 1)), y)], A(color, .55, bg), 3)
    for i, lab in enumerate(labels):
        x = lerp(x0, x1, i / (n - 1))
        on = i <= active
        cur = i == active
        r = 13 if not cur else 15
        C(d, x, y, r, fill=color if on else A((255, 255, 255), .12, bg))
        if on:
            icon(d, "check", x, y, 7, NAVY, 3)
        T(d, (x, y + 34), lab, F(19, "SemiBold"), fg_on if cur else fg_off, anchor="ma")


def progress_bar(d, y, p, color=AMBER, bg=NAVY):
    line(d, [(80, y), (W - 80, y)], A((255, 255, 255), .10, bg), 4)
    line(d, [(80, y), (80 + (W - 160) * clamp(p), y)], color, 4)


# ---------------------------------------------------------------- art plat
def art_airfryer(d, x, y, w, h, c1=(38, 44, 54), c2=(24, 28, 36), accent=AMBER):
    """friteuse plate, style vectoriel"""
    RR(d, [x + w * .1, y + h * .12, x + w * .9, y + h * .86], int(w * .12), fill=c1)
    RR(d, [x + w * .16, y + h * .2, x + w * .84, y + h * .46], int(w * .07), fill=c2)
    # panier
    RR(d, [x + w * .2, y + h * .5, x + w * .8, y + h * .8], int(w * .05), fill=(48, 54, 66))
    RR(d, [x + w * .26, y + h * .55, x + w * .74, y + h * .75], int(w * .04), fill=(255, 196, 92))
    for i in range(3):
        d.line([(x + w * (.3 + i * .14), y + h * .56), (x + w * (.3 + i * .14), y + h * .74)],
               fill=(214, 148, 44), width=3)
    # poignee
    RR(d, [x + w * .42, y + h * .78, x + w * .58, y + h * .9], int(w * .03), fill=c2)
    # commande
    C(d, x + w * .5, y + h * .32, w * .055, fill=accent)
    C(d, x + w * .5, y + h * .32, w * .028, fill=c2)


def path_cursor(d, t, pts, times, presses=(), scale=1.0):
    """un seul curseur qui suit une suite de points dans le temps"""
    if t < times[0] - .05:
        return pts[0]
    if t <= times[0]:
        x, y = pts[0]
    elif t >= times[-1]:
        x, y = pts[-1]
    else:
        x, y = pts[-1]
        for i in range(len(times) - 1):
            if times[i] <= t <= times[i + 1]:
                p = eio((t - times[i]) / max(1e-6, times[i + 1] - times[i]))
                x = lerp(pts[i][0], pts[i + 1][0], p)
                y = lerp(pts[i][1], pts[i + 1][1], p)
                break
    pr = 0.0
    for pt in presses:
        if abs(t - pt) < .16:
            pr = 1 - abs(t - pt) / .16
    cursor(d, x, y, scale, pr)
    return x, y
