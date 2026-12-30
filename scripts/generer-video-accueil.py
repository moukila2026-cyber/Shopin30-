# =============================================================================
# PEROKADO - Generation de la video d'accueil "Comment acheter et vendre"
# (motion design HD 1920x1080, bulles explicatives, particules, balayage
# lumineux entre scenes, voix off continue en une seule prise).
#
# Pipeline :
#  1. La voix off est generee en une seule fois (outil vocal Arena, voix
#     selectionnee par l'exploitant) : narration-continue.mp3. AUCUN
#     collage de clips : les coupures et ecarts de volume entre clips
#     separes etaient la cause du probleme de son de la version precedente.
#  2. Les frontieres de scenes sont recalées sur les silences reels de la
#     piste (proportionnel aux caracteres, ajuste au silence le plus proche).
#  3. Rendu Pillow (scenes animees par sprites : titres, etapes, icones,
#     bulles) + imageio-ffmpeg ; audio normalise (loudnorm) et re-
#     echantillonne a 48 kHz pour compatibilite mobile maximale.
#
# Prerequis : Python 3.11+, pip install pillow numpy imageio imageio-ffmpeg
# Usage : python3 scripts/generer-video-accueil.py [preview|full]
# Sortie : public/videos/comment-ca-marche.mp4 + affiche.
# =============================================================================
import os, subprocess, sys, wave, math, random, re
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg

ROOT = '/home/user/Shopin30-'
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
NARR = os.environ.get('VIDEO_NARRATION_MP3', f'{ROOT}/video-src/narration-continue.mp3')
W, H = 1920, 1080
FPS = 24
FADE = 0.45
FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
CREAM = (244, 239, 225); GOLD = (232, 189, 105); MUTED = (196, 187, 165)
WHITE = (255, 255, 255); DARKTXT = (30, 25, 10); INK = (32, 29, 21); SUBINK = (102, 95, 76)

def F(size, bold=True):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)

def clamp(v, a, b):
    return max(a, min(b, v))

def ease_out(p): return 1 - (1 - p) ** 3
def ease_back(p):
    c = 1.70158
    return 1 + (c + 1) * ((p - 1) ** 3) + c * ((p - 1) ** 2)

