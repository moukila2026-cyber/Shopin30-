#!/usr/bin/env python3
# =============================================================================
# PÈRÔKADÔ — Générateur des pubs verticales 30 s (Facebook / WhatsApp)
# Vidéos livrées : public/videos/pub-perokado-acheteurs-30s.mp4 et
#                  public/videos/pub-perokado-vendeurs-30s.mp4
# Régénération :
#   1. régénérer les voix off continues (même voix que la vidéo d'accueil)
#      -> /tmp/pub-acheteurs.mp3 et /tmp/pub-vendeurs.mp3 (30-35 s) ;
#   2. python3 scripts/generer-pubs-videos.py render acheteurs <sortie.mp4>
#      python3 scripts/generer-pubs-videos.py render vendeurs <sortie.mp4>
#   Aperçus : ... preview acheteurs 1.5,6,13.5 (secondes)
# Nécessite : Pillow, imageio-ffmpeg, qrcode (optionnel, QR réel sur la scène
# livraison). Les bornes de scènes sont calées sur les silences des voix off.
# =============================================================================
# =============================================================================
# PÈRÔKADÔ — 2 pubs verticales 30 s « full motion » (Facebook / WhatsApp)
# Rendu PIL -> ffmpeg (imageio-ffmpeg). Voix off continues /tmp/pub-*.mp3,
# recalées à 30,0 s (loudnorm + atempo doux) lors du muxage.
# Bornes de scènes calées sur les silences des voix off (détectés via
# silencedetect), mises à l'échelle du facteur tempo appliqué.
# =============================================================================
import math, os, random, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg

W, H, FPS, TOTAL = 720, 1280, 24, 30.0
FF = imageio_ffmpeg.get_ffmpeg_exe()
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
ROOT = '/home/user/Shopin30-'
PROD = ROOT + '/public/images/products/'

def font(sz, bold=True):
    return ImageFont.truetype(FB if bold else FR, sz)

_SCRATCH = ImageDraw.Draw(Image.new('RGB', (10, 10)))
def fitfont(text, size, maxw=660):
    f = font(size)
    while f.size > 18 and _SCRATCH.textlength(text, font=f) > maxw:
        f = font(f.size - 2)
    return f

# Palette
TOP = (14, 74, 55); BOT = (6, 36, 27); GLOW = (20, 100, 74)
GOLD = (232, 181, 77); GOLD_L = (246, 210, 122); CREAM = (255, 249, 238)
WHITE = (255, 255, 255); INK = (8, 42, 32); ORANGE = (238, 123, 45)

def clamp01(x): return max(0.0, min(1.0, x))
def lerp(a, b, t): return a + (b - a) * t
def ease_out(t):
    t = clamp01(t); return 1 - (1 - t) ** 3
def ease_back(t):
    t = clamp01(t); c = 1.70158
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
def ease_io(t):
    t = clamp01(t); return t * t * (3 - 2 * t)

# --- photos carrées -----------------------------------------------------------
def load_photo(name):
    im = Image.open(PROD + name).convert('RGB')
    s = min(im.size); x = (im.width - s) // 2; y = (im.height - s) // 2
    return im.crop((x, y, x + s, y + s)).resize((640, 640), Image.LANCZOS)

PHOTOS = {k: load_photo(v) for k, v in {
    'moto': 'moto-apsonic-125-30.jpg',
    'tv': 'smart-google-tv-58-4k-stt-5880k.jpg',
    'montre': 'montre-casio-edifice-saphir-acier.jpg',
    'frigo': 'smart-frigo-combine-2-portes-led-gris.jpg',
    'sneakers': 'chaussures-nike-air-max-95-1.jpg',
    'cuir': 'big-shoes-cuir-noir-01.jpg',
}.items()}

def rounded_mask(size, r):
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], r, fill=255)
    return m

