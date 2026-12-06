"""Generate the Skate style's paint textures as SVG files in assets/skate/.

All shapes are white on transparent: the CSS uses them as masks and paints
them in the theme colours, so one file works for every colour.
Run:  python tools/gen-skate-assets.py
"""
import math, os, random

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'skate')
os.makedirs(OUT, exist_ok=True)


def f(x):
    return f'{x:.1f}'


def save(name, w, h, body, extra=''):
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' width='{w}' height='{h}' "
           f"preserveAspectRatio='none'{extra}>{body}</svg>")
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(svg)
    print(name, len(svg) // 1024, 'KB')


def smooth_noise(rng, n, octaves=4):
    phases = [(rng.uniform(0, 6.28), rng.uniform(.4, 1)) for _ in range(octaves)]
    return [sum(a / (k + 1) * math.sin((k + 2) * t * 2 * math.pi / n + p) for k, (p, a) in enumerate(phases)) for t in range(n)]


def splat(seed, cx=500, cy=500, r0=210, rays=26, drops=170, drips=7, spray=900):
    """Paint explosion: lumpy core with spikes, flung droplets, drips, fine spray."""
    rng = random.Random(seed)
    out = []
    n = 140
    noise = smooth_noise(rng, n)
    pts = []
    for i in range(n):
        a = i / n * 2 * math.pi
        r = r0 * (1 + .22 * noise[i] + rng.uniform(-.06, .06))
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    out.append("<polygon points='" + ' '.join(f'{f(x)},{f(y)}' for x, y in pts) + "'/>")
    # spikes: thin wedges flung outwards, ending in a blob
    for _ in range(rays):
        a = rng.uniform(0, 2 * math.pi)
        L = r0 * rng.uniform(1.25, 2.3)
        w = rng.uniform(6, 22)
        bx, by = cx + r0 * .8 * math.cos(a), cy + r0 * .8 * math.sin(a)
        tx, ty = cx + L * math.cos(a), cy + L * math.sin(a)
        nx, ny = -math.sin(a) * w, math.cos(a) * w
        out.append(f"<polygon points='{f(bx+nx)},{f(by+ny)} {f(tx)},{f(ty)} {f(bx-nx)},{f(by-ny)}'/>")
        out.append(f"<circle cx='{f(tx)}' cy='{f(ty)}' r='{f(w*rng.uniform(.35,.8))}'/>")
    # droplets, smaller the further they flew
    for _ in range(drops):
        a = rng.uniform(0, 2 * math.pi)
        d = r0 * (1 + abs(rng.gauss(0, .6)))
        r = max(1.2, 20 * (1 - (d - r0) / (r0 * 1.6)) * rng.uniform(.3, 1))
        x, y = cx + d * math.cos(a), cy + d * math.sin(a)
        if 0 < x < 1000 and 0 < y < 1000:
            out.append(f"<circle cx='{f(x)}' cy='{f(y)}' r='{f(r)}'/>")
    # drips running down from the lower edge
    for _ in range(drips):
        x = cx + rng.uniform(-.75, .75) * r0
        top = cy + math.sqrt(max(0, r0 * r0 - (x - cx) ** 2)) * .85
        w = rng.uniform(7, 18)
        L = rng.uniform(40, 260)
        out.append(f"<rect x='{f(x-w/2)}' y='{f(top-10)}' width='{f(w)}' height='{f(L)}' rx='{f(w/2)}'/>")
        out.append(f"<circle cx='{f(x)}' cy='{f(top-10+L)}' r='{f(w*.75)}'/>")
    # fine spray speckle
    for _ in range(spray):
        a = rng.uniform(0, 2 * math.pi)
        d = abs(rng.gauss(0, r0 * 1.1)) + r0 * .6
        x, y = cx + d * math.cos(a), cy + d * math.sin(a)
        if 0 < x < 1000 and 0 < y < 1000:
            out.append(f"<circle cx='{f(x)}' cy='{f(y)}' r='{f(rng.uniform(.8, 3.2))}'/>")
    return "<g fill='#fff'>" + ''.join(out) + '</g>'


def spray_cloud(seed, n=5000, w=1000, h=1000):
    """Soft spray-can cloud: dense in the middle, speckled at the edges."""
    rng = random.Random(seed)
    dots = []
    for _ in range(n):
        x = rng.gauss(w / 2, w / 5.5)
        y = rng.gauss(h / 2, h / 5.5)
        if 0 < x < w and 0 < y < h:
            dots.append(f"<circle cx='{f(x)}' cy='{f(y)}' r='{f(rng.uniform(.8, 3.6))}'/>")
    return "<g fill='#fff'>" + ''.join(dots) + '</g>'


def brush(seed, w=1000, h=120):
    """One dry-brush swoosh: tapered ends, bristle gaps along the stroke."""
    rng = random.Random(seed)
    n = 80
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        x = 20 + t * (w - 40)
        mid = h / 2 + math.sin(t * math.pi) * -14 + rng.uniform(-1.5, 1.5)
        thick = (h * .36) * (math.sin(t * math.pi) ** .55) * (1 - .35 * t) + rng.uniform(-2, 2)
        top.append((x, mid - thick))
        bot.append((x, mid + thick))
    poly = "<polygon points='" + ' '.join(f'{f(x)},{f(y)}' for x, y in top + bot[::-1]) + "'/>"
    gaps = []
    for _ in range(9):  # bristle streaks cut out of the stroke (drawn in black = hidden in the mask)
        y = h / 2 + rng.uniform(-h * .25, h * .25)
        x0 = rng.uniform(w * .35, w * .8)
        gaps.append(f"<rect x='{f(x0)}' y='{f(y)}' width='{f(rng.uniform(80, 260))}' height='{f(rng.uniform(1.5, 4))}' rx='2' fill='#000'/>")
    return ("<defs><mask id='m'><rect width='100%' height='100%' fill='#fff'/>" + ''.join(gaps) + "</mask></defs>"
            "<g fill='#fff' mask='url(#m)'>" + poly + '</g>')


def drips_row(seed, w=1000, h=300, count=14):
    rng = random.Random(seed)
    out = [f"<rect x='0' y='0' width='{w}' height='18'/>"]
    for _ in range(count):
        x = rng.uniform(20, w - 20)
        dw = rng.uniform(8, 22)
        L = rng.uniform(30, h - 30)
        out.append(f"<rect x='{f(x-dw/2)}' y='0' width='{f(dw)}' height='{f(L)}' rx='{f(dw/2)}'/>")
        out.append(f"<circle cx='{f(x)}' cy='{f(L)}' r='{f(dw*.72)}'/>")
    return "<g fill='#fff'>" + ''.join(out) + '</g>'


def torn_edge_mask(seed, w=1000, h=200, jag=7):
    """Opaque rectangle with torn, ragged edges all round (paper / tape labels)."""
    rng = random.Random(seed)
    pts = []
    for x in range(0, w + 1, 12):
        pts.append((x, rng.uniform(0, jag)))
    for y in range(0, h + 1, 10):
        pts.append((w - rng.uniform(0, jag * 1.6), y))
    for x in range(w, -1, -12):
        pts.append((x, h - rng.uniform(0, jag)))
    for y in range(h, -1, -10):
        pts.append((rng.uniform(0, jag * 1.6), y))
    return "<polygon fill='#fff' points='" + ' '.join(f'{f(x)},{f(y)}' for x, y in pts) + "'/>"


# grunge: worn / scratched alpha texture (tile). Solid with speckled holes.
GRUNGE = ("<filter id='g' x='0' y='0' width='100%' height='100%'>"
          "<feTurbulence type='fractalNoise' baseFrequency='.045 .09' numOctaves='4' seed='7' result='a'/>"
          "<feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='3' result='b'/>"
          "<feComposite in='a' in2='b' operator='arithmetic' k2='.7' k3='.55' k4='-.18'/>"
          "<feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -9 6.2'/>"
          "</filter><rect width='100%' height='100%' filter='url(%23g)'/>").replace('%23', '#')
# scratches: white specks / scuffs only (overlay texture)
SCRATCH = ("<filter id='s' x='0' y='0' width='100%' height='100%'>"
           "<feTurbulence type='fractalNoise' baseFrequency='.012 .5' numOctaves='3' seed='11' result='a'/>"
           "<feTurbulence type='fractalNoise' baseFrequency='1.2' numOctaves='1' seed='5' result='b'/>"
           "<feComposite in='a' in2='b' operator='arithmetic' k2='.6' k3='.6' k4='-.05'/>"
           "<feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 14 -10.6'/>"
           "</filter><rect width='100%' height='100%' filter='url(#s)'/>")

if __name__ == '__main__':
    save('splat-1.svg', 1000, 1000, splat(11))
    save('splat-2.svg', 1000, 1000, splat(23, r0=230, rays=32, drips=9))
    save('splat-3.svg', 1000, 1000, splat(37, r0=180, rays=20, drops=220, drips=5))
    save('spray.svg', 1000, 1000, spray_cloud(5))
    save('brush.svg', 1000, 120, brush(9))
    save('drips.svg', 1000, 300, drips_row(4))
    save('torn.svg', 1000, 200, torn_edge_mask(2))
    save('grunge.svg', 600, 600, GRUNGE)
    save('scratch.svg', 600, 600, SCRATCH)
