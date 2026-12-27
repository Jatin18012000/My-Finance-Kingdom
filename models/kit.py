"""
The building kit of the kingdom: walls, arches, domes, balconies and everything else the fort is made of.
Every length is in metres. x = east, y = north, z = up. Nothing here needs Blender, only numpy.

A mesh is a pile of triangles. Each one knows its material (a layer of the shared texture stack, see textures.py),
a tint and a smoothing group. Shapes are written once and placed with "at".
"""
import math
from contextlib import contextmanager
import numpy as np

TAU = math.tau
# layers of the shared texture stack
STONE, CARVE, PLASTER, MARBLE, PAVE, WOOD, ROCK, CLOTH, GOLD, GRASS, GLOW, SOIL, INLAY = range(13)
TILE = {STONE: 4.0, CARVE: 4.0, PLASTER: 5.0, MARBLE: 4.0, PAVE: 4.0, WOOD: 2.0, ROCK: 9.0, CLOTH: 1.5, GOLD: 1.0, GRASS: 6.0, GLOW: 1.0, SOIL: 4.0, INLAY: 4.0}
WHITE = (1.0, 1.0, 1.0)


def rgb(h):
    """'#d8a35c' as linear light, where 1.0 leaves the texture as it is"""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


class Mesh:
    def __init__(self):
        self.chunks = []  # finished pieces: points, texture places, layers, tints, groups
        self._t = []      # single triangles that are not yet a piece
        self.marks = []   # places other things hold on to: lamps, flags, smoke
        self.M = np.eye(4)
        self._g = 0

    def mark(self, kind, x=0, y=0, z=0, size=1.0, tint=WHITE):
        p = self._w([(x, y, z), (x, y - 1, z)])
        self.marks.append({"kind": kind, "at": p[0], "dir": p[1] - p[0], "size": float(size), "tint": tint})

    # ---------- placing ----------
    @contextmanager
    def at(self, x=0, y=0, z=0, rz=0, s=1, sx=None, sy=None, sz=None, rx=0, ry=0):
        old = self.M
        c, d = math.cos(rz), math.sin(rz)
        R = np.array([[c, -d, 0], [d, c, 0], [0, 0, 1.0]])
        if rx:
            c, d = math.cos(rx), math.sin(rx); R = R @ np.array([[1, 0, 0], [0, c, -d], [0, d, c]])
        if ry:
            c, d = math.cos(ry), math.sin(ry); R = R @ np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]])
        T = np.eye(4)
        T[:3, :3] = R @ np.diag([sx or s, sy or s, sz or s]); T[:3, 3] = (x, y, z)
        self.M = old @ T
        try:
            yield self
        finally:
            self.M = old

    def group(self):
        self._g += 1
        return self._g

    def _w(self, pts):
        a = np.asarray(pts, float).reshape(-1, 3)
        return a @ self.M[:3, :3].T + self.M[:3, 3]

    # ---------- triangles ----------
    def _many(self, p, lay, tint, uv, grp):
        """p: (n, 3, 3) in local measures; uv: (n, 3, 2) or None. Only noted down here, worked out together in arrays()"""
        w = self._w(p.reshape(-1, 3)).reshape(-1, 3, 3)
        if self._mirrored():  # keep the outside outside
            w = w[:, [0, 2, 1]]; uv = None if uv is None else uv[:, [0, 2, 1]]
        self._t.append((w, uv, lay, tint, grp))

    def _mirrored(self):
        a = self.M; return a[0, 0] * (a[1, 1] * a[2, 2] - a[1, 2] * a[2, 1]) - a[0, 1] * (a[1, 0] * a[2, 2] - a[1, 2] * a[2, 0]) + a[0, 2] * (a[1, 0] * a[2, 1] - a[1, 1] * a[2, 0]) < 0

    def tri(self, a, b, c, lay, tint=WHITE, uv=None, grp=0):
        self._many(np.array([[a, b, c]], float), lay, tint, None if uv is None else np.array([uv], float), grp)

    def quad(self, a, b, c, d, lay, tint=WHITE, uv=None, grp=0, size=0):
        """a b c d counter-clockwise from outside. size: split into pieces no longer than this, so soft shadows have somewhere to sit"""
        a, b, c, d = (np.asarray(q, float) for q in (a, b, c, d))
        nu = nv = 1
        if size:
            k = float(np.linalg.norm(self.M[:3, 0]))
            nu = max(1, math.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - d)) * k / size)); nv = max(1, math.ceil(max(np.linalg.norm(d - a), np.linalg.norm(c - b)) * k / size))
        def grid(A, B, C, D):
            i, j = np.arange(nu + 1)[:, None, None] / nu, np.arange(nv + 1)[None, :, None] / nv
            g = (A * (1 - i) + B * i) * (1 - j) + (D * (1 - i) + C * i) * j
            p, q, r, s = g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]
            return np.stack([np.stack([p, q, r], 2), np.stack([p, r, s], 2)], 2).reshape(-1, 3, len(A))
        self._many(grid(a, b, c, d), lay, tint, None if uv is None else grid(*(np.asarray(q, float) for q in uv)), grp)

    def box(self, x0, y0, z0, x1, y1, z1, lay, tint=WHITE, skip="b", top=None, size=0):
        """skip: faces to leave out, of t b (top, bottom) n s e w"""
        q = lambda f, *p, l=lay: None if f in skip else self.quad(*p, l, tint, size=size)
        q("s", (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)); q("n", (x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1))
        q("e", (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)); q("w", (x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1))
        q("t", (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), l=lay if top is None else top); q("b", (x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0))

    def cbox(self, w, d, h, lay, tint=WHITE, z=0, skip="b", top=None, size=0):
        self.box(-w / 2, -d / 2, z, w / 2, d / 2, z + h, lay, tint, skip, top, size)

    def poly(self, pts, lay, tint=WHITE, flip=False, uv=None):
        """a flat convex shape as a fan"""
        n = len(pts); P = np.asarray(pts, float); i = np.arange(1, n - 1); t = np.stack([i * 0, i + 1, i], 1) if flip else np.stack([i * 0, i, i + 1], 1)
        self._many(P[t], lay, tint, None if uv is None else np.asarray(uv, float)[t], 0)

    def ring(self, low, high, lay, tint=WHITE, closed=True, uv=None, smooth=False, size=0, grp=None):
        """joins two outlines with the same number of points, both counter-clockwise from above"""
        g = grp if grp is not None else self.group() if smooth else 0
        n = len(low)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            self.quad(low[i], low[j], high[j], high[i], lay, tint, None if uv is None else [uv[0][i], uv[0][i + 1], uv[1][i + 1], uv[1][i]], g, size)

    def lathe(self, prof, n, lay, tint=WHITE, smooth=True, a0=0.0, a1=TAU, rib=None, uv_scale=None, cap=False, tints=None):
        """turns a profile [(radius, height), ...] around the z axis. rib(angle, k) scales the radius: for melon domes"""
        g = self.group() if smooth else 0
        t = uv_scale or TILE[lay]
        full = abs(a1 - a0 - TAU) < 1e-6
        ang = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
        rm = max(r for r, _ in prof) or 1
        turns = max(1, round(rm * abs(a1 - a0) / t)) if full else rm * abs(a1 - a0) / t
        s = 0.0; rows = []; vs = []
        for k, (r, z) in enumerate(prof):
            if k:
                s += math.hypot(r - prof[k - 1][0], z - prof[k - 1][1])
            f = k / max(1, len(prof) - 1)
            rows.append([(math.cos(a) * r * (rib(a, f) if rib else 1), math.sin(a) * r * (rib(a, f) if rib else 1), z) for a in ang]); vs.append(s / t)
        G = np.array(rows, float); u = np.arange(n + 1) * turns / n
        for k in range(len(prof) - 1):
            A, B, C, D = G[k, :-1], G[k, 1:], G[k + 1, 1:], G[k + 1, :-1]; e = lambda x, v: np.stack([x, np.full(n, v)], 1)
            ua, ub, uc, ud = e(u[:-1], vs[k]), e(u[1:], vs[k]), e(u[1:], vs[k + 1]), e(u[:-1], vs[k + 1]); P, Q = [], []
            if prof[k][0] > 1e-6: P.append(np.stack([A, B, C], 1)); Q.append(np.stack([ua, ub, uc], 1))
            if prof[k + 1][0] > 1e-6: P.append(np.stack([A, C, D], 1)); Q.append(np.stack([ua, uc, ud], 1))
            if P: self._many(np.concatenate(P), lay, tints[k] if tints else tint, np.concatenate(Q), g)
        if cap:
            self.poly(rows[-1][:-1] if full else rows[-1], lay, tint)

    def add(self, other):
        """copies another mesh in, placed where this one stands"""
        k = self._g; p, uv, lay, tint, grp = other.arrays(); w = self._w(p.reshape(-1, 3)).reshape(-1, 3, 3)
        if self._mirrored(): w, uv = w[:, [0, 2, 1]], uv[:, [0, 2, 1]]
        if len(w): self.chunks.append((w, uv, lay, tint, np.where(grp > 0, grp + k, 0)))
        self._g += other._g
        for q in other.marks:
            w = self._w([q["at"], q["at"] + q["dir"]]); self.marks.append({**q, "at": w[0], "dir": w[1] - w[0]})

    def arrays(self):
        """everything in one piece"""
        if self._t:
            t, self._t = self._t, []; n = [len(c[0]) for c in t]; w = np.concatenate([c[0] for c in t]); lay = np.repeat([c[2] for c in t], n); tint = np.repeat(np.array([c[3] for c in t], float), n, 0); grp = np.repeat([c[4] for c in t], n)
            free = np.repeat([c[1] is None for c in t], n); uv = np.concatenate([np.zeros((len(c[0]), 3, 2)) if c[1] is None else c[1] for c in t]); a, b = w[:, 1] - w[:, 0], w[:, 2] - w[:, 0]
            f = np.stack([a[:, 1] * b[:, 2] - a[:, 2] * b[:, 1], a[:, 2] * b[:, 0] - a[:, 0] * b[:, 2], a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]], 1); l = np.linalg.norm(f, axis=1); k = l > 1e-9; f = f / np.maximum(l, 1e-12)[:, None]
            uv = np.where(free[:, None, None], box_uv(w, f, np.array([TILE[i] for i in range(len(TILE))])[lay][:, None, None]), uv); self.chunks.append((w[k], uv[k], lay[k], tint[k], grp[k]))
        if len(self.chunks) > 1: self.chunks = [tuple(np.concatenate(c) for c in zip(*self.chunks))]
        return self.chunks[0] if self.chunks else (np.zeros((0, 3, 3)), np.zeros((0, 3, 2)), np.zeros(0, int), np.zeros((0, 3)), np.zeros(0, int))

    def tris(self):
        return len(self.arrays()[0])


