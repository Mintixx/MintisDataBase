"""Generates the bundled default skins and the two Mintis news cards.

Run:  python3 scripts/make-assets.py      (needs Pillow)
Everything is drawn from scratch (pixel art + a 5x7 block font), apart from the night-scene photo that is tinted for the cards.
"""
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops
import random, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(f'{ROOT}/src/static/skins', exist_ok=True)
os.makedirs(f'{ROOT}/src/static/news', exist_ok=True)

# ---------------------------------------------------------------- default skins (64x64, standard UV layout)
def box(img, ox, oy, w, h, d, faces):
    px = img.load()
    def fill(x, y, fw, fh, c):
        for i in range(fw):
            for j in range(fh):
                px[x + i, y + j] = c(i, j) if callable(c) else c
    fill(ox + d, oy, w, d, faces['top'])
    fill(ox + d + w, oy, w, d, faces['bottom'])
    fill(ox, oy + d, d, h, faces['right'])
    fill(ox + d, oy + d, w, h, faces['front'])
    fill(ox + d + w, oy + d, d, h, faces['left'])
    fill(ox + 2 * d + w, oy + d, w, h, faces['back'])

def make_skin(slim, name):
    img = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    skin, skin_d = (198, 146, 108, 255), (170, 120, 88, 255)
    hair, hair_d = (74, 52, 36, 255), (58, 40, 28, 255)
    shirt, shirt_d = ((0, 168, 168, 255), (0, 136, 140, 255)) if not slim else ((150, 96, 190, 255), (122, 76, 160, 255))
    pants, pants_d = (58, 62, 150, 255), (46, 48, 120, 255)
    shoe = (96, 96, 100, 255)
    def head_front(i, j):
        if j < 2: return hair
        if j == 2 and i in (0, 7): return hair
        if j == 4 and i in (1, 2): return (255, 255, 255, 255)
        if j == 4 and i in (5, 6): return (255, 255, 255, 255)
        if j == 4 and i in (2, 5): return (60, 50, 140, 255)
        if j == 5 and i in (2, 5): return (60, 50, 140, 255)
        if j == 6 and i in (3, 4): return (120, 78, 58, 255)
        return skin
    box(img, 0, 0, 8, 8, 8, dict(top=hair, bottom=skin_d, right=lambda i, j: hair if j < 3 else skin_d, front=head_front, left=lambda i, j: hair if j < 3 else skin_d, back=hair_d))
    aw = 3 if slim else 4
    box(img, 16, 16, 8, 12, 4, dict(top=shirt, bottom=shirt_d, right=shirt_d, front=shirt, left=shirt_d, back=shirt_d))
    box(img, 40, 16, aw, 12, 4, dict(top=skin, bottom=skin_d, right=lambda i, j: skin_d if j > 3 else shirt_d, front=lambda i, j: skin if j > 3 else shirt, left=lambda i, j: skin_d if j > 3 else shirt_d, back=lambda i, j: skin_d if j > 3 else shirt_d))
    box(img, 32, 48, aw, 12, 4, dict(top=skin, bottom=skin_d, right=lambda i, j: skin_d if j > 3 else shirt_d, front=lambda i, j: skin if j > 3 else shirt, left=lambda i, j: skin_d if j > 3 else shirt_d, back=lambda i, j: skin_d if j > 3 else shirt_d))
    leg = dict(top=pants, bottom=shoe, right=lambda i, j: pants_d if j < 9 else shoe, front=lambda i, j: pants if j < 9 else shoe, left=lambda i, j: pants_d if j < 9 else shoe, back=lambda i, j: pants_d if j < 9 else shoe)
    box(img, 0, 16, 4, 12, 4, leg)
    box(img, 16, 48, 4, 12, 4, leg)
    img.save(f'{ROOT}/src/static/skins/{name}.png', optimize=True)

make_skin(False, 'steve')
make_skin(True, 'alex')

