#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Les 22 scènes animées. Chaque fonction dessine une frame à l'instant t."""
import math
from core import *
import core


# ================================================================ utilitaires
def typed(s, p):
    n = int(round(len(s) * clamp(p)))
    return s[:n]


def caret(d, x, y, h, t, color=AMBER, on=True):
    if on and (t * 2.2) % 1 < 0.55:
        d.rectangle([x, y - h * .8, x + 3, y + h * .2], fill=color)


def move_cursor(d, t, t0, t1, p0, p1, press_at=None, press_dur=.22, scale=1.0):
    if t < t0 - .05:
        return p0
    p = eio(seg(t, t0, t1))
    x, y = lerp(p0[0], p1[0], p), lerp(p0[1], p1[1], p)
    pr = 0.0
    if press_at is not None:
        pr = 1 - abs(clamp((t - press_at) / press_dur, -1, 1))
        if t < press_at - press_dur or t > press_at + press_dur:
            pr = 0.0
    cursor(d, x, y, scale, pr)
    return x, y


def tap(d, t, at, x, y, color=AMBER, bg=WHITE, dur=.55):
    if t >= at:
        ripple(d, x, y, clamp((t - at) / dur), color, bg)


def ui_status(d, x, y, w, dark=False):
    T(d, (x + 8, y), "9:41", F(20, "SemiBold"), INK if not dark else WHITE)
    for i in range(3):
        d.rounded_rectangle([x + w - 62 + i * 9, y + 8, x + w - 58 + i * 9, y + 20], 2,
                            fill=INK if not dark else WHITE)
    d.rounded_rectangle([x + w - 34, y + 6, x + w - 12, y + 20], 4, outline=INK if not dark else WHITE, width=2)


def ui_header(d, x, y, w, label="perokado"):
    T(d, (x + 16, y), label, F(26, "Bold"), NAVY)
    T(d, (x + 16 + TW(d, label, F(26, "Bold")) + 4, y + 4), ".com", F(18, "SemiBold"), AMBER)
    T(d, (x + w - 16, y + 4), "Vendre", F(18, "SemiBold"), NAVY, anchor="ra")


def ui_search(d, x, y, w, h, text, caret_on, t):
    RR(d, [x, y, x + w, y + h], h / 2, fill=(240, 240, 242))
    icon(d, "search", x + 26, y + h / 2, 10, (120, 128, 140), 3)
    T(d, (x + 48, y + h / 2), text, F(21, "Regular"), (60, 68, 80), anchor="lm")
    if caret_on:
        caret(d, x + 48 + TW(d, text, F(21, "Regular")) + 2, y + h / 2 + 10, 20, t, NAVY)


def ui_field(d, x, y, w, h, label, value, focus=0.0, ok=0.0, secret=False, t=0):
    T(d, (x, y - 24), label, F(16, "SemiBold"), (110, 120, 134))
    border = mix((214, 218, 226), AMBER, focus) if ok < .5 else mix((214, 218, 226), GREEN, ok)
    RR(d, [x, y, x + w, y + h], 12, fill=WHITE, outline=border, width=2 + int(2 * focus))
    txt = "•" * len(value) if secret else value
    T(d, (x + 16, y + h / 2), txt, F(21, "Regular"), INK, anchor="lm")
    if ok > .3:
        C(d, x + w - 24, y + h / 2, 12, fill=mix((255, 255, 255), GREEN, ok))
        icon(d, "check", x + w - 24, y + h / 2, 6, mix((255, 255, 255), WHITE, ok), 3)


def ui_button(d, box, label, color=AMBER, fg=NAVY, press=0.0, size=24, icon_kind=None):
    x0, y0, x1, y1 = box
    dy = 4 * press
    RR(d, [x0, y0 + 5, x1, y1 + 5], (y1 - y0) / 2, fill=mix(color, (0, 0, 0), .25))
    RR(d, [x0, y0 + dy, x1, y1 + dy], (y1 - y0) / 2, fill=color)
    cy = (y0 + y1) / 2 + dy
    if icon_kind:
        icon(d, icon_kind, x0 + 44, cy, 13, fg, 5)
        T(d, (x0 + 70, cy), label, F(size, "SemiBold"), fg, anchor="lm")
    else:
        T(d, ((x0 + x1) / 2, cy), label, F(size, "SemiBold"), fg, anchor="mm")


def cat_art(d, kind, cx, cy, s, color=AMBER, dark=NAVY):
    if kind == "fridge":
        RR(d, [cx - s * .55, cy - s, cx + s * .55, cy + s], 10, fill=color)
        d.line([(cx - s * .55, cy - s * .25), (cx + s * .55, cy - s * .25)], fill=dark, width=4)
        d.line([(cx + s * .3, cy - s * .8), (cx + s * .3, cy - s * .5)], fill=dark, width=5)
        d.line([(cx + s * .3, cy + s * .1), (cx + s * .3, cy + s * .4)], fill=dark, width=5)
    elif kind == "drill":
        RR(d, [cx - s * .85, cy - s * .25, cx + s * .25, cy + s * .45], 10, fill=color)
        RR(d, [cx + s * .25, cy - s * .1, cx + s * .55, cy + s * .2], 4, fill=dark)
        d.line([(cx + s * .55, cy + s * .05), (cx + s * .9, cy + s * .05)], fill=dark, width=8)
        RR(d, [cx - s * .7, cy + s * .4, cx - s * .2, cy + s * .75], 6, fill=dark)
    elif kind == "shoe":
        d.polygon([(cx - s * .95, cy + s * .5), (cx - s * .6, cy + s * .05), (cx - s * .05, cy - s * .15),
                   (cx + s * .2, cy + s * .25), (cx + s * .9, cy + s * .4), (cx + s * .95, cy + s * .62),
                   (cx - s * .95, cy + s * .62)], fill=color)
        for i in range(4):
            d.line([(cx - s * .4 + i * s * .3, cy + s * .15), (cx - s * .4 + i * s * .3, cy + s * .4)],
                   fill=dark, width=3)
    elif kind == "tshirt":
        d.polygon([(cx - s * .35, cy - s * .8), (cx + s * .35, cy - s * .8), (cx + s * .95, cy - s * .35),
                   (cx + s * .65, cy), (cx + s * .6, cy + s * .85), (cx - s * .6, cy + s * .85),
                   (cx - s * .65, cy), (cx - s * .95, cy - s * .35)], fill=color)
        d.arc([cx - s * .28, cy - s * .95, cx + s * .28, cy - s * .5], 0, 180, fill=dark, width=4)
    elif kind == "bottle":
        RR(d, [cx - s * .35, cy - s * .55, cx + s * .35, cy + s * .9], 12, fill=color)
        RR(d, [cx - s * .18, cy - s * .85, cx + s * .18, cy - s * .55], 4, fill=dark)
        d.rectangle([cx - s * .25, cy - s * .1, cx + s * .25, cy + s * .25], fill=WHITE)


# ================================================================ 01 marque
def s01(img, d, t, dur):
    dots(d, t, n=30, alpha=.10)
    arc_deco(d, 120, 1560, 220, t, AMBER, NAVY, 5, 3, .30)
    # plaque logo
    p = eob(seg(t, .15, .55))
    s = int(104 * p)
    if s > 4:
        x = 80 + (104 - s) / 2
        RR(d, [x, 150 + (104 - s) / 2, x + s, 150 + (104 - s) / 2 + s], 26, fill=AMBER)
        T(d, (x + s * .38, 150 + (104 - s) / 2 + s * .42), "P", F(int(s * .6), "Bold"), NAVY, anchor="mm")
        d.arc([x + s * .22, 150 + (104 - s) / 2 + s * .52, x + s * .62, 150 + (104 - s) / 2 + s * .82],
              20, 160, fill=NAVY, width=max(3, int(s * .06)))
    q = seg(t, .45, .5)
    if q > 0:
        T(d, (206, 168 + 20 * (1 - q)), "pèrôkadô", F(60, "Bold"), A(WHITE, q, NAVY))
        T(d, (206 + TW(d, "pèrôkadô", F(60, "Bold")) + 4, 190 + 20 * (1 - q)), ".com",
          F(30, "SemiBold"), A(AMBER, q, NAVY))
        T(d, (208, 246 + 16 * (1 - q)), "Daloa & expédition", F(24, "Regular"), A((255, 255, 255), .65 * q, NAVY))

    # titre
    y1, a1 = rise((78, 800), t, .55, .55, 50)
    T(d, y1, "La boutique", F(104, "Bold"), A(WHITE, a1, NAVY))
    y2, a2 = rise((78, 918), t, .7, .55, 50)
    T(d, y2, "en ligne de Daloa", F(104, "Bold"), A(WHITE, a2, NAVY))
    y3, a3 = rise((80, 1072), t, 1.0, .5, 30)
    T(d, y3, "Achetez malin. Vendez simplement.", F(34, "Regular"), A((255, 255, 255), .8 * a3, NAVY))

    # puces
    labels = ["Acheter", "Vendre", "Livrer"]
    icons = ["cart", "store", "truck"]
    x = 80
    for i, (lab, ic) in enumerate(zip(labels, icons)):
        p = eob(seg(t, 1.25 + i * .13, .45))
        if p > 0:
            w = 206
            y = 1185
            yy = y + 24 * (1 - p)
            RR(d, [x, yy, x + w, yy + 78], 39, fill=A((255, 255, 255), .10 * p, NAVY))
            icon(d, ic, x + 36, yy + 39, 15, A(AMBER, p, NAVY), 5)
            T(d, (x + 62, yy + 39), lab, F(27, "SemiBold"), A(WHITE, p, NAVY), anchor="lm")
            x += w + 14

    # url + curseur
    p = seg(t, 1.9, .4)
    if p > 0:
        T(d, (80, 1360), "perokado.com", F(46, "Bold"), A(AMBER, p, NAVY))
        caret(d, 80 + TW(d, "perokado.com", F(46, "Bold")) + 6, 1402, 44, t, AMBER, p > .8)
    T(d, (80, 1462), "Achat · Vente · Livraison · Daloa", F(28, "Regular"), A((255, 255, 255), .45, NAVY))