def make_card(photo, size, shine_x=-10):
    """Carte photo : bordure blanche, coins arrondis, reflet diagonal animé."""
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle([0, 0, size - 1, size - 1], int(size * 0.07), fill=(255, 255, 255, 255))
    inner = max(8, int(size * 0.035)); r = int(size * 0.055)
    ph = photo.resize((size - 2 * inner, size - 2 * inner), Image.LANCZOS)
    mask = rounded_mask(size - 2 * inner, r)
    layer.paste(ph, (inner, inner), mask)
    # reflet qui traverse la carte
    if 0 <= shine_x <= 1:
        sh = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        cx = shine_x * size * 1.6 - size * 0.3; wdt = size * 0.28
        sd.polygon([(cx, size), (cx + wdt, 0), (cx + wdt * 1.7, 0), (cx + wdt * 0.7, size)], fill=(255, 255, 255, 70))
        full = rounded_mask(size, int(size * 0.07))
        sh = Image.composite(sh, Image.new('RGBA', (size, size), (0, 0, 0, 0)), full)
        layer.alpha_composite(sh)
    return layer

def paste_card(base, photo, cx, cy, w, angle, t, enter=1.0, squash=1.0, bob_amp=7, phase=0.0):
    """Carte inclinée façon 3D : ombre douce, inclinaison, flottement, entrée élastique."""
    sc = ease_back(enter)
    size = max(24, int(w * sc))
    shine = ((t * 0.35 + phase) % 1.0)
    card = make_card(photo, size, shine_x=shine if enter >= 1 else -10)
    rot = card.rotate(angle, expand=True, resample=Image.BICUBIC)
    if squash < 0.999:
        rot = rot.resize((max(8, int(rot.width * squash)), rot.height), Image.BICUBIC)
    bob = math.sin(t * 1.7 + phase * 6.28) * bob_amp * clamp01(enter)
    # ombre
    sil = Image.new('RGBA', rot.size, (0, 0, 0, 0))
    sil.paste(Image.new('RGBA', rot.size, (0, 0, 0, 120)), (0, 0), rot.split()[3])
    sil = sil.filter(ImageFilter.GaussianBlur(10))
    base.paste(sil, (int(cx - rot.width / 2), int(cy - rot.height / 2 + size * 0.045 + bob)), sil)
    base.paste(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2 + bob)), rot)

# --- fond ---------------------------------------------------------------------
def make_bg():
    strip = Image.new('RGB', (1, H))
    px = strip.load()
    for y in range(H):
        tt = y / H
        px[0, y] = tuple(int(lerp(TOP[i], BOT[i], tt)) for i in range(3))
    bg = strip.resize((W, H))
    # halo central
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W // 2 - 420, 240, W // 2 + 420, 1080], fill=GLOW + (70,))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    base = bg.convert('RGBA'); base.alpha_composite(glow)
    return base

BG = make_bg()
random.seed(7)
PARTICLES = [(random.uniform(0, W), random.uniform(0, H), random.uniform(1.5, 4.2),
              random.uniform(9, 26), random.uniform(0, 6.28)) for _ in range(80)]

def draw_particles(im, t):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for (x, y, r, sp, ph) in PARTICLES:
        yy = (y - t * sp) % H
        a = int(90 + 70 * math.sin(t * 1.3 + ph))
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=GOLD_L + (max(20, min(170, a)),))
    im.alpha_composite(ov)

def light_sweep(im, lt):
    """Traînée lumineuse diagonale au début de chaque scène."""
    if lt > 0.55: return
    p = ease_io(lt / 0.55)
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    cx = lerp(-260, W + 260, p)
    d.polygon([(cx - 90, 0), (cx + 90, 0), (cx - 160, H), (cx - 340, H)], fill=(255, 240, 200, int(85 * (1 - p))))
    ov = ov.filter(ImageFilter.GaussianBlur(6))
    im.alpha_composite(ov)

# --- textes -------------------------------------------------------------------
def wrap(d, text, fnt, maxw):
    lines, cur = [], ''
    for w_ in text.split():
        trial = (cur + ' ' + w_).strip()
        if d.textlength(trial, font=fnt) <= maxw or not cur:
            cur = trial
        else:
            lines.append(cur); cur = w_
    if cur: lines.append(cur)
    return lines

