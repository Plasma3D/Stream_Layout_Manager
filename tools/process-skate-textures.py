"""Turn the Skate source images (assets/skate/src/*.jpg) into web-ready PNGs.

The sources were generated on a solid background (black, or white for the
tape). This keys out that background into transparency, crops to the
content and writes assets/skate/<name>.png (+ wall.jpg).
Run:  python tools/process-skate-textures.py
"""
import os
from PIL import Image

HERE = os.path.dirname(__file__)
SRC = os.path.join(HERE, '..', 'assets', 'skate', 'src')
OUT = os.path.join(HERE, '..', 'assets', 'skate')


def levels(band, lo, hi):
    return band.point(lambda v: 0 if v <= lo else 255 if v >= hi else int((v - lo) * 255 / (hi - lo)))


def crop_to(img, alpha, pad=2):
    box = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    if box:
        l, t, r, b = box
        box = (max(0, l - pad), max(0, t - pad), min(img.width, r + pad), min(img.height, b + pad))
        return img.crop(box)
    return img


def white_mask(name, lo, hi, crop=True):
    """White shape on black -> white RGBA, alpha from brightness (for CSS masks)."""
    g = Image.open(os.path.join(SRC, name + '.jpg')).convert('L')
    a = levels(g, lo, hi)
    img = Image.new('RGBA', g.size, (255, 255, 255, 0))
    img.putalpha(a)
    if crop:
        img = crop_to(img, a)
    img.save(os.path.join(OUT, name + '.png'), optimize=True)
    return img


def coloured_on_black(name, lo, hi):
    """Coloured object on black -> keep its colours, black keyed out."""
    rgb = Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB')
    a = levels(rgb.convert('L'), lo, hi)
    # un-premultiply so the edges keep the object colour, not a dark fringe
    out = rgb.copy()
    out.putalpha(a)
    px, pa = out.load(), a.load()
    for y in range(out.height):
        for x in range(out.width):
            al = pa[x, y]
            if 0 < al < 255:
                r, g, b, _ = px[x, y]
                k = 255 / al
                px[x, y] = (min(255, int(r * k)), min(255, int(g * k)), min(255, int(b * k)), al)
    out = crop_to(out, a)
    out.save(os.path.join(OUT, name + '.png'), optimize=True)
    return out


def dark_on_white(name, lo, hi):
    """Dark object on white (the tape) -> keep colours, white keyed out."""
    rgb = Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB')
    a = levels(rgb.convert('L').point(lambda v: 255 - v), lo, hi)
    out = rgb.copy()
    out.putalpha(a)
    px, pa = out.load(), a.load()
    for y in range(out.height):
        for x in range(out.width):
            al = pa[x, y]
            if 0 < al < 255:
                r, g, b, _ = px[x, y]
                f = al / 255
                fix = lambda o: max(0, min(255, int((o - (1 - f) * 255) / f)))
                px[x, y] = (fix(r), fix(g), fix(b), al)
    out = crop_to(out, a)
    out.save(os.path.join(OUT, name + '.png'), optimize=True)
    return out


def on_green(name, h=None):
    """Object on a #00FF00 green background -> keep colours, green keyed out (+ despill)."""
    from PIL import ImageChops
    r, g, b = Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB').split()
    mx = ImageChops.lighter(r, b)
    d = ImageChops.subtract(g, mx)                 # greenness: ~200 on the background, ~0 on the object
    al = levels(d, 25, 110).point(lambda v: 255 - v)
    g2 = ImageChops.darker(g, mx.point(lambda v: min(255, v + 6)))  # despill: no green fringe on soft edges
    img = Image.merge('RGBA', (r, g2, b, al))
    img = crop_to(img, img.split()[3])
    if h and img.height > h:  # the bar is small: ~2x its on-screen size is plenty
        img = img.resize((round(img.width * h / img.height), h), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.png'), optimize=True)
    return img


def border_px(img):
    """Border thickness (px) of a frame image: first opaque run along the middle row / column."""
    a = img.split()[3].load()
    def run(points):
        n, started = 0, False
        for x, y in points:
            on = a[x, y] > 128
            if on:
                started = True
                n += 1
            elif started:
                break
        return n
    w, h = img.size
    return {'left': run([(x, h // 2) for x in range(w)]), 'top': run([(w // 2, y) for y in range(h)])}


if __name__ == '__main__':
    for n in ('brush', 'edge-wear', 'mist'):
        white_mask(n, 40, 200, crop=(n != 'mist'))
    white_mask('ink-wear', 110, 235, crop=False)  # stronger: faint scratches stay visible
    for n in ('frame', 'plate-border', 'paper'):
        img = coloured_on_black(n, 30, 120)
        if n != 'paper':
            print(n, img.size, 'border', border_px(img))
    dark_on_white('tape', 20, 90)
    dark_on_white('tape-short', 20, 90)
    Image.open(os.path.join(OUT, 'tape.png')).rotate(90, expand=True).save(os.path.join(OUT, 'tape-v.png'), optimize=True)  # vertical strip (CvS2 side columns)
    for n, h in (('grip', 160), ('sticker', 140), ('sticker-sq', 300), ('hazard', 200), ('spray-line', 120)):  # in-game bar (green-screen sources)
        print(n, on_green(n, h).size)
    Image.open(os.path.join(SRC, 'wall.jpg')).convert('RGB').resize((1920, 1080), Image.LANCZOS).save(os.path.join(OUT, 'wall.jpg'), quality=86)
    for f in sorted(os.listdir(OUT)):
        if f.endswith(('.png', '.jpg')):
            print(f, Image.open(os.path.join(OUT, f)).size, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
