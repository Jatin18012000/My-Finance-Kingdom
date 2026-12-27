"""
The buildings of the kingdom, made from the kit. x = east, y = north, z = up, in metres; the lake lies at z = 0.
Three terraces climb from the water to the palace: the bazaar and the fields at 8, vault and treasury at 18, the palace at 29.
"""
from kit import *

L1, L2, L3, QUAY = 8.0, 18.0, 29.0, 2.6
CREAM, OCHRE, ROSE, INDIGO, MINT = (1.0, 1.0, 1.0), (1.0, .82, .52), (1.02, .70, .60), (.42, .62, 1.05), (.72, .95, .80)
IRON, BRONZE, COPPER = (.13, .17, .42), (.62, .62, .62), (.80, .55, .60)
CRIMSON, SAFFRON, EMERALD, NAVY, INK, IVORY, MAROON, TURQ = rgb("#a3201c"), rgb("#e07b1a"), rgb("#1c6b45"), rgb("#1f3b78"), rgb("#26201f"), rgb("#efe2c4"), rgb("#5e1518"), rgb("#1f8f92")
PINKST = (1.04, .80, .74)     # rose sandstone
PALE = (1.10, 1.16, 1.42)     # pale sandstone


def lamp(m, x, y, z, h=0.0, size=1.0):
    """a stone post with an oil bowl; h = 0 is only the flame"""
    if h:
        with m.at(x, y, z):
            m.cbox(.5, .5, .25, STONE); m.lathe([(.16, .25), (.11, h * .5), (.15, h * .82), (.34, h - .1), (.36, h)], 8, STONE)
            m.lathe([(.36, h), (.30, h - .06), (0, h - .10)], 8, GOLD, IRON)
    m.mark("lamp", x, y, z + h + .16, size)


def flagpole(m, x, y, z, h=5.0, size=1.0, tint=CRIMSON):
    with m.at(x, y, z):
        m.lathe([(.075, 0), (.05, h)], 6, WOOD); m.lathe([(.0, h - .02), (.12, h + .06), (.13, h + .15), (0, h + .34)], 6, GOLD)
    m.mark("flag", x, y, z + h - .1, size, tint)


# ---------------------------------------------------------------- the great gate
def leaf(m, w=2.62, h=7.6):
    """one wing of the spiked gate: hinge at x = 0, front to the south"""
    m.box(0, 0, 0, w, .24, h, WOOD, (.95, .9, .85), skip="", size=2.5)
    for z in (.25, 1.55, 2.85, 4.15, 5.45, 6.75):
        m.box(.04, -.05, z, w - .04, 0, z + .24, GOLD, IRON, skip="n", size=3)
    m.box(0, -.07, 0, .16, 0, h, GOLD, IRON, skip="n"); m.box(w - .16, -.07, 0, w, 0, h, GOLD, IRON, skip="n")
    for r in range(5):
        for c in range(4):
            with m.at(.42 + c * (w - .84) / 3, -.02, 1.02 + r * 1.3 - .04 + .06):
                m.cbox(.30, .10, .30, GOLD, BRONZE, z=-.15, skip="")
                g = m.group()
                for k in range(6):  # the spike
                    a, b = TAU * k / 6, TAU * (k + 1) / 6
                    m.tri((math.cos(b) * .10, -.05, math.sin(b) * .10), (math.cos(a) * .10, -.05, math.sin(a) * .10), (0, -.46, .02), GOLD, IRON, grp=g)
    with m.at(w - .42, -.10, 3.62):  # ring to knock with
        for k in range(10):
            a, b = TAU * k / 10, TAU * (k + 1) / 10
            for r0, r1 in ((.17, .24),):
                m.quad((math.cos(a) * r0, 0, math.sin(a) * r0 - .2), (math.cos(b) * r0, 0, math.sin(b) * r0 - .2), (math.cos(b) * r1, -.05, math.sin(b) * r1 - .2), (math.cos(a) * r1, -.05, math.sin(a) * r1 - .2), GOLD)
                m.quad((math.cos(a) * r1, -.05, math.sin(a) * r1 - .2), (math.cos(b) * r1, -.05, math.sin(b) * r1 - .2), (math.cos(b) * r0, 0, math.sin(b) * r0 - .2), (math.cos(a) * r0, 0, math.sin(a) * r0 - .2), GOLD)


def gate(m):
    """Hathi Pol: the elephant gate. Its threshold is at (0, -9, QUAY)"""
    W, H = 19.0, 14.4
    with m.at(0, -9.6, QUAY):
        # the tall niche with the door in it
        arch_panel(m, 9.4, 11.2, 7.3, 6.5, 3.0, 1.5, STONE, PINKST, 9, None, STONE, frame=.26, deep=.07)
        with m.at(0, 1.5, 0):
            arch_panel(m, 7.6, 10.4, 5.0, 4.9, 2.1, 7.2, STONE, CREAM, 7, None, STONE, frame=.16, back=True)
        for s in (-1, 1):
            band(m, (s * 3.05 - .5, 1.44, 5.7), (s * 3.05 + .5, 1.44, 5.7), 1.0, "flower"); band(m, (s * 3.05 - .5, 1.44, .5), (s * 3.05 + .5, 1.44, .5), 1.25, "niche")
        # both sides: a carved niche below, a balcony above
        for s in (-1, 1):
            with m.at(s * 7.1, 0, 0):
                m.box(-2.4, -.25, 0, 2.4, 0, .7, STONE, PINKST, skip="nb")
                with m.at(0, 0, .7):
                    arch_panel(m, 4.8, 5.0, 3.0, 2.6, 1.2, .55, STONE, CREAM, 7, PLASTER, STONE, OCHRE, frame=.14)
                band(m, (-2.4, -.06, 5.7), (2.4, -.06, 5.7), .8, "flower", tint=PINKST)
                m.quad((-2.4, -.06, 6.5), (2.4, -.06, 6.5), (2.4, 0, 6.5), (-2.4, 0, 6.5), STONE); m.quad((-2.4, 0, 5.7), (2.4, 0, 5.7), (2.4, -.06, 5.7), (-2.4, -.06, 5.7), STONE)
                m.quad((-2.4, 0, 6.5), (2.4, 0, 6.5), (2.4, 0, 11.2), (-2.4, 0, 11.2), STONE, PINKST, size=1.6)
                with m.at(0, 0, 7.5):
                    jharokha(m, 2.7, 2.6, 1.1, STONE, CREAM)
        band(m, (-W / 2, -.12, 11.2), (W / 2, -.12, 11.2), .95, "flower"); m.quad((-W / 2, 0, 11.2), (W / 2, 0, 11.2), (W / 2, -.12, 11.2), (-W / 2, -.12, 11.2), STONE); m.quad((-W / 2, -.12, 12.15), (W / 2, -.12, 12.15), (W / 2, 0, 12.15), (-W / 2, 0, 12.15), STONE)
        for i in range(9):  # the little windows of the guards
            with m.at(-W / 2 + W / 9 * (i + .5), 0, 12.15):
                arch_panel(m, W / 9, H - 12.15, .95, .95, .42, .35, STONE, CREAM, 5, GLOW, STONE, (.7,) * 3, z0=.35, n=2)
        # behind and on top
        for x0, x1 in ((-W / 2, -3.8), (3.8, W / 2)):
            m.quad((x1, 8.7, -3), (x0, 8.7, -3), (x0, 8.7, H), (x1, 8.7, H), STONE, size=3)
        m.quad((3.8, 8.7, 10.4), (-3.8, 8.7, 10.4), (-3.8, 8.7, H), (3.8, 8.7, H), STONE, size=3)
        for s in (-1, 1):
            q = [(s * W / 2, 0, -3), (s * W / 2, 8.7, -3), (s * W / 2, 8.7, H), (s * W / 2, 0, H)]; m.quad(*(q if s > 0 else q[::-1]), STONE, size=3)
        with m.at(0, 4.35, 0):
            eave(m, W, 8.7, H + .16, .9, .42); ledge(m, W, 8.7, H, .16, .1)
        z = H + .2
        m.quad((-W / 2, 0, z), (W / 2, 0, z), (W / 2, 8.7, z), (-W / 2, 8.7, z), PAVE, size=2.6)
        merlons(m, (-W / 2, .1, z), (W / 2, .1, z), 1.05, .8, .34); merlons(m, (W / 2, 8.6, z), (-W / 2, 8.6, z), 1.05, .8, .34)
        # the drum house: three arches under a curved roof
        with m.at(0, 4.2, z):
            m.cbox(8.4, 4.2, .5, STONE, PINKST)
            for i in range(4):
                for y in (-1.6, 1.6):
                    with m.at(-3.6 + i * 2.4, y, .5):
                        column(m, 2.7, .16, STONE, CREAM, 8)
            for y, r in ((-1.75, 0), (1.75, math.pi)):
                for i in range(3):
                    with m.at(-2.4 + i * 2.4, y, 2.1, rz=r):
                        arch_panel(m, 2.4, 1.35, 2.0, .05, .95, .18, STONE, CREAM, 7, None, size=0, n=2)
            m.cbox(8.0, 4.0, .22, STONE, z=3.4, skip="")
            bangla(m, 8.2, 4.2, 3.62, 1.5, .75, STONE, PINKST, 10)
        for s in (-1, 1):
            with m.at(s * 7.6, 1.9, z):
                chhatri(m, 1.05, 1.75, 4, ribs=0, seg=14)
            lamp(m, s * 3.4, -.9, 0, 1.9, 1.2)
            for x, y in ((4.7, -3.0), (2.9, -4.4)):
                with m.at(s * x, y, 0): m.cbox(.62, .62, .3, STONE, PINKST); m.lathe([(.20, .3), (.13, .9), (.18, 1.5), (.40, 1.75), (.44, 1.86)], 10, STONE); m.lathe([(.44, 1.86), (.36, 1.79), (0, 1.74)], 10, GOLD); m.mark("pin", 0, 0, 2.02, 1.0)
    # the two great towers
    for s in (-1, 1):
        with m.at(s * 12.7, -7.6, 0):
            bastion(m, 4.3, -1.6, QUAY + 15.2, .10, 24, tint=CREAM)
            for zz in (5.2, 10.4):
                m.lathe([(4.3 + (17.8 - 1.1 - zz) * .1, zz), (4.52 + (17.8 - 1.1 - zz) * .1, zz + .1), (4.52 + (17.8 - 1.1 - zz) * .1, zz + .42), (4.28 + (17.8 - 1.1 - zz) * .1, zz + .52)], 24, STONE, PINKST, smooth=False)
            with m.at(0, 0, QUAY + 15.4):
                chhatri(m, 2.35, 2.7, 8, kind="onion", ribs=16, seg=24, col=.16)
                m.mark("lamp", 0, 0, 1.2, 1.6)
            flagpole(m, 0, 0, QUAY + 15.4 + 6.6, 3.4, 1.15, CRIMSON)