_made = {}
def once(f):
    """a part that is used many times is made only once and then copied"""
    def g(m, *a, **k):
        key = (f.__name__, *map(str, a), *(f"{x}={y}" for x, y in sorted(k.items())))
        if key not in _made: _made[key] = Mesh(); _made[key].result = f(_made[key], *a, **k)
        m.add(_made[key]); return _made[key].result
    return g


def box_uv(w, f, t):
    """texture coordinates from the place in the world, so stone courses run level around every corner. w: (n, 3, 3), f: (n, 3)"""
    e = np.stack([-f[:, 1], f[:, 0], np.zeros(len(f))], 1); e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9); up = np.cross(f, e)
    side = np.stack([np.einsum("nij,nj->ni", w, e), np.einsum("nij,nj->ni", w, up)], 2)
    return np.where((np.abs(f[:, 2]) > .82)[:, None, None], w[:, :, :2], side) / t


# ---------------------------------------------------------------- outlines
def circle(r, n, z=0.0, a0=0.0, x=0.0, y=0.0):
    return [(x + r * math.cos(a0 + TAU * i / n), y + r * math.sin(a0 + TAU * i / n), z) for i in range(n)]


def arch(w, spring, rise, foils=7, deep=.10, n=3, tip=.10):
    """the outline of a cusped arch standing on z = 0, from the left foot over the top to the right foot"""
    out = [(-w / 2, 0.0)]
    N = max(2, foils * n * 2 if foils else 14)
    for i in range(N + 1):
        a = math.pi * i / N
        c = 1 - deep * (1 - abs(math.sin(foils * a))) ** 1.6 * (1 if 0 < i < N else 0) if foils else 1
        x = -w / 2 * math.cos(a) * c
        z = spring + rise * (math.sin(a) ** .86) * c + tip * rise * math.exp(-((a - math.pi / 2) / .16) ** 2)
        out.append((x, max(z, spring * (1 if i in (0, N) else 0))))
    out.append((w / 2, 0.0))
    return out