def center_text(d, cx, y, text, fnt, fill, maxw=W - 90, spacing=1.18, shadow=True):
    lines = wrap(d, text, fnt, maxw)
    lh = int(fnt.size * spacing)
    for i, ln in enumerate(lines):
        yy = y + i * lh
        if shadow:
            d.text((cx, yy + 3), ln, font=fnt, fill=(0, 0, 0, 110), anchor='ma')
        d.text((cx, yy), ln, font=fnt, fill=fill, anchor='ma')
    return y + len(lines) * lh

def chip(d, cx, cy, text, fnt, bg, fg, pad_x=26, pad_y=13):
    while fnt.size > 20 and d.textlength(text, font=fnt) + pad_x * 2 > 676:
        fnt = font(fnt.size - 2)
    tw = d.textlength(text, font=fnt)
    w = tw + pad_x * 2; h = fnt.size + pad_y * 2
    d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], h / 2, fill=bg)
    d.text((cx, cy - h / 2 + pad_y - 2), text, font=fnt, fill=fg, anchor='ma')
    return w, h

def subtitle_pill(im, text, lt):
    p = ease_out(lt / 0.5)
    if p <= 0: return
    d = ImageDraw.Draw(im)
    fnt = font(28)
    lines = wrap(d, text, fnt, 600)
    lh = int(28 * 1.25); h = lh * len(lines) + 30
    y2 = H - 52; y1 = y2 - h + (1 - p) * 26
    w = max(d.textlength(ln, font=fnt) for ln in lines) + 56
    x1, x2 = W / 2 - w / 2, W / 2 + w / 2
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    od.rounded_rectangle([x1, y1, x2, y2], 24, fill=(4, 30, 22, int(215 * p)))
    od.rounded_rectangle([x1, y1, x2, y2], 24, outline=GOLD + (int(150 * p),), width=2)
    im.alpha_composite(ov)
    d = ImageDraw.Draw(im)
    for i, ln in enumerate(lines):
        d.text((W / 2, y1 + 15 + i * lh), ln, font=fnt, fill=CREAM, anchor='ma')

def header_brand(im):
    d = ImageDraw.Draw(im)
    fnt = font(30)
    txt = 'PÈRÔKADÔ'
    tw = d.textlength(txt, font=fnt); w = tw + 52; h = 52
    x1, x2, y1 = W / 2 - w / 2, W / 2 + w / 2, 30
    d.rounded_rectangle([x1, y1, x2, y1 + h], h / 2, fill=(4, 30, 22, 150), outline=GOLD + (140,), width=2)
    d.text((W / 2, y1 + 11), txt, font=fnt, fill=GOLD_L, anchor='ma')

def logo_word(im, cx, cy, t, size=96, stagger=0.11):
    word = 'PÈRÔKADÔ'
    d = ImageDraw.Draw(im)
    fnt = font(size)
    widths = [d.textlength(ch, font=fnt) for ch in word]
    total = sum(widths); x = cx - total / 2
    for i, ch in enumerate(word):
        p = ease_back((t - i * stagger) / 0.45)
        if p <= 0: x += widths[i]; continue
        bob = math.sin(t * 2 + i * 0.7) * 4 * clamp01(p)
        d.text((x + widths[i] / 2, cy + bob - (1 - clamp01(p)) * 60), ch,
               font=font(max(8, int(size * p))), fill=GOLD if i % 2 else WHITE, anchor='mm')
        x += widths[i]

def progress(im, t):
    d = ImageDraw.Draw(im)
    d.rectangle([0, H - 12, W, H], fill=(4, 30, 22, 180))
    d.rectangle([0, H - 12, W * clamp01(t / TOTAL), H], fill=GOLD)