# ---------------- arrière-plan et particules ----------------
def make_background():
    t = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    top = np.array((37, 40, 34), dtype=np.float32)
    bot = np.array((16, 18, 13), dtype=np.float32)
    arr = top[None, None, :] * (1 - t) + bot[None, None, :] * t
    arr = np.repeat(arr, W, axis=1).astype(np.uint8)
    img = Image.fromarray(arr, 'RGB').convert('RGBA')
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W - 640, -320, W + 260, 520], fill=(232, 189, 105, 70))
    gd.ellipse([-420, H - 320, 340, H + 340], fill=(169, 78, 53, 46))
    gd.ellipse([W // 3, H - 420, W // 3 + 520, H + 120], fill=(232, 189, 105, 30))
    glow = glow.filter(ImageFilter.GaussianBlur(110))
    img.alpha_composite(glow)
    return img

BG = make_background()

_rnd = random.Random(20261230)
PARTICLES = [
    (_rnd.uniform(0, W), _rnd.uniform(0, H), _rnd.uniform(1.6, 4.2),
     _rnd.uniform(10, 30), _rnd.uniform(0, 6.28), _rnd.randint(45, 120))
    for _ in range(55)
]

def particles_at(t):
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for (x0, y0, r, vy, phase, alpha) in PARTICLES:
        x = (x0 + math.sin(t * 0.5 + phase) * 26) % W
        y = (y0 - t * vy) % (H + 30) - 15
        a = int(alpha * (0.65 + 0.35 * math.sin(t * 1.3 + phase)))
        d.ellipse([x - r, y - r, x + r, y + r], fill=(232, 189, 105, max(0, a)))
        if r > 3.2:
            d.ellipse([x - r * 2.6, y - r * 2.6, x + r * 2.6, y + r * 2.6], fill=(232, 189, 105, max(0, a // 5)))
    return ov

# Balayage lumineux (transition)
def make_sweep():
    grad = np.tile(np.linspace(0, 1, 480, dtype=np.float32), (H + 400, 1))
    alpha = (np.sin(grad * np.pi) ** 2 * 150).astype(np.uint8)
    arr = np.zeros((H + 400, 480, 4), dtype=np.uint8)
    arr[..., 0] = 255; arr[..., 1] = 246; arr[..., 2] = 220; arr[..., 3] = alpha
    tile = Image.fromarray(arr, 'RGBA').rotate(-18, expand=False)
    return tile
SWEEP = make_sweep()

# ---------------- icônes vectorielles simples ----------------
def draw_icon(d, kind, cx, cy, s, col):
    lw = max(5, int(s * 0.085))
    if kind == 'search':
        r = s * 0.30
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=lw)
        d.line([cx + r * 0.72, cy + r * 0.72, cx + r * 1.5, cy + r * 1.5], fill=col, width=lw)
    elif kind == 'cart':
        d.polygon([(cx - s*0.42, cy - s*0.30), (cx + s*0.42, cy - s*0.30),
                   (cx + s*0.34, cy + s*0.18), (cx - s*0.30, cy + s*0.18)], outline=col, width=lw)
        d.line([cx - s*0.42, cy - s*0.30, cx - s*0.52, cy - s*0.42], fill=col, width=lw)
        for wx in (-0.22, 0.24):
            d.ellipse([cx + s*wx - s*0.07, cy + s*0.26, cx + s*wx + s*0.07, cy + s*0.40], outline=col, width=lw)
    elif kind == 'phone':
        w, h = s * 0.52, s * 0.95
        d.rounded_rectangle([cx - w/2, cy - h/2, cx + w/2, cy + h/2], radius=s*0.10, outline=col, width=lw)
        d.line([cx - s*0.10, cy + h*0.30, cx + s*0.10, cy + h*0.30], fill=col, width=lw)
    elif kind == 'qr':
        rnd = random.Random(42)
        cell = s / 7
        d.rounded_rectangle([cx - s/2, cy - s/2, cx + s/2, cy + s/2], radius=s*0.08, outline=col, width=lw)
        def finder(x, y):
            d.rectangle([x, y, x + cell*1.6, y + cell*1.6], outline=col, width=max(3, int(cell*0.32)))
            d.rectangle([x + cell*0.45, y + cell*0.45, x + cell*1.15, y + cell*1.15], fill=col)
        finder(cx - s/2 + cell*0.5, cy - s/2 + cell*0.5)
        finder(cx + s/2 - cell*2.1, cy - s/2 + cell*0.5)
        finder(cx - s/2 + cell*0.5, cy + s/2 - cell*2.1)
        for gx in range(4, 7):
            for gy in range(1, 7):
                if rnd.random() < 0.45:
                    d.rectangle([cx - s/2 + cell*gx, cy - s/2 + cell*gy,
                                 cx - s/2 + cell*(gx+0.8), cy - s/2 + cell*(gy+0.8)], fill=col)
    elif kind == 'store':
        aw = s * 0.46; ay = cy - s * 0.30
        d.line([cx - aw, ay, cx + aw, ay], fill=col, width=lw)
        for i in range(5):
            x0 = cx - aw + i * (2 * aw / 5)
            d.pieslice([x0, ay, x0 + 2*aw/5, ay + 2*aw/5], start=0, end=180, outline=col, width=lw)
        d.rectangle([cx - aw*0.82, ay + aw*0.40, cx + aw*0.82, cy + s*0.38], outline=col, width=lw)
        d.rectangle([cx - s*0.13, cy + s*0.10, cx + s*0.13, cy + s*0.38], outline=col, width=lw)
    elif kind == 'tag':
        pts = [(cx - s*0.34, cy - s*0.34), (cx + s*0.10, cy - s*0.34), (cx + s*0.38, cy - s*0.06),
               (cx - s*0.06, cy + s*0.38), (cx - s*0.34, cy + s*0.10)]
        d.polygon(pts, outline=col, width=lw)
        d.ellipse([cx - s*0.22, cy - s*0.22, cx - s*0.08, cy - s*0.08], outline=col, width=lw)
    elif kind == 'truck':
        d.rectangle([cx - s*0.46, cy - s*0.30, cx + s*0.08, cy + s*0.16], outline=col, width=lw)
        cab = [(cx + s*0.08, cy - s*0.10), (cx + s*0.34, cy - s*0.10), (cx + s*0.46, cy + s*0.16), (cx + s*0.08, cy + s*0.16)]
        d.line(cab + [cab[0]], fill=col, width=lw, joint='curve')
        for wx in (-0.28, 0.28):
            d.ellipse([cx + s*wx - s*0.09, cy + s*0.12, cx + s*wx + s*0.09, cy + s*0.30], outline=col, width=lw)
    elif kind == 'banknote':
        w, h = s * 0.92, s * 0.56
        d.rounded_rectangle([cx - w/2, cy - h/2, cx + w/2, cy + h/2], radius=s*0.06, outline=col, width=lw)
        d.ellipse([cx - s*0.13, cy - s*0.13, cx + s*0.13, cy + s*0.13], outline=col, width=lw)
    elif kind == 'shield':
        pts = [(cx, cy - s*0.44), (cx + s*0.36, cy - s*0.28), (cx + s*0.36, cy + s*0.08),
               (cx, cy + s*0.44), (cx - s*0.36, cy + s*0.08), (cx - s*0.36, cy - s*0.28)]
        d.polygon(pts, outline=col, width=lw)
        d.line([cx - s*0.16, cy, cx - s*0.02, cy + s*0.14, cx + s*0.18, cy - s*0.14], fill=col, width=lw, joint='curve')
    elif kind == 'timer':
        d.ellipse([cx - s*0.36, cy - s*0.32, cx + s*0.36, cy + s*0.40], outline=col, width=lw)
        d.line([cx, cy + s*0.04, cx, cy - s*0.16], fill=col, width=lw)
        d.line([cx, cy + s*0.04, cx + s*0.16, cy + s*0.12], fill=col, width=lw)
        d.line([cx - s*0.10, cy - s*0.44, cx + s*0.10, cy - s*0.44], fill=col, width=lw)
    elif kind == 'check':
        d.ellipse([cx - s*0.42, cy - s*0.42, cx + s*0.42, cy + s*0.42], outline=col, width=lw)
        d.line([cx - s*0.20, cy, cx - s*0.03, cy + s*0.18, cx + s*0.22, cy - s*0.18], fill=col, width=lw, joint='curve')

# ---------------- tuiles (sprites) ----------------
def _measure(text, font):
    d0 = ImageDraw.Draw(Image.new('RGBA', (10, 10)))
    return d0.textlength(text, font=font)

def tile_text(text, font, fill):
    d0 = ImageDraw.Draw(Image.new('RGBA', (10, 10)))
    bbox = d0.textbbox((0, 0), text, font=font)
    w = int(bbox[2] - bbox[0]) + 16; h = int(bbox[3] - bbox[1]) + 16
    t = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.text((8 - bbox[0], 8 - bbox[1]), text, font=font, fill=fill)
    return t

def tile_pill(text, font, filled=False):
    w = int(_measure(text, font)) + 72; h = 78
    t = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    if filled:
        d.rounded_rectangle([3, 3, w - 3, h - 3], radius=h // 2, fill=GOLD + (255,))
        d.text((w / 2, h / 2 + 3), text, font=font, fill=DARKTXT + (255,), anchor='mm')
    else:
        d.rounded_rectangle([3, 3, w - 3, h - 3], radius=h // 2, outline=GOLD + (255,), width=4)
        d.text((w / 2, h / 2 + 3), text, font=font, fill=GOLD + (255,), anchor='mm')
    return t

def tile_chip(text):
    f = F(40)
    w = int(_measure(text, f)) + 68; h = 86
    t = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.rounded_rectangle([3, 3, w - 3, h - 3], radius=h // 2, outline=GOLD + (255,), width=4)
    d.text((w / 2, h / 2 + 3), text, font=f, fill=CREAM + (255,), anchor='mm')
    return t

def tile_bubble(text, sub=None, tail='left'):
    f1 = F(42); f2 = F(32, False)
    w = int(max(_measure(text, f1), _measure(sub, f2) if sub else 0)) + 84
    h = 128 if sub else 92
    t = Image.new('RGBA', (w + 36, h + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    d.rounded_rectangle([6, 6, w + 6, h + 6], radius=38, fill=CREAM + (255,))
    tx = 70 if tail == 'left' else w - 120
    d.polygon([(tx, h + 2), (tx + 52, h + 2), (tx + 16, h + 36)], fill=CREAM + (255,))
    if sub:
        d.text((w / 2 + 6, h / 2 - 16), text, font=f1, fill=INK + (255,), anchor='mm')
        d.text((w / 2 + 6, h / 2 + 34), sub, font=f2, fill=SUBINK + (255,), anchor='mm')
    else:
        d.text((w / 2 + 6, h / 2 + 10), text, font=f1, fill=INK + (255,), anchor='mm')
    return t

def tile_icon_badge(kind, size=320, ring=True, fill_circle=False):
    t = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    if fill_circle:
        d.ellipse([4, 4, size - 4, size - 4], fill=GOLD + (255,))
        draw_icon(d, kind, size / 2, size / 2, size * 0.55, DARKTXT + (255,))
    elif ring:
        d.ellipse([5, 5, size - 5, size - 5], outline=GOLD + (255,), width=6)
        draw_icon(d, kind, size / 2, size / 2, size * 0.55, CREAM + (255,))
    else:
        draw_icon(d, kind, size / 2, size / 2, size * 0.72, GOLD + (255,))
    return t

def tile_step(num, icon, title, sub=None):
    Wd, Ht = 1360, 196
    t = Image.new('RGBA', (Wd, Ht), (0, 0, 0, 0))
    d = ImageDraw.Draw(t)
    cy = Ht // 2
    if num is not None:
        d.ellipse([10, cy - 47, 104, cy + 47], fill=GOLD + (255,))
        d.text((57, cy + 3), str(num), font=F(54), fill=DARKTXT + (255,), anchor='mm')
        ix = 210
    else:
        ix = 70
    d.ellipse([ix - 54, cy - 54, ix + 54, cy + 54], outline=GOLD + (255,), width=5)
    draw_icon(d, icon, ix, cy, 62, CREAM + (255,))
    tx = ix + 84
    d.text((tx, cy - 36), title, font=F(56), fill=WHITE + (255,), anchor='lm')
    if sub:
        d.text((tx, cy + 36), sub, font=F(37, False), fill=MUTED + (255,), anchor='lm')
    return t

# ---------------- scenes : listes d'éléments ----------------
def el(tile, cx, cy, delay=0.0, anim='fade-up', dur=0.7):
    return {'tile': tile, 'cx': cx, 'cy': cy, 'delay': delay, 'anim': anim, 'dur': dur}

def el_left(tile, x, cy, delay=0.0, anim='fade-up', dur=0.7):
    return el(tile, x + tile.width / 2, cy, delay, anim, dur)

def eyebrow(text, delay=0.1):
    return el_left(tile_pill(text, F(34)), 150, 158, delay, 'pop')

def title_left(text, cy=268, delay=0.3, size=82):
    return el_left(tile_text(text, F(size), CREAM + (255,)), 150, cy, delay, 'fade-up')

def scene1():
    els = []
    # Lettres du logo en cascade
    word = 'PÈRÔKADÔ'
    f = F(190)
    widths = [_measure(ch, f) for ch in word]
    total_w = sum(widths)
    x = (W - total_w) / 2
    for i, (ch, ww) in enumerate(zip(word, widths)):
        tile = tile_text(ch, f, CREAM + (255,))
        els.append(el(tile, x + tile.width / 2, 452, 0.25 + i * 0.11, 'fade-up', 0.55))
        x += ww
    # Barre dorée221
    bar = Image.new('RGBA', (520, 16), (0, 0, 0, 0))
    ImageDraw.Draw(bar).rectangle([0, 0, 520, 16], fill=GOLD + (255,))
    els.append(el(bar, W / 2, 578, 1.15, 'grow-x', 0.7))
    els.append(el(tile_text('La boutique en ligne de Daloa', F(58, False), MUTED + (255,)), W / 2, 662, 1.45, 'fade-up'))
    els.append(el(tile_pill('Acheter • Vendre • Livré chez vous', F(38), filled=True), W / 2, 772, 1.85, 'pop'))
    return els

def scene2():
    els = [eyebrow('POUR ACHETER'), title_left('Parcourez, trouvez, ajoutez')]
    els.append(el_left(tile_step(1, 'search', 'Parcourez les rayons', 'Électroménager, motos, mode…'), 150, 470, 0.7, 'fade-up'))
    els.append(el_left(tile_step(2, 'cart', 'Ajoutez au panier', 'Votre sélection en un clic'), 150, 700, 1.25, 'fade-up'))
    els.append(el(tile_bubble('13 rayons à explorer'), 1580, 470, 1.15, 'pop'))
    return els

def scene3():
    els = [eyebrow('POUR ACHETER')]
    els.append(el(tile_icon_badge('timer', 360), 470, 560, 0.35, 'pop'))
    els.append(el(tile_text('2 minutes', F(190), GOLD + (255,)), 1185, 470, 0.55, 'fade-up'))
    els.append(el(tile_text('pour commander sur Pèrôkadô', F(58), CREAM + (255,)), 1185, 612, 0.85, 'fade-up'))
    els.append(el(tile_bubble('Sans créer de compte', 'Pas de mot de passe à retenir'), 1185, 790, 1.3, 'pop'))
    return els

def scene4():
    els = [eyebrow('POUR ACHETER'), title_left('Payez en toute sécurité'),
           el_left(tile_text('Votre paiement est confirmé en quelques secondes', F(40, False), MUTED + (255,)), 150, 352, 0.5, 'fade-up'),
           el(tile_icon_badge('phone', 340), 470, 640, 0.5, 'pop')]
    chips = [('Orange Money', 430), ('MTN MoMo', 800), ('Moov Money', 1160), ('Djamo', 1490)]
    for i, (label, cx) in enumerate(chips):
        els.append(el(tile_chip(label), cx, 880, 0.85 + i * 0.4, 'pop'))
    els.append(el(tile_bubble('Mobile Money', '100 % sécurisé'), 1320, 540, 1.1, 'pop'))
    return els

def scene5():
    els = [eyebrow('POUR ACHETER'), title_left('Suivez votre colis en direct')]
    els.append(el_left(tile_step(None, 'shield', 'De la préparation', 'Votre commande est préparée avec soin'), 150, 460, 0.7, 'fade-up'))
    els.append(el_left(tile_step(None, 'truck', 'Jusqu’à votre porte', 'Livraison à Daloa dès 1 000 F'), 150, 660, 1.2, 'fade-up'))
    els.append(el(tile_bubble('Scannez le QR Code'), 700, 840, 1.35, 'pop'))
    els.append(el(tile_icon_badge('qr', 430), 1470, 580, 0.8, 'pop'))
    # ligne de scan animée sur le QR
    scan = Image.new('RGBA', (340, 26), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scan)
    for i in range(340):
        a = int(200 * (1 - abs(i - 170) / 170) ** 2)
        sd.line([(i, 2), (i, 24)], fill=GOLD + (a,))
    els.append({'tile': scan, 'cx': 1470, 'cy': 580, 'delay': 1.2, 'anim': 'scan', 'dur': 1.0, 'scan_cy': 580, 'scan_span': 330})
    return els

def scene6():
    els = [eyebrow('POUR VENDRE'), title_left('Commerçants, vendez sur Pèrôkadô')]
    els.append(el_left(tile_step(1, 'store', 'Ouvrez votre boutique vendeur', 'Votre espace commerçant partenaire'), 150, 470, 0.7, 'fade-up'))
    els.append(el_left(tile_step(2, 'tag', 'Publiez vos articles', 'Fixez vos prix en toute liberté'), 150, 700, 1.25, 'fade-up'))
    els.append(el(tile_bubble('Vous gardez la main'), 1580, 700, 1.6, 'pop'))
    return els

def scene7():
    els = [eyebrow('POUR VENDRE'), title_left('Vos gains restent intacts')]
    els.append(el_left(tile_step(3, 'banknote', 'Commission ajoutée au prix', 'Elle ne diminue jamais vos gains'), 150, 470, 0.6, 'fade-up'))
    els.append(el(tile_bubble('10 % seulement', 'ajoutés au prix du vendeur'), 1630, 470, 1.05, 'pop'))
    els.append(el_left(tile_step(4, 'truck', 'On s’occupe des clients', 'Livraison et suivi QR inclus'), 150, 700, 1.35, 'fade-up'))
    els.append(el(tile_bubble('Concentrez-vous', 'sur vos produits'), 1600, 700, 1.8, 'pop'))
    return els

def scene8():
    els = []
    els.append(el(tile_pill('À VOUS DE JOUER', F(34)), W / 2, 215, 0.25, 'pop'))
    f = F(150)
    word = 'PEROKADO.COM'
    widths = [_measure(ch, f) for ch in word]
    total_w = sum(widths)
    x = (W - total_w) / 2
    for i, (ch, ww) in enumerate(zip(word, widths)):
        tile = tile_text(ch, f, GOLD + (255,))
        els.append(el(tile, x + tile.width / 2, 430, 0.45 + i * 0.07, 'fade-up', 0.5))
        x += ww
    els.append(el(tile_text('Le marché de Daloa, livré chez vous', F(60), CREAM + (255,)), W / 2, 575, 1.3, 'fade-up'))
    els.append(el(tile_pill('OUVRIR LA BOUTIQUE', F(42), filled=True), W / 2, 715, 1.6, 'pulse', 0.6))
    els.append(el(tile_text('Livraison dès 1 000 F à Daloa — expédition partout au pays', F(38, False), MUTED + (255,)), W / 2, 828, 1.85, 'fade-up'))
    return els

SCENE_BUILDERS = [scene1, scene2, scene3, scene4, scene5, scene6, scene7, scene8]

SENTENCES = [
    'Bienvenue sur Pèrôkadô, la boutique en ligne de Daloa.',
    'Ici, acheter et vendre devient simple, rapide et rassurant.',
    'Pour acheter, rien de plus simple : parcourez nos treize rayons, trouvez votre article, et ajoutez-le au panier.',
    'Commander prend deux minutes, sans créer de compte.',
    'Payez ensuite en toute sécurité par Mobile Money : Orange Money, MTN, Moov ou Djamo.',
    'Et suivez votre colis en direct, grâce au QR Code, jusqu’à votre porte.',
    'Vous êtes commerçant ? Ouvrez votre boutique vendeur sur Pèrôkadô.',
    'Publiez vos articles, fixez vos prix en toute liberté.',
    'La commission de dix pour cent s’ajoute au prix du vendeur : vos gains restent intacts.',
    'Pèrôkadô vous apporte les clients, s’occupe de la livraison et du suivi QR.',
    'Vous, concentrez-vous sur vos produits.',
    'Alors, prêt à commander ? Ou prêt à vendre ?',
    'Rendez-vous sur Pèrôkadô point com.',
    'Le marché de Daloa, livré chez vous, dès mille francs.',
]
SCENE_SENTENCES = [(0, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 8), (8, 11), (11, 14)]

# ---------------- composition ----------------
def apply_alpha(tile, a):
    if a >= 0.999:
        return tile
    t = tile.copy()
    alpha = t.getchannel('A').point(lambda v: int(v * a))
    t.putalpha(alpha)
    return t

def compose(elements, t_local, t_global):
    frame = BG.copy()
    frame.alpha_composite(particles_at(t_global))
    for e in elements:
        p = clamp((t_local - e['delay']) / e['dur'], 0, 1) if e['anim'] != 'pulse' else 1
        if e['anim'] != 'pulse' and p <= 0 and e['anim'] != 'scan':
            continue
        tile = e['tile']
        cx, cy = e['cx'], e['cy']
        if e['anim'] == 'fade-up':
            a = ease_out(p); off = int((1 - ease_out(p)) * 70)
            tile = apply_alpha(tile, a); cy += off
        elif e['anim'] == 'pop':
            s = 0.55 + 0.45 * ease_back(p)
            if abs(s - 1) > 0.002:
                tile = tile.resize((max(1, int(tile.width * s)), max(1, int(tile.height * s))), Image.LANCZOS)
            tile = apply_alpha(tile, ease_out(p))
        elif e['anim'] == 'grow-x':
            s = ease_out(p)
            tile = tile.resize((max(1, int(tile.width * s)), tile.height), Image.LANCZOS)
            tile = apply_alpha(tile, min(1, p * 1.6))
        elif e['anim'] == 'pulse':
            s = 1 + 0.04 * math.sin(t_global * 3.0)
            tile = tile.resize((max(1, int(tile.width * s)), max(1, int(tile.height * s))), Image.LANCZOS)
        elif e['anim'] == 'scan':
            if t_local < e['delay']:
                continue
            span = e['scan_span']
            yy = ((t_local - e['delay']) * 170) % span - span / 2
            cy = e['scan_cy'] + yy
            tile = apply_alpha(tile, 0.9 * (1 - abs(yy) / (span / 2)) ** 0.5 + 0.1)
        frame.alpha_composite(tile, (int(cx - tile.width / 2), int(cy - tile.height / 2)))
    return frame

def overlay(frame_q, progress):
    d = ImageDraw.Draw(frame_q)
    d.rectangle([0, H - 12, W, H], fill=(42, 44, 38))
    d.rectangle([0, H - 12, int(W * progress), H], fill=GOLD)
    d.text((W - 30, H - 30), 'PEROKADO.COM', font=F(26), fill=MUTED, anchor='rb')
    return frame_q

# ---------------- audio : découpe par silences + recalage ----------------
def get_timeline():
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-i', NARR,
                    '-ar', '22050', '-ac', '1', '/tmp/narr.wav'], check=True)
    with wave.open('/tmp/narr.wav', 'rb') as wf:
        dur = wf.getnframes() / wf.getframerate()
    # Silences détectés
    out = subprocess.run([FFMPEG, '-i', '/tmp/narr.wav', '-af',
                          'silencedetect=noise=-42dB:d=0.22', '-f', 'null', '-'],
                         capture_output=True, text=True)
    silences = []
    starts = [float(m) for m in re.findall(r'silence_start: ([\d.]+)', out.stderr)]
    ends = [float(m) for m in re.findall(r'silence_end: ([\d.]+)[^|]*', out.stderr)]
    for s, e in zip(starts, ends):
        if e < dur - 0.2:
            silences.append((s + e) / 2)
    # Frontières proportionnelles aux caractères, recalées sur les silences proches
    total_chars = sum(len(s) + 1 for s in SENTENCES)
    bounds = [0.0]
    cum = 0
    for (a, b) in SCENE_SENTENCES[:-1]:
        cum += sum(len(SENTENCES[i]) + 1 for i in range(a, b))
        t_est = cum / total_chars * dur
        near = [s for s in silences if abs(s - t_est) <= 0.9]
        bounds.append(min(near, key=lambda s: abs(s - t_est)) if near else t_est)
    bounds.append(dur + 0.8)
    bounds = sorted(bounds)
    return bounds, dur

def frame_at(t, scenes_els, bounds):
    idx = 0
    for i in range(len(bounds) - 1):
        if bounds[i] <= t < bounds[i + 1]:
            idx = i; break
    else:
        idx = len(bounds) - 2
    local = t - bounds[idx]
    frame = compose(scenes_els[idx], local, t)
    # transition : fondu + balayage lumineux
    nxt = idx + 1
    if nxt < len(scenes_els) and t > bounds[nxt] - FADE:
        p = (t - (bounds[nxt] - FADE)) / FADE
        nxt_frame = compose(scenes_els[nxt], max(0.0, t - bounds[nxt]), t)
        frame = Image.blend(frame, nxt_frame, clamp(p, 0, 1))
        sx = int(-500 + p * (W + 1000))
        frame.alpha_composite(SWEEP, (sx, -160))
    return frame.convert('RGB')

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'full'
    bounds, audio_dur = get_timeline()
    total = bounds[-1]
    print('Frontières scènes:', [round(b, 1) for b in bounds], '| audio', round(audio_dur, 1), 's | total', round(total, 1), 's', flush=True)
    scenes_els = [fn() for fn in SCENE_BUILDERS]
    if mode == 'preview':
        shots = [('mv1', 1.6), ('mv2', bounds[1] + 1.8), ('mv3', bounds[3] + 2.6),
                 ('mvqr', bounds[4] + 2.6), ('mv5', bounds[5] + 2.4),
                 ('mv7', bounds[6] + 4.6), ('mvout', bounds[7] + 3.6)]
        for name, t in shots:
            overlay(frame_at(t, scenes_els, bounds), t / total).save(f'/tmp/{name}.jpg', quality=86)
            print(name, 'à', round(t, 1), 's OK', flush=True)
        return
    import imageio
    os.makedirs(f'{ROOT}/public/videos', exist_ok=True)
    tmp_video = '/tmp/video-motion.mp4'
    writer = imageio.get_writer(tmp_video, fps=FPS, codec='libx264', quality=7,
                                pixelformat='yuv420p', macro_block_size=None)
    n = int(total * FPS)
    for f in range(n):
        t = f / FPS
        writer.append_data(np.asarray(overlay(frame_at(t, scenes_els, bounds), clamp(t / total, 0, 1))))
        if f % 240 == 0:
            print(f'frame {f}/{n}', flush=True)
    writer.close()
    poster = overlay(frame_at(2.2, scenes_els, bounds), 2.2 / total)
    poster.save(f'{ROOT}/public/videos/comment-ca-marche-poster.jpg', quality=86)
    final = f'{ROOT}/public/videos/comment-ca-marche.mp4'
    loud = '-af loudnorm=I=-16:TP=-1.5:LRA=11'
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-i', tmp_video, '-i', '/tmp/narr.wav',
                    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '24',
                    '-pix_fmt', 'yuv420p', loud.split()[1] if False else '-af',
                    'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '128k',
                    '-movflags', '+faststart', '-shortest', final], check=True)
    print('FINAL:', final, os.path.getsize(final), 'octets', flush=True)

if __name__ == '__main__':
    main()
