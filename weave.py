"""Draws the woven bands in img/. The motifs are the everyday ones Bontoc weavers put between the stripes of a cloth:
tinitiko (zigzag), minatmata (diamond, an eye) and shukyong (arrow). The black-and-white burial blankets are left alone on purpose.
Each letter below is one thread crossing. Run it again after changing a pattern: python3 weave.py"""
from PIL import Image

INK = {"r": (176, 32, 44), "R": (142, 22, 36), "k": (30, 26, 34), "w": (246, 238, 221), "y": (232, 171, 48), "b": (0, 105, 150), "g": (47, 110, 78)}
CELL = 6                                                        # pixels for one thread, at double size


def stripes(text):
    """'3r1y' -> three red threads, one yellow."""
    out, n = [], ""
    for c in text:
        if c.isdigit():
            n += c
        else:
            out += [c] * int(n or 1)
            n = ""
    return out


def tinitiko(w, on="w", eye="y", ground="k", h=13):             # a zigzag two threads thick, with an echo inside each turn
    p, rows = w, []
    for y in range(h):
        row = []
        for x in range(w):
            t = abs((x % p) - p / 2 + .5) * (h - 4) * 2 / p
            d = y - 1.5 - t
            row.append(on if 0 <= d < 2.2 else eye if (d >= 5 and d < 6.4) or (d < -3 and d >= -4.4) else ground)
        rows.append(row)
    return rows


def minatmata(w, on="w", eye="y", ground="k", h=15):            # a stepped diamond with an eye
    c, m, rows = h // 2, (w - 1) / 2, []
    for y in range(h):
        row = []
        for x in range(w):
            d = abs(x % w - m) * (c + .5) / (m + .5) + abs(y - c)
            row.append(eye if d < 1.6 else ground if d < 3.2 else on if d < 5.4 else ground if d < 6.8 else "r" if d < c + .4 else ground)
        rows.append(row)
    return rows


def shukyong(w, on="w", eye="y", ground="k", h=11):             # arrows, one behind the other
    c, rows = h // 2, []
    for y in range(h):
        row = []
        for x in range(w):
            t = (x + abs(y - c)) % (w // 2)
            row.append(on if t < 2 else eye if t in (4,) else "r" if t in (6, 7) else ground)
        rows.append(row)
    return rows


def terraces(w, on="w", eye="y", ground="k", h=13):             # mountains cut into steps, one peak after another
    rows = []
    for y in range(h):
        row = []
        for x in range(w):
            top = (int(abs((x % w) - w / 2 + .5)) // 2) + 0        # two threads to a step
            d = y - top
            row.append(ground if d < 0 else on if d < 2 else "r" if d < 4 else eye if d < 5 else "r" if d < 8 else ground)
        rows.append(row)
    return rows


def band(parts, w):
    rows = []
    for p in parts:
        rows += [[c] * w for c in stripes(p)] if isinstance(p, str) else p
    return rows


def cloth(rows, name, fringe=0):
    """Every thread is drawn as a small rounded stitch; neighbours alternate over and under, as in a plain weave."""
    h, w = len(rows), len(rows[0])
    im = Image.new("RGBA", (w * CELL, h * CELL + fringe), (0, 0, 0, 0))
    px = im.load()
    for y in range(h):
        for x in range(w):
            base = INK[rows[y][x]]
            over = (x + y) % 2
            jit = ((x * 73 + y * 151) % 13 - 6) / 160           # handspun thread is never quite even
            for j in range(CELL):
                for i in range(CELL):
                    edge = abs((j if over else i) - (CELL - 1) / 2) / (CELL / 2)
                    k = (1.07 if over else .9) + jit - .30 * edge ** 3
                    px[x * CELL + i, y * CELL + j] = tuple(max(0, min(255, round(c * k))) for c in base) + (255,)
    if fringe:
        for x in range(0, w * CELL, CELL * 2):
            ink = INK[("r", "r", "k", "w", "r", "y")[(x // CELL // 2) % 6]]
            long = fringe - (x * 7919 // CELL) % 5 * 3
            for j in range(long):
                lean = round(1.6 * ((x // CELL * 31) % 5 - 2) * j / fringe)
                for i in range(CELL):
                    k = 1.05 - .33 * (abs(i - (CELL - 1) / 2) / (CELL / 2)) ** 2 - .25 * (j < 4)
                    a = 255 if j < long - 6 else 170
                    px[(x + i + lean) % (w * CELL), h * CELL + j] = tuple(max(0, min(255, round(c * k))) for c in ink) + (a,)
    im.save(f"img/{name}.webp", lossless=True, method=6)
    print(name, im.size)


W = 48                                                          # threads before the wide cloth repeats
edge = "2k1w2k3r1y3r"
wide = [edge, [r * 2 for r in tinitiko(24)], "3r1y1k1w1k1y3r"]
centre = [r * 2 for r in minatmata(24, h=19)]
half = band(wide, W)
cloth(half + centre + half[::-1], "weave-wide", fringe=66)
small = lambda m: band(["1k1w1k2r1y2r", m, "2r1y2r1k1w1k"], len(m[0]))
cloth(small(tinitiko(24)), "weave-tinitiko")
cloth(small(minatmata(24)), "weave-minatmata")
cloth(small(shukyong(24)), "weave-shukyong")
cloth(small(terraces(24)), "weave-terraces")
# the strip down the side of the page: the same threads, turned to run downwards
strip = band(["1k1r1y1r", tinitiko(16, h=9), "1r1y1r1k"], 16)
cloth([list(r) for r in zip(*strip)], "weave-strip")