# ---------------------------------------------------------------- 5x7 block font
G = {
 'A': ['01110','10001','10001','11111','10001','10001','10001'],
 'C': ['01111','10000','10000','10000','10000','10000','01111'],
 'D': ['11110','10001','10001','10001','10001','10001','11110'],
 'E': ['11111','10000','10000','11110','10000','10000','11111'],
 'F': ['11111','10000','10000','11110','10000','10000','10000'],
 'I': ['11111','00100','00100','00100','00100','00100','11111'],
 'M': ['10001','11011','10101','10101','10001','10001','10001'],
 'N': ['10001','11001','10101','10101','10011','10001','10001'],
 'P': ['11110','10001','10001','11110','10000','10000','10000'],
 'R': ['11110','10001','10001','11110','10100','10010','10001'],
 'S': ['01111','10000','10000','01110','00001','00001','11110'],
 'T': ['11111','00100','00100','00100','00100','00100','00100'],
 'U': ['10001','10001','10001','10001','10001','10001','01110'],
}

def title_mask(text, unit):
    w = len(text) * 6 * unit - unit
    m = Image.new('L', (w, 7 * unit), 0)
    d = ImageDraw.Draw(m)
    for n, ch in enumerate(text):
        for r, row in enumerate(G[ch]):
            for c, bit in enumerate(row):
                if bit == '1':
                    x, y = (n * 6 + c) * unit, r * unit
                    d.rectangle([x, y, x + unit - 1, y + unit - 1], fill=255)
    return m

# ---------------------------------------------------------------- pixel sprites
def sprite(rows, pal, scale):
    h, w = len(rows), len(rows[0])
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal: im.putpixel((x, y), pal[ch])
    return im.resize((w * scale, h * scale), Image.NEAREST)

SWORD = ['..............bb','.............bwb','............bwcb','...........bwcb.','..........bwcb..','.........bwcb...','.b.....bwcb.....','.bb...bwcb......','..bb.bwcb.......','...bbwcb........','....bcb.........','...bbdb.........','..bdbbb.........','.bdb.bb.........','bdb.............','bb..............']
SWORD_P = {'b': (14, 40, 60, 255), 'w': (230, 255, 255, 255), 'c': (74, 220, 214, 255), 'd': (120, 78, 40, 255)}
PICK = ['..bbbbbbbb......','.bcccccccbb.....','bccwwwwwcccb....','bcb.....bccb....','bb.......bcb....','.........bdb....','.........bdb....','........bdb.....','........bdb.....','.......bdb......','.......bdb......','......bdb.......','......bdb.......','.....bdb........','.....bb.........','................']
PICK_P = {'b': (30, 16, 52, 255), 'c': (232, 120, 255, 255), 'w': (255, 230, 255, 255), 'd': (150, 100, 56, 255)}