# trim sheet: bands of the carved layer, as (v0, v1) and the height in metres each one has at its true size
BAND = {"petal": (0.0, .125), "bead": (.125, .1875), "flower": (.1875, .4375), "jali": (.4375, .6875), "niche": (.6875, 1.0)}


def band(m, p0, p1, h, kind, lay=CARVE, tint=WHITE, size=3.0):
    """a strip of carving from p0 to p1 (its lower edge, outside to the right of the way), h high"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    v0, v1 = BAND[kind]
    L = float(np.linalg.norm(p1 - p0)); rep = L / TILE[lay] * ((v1 - v0) * TILE[lay] / h)
    up = np.array([0, 0, h])
    e = .003
    m.quad(p0, p1, p1 + up, p0 + up, lay, tint, [(0, v0 + e), (rep, v0 + e), (rep, v1 - e), (0, v1 - e)], size=size)


def band_ring(m, w, d, z, h, kind, out=0.0, lay=CARVE, tint=WHITE, skip=""):
    x, y = w / 2 + out, d / 2 + out
    for f, a, b in (("s", (-x, -y, z), (x, -y, z)), ("e", (x, -y, z), (x, y, z)), ("n", (x, y, z), (-x, y, z)), ("w", (-x, y, z), (-x, -y, z))):
        if f not in skip:
            band(m, a, b, h, kind, lay, tint)


def ledge(m, w, d, z, h, out, lay=STONE, tint=WHITE):
    """a stone course that sticks out around a block"""
    a, b = w / 2, d / 2
    m.box(-a - out, -b - out, z, a + out, b + out, z + h, lay, tint, skip="", size=3.5)


# ---------------------------------------------------------------- parts
@once
def column(m, h, r=.17, lay=STONE, tint=WHITE, n=6):
    """a turned pillar: square foot, vase, slim shaft, spread head"""
    m.cbox(r * 2.7, r * 2.7, h * .07, lay, tint)
    p = [(1.28, .07), (.88, .17), (1.02, .33), (.76, .78), (1.04, .84), (.82, .88), (1.36, .945)] if r > .11 else [(1.2, .07), (.95, .3), (.74, .8), (1.36, .945)]
    m.lathe([(r * a, h * b) for a, b in p], n, lay, tint)
    m.cbox(r * 3.0, r * 3.0, h * .055, lay, tint, z=h * .945, skip="")


def arch_panel(m, w, h, ow, spring, rise, depth=.5, lay=STONE, tint=WHITE, foils=7, fill=GLOW, inner=None, fill_tint=WHITE, frame=0.0, size=2.6, deep=.10, back=False, n=3, z0=0.0):
    """
    A piece of wall, w wide and h high, front at y = 0 looking south, with an arch cut into it.
    fill: what is seen deep inside (GLOW = a dark room that is lit at night), None = you look through
    """
    O = arch(ow, spring, rise, foils, deep, n)
    if z0:
        O = [(x, z + z0) for x, z in O]
    cz = spring + z0
    Q = []
    corner = [math.atan2(h - cz, -w / 2), math.atan2(h - cz, w / 2)]
    for i, (x, z) in enumerate(O):
        if i == 0:
            Q.append((-w / 2, z0)); continue
        if i == len(O) - 1:
            Q.append((w / 2, z0)); continue
        a = math.pi * (1 - (i - 1) / (len(O) - 3))
        c, s = math.cos(a), math.sin(a)
        k = min((w / 2) / abs(c) if abs(c) > 1e-6 else 1e9, (h - cz) / s if s > 1e-6 else 1e9)
        Q.append((c * k, cz + s * k))
    for a in corner:  # the frame needs its two corners exactly
        i = min(range(1, len(Q) - 1), key=lambda j: abs(math.pi * (1 - (j - 1) / (len(O) - 3)) - a)); Q[i] = (math.copysign(w / 2, math.cos(a)), h)
    sides = [(0.0, 1)] + ([(depth, -1)] if back else [])
    for y, s in sides:
        for i in range(len(O) - 1):
            a, b, c, d = (Q[i][0], y, Q[i][1]), (O[i][0], y, O[i][1]), (O[i + 1][0], y, O[i + 1][1]), (Q[i + 1][0], y, Q[i + 1][1])
            m.quad(*((a, b, c, d) if s > 0 else (d, c, b, a)), lay, tint, size=size if i in (0, len(O) - 2) else 0)
    if z0:
        m.quad((-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, z0), (-w / 2, 0, z0), lay, tint, size=size)
    li = lay if inner is None else inner
    g = m.group()
    for i in range(len(O) - 1):  # the inside of the arch
        a, b = O[i], O[i + 1]
        m.quad((a[0], 0, a[1]), (a[0], depth, a[1]), (b[0], depth, b[1]), (b[0], 0, b[1]), li, tint, grp=0 if i in (0, len(O) - 2) else g)
    if z0:
        m.quad((-ow / 2, 0, z0), (ow / 2, 0, z0), (ow / 2, depth, z0), (-ow / 2, depth, z0), li, tint)
    if fill is not None:
        c = (0.0, depth, cz * .55 + z0 * .45)
        for i in range(len(O) - 1):
            m.tri(c, (O[i + 1][0], depth, O[i + 1][1]), (O[i][0], depth, O[i][1]), fill, fill_tint)
        m.tri(c, (O[0][0], depth, O[0][1]), (O[-1][0], depth, O[-1][1]), fill, fill_tint)
    if frame:  # a raised border around the arch
        f = frame; O2 = arch(ow + f * 2, spring, rise + f, 0, 0, n, .06)
        O3 = arch(ow + f * 3.4, spring, rise + f * 1.7, 0, 0, n, .06)
        for A, B, y in ((O2, O3, -.09),):
            for i in range(len(A) - 1):
                a, b, c, d = (B[i][0], y, B[i][1] + z0), (A[i][0], y, A[i][1] + z0), (A[i + 1][0], y, A[i + 1][1] + z0), (B[i + 1][0], y, B[i + 1][1] + z0)
                m.quad(a, b, c, d, lay, tint)
                m.quad((d[0], 0, d[2]), (a[0], 0, a[2]), a, d, lay, tint)
                m.quad((b[0], 0, b[2]), (c[0], 0, c[2]), c, b, lay, tint)


@once
def finial(m, z, s=1.0, n=6):
    """the golden kalash on top of a dome"""
    p = [(.30, 0), (.33, .06), (.10, .18), (.29, .40), (.27, .55), (.07, .74), (.16, .87), (.04, 1.04), (0, 1.62)]
    if s < .5: p = [(.30, 0), (.10, .18), (.30, .45), (.07, .76), (.14, .88), (0, 1.62)]
    m.lathe([(r * s, z + h * s) for r, h in p], n if s < .8 else n + 4, GOLD)


@once
def dome(m, r, z, lay=MARBLE, tint=WHITE, kind="round", n=20, ribs=0, gold=1.0, petals=True, turn=0.0):
    """kind: round (over kiosks) or onion (the great domes)"""
    if kind == "onion":
        p = [(.84, 0), (.94, .12), (1.0, .36), (.96, .58), (.85, .79), (.67, .97), (.46, 1.125), (.25, 1.25), (.055, 1.39)] if r > 1.2 else [(.84, 0), (1.0, .34), (.93, .66), (.67, .97), (.32, 1.21), (.055, 1.39)]
    else:
        p = [(1.0, 0), (.985, .22), (.88, .45), (.68, .66), (.42, .81), (.17, .91), (.05, .985)] if r > 1.2 else [(1.0, 0), (.94, .34), (.68, .66), (.30, .86), (.05, .985)]
    rib = (lambda a, f: 1 + .045 * (abs(math.cos(a * ribs / 2 + turn)) - .5) * min(1, 3 * f + .4) * (1 - f ** 4)) if ribs else None
    m.lathe([(r * a, z + r * b) for a, b in p], n, lay, tint, rib=rib)
    top = z + r * p[-1][1]
    if petals:  # an opened lotus that carries the finial
        m.lathe([(r * .30, top - r * .13), (r * .24, top - r * .045), (r * .10, top - r * .005)], max(8, n // 2), lay, tint)
    finial(m, top - r * .03, r * .30 * gold + .12)
    return top


def eave(m, w, d, z, out=.9, drop=.42, lay=STONE, tint=WHITE, th=.11):
    """the sloping stone roof edge that throws the long shadows of Indian palaces"""
    a, b, A, B = w / 2, d / 2, w / 2 + out, d / 2 + out
    I, O = [(-a, -b, z), (a, -b, z), (a, b, z), (-a, b, z)], [(-A, -B, z - drop), (A, -B, z - drop), (A, B, z - drop), (-A, B, z - drop)]
    lift = lambda L: [(x, y, k + th) for x, y, k in L]
    m.ring(lift(O), lift(I), lay, tint, size=3.5)
    m.ring(O, lift(O), lay, tint)
    for i in range(4):
        j = (i + 1) % 4; m.quad(O[j], O[i], I[i], I[j], lay, tint, size=3.5)


def eave_round(m, r, n, z, out=.55, drop=.28, lay=STONE, tint=WHITE, th=.08, a0=0.0):
    I, O = circle(r, n, z, a0), circle(r + out, n, z - drop, a0)
    lift = lambda L: [(x, y, k + th) for x, y, k in L]
    m.ring(lift(O), lift(I), lay, tint); m.ring(O, lift(O), lay, tint)
    for i in range(n):
        j = (i + 1) % n; m.quad(O[j], O[i], I[i], I[j], lay, tint)


@once
def chhatri(m, r=1.5, hc=2.1, n=4, z=0.0, lay=STONE, tint=WHITE, dome_lay=MARBLE, dome_tint=WHITE, base=.35, ribs=0, kind="round", rail=False, seg=16, col=.13):
    """a domed kiosk on slender pillars"""
    a0 = math.pi / n
    k = r / math.cos(math.pi / n)
    m.ring(circle(k + .28, n, z, a0), circle(k + .28, n, z + base * .55, a0), lay, tint); m.ring(circle(k + .16, n, z + base * .55, a0), circle(k + .16, n, z + base, a0), lay, tint)
    m.poly(circle(k + .28, n, z + base * .55, a0), lay, tint); m.poly(circle(k + .16, n, z + base, a0), lay, tint)
    zt = z + base
    for i in range(n):
        a = a0 + TAU * i / n
        with m.at(math.cos(a) * (k - .08), math.sin(a) * (k - .08), zt, rz=a):
            column(m, hc, col, lay, tint, 6)
    # cusped arches between the pillars, thin as lace
    side = 2 * k * math.sin(math.pi / n)
    for i in range(n):
        a = TAU * i / n + TAU / n / 2 + a0
        with m.at(math.cos(a) * (k * math.cos(math.pi / n) - .06), math.sin(a) * (k * math.cos(math.pi / n) - .06), zt + hc * .62, rz=a + math.pi / 2):
            arch_panel(m, side - .1, hc * .38 + .12, side - col * 3.2, .02, hc * .30, .12, lay, tint, foils=5, fill=None, size=0, n=2, back=True)
            if rail:
                m.box(-side / 2 + col, 0, -hc * .62, side / 2 - col, .08, -hc * .62 + .55, CARVE, tint, skip="b")
    ztop = zt + hc + .1
    eave_round(m, k + .02, n, ztop + .1, .5 + r * .12, .24 + r * .05, lay, tint, a0=a0)
    m.ring(circle(k - .02, n, ztop, a0), circle(k - .02, n, ztop + .28, a0), CARVE, tint, uv=[[(i, BAND["petal"][0]) for i in range(n + 1)], [(i, BAND["petal"][1]) for i in range(n + 1)]])
    m.poly(circle(k - .02, n, ztop + .28, a0), lay, tint)
    m.lathe([(r * .90, ztop + .28), (r * .90, ztop + .40)], seg, lay, tint)
    return dome(m, r * .92, ztop + .38, dome_lay, dome_tint, kind, seg, ribs)


@once
def bangla(m, w, d, z, h=.9, over=.35, lay=STONE, tint=WHITE, n=8, gold=True, k=6):
    """a curved roof whose eaves bend down like a bow"""
    g = m.group(); X = [w / 2 + over, d / 2 + over]
    def P(u, v, lift=0.0):
        x, y = u * X[0], v * X[1]
        bow = .34 * h * (1 - u * u)            # eaves are high in the middle, low at the ends
        return (x, y, z + lift + bow + h * (1 - abs(v) ** 1.7) * (.62 + .38 * (1 - u * u)) - .10 * h)
    for i in range(n):
        for j in range(k):
            u0, u1, v0, v1 = -1 + 2 * i / n, -1 + 2 * (i + 1) / n, -1 + 2 * j / k, -1 + 2 * (j + 1) / k
            m.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), lay, tint, grp=g)
    for i in range(n):  # the edge and the underside
        u0, u1 = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
        for v, s in ((-1, 1), (1, -1)):
            a, b, c, e = P(u0, v, -.09), P(u1, v, -.09), P(u1, v), P(u0, v)
            m.quad(*((a, b, c, e) if s > 0 else (b, a, e, c)), lay, tint)
            i0, i1 = (u0 * w / 2, v * d / 2, z), (u1 * w / 2, v * d / 2, z)
            m.quad(*((b, a, i0, i1) if s > 0 else (a, b, i1, i0)), lay, tint)
    for u, s in ((-1, -1), (1, 1)):
        for j in range(k):
            v0, v1 = -1 + 2 * j / k, -1 + 2 * (j + 1) / k
            a, b, c, e = P(u, v0, -.09), P(u, v1, -.09), P(u, v1), P(u, v0)
            m.quad(*((a, b, c, e) if s > 0 else (b, a, e, c)), lay, tint)
        pts = [(u * w / 2, -d / 2, z)] + [(u * w / 2, v * d / 2, P(u * w / 2 / X[0], v * d / 2 / X[1])[2] - .02) for v in np.linspace(-1, 1, k + 1)] + [(u * w / 2, d / 2, z)]
        m.poly(pts, lay, tint, flip=s > 0)
    if gold:
        for u in (-.62, 0, .62):
            with m.at(*P(u, 0)):
                finial(m, -.04, .34 + .12 * h * (u == 0), 6)


@once
def jharokha(m, w=2.4, h=2.5, d=.95, lay=STONE, tint=WHITE, roof="bangla", dome_lay=MARBLE, dome_tint=WHITE, foot=1.1):
    """a carved balcony that hangs on a wall. The wall is at y = 0, the balcony reaches to the south"""
    # the foot: a bud that opens under the floor
    P = [(0.12, -foot), (.34, -foot * .80), (.62, -foot * .48), (.88, -foot * .20), (1.0, 0)]
    g = 0
    prev = None
    for s, z in P:
        cur = [(-w / 2 * s, 0, z), (-w / 2 * s, -d * s, z), (w / 2 * s, -d * s, z), (w / 2 * s, 0, z)]
        if prev:
            for i in range(3):
                m.quad(prev[i], prev[i + 1], cur[i + 1], cur[i], lay, tint, grp=g)
        prev = cur
    m.box(-w / 2 - .12, -d - .12, 0, w / 2 + .12, 0, .16, lay, tint, skip="n")
    # the pierced railing
    v0, v1 = BAND["jali"]
    for a, b in (((-w / 2, 0), (-w / 2, -d)), ((-w / 2, -d), (w / 2, -d)), ((w / 2, -d), (w / 2, 0))):
        band(m, (*a, .16), (*b, .16), .62, "jali", tint=tint)
    m.box(-w / 2 - .05, -d - .05, .78, w / 2 + .05, 0, .88, lay, tint, skip="n")
    # pillars, arches and the dark room behind
    hc = h - .88
    n = 3 if w >= 2.2 else 1
    for i in range(n + 1):
        x = -w / 2 + .08 + (w - .16) * i / n
        with m.at(x, -d + .08, .88):
            column(m, hc, .085, lay, tint, 6)
    for i in range(n):
        x = -w / 2 + .08 + (w - .16) * (i + .5) / n; sw = (w - .16) / n
        with m.at(x, -d + .03, .88 + hc * .55):
            arch_panel(m, sw, hc * .45, sw - .2, .02, hc * .32, .1, lay, tint, foils=5, fill=None, size=0, n=2)
    for s in (-1, 1):
        with m.at(s * (w / 2 - .03), -d / 2, .88 + hc * .55, rz=s * math.pi / 2):
            arch_panel(m, d - .1, hc * .45, d - .32, .02, hc * .32, .1, lay, tint, foils=5, fill=None, size=0, n=2)
    m.quad((-w / 2 + .1, -.02, .88), (w / 2 - .1, -.02, .88), (w / 2 - .1, -.02, h), (-w / 2 + .1, -.02, h), GLOW)
    m.quad((-w / 2, -.02, h), (-w / 2, -d, h), (w / 2, -d, h), (w / 2, -.02, h), lay, tint)
    if roof == "bangla":
        m.box(-w / 2 - .06, -d - .06, h, w / 2 + .06, 0, h + .14, lay, tint, skip="n")
        with m.at(0, -d / 2, 0):
            bangla(m, w + .1, d + .1, h + .14, .62, .3, lay, tint, 4, True, 4)
    else:
        with m.at(0, -d / 2, 0):
            eave(m, w, d, h + .28, .42, .22, lay, tint, .07)
            m.cbox(w, d, .22, lay, tint, z=h + .2)
        with m.at(0, -d / 2, 0, sy=min(1, d / w * 1.25), sx=1, sz=1):
            dome(m, w * .42, h + .42, dome_lay, dome_tint, n=12)


MERLON = [(-.42, 0), (.42, 0), (.42, .66), (0, 1.22), (-.42, .66)]


@once
def merlon(m, t=.42, k=1.0, lay=STONE, tint=WHITE, back=True):
    """one tooth of the battlements, front to the south"""
    F = [(x * k, 0, z * k) for x, z in MERLON]; B = [(x, t, z) for x, _, z in F]
    m.poly(F, lay, tint)
    if back:
        m.poly(B, lay, tint, flip=True)
    for i in range(1, len(F)):
        j = (i + 1) % len(F)
        if j == 0:
            continue
        m.quad(F[i], B[i], B[j], F[j], lay, tint)
    m.quad(F[-1], B[-1], B[0], F[0], lay, tint)


def merlons(m, p0, p1, gap=1.18, k=1.0, t=.42, lay=STONE, tint=WHITE, back=True):
    """a row of teeth from p0 to p1, the outside to the right of the way"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); v = p1 - p0; L = np.linalg.norm(v[:2])
    n = max(1, round(L / gap)); rz = math.atan2(v[1], v[0])
    for i in range(n):
        x, y, z = p0 + v * (i + .5) / n
        with m.at(x, y, z, rz=rz):
            merlon(m, t, k, lay, tint, back)