# ================================================================ 02 catalogue
def s02(img, d, t, dur):
    dots(d, t, n=22, alpha=.07)
    y, a = rise((78, 170), t, 0, .55, 40)
    T(d, y, "Tout ce qu'il", F(88, "Bold"), A(WHITE, a, NAVY))
    y, a = rise((78, 272), t, .12, .55, 40)
    T(d, y, "vous faut", F(88, "Bold"), A(AMBER, a, NAVY))
    T(d, (80, 392), "Le catalogue PEROKADO, en un coup d'œil.", F(32, "Regular"), A((255, 255, 255), .7, NAVY))

    cats = [("Électroménager", "fridge", (255, 153, 0)), ("Quincaillerie", "drill", (86, 156, 255)),
            ("Outillage", "drill", (52, 199, 123)), ("Motos", "scooter", (255, 122, 89)),
            ("Mode", "tshirt", (196, 132, 255)), ("Beauté", "bottle", (255, 96, 160))]
    for i, (name, art, col) in enumerate(cats):
        p = eob(seg(t, .35 + i * .14, .5))
        if p <= 0:
            continue
        x = 80 + (i % 2) * 470
        y0 = 500 + (i // 2) * 240
        yy = y0 + 40 * (1 - p)
        sc = .9 + .1 * p
        RR(d, [x, yy, x + 450, yy + 205], 30, fill=A((255, 255, 255), .07 * p, NAVY))
        RR(d, [x + 1, yy + 1, x + 449, yy + 204], 29, outline=A(col, .35 * p, NAVY), width=2)
        C(d, x + 74, yy + 102, 46, fill=A(col, .16 * p, NAVY))
        if art == "fridge":
            cat_art(d, "fridge", x + 74, yy + 102, 30, A(col, p, NAVY))
        elif art == "drill":
            cat_art(d, "drill", x + 74, yy + 102, 30, A(col, p, NAVY))
        elif art == "tshirt":
            cat_art(d, "tshirt", x + 74, yy + 102, 28, A(col, p, NAVY))
        elif art == "bottle":
            cat_art(d, "bottle", x + 74, yy + 102, 28, A(col, p, NAVY))
        elif art == "scooter":
            icon(d, "scooter", x + 74, yy + 102, 30, A(col, p, NAVY), 6)
        T(d, (x + 142, yy + 76), name, F(31, "SemiBold"), A(WHITE, p, NAVY))
        T(d, (x + 142, yy + 120), "Voir le rayon", F(20, "Regular"), A((255, 255, 255), .45 * p, NAVY))
        icon(d, "check", x + 408, yy + 166, 8, A(col, p, NAVY), 3)

    # compteur
    p = seg(t, 1.4, .8)
    n = int(1200 * eo(p))
    T(d, (80, 1270), f"{n:,}".replace(",", " ") + "+", F(96, "Bold"), A(WHITE, p, NAVY))
    T(d, (80, 1390), "articles en ligne, prix en FCFA", F(30, "Regular"), A((255, 255, 255), .65 * p, NAVY))
    for i in range(3):
        C(d, 84 + i * 18, 1450, 5, fill=A(AMBER, p * (1 if i == 0 else .35), NAVY))


# ================================================================ 03 livraison
def s03(img, d, t, dur):
    dots(d, t, n=18, alpha=.06)
    T(d, (80, 160), "LIVRAISON", F(28, "SemiBold"), AMBER)
    y, a = rise((78, 200), t, 0, .5, 40)
    T(d, y, "On livre chez vous", F(80, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 320), "Daloa, sa périphérie, et tout le pays.", F(30, "Regular"), A((255, 255, 255), .7, NAVY))

    # carte stylisee
    import random
    mx, my, mw, mh = 80, 420, W - 160, 620
    RR(d, [mx, my, mx + mw, my + mh], 34, fill=(17, 27, 41))
    rnd = random.Random(4)
    for _ in range(22):
        bw, bh = rnd.uniform(40, 90), rnd.uniform(30, 70)
        bx, by = rnd.uniform(mx + 20, mx + mw - bw - 20), rnd.uniform(my + 20, my + mh - bh - 20)
        if 0.3 < (bx - mx) / mw < 0.8 and 0.2 < (by - my) / mh < 0.9:
            continue
        RR(d, [bx, by, bx + bw, by + bh], 8, fill=(23, 35, 50))
    for i in range(1, 8):
        d.line([(mx + i * mw / 8, my + 16), (mx + i * mw / 8, my + mh - 16)], fill=(28, 41, 57), width=2)
    for j in range(1, 6):
        d.line([(mx + 16, my + j * mh / 6), (mx + mw - 16, my + j * mh / 6)], fill=(28, 41, 57), width=2)
    # rue principale
    d.line([(mx + 40, my + mh - 120), (mx + mw * .55, my + mh * .55), (mx + mw - 60, my + 110)],
           fill=(38, 55, 76), width=26)
    # points de depart / arrivee
    p = seg(t, .5, .5)
    C(d, mx + 110, my + mh - 150, 28 * p, fill=AMBER)
    icon(d, "store", mx + 110, my + mh - 150, 13 * p, NAVY, 4)
    T(d, (mx + 110, my + mh - 100), "Votre boutique", F(18, "SemiBold"), A(WHITE, .8 * p, (17, 27, 41)), anchor="ma")
    p2 = seg(t, 1.0, .4)
    C(d, mx + mw - 120, my + 140, 28 * p2, fill=GREEN)
    icon(d, "pin", mx + mw - 120, my + 140, 13 * p2, WHITE, 4)
    T(d, (mx + mw - 120, my + 190), "Votre client", F(18, "SemiBold"), A(WHITE, .8 * p2, (17, 27, 41)), anchor="ma")

    # trace progressif (pointille)
    pts = [(mx + 110, my + mh - 150), (mx + mw * .30, my + mh - 260), (mx + mw * .55, my + mh * .5),
           (mx + mw * .72, my + 250), (mx + mw - 120, my + 140)]
    prog = eio(seg(t, 1.2, 3.2))
    segs = []
    total = 0
    for i in range(len(pts) - 1):
        l = math.dist(pts[i], pts[i + 1])
        segs.append((pts[i], pts[i + 1], total, l))
        total += l
    target = total * prog
    dash, gap = 16, 10
    for a0, b0, off, l in segs:
        if target <= off:
            break
        f = clamp((target - off) / l)
        ex, ey = lerp(a0[0], b0[0], f), lerp(a0[1], b0[1], f)
        dx, dy = (ex - a0[0]) / max(1e-6, math.dist(a0, (ex, ey))), (ey - a0[1]) / max(1e-6, math.dist(a0, (ex, ey)))
        ll = math.dist(a0, (ex, ey))
        s0 = 0
        while s0 < ll:
            s1 = min(ll, s0 + dash)
            d.line([(a0[0] + dx * s0, a0[1] + dy * s0), (a0[0] + dx * s1, a0[1] + dy * s1)],
                   fill=AMBER, width=7)
            s0 = s1 + gap
    if prog > 0:
        acc = 0
        sx, sy = pts[0]
        for i in range(len(pts) - 1):
            l = math.dist(pts[i], pts[i + 1])
            if target <= acc + l:
                f = (target - acc) / l
                sx = lerp(pts[i][0], pts[i + 1][0], f)
                sy = lerp(pts[i][1], pts[i + 1][1], f)
                break
            acc += l
        C(d, sx, sy, 32, fill=WHITE)
        icon(d, "scooter", sx, sy, 18, NAVY, 5)

    # zones + prix
    zones = [("Daloa commune", "1 000 F"), ("Périphérie", "1 500 F"), ("Expédition", "2 000 F")]
    for i, (z, pr) in enumerate(zones):
        p = eob(seg(t, 1.9 + i * .16, .45))
        if p <= 0.15:
            continue
        x = 80 + i * 315
        y0 = 1100 + 30 * (1 - p)
        RR(d, [x, y0, x + 295, y0 + 120], 26, fill=A((255, 255, 255), .07 * p, NAVY))
        T(d, (x + 24, y0 + 36), z, F(24, "SemiBold"), A(WHITE, p, NAVY))
        T(d, (x + 24, y0 + 70), pr, F(30, "Bold"), A(AMBER, p, NAVY))
    T(d, (80, 1280), "Lobia · Tazibouo · Commerce · Kennedy · Orly · Soleil", F(24, "Regular"),
      A((255, 255, 255), .5, NAVY))
    T(d, (80, 1320), "Gbeuliville · Air France · Zakoua · Gonaté · Bédiala", F(24, "Regular"),
      A((255, 255, 255), .5, NAVY))


# ================================================================ 04 programme
def s04(img, d, t, dur):
    dots(d, t, n=18, alpha=.06)
    y, a = rise((78, 200), t, 0, .5, 40)
    T(d, y, "De A à Z", F(92, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 320), "Deux parcours, expliqués pas à pas.", F(30, "Regular"), A((255, 255, 255), .7, NAVY))

    for i, (num, name, steps, col, ic, dy) in enumerate([
            ("01", "ACHETER", "5 étapes", AMBER, "cart", 1),
            ("02", "VENDRE", "6 étapes", GREEN, "store", -1)]):
        p = eo(seg(t, .5 + i * .25, .6))
        if p <= 0:
            continue
        x0 = 80 if i == 0 else 560
        x1 = x0 + 440
        off = (1 - p) * 120 * dy
        y0 = 480 + i * 340 + off * .4
        RR(d, [x0, y0, x1, y0 + 300], 32, fill=A((255, 255, 255), .06 * p, NAVY))
        RR(d, [x0, y0, x0 + 10, y0 + 300], 5, fill=A(col, p, NAVY))
        T(d, (x0 + 40, y0 + 34), num, F(30, "Bold"), A(col, p, NAVY))
        T(d, (x0 + 40, y0 + 76), name, F(52, "Bold"), A(WHITE, p, NAVY))
        T(d, (x0 + 40, y0 + 150), steps, F(28, "Regular"), A((255, 255, 255), .65 * p, NAVY))
        for k in range(5 if i == 0 else 6):
            C(d, x0 + 46 + k * 34, y0 + 236, 7, fill=A(col, p * (1 if k == 0 else .3), NAVY))
        icon(d, ic, x1 - 70, y0 + 210, 34, A(col, p, NAVY), 6)
    # liaison
    p = eo(seg(t, 1.9, .6))
    if p > 0:
        d.line([(540, 780), (540, 820)], fill=A((255, 255, 255), .25 * p, NAVY), width=3)
        C(d, 540, 800, 7, fill=A(AMBER, p, NAVY))
    # bas de page
    p2 = eo(seg(t, 2.2, .5))
    if p2 > 0:
        RR(d, [80, 1400, W - 80, 1540], 26, fill=A((255, 255, 255), .06 * p2, NAVY))
        T(d, (116, 1440), "3 minutes pour tout comprendre", F(26, "SemiBold"), A(WHITE, p2, NAVY))
        T(d, (116, 1480), "Aucun compte requis pour acheter.", F(22, "Regular"),
          A((255, 255, 255), .5 * p2, NAVY))
        icon(d, "check", W - 140, 1470, 14, A(AMBER, p2, NAVY), 5)


# ================================================================ 05 separateur acheter
def s05(img, d, t, dur):
    dots(d, t, n=16, alpha=.05)
    p = seg(t, 0, .8)
    # grand 01
    T(d, (W - 20, 260), "01", F(420, "Bold"), A((255, 255, 255), .05 * p, NAVY), anchor="ra")
    y, a = rise((78, 520), t, .1, .45, 60)
    T(d, y, "COMMENT", F(120, "Bold"), A(WHITE, a, NAVY))
    y, a = rise((78, 640), t, .2, .45, 60)
    T(d, y, "ACHETER", F(120, "Bold"), A(AMBER, a, NAVY))
    T(d, (80, 790), "Sans compte. Sans complication.", F(34, "Regular"), A((255, 255, 255), .75, NAVY))
    for i in range(5):
        pp = eob(seg(t, .7 + i * .1, .35))
        x = 96 + i * 96
        C(d, x, 930, 34 * pp, outline=A(AMBER, .8 * pp, NAVY), width=3)
        if pp > .5:
            T(d, (x, 930), str(i + 1), F(24, "SemiBold"), A(WHITE, pp, NAVY), anchor="mm")
        if i and pp > .5:
            d.line([(x - 60, 930), (x - 36, 930)], fill=A((255, 255, 255), .2 * pp, NAVY), width=2)
    T(d, (80, 1030), "De la recherche à la livraison.", F(30, "SemiBold"), A(AMBER, seg(t, 1.1, .5), NAVY))


# ================================================================ 06 etape 1 recherche
def s06(img, d, t, dur):
    dots(d, t, n=14, alpha=.05)
    RR(d, [80, 130, 250, 192], 31, fill=AMBER)
    T(d, (96, 145), "ÉTAPE 1/5", F(24, "Bold"), NAVY)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Cherchez l'article", F(62, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Par nom, ou en choisissant un rayon.", F(28, "Regular"), A((255, 255, 255), .65, NAVY))

    phx, phy, phw, phh = 260, 420, 560, 1210
    phone(d, phx, phy, phw, phh)
    sx, sy, sw = phx + 14, phy + 14, phw - 28
    # header
    ui_header(d, sx + 6, sy + 26, sw - 20)
    d.line([(sx, sy + 80), (sx + sw, sy + 80)], fill=(232, 232, 236), width=2)
    # barre de recherche
    ptype = seg(t, 1.0, 1.4)
    ui_search(d, sx + 20, sy + 100, sw - 40, 58, typed("air fryer", ptype), True, t)
    # suggestions
    items = [("Friteuse Air Fryer XXL", "39 900 F"), ("Friteuse Sans Huile 6 L", "42 500 F"),
             ("Air Fryer Compact 4 L", "31 000 F")]
    for i, (name, price) in enumerate(items):
        p = eo(seg(t, 1.9 + i * .12, .35))
        if p <= 0:
            continue
        yy = sy + 180 + i * 96 + 24 * (1 - p)
        RR(d, [sx + 16, yy, sx + sw - 16, yy + 84], 16, fill=A((246, 247, 249), p, WHITE))
        RR(d, [sx + 26, yy + 12, sx + 86, yy + 72], 10, fill=A((255, 236, 209), p, WHITE))
        cat_art(d, "fridge", sx + 56, yy + 42, 16, A(AMBER, p, WHITE))
        T(d, (sx + 100, yy + 22), name, F(20, "SemiBold"), A(INK, p, WHITE))
        T(d, (sx + 100, yy + 52), price, F(20, "Bold"), A(AMBER, p, WHITE))
    # curseur qui tape le premier resultat
    cx, cy = sx + sw * .55, sy + 220
    move_cursor(d, t, 2.5, 3.2, (phx + phw + 40, phy + phh - 80), (cx, cy), 3.25, .25)
    tap(d, t, 3.25, cx, cy, AMBER, (246, 247, 249))
    ph = seg(t, 3.3, .3)
    if ph > 0:
        RR(d, [sx + 14, sy + 178, sx + sw - 14, sy + 266], 18, outline=AMBER, width=4)
    # rayons
    pr = eo(seg(t, 2.2, .4))
    if pr > 0:
        T(d, (sx + 20, sy + 500), "RAYONS POPULAIRES", F(15, "SemiBold"), A((130, 138, 150), pr, WHITE))
        ray = ["Maison", "High-tech", "Mode", "BTP"]
        for i, r in enumerate(ray):
            pp = eo(seg(t, 2.3 + i * .08, .3))
            if pp <= 0:
                continue
            xx = sx + 20 + i * 132
            RR(d, [xx, sy + 530, xx + 122, sy + 584], 27, fill=A((243, 244, 246), pp, WHITE))
            T(d, (xx + 61, sy + 557), r, F(16, "SemiBold"), A(NAVY, pp, WHITE), anchor="mm")
    # carte produit mise en avant
    pm = eo(seg(t, 2.8, .4))
    if pm > 0:
        RR(d, [sx + 18, sy + 620, sx + sw - 18, sy + 850], 20, fill=A((255, 247, 235), pm, WHITE))
        T(d, (sx + 36, sy + 640), "SÉLECTION", F(14, "SemiBold"), A((176, 104, 0), pm, WHITE))
        art_airfryer(d, sx + 36, sy + 668, 120, 120)
        T(d, (sx + 176, sy + 680), "Air Fryer XXL", F(21, "Bold"), A(NAVY, pm, WHITE))
        T(d, (sx + 176, sy + 714), "39 900 F", F(21, "Bold"), A(AMBER, pm, WHITE))
        T(d, (sx + 176, sy + 748), "Livraison 1 000 F", F(15, "Regular"), A((120, 128, 140), pm, WHITE))
    # barre de navigation
    for i, ic in enumerate(["shop", "search", "cart", "phone"]):
        xx = sx + 62 + i * 140
        icon(d, ic, xx, sy + 1110, 13, (150, 158, 170), 4)
    # badge panier
    p = eob(seg(t, 3.6, .35))
    if p > 0:
        C(d, phx + phw - 10, phy + 96, 26 * p, fill=AMBER)
        T(d, (phx + phw - 10, phy + 96), "1", F(24, "Bold"), NAVY, anchor="mm")
    T(d, (80, 1660), "Tapez un mot-clé, puis touchez le produit.", F(26, "Regular"),
      A((255, 255, 255), .55, NAVY))


# ================================================================ 07 etape 2 fiche
def s07(img, d, t, dur):
    dots(d, t, n=14, alpha=.05)
    RR(d, [80, 130, 250, 192], 31, fill=AMBER)
    T(d, (96, 145), "ÉTAPE 2/5", F(24, "Bold"), NAVY)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Vérifiez le produit", F(62, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Photos, prix, stock, quantité.", F(28, "Regular"), A((255, 255, 255), .65, NAVY))

    phx, phy, phw, phh = 260, 420, 560, 1210
    phone(d, phx, phy, phw, phh)
    sx, sy, sw = phx + 14, phy + 14, phw - 28

    p = eo(seg(t, .2, .5))
    # image produit
    RR(d, [sx + 16, sy + 26, sx + sw - 16, sy + 436], 24, fill=(246, 247, 249))
    art_airfryer(d, sx + 110, sy + 90, 300, 300, (44, 50, 62), (30, 34, 44))
    # pastilles couleur
    for i in range(3):
        C(d, sx + 40 + i * 30, sy + 404, 9, fill=[(40, 44, 54), (230, 232, 236), (255, 153, 0)][i])
    # titre + prix
    T(d, (sx + 18, sy + 462), "Friteuse Air Fryer XXL 6 L", F(25, "Bold"), INK)
    T(d, (sx + 18, sy + 498), "Neuve · 1700W · Avec carton", F(18, "Regular"), (120, 128, 140))
    pcount = eio(seg(t, .7, 1.2))
    price = int(39900 * pcount)
    T(d, (sx + 18, sy + 540), f"{price:,}".replace(",", " ") + " F", F(38, "Bold"), AMBER)
    T(d, (sx + 18, sy + 546), "", F(20), (0, 0, 0))
    T(d, (sx + 170, sy + 560), " Prix conseillé 52 000 F", F(16, "Regular"), (150, 156, 168))
    pstock = eo(seg(t, 1.2, .4))
    if pstock > 0:
        RR(d, [sx + 18, sy + 600, sx + 150, sy + 636], 18, fill=A((226, 246, 235), pstock, WHITE))
        C(d, sx + 36, sy + 618, 5, fill=A(GREEN, pstock, WHITE))
        T(d, (sx + 50, sy + 618), "En stock", F(17, "SemiBold"), A(GREEN, pstock, WHITE), anchor="lm")

    # quantite
    q = seg(t, 1.8, .5)
    if q > 0:
        RR(d, [sx + 18, sy + 660, sx + 160, sy + 724], 32, fill=(243, 244, 246))
        T(d, (sx + 46, sy + 692), "−", F(26, "SemiBold"), NAVY, anchor="mm")
        qty = 1 if t < 2.9 else 2
        T(d, (sx + 89, sy + 692), str(qty), F(26, "Bold"), NAVY, anchor="mm")
        T(d, (sx + 132, sy + 692), "+", F(26, "SemiBold"), NAVY, anchor="mm")
    # bouton ajouter
    pb = eo(seg(t, 2.2, .4))
    if pb > 0:
        press = 0.0
        if 3.0 <= t <= 3.3:
            press = 1 - abs((t - 3.15) / .15)
        ui_button(d, (sx + 180, sy + 660, sx + sw - 18, sy + 724), "Ajouter", AMBER, NAVY, press, 22, "cart")
    # curseur
    path_cursor(d, t, [(phx + phw + 30, phy + phh - 60), (sx + 316, sy + 692),
                       (sx + 330, sy + 692)], [2.4, 2.95, 3.6], presses=(2.95, 3.65), scale=.92)
    tap(d, t, 2.95, sx + 316, sy + 692, AMBER, (243, 244, 246))
    tap(d, t, 3.65, sx + 330, sy + 692, AMBER, AMBER)
    # panier badge
    p = eob(seg(t, 3.75, .35))
    if p > 0:
        C(d, phx + phw - 10, phy + 96, 27 * p, fill=AMBER)
        T(d, (phx + phw - 10, phy + 96), "2", F(24, "Bold"), NAVY, anchor="mm")
    # confirmation
    pc = eo(seg(t, 4.0, .4))
    if pc > 0:
        RR(d, [sx + 18, sy + 760, sx + sw - 18, sy + 830], 20, fill=A((226, 246, 235), pc, WHITE))
        icon(d, "check", sx + 48, sy + 795, 9, A(GREEN, pc, WHITE), 4)
        T(d, (sx + 70, sy + 795), "Ajouté au panier", F(21, "SemiBold"), A(GREEN, pc, WHITE), anchor="lm")
    # infos vendeur / livraison
    pv = eo(seg(t, 1.4, .4))
    if pv > 0:
        rows = [("Vendu par", "Aya Fashion", "store"), ("Livraison à Daloa", "1 000 F", "truck"),
                ("Paiement", "Mobile money", "shield")]
        for i, (lab, val, ic) in enumerate(rows):
            yy = sy + 870 + i * 78
            icon(d, ic, sx + 40, yy, 14, A(AMBER, pv, WHITE), 4)
            T(d, (sx + 68, yy - 12), lab, F(16, "Regular"), A((130, 138, 150), pv, WHITE))
            T(d, (sx + 68, yy + 10), val, F(19, "SemiBold"), A(NAVY, pv, WHITE))
    # bouton panier bas
    pb2 = eo(seg(t, 4.3, .4))
    if pb2 > 0:
        RR(d, [sx + 18, sy + 1090, sx + sw - 18, sy + 1150], 30, fill=A(NAVY, pb2, WHITE))
        T(d, (sx + 40, sy + 1120), "Voir le panier (2)", F(19, "SemiBold"), A(WHITE, pb2, NAVY), anchor="lm")
        T(d, (sx + sw - 40, sy + 1120), "40 900 F", F(19, "Bold"), A(AMBER, pb2, NAVY), anchor="rm")


