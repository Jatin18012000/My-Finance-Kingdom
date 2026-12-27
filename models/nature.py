"""The land around the fort: lake shore, rocks, hills, trees, crops, and the pictures of their leaves."""
import sys, math
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw, ImageFilter
from kit import *
import textures as T

FORT = [(-35, -2), (-16.6, -4.5), (16.6, -4.5), (35, -2), (38.5, 16), (36.5, 34), (33, 66), (30, 102), (-30, 102), (-33, 66), (-36.5, 34), (-38.5, 16)]
#         x    y    turn   the places of the camps, the first ones are the closest to the gate
CAMPS = [(31, -20, .2), (50.5, -9, .45), (47.5, -31, .3), (69, 9, .7), (59, 25, .9), (76, 33, 1.0), (-62, 74, -.9), (-82, 88, -.8)]
LAIR = (-52, 182)
NORTH, EAST, COAST = (62, 218), (104, 118), (-84, 6)

_n = {}
def fbm(x, y, size, seed, beta=2.2, lo=1, hi=128):
    """soft hills of noise; size = metres until it repeats"""
    k = (seed, beta, lo, hi)
    if k not in _n: _n[k] = T.noise(seed, beta, lo, hi, 512)
    return nd.map_coordinates(_n[k], [(np.asarray(y) / size % 1) * 512, (np.asarray(x) / size % 1) * 512], order=1, mode="grid-wrap")


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def edge(x, y, poly=FORT):
    """distance to the walls: negative inside"""
    P = np.array(poly, float); x, y = np.asarray(x, float), np.asarray(y, float); d = np.full(x.shape, 1e9); inside = np.zeros(x.shape, bool)
    for a, b in zip(P, np.roll(P, -1, 0)):
        e = b - a; t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - e[0] * t, y - a[1] - e[1] * t))
        c = (a[1] > y) != (b[1] > y); inside ^= c & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(inside, -d, d)


def shore(x, y):
    """above 0 = land. The lake lies in the south and in the west"""
    e = np.interp(y, [-400, -120, -60, -36, -22, -8, 6, 40, 200], [230, 118, 72, 33, 21.5, 23, 28, 30, 20]); east = x - e - 2.2 * fbm(x, y, 120, 3)
    w = np.interp(x, [-600, -260, -130, -90, -60, -40, -10, 40], [150, 120, 84, 70, 58, 44, 30, 20]); north = y - w - 3 * fbm(x, y, 150, 4)
    return np.maximum(east, north)


_level = {}
def level(p):
    if p not in _level: _level[p] = None; _level[p] = float(height(np.array([p[0]]), np.array([p[1]]))[0]) + 1.5
    return _level[p]


def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); s = shore(x, y); d = edge(x, y)
    land = np.where(s > 0, 1.5 * (1 - np.exp(-np.maximum(s, 0) / 5)) + .035 * np.maximum(s, 0), np.maximum(-7, s * .34))
    ridge = 1 - np.abs(np.tanh(fbm(x, y, 1100, 11, 2.9, 1, 9) * .8)); big = fbm(x, y, 1300, 12, 3.0, 1, 7); mid = fbm(x, y, 620, 13, 3.0, 2, 14); fine = fbm(x, y, 160, 14, 1.9, 3, 120)
    back = smooth(92, 300, y + .22 * np.abs(x) - 10); side = smooth(74, 330, x - 12) * smooth(-200, 40, y); west = smooth(90, 300, -x) * smooth(70, 230, y + 10)
    hills = np.maximum(np.maximum(back, side * .7), west * .8) * smooth(0, 60, s)
    h = land + hills * (26 + 30 * ridge + 11 * big + 6 * mid) + smooth(4, 40, s) * (.7 * fine * (1 - smooth(120, 300, y)) + 1.2 * mid * smooth(20, 120, s))
    far = smooth(330, 760, np.hypot(x, y - 40)) * smooth(0, 60, s); h = h + far * (30 + 62 * ridge ** 1.5 + 24 * big + 9 * mid)
    # the rock the fort stands on, higher to the north
    foot = np.interp(y, [-12, 0, 16, 34, 66, 102, 130], [-3.4, -1.0, 1.2, 3.6, 13.4, 21.6, 18]); rough = 1.6 * fbm(x, y, 60, 21, 1.8, 3, 120) + .8 * fbm(x, y, 24, 22, 1.6, 2, 120)
    rock = foot - np.maximum(d, 0) * np.interp(y, [0, 40, 100], [.62, .80, .52]) + rough * smooth(0, 5, d) - .25
    h = np.maximum(h, np.where(d < 60, rock, -99))
    for cx, cy, a in CAMPS:  # level ground for each camp
        q = np.hypot(x - cx, y - cy); lv = max(1.5, float(1.5 + .05 * max(0, cx - 30) + (.10 * (cy - 60) if cy > 60 else .02 * max(0, cy)))); h = h + (lv - h) * smooth(13, 7.5, q)
    for p, r in ((LAIR, 15), (NORTH, 17), (EAST, 8)):
        if p in _level and _level[p] is None: continue
        h = h + (level(p) - h) * smooth(r * 2.3, r * .9, np.hypot(x - p[0], y - p[1]))
    return h


