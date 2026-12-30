#!/usr/bin/env python3
# =============================================================================
# PÈRÔKADÔ — Générateur de l'affiche « Idées cadeaux des fêtes » (Facebook)
# Affiche livrée : public/images/ads/affiche-fetes-meilleures-ventes.jpg
# Sélection : produits aux badges de ventes du catalogue (shared/catalog.js),
# photos et prix réels. Régénération : python3 scripts/generer-affiche-fetes.py
# =============================================================================
# =============================================================================
# PÈRÔKADÔ — Affiche « Idées cadeaux des fêtes » (publication Facebook)
# Sélection des produits aux badges de ventes de la boutique (N°1 des ventes /
# Meilleure vente dans shared/catalog.js), photos et prix réels du catalogue.
# =============================================================================
import importlib.util, os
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
aff = _load('moteur_affiches', ['/tmp/render-affiches.py',
                                '/home/user/Shopin30-/scripts/generer-affiches-pubs.py'])
font, fitfont = rp.font, rp.fitfont
GOLD, GOLD_L, CREAM, WHITE, INK = rp.GOLD, rp.GOLD_L, rp.CREAM, rp.WHITE, rp.INK
W = 1080

# (photo, nom affiché, prix F, badge boutique)
SELECTION = [
    ('moto-apsonic-125-30.jpg', 'Moto Apsonic 125-30', 550000, '★ N°1 des ventes'),
    ('friteuse-sans-huile-6l.jpg', 'Air Fryer XXL 6 L', 39900, '★ Meilleure vente'),
    ('mode-new-balance-574-gris.jpg', 'Sneakers New Balance 574', 59900, '★ Meilleure vente'),
    ('smartphone-nova-x12.jpg', 'Smartphone Nova X12', 74900, '★ Meilleure vente'),
    ('smart-micro-ondes-25l-stmw-25wg.jpg', 'Micro-ondes SMART 25 L', 44900, '★ N°1 des ventes'),
    ('powerbank-fastcharge-20000.jpg', 'Batterie externe 20 000 mAh', 11900, '★ N°1 des ventes'),
]

def crop_ratio(im, ratio, y_bias=0.42):
    w, h = im.size
    cur = w / h
    if cur > ratio:
        nw = int(h * ratio); x = (w - nw) // 2
        return im.crop((x, 0, x + nw, h))
    nh = int(w / ratio); y = int((h - nh) * y_bias)
    return im.crop((0, y, w, y + nh))

BIAS = {'smartphone-nova-x12.jpg': 0.15}          # cadrage portrait : garder les caméras
BADGE_SIDE = {'moto-apsonic-125-30.jpg': 'r'}      # le logo APSONIC est en haut à gauche

def product_card(im, x, y, photo_name, display_name, price, badge):
    cw, ch = 320, 319
    # ombre portée
    ov = Image.new('RGBA', (W, 1350), (0, 0, 0, 0))
    ImageDraw.Draw(ov).rounded_rectangle([x + 6, y + 14, x + cw + 6, y + ch + 14], 26, fill=(0, 0, 0, 95))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(9)))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([x, y, x + cw, y + ch], 26, fill=WHITE)
    # photo
    ph = crop_ratio(Image.open('/home/user/Shopin30-/public/images/products/' + photo_name).convert('RGB'), 300 / 205, y_bias=BIAS.get(photo_name, 0.42))
    ph = ph.resize((300, 205), Image.LANCZOS)
    mask = Image.new('L', ph.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ph.width - 1, ph.height - 1], 18, fill=255)
    im.paste(ph, (x + 10, y + 10), mask)
    # badge boutique
    bf = font(19)
    bt = badge; bw = d.textlength(bt, font=bf) + 22; bh = 34
    bx = x + cw - 20 - bw if BADGE_SIDE.get(photo_name) == 'r' else x + 20
    d.rounded_rectangle([bx, y + 20, bx + bw, y + 20 + bh], bh / 2, fill=GOLD)
    d.text((bx + bw / 2, y + 27), bt, font=bf, fill=INK, anchor='ma')
    # nom + prix
    nf = fitfont(display_name, 27, 296)
    d.text((x + cw / 2, y + 226), display_name, font=nf, fill=INK, anchor='ma')
    price_txt = f"{price:,}".replace(',', ' ') + ' F'
    pf = font(28)
    pw = d.textlength(price_txt, font=pf) + 40; ph_ = 46
    pcx, pcy = x + cw / 2, y + 284
    d.rounded_rectangle([pcx - pw / 2, pcy - ph_ / 2, pcx + pw / 2, pcy + ph_ / 2], ph_ / 2, fill=GOLD)
    d.text((pcx, pcy - 16), price_txt, font=pf, fill=INK, anchor='ma')

def main():
    im = aff.make_bg()
    aff.header_brand(im)
    y = aff.title(im, 148, [('Idées cadeaux', 104, WHITE), ('des fêtes', 104, GOLD)])
    d = ImageDraw.Draw(im)
    d.text((W / 2, y + 6), 'Nos meilleures ventes, livrées chez vous à Daloa', font=font(34), fill=CREAM, anchor='ma')
    xs = [40, 380, 720]
    for i, (photo, name, price, badge) in enumerate(SELECTION):
        product_card(im, xs[i % 3], 462 + (i // 3) * 339, photo, name, price, badge)
    d.text((W / 2, 1136), 'Orange Money · MTN MoMo · Moov Money · Djamo', font=font(31), fill=GOLD_L, anchor='ma')
    aff.chip(d, W / 2, 1232, 'perokado.com', 56, GOLD, INK, pad_x=52, pad_y=22)
    out = '/home/user/Shopin30-/public/images/ads/affiche-fetes-meilleures-ventes.jpg'
    im.convert('RGB').save(out, quality=90)
    print(out, os.path.getsize(out))

if __name__ == '__main__':
    main()