# ================================================================ 08 etape 3 commande
def s08(img, d, t, dur):
    dots(d, t, n=14, alpha=.05)
    RR(d, [80, 130, 250, 192], 31, fill=AMBER)
    T(d, (96, 145), "ÉTAPE 3/5", F(24, "Bold"), NAVY)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Remplissez vos infos", F(62, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Pas de compte à créer.", F(28, "Regular"), A((255, 255, 255), .65, NAVY))

    phx, phy, phw, phh = 260, 420, 560, 1210
    phone(d, phx, phy, phw, phh)
    sx, sy, sw = phx + 14, phy + 14, phw - 28

    T(d, (sx + 18, sy + 30), "Livraison", F(26, "Bold"), INK)
    icon(d, "pin", sx + sw - 30, sy + 42, 12, AMBER, 4)

    fields = [("Nom complet", "Aya Kouassi", 1.0),
              ("Téléphone", "05 01 30 33 43", 1.9),
              ("Ville", "Daloa", 2.8),
              ("Quartier", "Tazibouo", 3.7),
              ("Repère pour le livreur", "Près de la pharmacie", 4.6)]
    for i, (lab, val, t0) in enumerate(fields):
        y0 = sy + 90 + i * 128
        focus = 1 - clamp(abs(t - (t0 + .15)) / .3)
        okp = seg(t, t0 + .55, .3)
        typ = seg(t, t0 + .1, .55)
        ui_field(d, sx + 18, y0, sw - 36, 62, lab, typed(val, typ) if typ < 1 else val,
                 focus, eo(okp), t=t)
    # bouton
    pb = seg(t, 5.4, .4)
    if pb > 0:
        press = 0
        if 5.9 < t < 6.2:
            press = 1 - abs((t - 6.05) / .15)
        ui_button(d, (sx + 18, sy + 760, sx + sw - 18, sy + 824), "Continuer", AMBER, NAVY, press, 22)
    # curseur qui suit les champs
    pts = [(sx + sw * .62, sy + 150), (sx + sw * .62, sy + 278), (sx + sw * .62, sy + 406),
           (sx + sw * .62, sy + 534), (sx + sw * .62, sy + 662), (sx + sw * .5, sy + 790)]
    tt = [0.9, 1.8, 2.7, 3.6, 4.5, 5.8]
    path_cursor(d, t, pts, tt, presses=(5.9,), scale=.9)
    tap(d, t, 5.9, sx + sw * .5, sy + 790, AMBER, AMBER)
    # recap
    pr = eo(seg(t, .8, .4))
    if pr > 0:
        RR(d, [sx + 18, sy + 860, sx + sw - 18, sy + 1040], 20, fill=A((246, 247, 249), pr, WHITE))
        T(d, (sx + 38, sy + 878), "VOTRE COMMANDE", F(15, "SemiBold"), A((130, 138, 150), pr, WHITE))
        T(d, (sx + 38, sy + 906), "2 articles", F(19, "SemiBold"), A(NAVY, pr, WHITE))
        T(d, (sx + sw - 38, sy + 906), "40 900 F", F(19, "Bold"), A(AMBER, pr, WHITE), anchor="ra")
        T(d, (sx + 38, sy + 944), "Livraison Daloa commune", F(17, "Regular"), A((120, 128, 140), pr, WHITE))
        T(d, (sx + sw - 38, sy + 944), "1 000 F", F(17, "SemiBold"), A(NAVY, pr, WHITE), anchor="ra")
        T(d, (sx + 38, sy + 994), "Total", F(20, "SemiBold"), A(NAVY, pr, WHITE))
        T(d, (sx + sw - 38, sy + 990), "41 900 F", F(26, "Bold"), A(NAVY, pr, WHITE), anchor="ra")
    T(d, (80, 1660), "Nom, téléphone, ville, quartier, repère.", F(26, "Regular"),
      A((255, 255, 255), .55, NAVY))