def elephant_plinth(m):
    m.cbox(3.4, 2.2, .35, STONE, PINKST); m.cbox(3.0, 1.8, 1.2, STONE, z=.35)
    for s, a, b in (("s", (-1.5, -.9), (1.5, -.9)), ("e", (1.5, -.9), (1.5, .9)), ("w", (-1.5, .9), (-1.5, -.9))):
        n = {"s": (0, -.03), "e": (.03, 0), "w": (-.03, 0)}[s]; band(m, (a[0] + n[0], a[1] + n[1], .6), (b[0] + n[0], b[1] + n[1], .6), .6, "flower")
    m.cbox(3.3, 2.1, .16, STONE, PINKST, z=1.55, skip="")


# ---------------------------------------------------------------- walls, terraces, stairs
def floor(m, pts, z, lay=PAVE, tint=WHITE, cell=1.7, holes=()):
    """a paved terrace: pts is a convex outline (counter-clockwise); holes are boxes (x0, y0, x1, y1) that stay open"""
    P = np.array(pts, float); y0, y1 = P[:, 1].min(), P[:, 1].max()
    def span(y):
        xs = []
        for i in range(len(P)):
            a, b = P[i], P[(i + 1) % len(P)]
            if (a[1] - y) * (b[1] - y) <= 0 and a[1] != b[1]:
                xs.append(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))
        return (min(xs), max(xs)) if xs else (0, 0)
    ys = sorted({y0, y1, *(float(q[1]) for q in P), *(h[1] for h in holes), *(h[3] for h in holes)}); rows = []
    for a, b in zip(ys, ys[1:]):
        k = max(1, round((b - a) / cell)); rows += [a + (b - a) * i / k for i in range(k)]
    rows.append(ys[-1])
    for a, b in zip(rows, rows[1:]):
        (l0, r0), (l1, r1) = span(a + 1e-6), span(b - 1e-6)
        cut = sorted({q for h in holes if h[1] <= a + 1e-6 and h[3] >= b - 1e-6 for q in (h[0], h[2])})
        xs = [(l0, l1)] + [(c, c) for c in cut] + [(r0, r1)]
        for (p0, p1), (q0, q1) in zip(xs, xs[1:]):
            mid = (p0 + q0) / 2
            if any(h[0] < mid < h[2] and h[1] <= a + 1e-6 and h[3] >= b - 1e-6 for h in holes):
                continue
            n = max(1, round((q0 - p0) / cell))
            for i in range(n):
                f, g = i / n, (i + 1) / n
                m.quad((p0 + (q0 - p0) * f, a, z), (p0 + (q0 - p0) * g, a, z), (p1 + (q1 - p1) * g, b, z), (p1 + (q1 - p1) * f, b, z), lay, tint)


BREACH = (24.5, -3.4)          # here the wall breaks when an EMI is missed
SOUTH = [(16.6, -4.5), (21.6, -3.84), (27.6, -3.03), (35, -2)]


