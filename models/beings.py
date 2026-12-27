"""
Everything that moves by itself: people, soldiers, elephants, the dragon. They are sculpted from soft shapes that melt into
one another, then turned into triangles. All of them look to the south (-y). The app moves their limbs.
"""
import math
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
from kit import *

BODY, LEG1, LEG2, ARM1, ARM2, TRUNK, EAR = range(7)          # what a corner belongs to
DYE = (.5, .0, .5)                                            # cloth that gets its colour from the app
SKIN, HAIR, BRASS = rgb("#9a6240"), rgb("#1f1713"), (.85, .8, .75)


class Clay:
    """soft shapes: each one is (distance function, how soft it joins, layer, tint, limb)"""
    def __init__(self): self.s = []

    def pill(self, a, b, r0, r1, lay, tint, limb=0, k=.05, flat=(1, 1, 1)):
        a, b, f = np.array(a, float), np.array(b, float), np.array(flat, float)
        def d(p): q, o = p / f, a / f; e = b / f - o; t = np.clip(((q - o) @ e) / max(e @ e, 1e-9), 0, 1); return (np.linalg.norm(q - o - t[..., None] * e, axis=-1) - (r0 + (r1 - r0) * t)) * f.min()
        self.s.append((d, k, lay, tint, limb)); return self

    def egg(self, c, r, lay, tint, limb=0, k=.05, rz=0.0, rx=0.0, ry=0.0):
        c, r = np.array(c, float), np.array(r, float); cz, sz, cx, sx, cy, sy = math.cos(rz), math.sin(rz), math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry); R = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        def d(p): q = (p - c) @ R; a = np.linalg.norm(q / r, axis=-1); b = np.linalg.norm(q / (r * r), axis=-1); return np.where(b > 1e-9, a * (a - 1) / np.maximum(b, 1e-9), -r.min())
        self.s.append((d, k, lay, tint, limb)); return self

    def field(self, p):
        out = None
        for d, k, *_ in self.s:
            v = d(p)
            if out is None: out = v; continue
            h = np.clip(.5 + .5 * (out - v) / k, 0, 1); out = out * (1 - h) + v * h - k * h * (1 - h)
        return out

    def mesh(self, lo, hi, step, count, paint=None):
        """returns points, triangles, normals, layer, tint, limb"""
        ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing="ij"), -1); v = self.field(g.reshape(-1, 3)).reshape(g.shape[:3])
        P, F, _, _ = marching_cubes(v, 0, spacing=(step,) * 3); P = P + np.array(lo)
        if len(F) > count: P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int64), target_count=count)
        P = P.astype(float); e = step * .5; n = np.stack([self.field(P + np.eye(3)[i] * e) - self.field(P - np.eye(3)[i] * e) for i in range(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; fn = np.cross(b - a, c - a); w = (fn * n[F].mean(1)).sum(1) < 0; F = F.copy(); F[w] = F[w][:, [0, 2, 1]]
        D = np.stack([d(P) for d, *_ in self.s], 1); i = D.argmin(1); return P, F, n, i


def shape(clay, lo, hi, step, count, extra=None, limbs=None):
    """a kit mesh whose lamp byte says which limb a corner belongs to"""
    P, F, n, i = clay.mesh(lo, hi, step, count); m = Mesh(); f = i[F]; own = np.array([np.bincount(t).argmax() for t in f]); S = clay.s; parts = {}
    for t, o in enumerate(own): parts.setdefault(o, []).append(t)
    g = m.group(); P3 = []; N3 = []; L = []; T = []; W = []
    for o, ts in parts.items(): q = F[ts]; P3.append(P[q]); N3.append(n[q]); L += [S[o][2]] * len(ts); T += [S[o][3]] * len(ts); W.append(np.array([S[j][4] for j in i])[q])
    P3, N3, W = np.concatenate(P3), np.concatenate(N3), np.concatenate(W).astype(float); r = {"p": P3, "n": N3, "lay": np.array(L), "tint": np.array(T, float), "limb": W}
    if extra is not None:
        p, _, lay, tint, grp = extra.arrays(); fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9); e = getattr(extra, "limb", 0); r = {"p": np.concatenate([r["p"], p]), "n": np.concatenate([r["n"], np.repeat(fn[:, None], 3, 1)]), "lay": np.concatenate([r["lay"], lay]), "tint": np.concatenate([r["tint"], tint]), "limb": np.concatenate([r["limb"], np.full((len(p), 3), e, float)])}
    return r


def person(kind):
    """man, woman, guard or soldier, 1.72 m tall"""
    c = Clay(); x = Mesh(); x.limb = ARM2; A = CLOTH
    if kind == "woman":
        c.pill((0, .02, 1.02), (0, .02, .04), .13, .25, A, DYE, 0, .06, (1, .9, 1)).pill((0, 0, 1.38), (0, .01, 1.02), .15, .125, A, SAFFRON_(), 0, .05, (1.05, .8, 1))
        c.egg((0, -.02, 1.58), (.088, .10, .115), A, SKIN, 0, .03).egg((0, .045, 1.60), (.125, .12, .15), A, DYE, 0, .03).pill((0, .09, 1.55), (0, .13, 1.0), .12, .14, A, DYE, 0, .05, (1.2, .5, 1))
        for s, l in ((-1, ARM1), (1, ARM2)): c.pill((s * .17, 0, 1.38), (s * .23, -.04, 1.05), .052, .038, A, SKIN, l, .03).pill((s * .23, -.04, 1.05), (s * .20, -.14, .84), .036, .028, A, SKIN, l, .02)
        x.limb = 0
        with x.at(0, .02, 1.72): x.lathe([(.05, 0), (.13, .08), (.14, .16), (.07, .25), (.09, .29)], 8, GOLD, COPPER_())
        return shape(c, (-.5, -.45, -.05), (.5, .45, 1.85), .034, 420, x)
    coat = {"man": IVORY_(), "guard": DYE, "soldier": rgb("#5e1518")}[kind]; hat = {"man": DYE, "guard": SAFFRON_(), "soldier": rgb("#2a2422")}[kind]; low = {"man": IVORY_(), "guard": IVORY_(), "soldier": rgb("#2a2422")}[kind]
    c.pill((0, 0, 1.36), (0, .01, 1.0), .16, .14, A, coat, 0, .05, (1.1, .78, 1)).pill((0, .01, 1.02), (0, .01, .62), .14, .19, A, coat, 0, .05, (1, .85, 1)); c.pill((0, .01, 1.02), (0, .01, .98), .148, .148, A, CRIMSON_() if kind != "soldier" else rgb("#8a6420"), 0, .015, (1.03, .85, 1))
    for s, l, a in ((-1, LEG1, ARM1), (1, LEG2, ARM2)):
        c.pill((s * .085, .01, .86), (s * .09, .0, .10), .088, .052, A, low, l, .03).egg((s * .09, -.05, .045), (.045, .11, .045), A, HAIR, l, .02); c.pill((s * .185, 0, 1.36), (s * .235, .0, 1.08), .058, .045, A, coat, a, .03).pill((s * .235, 0, 1.08), (s * .225, -.10, .86), .042, .034, A, SKIN if kind == "man" else coat, a, .02).egg((s * .225, -.115, .83), (.036, .04, .045), A, SKIN, a, .015)
    c.egg((0, -.015, 1.565), (.085, .10, .118), A, SKIN, 0, .025); c.egg((0, -.095, 1.535), (.05, .03, .02), A, HAIR, 0, .01)
    if kind == "soldier": c.egg((0, .0, 1.66), (.115, .125, .085), GOLD, (.45, .45, .62), 0, .02); c.pill((0, 0, 1.70), (0, 0, 1.86), .05, .008, GOLD, (.45, .45, .62), 0, .03); 
    else: c.egg((0, .01, 1.665), (.135, .145, .075), A, hat, 0, .02).egg((0, .0, 1.72), (.09, .10, .06), A, hat, 0, .02); c.pill((.03, .12, 1.64), (.05, .16, 1.36), .035, .025, A, hat, 0, .02)
    if kind in ("guard", "soldier"):
        with x.at(.225, -.13, 0): x.lathe([(.016, .02), (.014, 2.25)], 5, WOOD); x.lathe([(.0, 2.22), (.05, 2.32), (0, 2.62)], 4, GOLD, (.7, .7, .75))
        if kind == "soldier":
            with x.at(-.27, -.10, 1.02, ry=-math.pi / 2): x.lathe([(.27, 0), (.20, .05), (.07, .09), (0, .13)], 10, GOLD, (.5, .42, .40)); x.lathe([(0, -.01), (.27, 0)][::1], 10, WOOD)
    return shape(c, (-.5, -.4, -.05), (.5, .45, 1.95), .034, 460, x)


def SAFFRON_(): return rgb("#e07b1a")
def COPPER_(): return (.80, .55, .60)
def IVORY_(): return rgb("#efe2c4")
def CRIMSON_(): return rgb("#a3201c")


def elephant(stone=False):
    c = Clay(); g = (1, 1, 1) if stone else rgb("#6f6a68"); L = STONE if stone else CLOTH; r = "#8f1f22"
    c.egg((0, .15, 1.95), (.86, 1.42, .92), L, g, 0, .2).egg((0, 1.05, 1.95), (.74, .75, .86), L, g, 0, .2).egg((0, -1.45, 2.42), (.56, .62, .66), L, g, 0, .22).egg((-.2, -1.62, 2.82), (.27, .3, .26), L, g, 0, .15).egg((.2, -1.62, 2.82), (.27, .3, .26), L, g, 0, .15)
    P = [(0, -1.95, 2.28), (0, -2.34, 1.80), (0, -2.44, 1.20), (0, -2.38, .70), (0, -2.52, .36), (0, -2.74, .42)]; R = [.34, .25, .19, .15, .12, .09]
    for i in range(5): c.pill(P[i], P[i + 1], R[i], R[i + 1], L, g, TRUNK, .10)
    for s in (-1, 1):
        c.egg((s * .74, -1.22, 2.34), (.09, .46, .60), L, g, EAR, .10, rz=s * .5)
        for y, l in ((-.72, LEG1 if s > 0 else LEG2), (1.12, LEG2 if s > 0 else LEG1)): c.pill((s * .46, y, 1.55), (s * .47, y, .24), .37, .27, L, g, l, .14).egg((s * .47, y - .03, .13), (.31, .33, .15), L, g, l, .08)
    c.pill((0, 1.72, 2.2), (0, 1.95, 1.2), .07, .03, L, g, 0, .06); x = Mesh()
    for s in (-1, 1):  # tusks
        with x.at(s * .27, -2.0, 1.92, rx=.62, rz=s * .10): x.lathe([(.0, -1.05), (.05, -.8), (.085, -.3), (.09, .1)], 7, MARBLE)
    if not stone:
        n = 14; Q = lambda y, t, k: (math.sin(t) * .92 * k * math.sqrt(max(.1, 1 - ((y - .15) / 1.9) ** 2)), y, 1.95 + math.cos(t) * .98 * k * math.sqrt(max(.1, 1 - ((y - .15) / 1.9) ** 2)))  # the royal cloth on its back
        for i in range(5):
            y0, y1 = -.72 + i * .36, -.72 + (i + 1) * .36
            for j in range(n): a, b = -1.95 + 3.9 * j / n, -1.95 + 3.9 * (j + 1) / n; t = SAFFRON_() if i in (0, 4) or j in (0, n - 1) else rgb(r); x.quad(Q(y0, b, 1.05), Q(y0, a, 1.05), Q(y1, a, 1.05), Q(y1, b, 1.05), CLOTH, t); x.quad(Q(y0, a, 1.03), Q(y0, b, 1.03), Q(y1, b, 1.03), Q(y1, a, 1.03), CLOTH, t)
        with x.at(0, .15, 2.90): x.cbox(1.35, 1.35, .30, GOLD, (.9, .85, .8), skip=""); 
        with x.at(0, .15, 3.15, s=.62): chhatri(x, .9, 1.35, 4, seg=12, col=.07, lay=GOLD, dome_lay=GOLD)
        with x.at(0, -1.93, 2.62, rx=-.5): x.lathe([(0, .16), (.30, .08), (.0, .0)], 8, GOLD)
        q = shape(c, (-1.3, -3.0, -.1), (1.3, 2.2, 3.4), .085, 2300, x); return q
    return shape(c, (-1.3, -3.0, -.1), (1.3, 2.2, 3.4), .10, 1500, x)


def dragon():
    """wings open, legs drawn up; about 30 m from tip to tip and 24 m long. Limb: 0 body, 1 wing"""
    c = Clay(); H, B = (.62, .30, .26), (1.5, .62, .30); K = ROCK
    S = [(0, -9.2, 2.3), (0, -7.4, 2.35), (0, -5.4, 1.75), (0, -3.4, .85), (0, -1.4, .30), (0, .8, .12), (0, 3.2, .10), (0, 5.6, .18), (0, 8.2, .32), (0, 11.0, .42), (0, 14.4, .30)]; R = [.40, .50, .62, .86, 1.22, 1.34, 1.12, .74, .46, .25, .07]
    for i in range(1, 10): c.pill(S[i], S[i + 1], R[i], R[i + 1], K, H, 0, .35)
    c.egg((0, -8.55, 2.55), (.60, .92, .50), K, H, 0, .3).pill((0, -9.0, 2.46), (0, -10.6, 2.12), .44, .24, K, H, 0, .2, (1.05, 1, .8)).pill((0, -8.7, 2.12), (0, -10.35, 1.60), .32, .16, K, H, 0, .12, (1.05, 1, .7))
    for s in (-1, 1):
        c.egg((s * .34, -9.05, 2.88), (.20, .42, .16), K, H, 0, .12, rx=-.25).pill((s * .32, -8.35, 2.86), (s * .74, -6.7, 3.55), .17, .02, MARBLE, (.30, .26, .24), 0, .08).pill((s * .42, -8.3, 2.45), (s * .95, -7.3, 2.7), .11, .02, MARBLE, (.30, .26, .24), 0, .06)
        c.egg((s * 1.05, -1.0, .75), (.75, 1.3, .62), K, H, 0, .4).egg((s * .95, 3.2, -.35), (.55, 1.1, .62), K, H, 0, .35, rx=.5).pill((s * 1.05, 3.6, -.8), (s * 1.0, 5.0, -.95), .30, .16, K, H, 0, .2).pill((s * 1.0, -1.3, -.55), (s * 1.1, -.2, -1.15), .28, .14, K, H, 0, .2)
        for t in range(3): c.pill((s * (.9 + .12 * t), 5.0, -.95), (s * (.82 + .2 * t), 5.75, -1.25), .09, .02, MARBLE, (.30, .26, .24), 0, .05)
    c.egg((0, -1.0, -.35), (.95, 3.4, .95), K, B, 0, .3); c.pill((0, -4.2, .75), (0, -7.6, 1.85), .60, .38, K, B, 0, .2)
    x = Mesh()
    for i in range(26):  # spikes along the back
        t = i / 25; y = -7.6 + t * 20.6; z = float(np.interp(y, [p[1] for p in S], [p[2] for p in S])) + float(np.interp(y, [p[1] for p in S], R)) * .92; h = .85 * math.sin(math.pi * min(1, .16 + .8 * t)) + .12
        for s in (-1, 1): x.tri(*(((0, y - .32, z - .06), (s * .10, y + .1, z - .06), (0, y + .52, z + h)) if s > 0 else ((s * .10, y + .1, z - .06), (0, y - .32, z - .06), (0, y + .52, z + h))), MARBLE, (.26, .20, .18))
    for s in (-1, 1): x.tri((0, 13.6, .3), (s * 1.0, 14.6, .32), (0, 15.9, .28), CLOTH, rgb("#5a1410")); x.tri((0, 15.9, .28), (s * 1.0, 14.6, .32), (0, 13.6, .3), CLOTH, rgb("#5a1410"))
    for s in (-1, 1):  # eyes like embers
        with x.at(s * .36, -9.12, 2.72): x.lathe([(0, -.10), (.10, 0), (0, .10)], 6, GLOW, (6, 2.2, .5))
    body = shape(c, (-3, -11.2, -2.0), (3, 15.2, 4.4), .15, 3400, x); w = Mesh()
    J = [(1.0, -1.2, .9), (4.8, -2.4, 1.9), (8.4, -4.4, 1.7)]; TIP = [(15.6, -1.6, .9), (14.4, 3.6, .3), (11.2, 6.4, .1), (7.0, 6.9, 0), (1.05, 4.6, .15)]; dark, red = (.55, .26, .22), rgb("#7a1a12")
    def tube(a, b, r0, r1, n=6):
        a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); u = np.cross(d, [0, 0, 1.0]); u /= np.linalg.norm(u); v = np.cross(d, u); q = lambda p, r: [tuple(p + (u * math.cos(TAU * i / n) + v * math.sin(TAU * i / n)) * r) for i in range(n)]; w.ring(q(a, r0), q(b, r1), ROCK, dark, smooth=True)
    for s in (-1, 1):
        M = lambda p: (p[0] * s, p[1], p[2]); tube(M(J[0]), M(J[1]), .42, .26); tube(M(J[1]), M(J[2]), .26, .20); roots = [J[2], J[2], J[2], J[1], J[0]]
        for a, b in zip([J[2]] * 3 + [J[1]], TIP[:4]): tube(M(a), M(b), .14, .03, 5)
        for q in range(4):  # the skin between the fingers
            a0, a1, b0, b1 = (np.array(v, float) for v in (roots[q], TIP[q], roots[q + 1], TIP[q + 1])); nu, nv = 6, 5
            def P(i, j): f, g = i / nu, j / nv; e = 1 - .20 * math.sin(math.pi * g); p = (a0 + (a1 - a0) * f * e) * (1 - g) + (b0 + (b1 - b0) * f * e) * g; p[2] -= .55 * math.sin(math.pi * g) * f; return M(p)
            gr = w.group()
            for i in range(nu):
                for j in range(nv): k = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; w.quad(*(k if s > 0 else k[::-1]), CLOTH, red, grp=gr)
        with w.at(s * J[2][0], J[2][1], J[2][2]): w.lathe([(.18, 0), (0, .9)], 5, MARBLE, (.26, .20, .18))
    p, _, lay, tint, grp = w.arrays(); fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9); r = {"p": p, "n": np.repeat(fn[:, None], 3, 1), "lay": lay, "tint": tint, "limb": np.ones((len(p), 3))}
    return {k: np.concatenate([body[k], r[k]]) for k in body}


def pack(k, name, r):
    """into the file: texture places come from the shape itself, darker underneath"""
    p, n, t = r["p"], r["n"], len(r["p"]); uv = np.where((np.abs(n[..., 2:]) > .7), p[..., :2], np.stack([p[..., 0] + p[..., 1], p[..., 2]], -1)) / np.array([TILE[i] for i in range(len(TILE))])[r["lay"]][:, None, None]
    ao = np.clip(.72 + .28 * n[..., 2], .35, 1); u, inv = np.unique(np.round(r["tint"], 3), axis=0, return_inverse=True); ti = np.array([k.tint(x) for x in u])[inv.reshape(-1)]
    k.mesh(name, p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), np.stack([np.repeat(r["lay"], 3), np.repeat(ti, 3), ao.reshape(-1) * 255, r["limb"].reshape(-1)], 1)); return t
