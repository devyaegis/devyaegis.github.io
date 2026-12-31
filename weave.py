"""Draws the woven patterns in img/, in the site's own colours. The motifs are the everyday ones Bontoc weavers put between the
stripes of a cloth: tinitiko (zigzag), minatmata (diamond, an eye) and shukyong (arrow). The black-and-white burial blankets are
left alone on purpose. Each square is one thread. Run it again after changing a pattern: python3 weave.py"""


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


def draw(rows, inks, name):
    """Threads of one colour side by side become one bar; colours not in `inks` stay see-through."""
    out = []
    for y, row in enumerate(rows):
        x = 0
        while x < len(row):
            n = 1
            while x + n < len(row) and row[x + n] == row[x]:
                n += 1
            if row[x] in inks:
                ink, alpha = inks[row[x]]
                op = f' fill-opacity="{alpha}"' if alpha < 1 else ""
                out.append(f'<path fill="{ink}"{op} d="M{x} {y}h{n}v1h-{n}z"/>')
            x += n
    w, h = len(rows[0]), len(rows)
    with open(f"img/{name}.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="crispEdges">{"".join(out)}</svg>\n')
    print(name, w, h)


W = 24
gap = [["k"] * W for _ in range(4)]
cloth = tinitiko(W) + gap + minatmata(W, h=19) + gap + tinitiko(W)[::-1] + gap + shukyong(W) + gap
for name, ink in (("weave-light", "#ffffff"), ("weave-dark", "#003049")):          # a tone on whatever colour lies under it
    draw(cloth, {"w": (ink, .2), "y": (ink, .11), "r": (ink, .11)}, name)

# where the sand meets the blue: a zigzag cut in steps, with a line of lagoon along it
edge = [["s" if y >= abs(x - 11.5) else "l" if y + 3 >= abs(x - 11.5) > y + 1 else "k" for x in range(W)] for y in range(13)]
draw(edge, {"s": ("#F7E6BC", 1), "l": ("#20A4B0", 1)}, "weave-edge")