def niches(m, p0, p1, z, h, w=3.4, tint=CREAM):
    """a row of blind arches on a retaining wall"""
    p0, p1 = np.array(p0, float), np.array(p1, float); L = np.linalg.norm(p1 - p0); n = max(1, int(L // w)); rz = math.atan2(*(p1 - p0)[::-1])
    for i in range(n):
        x, y = p0 + (p1 - p0) * (i + .5) / n
        with m.at(x, y, z, rz=rz):
            arch_panel(m, L / n, h, w * .62, h * .46, h * .22, .5, STONE, tint, 7, PLASTER, STONE, OCHRE, frame=.12, n=2)


def walls(m):
    wall(m, [(-35, -2), (-16.6, -4.5)], -1.6, 9.4, inner=L1)
    wall(m, [SOUTH[0], SOUTH[1]], -1.6, 9.4, inner=L1); wall(m, [SOUTH[2], SOUTH[3]], -1.6, 9.4, inner=L1)
    wall(m, [(35, -2), (38.5, 16), (36.5, 34)], [-1.6, .5, 3], 9.4, inner=L1); wall(m, [(-36.5, 34), (-38.5, 16), (-35, -2)], [1, -1, -1.6], 9.4, inner=L1)
    wall(m, [(36.5, 34), (33, 66)], [3, 12], 19.4, inner=L2); wall(m, [(-33, 66), (-36.5, 34)], [11, 1], 19.4, inner=L2)
    wall(m, [(33, 66), (30, 102)], [12, 20], 30.4, inner=L3); wall(m, [(-30, 102), (-33, 66)], [20, 11], 30.4, inner=L3); wall(m, [(30, 102), (-30, 102)], 20, 30.4, inner=L3)
    # the two retaining walls between the terraces: niches below, battlements above
    for x0, x1 in ((-36, -4.6), (4.6, 36)):
        niches(m, (x0, 34), (x1, 34), L1, 7.4, 4.0)
        band(m, (x0, 33.94, L1 + 7.4), (x1, 33.94, L1 + 7.4), .9, "flower"); m.quad((x0, 33.94, L1 + 8.3), (x1, 33.94, L1 + 8.3), (x1, 34, L1 + 8.3), (x0, 34, L1 + 8.3), STONE)
        wall(m, [(x0, 34), (x1, 34)], L1 + 8.29, 19.0, th=.6, batter=0, inner=L2, slits=False, k=.85)
    for x0, x1 in ((-32.6, -5.2), (5.2, 32.6)):
        niches(m, (x0, 66), (x1, 66), L2, 8.0, 4.2)
        band(m, (x0, 65.94, L2 + 8.0), (x1, 65.94, L2 + 8.0), .9, "flower"); m.quad((x0, 65.94, L2 + 8.9), (x1, 65.94, L2 + 8.9), (x1, 66, L2 + 8.9), (x0, 66, L2 + 8.9), STONE)
        wall(m, [(x0, 66), (x1, 66)], L2 + 8.89, 30.0, th=.6, batter=0, inner=L3, slits=False, k=.85)
    for s in (-1, 1):
        with m.at(s * 35, -2): bastion(m, 5.0, -1.8, 11.6, n=24)
        with m.at(s * 38.5, 16): bastion(m, 3.4, -1.8 if s < 0 else 0, 10.8, n=18)
        with m.at(s * 36.5, 34): bastion(m, 4.2, -1 if s < 0 else 2, 21.4, .07, n=22)
        with m.at(s * 33, 66): bastion(m, 4.0, 9, 32.4, .06, n=22)
        with m.at(s * 30, 102): bastion(m, 3.8, 18, 32.4, .08, n=20)
        for x, y, z, r in ((35, -2, 11.8, 2.0), (36.5, 34, 21.6, 1.7), (33, 66, 32.6, 1.7)):
            with m.at(s * x, y, z): chhatri(m, r, 2.2, 8, kind="onion" if y < 0 or y == 66 else "round", ribs=14 if y < 0 or y == 66 else 0, seg=20)
        flagpole(m, s * 35, -2, 11.8 + 5.7, 3.0, 1.0, SAFFRON); flagpole(m, s * 33, 66, 32.6 + 5.0, 3.0, 1.0, CRIMSON)


def breach_whole(m):
    wall(m, [SOUTH[1], SOUTH[2]], -1.6, 9.4, inner=L1)


def breach_broken(m):
    """the same piece of wall after a missed EMI"""
    r = np.random.default_rng(5); a, b = np.array(SOUTH[1]), np.array(SOUTH[2]); n = 9; d = (b - a) / n; o = np.array([d[1], -d[0]]); o /= np.linalg.norm(o)
    top = [9.0, 8.2, 5.4, 3.0, 1.7, 2.4, 4.6, 7.4, 9.2]
    for i in range(n):
        p, q = a + d * i, a + d * (i + 1); h0 = top[i] + r.uniform(-.4, .4); h1 = h0 + r.uniform(-.6, .6)
        f, g = lambda c, z: (*(c + o * max(0, (8 - z) * .10)), z), lambda c, z: (*(c - o * 2.2), z)
        m.quad(f(p, -1.6), f(q, -1.6), f(q, h1), f(p, h0), STONE, (.80, .76, .74), size=1.6); m.quad(g(q, -1.6), g(p, -1.6), g(p, h0 - .5), g(q, h1 - .4), STONE, (.7, .66, .64), size=2)
        m.quad(f(p, h0), f(q, h1), g(q, h1 - .4), g(p, h0 - .5), ROCK, (1.0, .9, .8), size=1.2)
        for c, hh, s in ((p, h0, 1), (q, h1, -1)):
            quad = [f(c, -1.6), f(c, hh), g(c, hh - .5), g(c, -1.6)]; m.quad(*(quad if s > 0 else quad[::-1]), ROCK, (1.0, .88, .76), size=1.6)
    for i in range(46):  # fallen stones on both sides
        t = r.normal(.5, .20); k = r.choice([-1, 1], p=[.35, .65]); off = abs(r.normal(0, 1.0)) * 3.0; c = a + (b - a) * t + o * (k * off + (1.2 if k > 0 else -2.4)); s = r.uniform(.35, 1.1)
        z = max(-1.2, 3.2 - off * 1.35) if k > 0 else L1 - .1
        with m.at(c[0], c[1], z, rz=r.uniform(0, 6), rx=r.uniform(-.6, .6), ry=r.uniform(-.6, .6)):
            m.cbox(s * 1.4, s, s * .8, STONE, (.86, .82, .8), z=-.2, skip="")
    m.mark("smoke", *(a + (b - a) * .45), 3.2, 1.5); m.mark("smoke", *(a + (b - a) * .7), 4.5, 1.0)


def terraces(m):
    floor(m, [(-34.6, .4), (-16.4, -2), (16.4, -2), (34.6, .4), (37.4, 16), (36, 34), (-36, 34), (-37.4, 16)], L1, holes=[(-32, 23, -23, 32), (-4.8, 19.4, 4.8, 34)])
    floor(m, [(-35.6, 34), (35.6, 34), (32.4, 66), (-32.4, 66)], L2, holes=[(-5.2, 52.6, 5.2, 66), (-4.8, 34, 4.8, 34.4)])
    floor(m, [(-32.4, 66), (32.4, 66), (29.4, 101.4), (-29.4, 101.4)], L3)
    # the two great stairs on the axis of the fort
    with m.at(0, 19.6, L1): stairs(m, 8.4, 40, .25, .36)
    with m.at(0, 52.8, L2): stairs(m, 9.2, 44, .25, .30)
    for x, y, z in ((5.0, 19.0, L1), (5.5, 52.2, L2)):
        for s in (-1, 1): lamp(m, s * x, y, z, 2.1, 1.1)
    # the passage behind the gate climbs to the first terrace
    with m.at(0, -.9, QUAY): stairs(m, 7.0, 22, L1 / 22 - QUAY / 22, .30, sides=False)
    m.box(-9.5, -.9, -1.6, -3.5, 5.8, L1, STONE, skip="tb", size=3); m.box(3.5, -.9, -1.6, 9.5, 5.8, L1, STONE, skip="tb", size=3)
    # a free arch at the head of the first stair
    with m.at(0, 35.2, L2):
        for x, w, h in ((0, 5.0, 6.4), (-4.6, 4.2, 5.2), (4.6, 4.2, 5.2)):
            with m.at(x, -.6, 0): arch_panel(m, w, h, w * .72, h * .48, h * .24, 1.2, MARBLE, CREAM, 7, None, MARBLE, frame=.12, back=True)
        for s in (-1, 1):
            q = [(s * 6.7, -.6, 0), (s * 6.7, .6, 0), (s * 6.7, .6, 5.2), (s * 6.7, -.6, 5.2)]; m.quad(*(q if s > 0 else q[::-1]), MARBLE)
            q = [(s * 2.5, -.6, 5.2), (s * 2.5, .6, 5.2), (s * 2.5, .6, 6.4), (s * 2.5, -.6, 6.4)]; m.quad(*(q if s > 0 else q[::-1]), MARBLE)
            with m.at(s * 4.6, 0, 0): eave(m, 4.2, 1.2, 5.4, .55, .25, STONE, PINKST); m.cbox(4.2, 1.2, .2, STONE, z=5.2); 
            with m.at(s * 5.6, 0, 5.4): chhatri(m, .62, 1.2, 4, seg=12, col=.08)
            band(m, (s * 4.6 - 2.1, -.64, 4.35), (s * 4.6 + 2.1, -.64, 4.35), .7, "flower", INLAY)
        band(m, (-2.5, -.64, 5.45), (2.5, -.64, 5.45), .8, "flower", INLAY)
        eave(m, 5.0, 1.2, 6.62, .6, .28, STONE, PINKST); m.cbox(5, 1.2, .24, STONE, z=6.4); bangla(m, 4.6, 1.5, 6.7, 1.0, .5, MARBLE, CREAM, 8)


def quay(m):
    """the landing before the gate, with steps that go down into the lake"""
    z = QUAY; X = 14.5
    n = 13; run, rise = .62, .32
    floor(m, [(-X, -21), (X, -21), (X, -6), (-X, -6)], z, cell=1.6)
    for i in range(n):  # steps on three sides, one course deeper each time
        a, b = i * run, (i + 1) * run; z0, z1 = z - (i + 1) * rise, z - i * rise
        P = lambda o: [(-X - o, -6, 0), (-X - o, -21 - o, 0), (X + o, -21 - o, 0), (X + o, -6, 0)]
        A, B = P(a), P(b); lift = lambda L, h: [(x, y, h) for x, y, _ in L]
        t = (.96, .94, .92) if i < 8 else (.62, .66, .60)
        for k in range(3):
            m.quad(lift(A, z0)[k], lift(A, z0)[k + 1], lift(A, z1)[k + 1], lift(A, z1)[k], PAVE, t, size=4); m.quad(lift(B, z0)[k], lift(B, z0)[k + 1], lift(A, z0)[k + 1], lift(A, z0)[k], PAVE, t, size=4)
    for s in (-1, 1):
        with m.at(s * (X + 1.6), -22.6, 0):  # kiosks that stand in the water
            m.lathe([(3.1, -2.2), (2.7, z - .1), (3.0, z), (3.0, z + .3)], 16, STONE, CREAM, smooth=False); m.poly(circle(3.0, 16, z + .3), PAVE)
            with m.at(0, 0, z + .3): chhatri(m, 1.75, 2.4, 8, ribs=0, seg=18, rail=False)
            m.mark("lamp", 0, 0, z + 1.5, 1.4)
        with m.at(s * 6.6, -12.6, z): elephant_plinth(m)
        for y in (-13.5, -17.5): lamp(m, s * 11.5, y, z, 1.9, 1.0)
    for x in (-9, 0, 9): m.mark("diya", x, -21.4, z + .05, .5)


# ---------------------------------------------------------------- the palace grows with the level
def palace(k):
    m = Mesh(); H = 3.4
    if k == 1:
        with m.at(0, 85, L3):
            for x0, x1 in ((-27.5, -4.6), (4.6, 27.5)):
                niches(m, (x0, -11.5), (x1, -11.5), 0, H - .9, 2.9); band(m, (x0, -11.55, H - .9), (x1, -11.55, H - .9), .62, "flower"); m.box(x0 - .1, -11.75, H - .28, x1 + .1, -11, H, STONE, PINKST, skip="n", size=3); m.quad((x0, -11.55, H - .28), (x1, -11.55, H - .28), (x1, -11.5, H - .28), (x0, -11.5, H - .28), STONE)
            for s in (-1, 1):
                q = [(s * 27.5, -11.5, 0), (s * 27.5, 14, 0), (s * 27.5, 14, H), (s * 27.5, -11.5, H)]; m.quad(*(q if s > 0 else q[::-1]), STONE, size=2.6); q = [(s * 4.6, -11.5, 0), (s * 4.6, -6.5, 0), (s * 4.6, -6.5, H), (s * 4.6, -11.5, H)]; m.quad(*(q[::-1] if s > 0 else q), STONE)
                merlons(m, (s * 16.05 - 11.4, -11.4, H), (s * 16.05 + 11.4, -11.4, H), .95, .55, .22); lamp(m, s * 5.4, -10.6, H, 1.8, 1.1)
            m.quad((27.5, 14, 0), (-27.5, 14, 0), (-27.5, 14, H), (27.5, 14, H), STONE, size=5); floor(m, [(-27.5, -11.5), (27.5, -11.5), (27.5, 14), (-27.5, 14)], H, cell=2.4, holes=[(-4.6, -11.5, 4.6, -6.5)])
            with m.at(0, -11.6, 0): stairs(m, 8.1, 14, H / 14, .36)
    with m.at(0, 85, L3 + H, s=1.08):
        if k == 1:
            m.cbox(20, 15, 1.1, STONE, PINKST, top=PAVE, size=2.6); band_ring(m, 20, 15, .3, .6, "petal", .03)
            with m.at(0, -9.6, 0): stairs(m, 6, 5, .22, .42)
            with m.at(0, .4, 1.1):
                z = block(m, 15, 10, [(5.0, 5, 3, "arcade"), (4.2, 5, 3, "window")], seed=1)
                with m.at(0, -5, 5.7): jharokha(m, 3.0, 2.9, 1.3)
                m.roof = z
            flagpole(m, 0, 3.4, 1.1 + 9.7, 5.5, 1.5, EMERALD)
            for s in (-1, 1): lamp(m, s * 4.0, -8.3, 0, 2.2, 1.2)
        if k == 2:
            for s in (-1, 1):
                with m.at(s * 14.6, 1.2, 0):
                    m.cbox(12, 11.4, 1.1, STONE, PINKST, top=PAVE, size=2.6)
                    with m.at(0, .2, 1.1):
                        z = block(m, 10.6, 9.4, [(5.0, 4, 3, "window")], seed=4 + s, sides="sen" if s > 0 else "swn")
                        with m.at(s * -.0, -4.7, 1.7): jharokha(m, 2.5, 2.7, 1.1)
                        for x in (-1, 1):
                            with m.at(x * 4.0, -3.4, z): chhatri(m, .95, 1.6, 4, seg=12, col=.1)
            with m.at(0, .4, 1.1 + 9.72):
                for s in (-1, 1):
                    with m.at(s * 6.3, -3.8, 0): chhatri(m, 1.05, 1.8, 4, seg=14, col=.1)
        if k == 3:
            with m.at(0, 1.0, 1.1 + 9.72):
                z = block(m, 11.4, 7.2, [(4.2, 5, 3, "arcade")], lay=MARBLE, trim=STONE, trim_tint=PINKST, seed=9)
                with m.at(0, 0, z):
                    m.cbox(6.4, 4.4, .4, STONE, PINKST); bangla(m, 6.2, 4.2, .4, 1.6, .7, MARBLE, CREAM, 10)
                for s in (-1, 1):
                    with m.at(s * 4.7, -2.6, z): chhatri(m, .85, 1.5, 4, seg=12, col=.09)
            for s in (-1, 1):
                with m.at(s * 23.4, -4.4, 0):
                    bastion(m, 3.3, 0, 13.5, .06, 20, teeth=False)
                    for zz in (4.2, 8.2):
                        for q in range(5):
                            a = -math.pi / 2 + (q - 2) * .62
                            with m.at(math.cos(a) * (3.42 + (12.4 - zz) * .06), math.sin(a) * (3.42 + (12.4 - zz) * .06), zz, rz=a + math.pi / 2): arch_panel(m, 1.2, 2.1, .7, 1.2, .5, .02, STONE, CREAM, 5, GLOW, STONE, (.8,) * 3, n=1)
                    with m.at(0, 0, 13.7): chhatri(m, 2.6, 2.6, 8, kind="onion", ribs=16, seg=24, col=.15)
                    m.mark("lamp", 0, 0, 14.9, 1.5)
        if k == 4:
            for s in (-1, 1):
                with m.at(s * 14.6, 1.8, 1.1 + 5.2):
                    z = block(m, 8.8, 7.4, [(4.2, 3, 2, "arcade")], lay=PLASTER, seed=12 + s)
                    with m.at(0, 0, z): m.cbox(4.6, 3.6, .3, STONE, PINKST); bangla(m, 4.6, 3.6, .3, 1.3, .6, STONE, PINKST, 8)
                    for x in (-1, 1):
                        with m.at(x * 3.4, -2.7, z): chhatri(m, .8, 1.4, 4, seg=12, col=.08)
            with m.at(0, 11.0, 0):
                z = block(m, 11, 8, [(8.0, 3, 2, "window"), (6.4, 3, 2, "window"), (4.6, 3, 2, "window"), (4.0, 5, 3, "arcade")], seed=20)
                for s in (-1, 1):
                    with m.at(s * 3.6, -4, 15.8): jharokha(m, 2.2, 2.6, 1.0)
                    for y in (-1, 1):
                        with m.at(s * 4.4, y * 2.9, z): chhatri(m, .85, 1.5, 4, seg=12, col=.09)
                flagpole(m, 0, 0, z, 6.0, 1.7, EMERALD)
        if k == 5:
            with m.at(0, 11.0, 23.9):
                m.lathe([(3.9, 0), (3.9, .5), (3.5, .6), (3.5, 2.5), (3.9, 2.7), (3.9, 3.0), (3.4, 3.1)], 24, MARBLE, smooth=False)
                for q in range(12):
                    with m.at(rz=TAU * q / 12):
                        with m.at(0, -3.55, .62): arch_panel(m, 1.4, 1.85, .9, .95, .5, .02, MARBLE, CREAM, 5, GLOW, MARBLE, (1,) * 3, n=1)
                dome(m, 4.3, 3.0, MARBLE, CREAM, "onion", 36, 20, 1.5)
                m.lathe([(4.02, 2.98), (4.15, 3.12), (4.02, 3.26)], 36, GOLD)
            for s in (-1, 1):
                with m.at(s * 14.6, 11.2, 0):
                    z = block(m, 9, 7, [(7.0, 3, 2, "window"), (4.6, 3, 2, "arcade")], seed=31 + s)
                    with m.at(0, 0, z): m.lathe([(2.7, 0), (2.7, 1.2), (2.9, 1.3), (2.6, 1.5)], 20, MARBLE, smooth=False); dome(m, 2.8, 1.4, GOLD, CREAM, "onion", 28, 16, 1.2)
                    for x in (-1, 1):
                        with m.at(x * 3.5, -2.5, z): chhatri(m, .8, 1.4, 4, seg=12, col=.08)
                with m.at(s * 24.6, 7.0, 0):
                    z = block(m, 6.0, 13.0, [(4.6, 2, 4, "arcade")], seed=40 + s, lay=MARBLE)
                    for y in (-1, 0, 1):
                        with m.at(0, y * 4.6, z): chhatri(m, 1.05, 1.7, 4, seg=14, col=.1, dome_lay=GOLD)
                flagpole(m, s * 23.4, -4.4, 13.7 + 7.2, 2.8, 1.1, EMERALD)
    return m


def scaffold(m):
    """beside the palace while it can still grow"""
    r = np.random.default_rng(3)
    for s in (-1, 1):
        with m.at(s * 24.2, 84, L3 + 3.4):
            for x in (-2.4, 0, 2.4):
                for y in (-1.4, 1.4): m.box(x - .07, y - .07, 0, x + .07, y + .07, 7.4, WOOD, (1.5, 1.3, 1.0))
            for z in (2.3, 4.7, 7.0):
                m.box(-2.7, -1.6, z, 2.7, 1.6, z + .1, WOOD, (1.6, 1.4, 1.1), skip=""); m.box(-2.7, -1.6, z + .9, 2.7, -1.5, z + 1.0, WOOD, (1.5, 1.3, 1.0), skip="")
            for i in range(7):
                with m.at(r.uniform(-3, 3), r.uniform(-4.5, -2.4), 0, rz=r.uniform(0, 3)): m.cbox(1.1, .6, r.uniform(.4, 1.0), STONE, CREAM, skip="b")
            m.quad((-2.7, -1.66, 2.4), (.4, -1.66, 2.4), (.4, -1.66, 6.4), (-2.7, -1.66, 6.4), CLOTH, IVORY, size=1.5); m.quad((.4, -1.64, 2.4), (-2.7, -1.64, 2.4), (-2.7, -1.64, 6.4), (.4, -1.64, 6.4), CLOTH, IVORY, size=1.5)


# ---------------------------------------------------------------- vault and treasury
def vault(m):
    """the round strong house of the money that is left this month: at the origin, door to the south"""
    m.lathe([(8.6, 0), (8.6, .45), (8.1, .5), (8.1, .9), (7.6, .95)], 32, STONE, PINKST, smooth=False); m.poly(circle(7.6, 32, .95), PAVE)
    R = 6.3
    m.lathe([(R + .75, .9), (R + .35, 3.4), (R + .05, 6.2)], 32, STONE)
    for z, w in ((3.3, .5), (6.2, .55)):
        m.lathe([(R + .30 - (z - 3.3) * .1, z), (R + .62 - (z - 3.3) * .1, z + .1), (R + .62 - (z - 3.3) * .1, z + w), (R + .2 - (z - 3.3) * .1, z + w + .1)], 32, STONE, PINKST, smooth=False)
    n = 32; v0, v1 = BAND["flower"]
    A, B = circle(R + .04, n, 6.85), circle(R + .04, n, 7.85); m.ring(A, B, CARVE, uv=[[(10 * i / n, v0 + .003) for i in range(n + 1)], [(10 * i / n, v1 - .003) for i in range(n + 1)]], smooth=True)
    for q in range(12):
        a = TAU * q / 12 + TAU / 24
        if abs(math.sin(a) + 1) < .06: continue
        with m.at(math.cos(a) * (R + .56), math.sin(a) * (R + .56), 1.0, rz=a + math.pi / 2):
            m.box(-.32, -.28, 0, .32, .3, 5.6, STONE, CREAM, skip="nb", size=2); m.cbox(.9, .9, .2, STONE, PINKST, z=5.4, skip="")
    with m.at(0, 0, 0): eave_round(m, R + .05, 32, 8.2, .95, .42); 
    m.lathe([(R - .1, 8.2), (R - .1, 8.75), (R + .15, 8.85), (R + .15, 9.1), (R - .4, 9.15)], 32, STONE, CREAM, smooth=False)
    merlon_ring(m, R - .05, 9.12, 26, .62, .24)
    dome(m, R - .55, 9.1, GOLD, (1.0, 1.0, 1.0), "onion", 44, 24, 1.7)
    m.lathe([(R - 1.05, 9.05), (R - .85, 9.3), (R - 1.0, 9.6)], 44, MARBLE)
    with m.at(0, -R - .95, .95):  # the door
        m.box(-2.5, 0, 0, 2.5, 1.6, 5.9, STONE, PINKST, skip="nbs", size=2)
        arch_panel(m, 5.0, 5.9, 3.3, 2.9, 1.35, .7, STONE, PINKST, 7, None, frame=.16)
        m.quad((-1.7, .68, 0), (1.7, .68, 0), (1.7, .68, 4.6), (-1.7, .68, 4.6), WOOD, (.9, .8, .7))
        for z in (.4, 1.5, 2.6, 3.7): m.box(-1.6, .58, z, 1.6, .68, z + .26, GOLD, (.95, .92, .85), skip="n")
        with m.at(0, .56, 2.15):  # a wheel of gold as its lock
            g = m.group()
            for i in range(20):
                a, b = TAU * i / 20, TAU * (i + 1) / 20; P = lambda t, r, y: (math.cos(t) * r, y, math.sin(t) * r)
                m.quad(P(b, .75, 0), P(a, .75, 0), P(a, .66, -.18), P(b, .66, -.18), GOLD, grp=g); m.quad(P(b, .66, -.18), P(a, .66, -.18), P(a, .30, -.10), P(b, .30, -.10), GOLD, grp=g); m.tri(P(b, .30, -.10), P(a, .30, -.10), (0, -.30, 0), GOLD, grp=g)
        eave(m, 5.0, 1.2, 6.1, .5, .24, STONE, PINKST); bangla(m, 4.8, 1.8, 6.05, .95, .4, STONE, CREAM, 8)
        with m.at(0, -2.9, -.95): stairs(m, 3.6, 4, .24, .5)
    for s in (-1, 1):
        lamp(m, s * 3.2, -9.6, 0, 2.0, 1.2)
        with m.at(s * 8.6, -4.8, 0): m.lathe([(1.35, 0), (1.35, 1.3), (1.5, 1.4), (1.2, 1.5)], 12, STONE, PINKST, smooth=False); m.poly(circle(1.2, 12, 1.5), PAVE); m_ch(m, 0, 0, 1.5)


def m_ch(m, x, y, z, r=.8):
    with m.at(x, y, z): chhatri(m, r, 1.5, 4, seg=12, col=.09)


def chest(m, s=1.0):
    with m.at(s=s):
        m.cbox(1.5, .9, .62, WOOD, (1.2, 1.0, .85))
        for x in (-.62, 0, .62): m.box(x - .07, -.48, 0, x + .07, .48, .64, GOLD, skip="b")
        g = m.group()
        for i in range(6):  # the open lid
            a, b = math.pi * i / 6, math.pi * (i + 1) / 6; P = lambda t, x: (x, .45 + .30 - math.cos(t) * .42 * .5, .62 + .55 + math.sin(t) * .30)
            m.quad(P(a, -.75), P(a, .75), P(b, .75), P(b, -.75), WOOD, (1.2, 1.0, .85), grp=g); m.quad(P(b, -.75), P(b, .75), P(a, .75), P(a, -.75), WOOD, (.6, .5, .4))


def hoard(m, r=2.0, h=.9, seed=1, chests=2):
    """a heap of gold"""
    R = np.random.default_rng(seed); n = 14; g = m.group(); rows = []
    for k, (a, b) in enumerate(((1, 0), (.86, .22), (.62, .55), (.34, .84), (.10, .99))): rows.append([(math.cos(TAU * i / n) * r * a * (1 + R.uniform(-.07, .07)), math.sin(TAU * i / n) * r * a * (1 + R.uniform(-.07, .07)), h * b * (1 + R.uniform(-.05, .05))) for i in range(n)])
    for k in range(4): m.ring(rows[k], rows[k + 1], GOLD, grp=g)
    m.poly(rows[4], GOLD)
    for i in range(int(26 * r)):  # single coins on top
        a, q = R.uniform(0, TAU), math.sqrt(R.uniform(.02, 1.25)); z = h * max(0, 1 - q) ** .8 * .98
        with m.at(math.cos(a) * r * q, math.sin(a) * r * q, z + .03, rz=R.uniform(0, 6), rx=R.uniform(-.7, .7), ry=R.uniform(-.7, .7)): m.lathe([(.13, 0), (.13, .035)], 8, GOLD, smooth=False, cap=True)
    for i in range(chests):
        a = math.pi * (.25 + i * 1.5 / max(1, chests - 1)) if chests > 1 else -.6
        with m.at(math.cos(a) * r * .95, math.sin(a) * r * .7 + .3, 0, rz=R.uniform(-.5, .5)): chest(m, .95); m.lathe([(.55, .60), (.35, .82), (0, .92)], 8, GOLD)


def vault_gold(m):
    for s in (-1, 1):
        with m.at(s * 4.6, -9.2, .02): hoard(m, 1.45, .95, 3 + s, 1)


def treasury(k):
    """what you own: grows from a foundation to a hall of marble and gold. At the origin, front to the south"""
    m = Mesh()
    if k == 0:
        m.cbox(15.4, 12.4, .5, STONE, PINKST, top=PAVE, size=2.6); m.cbox(14.4, 11.4, .5, STONE, z=.5, top=PAVE, size=2.6); band_ring(m, 14.4, 11.4, .52, .44, "bead", .02)
        with m.at(0, -7.6, 0): stairs(m, 4.4, 4, .25, .42)
    if k == -1:  # still empty: cut stones, a frame of wood
        r = np.random.default_rng(8)
        for i in range(14):
            with m.at(r.uniform(-6, 6), r.uniform(-4.5, 4.5), 1.0, rz=r.uniform(0, 3)): m.cbox(1.3, .7, r.uniform(.4, 1.1), MARBLE, skip="b")
        for x in (-4, 0, 4):
            for y in (-3, 3): m.box(x - .09, y - .09, 1, x + .09, y + .09, 4.4, WOOD, (1.5, 1.3, 1.0))
        m.box(-4.4, -3.1, 4.2, 4.4, -2.9, 4.4, WOOD, (1.5, 1.3, 1.0), skip=""); m.box(-4.4, 2.9, 4.2, 4.4, 3.1, 4.4, WOOD, (1.5, 1.3, 1.0), skip="")
    if k == 1:
        with m.at(0, .3, 1.0):
            m.cbox(8.0, 6.6, .3, MARBLE); H = 3.7
            for i in range(4):
                for y in (-2.9, 2.9):
                    with m.at(-3.6 + i * 2.4, y, .3): column(m, H, .2, MARBLE, CREAM, 10)
            for x in (-3.6, 3.6):
                with m.at(x, 0, .3): column(m, H, .2, MARBLE, CREAM, 10)
            for y, rz in ((-3.0, 0), (3.0, math.pi)):
                for i in range(3):
                    with m.at(-2.4 + i * 2.4, y, .3 + H * .52, rz=rz): arch_panel(m, 2.4, H * .48 + .1, 1.95, .1, 1.35, .22, MARBLE, CREAM, 9, None, size=0, back=True)
            for x, rz in ((-3.7, -math.pi / 2), (3.7, math.pi / 2)):
                for y in (-1.45, 1.45):
                    with m.at(x, y, .3 + H * .52, rz=rz): arch_panel(m, 2.9, H * .48 + .1, 2.4, .1, 1.35, .22, MARBLE, CREAM, 9, None, size=0, back=True)
            z = .3 + H + .1; eave(m, 7.6, 6.2, z + .16, .95, .42, MARBLE); m.cbox(7.6, 6.2, .55, MARBLE, z=z); band_ring(m, 7.6, 6.2, z + .2, .36, "petal", .02, INLAY); z += .55
            m.lathe([(2.5, z), (2.5, z + .7), (2.7, z + .8), (2.4, z + .95)], 28, MARBLE, smooth=False); dome(m, 2.6, z + .85, MARBLE, CREAM, "onion", 32, 18, 1.4)
            for x in (-1, 1):
                for y in (-1, 1): m_ch(m, x * 3.1, y * 2.45, z, .6)
            with m.at(0, 1.6, .3): hoard(m, 1.2, .8, 11, 1)
            m.mark("lamp", 0, -.4, 2.0, 1.5)
    if k == 2:
        for s in (-1, 1):
            with m.at(s * 5.5, .3, 1.0):
                z = block(m, 2.9, 7.4, [(4.0, 1, 3, "arcade")], lay=MARBLE, trim=MARBLE, trim_tint=(.97, .94, .88), seed=50 + s, parapet=False)
                band_ring(m, 2.9, 7.4, z - .02, .34, "petal", .05, INLAY)
                for y in (-2.5, 2.5): m_ch(m, 0, y, z, .85)
            with m.at(s * 5.0, -4.9, 1.0): hoard(m, .9, .6, 20 + s, 1)
    if k == 3:
        with m.at(0, 4.9, 1.0):
            z = block(m, 14, 2.6, [(6.6, 7, 1, "arcade")], lay=MARBLE, trim=GOLD, trim_tint=(.95, .9, .8), seed=60, parapet=False)
            for x in (-5.4, 0, 5.4):
                with m.at(x, 0, z): m.lathe([(1.35 if x else 1.7, 0), (1.35 if x else 1.7, .5)], 20, MARBLE); dome(m, 1.4 if x else 1.9, .45, GOLD, CREAM, "onion", 24, 14, 1.0)
        for s in (-1, 1):
            with m.at(s * 6.9, -5.9, 0): m.lathe([(.5, 0), (.5, .4), (.22, .6), (.18, 4.4), (.42, 4.8)], 12, MARBLE); m.lathe([(0, 4.75), (.42, 5.0), (.5, 5.4), (.3, 5.85), (0, 6.0)], 12, GOLD)
            with m.at(s * 2.6, -5.2, 1.0): hoard(m, 1.1, .85, 30 + s, 1)
    return m


# ---------------------------------------------------------------- bazaar, fields, houses, temple
def awning(m, w, d, z, tint, drop=.55, stripe=IVORY):
    n = max(3, round(w / .55))
    for i in range(n):
        a, b = -w / 2 + w * i / n, -w / 2 + w * (i + 1) / n; t = tint if i % 2 else stripe
        sag = lambda f: -.16 * math.sin(math.pi * f)
        for j in range(3):
            f, g = j / 3, (j + 1) / 3; y0, y1 = -d / 2 + d * f, -d / 2 + d * g; z0, z1 = z - drop * (1 - f) + sag(f), z - drop * (1 - g) + sag(g)
            q = [(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)]; m.quad(*q, CLOTH, t); m.quad(*q[::-1], CLOTH, tuple(.6 * v for v in t))
        c = (a + b) / 2; m.poly([(a, -d / 2, z - drop), (c, -d / 2 - .03, z - drop - .34), (b, -d / 2, z - drop)], CLOTH, t); m.poly([(a, -d / 2, z - drop), (c, -d / 2 - .03, z - drop - .34), (b, -d / 2, z - drop)], CLOTH, t, flip=True)


def pot(m, r=.3, h=.55, lay=STONE, tint=(1.0, .62, .5), n=9):
    m.lathe([(r * .55, 0), (r, h * .38), (r * .92, h * .62), (r * .5, h * .82), (r * .62, h)], n, lay, tint)


def stall(m, tint, seed):
    r = np.random.default_rng(seed); w, d = 3.3, 2.5
    for x in (-w / 2, w / 2):
        for y, h in ((-d / 2, 2.25), (d / 2, 2.85)): m.box(x - .06, y - .06, 0, x + .06, y + .06, h, WOOD, (1.4, 1.2, 1.0))
    awning(m, w + .5, d + .7, 2.85, tint)
    m.box(-w / 2 + .1, -d / 2 + .1, 0, w / 2 - .1, -d / 2 + 1.0, .8, WOOD, (1.3, 1.1, .9), skip="b"); m.box(-w / 2, -d / 2, .8, w / 2, -d / 2 + 1.1, .88, WOOD, (1.6, 1.35, 1.1), skip="b")
    what = r.integers(0, 3)
    for i in range(5):
        x = -w / 2 + .42 + i * (w - .84) / 4
        with m.at(x, -d / 2 + .55, .88):
            if what == 0:  # spices in heaps
                m.lathe([(.30, 0), (.32, .12)], 9, WOOD, (1.8, 1.5, 1.1)); m.lathe([(.29, .10), (.16, .34), (0, .50)], 9, CLOTH, [SAFFRON, CRIMSON, rgb("#c9a227"), rgb("#6f8f2f"), rgb("#8a4b20")][i])
            elif what == 1: pot(m, .26, .5, *((STONE, (1.0, .62, .5)) if i % 2 else (GOLD, COPPER)))
            else:  # rolls of cloth
                for q in range(3):
                    with m.at(0, .22 - q * .24, .12 + .0 * q, ry=math.pi / 2): m.lathe([(.11, -.26), (.11, .26)], 7, CLOTH, [CRIMSON, TURQ, SAFFRON, EMERALD, NAVY, rgb("#b0427a")][(i + q) % 6], cap=True)


def market(m):
    """the bazaar of the daily expenses: around (20, 15), size 24 x 18"""
    T = [CRIMSON, SAFFRON, TURQ, EMERALD, rgb("#b0427a"), NAVY]
    for i in range(6):
        with m.at(-9.6 + i * 3.85, 5.6, 0): stall(m, T[i % 6], 10 + i)
        if i != 2:
            with m.at(-9.6 + i * 3.85, -4.4, 0, rz=.06 * (i % 3 - 1)): stall(m, T[(i + 3) % 6], 30 + i)
    # a well under a canopy in the middle, a cart, sacks and jars
    with m.at(-1.6, -.2, 0):
        m.lathe([(1.35, 0), (1.35, .75), (1.0, .8), (1.0, .2)], 14, STONE, PINKST, smooth=False); m.poly(circle(1.0, 14, .3), GLOW, (.5, .7, .8))
        for s in (-1, 1): m.box(s * 1.15 - .08, -.08, .7, s * 1.15 + .08, .08, 2.6, WOOD, (1.3, 1.1, .9))
        m.box(-1.3, -.09, 2.5, 1.3, .09, 2.7, WOOD, (1.3, 1.1, .9), skip="")
    with m.at(7.2, .4, 0, rz=.4):
        m.box(-1.5, -.8, .75, 1.5, .8, .9, WOOD, (1.4, 1.2, .95), skip=""); m.box(-1.5, -.85, .9, 1.5, -.75, 1.4, WOOD, (1.4, 1.2, .95), skip="b"); m.box(-1.5, .75, .9, 1.5, .85, 1.4, WOOD, (1.4, 1.2, .95), skip="b"); m.box(1.5, -.5, .78, 3.4, -.4, .88, WOOD, skip=""); m.box(1.5, .4, .78, 3.4, .5, .88, WOOD, skip="")
        for y in (-.95, .95):
            with m.at(0, y, .72, rx=math.pi / 2): m.lathe([(.72, -.06), (.72, .06)], 14, WOOD, (1.1, .95, .8), smooth=False, cap=True); m.lathe([(.58, .07), (.2, .07)], 14, WOOD, (.7, .6, .5), smooth=False)
        for i in range(5):
            with m.at(-1.1 + i * .55, (-1) ** i * .3, .95): m.lathe([(.34, 0), (.42, .25), (.30, .55), (.12, .66), (.18, .74)], 8, CLOTH, (.62, .5, .33))
    r = np.random.default_rng(2)
    for i in range(16):
        with m.at(r.uniform(-11, 11), r.choice([-2.4, 3.3, 7.6]) + r.uniform(-.4, .4), 0):
            pot(m, r.uniform(.22, .42), r.uniform(.45, .8)) if i % 3 else m.lathe([(.36, 0), (.44, .25), (.32, .55), (.12, .66), (.18, .74)], 8, CLOTH, (.62, .5, .33))
    for x in (-11.8, 11.8): lamp(m, x, .4, 0, 2.2, 1.2)
    for i in range(5): m.mark("lamp", -7.7 + i * 3.85, 4.4, 2.1, .7)


def field(m, w, d, tint=(.9, .7, .55)):
    """furrows, and channels of water between them; the crop itself is planted by the app"""
    m.cbox(w + .5, d + .5, .34, STONE, PINKST, top=SOIL, size=2.2); n = round(w / .9)
    for i in range(n):
        x = -w / 2 + w * (i + .5) / n; g = m.group()
        for a, b, z0, z1 in ((-.40, -.12, .33, .50), (-.12, .12, .50, .50), (.12, .40, .50, .33)): m.quad((x + a, -d / 2 + .1, z0), (x + b, -d / 2 + .1, z1), (x + b, d / 2 - .1, z1), (x + a, d / 2 - .1, z0), SOIL, tint, grp=g, size=3)
        m.poly([(x - .40, -d / 2 + .1, .33), (x + .40, -d / 2 + .1, .33), (x + .12, -d / 2 + .1, .5), (x - .12, -d / 2 + .1, .5)], SOIL, tint)


FIELDS = [(-6.6, 4.4, 10.4, 6.2), (5.4, 4.4, 10.4, 6.2), (-6.6, -4.4, 10.4, 6.6), (5.4, -4.4, 10.4, 6.6)]


def farm(m):
    """the fields of the monthly investments: around (-21, 11.5), size 25 x 17"""
    for x, y, w, d in FIELDS:
        with m.at(x, y, 0): field(m, w, d)
    with m.at(-.6, .2, 0):  # a small tower that lifts the water
        m.lathe([(1.5, 0), (1.35, 1.6), (1.5, 1.7), (1.5, 1.95), (1.2, 2.0)], 12, STONE, CREAM, smooth=False); m.poly(circle(1.2, 12, 2.0), PAVE)
        with m.at(0, 0, 2.0): chhatri(m, .85, 1.5, 4, seg=12, col=.09, dome_lay=STONE, dome_tint=PINKST)
    for s in (-1, 1):
        with m.at(s * 9.6 - .6, .1, 0): m.lathe([(.34, 0), (.44, .3), (.4, .42)], 8, STONE, (1.0, .62, .5)); 


def stepwell(m):
    """a stair that goes down to the water on all sides: hole (-32..-23, 23..32) in the first terrace"""
    w, steps = 9.0, 5; rise = 1.1; run = .72
    for i in range(steps):
        a, b = w / 2 - i * run, w / 2 - (i + 1) * run; z0, z1 = -i * rise, -(i + 1) * rise
        for r in range(4):
            with m.at(rz=r * math.pi / 2):
                m.quad((a, a, z1), (-a, a, z1), (-a, a, z0), (a, a, z0), STONE, CREAM if i % 2 else PINKST, size=2, uv=None)
                m.quad((-b, b, z1), (b, b, z1), (a, a, z1), (-a, a, z1), PAVE, size=2)
                n = max(1, int(a * 2 / 1.5))  # small double stairs, the pattern these wells are famous for
                for q in range(n):
                    x = -a + a * 2 * (q + .5) / n
                    for t in range(3):
                        for s in (-1, 1): m.box(x + s * (.12 + t * .16) - .08, a - .34, z1, x + s * (.12 + t * .16) + .08, a, z1 + rise * (1 - (t + .5) / 3.2), STONE, (.95, .9, .85), skip="nb")
    m.lathe([(w / 2 + .1, 0), (w / 2 + .1, .01)], 4, STONE, a0=math.pi / 4, a1=math.pi / 4 + TAU)
    for r in range(4):
        with m.at(rz=r * math.pi / 2): m.box(-w / 2 - .4, -w / 2 - .4, 0, w / 2, -w / 2, .55, STONE, PINKST, skip="b", size=2.4)
    with m.at(0, w / 2 + .1, .55): arch_panel(m, 6.6, 3.6, 1.6, 1.7, .8, .5, STONE, CREAM, 7, GLOW, frame=.1); bangla(m, 6.6, 1.2, 3.6, .9, .4, STONE, PINKST, 8)


def granary(m):
    """what the employer puts aside: a round store of stone"""
    m.cbox(7.2, 7.2, .5, STONE, PINKST, top=PAVE, size=2.4)
    for x, y in ((-1.7, 1.2), (1.8, 1.2)):
        with m.at(x, y, .5): m.lathe([(1.55, 0), (1.7, 1.2), (1.6, 3.2), (1.7, 3.4), (1.75, 3.6)], 18, PLASTER, OCHRE); m.lathe([(2.05, 3.5), (1.1, 4.7), (.35, 5.5), (0, 5.7)], 18, STONE, PINKST); finial(m, 5.55, .5); m.lathe([(1.72, 1.9), (1.74, 2.15)], 18, GOLD, COPPER)
    with m.at(0, -1.9, .5):
        for x in (-2.6, 0, 2.6):
            with m.at(x, -1.0, 0): column(m, 2.4, .12)
        m.cbox(6.0, 2.4, .16, STONE, z=2.4, skip=""); eave(m, 6.0, 2.4, 2.7, .45, .25)
        for i in range(8):
            with m.at(-2.4 + i * .68, .3 + .25 * (i % 2), 0): m.lathe([(.36, 0), (.45, .25), (.32, .55), (.12, .66), (.18, .74)], 8, CLOTH, (.66, .54, .36))


def house(kind):
    """town houses of merchants. Front to the south, about 8 x 7"""
    m = Mesh(); tint = [OCHRE, INDIGO, ROSE, CREAM][kind]; tr = [PINKST, CREAM, CREAM, PINKST][kind]
    m.cbox([8.6, 7.6, 9.0, 9.6][kind], [7.6, 7.2, 7.4, 8.4][kind], .45, STONE, PINKST, top=PAVE, size=2.4)
    with m.at(0, .2, .45):
        if kind == 0:
            z = block(m, 7.4, 6.2, [(3.5, 3, 2, "arcade"), (3.2, 3, 2, "window")], tint=tint, trim_tint=tr, seed=70, eaves=True)
            with m.at(0, -3.1, 4.3): jharokha(m, 2.3, 2.4, .95)
            m_ch(m, 2.4, 1.6, z, .85)
        elif kind == 1:
            z = block(m, 6.4, 5.8, [(3.4, 3, 2, "window"), (3.1, 3, 2, "window"), (2.8, 3, 2, "window")], tint=tint, trim_tint=tr, seed=71, eaves=False)
            with m.at(-1.1, -2.9, 4.2): jharokha(m, 1.9, 2.2, .85)
            with m.at(1.4, -2.9, 7.2): jharokha(m, 1.7, 2.0, .8, roof="dome")
            with m.at(-1.2, 1.0, z): m.cbox(3.0, 2.8, 2.2, PLASTER, tint, size=2); m.cbox(3.4, 3.2, .16, STONE, z=2.2, skip="")
        elif kind == 2:
            z = block(m, 7.8, 6.0, [(3.4, 5, 3, "arcade"), (3.0, 5, 3, "window")], tint=tint, trim_tint=tr, seed=72)
            for x in (-2.5, 2.5):
                with m.at(x, -3.0, 4.2): jharokha(m, 1.8, 2.2, .85)
            with m.at(0, .6, z): m.cbox(3.6, 2.4, .3, STONE, PINKST); bangla(m, 3.6, 2.4, .3, 1.1, .45, STONE, CREAM, 8)
        else:
            z = block(m, 8.4, 7.0, [(3.8, 5, 3, "arcade"), (3.3, 5, 3, "window"), (2.9, 5, 3, "window")], tint=tint, trim_tint=tr, seed=73)
            with m.at(0, -3.5, 4.6): jharokha(m, 2.8, 2.6, 1.1)
            for x in (-1, 1):
                m_ch(m, x * 3.0, -2.2, z, .9)
    for s in (-1, 1): m.mark("lamp", s * 1.4, -3.4, 2.4, .7)
    m.mark("smoke0", 1.2, 1.6, z + 1.5, .5)
    return m


def temple(m):
    """a white temple on its own steps in the lake"""
    m.cbox(7.0, 8.6, .9, MARBLE, PALE and (.98, .93, .84), size=2.4); band_ring(m, 7.0, 8.6, .15, .6, "petal", .03, CARVE, (1.15, 1.3, 1.9))
    W = (1.0, .96, .88)
    def plan(s):  # a square with stepped sides, as every such tower has
        a = [(1.0, .34), (.90, .34), (.90, .62), (.78, .62), (.78, .78)]; q = []
        for x, y in a: q.append((x, y))
        for x, y in a[::-1][1:]: q.append((y, x))
        half = [(1.0, -.34)] + q[:-1]
        out = []
        for r in range(4):
            c, d = math.cos(r * math.pi / 2), math.sin(r * math.pi / 2); out += [(c * x - d * y, d * x + c * y) for x, y in half]
        return [(x * s, y * s) for x, y in out]
    def tower(x, y, z, s, h, n=12):
        with m.at(x, y, z):
            rows = [[(px, py, h * t) for px, py in plan(s * (1 - .10 * t - .50 * t ** 2.6))] for t in np.linspace(0, 1, n)]
            for a, b in zip(rows, rows[1:]): m.ring(a, b, MARBLE, W)
            for q in range(1, n - 1):  # shadow lines
                rr = rows[q]; k = 1.035; m.ring([(a * k, b * k, c - .06) for a, b, c in rr], [(a * k, b * k, c + .06) for a, b, c in rr], MARBLE, (.86, .80, .70))
            top = s * .42; m.lathe([(top * .7, h - .02), (top * .7, h + .14)], 14, MARBLE, W)
            m.lathe([(top * .8, h + .12), (top * 1.25, h + .30), (top * 1.25, h + .46), (top * .8, h + .62)], 24, MARBLE, (.96, .90, .80), rib=lambda a, f: 1 + .05 * math.cos(a * 12)); finial(m, h + .58, .5 + s * .22, 10)
    with m.at(0, 1.7, .9):
        m.cbox(5.0, 5.0, 2.2, MARBLE, W, size=1.8); band_ring(m, 5.0, 5.0, .5, 1.2, "niche", .03, CARVE, (1.2, 1.4, 2.1)); ledge(m, 5, 5, 2.2, .2, .18, MARBLE, W)
        tower(0, 0, 2.4, 2.35, 7.6)
        for x, y in ((0, -2.0), (0, 2.0), (-2.0, 0), (2.0, 0)): tower(x, y, 2.3, 1.25, 4.4, 9)
        for x in (-1, 1):
            for y in (-1, 1): tower(x * 1.95, y * 1.95, 2.3, .72, 2.6, 7)
    with m.at(0, -2.4, .9):
        for x in (-1.9, 1.9):
            for y in (-1.6, 1.0):
                with m.at(x, y, 0): column(m, 2.5, .19, MARBLE, W, 8)
        m.cbox(4.6, 3.8, .3, MARBLE, W, z=2.5, skip=""); eave(m, 4.6, 3.8, 2.95, .4, .2, MARBLE, W)
        for i in range(5): f = 1 - i * .19; m.cbox(4.3 * f, 3.5 * f, .34, MARBLE, W if i % 2 else (.9, .84, .74), z=2.8 + i * .34)
        finial(m, 4.4, .55, 8)
    with m.at(0, -6.0, 0): stairs(m, 2.8, 4, .225, .42, MARBLE, W)
    m.mark("lamp", 0, -2.2, 2.6, 1.4); flagpole(m, 0, 3.0, 11.4, 2.4, .9, SAFFRON)


def temple_base(m):
    z = QUAY - .5
    floor(m, [(-6.5, -7), (6.5, -7), (6.5, 6.5), (-6.5, 6.5)], z, cell=1.6)
    for i in range(10):
        a, b = i * .62, (i + 1) * .62; z0, z1 = z - (i + 1) * .32, z - i * .32; P = lambda o, h: [(-6.5 - o, 6.5, h), (-6.5 - o, -7 - o, h), (6.5 + o, -7 - o, h), (6.5 + o, 6.5, h)]; t = (.96, .94, .92) if i < 7 else (.62, .66, .60)
        for k in range(3): m.quad(P(a, z0)[k], P(a, z0)[k + 1], P(a, z1)[k + 1], P(a, z1)[k], PAVE, t, size=3.5); m.quad(P(b, z0)[k], P(b, z0)[k + 1], P(a, z0)[k + 1], P(a, z0)[k], PAVE, t, size=3.5)
    for s in (-1, 1): lamp(m, s * 5.6, -6.2, z, 1.8, 1.0)


def fountain(m):
    for r, z, h in ((4.6, 0, .35), (4.1, .35, .35)): m.ring(circle(r, 8, z, math.pi / 8), circle(r, 8, z + h, math.pi / 8), MARBLE); m.poly(circle(r, 8, z + h, math.pi / 8), MARBLE)
    A, B, C = circle(3.6, 8, .7, math.pi / 8), circle(3.6, 8, 1.35, math.pi / 8), circle(3.2, 8, 1.35, math.pi / 8)
    v0, v1 = BAND["flower"]; m.ring(A, B, INLAY, uv=[[(i * .7, v0 + .003) for i in range(9)], [(i * .7, v1 - .003) for i in range(9)]]); m.ring(B, C, MARBLE); m.ring(C[::-1], [(x, y, .75) for x, y, _ in C][::-1], MARBLE)
    m.lathe([(.55, .75), (.4, 1.3), (.3, 1.9), (.6, 2.1), (1.5, 2.45), (1.62, 2.55), (1.5, 2.56), (.4, 2.3), (.22, 2.4), (.2, 3.1), (.7, 3.4), (.78, 3.48), (.7, 3.48), (.2, 3.3)], 20, MARBLE, rib=lambda a, f: 1 + .03 * math.cos(a * 10)); m.lathe([(.18, 3.3), (.24, 3.5), (.12, 3.75), (0, 3.95)], 10, GOLD)
    m.mark("jet", 0, 0, 3.9, 1.0)
    for i in range(8): a = TAU * i / 8; m.mark("jet", math.cos(a) * 2.6, math.sin(a) * 2.6, 1.0, .5)


def garden(m):
    """beds in a cross of water, for the royal groves"""
    for x in (-1, 1):
        for y in (-1, 1):
            with m.at(x * 1.75, y * 1.75, 0): m.cbox(2.9, 2.9, .4, STONE, PINKST, top=GRASS, size=1.5)


def plot(m, w=7.0, d=6.0, seed=1):
    """ground that waits for a building: pegs, a rope, a few stones"""
    r = np.random.default_rng(seed); m.box(-w / 2, -d / 2, 0, w / 2, d / 2, .08, SOIL, skip="b", size=2)
    C = [(-w / 2 + .3, -d / 2 + .3), (w / 2 - .3, -d / 2 + .3), (w / 2 - .3, d / 2 - .3), (-w / 2 + .3, d / 2 - .3)]
    for x, y in C: m.box(x - .06, y - .06, 0, x + .06, y + .06, .8, WOOD, (1.4, 1.2, 1.0))
    for (a, b), (c, e) in zip(C, C[1:] + C[:1]): m.quad((a, b, .62), (c, e, .62), (c, e, .67), (a, b, .67), CLOTH, IVORY); m.quad((c, e, .62), (a, b, .62), (a, b, .67), (c, e, .67), CLOTH, IVORY)
    for i in range(6):
        with m.at(r.uniform(-w / 3, w / 3), r.uniform(-d / 3, d / 3), .05, rz=r.uniform(0, 3)): m.cbox(.9, .5, r.uniform(.3, .6), STONE)


def tree_seat(m):
    m.lathe([(2.0, 0), (2.0, .55), (2.15, .62), (2.15, .75), (1.5, .75)], 14, STONE, CREAM, smooth=False); m.poly(circle(1.5, 14, .7), SOIL)


# ---------------------------------------------------------------- outside the walls
def tent(m, r=2.4, h=3.6, a=MAROON, b=INK, n=12, wall_h=1.5):
    g = m.group()
    for i in range(n):
        p, q = TAU * i / n + math.pi / n - math.pi / 2, TAU * (i + 1) / n + math.pi / n - math.pi / 2; t = a if i % 2 else b; P = lambda f, k, z: (math.cos(f) * k, math.sin(f) * k, z)
        if i != n - 1: m.quad(P(p, r, 0), P(q, r, 0), P(q, r * .97, wall_h), P(p, r * .97, wall_h), CLOTH, t, size=1.6)
        m.quad(P(p, r * 1.12, wall_h - .12), P(q, r * 1.12, wall_h - .12), P(q, r * .46, h * .70), P(p, r * .46, h * .70), CLOTH, t, size=1.8); m.tri(P(p, r * .46, h * .70), P(q, r * .46, h * .70), (0, 0, h), CLOTH, t)
        c = (p + q) / 2; m.poly([P(p, r * 1.12, wall_h - .12), P(c, r * 1.13, wall_h - .48), P(q, r * 1.12, wall_h - .12)], CLOTH, t, flip=True); m.poly([P(p, r * 1.12, wall_h - .12), P(c, r * 1.13, wall_h - .48), P(q, r * 1.12, wall_h - .12)], CLOTH, t)
    m.poly(circle(r, n, .03), GLOW, (.6, .4, .3)); finial(m, h - .06, .5, 6)


def ridge_tent(m, w=2.0, d=3.0, h=1.8, tint=INK):
    a, b = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (0, -d / 2, h)], [(-w / 2, d / 2, 0), (w / 2, d / 2, 0), (0, d / 2, h)]
    for q in ((a[1], b[1], b[2], a[2]), (b[0], a[0], a[2], b[2])): m.quad(*q, CLOTH, tint, size=1.2)
    m.tri(b[1], b[0], b[2], CLOTH, tint); m.tri(a[0], (-.25, -d / 2 + .02, 0), a[2], CLOTH, tint); m.tri((.25, -d / 2 + .02, 0), a[1], a[2], CLOTH, tint); m.tri((-.25, -d / 2 + .05, 0), (.25, -d / 2 + .05, 0), (0, -d / 2 + .05, h * .98), GLOW, (.5, .35, .25))


def cannon(m):
    with m.at(0, 0, .62, rx=-.18):
        with m.at(rx=math.pi / 2): m.lathe([(0, -.95), (.24, -.9), (.26, -.6), (.20, .2), (.17, .95), (.22, 1.0), (.22, 1.15), (.12, 1.15), (.10, .8)], 10, GOLD, (.42, .42, .5))
    for s in (-1, 1):
        with m.at(s * .42, .1, .5, ry=math.pi / 2): m.lathe([(.5, -.05), (.5, .05)], 12, WOOD, (.9, .75, .6), smooth=False, cap=True); m.lathe([(.5, .05), (.5, -.05), (0, -.05)], 12, WOOD, (.9, .75, .6), smooth=False)
    m.box(-.3, -.2, .32, .3, 1.7, .5, WOOD, (1.0, .85, .7), skip="")


def camp(m):
    """the war camp of one EMI, about 15 x 12, looking at the fort (south side is its back)"""
    r = np.random.default_rng(6)
    with m.at(0, .6, 0): tent(m, 2.7, 4.6)
    for x, y, a in ((-4.8, -1.0, .3), (4.7, -1.2, -.35), (-3.6, 3.6, 1.2), (4.2, 3.4, -1.0)):
        with m.at(x, y, 0, rz=a): ridge_tent(m, tint=INK if x < 0 else MAROON)
    for i in range(13):  # sharpened stakes
        a = -1.05 + i * .175; x, y = math.sin(a) * 8.0, -math.cos(a) * 6.4
        with m.at(x, y, 0, rz=a, rx=.75): m.lathe([(.12, -.2), (.10, 1.9), (0, 2.4)], 6, WOOD, (1.2, 1.0, .85))
    for s in (-1, 1):
        with m.at(s * 2.6, -4.6, 0): cannon(m)
        flagpole(m, s * 6.4, -2.8, 0, 5.4, 1.2, INK)
        with m.at(s * 2.4, 4.2, 0):  # spears that lean together
            for i in range(5): 
                with m.at(rz=TAU * i / 5):
                    with m.at(.45, 0, 0, ry=-.24): m.lathe([(.03, 0), (.025, 2.2), (.07, 2.22), (0, 2.6)], 4, WOOD)
    flagpole(m, 0, .6, 4.4, 2.6, 1.3, INK)
    for i in range(6):  # the fire
        with m.at(0, -3.0, .1, rz=TAU * i / 6):
            with m.at(.35, 0, 0, ry=-1.15): m.lathe([(.09, -.3), (.08, .6)], 5, WOOD, (.5, .4, .35), cap=True)
        a = TAU * i / 6 + .3
        with m.at(math.cos(a) * .85, -3.0 + math.sin(a) * .85, 0, rz=a): m.cbox(.4, .3, .25, ROCK)
    m.mark("fire", 0, -3.0, .25, 1.3); m.mark("smoke", 0, -3.0, 1.2, 1.0)
    for i in range(5):
        with m.at(r.uniform(-6, 6), r.uniform(4.6, 5.6), 0, rz=r.uniform(0, 3)): m.cbox(.9, .7, .6, WOOD, (1.2, 1.0, .85))


def camp_won(m):
    """the same place once the EMI is paid off: a pavilion in a garden under the royal flag"""
    m.lathe([(5.2, 0), (5.2, .22), (4.9, .26)], 24, STONE, PINKST, smooth=False); m.poly(circle(4.9, 24, .26), GRASS, (1.1, 1.15, 1.0))
    for i in range(4):
        with m.at(rz=i * math.pi / 2): m.box(-.75, -5.0, .2, .75, -1.8, .32, PAVE, skip="b", size=2)
    with m.at(0, 0, .26): chhatri(m, 1.9, 2.6, 8, 0, MARBLE, CREAM, kind="onion", ribs=16, seg=22, col=.14); m.mark("lamp", 0, 0, 1.5, 1.3)
    flagpole(m, 0, 0, 6.3, 3.6, 1.6, EMERALD)
    for i in range(8):
        a = TAU * (i + .5) / 8
        with m.at(math.cos(a) * 3.6, math.sin(a) * 3.6, .26): m.lathe([(.7, 0), (.7, .14)], 8, STONE, PINKST); m.lathe([(.62, .12), (.5, .42), (.2, .58), (0, .62)], 8, GRASS, [(1.6, .5, .4), (2.4, 1.2, .5), (1.8, .6, 2.2)][i % 3])


def camp_ash(m):
    """what is left for a short while: burnt poles"""
    r = np.random.default_rng(4)
    for i in range(16):
        with m.at(r.uniform(-5, 5), r.uniform(-4, 4), 0, rz=r.uniform(0, 6), rx=r.uniform(-1.3, 1.3)): m.lathe([(.09, -.1), (.06, r.uniform(.8, 2.2))], 5, WOOD, (.22, .2, .2), cap=True)
    for x, y in ((0, .6), (-4.2, -1), (4.4, -1)): m.mark("smoke", x, y, .4, 1.2)


def boat(m, canopy=CRIMSON):
    n = 14; X = np.linspace(-1, 1, n + 1); L = 3.9
    def rib(t):
        w = .95 * max(0, 1 - abs(t) ** 2.4) ** .8 + .02; lift = .85 * abs(t) ** 3.2
        return [(t * L, -w, .55 + lift), (t * L, -w * .72, .10 + lift * .9), (t * L, 0, -.12 + lift * .8), (t * L, w * .72, .10 + lift * .9), (t * L, w, .55 + lift)]
    g, g2 = m.group(), m.group()
    for a, b in zip(X, X[1:]):
        A, B = rib(a), rib(b)
        for i in range(4): m.quad(A[i], A[i + 1], B[i + 1], B[i], WOOD, (1.3, 1.0, .8), grp=g); 
        for i in range(4): m.quad(B[i], B[i + 1], A[i + 1], A[i], WOOD, (.9, .75, .6), grp=g2)
        for s in (0, 4): e = lambda p: (p[0], p[1] * 1.04, p[2] + .07); m.quad(A[s], B[s], e(B[s]), e(A[s]), GOLD, COPPER); m.quad(e(A[s]), e(B[s]), B[s], A[s], GOLD, COPPER)
    for x in (-1.3, 1.3):
        for y in (-.72, .72): m.box(x - .04, y - .04, .4, x + .04, y + .04, 1.75, WOOD, (1.5, 1.2, 1.0))
    with m.at(0, 0, 0, rz=math.pi / 2): awning(m, 1.9, 3.2, 2.05, canopy, .0, IVORY)
    m.box(-1.2, -.6, .28, 1.2, .6, .42, CLOTH, CRIMSON, skip="b"); m.mark("lamp", 2.6, 0, 1.0, .5)


# ---------------------------------------------------------------- far lands that open with the level
def lake_palace(m):
    """Golden Coast: a white palace that floats on the lake"""
    m.cbox(27, 19, 2.6, STONE, CREAM, z=-1.4, top=PAVE, size=3.2); band_ring(m, 27, 19, .5, .6, "petal", .03)
    with m.at(0, 0, 1.2):
        with m.at(0, 2.2, 0): 
            z = block(m, 13, 9, [(4.4, 5, 3, "arcade"), (3.6, 5, 3, "window")], lay=MARBLE, trim=MARBLE, trim_tint=(.96, .92, .84), seed=80)
            with m.at(0, 0, z): m.lathe([(2.9, 0), (2.9, 1.0), (3.1, 1.1), (2.8, 1.3)], 24, MARBLE, smooth=False); dome(m, 3.0, 1.2, MARBLE, CREAM, "onion", 32, 18, 1.4)
            for x in (-1, 1):
                for y in (-1, 1): m_ch(m, x * 5.2, y * 3.2, z, 1.0)
        for s in (-1, 1):
            with m.at(s * 9.6, 0, 0):
                z = block(m, 5.4, 15, [(3.8, 2, 5, "arcade")], lay=MARBLE, trim=MARBLE, trim_tint=(.96, .92, .84), seed=82 + s)
                for y in (-5.6, 5.6):
                    with m.at(0, y, z): chhatri(m, 1.5, 2.0, 8, kind="onion", ribs=14, seg=18)
            lamp(m, s * 4.6, -7.6, 0, 1.8, 1.2)
        with m.at(0, -9.5, -1.6): 
            for i in range(6): m.box(-3.4, -(i + 1) * .5, -.6, 3.4, -i * .5, 1.6 - i * .3, PAVE, skip="b", size=3)
        flagpole(m, 0, 2.2, 14.6, 3.6, 1.4, SAFFRON)


def hill_fort(m):
    """Northern Highlands: the watch on the ridge"""
    P = [(-10, -7), (8, -9), (13, 2), (6, 10), (-9, 8), (-14, 0)]
    wall(m, P + [P[0]], -6, 6.4, inner=2.0, k=1.1); floor(m, [(-9.4, -6.4), (7.6, -8.4), (12.4, 2), (5.6, 9.4), (-8.6, 7.4), (-13.4, 0)], 2.0, SOIL, cell=3)
    for x, y in P:
        with m.at(x, y): bastion(m, 2.6, -6, 8.0, .1, 14, slits=False)
    with m.at(0, 0, 2.0):
        z = block(m, 8, 7, [(5.0, 3, 3, "window"), (4.0, 3, 3, "window"), (3.6, 3, 3, "arcade")], seed=90)
        with m.at(0, 0, z): chhatri(m, 2.0, 2.4, 8, kind="onion", ribs=14, seg=18)
        flagpole(m, 0, 0, z + 5.8, 3.4, 1.6, SAFFRON); m.mark("lamp", 0, 0, z + 1.5, 2.2)
    for x, y in P[:2]: m.mark("lamp", x, y, 9.2, 1.6)


def march_tower(m):
    """Eastern Marches: a victory tower in the forest"""
    m.cbox(9, 9, 1.4, STONE, PINKST, top=PAVE, size=2.4); m.cbox(7, 7, 1.0, STONE, z=1.4, top=PAVE, size=2.4); z = 2.4
    for i in range(6):
        w = 5.0 - i * .22; h = 3.7 - i * .14
        for s in range(4):
            with m.at(rz=s * math.pi / 2):
                with m.at(0, -w / 2, z): storey(m, w, h, 1, 0, STONE, CREAM, "window", STONE, PINKST, .4, True, 95 + i * 4 + s)
                if i in (1, 3, 5):
                    with m.at(0, -w / 2, z + .6): jharokha(m, 2.0, 2.2, .8)
        z += h; eave(m, w, w, z + .12, .6, .28); ledge(m, w, w, z, .14, .08); z += .14
    chhatri(m, 1.9, 2.4, 8, z=z, kind="onion", ribs=14, seg=18); m.mark("lamp", 0, 0, z + 1.4, 2.0); flagpole(m, 0, 0, z + 5.6, 3.0, 1.4, SAFFRON)


def rampart(m, pts, th=2.0, h=5.0):
    """the wall that climbs the hills: pts with their ground heights"""
    wall(m, [p[:2] for p in pts], [p[2] - 4 for p in pts], [p[2] + h for p in pts], th=th, inner=[p[2] - 2 for p in pts], size=6, slits=False, k=1.15)
    for x, y, z in pts[1::2]:
        with m.at(x, y): bastion(m, 2.7, z - 5, z + h + 1.8, .1, 12, slits=False)