def _axis(parts):
    out = []
    for a, b, n in parts: out += list(np.linspace(a, b, n, endpoint=False))
    return np.array(out + [parts[-1][1]])


def terrain():
    """returns points, triangles, normals and what grows there: weights for rock, grass, soil, and wet ground"""
    X = _axis([(-1300, -420, 34), (-420, -110, 32), (-110, -46, 22), (-46, 90, 72), (90, 180, 26), (180, 420, 26), (420, 1300, 34)]); Y = _axis([(-420, -130, 10), (-130, -44, 16), (-44, 112, 82), (112, 260, 44), (260, 520, 40), (520, 1500, 44)])
    x, y = np.meshgrid(X, Y); z = height(x, y); e = 1.2
    n = np.stack([height(x - e, y) - height(x + e, y), height(x, y - e) - height(x, y + e), np.full_like(x, 2 * e)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ny, nx = x.shape; i = np.arange(nx * ny).reshape(ny, nx); a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]
    zz = z.ravel(); dd = edge(x, y).ravel(); keep = []
    for q in np.stack([a, b, c, d], -1).reshape(-1, 4):
        if (zz[q] < -4.5).all() or (dd[q] < -2.2).all(): continue
        keep += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if abs(zz[q[0]] - zz[q[2]]) < abs(zz[q[1]] - zz[q[3]]) else [(q[0], q[1], q[3]), (q[1], q[2], q[3])]
    P = np.stack([x, y, z], -1).reshape(-1, 3); n = n.reshape(-1, 3); steep = 1 - n[:, 2]; px, py = P[:, 0], P[:, 1]
    near = smooth(26, 2, dd) * (zz > -5); v = fbm(px, py, 90, 31, 2.0, 1, 100); u = fbm(px, py, 300, 32, 2.2, 1, 60)
    rock = np.clip(smooth(.16, .36, steep + .05 * v) + near * .75 * smooth(-.6, .8, v + near), 0, 1); beach = smooth(3.4, 1.6, zz + .5 * v)
    soil = np.clip(beach + .75 * smooth(.2, 1.3, u + .3 * v), 0, 1) * (1 - rock)
    for cx, cy, a in CAMPS: soil = np.maximum(soil, smooth(10, 7, np.hypot(px - cx, py - cy)) * .95)
    grass = np.clip(1 - rock - soil, 0, 1); W = np.stack([rock, grass, soil], 1); W /= W.sum(1, keepdims=True)
    tri = np.array(keep); used = np.unique(tri); m = np.full(len(P), -1); m[used] = np.arange(len(used))
    return P[used], m[tri], n[used], W[used], smooth(1.1, .05, zz[used])


# ---------------------------------------------------------------- trees, as clouds of leaf cards
#   the leaf picture has 4 x 2 fields: 0 mango  1 neem  2 palm  3 ashoka  4 flowering  5 wheat  6 grass  7 marigold
class Cards:
    def __init__(self): self.p, self.n, self.uv, self.ao, self.i, self.bend = [], [], [], [], [], []

    def add(self, c, ux, uy, cell, center, ao=1.0, flip=False, inset=.0, bend=1.0):
        """one leaf card: centre, half-axes, which field; the light falls on it as on a ball around "center" """
        c, ux, uy = (np.asarray(v, float) for v in (c, ux, uy)); k = len(self.p); col, row = cell % 4, cell // 4
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = c + ux * sx + uy * sy; nn = q - center; nn = nn / (np.linalg.norm(nn) + 1e-6) + np.array([0, 0, .35]); self.p.append(q); self.n.append(nn / np.linalg.norm(nn))
            u = (.5 + .5 * sx * (-1 if flip else 1) * (1 - inset)); v = .5 + .5 * sy; self.uv.append(((col + u) / 4, (row + 1 - v) / 2)); self.ao.append(ao); self.bend.append(bend)
        self.i += [(k, k + 1, k + 2), (k, k + 2, k + 3)]


def trunk(m, path, radii, n=7, tint=(.9, .8, .72)):
    """a bent stem"""
    path = [np.asarray(p, float) for p in path]; rows = []; L = 0; vs = []
    for i, p in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]; d /= np.linalg.norm(d); a = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(d, a)
        L += np.linalg.norm(p - path[i - 1]) if i else 0; vs.append(L / 2); rows.append([tuple(p + (a * math.cos(TAU * q / n) + b * math.sin(TAU * q / n)) * radii[i]) for q in range(n)])
    g = m.group()
    for k in range(len(rows) - 1): m.ring(rows[k], rows[k + 1], WOOD, tint, uv=[[(q / n * 1.0, vs[k]) for q in range(n + 1)], [(q / n * 1.0, vs[k + 1]) for q in range(n + 1)]], grp=g)