# ================================================================ 09 frais
def s09(img, d, t, dur):
    # fond clair
    img.paste(bg_cream(), (0, 0))
    d = ImageDraw.Draw(img)
    for x in range(0, W, 4):
        d.line([(x, 0), (x, 3)], fill=AMBER)
    T(d, (80, 160), "ÉTAPE 4/5 · LE TOTAL", F(28, "SemiBold"), (176, 104, 0))
    y, a = rise((78, 200), t, 0, .45, 40)
    T(d, y, "Des frais clairs", F(78, "Bold"), A(NAVY, a, CREAM))
    T(d, (80, 310), "Affichés avant le paiement. Aucun frais caché.", F(28, "Regular"), (96, 106, 120))

    rows = [("Daloa commune", "1 000 F", AMBER, "Lobia, Tazibouo, Commerce, Kennedy"),
            ("Périphérie", "1 500 F", (235, 130, 20), "Soleil, Gbeuliville, Air France"),
            ("Expédition", "2 000 F", GREEN, "Partout en Côte d'Ivoire")]
    for i, (z, pr, col, ex) in enumerate(rows):
        p = eo(seg(t, .4 + i * .28, .5))
        if p <= 0:
            continue
        y0 = 400 + i * 150
        xx = 80 + 60 * (1 - p)
        RR(d, [xx, y0, W - 80, y0 + 124], 24, fill=WHITE)
        RR(d, [xx, y0, xx + 8, y0 + 124], 4, fill=col)
        T(d, (xx + 34, y0 + 26), z, F(30, "SemiBold"), NAVY)
        T(d, (xx + 34, y0 + 70), ex, F(20, "Regular"), (130, 138, 150))
        T(d, (W - 112, y0 + 50), pr, F(38, "Bold"), NAVY, anchor="rm")
        # barre proportionnelle
        bw = [200, 300, 400][i] * p
        d.line([(xx + 34, y0 + 104), (xx + 34 + bw, y0 + 104)], fill=col, width=6)

    # recapitulatif
    p = eo(seg(t, 1.8, .6))
    y0 = 900
    if p > 0:
        dy = 40 * (1 - p)
        RR(d, [80, y0 + dy, W - 80, y0 + dy + 420], 30, fill=NAVY)
        T(d, (116, y0 + 40 + dy), "VOTRE PANIER", F(24, "SemiBold"), AMBER)
        T(d, (116, y0 + 86 + dy), "Friteuse Air Fryer XXL", F(28, "Regular"), (225, 230, 238))
        pcount = eio(seg(t, 2.2, 1.0))
        T(d, (W - 116, y0 + 86 + dy), f"{int(39900*pcount):,}".replace(",", " ") + " F",
          F(28, "SemiBold"), WHITE, anchor="ra")
        T(d, (116, y0 + 140 + dy), "Livraison Daloa commune", F(28, "Regular"), (225, 230, 238))
        T(d, (W - 116, y0 + 140 + dy), f"{int(1000*pcount):,}".replace(",", " ") + " F",
          F(28, "SemiBold"), WHITE, anchor="ra")
        d.line([(116, y0 + 204 + dy), (W - 116, y0 + 204 + dy)], fill=(60, 72, 90), width=2)
        T(d, (116, y0 + 240 + dy), "Total à payer", F(30, "SemiBold"), WHITE)
        p2 = eio(seg(t, 2.6, 1.2))
        T(d, (W - 116, y0 + 230 + dy), f"{int(40900*p2):,}".replace(",", " ") + " F",
          F(58, "Bold"), AMBER, anchor="ra")
        T(d, (116, y0 + 330 + dy), "Le montant est confirmé avant de payer.", F(22, "Regular"), (150, 160, 176))
        if p2 >= 1:
            icon(d, "check", W - 150, y0 + 370 + dy, 10, GREEN, 4)
    T(d, (80, 1420), "Livraison calculée selon votre quartier.", F(26, "Regular"), (110, 120, 134))
    progress_bar(d, 1868, t / dur, AMBER, CREAM)


# ================================================================ 10 paiement
def s10(img, d, t, dur):
    dots(d, t, n=14, alpha=.05)
    RR(d, [80, 130, 250, 192], 31, fill=AMBER)
    T(d, (96, 145), "ÉTAPE 5/5", F(24, "Bold"), NAVY)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Payez en mobile money", F(58, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 310), "Page sécurisée · vous validez sur votre téléphone.", F(26, "Regular"),
      A((255, 255, 255), .62, NAVY))

    # montant
    p = eo(seg(t, .3, .5))
    T(d, (80, 380), "40 900 F", F(64, "Bold"), A(AMBER, p, NAVY))

    # tuiles moyens de paiement
    methods = [("Wave", (28, 160, 255), "wave"), ("Orange", (255, 121, 0), None),
               ("MTN", (255, 204, 0), None), ("Moov", (0, 87, 184), None),
               ("Djamo", (108, 43, 217), None)]
    positions = [(80, 500), (296, 500), (512, 500), (188, 640), (404, 640)]
    for i, ((name, col, ic), (x, y0)) in enumerate(zip(methods, positions)):
        p = eob(seg(t, .5 + i * .12, .45))
        if p <= 0:
            continue
        yy = y0 + 30 * (1 - p)
        sel = i == 0 and t > 2.6
        RR(d, [x, yy, x + 196, yy + 120], 24, fill=A(col, .18 * p if not sel else .35, NAVY))
        RR(d, [x + 1, yy + 1, x + 195, yy + 119], 23, outline=A(col, (1 if sel else .5) * p, NAVY), width=3)
        C(d, x + 98, yy + 46, 20, fill=A(col, p, NAVY))
        T(d, (x + 98, yy + 86), name, F(24, "SemiBold"), A(WHITE, p, NAVY), anchor="mm")
    # curseur tape Wave
    cx, cy = 178, 560
    move_cursor(d, t, 1.9, 2.4, (900, 1000), (cx, cy), 2.45, .22)
    tap(d, t, 2.45, cx, cy, AMBER, NAVY)
    if t > 2.5:
        icon(d, "check", 252, 524, 9, GREEN, 4)

    # validation telephone
    p = eo(seg(t, 2.9, .5))
    if p > 0:
        y0 = 840
        dy = 30 * (1 - p)
        RR(d, [80, y0 + dy, W - 80, y0 + dy + 380], 30, fill=(255, 255, 255))
        T(d, (120, y0 + 36 + dy), "Validation", F(24, "SemiBold"), (120, 128, 140))
        T(d, (120, y0 + 76 + dy), "Confirmez sur votre téléphone", F(30, "Bold"), NAVY)
        T(d, (120, y0 + 126 + dy), "Vous recevez une demande Wave. Entrez votre code.", F(22, "Regular"),
          (110, 120, 134))
        # telephone qui vibre
        sh = math.sin(t * 30) * 6 * (1 if 3.6 < t < 4.4 else 0)
        px = 120 + sh
        RR(d, [px, y0 + 180 + dy, px + 220, y0 + 330 + dy], 20, fill=(243, 245, 248))
        T(d, (px + 110, y0 + 210 + dy), "Wave", F(26, "Bold"), (28, 160, 255), anchor="ma")
        T(d, (px + 110, y0 + 260 + dy), "40 900 F", F(30, "Bold"), NAVY, anchor="ma")
        # spinner -> check
        if t < 4.8:
            ang = (t * 300) % 360
            d.arc([px + 86, y0 + 285 + dy, px + 134, y0 + 333 + dy], ang, ang + 260,
                  fill=AMBER, width=5)
        else:
            pchk = eob(seg(t, 4.8, .4))
            C(d, px + 110, y0 + 306 + dy, 26 * pchk, fill=GREEN)
            icon(d, "check", px + 110, y0 + 306 + dy, 11 * pchk, WHITE, 4)
        # statut a droite
        p2 = eo(seg(t, 3.0, .4))
        T(d, (380, y0 + 196 + dy), "1. Demande envoyée", F(22, "SemiBold"),
          A(NAVY, p2, WHITE))
        p3 = eo(seg(t, 4.2, .4))
        T(d, (380, y0 + 246 + dy), "2. Code saisi", F(22, "SemiBold"), A(NAVY, p3, WHITE))
        p4 = eo(seg(t, 5.2, .4))
        T(d, (380, y0 + 296 + dy), "3. Paiement confirmé", F(22, "SemiBold"), A(GREEN, p4, WHITE))
    pc = eo(seg(t, 5.6, .5))
    if pc > 0:
        RR(d, [80, 1300, W - 80, 1400], 28, fill=A((18, 161, 80), pc, NAVY))
        icon(d, "check", 120, 1350, 12, NAVY, 5)
        T(d, (150, 1350), "Paiement confirmé — commande créée", F(26, "Bold"), NAVY, anchor="lm")
    T(d, (80, 1460), "Wave · Orange Money · MTN · Moov · Djamo", F(26, "Regular"),
      A((255, 255, 255), .45, NAVY))


