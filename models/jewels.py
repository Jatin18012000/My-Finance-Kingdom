"""The treasure room of the net worth, and what can lie in it. The app decides how much of each there is."""
from kit import *
import fort as F

RUG, RUG2 = rgb("#7d1c22"), rgb("#c98b2e")


def room(m):
    """7 m wide, 4.4 m deep, open to the south; the floor is at 0"""
    m.quad((-4.4, -3.2, 0), (4.4, -3.2, 0), (4.4, 2.2, 0), (-4.4, 2.2, 0), MARBLE, size=.55)
    m.box(-4.4, -3.35, -.35, 4.4, -3.2, 0, INLAY, skip="nb"); band(m, (-4.4, -3.36, -.32), (4.4, -3.36, -.32), .3, "bead", INLAY)
    m.box(-2.5, -2.6, 0, 2.5, 1.5, .025, CLOTH, RUG, skip="b", size=.6)
    for a, b, c, d in ((-2.42, -2.52, 2.42, -2.40), (-2.42, 1.30, 2.42, 1.42), (-2.42, -2.40, -2.30, 1.30), (2.30, -2.40, 2.42, 1.30)): m.box(a, b, .025, c, d, .032, CLOTH, RUG2, skip="b")
    for i, x in enumerate((-2.8, 0, 2.8)):  # three arches, a lattice of stone behind them
        w = 2.8
        with m.at(x, 2.2, 0): arch_panel(m, w, 3.5, 2.1, 1.75, .95, .55, MARBLE, CREAM_, 9, None, MARBLE, frame=.10, size=.7)
        v0, v1 = BAND["jali"]; k = 2.1; m.quad((x - k / 2, 2.62, 0), (x + k / 2, 2.62, 0), (x + k / 2, 2.62, 2.9), (x - k / 2, 2.62, 2.9), CARVE, (1.3, 1.15, 1.0), [(0, v0 + .003), (k / 4 * 2, v0 + .003), (k / 4 * 2, v1 - .003), (0, v1 - .003)], size=.7)
        m.quad((x - k / 2, 2.72, 0), (x + k / 2, 2.72, 0), (x + k / 2, 2.72, 2.9), (x - k / 2, 2.72, 2.9), GLOW, (1, 1, 1))
        band(m, (x - w / 2, 2.17, 3.0), (x + w / 2, 2.17, 3.0), .46, "flower", INLAY)
    for x in (-4.2, -1.4, 1.4, 4.2):
        with m.at(x, 2.02, 0): column(m, 3.0, .15, MARBLE, CREAM_, 12); m.cbox(.46, .46, .5, GOLD, z=3.0, skip="")
    m.box(-4.4, 2.0, 3.5, 4.4, 2.9, 3.75, GOLD, skip=""); band(m, (-4.4, 1.98, 3.5), (4.4, 1.98, 3.5), .25, "petal", INLAY)
    for s in (-1, 1):  # side walls
        q = [(s * 4.4, -3.2, 0), (s * 4.4, 2.2, 0), (s * 4.4, 2.2, 3.75), (s * 4.4, -3.2, 3.75)]; m.quad(*(q[::-1] if s > 0 else q), MARBLE, size=.7); v0, v1 = BAND["niche"]
        q = [(s * 4.37, -3.0, .5), (s * 4.37, 1.9, .5), (s * 4.37, 1.9, 1.75), (s * 4.37, -3.0, 1.75)]; u = [(0, v0 + .003), (1.25, v0 + .003), (1.25, v1 - .003), (0, v1 - .003)]; m.quad(*(q[::-1] if s > 0 else q), INLAY, WHITE, u[::-1] if s > 0 else u, size=.7)
        with m.at(s * 3.6, 1.55, 0): m.lathe([(.18, 0), (.07, .12), (.05, 1.5), (.09, 1.55), (.26, 1.68), (.28, 1.72), (0, 1.66)], 12, GOLD); m.mark("lamp", 0, 0, 1.9, .5)


CREAM_ = (1.0, .97, .90)


def bar(m):
    """a bar of metal, lying along x"""
    a, b, c, h = .26, .10, .20, .13; L, H = [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0)], [(-c, -b * .62, h), (c, -b * .62, h), (c, b * .62, h), (-c, b * .62, h)]; m.ring(L, H, GOLD); m.poly(H, GOLD); m.box(-.10, -.03, h, .10, .03, h + .008, GOLD, (.8, .75, .6), skip="b")