def tree(kind, seed=1, low=False):
    """returns (wood, leaves), about 1 unit = 1 metre"""
    r = np.random.default_rng(seed); m, c = Mesh(), Cards()
    def ball(center, rad, cell, count, size, squash=.8):
        center = np.array(center, float)
        for _ in range(count):
            d = r.normal(size=3); d[2] = abs(d[2]) * .9 - .25; d /= np.linalg.norm(d); f = r.uniform(.45, 1.0) ** .6; p = center + d * f * np.array([rad, rad, rad * squash]); s = size * r.uniform(.75, 1.25)
            a = r.normal(size=3); ux = np.cross(d, a); ux /= np.linalg.norm(ux) + 1e-9; uy = np.cross(d, ux) + d * r.uniform(-.5, .5); uy /= np.linalg.norm(uy)
            c.add(p, ux * s, uy * s, cell, center + np.array([0, 0, -rad * .3]), .42 + .58 * f * (.55 + .45 * (d[2] * .5 + .5)), r.random() < .5)
    if kind in ("mango", "neem", "flower", "banyan"):
        H = {"mango": 6.6, "neem": 8.0, "flower": 5.6, "banyan": 9.5}[kind]; R = {"mango": 3.1, "neem": 3.0, "flower": 2.9, "banyan": 5.4}[kind]; cell = {"mango": 0, "neem": 1, "flower": 4, "banyan": 0}[kind]
        lean = r.uniform(-.4, .4, 2); t = [(0, 0, -.4), (lean[0] * .3, lean[1] * .3, H * .22), (lean[0], lean[1], H * .5), (lean[0] * 1.3, lean[1] * 1.3, H * .8)]; k = {"banyan": .75}.get(kind, .30)
        trunk(m, t, [k * 1.35, k, k * .72, k * .25], 6 if low else 8)
        n = {"banyan": 9}.get(kind, 6) if not low else 3; total = {"banyan": 88}.get(kind, 46) if not low else 13
        for i in range(n):
            a = TAU * i / n + r.uniform(-.4, .4); q = r.uniform(.45, .72) if i else 0; z = H * r.uniform(.58, .86) if i else H * .86; p = (math.cos(a) * R * q + lean[0], math.sin(a) * R * q + lean[1], z)
            if not low: s = H * r.uniform(.3, .48); trunk(m, [(lean[0] * .7, lean[1] * .7, s), tuple((np.array(p) + [lean[0] * .7, lean[1] * .7, s]) / 2 + [0, 0, .3]), p], [k * .45, k * .3, k * .1], 5)
            ball(p, R * (.62 if n > 3 else .82), cell, total // n, R * (.40 if not low else .60))
        if kind == "banyan":  # roots that hang down and stand on the ground
            for i in range(9): a = TAU * i / 9 + .2; q = r.uniform(1.6, 3.4); trunk(m, [(math.cos(a) * q, math.sin(a) * q, -.2), (math.cos(a) * q * .95, math.sin(a) * q * .95, H * .5)], [.12, .07], 5)
    elif kind == "palm":
        H = r.uniform(7.2, 9.0); b = r.uniform(-.9, .9, 2); P = [(b[0] * f * f, b[1] * f * f, H * f - .3) for f in (0, .3, .6, .85, 1)]; trunk(m, P, [.27, .20, .17, .16, .20], 7, (1.3, 1.2, 1.15)); top = np.array(P[-1]); n = 9 if low else 15
        for i in range(n):
            a = TAU * i / n * 1.62 + r.uniform(-.2, .2); up = r.uniform(-.25, .95); L = r.uniform(2.6, 3.3); d = np.array([math.cos(a), math.sin(a), 0]); s = np.array([-d[1], d[0], 0]) * .62; prev = top.copy(); seg = 2 if low else 3
            for q in range(seg):  # each frond bends down
                f = (q + 1) / seg; nx = top + d * L * f * (1 - .12 * f) + np.array([0, 0, L * (up * .75 * f - .85 * f * f)]); k = len(c.p); cen = top - np.array([0, 0, 1.5])
                for pt, v in ((prev, q / seg), (nx, f)):
                    for sx in (-1, 1): 
                        w = pt + s * sx; nn = np.array([d[0] * .35, d[1] * .35, .9]); c.p.append(w); c.n.append(nn / np.linalg.norm(nn)); c.uv.append(((2 + .5 + .5 * sx) / 4, (1 - v) / 2)); c.ao.append(.62 + .38 * f); c.bend.append(1.0)
                c.i += [(k, k + 1, k + 3), (k, k + 3, k + 2)]; prev = nx
    elif kind == "ashoka":  # a slim green spire, beside palace roads
        H = 7.0; trunk(m, [(0, 0, -.3), (0, 0, H * .5)], [.13, .08], 6); n = 12 if low else 30
        for i in range(n):
            z = H * (.14 + .82 * (i + .5) / n); rr = .82 * (1 - ((z / H - .1) / .95) ** 1.7) + .12; a = i * 2.4; p = np.array([math.cos(a) * rr * .5, math.sin(a) * rr * .5, z]); t = np.array([-math.sin(a), math.cos(a), 0]); c.add(p, t * (rr * .8 + .28), np.array([math.cos(a) * -.22, math.sin(a) * -.22, .85]), 3, np.array([0, 0, z - .6]), .55 + .45 * z / H, i % 2)
    elif kind == "bush": ball((0, 0, .35), .95, 0 if seed % 2 else 1, 6 if low else 11, .72, .75)
    return m, c


def tuft(cell, n=3, w=.55, h=.95, seed=1):
    """a sheaf of wheat, a tuft of grass or a clump of marigold"""
    c = Cards(); r = np.random.default_rng(seed)
    for i in range(n):
        a = math.pi * i / n + r.uniform(-.2, .2); c.add((0, 0, h / 2), np.array([math.cos(a), math.sin(a), 0]) * w, (0, 0, h / 2), cell, np.array([0, 0, -1.0]), .8); 
        for q in range(2): c.ao[-4 + q] = .42; c.bend[-4 + q] = 0
    return Mesh(), c


# ---------------------------------------------------------------- pictures of leaves
def leaves(path, S=512):
    """4 x 2 fields, each S wide. Colour with a clear background"""
    big = Image.new("RGBA", (S * 4, S * 2)); k = 2; r = np.random.default_rng(12)
    def leaf(d, x, y, a, L, w, col, vein=True):
        pts = []; n = 9
        for s in (1, -1):
            for i in (range(n + 1) if s == 1 else range(n, -1, -1)):
                f = i / n; q = w * math.sin(math.pi * f ** .8) * s; u = L * f; pts.append((x + math.cos(a) * u - math.sin(a) * q, y + math.sin(a) * u + math.cos(a) * q))
        d.polygon(pts, fill=col)
        if vein: d.line([(x, y), (x + math.cos(a) * L * .92, y + math.sin(a) * L * .92)], fill=tuple(min(255, int(v * 1.28 + 14)) for v in col[:3]) + (255,), width=max(1, int(w * .22)))
    def shade(base, f, j=.10): return tuple(int(np.clip(v * f * r.uniform(1 - j, 1 + j), 0, 255)) for v in base) + (255,)
    def field(cell, draw):
        im = Image.new("RGBA", (S * k, S * k), (0, 0, 0, 0)); d = ImageDraw.Draw(im); draw(d, S * k); im = im.resize((S, S), Image.LANCZOS); big.paste(im, ((cell % 4) * S, (cell // 4) * S))
    def spray(base, L, w, count, rad, flowers=None):
        def f(d, s):
            for i in range(count):
                q = i / count; a = r.uniform(0, TAU); rr = rad * s * math.sqrt(r.uniform(0, 1)) * (1 - .25 * q); x, y = s / 2 + math.cos(a) * rr, s / 2 + math.sin(a) * rr; out = math.atan2(y - s / 2, x - s / 2) + r.normal(0, .7); leaf(d, x, y, out, L * s * r.uniform(.7, 1.2), w * s * r.uniform(.8, 1.2), shade(base, .50 + .72 * q))
                if flowers and r.random() < flowers[1] * q:
                    c = shade(flowers[0], r.uniform(.8, 1.15)); R = s * .024
                    for z in range(5): u = TAU * z / 5 + a; d.ellipse([x + math.cos(u) * R - R, y + math.sin(u) * R - R, x + math.cos(u) * R + R, y + math.sin(u) * R + R], fill=c)
        return f
    field(0, spray((92, 128, 48), .150, .026, 300, .40)); field(1, spray((120, 148, 62), .098, .014, 560, .41)); field(4, spray((104, 134, 58), .105, .019, 330, .40, ((226, 74, 34), .9)))
    def palm(d, s):
        for i in range(46):
            f = i / 46; y = s * (.985 - .96 * f)
            for q in (-1, 1): leaf(d, s / 2, y, math.atan2(-(.42 + .5 * f), q * 1.0), s * (.50 * math.sin(math.pi * min(1, .16 + .86 * f)) ** .7 + .02), s * .0068, shade((112, 138, 60), .72 + .4 * r.random()), False)
        d.line([(s / 2, s), (s / 2, s * .03)], fill=(150, 148, 84, 255), width=int(s * .014))
    field(2, palm)
    def ash(d, s):
        for i in range(330):
            f = i / 330; x = s / 2 + r.normal(0, .17) * s * (1 - .35 * abs(f - .5)); y = s * (.03 + .72 * r.random() ** 1.0); leaf(d, np.clip(x, s * .08, s * .92), y, math.pi / 2 + r.normal(0, .34), s * r.uniform(.13, .23), s * .017, shade((70, 108, 46), .5 + .75 * f))
    field(3, ash)
    def wheat(d, s):
        for i in range(74):
            x = s * r.uniform(.12, .88); h = s * r.uniform(.60, .95); b = r.normal(0, .05) * s; c = shade((206, 170, 82), r.uniform(.66, 1.1)); d.line([(x, s), (x + b * .4, s - h * .5), (x + b, s - h * .84)], fill=shade((168, 150, 70), r.uniform(.6, 1.0)), width=int(s * .008))
            for q in range(9): z = s - h * (.80 + .02 * q); w = s * .013; d.ellipse([x + b - w, z - w * 1.7, x + b + w, z + w * 1.2], fill=c); d.line([(x + b, z), (x + b + r.choice([-1, 1]) * s * .03, z - s * .06)], fill=c, width=max(1, int(s * .0025)))
    field(5, wheat)
    def grass(d, s):
        for i in range(120): x = s * r.uniform(.10, .90); h = s * r.uniform(.35, .96); b = r.normal(0, .16) * s; w = s * r.uniform(.006, .012); d.polygon([(x - w, s), (x + w, s), (x + b * .4 + w * .6, s - h * .55), (x + b, s - h), (x + b * .4 - w * .6, s - h * .55)], fill=shade((128, 146, 58), r.uniform(.5, 1.12), .16))
    field(6, grass)
    def gold(d, s):
        for i in range(150): x, y = s * r.uniform(.1, .9), s * r.uniform(.42, .98); leaf(d, x, y, r.uniform(-2.6, -.5), s * .10, s * .013, shade((84, 118, 48), .5 + .6 * r.random()))
        for i in range(34):
            x, y, R = s * r.uniform(.14, .86), s * r.uniform(.10, .60), s * r.uniform(.040, .058); base = (240, 150, 24) if i % 3 else (226, 92, 20)
            for q in range(3): c = shade(base, .72 + .2 * q); rr = R * (1 - .27 * q); d.polygon([(x + math.cos(TAU * z / 22) * rr * (1 if z % 2 else .82), y + math.sin(TAU * z / 22) * rr * (1 if z % 2 else .82)) for z in range(22)], fill=c)
    field(7, gold)
    a = np.asarray(big).astype(float); al = a[..., 3:] / 255; rgb = a[..., :3]  # colour runs on under the clear parts, so edges have no dark line
    blur, w = rgb * al, al
    for s in (2, 6, 18, 60): w2 = nd.gaussian_filter(al, (s, s, 0)); c2 = nd.gaussian_filter(rgb * al, (s, s, 0)); blur = np.where(w > .02, blur, c2); w = np.where(w > .02, w, w2)
    col = np.where(al > .02, rgb, blur / np.maximum(w, 1e-4)); Image.fromarray(np.concatenate([np.clip(col, 0, 255), a[..., 3:]], 2).astype(np.uint8), "RGBA").save(path, quality=82, method=6, exact=True)


# ---------------------------------------------------------------- where things grow
def forest(seed=5):
    """x, y, z, size, turn, kind for every tree outside the fort; kinds: 0 mango 1 neem 2 palm 3 bush 4 flower"""
    r = np.random.default_rng(seed); out = []
    def free(x, y, rad): return all((x - a) ** 2 + (y - b) ** 2 > (rad + q) ** 2 for a, b, q in [(cx, cy, 8.5) for cx, cy, _ in CAMPS] + [(*LAIR, 13), (*NORTH, 17), (*EAST, 8)])
    def sow(n, x0, x1, y0, y1, kinds, size, dens, gap):
        taken = {}
        X, Y = r.uniform(x0, x1, n), r.uniform(y0, y1, n); Z = height(X, Y); D = edge(X, Y); S = shore(X, Y); g = fbm(X, Y, 260, 41, 2.0, 2, 60); st = np.hypot(height(X + 2, Y) - height(X - 2, Y), height(X, Y + 2) - height(X, Y - 2)) / 4
        for x, y, z, d, s, q, t in zip(X, Y, Z, D, S, g, st):
            if d < 5 or z < 1.7 or s < 3 or t > 1.05 or q + dens < r.uniform(0, 1.6) - .8: continue
            c = (int(x // gap), int(y // gap))
            if not free(x, y, 2) or any((x - a) ** 2 + (y - b) ** 2 < gap * gap for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in taken.get((c[0] + i, c[1] + j), ())): continue
            taken.setdefault(c, []).append((x, y)); out.append((x, y, z - .15, r.uniform(*size), r.uniform(0, TAU), int(r.choice(kinds))))
    sow(420, 26, 120, -60, 110, [0, 0, 1, 2, 2, 3, 3, 4], (.75, 1.25), .1, 4.2); sow(260, -130, -44, 50, 130, [0, 1, 2, 3, 3], (.75, 1.25), .1, 4.2)
    sow(5200, -200, 220, 104, 330, [0, 0, 1, 1, 1, 3], (.85, 1.6), 1.0, 5.0); sow(3400, -480, 520, 330, 720, [0, 1, 1], (1.7, 3.0), 1.1, 10); sow(260, 110, 330, -120, 140, [0, 1, 2, 3], (.9, 1.6), .4, 6)
    return np.array(out)


#           x     y      z    size turn kind  plot (0 = always there)
def inside():
    """trees and crops inside the walls"""
    P = [(-16.5, 25.5, 8, .62, 1, 2, 0), (31.5, 20.5, 8, .8, 2, 2, 0), (-33.6, 6, 8, .8, 4, 2, 0), (33.6, 3.5, 8, .72, 5, 0, 0), (-9.5, 38.5, 18, .62, 1, 4, 0), (12.5, 60.5, 18, .60, 1, 4, 0), (-13, 61.5, 18, .62, 3, 0, 0)]
    for s in (-1, 1):
        for i in range(4): P.append((s * (8.2 + i * 3.9), 69.8, 29, .62 + .05 * (i % 2), i, 5, 0))
        P += [(s * 28.0, 95, 29, .8, 2, 0, 0), (s * 27.5, 72.5, 29, .72, 1, 2, 0)]
    P += [(-6.6, 13.0, 8.6, .82, 1, 6, 1), (7.8, 40.2, 18.6, .95, 2, 4, 4)]                       # n1: the banyan, n4: a tree in bloom
    P += [(27.0 + x, 58.5 + y, 18.3, .55 + .1 * (i % 2), i, 5 if i % 2 else 4, 7) for i, (x, y) in enumerate(((-1.75, -1.75), (1.75, -1.75), (1.75, 1.75), (-1.75, 1.75)))]
    return P