def make_qr(px=240):
    try:
        import qrcode
        qr = qrcode.make('https://perokado.com')
        return qr.resize((px, px), Image.NEAREST).convert('RGBA')
    except Exception:
        return None

QR = make_qr()

# --- voyants de vérification / icônes -----------------------------------------
def check_circle(d, cx, cy, r, p):
    if p <= 0: return
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GOLD)
    pts = [(cx - r * 0.55, cy + r * 0.05), (cx - r * 0.15, cy + r * 0.45), (cx + r * 0.6, cy - r * 0.4)]
    seg = int(2 * p)
    for i in range(seg):
        d.line([pts[i], pts[min(i + 1, 2)]], fill=INK, width=max(3, int(r * 0.28)))

def shield(d, cx, cy, s, p):
    if p <= 0: return
    pts = [(cx, cy - s), (cx + s * 0.8, cy - s * 0.55), (cx + s * 0.8, cy + s * 0.25),
           (cx, cy + s), (cx - s * 0.8, cy + s * 0.25), (cx - s * 0.8, cy - s * 0.55)]
    d.polygon(pts, fill=GOLD)
    check_circle(d, cx, cy, s * 0.42, min(1, p * 1.4))

def phone_layer(photo, w=350, h=640, btn='Payer'):
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    d.rounded_rectangle([2, 2, w - 3, h - 3], 44, fill=(255, 255, 255, 255), outline=(20, 40, 32, 255), width=5)
    d.rounded_rectangle([64, 14, w - 64, 26], 6, fill=(30, 52, 44, 255))  # encoche
    inner = 22
    ph = photo.resize((w - 2 * inner, int((w - 2 * inner) * 0.92)), Image.LANCZOS)
    mask = rounded_mask(w - 2 * inner, 24)
    # masque rectangulaire (la photo est rectangulaire ici)
    m2 = Image.new('L', ph.size, 0); ImageDraw.Draw(m2).rounded_rectangle([0, 0, ph.width - 1, ph.height - 1], 24, fill=255)
    layer.paste(ph, (inner, 52), m2)
    y = 52 + ph.height + 26
    for bw in (0.72, 0.5):
        d.rounded_rectangle([inner + 8, y, inner + 8 + (w - 2 * inner - 16) * bw, y + 20], 10, fill=(226, 232, 226, 255))
        y += 36
    d.rounded_rectangle([inner + 8, y + 6, w - inner - 8, y + 66], 18, fill=GOLD)
    d.text((w / 2, y + 22), btn, font=font(34), fill=INK, anchor='ma')
    return layer

def paste_layer_rot(base, layer, cx, cy, angle, t, enter=1.0, phase=0.0):
    p = ease_back(enter)
    nw, nh = max(10, int(layer.width * p)), max(10, int(layer.height * p))
    lay = layer.resize((nw, nh), Image.BICUBIC) if p < 0.999 else layer
    rot = lay.rotate(angle, expand=True, resample=Image.BICUBIC)
    bob = math.sin(t * 1.7 + phase * 6.28) * 7 * clamp01(enter)
    sil = Image.new('RGBA', rot.size, (0, 0, 0, 0))
    sil.paste(Image.new('RGBA', rot.size, (0, 0, 0, 115)), (0, 0), rot.split()[3])
    sil = sil.filter(ImageFilter.GaussianBlur(10))
    base.paste(sil, (int(cx - rot.width / 2), int(cy - rot.height / 2 + nh * 0.04 + bob)), sil)
    base.paste(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2 + bob)), rot)