def chest(m, shut=False):
    W_, G_ = (1.35, 1.1, .9), (1, 1, 1)
    m.box(-.55, -.34, 0, .55, .34, .44, WOOD, W_, skip="b", size=.4)
    for x in (-.5, 0, .5): m.box(x - .05, -.36, 0, x + .05, .36, .455, GOLD, G_, skip="b")
    m.box(-.57, -.355, .38, .57, .355, .45, GOLD, G_, skip="b"); m.box(-.57, -.355, 0, .57, .355, .06, GOLD, G_, skip="b"); n = 7; g = m.group()
    with m.at(0, .34, .45, rx=0 if shut else -1.05):
        P = lambda t, x, k=1.0: (x, -.34 + math.cos(t) * .34 * k, math.sin(t) * .26 * k)
        for i in range(n):
            a, b = math.pi * i / n, math.pi * (i + 1) / n; m.quad(P(b, -.55), P(b, .55), P(a, .55), P(a, -.55), WOOD, W_, grp=g); m.quad(P(a, -.55, .9), P(a, .55, .9), P(b, .55, .9), P(b, -.55, .9), CLOTH, RUG)
            for x in (-.5, 0, .5): m.quad(P(b, x - .05, 1.05), P(b, x + .05, 1.05), P(a, x + .05, 1.05), P(a, x - .05, 1.05), GOLD, G_)
        for s in (-1, 1): q = [P(math.pi * i / n, s * .55) for i in range(n + 1)]; m.poly(q, WOOD, W_, flip=s < 0); m.poly(q, WOOD, W_, flip=s > 0)
        m.box(-.07, -.72, -.10, .07, -.66, .08, GOLD, (.8, .72, .55), skip="")
    if not shut: m.lathe([(.46, .36), (.40, .46), (.22, .54), (0, .57)], 12, GOLD, rib=lambda a, f: 1 + .05 * math.sin(a * 5))


def sack(m): m.lathe([(.26, 0), (.34, .16), (.33, .34), (.22, .50), (.09, .57), (.075, .62), (.14, .70), (.05, .71)], 12, CLOTH, (.70, .56, .36), rib=lambda a, f: 1 + .04 * math.sin(a * 4 + 1)); m.lathe([(.095, .58), (.095, .61)], 10, GOLD)


def scroll(m):
    with m.at(0, 0, .085, ry=math.pi / 2): m.lathe([(.085, -.30), (.085, .30)], 12, CLOTH, (.93, .84, .62), cap=True); m.lathe([(0, -.30), (.085, -.30)], 12, CLOTH, (.93, .84, .62)); m.lathe([(.092, -.05), (.092, .05)], 12, CLOTH, rgb("#1c6b45"))
    for s in (-1, 1):
        with m.at(s * .30, 0, .085, ry=math.pi / 2): m.lathe([(0, -.035), (.05, -.03), (.05, .03), (0, .035)], 10, GOLD)


def crown(m):
    m.lathe([(.30, 0), (.34, .02), (.34, .10), (.30, .12)], 28, GOLD, smooth=False)
    for i in range(8):
        with m.at(rz=TAU * i / 8):
            with m.at(0, -.315, .10): m.poly([(-.10, 0, 0), (.10, 0, 0), (.05, .01, .16), (0, .02, .30), (-.05, .01, .16)], GOLD); m.poly([(-.10, .02, 0), (.10, .02, 0), (.05, .03, .16), (0, .04, .30), (-.05, .03, .16)], GOLD, flip=True)
            with m.at(0, -.335, .06): m.lathe([(0, -.03), (.035, 0), (0, .03)], 6, CLOTH, rgb(("#b3122b", "#0e7a4f")[i % 2]))
            with m.at(0, -.29, .42): m.lathe([(0, -.035), (.035, 0), (0, .035)], 8, MARBLE)
    m.lathe([(.29, .08), (.25, .24), (.12, .33), (0, .35)], 20, CLOTH, RUG)


def cushion(m): m.lathe([(.30, 0), (.42, .06), (.42, .12), (.30, .18), (0, .20)], 16, CLOTH, rgb("#7a1d5c"), rib=lambda a, f: 1 + .10 * abs(math.cos(a * 2)) ** 3); m.lathe([(.36, .085), (.44, .09), (.36, .095)], 16, GOLD)


def heap(m, r=1.0, h=.62, seed=4): F.hoard(m, r, h, seed, 0)


def strongbox(m):
    """what is owed"""
    I = (.17, .20, .40); m.cbox(.95, .62, .58, GOLD, I, size=.4)
    for x in (-.32, 0, .32): m.box(x - .045, -.325, 0, x + .045, .325, .60, GOLD, (.10, .12, .26), skip="b")
    for i in range(9):
        with m.at(-.5 + i * .125, -.36 - .02 * (i % 2), .38 - .05 * math.sin(i * .4), rx=math.pi / 2 * (i % 2)): m.lathe([(.045, -.014), (.062, 0), (.045, .014), (.034, 0), (.045, -.014)], 8, GOLD, (.32, .32, .42))
    with m.at(0, -.37, .24): m.lathe([(0, -.02), (.10, 0), (0, .02)], 8, CLOTH, rgb("#c4281c"))


ALL = {"j_room": room, "j_bar": bar, "j_chest": chest, "j_shut": lambda m: chest(m, True), "j_sack": sack, "j_scroll": scroll, "j_crown": crown, "j_cushion": cushion, "j_heap": heap, "j_box": strongbox}
