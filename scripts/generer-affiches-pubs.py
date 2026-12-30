#!/usr/bin/env python3
# =============================================================================
# PÈRÔKADÔ — Générateur des 3 affiches pub 1080x1350 (Facebook / WhatsApp)
# Affiches livrées : public/images/ads/affiche-perokado-{acheteurs,vendeurs,
# paiement-securise}.jpg — régénération : python3 scripts/generer-affiches-pubs.py
# Réutilise le moteur vidéo scripts/generer-pubs-videos.py (cartes, téléphone).
# =============================================================================
# =============================================================================
# PÈRÔKADÔ — 3 affiches pub 1080x1350 (Facebook feed/groupes, WhatsApp)
# Mêmes photos réelles et même système visuel que les vidéos 30 s.
# Réutilise les helpers cartes/téléphone du moteur vidéo (make_card, etc.).
# =============================================================================
import importlib.util, math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

def _load(name, paths):
    for p in paths:
        if os.path.exists(p):
            spec = importlib.util.spec_from_file_location(name, p)
            m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
            return m
    raise FileNotFoundError(paths)

rp = _load('moteur_pubs', ['/tmp/render-pubs.py',
                           '/home/user/Shopin30-/scripts/generer-pubs-videos.py'])
font, fitfont = rp.font, rp.fitfont
PHOTOS = rp.PHOTOS
GOLD, GOLD_L, CREAM, WHITE, INK, ORANGE = rp.GOLD, rp.GOLD_L, rp.CREAM, rp.WHITE, rp.INK, rp.ORANGE

W, H = 1080, 1350
OUT = '/home/user/Shopin30-/public/images/ads'

def make_bg():
    strip = Image.new('RGB', (1, H)); px = strip.load()
    for y in range(H):
        tt = y / H
        px[0, y] = tuple(int(rp.lerp(rp.TOP[i], rp.BOT[i], tt)) for i in range(3))
    base = strip.resize((W, H)).convert('RGBA')
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    gd.ellipse([W // 2 - 620, 300, W // 2 + 620, 1400], fill=rp.GLOW + (75,))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(110)))
    random.seed(11); ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for _ in range(110):
        x, y, r = random.uniform(0, W), random.uniform(0, H), random.uniform(1.5, 4.5)
        d.ellipse([x - r, y - r, x + r, y + r], fill=GOLD_L + (random.randint(50, 150),))
    base.alpha_composite(ov)
    # bandeau doré bas
    bd = ImageDraw.Draw(base)
    bd.rectangle([0, H - 26, W, H], fill=GOLD)
    return base

def header_brand(im, y=42):
    d = ImageDraw.Draw(im); fnt = font(44); txt = 'PÈRÔKADÔ'
    tw = d.textlength(txt, font=fnt); w = tw + 76; h = 78
    x1, x2 = W / 2 - w / 2, W / 2 + w / 2
    d.rounded_rectangle([x1, y, x2, y + h], h / 2, fill=(4, 30, 22, 165), outline=GOLD + (150,), width=3)
    d.text((W / 2, y + 16), txt, font=fnt, fill=GOLD_L, anchor='ma')

def chip(d, cx, cy, text, size, bg, fg, pad_x=38, pad_y=18, maxw=1010):
    fnt = fitfont(text, size, maxw - pad_x * 2)
    tw = d.textlength(text, font=fnt); w = tw + pad_x * 2; h = fnt.size + pad_y * 2
    d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], h / 2, fill=bg)
    d.text((cx, cy - h / 2 + pad_y - 3), text, font=fnt, fill=fg, anchor='ma')
    return w, h

def title(im, y, lines):
    """lines : liste de (texte, taille, couleur) centrées, interligne serrée."""
    d = ImageDraw.Draw(im); yy = y
    for (txt, size, col) in lines:
        fnt = fitfont(txt, size, 980)
        d.text((W / 2, yy + 5), txt, font=fnt, fill=(0, 0, 0, 120), anchor='ma')
        d.text((W / 2, yy), txt, font=fnt, fill=col, anchor='ma')
        yy += int(fnt.size * 1.18)
    return yy

def fan(im, photos, cy, center_w=460, side_w=370):
    rp.paste_card(im, PHOTOS[photos[0]], 215, cy + 45, side_w, 7, 0, enter=1, bob_amp=0, phase=0.2)
    rp.paste_card(im, PHOTOS[photos[2]], 865, cy + 45, side_w, -7, 0, enter=1, bob_amp=0, phase=0.5)
    rp.paste_card(im, PHOTOS[photos[1]], 540, cy - 30, center_w, 0, 0, enter=1, bob_amp=0, phase=0.35)