def merlon_ring(m, r, z, n, k=1.0, t=.4, lay=STONE, tint=WHITE, a0=0.0, a1=TAU):
    for i in range(n):
        a = a0 + (a1 - a0) * (i + .5) / n
        with m.at(math.cos(a) * r, math.sin(a) * r, z, rz=a + math.pi / 2):
            merlon(m, t, k, lay, tint)


@once
def bastion(m, r, z0, z1, batter=.12, n=20, lay=STONE, tint=WHITE, top=PAVE, teeth=True, slits=True, k=1.0, a0=0.0):
    """a round tower with leaning walls"""
    h = z1 - z0; rb = r + h * batter
    steps = max(2, math.ceil(h / 3.0))
    prof = [(rb + (r - rb) * i / steps, z0 + (h - 1.1) * i / steps) for i in range(steps + 1)]
    m.lathe(prof, n, lay, tint)
    z = z1 - 1.1
    m.lathe([(r, z), (r + .26, z + .10), (r + .26, z + .34), (r + .02, z + .42)], n, lay, tint, smooth=False)
    v0, v1 = BAND["petal"]
    rep = max(6, round(TAU * r / 1.0 / 4))
    g = m.group()
    A, B = circle(r + .03, n, z + .42), circle(r + .03, n, z + 1.1)
    m.ring(A, B, CARVE, tint, uv=[[(rep * i / n, v0 + .003) for i in range(n + 1)], [(rep * i / n, v1 - .003) for i in range(n + 1)]], grp=g)
    m.lathe([(r + .03, z1), (r + .22, z1 + .05), (r + .22, z1 + .2), (r - .5, z1 + .2)], n, lay, tint, smooth=False)
    m.poly(circle(r - .5, n, z1 + .2), top)
    if teeth:
        merlon_ring(m, r + .1, z1 + .2, max(8, round(TAU * r / 1.2)), k, .42, lay, tint)
    if slits:
        for i in range(max(4, n // 4)):
            a = TAU * i / max(4, n // 4) + .3
            zz = z0 + h * .58; rr = rb + (r - rb) * ((zz - z0) / (h - 1.1)) + .03
            with m.at(math.cos(a) * rr, math.sin(a) * rr, zz, rz=a + math.pi / 2):
                m.poly([(-.13, 0, 0), (.13, 0, 0), (.13, 0, 1.0), (0, 0, 1.22), (-.13, 0, 1.0)], GLOW, (.25, .25, .25))


def wall(m, pts, zb, zt, th=2.2, batter=.10, lay=STONE, tint=WHITE, teeth=True, inner=None, size=3.2, k=1.0, top=PAVE, slits=True):
    """
    Battlements along a line of points (x, y), the outside to the right of the way.
    zb / zt: ground outside and top of the walk, one number or one per point. inner: ground inside
    """
    n = len(pts); P = [np.asarray(p, float) for p in pts]
    zb = [zb] * n if np.isscalar(zb) else zb; zt = [zt] * n if np.isscalar(zt) else zt
    inn = [z - 5 for z in zt] if inner is None else [inner] * n if np.isscalar(inner) else inner
    out = []
    for i in range(n):  # the outside direction at every point, mitred at corners
        d0 = P[i] - P[i - 1] if i else P[1] - P[0]; d1 = P[i + 1] - P[i] if i < n - 1 else d0
        o0, o1 = (np.array([d[1], -d[0]]) / np.linalg.norm(d) for d in (d0, d1)); o = o0 + o1; o /= np.linalg.norm(o)
        out.append(o / max(.5, o @ o0))
    v = lambda i, off, z: (*(P[i] + out[i] * off), z)
    for i in range(n - 1):
        j = i + 1; L = np.linalg.norm(P[j] - P[i])
        b0, b1 = (zt[i] - 1.1 - zb[i]) * batter, (zt[j] - 1.1 - zb[j]) * batter
        m.quad(v(i, b0, zb[i]), v(j, b1, zb[j]), v(j, 0, zt[j] - 1.1), v(i, 0, zt[i] - 1.1), lay, tint, size=size)
        # string course, carved band, cap
        for a, b, o0, o1 in ((-1.1, -1.0, 0, .24), (-1.0, -.78, .24, .24), (-.78, -.70, .24, .03)):
            m.quad(v(i, o0, zt[i] + a), v(j, o0, zt[j] + a), v(j, o1, zt[j] + b), v(i, o1, zt[i] + b), lay, tint, size=size * 1.6)
        v0, v1 = BAND["petal"]; rep = L / 4 * (.5 / .7)
        m.quad(v(i, .03, zt[i] - .70), v(j, .03, zt[j] - .70), v(j, .03, zt[j]), v(i, .03, zt[i]), CARVE, tint, [(0, v0 + .003), (rep, v0 + .003), (rep, v1 - .003), (0, v1 - .003)], size=size * 1.6)
        m.quad(v(i, .03, zt[i]), v(j, .03, zt[j]), v(j, .2, zt[j] + .05), v(i, .2, zt[i] + .05), lay, tint)
        m.quad(v(i, .2, zt[i] + .05), v(j, .2, zt[j] + .05), v(j, .2, zt[j] + .2), v(i, .2, zt[i] + .2), lay, tint)
        m.quad(v(i, .2, zt[i] + .2), v(j, .2, zt[j] + .2), v(j, -th, zt[j] + .2), v(i, -th, zt[i] + .2), top, WHITE, size=size)
        # the inside: a low parapet and the plain wall
        m.quad(v(j, -th, inn[j]), v(i, -th, inn[i]), v(i, -th, zt[i] + .2), v(j, -th, zt[j] + .2), lay, tint, size=size)
        if teeth:
            merlons(m, v(i, .12, zt[i] + .2), v(j, .12, zt[j] + .2), k=k, lay=lay, tint=tint)
        if slits:
            c = int(L // 5.5)
            for q in range(c):
                f = (q + .5) / c; h = .60; z0, z1 = zb[i] + (zb[j] - zb[i]) * f, zt[i] + (zt[j] - zt[i]) * f - 1.1
                off = (b0 + (b1 - b0) * f) * (1 - h) + .03; w = P[i] + (P[j] - P[i]) * f; o = out[i] * (1 - f) + out[j] * f; o /= np.linalg.norm(o)
                with m.at(*(w + o * off), z0 + (z1 - z0) * h, rz=math.atan2(o[1], o[0]) + math.pi / 2):
                    m.poly([(-.12, 0, 0), (.12, 0, 0), (.12, 0, .95), (0, 0, 1.15), (-.12, 0, .95)], GLOW, (.25, .25, .25))


def stairs(m, w, n, rise, run, lay=PAVE, tint=WHITE, sides=True, side_lay=STONE):
    """goes up to the north from (0, 0, 0)"""
    for i in range(n):
        y, z = i * run, i * rise
        m.quad((-w / 2, y, z), (w / 2, y, z), (w / 2, y, z + rise), (-w / 2, y, z + rise), lay, tint, size=4)
        m.quad((-w / 2, y, z + rise), (w / 2, y, z + rise), (w / 2, y + run, z + rise), (-w / 2, y + run, z + rise), lay, tint, size=4)
    if sides:
        H, D = n * rise, n * run
        for s in (-1, 1):
            x0, x1 = s * w / 2, s * (w / 2 + .55); a, b = min(x0, x1), max(x0, x1)
            pts = lambda x: [(x, -.4, 0), (x, D, 0), (x, D, H + .75), (x, -.4, .75)]
            m.quad(*(pts(b)), side_lay, tint, size=2.5); m.quad(*(pts(a)[::-1]), side_lay, tint, size=2.5)
            m.quad((a, -.4, 0), (b, -.4, 0), (b, -.4, .75), (a, -.4, .75), side_lay, tint)
            m.quad((a, -.4, .75), (b, -.4, .75), (b, D, H + .75), (a, D, H + .75), side_lay, tint, size=2.5)


# ---------------------------------------------------------------- facades
def storey(m, w, h, bays, z=0.0, lay=PLASTER, tint=WHITE, kind="window", trim=STONE, trim_tint=WHITE, depth=.45, pil=True, seed=0):
    """
    One floor of a palace front, w wide, looking south from y = 0. The lower 12 % is a carved foot, the upper edge a band.
    kind: window, arcade (high open arches), jali (pierced stone), blind (niches)
    """
    bw = w / bays
    zf, zc = z + min(.55, h * .13), z + h - min(.5, h * .12)
    band(m, (-w / 2, -.04, z), (w / 2, -.04, z), zf - z, "petal", tint=trim_tint)
    m.quad((-w / 2, -.04, zf), (w / 2, -.04, zf), (w / 2, 0, zf), (-w / 2, 0, zf), trim, trim_tint)
    band(m, (-w / 2, -.05, zc), (w / 2, -.05, zc), z + h - zc, "bead", tint=trim_tint)
    m.quad((-w / 2, 0, zc), (w / 2, 0, zc), (w / 2, -.05, zc), (-w / 2, -.05, zc), trim, trim_tint)
    H = zc - zf
    rnd = np.random.default_rng(seed + int(w * 10) + int(z * 7))
    for i in range(bays):
        x = -w / 2 + bw * (i + .5)
        with m.at(x, 0, zf):
            lit = float(rnd.choice([.36, .55, .75, 1.0])) if rnd.random() < .78 else .06
            if kind == "arcade":
                arch_panel(m, bw, H, bw * .74, H * .46, H * .36, depth * (2.6 if 0 < i < bays - 1 else .8), lay, tint, 7, GLOW, trim, (lit, lit, lit), size=2.4)
            elif kind == "window":
                arch_panel(m, bw, H, min(bw * .52, H * .42), H * .30, H * .20, depth, lay, tint, 5, GLOW, trim, (lit, lit, lit), frame=.10, size=2.4, z0=H * .17, n=2)
            elif kind == "blind":
                arch_panel(m, bw, H, bw * .70, H * .52, H * .26, .22, lay, tint, 7, trim, trim, trim_tint, size=2.4, n=2)
                band(m, (-bw * .33, .20, H * .06), (bw * .33, .20, H * .06), min(H * .42, 1.25), "niche", tint=trim_tint)
            else:
                arch_panel(m, bw, H, bw * .66, H * .48, H * .28, .3, lay, tint, 7, None, trim, size=2.4, n=2)
                e = .02; v0, v1 = BAND["jali"]; k = bw * .66
                m.quad((-k / 2, .16, 0), (k / 2, .16, 0), (k / 2, .16, H * .84), (-k / 2, .16, H * .84), CARVE, trim_tint, [(0, v0 + .003), (k / 4, v0 + .003), (k / 4, v1 - .003), (0, v1 - .003)])
        if pil and i:
            m.box(-w / 2 + bw * i - .14, -.10, zf, -w / 2 + bw * i + .14, 0, zc, trim, trim_tint, skip="bnt")
    if pil:
        for x in (-w / 2, w / 2 - .2):
            m.box(x, -.10, z, x + .2, 0, z + h, trim, trim_tint, skip="bn")


def block(m, w, d, floors, z=0.0, lay=PLASTER, tint=WHITE, trim=STONE, trim_tint=WHITE, sides="sewn", parapet=True, roof=PAVE, k=.8, eaves=True, seed=0):
    """
    A palace block with a front on every side in "sides". floors: [(height, bays on the wide side, bays on the deep side, kind), ...]
    Returns the height of its roof.
    """
    for f, (h, bx, by, kind) in enumerate(floors):
        for i, s in enumerate("sewn"):
            along, off, rz, bays = {"s": (w, d / 2, 0, bx), "e": (d, w / 2, math.pi / 2, by), "n": (w, d / 2, math.pi, bx), "w": (d, w / 2, -math.pi / 2, by)}[s]
            with m.at(rz=rz):
                with m.at(0, -off, 0):
                    if s in sides:
                        storey(m, along, h, bays, z, lay, tint, kind, trim, trim_tint, seed=seed + f * 5 + i)
                    else:
                        m.quad((-along / 2, 0, z), (along / 2, 0, z), (along / 2, 0, z + h), (-along / 2, 0, z + h), lay, tint, size=2.6)
        z += h
        if eaves:
            eave(m, w, d, z + .14, .85 if f < len(floors) - 1 else .7, .38, trim, trim_tint)
            ledge(m, w, d, z, .16, .10, trim, trim_tint); z += .16
    z += .03
    m.quad((-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z), roof, WHITE, size=2.6)
    if parapet:
        for f, a, b in (("s", (-w / 2, -d / 2), (w / 2, -d / 2)), ("e", (w / 2, -d / 2), (w / 2, d / 2)), ("n", (w / 2, d / 2), (-w / 2, d / 2)), ("w", (-w / 2, d / 2), (-w / 2, -d / 2))):
            merlons(m, (*a, z), (*b, z), .82, k * .72, .22, trim, trim_tint)
    return z