# ================================================================ 11 suivi
def s11(img, d, t, dur):
    dots(d, t, n=14, alpha=.05)
    RR(d, [80, 130, 420, 192], 31, fill=AMBER)
    T(d, (100, 145), "APRÈS LA COMMANDE", F(22, "Bold"), NAVY)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Suivez votre colis", F(62, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Référence + téléphone, ou code QR.", F(28, "Regular"), A((255, 255, 255), .65, NAVY))

    # carte reference
    p = eo(seg(t, .3, .5))
    RR(d, [80, 400, 560, 560], 28, fill=(255, 255, 255))
    T(d, (112, 426), "RÉFÉRENCE", F(20, "SemiBold"), (130, 138, 150))
    ref = typed("PKD-8K4M2X", seg(t, .5, .9))
    T(d, (112, 462), ref, F(40, "Bold"), NAVY)
    caret(d, 112 + TW(d, ref, F(40, "Bold")) + 3, 502, 36, t, AMBER, t < 1.6)
    T(d, (112, 518), "Téléphone : 05 01 30 33 43", F(20, "Regular"), (120, 128, 140))

    # QR qui se construit
    qx, qy, qs = 620, 400, 220
    RR(d, [qx, qy, qx + qs, qy + qs], 24, fill=WHITE)
    import random
    rnd = random.Random(42)
    pq = seg(t, 1.0, 1.4)
    cells = 11
    for i in range(cells):
        for j in range(cells):
            if rnd.random() < .45:
                idx = i * cells + j
                if idx / (cells * cells) > pq:
                    continue
                cw = (qs - 40) / cells
                d.rectangle([qx + 20 + i * cw, qy + 20 + j * cw, qx + 20 + (i + 1) * cw - 2,
                             qy + 20 + (j + 1) * cw - 2], fill=NAVY)
    for ox, oy in [(0, 0), (8, 0), (0, 8)]:
        d.rectangle([qx + 20 + ox * (qs - 40) / cells, qy + 20 + oy * (qs - 40) / cells,
                     qx + 20 + (ox + 3) * (qs - 40) / cells, qy + 20 + (oy + 3) * (qs - 40) / cells],
                    outline=WHITE, width=6)
        d.rectangle([qx + 20 + ox * (qs - 40) / cells, qy + 20 + oy * (qs - 40) / cells,
                     qx + 20 + (ox + 3) * (qs - 40) / cells, qy + 20 + (oy + 3) * (qs - 40) / cells],
                    outline=NAVY, width=3)

    # timeline verticale
    ty = 650
    steps = ["Commande enregistrée", "Colis préparé", "En cours de livraison", "Livré"]
    times = ["12:04", "12:40", "13:25", "14:10"]
    for i, (s, tm) in enumerate(zip(steps, times)):
        p = eo(seg(t, 2.0 + i * .55, .4))
        yy = ty + i * 160
        d.line([(140, yy), (140, yy + 160)], fill=(40, 54, 72), width=4)
        active = p > .5
        C(d, 140, yy + 20, 14, fill=AMBER if active else (40, 54, 72))
        if active:
            icon(d, "check", 140, yy + 20, 6, NAVY, 3)
        T(d, (180, yy), s, F(28, "SemiBold"), A(WHITE, max(p, .25), NAVY))
        T(d, (180, yy + 40), tm + (" · à jour" if i == 3 and p > .5 else ""), F(20, "Regular"),
          A((255, 255, 255), .45 * max(p, .2), NAVY))
    # colis qui progresse
    pp = eio(seg(t, 2.2, 2.2))
    py = ty + 20 + pp * 480
    C(d, 140, py, 24, fill=WHITE)
    icon(d, "box", 140, py, 12, AMBER, 4)
    # statut
    ps = eo(seg(t, 4.6, .4))
    if ps > 0:
        RR(d, [80, 1330, W - 80, 1390], 30, fill=A((18, 161, 80), ps, NAVY))
        T(d, (W / 2, 1360), "En cours de livraison — le livreur vous appelle", F(24, "SemiBold"),
          mix(NAVY, NAVY, 0), anchor="mm")


# ================================================================ 12 separateur vendre
def s12(img, d, t, dur):
    dots(d, t, n=16, alpha=.05)
    T(d, (W - 20, 260), "02", F(420, "Bold"), A((255, 255, 255), .05 * seg(t, 0, .8), NAVY), anchor="ra")
    y, a = rise((78, 470), t, .1, .45, 60)
    T(d, y, "COMMENT", F(120, "Bold"), A(WHITE, a, NAVY))
    y, a = rise((78, 590), t, .2, .45, 60)
    T(d, y, "VENDRE", F(120, "Bold"), A(GREEN2, a, NAVY))
    T(d, (80, 740), "Gratuit. Commission de 10 %.", F(34, "Regular"), A((255, 255, 255), .78, NAVY))
    for i in range(6):
        pp = eob(seg(t, .7 + i * .09, .32))
        x = 96 + i * 82
        C(d, x, 880, 31 * pp, outline=A(GREEN2, .85 * pp, NAVY), width=3)
        if pp > .5:
            T(d, (x, 880), str(i + 1), F(22, "SemiBold"), A(WHITE, pp, NAVY), anchor="mm")
        if i and pp > .5:
            d.line([(x - 51, 880), (x - 33, 880)], fill=A((255, 255, 255), .18 * pp, NAVY), width=2)
    T(d, (80, 980), "De la boutique au reversement.", F(30, "SemiBold"), A(GREEN2, seg(t, 1.1, .5), NAVY))