def grass_block(size):
    rnd = random.Random(7)
    s = size
    im = Image.new('RGBA', (s * 2, int(s * 2.1)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, top, h = s, int(s * 0.5), int(s * 0.95)
    def noise(base, amt):
        return tuple(max(0, min(255, c + rnd.randint(-amt, amt))) for c in base) + (255,)
    n = 8
    def quad(p0, p1, p2, p3, base, amt):
        for i in range(n):
            for j in range(n):
                f = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                def pt(u, v):
                    A, B = f(p0, p1, u), f(p3, p2, u)
                    return f(A, B, v)
                poly = [pt(i / n, j / n), pt((i + 1) / n, j / n), pt((i + 1) / n, (j + 1) / n), pt(i / n, (j + 1) / n)]
                d.polygon(poly, fill=noise(base, amt))
    T, L, R, B = (cx, top - s * 0.5), (cx - s, top), (cx + s, top), (cx, top + s * 0.5)
    quad(T, R, B, L, (108, 186, 62), 16)
    quad(L, B, (B[0], B[1] + h), (L[0], L[1] + h), (134, 96, 58), 14)
    quad(B, R, (R[0], R[1] + h), (B[0], B[1] + h), (104, 72, 44), 14)
    for i in range(n):  # grass fringe on the side faces
        hh = rnd.randint(1, 3) * s // 12 + s // 6
        d.rectangle([L[0] + i * s / n, L[1] + (i + 1) * s * 0.5 / n - 1 + 0, L[0] + (i + 1) * s / n, L[1] + (i + 1) * s * 0.5 / n + hh], fill=noise((98, 170, 56), 10))
        d.rectangle([B[0] + i * s / n, B[1] - i * s * 0.5 / n - 1, B[0] + (i + 1) * s / n, B[1] - i * s * 0.5 / n + hh], fill=noise((88, 150, 50), 10))
    return im

# ---------------------------------------------------------------- the news cards (2x of the 177x100 slot -> 360x200)
BG = Image.open(f'{ROOT}/src/static/backgrounds/night-lanterns.webp').convert('RGB')
W, H = 360, 200

def duotone(img, dark, light):
    g = ImageEnhance.Contrast(img.convert('L')).enhance(1.25)
    return Image.merge('RGB', [g.point(lambda v, a=dark[i], b=light[i]: int(a + (b - a) * v / 255)) for i in range(3)])

def card(name, text, dark, light, glow, fill_top, fill_bot, outline, side, props):
    bg = BG.crop((70, 20, 70 + int(281 * 360 / 200), 20 + 281 - 20)) if False else BG.resize((int(W * 1.4), int(W * 1.4 * 281 / 500)), Image.LANCZOS)
    bg = bg.crop((side, 0, side + W, H)) if bg.height >= H else bg.resize((W, H))
    bg = duotone(bg, dark, light).convert('RGBA')
    # soft coloured light behind the title
    gl = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(gl).ellipse([W * 0.1, H * 0.05, W * 0.9, H * 0.7], fill=glow + (170,))
    bg.alpha_composite(gl.filter(ImageFilter.GaussianBlur(40)))
    # vignette
    vg = Image.new('L', (W, H), 0)
    ImageDraw.Draw(vg).ellipse([-W * 0.25, -H * 0.4, W * 1.25, H * 1.35], fill=255)
    vg = vg.filter(ImageFilter.GaussianBlur(40))
    shade = Image.new('RGBA', (W, H), (8, 4, 24, 255))
    shade.putalpha(ImageChops.invert(vg).point(lambda v: int(v * 0.7)))
    bg.alpha_composite(shade)
    # props (blocks / tools)
    for im_, x, y in props:
        bg.alpha_composite(im_, (x, y))
    # title: gradient face + thick outline + extruded shadow
    unit = max(3, min(7, (W - 40) // (len(text) * 6)))
    m = title_mask(text, unit)
    tw, th = m.size
    pad = 14
    big = Image.new('L', (tw + pad * 2, th + pad * 2), 0)
    big.paste(m, (pad, pad))
    outline_m = big.filter(ImageFilter.MaxFilter(9))
    ext = Image.new('L', big.size, 0)
    for k in range(1, 7):
        ext = ImageChops.lighter(ext, ImageChops.offset(outline_m, k, k))
    layer = Image.new('RGBA', big.size, (0, 0, 0, 0))
    layer.paste(Image.new('RGBA', big.size, (outline[0] // 2, outline[1] // 2, outline[2] // 2, 255)), mask=ext)
    layer.paste(Image.new('RGBA', big.size, outline + (255,)), mask=outline_m)
    grad = Image.new('RGBA', big.size)
    gd = ImageDraw.Draw(grad)
    for y in range(big.size[1]):
        t = min(1, max(0, (y - pad) / th))
        gd.line([(0, y), (big.size[0], y)], fill=tuple(int(fill_top[i] + (fill_bot[i] - fill_top[i]) * t) for i in range(3)) + (255,))
    layer.paste(grad, mask=big)
    hl = ImageChops.subtract(big, ImageChops.offset(big, 0, unit // 2 + 1))  # top highlight
    layer.paste(Image.new('RGBA', big.size, (255, 255, 255, 120)), mask=hl)
    ox, oy = (W - big.size[0]) // 2, int(H * 0.06)
    bg.alpha_composite(layer, (ox, oy))
    bg = bg.convert('RGB')
    bg.save(f'{ROOT}/src/static/news/{name}.webp', quality=92, method=6)
    bg.save(f'{ROOT}/src/static/news/{name}.png', optimize=True)

gb = grass_block(52)
card('features', 'FEATURES', (24, 6, 58), (236, 150, 255), (210, 70, 255), (255, 214, 252), (236, 96, 240), (52, 10, 92), 40,
     [(gb, 20, 100), (sprite(PICK, PICK_P, 5), 250, 96), (gb.resize((36, 37), Image.NEAREST), 150, 150)])
card('updates', 'UPDATES', (4, 18, 62), (130, 190, 255), (60, 120, 255), (224, 244, 255), (88, 160, 255), (10, 30, 100), 110,
     [(sprite(SWORD, SWORD_P, 6), 40, 100), (gb, 140, 112), (sprite(SWORD, SWORD_P, 4), 276, 120)])
print('ok')