def url_pill(im, cy, tagline=True):
    d = ImageDraw.Draw(im)
    chip(d, W / 2, cy, 'perokado.com', 62, GOLD, INK, pad_x=56, pad_y=24)
    if tagline:
        d.text((W / 2, cy - 92), 'La boutique en ligne de Daloa', font=font(34),
               fill=CREAM, anchor='ma')

# --- Affiche 1 : acheteurs -----------------------------------------------------
def affiche_acheteurs():
    im = make_bg(); header_brand(im)
    y = title(im, 165, [('TOUT DALOA', 118, WHITE), ('AU MÊME ENDROIT', 104, GOLD)])
    d = ImageDraw.Draw(im)
    d.text((W / 2, y + 18), 'Motos · Frigos & TV · Mode · Chaussures', font=font(42), fill=CREAM, anchor='ma')
    fan(im, ['tv', 'moto', 'montre'], cy=800)
    chip(d, 300, 1092, '498 articles', 44, GOLD, INK)
    chip(d, 780, 1092, '13 rayons', 44, WHITE, INK)
    d.text((W / 2, 1160), 'Orange Money · MTN MoMo · Moov Money · Djamo', font=font(34), fill=GOLD_L, anchor='ma')
    url_pill(im, 1252, tagline=False)
    return im

# --- Affiche 2 : vendeurs -----------------------------------------------------
def affiche_vendeurs():
    im = make_bg(); header_brand(im)
    y = title(im, 165, [('VENDEURS DE DALOA', 86, WHITE), ('Vendez en ligne !', 104, GOLD)])
    d = ImageDraw.Draw(im)
    d.text((W / 2, y + 18), 'Ouvrez votre boutique en quelques minutes', font=fitfont('Ouvrez votre boutique en quelques minutes', 42, 980), fill=CREAM, anchor='ma')
    phone = rp.phone_layer(PHOTOS['sneakers'], w=340, h=600, btn='Ma boutique')
    rp.paste_layer_rot(im, phone, 290, 790, -4, 0, enter=1, phase=0)
    for i, (ph, yy, ang) in enumerate([('montre', 605, -6), ('tv', 855, 5)]):
        rp.paste_card(im, PHOTOS[ph], 845, yy, 240, ang, 0, enter=1, bob_amp=0, phase=i * 0.3)
    chip(d, 560, 1125, 'Commission 10 % ajoutée au prix', 40, GOLD, INK, pad_x=30)
    chip(d, 560, 1198, 'Vos gains intacts', 40, WHITE, INK, pad_x=30)
    url_pill(im, 1290, tagline=False)
    return im

# --- Affiche 3 : paiement sécurisé ---------------------------------------------
def affiche_paiement():
    im = make_bg(); header_brand(im)
    y = title(im, 165, [('Payez en ligne', 100, WHITE), ('en toute sécurité', 100, GOLD)])
    rp.paste_card(im, PHOTOS['moto'], 175, 545, 230, 8, 0, enter=1, bob_amp=0, phase=0.2)
    rp.paste_card(im, PHOTOS['frigo'], 905, 545, 230, -8, 0, enter=1, bob_amp=0, phase=0.6)
    phone = rp.phone_layer(PHOTOS['montre'], w=420, h=740, btn='Payer')
    rp.paste_layer_rot(im, phone, 540, 775, -3, 0, enter=1, phase=0)
    d = ImageDraw.Draw(im)
    for i, (lab, col, fg) in enumerate([('Orange Money', ORANGE, WHITE), ('MTN MoMo', (255, 204, 0), INK),
                                        ('Moov Money', (0, 91, 172), WHITE), ('Djamo', (108, 60, 233), WHITE)]):
        chip(d, 275 if i % 2 == 0 else 805, 1128 if i < 2 else 1208, lab, 38, col, fg, pad_x=28, pad_y=15)
    d.text((W / 2, 1248), 'perokado.com', font=font(56), fill=GOLD, anchor='ma')
    return im

def main():
    os.makedirs(OUT, exist_ok=True)
    jobs = [
        ('affiche-perokado-acheteurs.jpg', affiche_acheteurs),
        ('affiche-perokado-vendeurs.jpg', affiche_vendeurs),
        ('affiche-perokado-paiement-securise.jpg', affiche_paiement),
    ]
    for name, fn in jobs:
        im = fn().convert('RGB')
        path = os.path.join(OUT, name)
        im.save(path, quality=90)
        print(path, im.size, os.path.getsize(path))

if __name__ == '__main__':
    main()