# ================================================================ 13 etape 1 vendre
def s13(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    RR(d, [80, 130, 250, 192], 31, fill=GREEN)
    T(d, (96, 145), "ÉTAPE 1/6", F(24, "Bold"), WHITE)
    y, a = rise((78, 226), t, 0, .4, 40)
    T(d, y, "Cliquez sur Vendre", F(64, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "En haut du site, à droite.", F(28, "Regular"), A((255, 255, 255), .65, NAVY))

    # mini header du site
    p = eo(seg(t, .2, .4))
    yy = 450 + 30 * (1 - p)
    RR(d, [80, yy, W - 80, yy + 130], 28, fill=(255, 255, 255))
    RR(d, [104, yy + 34, 166, yy + 96], 18, fill=AMBER)
    T(d, (135, yy + 65), "P", F(34, "Bold"), NAVY, anchor="mm")
    T(d, (180, yy + 40), "pèrôkadô", F(32, "Bold"), NAVY)
    T(d, (180 + TW(d, "pèrôkadô", F(32, "Bold")) + 3, yy + 48), ".com", F(18, "SemiBold"), AMBER)
    T(d, (W - 260, yy + 58), "Suivi", F(24, "SemiBold"), (90, 100, 112), anchor="lm")
    # bouton vendre
    sel = t > 1.35
    RR(d, [W - 200, yy + 34, W - 110, yy + 96], 31, fill=AMBER if sel else (255, 236, 209))
    T(d, (W - 155, yy + 65), "Vendre", F(24, "Bold"), NAVY, anchor="mm")
    # curseur
    bx, by = W - 155, yy + 65 + 30
    move_cursor(d, t, .7, 1.3, (W - 120, 900), (bx, by), 1.4, .22)
    tap(d, t, 1.4, bx, by, AMBER, WHITE)
    # pulse
    if 1.4 < t < 2.2:
        pr = (t - 1.4) / .8
        rr = 40 + 70 * pr
        d.rounded_rectangle([W - 155 - rr, yy + 65 - rr * .6, W - 155 + rr, yy + 65 + rr * .6], 40,
                            outline=A(AMBER, 1 - pr, NAVY), width=4)
    # carte espace vendeur
    pe = eob(seg(t, 1.8, .45))
    if pe > 0:
        y0 = 700 + 40 * (1 - pe)
        RR(d, [80, y0, W - 80, y0 + 260], 32, fill=(255, 255, 255))
        C(d, 150, y0 + 70, 30, fill=GREEN)
        icon(d, "check", 150, y0 + 70, 12, WHITE, 5)
        T(d, (200, y0 + 44), "Espace vendeur", F(40, "Bold"), NAVY)
        T(d, (200, y0 + 100), "Vous êtes au bon endroit.", F(26, "Regular"), (110, 120, 134))
        RR(d, [116, y0 + 160, W - 116, y0 + 224], 32, fill=(240, 241, 244))
        T(d, (144, y0 + 192), "Créer ma boutique", F(24, "SemiBold"), (150, 156, 168), anchor="lm")
        T(d, (W - 200, y0 + 192), "→", F(26, "Bold"), AMBER, anchor="mm")


# ================================================================ 14 etape 2 boutique
def s14(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    RR(d, [80, 130, 250, 192], 31, fill=GREEN)
    T(d, (96, 145), "ÉTAPE 2/6", F(24, "Bold"), WHITE)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Créez votre boutique", F(60, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Nom, téléphone, mot de passe. C'est prêt.", F(27, "Regular"), A((255, 255, 255), .62, NAVY))

    phx, phy, phw, phh = 260, 400, 560, 1230
    phone(d, phx, phy, phw, phh)
    sx, sy, sw = phx + 14, phy + 14, phw - 28

    # onglets
    RR(d, [sx + 18, sy + 26, sx + sw / 2 - 6, sy + 84], 14, fill=(238, 240, 243))
    T(d, (sx + sw * .25, sy + 55), "Se connecter", F(20, "SemiBold"), (130, 138, 150), anchor="mm")
    RR(d, [sx + sw / 2 + 6, sy + 26, sx + sw - 18, sy + 84], 14, fill=AMBER)
    T(d, (sx + sw * .75, sy + 55), "Créer ma boutique", F(20, "SemiBold"), NAVY, anchor="mm")

    fields = [("Nom de la boutique", "Aya Fashion", 1.0),
              ("Votre nom complet", "Aya Kouassi", 1.9),
              ("Téléphone (identifiant)", "05 01 30 33 43", 2.8),
              ("Mot de passe", "perokado2026", 3.7)]
    for i, (lab, val, t0) in enumerate(fields):
        y0 = sy + 110 + i * 138
        focus = 1 - clamp(abs(t - (t0 + .15)) / .3)
        okp = seg(t, t0 + .6, .3)
        typ = seg(t, t0 + .1, .55)
        ui_field(d, sx + 18, y0, sw - 36, 64, lab, typed(val, typ) if typ < 1 else val,
                 focus, eo(okp), secret=(i == 3), t=t)
    # petit texte
    T(d, (sx + 18, sy + 662), "Gratuit · visible immédiatement", F(17, "Regular"), (140, 148, 160))

    pb = seg(t, 4.6, .3)
    press = 1 - abs((t - 5.2) / .15) if 5.05 < t < 5.35 else 0
    ui_button(d, (sx + 18, sy + 700, sx + sw - 18, sy + 766), "Créer ma boutique", AMBER, NAVY,
              max(0, press), 21)
    # curseur
    pts = [(sx + sw * .6, sy + 170), (sx + sw * .6, sy + 308), (sx + sw * .6, sy + 446),
           (sx + sw * .6, sy + 584), (sx + sw * .5, sy + 733)]
    tt = [.9, 1.8, 2.7, 3.6, 5.1]
    path_cursor(d, t, pts, tt, presses=(5.1,), scale=.9)
    tap(d, t, 5.1, sx + sw * .5, sy + 733, AMBER, AMBER)
    # apercu boutique
    pv = eo(seg(t, 4.4, .4))
    if pv > 0:
        RR(d, [sx + 18, sy + 810, sx + sw - 18, sy + 1010], 20, fill=A((246, 247, 249), pv, WHITE))
        T(d, (sx + 38, sy + 828), "APERÇU DE VOTRE BOUTIQUE", F(14, "SemiBold"), A((130, 138, 150), pv, WHITE))
        T(d, (sx + 38, sy + 858), "Aya Fashion", F(22, "Bold"), A(NAVY, pv, WHITE))
        T(d, (sx + 38, sy + 892), "Daloa · 0 article", F(17, "Regular"), A((120, 128, 140), pv, WHITE))
        RR(d, [sx + 38, sy + 930, sx + 150, sy + 968], 19, fill=A((226, 246, 235), pv, WHITE))
        T(d, (sx + 94, sy + 949), "En ligne", F(15, "SemiBold"), A(GREEN, pv, WHITE), anchor="mm")

    # succes
    pu = eo(seg(t, 5.6, .5))
    if pu > 0:
        RR(d, [80, 470, W - 80, 1560], 40, fill=mix(NAVY, (255, 255, 255), pu))
        C(d, W / 2, 800, 80 * pu, fill=GREEN)
        icon(d, "check", W / 2, 800, 40 * pu, WHITE, 12)
        T(d, (W / 2, 940), "Boutique créée !", F(48, "Bold"), mix(NAVY, NAVY, pu), anchor="ma")
        T(d, (W / 2, 1010), "Aya Fashion est en ligne.", F(26, "Regular"), (110, 120, 134), anchor="ma")
        confetti(d, W / 2, 800, t - 5.6, 46, seed=9)
        T(d, (W / 2, 1120), "Vous pouvez publier votre premier article.", F(24, "Regular"),
          (120, 128, 140), anchor="ma")


def confetti(d, cx, cy, t, n=40, seed=3):
    import random
    rnd = random.Random(seed)
    if t < 0 or t > 2.2:
        return
    cols = [AMBER, GREEN, (86, 156, 255), (255, 96, 160), WHITE]
    for i in range(n):
        ang = rnd.uniform(-math.pi, 0)
        sp = rnd.uniform(260, 780)
        vx, vy = math.cos(ang) * sp, math.sin(ang) * sp
        x = cx + vx * t
        y = cy + vy * t + 900 * t * t
        r = rnd.uniform(4, 9)
        c = cols[i % len(cols)]
        a = clamp(1.6 - t)
        if a <= 0:
            continue
        d.rectangle([x - r, y - r, x + r, y + r], fill=A(c, a, NAVY))


# ================================================================ 15 etape 3 publier
def s15(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    RR(d, [80, 130, 250, 192], 31, fill=GREEN)
    T(d, (96, 145), "ÉTAPE 3/6", F(24, "Bold"), WHITE)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Publiez votre article", F(60, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Nom, prix, stock, photos. Tout simplement.", F(27, "Regular"),
      A((255, 255, 255), .62, NAVY))

    # carte article en construction
    p = eo(seg(t, .3, .5))
    if t < 8.2:
        yy = 400 + 40 * (1 - p)
        RR(d, [80, yy, W - 80, yy + 800], 34, fill=(255, 255, 255))
        T(d, (116, yy + 30), "NOUVEL ARTICLE", F(20, "SemiBold"), (140, 148, 160))
        # photos
        for i in range(3):
            pp = eob(seg(t, .6 + i * .5, .4))
            if pp <= 0:
                continue
            x = 116 + i * 290
            RR(d, [x, yy + 66, x + 270, yy + 266], 18, fill=(244, 245, 248))
            if i == 0:
                art_airfryer(d, x + 40, yy + 90, 190, 150)
            elif i == 1:
                cat_art(d, "shoe", x + 135, yy + 166, 60, (120, 130, 145))
            else:
                cat_art(d, "drill", x + 135, yy + 166, 60, (120, 130, 145))
            C(d, x + 250, yy + 86, 14, fill=GREEN if pp > .6 else (220, 224, 230))
            icon(d, "check", x + 250, yy + 86, 5, WHITE, 3)
        # champs
        pn = seg(t, 2.2, .5)
        T(d, (116, yy + 300), "Nom de l'article", F(18, "SemiBold"), (120, 128, 140))
        RR(d, [116, yy + 328, W - 116, yy + 396], 14, fill=(247, 248, 250))
        T(d, (132, yy + 362), typed("Friteuse Air Fryer XXL 6 L", pn), F(24, "SemiBold"), NAVY, anchor="lm")
        pp = seg(t, 2.9, .45)
        T(d, (116, yy + 416), "Prix", F(18, "SemiBold"), (120, 128, 140))
        RR(d, [116, yy + 444, 520, yy + 512], 14, fill=(247, 248, 250))
        T(d, (132, yy + 478), typed("39 900 F", pp), F(24, "SemiBold"), AMBER, anchor="lm")
        T(d, (556, yy + 416), "Stock", F(18, "SemiBold"), (120, 128, 140))
        RR(d, [556, yy + 444, W - 116, yy + 512], 14, fill=(247, 248, 250))
        T(d, (572, yy + 478), typed("5", seg(t, 3.4, .3)), F(24, "SemiBold"), NAVY, anchor="lm")
        # bouton publier
        press = 1 - abs((t - 4.4) / .15) if 4.25 < t < 4.55 else 0
        ui_button(d, (116, yy + 560, W - 116, yy + 636), "Publier l'article", GREEN, WHITE, max(0, press), 24)
        # etapes de saisie
        for i, (lab, t0) in enumerate([("Photos", .6), ("Titre", 2.2), ("Prix", 2.9), ("Stock", 3.4)]):
            done = t > t0 + .6
            C(d, 130 + i * 210, yy + 690, 10, fill=GREEN if done else (228, 230, 234))
            T(d, (148 + i * 210, yy + 690), lab, F(18, "SemiBold"), (110, 120, 134), anchor="lm")
        # curseur
        move_cursor(d, t, 3.9, 4.3, (W - 60, 1200), (W - 400, yy + 600), 4.4, .2)

    # publication : la carte part dans le catalogue
    pf = eo(seg(t, 4.8, .7))
    if pf > 0 and t < 8.2:
        RR(d, [80, 1330, W - 80, 1560], 30, fill=(255, 255, 255))
        T(d, (112, 1352), "Votre catalogue", F(22, "SemiBold"), (120, 128, 140))
        for i in range(4):
            RR(d, [112 + i * 210, 1396, 112 + i * 210 + 190, 1530], 14, fill=(244, 245, 248))
        # nouvelle carte
        nx = 112 + lerp(0, 0, 0)
        RR(d, [112, 1396, 302, 1530], 14, fill=(255, 236, 209))
        art_airfryer(d, 150, 1412, 110, 70)
        RR(d, [112, 1396, 302, 1530], 14, outline=AMBER, width=3)
        if t > 6.2:
            RR(d, [112, 1362, 210, 1394], 16, fill=GREEN)
            T(d, (161, 1378), "EN LIGNE", F(15, "Bold"), WHITE, anchor="mm")

    # ecran de succes
    if t >= 8.2:
        ps = eo(seg(t, 8.2, .5))
        C(d, W / 2, 700, 90 * ps, fill=GREEN)
        icon(d, "check", W / 2, 700, 44 * ps, WHITE, 12)
        T(d, (W / 2, 850), "Article publié !", F(54, "Bold"), A(WHITE, ps, NAVY), anchor="ma")
        T(d, (W / 2, 930), "Il est visible dans le catalogue,", F(28, "Regular"), A((255, 255, 255), .7 * ps, NAVY), anchor="ma")
        T(d, (W / 2, 972), "avec la mention « Vendu par Aya Fashion ».", F(28, "Regular"),
          A((255, 255, 255), .7 * ps, NAVY), anchor="ma")
        RR(d, [180, 1080, W - 180, 1240], 26, fill=A((255, 255, 255), .07 * ps, NAVY))
        T(d, (W / 2, 1120), "39 900 F", F(40, "Bold"), A(AMBER, ps, NAVY), anchor="ma")
        T(d, (W / 2, 1180), "Vous fixez le prix que vous voulez recevoir.", F(22, "Regular"),
          A((255, 255, 255), .55 * ps, NAVY), anchor="ma")


# ================================================================ 16 votre prix
def s16(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    T(d, (80, 190), "ÉTAPE 4/6 · VOTRE PRIX", F(28, "SemiBold"), GREEN2)
    y, a = rise((78, 240), t, 0, .45, 40)
    T(d, y, "Vous fixez", F(78, "Bold"), A(WHITE, a, NAVY))
    y, a = rise((78, 340), t, .1, .45, 40)
    T(d, y, "votre prix", F(78, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 470), "Le prix que VOUS voulez recevoir.", F(30, "Regular"), A((255, 255, 255), .6, NAVY))

    p = eio(seg(t, .5, 2.2))
    val = int(25000 * p)
    T(d, (80, 620), f"{val:,}".replace(",", " ") + " F", F(130, "Bold"), WHITE)
    # rail
    y0 = 830
    d.line([(80, y0), (W - 80, y0)], fill=(42, 56, 74), width=10)
    d.line([(80, y0), (80 + (W - 160) * p, y0)], fill=AMBER, width=10)
    hx = 80 + (W - 160) * p
    C(d, hx, y0, 30, fill=WHITE)
    C(d, hx, y0, 14, fill=AMBER)
    # curseur
    cursor(d, hx + 12, y0 - 70, 1.0, 1 - abs((t - 1.4) / .3) if 1.1 < t < 1.7 else 0)
    T(d, (80, 900), "0 F", F(20, "Regular"), (120, 134, 152))
    T(d, (W - 80, 900), "100 000 F", F(20, "Regular"), (120, 134, 152), anchor="ra")
    # exemples de position
    for frac, lab in [(.25, "10 000"), (.5, "25 000"), (.75, "50 000")]:
        x = 80 + (W - 160) * frac
        d.line([(x, y0 - 12), (x, y0 + 12)], fill=(90, 104, 122), width=3)
        T(d, (x, y0 + 30), lab, F(18, "Regular"), (120, 134, 152), anchor="ma")

    # carte info
    p2 = eo(seg(t, 2.4, .5))
    if p2 > 0:
        RR(d, [80, 1120, W - 80, 1330], 28, fill=(255, 255, 255))
        icon(d, "tag", 130, 1180, 16, AMBER, 5)
        T(d, (170, 1140), "À vous de décider", F(30, "Bold"), NAVY)
        T(d, (170, 1190), "Vous gardez la main sur votre marge.", F(24, "Regular"), (110, 120, 134))
        T(d, (170, 1240), "La commission est ajoutée au-dessus.", F(22, "SemiBold"), (176, 104, 0))
    T(d, (80, 1420), "0 F d'inscription · 0 F d'abonnement", F(26, "Regular"), A((255, 255, 255), .5, NAVY))


# ================================================================ 17 commission
def s17(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    T(d, (80, 170), "LA COMMISSION", F(28, "SemiBold"), GREEN2)
    y, a = rise((78, 210), t, 0, .45, 40)
    T(d, y, "10 % ajoutés au-dessus", F(66, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 300), "Votre prix reste votre prix.", F(28, "Regular"), A((255, 255, 255), .62, NAVY))

    # barre
    y0 = 520
    base = 660
    T(d, (80, y0 - 50), "VOTRE PRIX", F(22, "SemiBold"), (150, 164, 182))
    RR(d, [80, y0, 80 + base, y0 + 84], 16, fill=GREEN)
    T(d, (110, y0 + 42), "Vous", F(26, "Bold"), WHITE, anchor="lm")
    T(d, (80 + base - 26, y0 + 42), "25 000 F", F(26, "Bold"), WHITE, anchor="rm")
    pc = eio(seg(t, 1.4, 1.2))
    aw = 70 * pc
    if aw > 1:
        RR(d, [80 + base + 8, y0, 80 + base + 8 + aw, y0 + 84], 10, fill=AMBER)
    if pc > .4:
        T(d, (80 + base + 8, y0 - 44), "+2 500 F", F(24, "Bold"), A(AMBER, pc, NAVY))
        T(d, (80 + base + 8, y0 - 76), "COMMISSION 10 %", F(16, "SemiBold"), A((150, 164, 182), pc, NAVY))

    # total client
    pt = eio(seg(t, 2.6, 1.2))
    T(d, (80, y0 + 150), "LE CLIENT PAIE", F(22, "SemiBold"), (150, 164, 182))
    T(d, (80, y0 + 190), f"{int(25000 + 2500 * pt):,}".replace(",", " ") + " F", F(92, "Bold"), WHITE)
    T(d, (80, y0 + 300), "Soit votre prix + 2 500 F de commission.", F(24, "Regular"), (150, 164, 182))

    # separation
    d.line([(80, 900), (W - 80, 900)], fill=(42, 56, 74), width=2)

    pd = eo(seg(t, 4.0, .6))
    if pd > 0:
        RR(d, [80, 940, 540, 1280], 28, fill=(255, 255, 255))
        T(d, (112, 970), "VOUS RECEVEZ", F(20, "SemiBold"), (130, 138, 150))
        T(d, (112, 1010), "25 000 F", F(52, "Bold"), NAVY)
        T(d, (112, 1090), "au franc près", F(22, "Regular"), (110, 120, 134))
        icon(d, "check", 132, 1160, 12, GREEN, 4)
        T(d, (150, 1160), "Versé après livraison", F(20, "SemiBold"), GREEN, anchor="lm")
        C(d, 470, 1180, 34, fill=AMBER)
        T(d, (470, 1180), "F", F(30, "Bold"), WHITE, anchor="mm")

        RR(d, [560, 940, W - 80, 1280], 28, fill=(255, 255, 255))
        T(d, (592, 970), "PEROKADO", F(20, "SemiBold"), (130, 138, 150))
        T(d, (592, 1010), "2 500 F", F(52, "Bold"), NAVY)
        T(d, (592, 1090), "commission de 10 %", F(22, "Regular"), (110, 120, 134))
        T(d, (592, 1160), "livraison + paiement inclus", F(20, "SemiBold"), (150, 156, 168))
    # phrase
    # phrase
    p3 = eo(seg(t, 6.0, .6))
    T(d, (80, 1350), "90 % du prix client vous revient.", F(32, "SemiBold"),
      A(WHITE, p3, NAVY))
    T(d, (80, 1400), "Aucun frais caché. Aucun abonnement.", F(25, "Regular"),
      A((255, 255, 255), .5 * p3, NAVY))
    p4 = eo(seg(t, 7.0, .6))
    if p4 > 0:
        RR(d, [80, 1500, W - 80, 1640], 26, fill=A((255, 255, 255), .06 * p4, NAVY))
        T(d, (116, 1540), "Exemple : 10 ventes à 25 000 F", F(22, "Regular"), A((255, 255, 255), .55 * p4, NAVY))
        T(d, (116, 1580), "250 000 F pour vous", F(30, "Bold"), A(AMBER, p4, NAVY))


# ================================================================ 18 colis
def s18(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    RR(d, [80, 130, 250, 192], 31, fill=GREEN)
    T(d, (96, 145), "ÉTAPE 5/6", F(24, "Bold"), WHITE)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Préparez le colis", F(62, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Déposez sous 12 h. On s'occupe du reste.", F(27, "Regular"),
      A((255, 255, 255), .62, NAVY))

    # notification
    pn = eo(seg(t, .2, .5))
    if pn > 0:
        yy = 400 - 60 * (1 - pn)
        RR(d, [80, yy, W - 80, yy + 110], 26, fill=(255, 255, 255))
        C(d, 126, yy + 55, 22, fill=GREEN)
        icon(d, "bell", 126, yy + 55, 11, WHITE, 4)
        T(d, (164, yy + 30), "Nouvelle commande", F(24, "Bold"), NAVY)
        T(d, (164, yy + 64), "PKD-8K4M2X · Friteuse Air Fryer XXL", F(20, "Regular"), (120, 128, 140))
        T(d, (W - 112, yy + 55), "+39 900 F", F(24, "Bold"), GREEN, anchor="rm")

    # colis qui se ferme
    bx, by, bw, bh = 140, 600, 380, 300
    pb = eo(seg(t, .8, .7))
    RR(d, [bx, by, bx + bw, by + bh], 18, fill=(198, 148, 92))
    RR(d, [bx, by, bx + bw, by + 60], 18, fill=(176, 128, 76))
    # rabats
    fl = eo(seg(t, 1.4, .6))
    d.polygon([(bx, by), (bx + bw / 2, by + 60 * fl), (bx + bw, by)], fill=(214, 164, 106))
    d.polygon([(bx, by), (bx + bw / 2, by + 60), (bx + bw, by)], fill=(198, 148, 92))
    d.line([(bx + bw / 2, by + 8), (bx + bw / 2, by + bh - 30)], fill=(150, 104, 58), width=4)
    T(d, (bx + bw / 2, by + 140), "PKD-8K4M2X", F(22, "Bold"), (110, 70, 30), anchor="mm")
    icon(d, "check", bx + bw - 40, by + bh - 40, 12, GREEN, 5)

    # minuteur 12h
    tx, ty, tr = 800, 750, 110
    C(d, tx, ty, tr, outline=(44, 58, 76), width=10)
    pm = eio(seg(t, 2.0, 2.6))
    d.arc([tx - tr, ty - tr, tx + tr, ty + tr], -90, -90 + 360 * pm, fill=GREEN, width=10)
    T(d, (tx, ty - 10), "12 h", F(46, "Bold"), WHITE, anchor="mm")
    T(d, (tx, ty + 42), "pour déposer", F(18, "Regular"), (150, 164, 182), anchor="mm")

    # etapes
    steps = ["Commande", "Colis prêt", "Livraison", "Encaissement"]
    for i, s in enumerate(steps):
        p = eo(seg(t, 2.6 + i * .5, .4))
        x = 110 + i * 250
        C(d, x, 1080, 16, fill=A(GREEN, p, NAVY) if p > .3 else (44, 58, 76))
        if p > .3:
            icon(d, "check", x, 1080, 7, NAVY, 3)
        T(d, (x + 26, 1080), s, F(21, "SemiBold"), A(WHITE, max(p, .35), NAVY), anchor="lm")

    # route + scooter
    d.line([(100, 1250), (W - 100, 1250)], fill=(44, 58, 76), width=6)
    pr = eio(seg(t, 3.2, 3.0))
    d.line([(100, 1250), (100 + (W - 200) * pr, 1250)], fill=AMBER, width=6)
    sx = 100 + (W - 200) * pr
    C(d, sx, 1250, 30, fill=WHITE)
    icon(d, "scooter", sx, 1250, 17, NAVY, 5)
    C(d, 100, 1250, 12, fill=GREEN)
    C(d, W - 100, 1250, 12, fill=GREEN)
    T(d, (100, 1290), "Vous déposez", F(20, "Regular"), (150, 164, 182))
    T(d, (W - 100, 1290), "Le client reçoit", F(20, "Regular"), (150, 164, 182), anchor="ra")

    T(d, (80, 1380), "PEROKADO livre et encaisse pour vous.", F(28, "SemiBold"),
      A((255, 255, 255), .75, NAVY))
    T(d, (80, 1430), "Vous n'avez ni livreur ni caisse à gérer.", F(24, "Regular"),
      A((255, 255, 255), .45, NAVY))


# ================================================================ 19 reversement
def s19(img, d, t, dur):
    dots(d, t, n=12, alpha=.04)
    RR(d, [80, 130, 250, 192], 31, fill=GREEN)
    T(d, (96, 145), "ÉTAPE 6/6", F(24, "Bold"), WHITE)
    y, a = rise((78, 226), t, 0, .45, 40)
    T(d, y, "Votre argent, sur Wave", F(58, "Bold"), A(WHITE, a, NAVY))
    T(d, (80, 312), "Reversé dès paiement et livraison validés.", F(26, "Regular"),
      A((255, 255, 255), .62, NAVY))

    # tableau de bord
    p = eo(seg(t, .3, .5))
    RR(d, [80, 400, W - 80, 800], 30, fill=(19, 29, 43))
    RR(d, [80, 400, W - 80, 800], 30, outline=(44, 58, 76), width=2)
    T(d, (116, 430), "Espace vendeur", F(26, "SemiBold"), WHITE)
    T(d, (116, 466), "Aya Fashion", F(20, "Regular"), (150, 164, 182))
    rows = [("Ventes du mois", "12"), ("Gains", "250 000 F"), ("Reversé", "225 000 F")]
    for i, (l, v) in enumerate(rows):
        yy = 520 + i * 86
        T(d, (116, yy), l, F(22, "Regular"), (150, 164, 182))
        if i == 2:
            T(d, (W - 116, yy), v, F(30, "Bold"), GREEN, anchor="ra")
        else:
            T(d, (W - 116, yy), v, F(26, "SemiBold"), WHITE, anchor="ra")
        d.line([(116, yy + 52), (W - 116, yy + 52)], fill=(38, 52, 70), width=1)

    # carte Wave
    py = 880
    RR(d, [80, py, W - 80, py + 260], 30, fill=(28, 160, 255))
    T(d, (120, py + 30), "Reversement", F(22, "SemiBold"), (10, 40, 70))
    T(d, (120, py + 66), "Wave", F(44, "Bold"), (8, 30, 60))
    pcount = eio(seg(t, 1.2, 2.4))
    T(d, (W - 120, py + 70), f"{int(225000 * pcount):,}".replace(",", " ") + " F",
      F(40, "Bold"), WHITE, anchor="ra")
    T(d, (120, py + 150), "+225 05 01 30 33 43", F(24, "Regular"), (8, 40, 70))
    T(d, (120, py + 200), "Statut : reversé", F(22, "SemiBold"), WHITE)

    # pieces qui tombent dans la carte
    for i in range(14):
        t0 = 1.4 + i * .08
        pp = seg(t, t0, 1.1)
        if pp <= 0 or pp >= 1:
            continue
        x0 = 540 + math.sin(i * 2.1) * 180
        y0 = 380
        x = lerp(x0, 540, pp)
        y = lerp(y0, py + 120, eio(pp))
        C(d, x, y, 10, fill=AMBER)
        T(d, (x, y), "F", F(10, "Bold"), WHITE, anchor="mm")

    # tampon
    ps = eob(seg(t, 4.2, .5))
    if ps > 0:
        cx, cy = W / 2, 1260
        RR(d, [cx - 200, cy - 60, cx + 200, cy + 60], 20, outline=GREEN, width=6)
        T(d, (cx, cy), "REVERSÉ", F(46, "Bold"), GREEN, anchor="mm")
        if 4.2 <= t < 5.0:
            rr = max(0, 220 + (t - 4.2) * 300)
            d.ellipse([cx - rr, cy - rr * .35, cx + rr, cy + rr * .35], outline=A(GREEN, 1 - (t - 4.2) / .8, NAVY), width=3)

    T(d, (80, 1360), "Suivez vos ventes et vos reversements en temps réel.", F(24, "Regular"),
      A((255, 255, 255), .5, NAVY))
    RR(d, [80, 1420, 700, 1490], 35, fill=(255, 255, 255, 18) if False else (25, 38, 54))
    icon(d, "shield", 122, 1455, 15, GREEN, 5)
    T(d, (160, 1455), "Paiement sécurisé · commission transparente", F(20, "Regular"),
      (210, 220, 234), anchor="lm")


# ================================================================ 20 confiance
def s20(img, d, t, dur):
    img.paste(bg_cream(), (0, 0))
    d = ImageDraw.Draw(img)
    for x in range(0, W, 4):
        d.line([(x, 0), (x, 3)], fill=AMBER)
    T(d, (80, 170), "POURQUOI PEROKADO", F(28, "SemiBold"), (176, 104, 0))
    y, a = rise((78, 210), t, 0, .45, 40)
    T(d, y, "Achetez en confiance", F(74, "Bold"), A(NAVY, a, CREAM))
    T(d, (80, 330), "Tout est pensé pour vous protéger.", F(30, "Regular"), (96, 106, 120))

    tiles = [("Prix affichés", "En FCFA, sans surprise", "tag"),
             ("Paiement sécurisé", "Mobile money", "shield"),
             ("Colis suivi", "Par QR code", "qr"),
             ("Support WhatsApp", "Une équipe à Daloa", "chat")]
    for i, (name, sub, ic) in enumerate(tiles):
        p = eob(seg(t, .4 + i * .18, .5))
        if p <= 0:
            continue
        x = 80 + (i % 2) * 480
        y0 = 450 + (i // 2) * 330
        yy = y0 + 40 * (1 - p)
        RR(d, [x, yy, x + 440, yy + 290], 28, fill=WHITE)
        C(d, x + 70, yy + 74, 38, fill=A(AMBER, .16 * p, WHITE))
        icon(d, ic, x + 70, yy + 74, 24, AMBER, 6)
        T(d, (x + 132, yy + 52), name, F(28, "SemiBold"), NAVY)
        T(d, (x + 132, yy + 96), sub, F(20, "Regular"), (120, 128, 140))
        icon(d, "check", x + 390, yy + 240, 10, GREEN, 4)
        T(d, (x + 40, yy + 168), "", F(20), (0, 0, 0))

    # bandeau
    p = eo(seg(t, 1.6, .5))
    if p > 0:
        RR(d, [80, 1150, W - 80, 1330], 30, fill=NAVY)
        T(d, (120, 1188), "Daloa · Côte d'Ivoire", F(28, "SemiBold"), AMBER)
        T(d, (120, 1238), "Livraison suivie dans toute la ville et au-delà.", F(24, "Regular"),
          (220, 228, 240))
        icon(d, "pin", W - 140, 1240, 20, AMBER, 5)

    # chiffres
    stats = [("5", "étapes pour acheter"), ("6", "étapes pour vendre"), ("10 %", "de commission")]
    for i, (n, l) in enumerate(stats):
        p = eo(seg(t, 2.1 + i * .2, .5))
        x = 80 + i * 320
        T(d, (x, 1440), n, F(54, "Bold"), A(NAVY, p, CREAM))
        T(d, (x, 1510), l, F(22, "Regular"), A((110, 120, 134), p, CREAM))
    progress_bar(d, 1868, t / dur, AMBER, CREAM)


# ================================================================ 21 CTA
def s21(img, d, t, dur):
    img.paste(bg_amber(), (0, 0))
    d = ImageDraw.Draw(img)
    # cercles pulsants
    for i in range(3):
        ph = ((t * .5 + i / 3) % 1)
        rr = 120 + ph * 520
        d.ellipse([W / 2 - rr, 620 - rr, W / 2 + rr, 620 + rr], outline=A((255, 255, 255), .18 * (1 - ph), (247, 150, 10)), width=3)
    T(d, (80, 190), "ALORS, ON Y VA ?", F(30, "Bold"), (86, 48, 0))
    y, a = rise((78, 230), t, 0, .45, 40)
    T(d, y, "Passez à", F(88, "Bold"), A(NAVY, a, (247, 150, 10)))
    y, a = rise((78, 330), t, .08, .45, 40)
    T(d, y, "l'action", F(88, "Bold"), A(NAVY, a, (247, 150, 10)))
    T(d, (80, 460), "Achetez en 5 étapes. Vendez en 6.", F(32, "Regular"), (86, 48, 0))

    p = eo(seg(t, .4, .5))
    if p > 0:
        RR(d, [80, 560, W - 80, 880], 40, fill=WHITE)
        T(d, (120, 596), "LA BOUTIQUE", F(22, "SemiBold"), (150, 105, 40))
        T(d, (120, 636), "perokado.com", F(72, "Bold"), NAVY)
        T(d, (120, 740), "Ouvert 24 h/24 · livraison à Daloa", F(24, "Regular"), (110, 120, 134))
        C(d, W - 160, 626, 26, fill=GREEN)
        icon(d, "check", W - 160, 626, 12, WHITE, 5)
        icon(d, "qr", W - 160, 760, 34, NAVY, 5)

    pb = eo(seg(t, .8, .5))
    if pb > 0:
        ui_button(d, (80, 940, W - 80, 1050), "ACHETER", NAVY, WHITE, 0, 32)
        ui_button(d, (80, 1080, W - 80, 1190), "VENDRE", WHITE, NAVY, 0, 32)
        # curseur tape acheter
        move_cursor(d, t, 1.6, 2.2, (W - 100, 1400), (W / 2, 1010), 2.3, .2)
        tap(d, t, 2.3, W / 2, 1010, WHITE, NAVY)
    T(d, (80, 1280), "Un doute ? Écrivez-nous sur WhatsApp.", F(28, "Regular"), (86, 48, 0))
    T(d, (80, 1330), "+225 05 01 30 33 43", F(36, "Bold"), NAVY)
    T(d, (80, 1400), "perokado.com", F(30, "Bold"), (86, 48, 0))


# ================================================================ 22 fin
def s22(img, d, t, dur):
    dots(d, t, n=20, alpha=.06)
    arc_deco(d, W / 2, 520, 160, t, AMBER, NAVY, 4, 3, .22)
    p = eob(seg(t, .1, .5))
    s = int(120 * p)
    if s > 4:
        x = (W - s) / 2
        RR(d, [x, 470 + (120 - s) / 2, x + s, 470 + (120 - s) / 2 + s], 30, fill=AMBER)
        T(d, (x + s * .38, 470 + (120 - s) / 2 + s * .42), "P", F(int(s * .6), "Bold"), NAVY, anchor="mm")
        d.arc([x + s * .22, 470 + (120 - s) / 2 + s * .52, x + s * .62, 470 + (120 - s) / 2 + s * .82],
              20, 160, fill=NAVY, width=max(3, int(s * .06)))
    T(d, (W / 2, 630), "PEROKADO", F(30, "SemiBold"), AMBER, anchor="ma")
    y, a = rise((W / 2, 700), t, .3, .5, 40)
    T(d, y, "Commandez en ligne,", F(70, "Bold"), A(WHITE, a, NAVY), anchor="ma")
    y, a = rise((W / 2, 790), t, .4, .5, 40)
    T(d, y, "on livre chez vous.", F(70, "Bold"), A(WHITE, a, NAVY), anchor="ma")
    T(d, (W / 2, 940), "Daloa · Côte d'Ivoire", F(28, "Regular"), A((255, 255, 255), .55, NAVY), anchor="ma")

    p2 = eo(seg(t, .9, .5))
    if p2 > 0:
        RR(d, [140, 1050, W - 140, 1190], 38, fill=(255, 255, 255))
        C(d, 200, 1120, 26, fill=GREEN)
        icon(d, "chat", 200, 1120, 14, WHITE, 4)
        T(d, (244, 1088), "WhatsApp", F(22, "Regular"), (120, 128, 140))
        T(d, (244, 1130), "+225 05 01 30 33 43", F(32, "Bold"), NAVY)
    T(d, (W / 2, 1280), "perokado.com", F(44, "Bold"), A(AMBER, p2, NAVY), anchor="ma")
    T(d, (W / 2, 1400), "Achat · Vente · Livraison", F(24, "Regular"),
      A((255, 255, 255), .4, NAVY), anchor="ma")