def box_layer(t):
    w, h = 330, 290
    layer = Image.new('RGBA', (w, h + 70), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    x1, y1, x2, y2 = 15, 95, w - 15, h - 10
    # côtés
    d.polygon([(x1, y1), (x1 + 60, y1 - 62), (x2 - 60, y1 - 62), (x2, y1)], fill=(214, 154, 92, 255))
    d.polygon([(x2, y1), (x2 - 60, y1 - 62), (x2 - 60, y2 - 62), (x2, y2)], fill=(172, 114, 62, 255))
    d.rectangle([x1, y1, x2, y2], fill=(196, 132, 74, 255))
    d.rectangle([x1, y1, x2, y1 + 34], fill=(178, 118, 64, 255))
    d.line([(w / 2, y1 - 62), (w / 2, y2)], fill=(140, 90, 46, 255), width=6)
    # étiquette QR
    ex, ey, es = w - 150, y1 + 105, 108
    d.rounded_rectangle([ex - 12, ey - 12, ex + es + 12, ey + es + 12], 14, fill=WHITE)
    if QR: layer.paste(QR.resize((es, es), Image.NEAREST), (ex, ey), QR.resize((es, es), Image.NEAREST))
    # ligne de scan animée
    sy = ey + int((0.5 + 0.5 * math.sin(t * 2.4)) * es)
    d.rectangle([ex - 4, sy - 3, ex + es + 4, sy + 3], fill=(214, 40, 40, 255))
    d.text((x1 + 24, y1 + 52), 'COLIS', font=font(30), fill=(90, 54, 22, 255), anchor='la')
    return layer

def fan_cards(im, lt, t, photos, cy=880, stagger=0.35):
    pos = [(150, cy + 30, 235, 7), (360, cy - 25, 285, 0), (570, cy + 30, 235, -7)]
    for i, (cx, cyy, w, ang) in enumerate(pos):
        paste_card(im, PHOTOS[photos[i]], cx, cyy, w, ang, t, enter=(lt - i * stagger) / 0.6, phase=i * 0.37)

# =============================================================================
# VIDÉO A — ACHETEURS
# =============================================================================
def sceneA0(im, lt, t):  # intro (0 → 3.74)
    logo_word(im, W / 2, 330, lt, 92)
    d = ImageDraw.Draw(im)
    p = ease_out((lt - 0.5) / 0.5)
    if p > 0:
        _tag = 'L A   B O U T I Q U E   E N   L I G N E   D E   D A L O A'
        d.text((W / 2, 420 + (1 - p) * 30), _tag, font=fitfont(_tag, 30, 660), fill=GOLD_L, anchor='ma')
    fan_cards(im, lt, t, ['tv', 'moto', 'montre'])
    subtitle_pill(im, 'Vos achats en ligne, en toute confiance', lt)

def sceneA1(im, lt, t):  # choix (3.74 → 10.73)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 130 + (1 - p) * 36), '498 articles', font=font(88), fill=GOLD, anchor='ma')
    d.text((W / 2, 232 + (1 - p) * 36), '13 rayons à explorer', font=font(46), fill=WHITE, anchor='ma')
    seq = ['moto', 'tv', 'montre', 'frigo']
    cyc = 2.35
    idx = int(lt / cyc) % len(seq)
    frac = (lt % cyc) / cyc
    squash = 0.25 + 0.75 * abs(math.cos(frac * math.pi))
    paste_card(im, PHOTOS[seq[idx]], W / 2, 585, 410, math.sin(lt * 1.1) * 3, t,
               enter=1.0 if lt > 0.7 else lt / 0.7, squash=squash, phase=0.1)
    paste_card(im, PHOTOS['sneakers'], 118, 830, 180, 8, t, enter=(lt - 0.5) / 0.6, phase=0.5)
    paste_card(im, PHOTOS['cuir'], 602, 830, 180, -8, t, enter=(lt - 0.7) / 0.6, phase=0.8)
    for i, (lab, col, fg) in enumerate([('Motos', GOLD, INK), ('Frigos & TV', WHITE, INK),
                                        ('Mode', ORANGE, WHITE), ('Chaussures', (16, 90, 64), WHITE)]):
        chip(d, 185 if i % 2 == 0 else 535, 982 if i < 2 else 1048, lab, font(27), col, fg)
    subtitle_pill(im, 'Motos · Électroménager · Mode · Chaussures', lt)

def sceneA2(im, lt, t):  # panier + paiement (10.73 → 17.30)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 128 + (1 - p) * 36), 'Sans créer de compte', font=fitfont('Sans créer de compte', 56), fill=WHITE, anchor='ma')
    d.text((W / 2, 198 + (1 - p) * 36), 'Payez en Mobile Money', font=font(48), fill=GOLD, anchor='ma')
    shield(d, 632, 322, 32, ease_back((lt - 0.35) / 0.4))
    paste_layer_rot(im, phone_layer(PHOTOS['montre']), 255, 620, -4, t, enter=lt / 0.7, phase=0.2)
    pays = [('Orange Money', ORANGE, WHITE), ('MTN MoMo', (255, 204, 0), INK),
            ('Moov Money', (0, 91, 172), WHITE), ('Djamo', (108, 60, 233), WHITE)]
    for i, (lab, col, fg) in enumerate(pays):
        yy = 520 + i * 108
        chip(d, 565, yy, lab, font(30), col, fg, pad_x=20)
    subtitle_pill(im, 'Ajoutez au panier, puis payez en toute sécurité', lt)

def sceneA3(im, lt, t):  # livraison (17.30 → 22.51)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 130 + (1 - p) * 36), 'Livré chez vous', font=font(62), fill=WHITE, anchor='ma')
    d.text((W / 2, 208 + (1 - p) * 36), 'dès 1 000 F à Daloa', font=font(52), fill=GOLD, anchor='ma')
    paste_card(im, PHOTOS['frigo'], 205, 590, 330, 5, t, enter=lt / 0.7, phase=0.3)
    paste_layer_rot(im, box_layer(t), 520, 640, 3, t, enter=(lt - 0.4) / 0.65, phase=0.65)
    chip(d, 200, 985, 'Dès 1 000 F à Daloa', font(28), GOLD, INK)
    chip(d, 520, 985, 'Suivi QR 24/7', font(28), WHITE, INK)
    subtitle_pill(im, 'Suivi de colis par code QR, jour et nuit', lt)

def sceneA4(im, lt, t):  # promesses + CTA (22.51 → 30)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    if lt < 5.1:
        d.text((W / 2, 200 + (1 - p) * 36), 'Paiement sécurisé', font=font(58), fill=WHITE, anchor='ma')
        d.text((W / 2, 278 + (1 - p) * 36), 'Livraison rapide', font=font(58), fill=GOLD, anchor='ma')
        fan_cards(im, lt, t, ['montre', 'tv', 'sneakers'], cy=800)
        subtitle_pill(im, 'Des centaines d’articles, livrés vite et bien', lt)
    else:
        q = lt - 5.1
        logo_word(im, W / 2, 330, q, 84)
        pp = ease_back(q / 0.6)
        if pp > 0:
            fnt = font(int(52 * max(0.2, pp)))
            txt = 'Commandez dès maintenant'
            tw = d.textlength(txt, font=font(52)) * max(0.2, pp)
            chip(d, W / 2, 560, txt, font(52), WHITE, INK, pad_x=34, pad_y=18)
        chip(d, W / 2, 700, 'perokado.com', font(58), GOLD, INK, pad_x=44, pad_y=22)
        fan_cards(im, q - 1.1, t, ['moto', 'frigo', 'sneakers'], cy=985, stagger=0.22)
        subtitle_pill(im, 'La boutique en ligne de Daloa', lt)

# =============================================================================
# VIDÉO B — VENDEURS
# =============================================================================
def sceneB0(im, lt, t):  # intro (0 → 4.76)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 170 + (1 - p) * 36), 'Commerçants de Daloa', font=fitfont('Commerçants de Daloa', 62), fill=WHITE, anchor='ma')
    d.text((W / 2, 252 + (1 - p) * 36), 'Vendez en ligne !', font=fitfont('Vendez en ligne !', 70), fill=GOLD, anchor='ma')
    fan_cards(im, lt, t, ['montre', 'sneakers', 'frigo'])
    subtitle_pill(im, 'Touchez des milliers de clients, partout', lt)

def sceneB1(im, lt, t):  # boutique (4.76 → 14.11)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 128 + (1 - p) * 36), 'Ouvrez votre boutique', font=fitfont('Ouvrez votre boutique', 56), fill=WHITE, anchor='ma')
    d.text((W / 2, 196 + (1 - p) * 36), 'en quelques minutes', font=font(48), fill=GOLD, anchor='ma')
    paste_layer_rot(im, phone_layer(PHOTOS['sneakers'], btn='Ma boutique'), 240, 625, -4, t, enter=lt / 0.7, phase=0.2)
    thumbs = ['moto', 'tv', 'montre', 'frigo']
    for i, ph in enumerate(thumbs):
        act = int(lt / 1.6) % 4 == i
        paste_card(im, PHOTOS[ph], 500 + (i % 2) * 150 - 40, 520 + (i // 2) * 175, 135 if act else 120,
                   -5 if i % 2 else 5, t, enter=(lt - 0.3 - i * 0.18) / 0.55, phase=i * 0.3, bob_amp=4)
    d.text((555, 395), 'Vos photos', font=font(30), fill=CREAM, anchor='ma')
    c1 = ease_back((lt - 0.8) / 0.45); c2 = ease_back((lt - 1.4) / 0.45)
    if c1 > 0:
        d.ellipse([118, 983, 168, 1033], fill=GOLD)
        d.text((143, 996), '1', font=font(34), fill=INK, anchor='ma')
        d.text((185, 994), 'Créez votre boutique', font=font(31), fill=WHITE, anchor='la')
    if c2 > 0:
        d.ellipse([118, 1048, 168, 1098], fill=GOLD)
        d.text((143, 1061), '2', font=font(34), fill=INK, anchor='ma')
        d.text((185, 1059), 'Ajoutez vos produits', font=font(31), fill=WHITE, anchor='la')
    subtitle_pill(im, 'Vos produits, vos photos, votre boutique', lt)

def sceneB2(im, lt, t):  # prix & commission (14.11 → 20.85)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 130 + (1 - p) * 36), 'Vous fixez vos prix', font=font(60), fill=WHITE, anchor='ma')
    paste_card(im, PHOTOS['montre'], 300, 620, 380, -4, t, enter=lt / 0.7, phase=0.15)
    # bulle explicative
    q = ease_back((lt - 0.55) / 0.5)
    if q > 0:
        bx, by = 480, 400
        d.polygon([(bx - 90, by + 78), (bx - 30, by + 78), (bx - 105, by + 150)], fill=WHITE)
        d.rounded_rectangle([bx - 198, by - 80, bx + 198, by + 82], 36, fill=WHITE)
        d.text((bx, by - 52), '10 % seulement !', font=font(37), fill=INK, anchor='ma')
        d.text((bx, by + 4), 'ajoutée au prix du client', font=font(25, bold=False), fill=(60, 80, 70), anchor='ma')
    chip(d, W / 2, 968, 'Vos gains intacts', font(29), GOLD, INK)
    chip(d, W / 2, 1036, 'Commission ajoutée au prix', font(26), WHITE, INK, pad_x=18)
    subtitle_pill(im, 'La commission est ajoutée au prix : vos gains restent intacts', lt)

def sceneB3(im, lt, t):  # gestion (20.85 → 25.37)
    header_brand(im)
    d = ImageDraw.Draw(im)
    p = ease_out(lt / 0.55)
    d.text((W / 2, 128 + (1 - p) * 36), 'Concentrez-vous', font=font(58), fill=WHITE, anchor='ma')
    d.text((W / 2, 202 + (1 - p) * 36), 'sur vos produits', font=font(58), fill=GOLD, anchor='ma')
    # carte checklist
    cw, ch = 520, 430
    x1, y1 = W / 2 - cw / 2 - 60, 330
    pp = ease_back(lt / 0.6)
    if pp > 0:
        d.rounded_rectangle([x1, y1, x1 + int(cw * pp), y1 + ch], 36, fill=WHITE)
        items = ['Paiement sécurisé géré', 'Livraison organisée', 'Suivi des colis par QR']
        for i, it in enumerate(items):
            lp = clamp01((lt - 0.7 - i * 0.55) / 0.45)
            if lp <= 0: continue
            check_circle(d, x1 + 62, y1 + 95 + i * 130, 30, ease_back(lp))
            d.text((x1 + 115, y1 + 72 + i * 130), it, font=fitfont(it, 33, 378), fill=INK, anchor='la')
    paste_card(im, PHOTOS['moto'], 598, 880, 185, 7, t, enter=(lt - 1.2) / 0.6, phase=0.55)
    subtitle_pill(im, 'Pèrôkadô s’occupe de tout le reste', lt)

def sceneB4(im, lt, t):  # CTA (25.37 → 30)
    header_brand(im)
    d = ImageDraw.Draw(im)
    q = lt
    logo_word(im, W / 2, 340, q, 84)
    pp = ease_back((q - 0.6) / 0.55)
    if pp > 0:
        chip(d, W / 2, 570, 'Ouvrez votre boutique vendeur', font(44), WHITE, INK, pad_x=34, pad_y=18)
    chip(d, W / 2, 712, 'perokado.com', font(58), GOLD, INK, pad_x=44, pad_y=22)
    fan_cards(im, lt - 0.8, t, ['cuir', 'tv', 'montre'], cy=972, stagger=0.22)
    subtitle_pill(im, 'Vendez plus, vendez partout', lt)

VIDEOS = {
    'acheteurs': ([0, 3.74, 10.73, 17.30, 22.51, 30.0],
                  [sceneA0, sceneA1, sceneA2, sceneA3, sceneA4], '/tmp/pub-acheteurs.mp3'),
    'vendeurs': ([0, 4.76, 14.11, 20.85, 25.37, 30.0],
                 [sceneB0, sceneB1, sceneB2, sceneB3, sceneB4], '/tmp/pub-vendeurs.mp3'),
}

def render_frame(which, t):
    bounds, scenes, _ = VIDEOS[which]
    im = BG.copy()
    draw_particles(im, t)
    idx = 0
    for i in range(len(scenes)):
        if bounds[i] <= t < bounds[i + 1]: idx = i
    lt = t - bounds[idx]
    scenes[idx](im, lt, t)
    light_sweep(im, lt)
    progress(im, t)
    return im.convert('RGB')

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'render'
    if mode == 'preview':
        which, times = sys.argv[2], [float(x) for x in sys.argv[3].split(',')]
        for tt in times:
            fr = render_frame(which, tt)
            out = f'/tmp/pub-{which}-{tt:.1f}.jpg'
            fr.save(out, quality=88)
            print(out)
        return
    which = sys.argv[2]
    out_mp4 = sys.argv[3]
    _, _, audio = VIDEOS[which]
    tempo = {  # durée native mesurée -> tempo pour retomber sur 30,0 s
        'acheteurs': 35.19 / 30.0,
        'vendeurs': 30.71 / 30.0,
    }[which]
    af = f'loudnorm=I=-16:TP=-1.5:LRA=11,atempo={tempo:.4f},aresample=48000,atrim=0:30'
    cmd = [FF, '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', 'pipe:0', '-i', audio,
           '-map', '0:v', '-map', '1:a', '-vf', 'format=yuv420p',
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-r', str(FPS),
           '-c:a', 'aac', '-b:a', '128k', '-af', af, '-movflags', '+faststart',
           '-frames:v', str(int(TOTAL * FPS)), out_mp4]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for f in range(int(TOTAL * FPS)):
        frame = render_frame(which, f / FPS)
        proc.stdin.write(frame.tobytes())
    proc.stdin.close(); proc.wait()
    print('OK', out_mp4, 'rc=', proc.returncode)

if __name__ == '__main__':
    main()
