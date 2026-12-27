"""
Every surface of the kingdom, made from nothing but numbers: sandstone blocks, carvings, plaster, marble, inlay, wood, rock.
Each layer gets two pictures that repeat without a seam:
  <n>c.webp  the colour, 1024 x 1024
  <n>d.webp  three grey pictures under each other, 512 wide: slope to the right, slope upwards, roughness
Run: python textures.py <folder>
"""
import sys, os, math
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image

N = 1024
yy, xx = np.mgrid[0:N, 0:N] / N          # 0..1, y runs down in the picture
V = 1 - yy                               # height on the wall, 0 at the foot
U = xx


def rng(s):
    return np.random.default_rng(s)


def noise(seed, beta=2.0, lo=1, hi=N // 2, n=N):
    """clouds that repeat. beta: how soft. lo, hi: largest and smallest size, as waves per tile"""
    r = rng(seed); f = np.fft.fftfreq(n) * n; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1
    a = np.where((k >= lo) & (k <= hi), k ** (-beta / 2 - .5), 0); a[0, 0] = 0
    z = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * a).real
    return z / z.std()


def unit(z, a=2.2):
    """to 0..1"""
    return np.clip(z / (2 * a) + .5, 0, 1)


def soft(z, s):
    return nd.gaussian_filter(z, s, mode="wrap")


def cells(seed, n, stretch=(1, 1), jitter=.9, grid=True):
    """cracks and pebbles: distance to the nearest and second nearest of n points, and which one it is"""
    r = rng(seed)
    if grid:
        k = max(1, round(math.sqrt(n))); g = np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2)
        p = ((g + .5 + (r.random((len(g), 2)) - .5) * jitter) / k) % 1
    else:
        p = r.random((n, 2))
    t = cKDTree(p, boxsize=1); q = np.stack([U.ravel(), yy.ravel()], 1) % 1
    d, i = t.query(q, k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), i[:, 0].reshape(N, N), len(p)


def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) == 2 else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hollow(h, s=10, k=1.0):
    """dark in the grooves: where the surface lies below its surroundings"""
    return np.clip(1 - k * np.clip(soft(h, s) - h, 0, None), .25, 1)


# ---------------------------------------------------------------- the layers: colour (linear), height in metres, roughness
def blocks(seed, rows, wmin, wmax, joint, courses=True, size=4.0):
    """a wall of cut stones. Returns distance to the nearest joint in metres, a number per stone, and the stone's own coordinates"""
    r = rng(seed); hs = r.uniform(.75, 1.25, rows); hs = np.cumsum(hs / hs.sum()); hs = np.concatenate([[0], hs])
    hs = np.round(hs * N).astype(int)
    dist = np.zeros((N, N)); idx = np.zeros((N, N), int); bu = np.zeros((N, N)); bv = np.zeros((N, N)); c = 0
    for k in range(rows):
        a, b = hs[k], hs[k + 1]; w = []
        while sum(w) < 1:
            w.append(r.uniform(wmin, wmax) / size)
        w = np.array(w); w /= w.sum(); off = r.random(); e = np.concatenate([[0], np.cumsum(w)])
        x = (np.arange(N) / N + off) % 1; j = np.clip(np.searchsorted(e, x, side="right") - 1, 0, len(w) - 1)
        fx = np.minimum(x - e[j], e[j + 1] - x) * size
        y = np.arange(a, b); fy = np.minimum(y - a + .5, b - y - .5) / N * size
        dist[a:b] = np.minimum(fx[None, :], fy[:, None]); idx[a:b] = c + j[None, :]
        bu[a:b] = ((x - e[j]) / w[j])[None, :]; bv[a:b] = ((y - a) / (b - a))[:, None]; c += len(w)
    return dist, idx, bu, bv, c


def sandstone(seed=1):
    d, i, bu, bv, n = blocks(seed, 10, .55, 1.25, .01)
    r = rng(seed + 5); per = lambda a, b: r.uniform(a, b, n)[i]
    wob = noise(seed + 1, 1.6, 4, 90) * .006
    edge = smooth(.004, .026, d + wob)
    grain = noise(seed + 2, .7, 40, 500); lay = soft(rng(seed + 3).standard_normal((N, 1)) * np.ones((1, N)), (2.2, 0)); lay /= lay.std()
    pits = smooth(1.5, 2.6, noise(seed + 4, 1.0, 30, 260)) * smooth(.02, .09, d)
    worn = noise(seed + 6, 2.4, 2, 40)
    h = edge * .016 + per(-.004, .005) * edge + (bu - .5) * per(-.006, .006) * edge + (bv - .5) * per(-.005, .005) * edge + grain * .0006 + lay * .0004 - pits * .007 + worn * .0012
    A, B, C = srgb("#d9ab6a"), srgb("#c98f55"), srgb("#e6c48c")
    k = per(0, 1); col = mix(mix(A, B, np.clip(per(-.4, 1), 0, 1) * .75), C, np.clip(per(-.7, 1), 0, 1) * .8)
    col = col * (1 + .05 * lay * per(.2, 1) + .045 * grain + .05 * worn)[..., None]
    red = smooth(.6, 2.0, noise(seed + 8, 2.0, 3, 60)); col = mix(col, col * np.array([1.05, .86, .74]), red * .5)
    stain = smooth(.4, 2.2, soft(rng(seed + 9).standard_normal((N, N)), (120, 5)) * 60); col = col * (1 - .20 * stain)[..., None]
    col = mix(srgb("#6d4a2c") * .8, col, .25 + .75 * edge) * hollow(h, 14, 34)[..., None]
    return col, h, np.clip(.86 + .05 * grain * .5 - .05 * unit(worn), .6, 1)


def petals(x, y, n, lean=0.0):
    """a row of lotus petals. x: along, y: 0..1 up. Returns height 0..1"""
    out = np.zeros_like(x)
    for shift, base, amp in ((.5, .0, .75), (0, .0, 1.0)):
        p = (x * n + shift) % 1 - .5
        w = .47 * np.sqrt(np.clip(1 - np.clip((y - .04) / .92, 0, 1) ** 2.2, 0, 1))
        t = np.clip(1 - np.abs(p) / np.maximum(w, 1e-3), 0, 1)
        body = amp * (np.sin(np.clip(t * 1.6, 0, 1) * math.pi / 2) * .75 + .25 * smooth(.75, 1, t)) * (y < .97)
        rim = smooth(0, .10, t) * smooth(.34, .16, t) * .22
        out = np.maximum(out, np.where(t > 0, body * .8 + rim + .1, 0))
    return out


def scroll(x, y, n):
    """a winding stem with leaves and open flowers"""
    ph = x * n * 2 * math.pi; mid = .5 + .20 * np.sin(ph)
    stem = np.exp(-((y - mid) / .032) ** 2) * .7
    h = stem
    for s in (0, 1):
        cx = (x * n + .25 + .5 * s) % 1 - .5; cy = y - (.5 + (-.17 if s == 0 else .17) * -1)
        r = np.hypot(cx / n * 4, cy); a = np.arctan2(cy, cx / n * 4)
        pet = .205 * (.80 + .20 * np.abs(np.cos(a * 4)))
        fl = smooth(pet, pet - .05, r) * (.45 + .55 * np.abs(np.cos(a * 4)) ** .6) * smooth(.02, .07, r) + smooth(.062, .035, r) * 1.0
        h = np.maximum(h, fl)
        for k, (dx, dy, rot) in enumerate(((.24, .21, .8), (-.24, .21, -.8), (.24, -.22, -.8), (-.24, -.22, .8))):
            lx, ly = cx / n * 4 - dx * .62, cy - dy; u = lx * math.cos(rot) + ly * math.sin(rot); v = -lx * math.sin(rot) + ly * math.cos(rot)
            leaf = np.clip(1 - (u / .115) ** 2 - (v / .045) ** 2, 0, 1); h = np.maximum(h, leaf ** .5 * .72 - .12 * np.exp(-(v / .008) ** 2) * (leaf > 0))
    return h


def lattice(x, y, k):
    """pierced stone: stars and hexagons. 1 = stone, 0 = hole"""
    a, b = x * k, y * k / (math.sqrt(3) / 2); d = 9
    out = np.full_like(x, 9.0)
    for t in range(3):
        c, s = math.cos(t * math.pi / 3), math.sin(t * math.pi / 3); q = (a * c * 1.0 + b * s * (math.sqrt(3) / 2)) * 2
        out = np.minimum(out, np.abs((q + .5) % 1 - .5))
    return smooth(.19, .13, out), out


def bands(paint):
    """the trim sheet, 4 m wide and 4 m high, from the foot up: petals, beads, flowers, lattice, niches. See BAND in kit.py"""
    h = np.zeros((N, N)); hole = np.zeros((N, N)); tag = np.zeros((N, N))
    def part(v0, v1):
        m = (V >= v0) & (V < v1); return m, np.clip((V - v0) / (v1 - v0), 0, 1)
    m, y = part(0, .125); f = petals(U, y, 12); h[m] = (f * .055 + .0)[m]; tag[m] = (1 + (f > .1))[m]
    e = np.minimum(y, 1 - y); h[m] = np.maximum(h, smooth(.05, .02, y) * .06 + smooth(.94, .98, y) * .06)[m]
    m, y = part(.125, .1875); p = (U * 32) % 1 - .5; q = (U * 32 * 2) % 2
    bead = np.sqrt(np.clip(1 - (p / .40) ** 2 - ((y - .5) / .30) ** 2, 0, 1)); h[m] = np.maximum(bead * .038, (smooth(.13, .08, y) + smooth(.87, .92, y)) * .045)[m]; tag[m] = (3 + (bead > .05))[m]
    m, y = part(.1875, .4375); f = scroll(U, y, 4); fr = smooth(.07, .045, y) + smooth(.93, .955, y); h[m] = np.maximum(f * .05 * (1 - np.clip(fr, 0, 1)), fr * .055)[m]; tag[m] = (5 + (f > .22))[m]
    m, y = part(.4375, .6875); st, o = lattice(U, y * .25 * 4 / 4, 24 / 1); fr = np.clip(smooth(.065, .04, y) + smooth(.935, .96, y), 0, 1); post = np.clip(smooth(.022, .012, np.abs((U * 4 + .5) % 1 - .5) / 2), 0, 1)
    s = np.maximum(st, np.maximum(fr, post)); h[m] = (s * .06 + np.maximum(fr, post) * .02 - .06 * (1 - s))[m]; hole[m] = (1 - s)[m]; tag[m] = 7
    m, y = part(.6875, 1.0); n = 5; p = (U * n) % 1 - .5; sp = .56; r = .33
    a = np.arctan2(np.clip(y - sp, 0, None) * 1.25 / (4 / n / 1.0) * .8, p); cr = r * (1 - .10 * (1 - np.abs(np.sin(7 * a))) ** 1.5)
    inside = np.where(y < sp, np.abs(p) < r, np.hypot(p, (y - sp) * .86) < cr) & (y > .06)
    dist = nd.distance_transform_edt(~inside) - nd.distance_transform_edt(inside)
    base = smooth(-2, 4, dist) * .05 + np.exp(-((dist - 12) / 4.5) ** 2) * .025
    vx, vy = p, (y - .10) / .5; vase = (np.abs(vx) < .085 * (1 + .75 * np.sin(np.clip(vy / .55, 0, 1) * math.pi)) * (vy < .55)) & (vy > 0)
    stem = (np.abs(vx - .06 * np.sin(vy * 7)) < .012) & (vy > .5) & (vy < 1.15)
    bl = np.zeros_like(p)
    for bx, by, br in ((0, 1.18, .085), (-.13, .88, .07), (.13, .92, .07), (-.10, 1.12, .05), (.11, 1.16, .05)):
        rr = np.hypot(p - bx, (vy - by) * .5 * .86 * 1.0); aa = np.arctan2((vy - by) * .5, p - bx); bl = np.maximum(bl, smooth(br, br * .5, rr * (1 + .25 * np.cos(aa * 5))))
    fig = np.maximum(np.maximum(soft(vase.astype(float), 3), soft(stem.astype(float), 1.5)), bl) * inside
    fr = np.clip(smooth(.045, .03, y) + smooth(.965, .98, y), 0, 1)
    h[m] = (np.maximum(base, fig * .034) * (1 - fr) + fr * .06)[m]; tag[m] = (np.where(fig > .3, 9, np.where(inside, 8, 10)))[m]
    return h, hole, tag


def carving(seed=20):
    h, hole, tag = bands(False); g = noise(seed, .8, 40, 500); w = noise(seed + 1, 2.2, 3, 60)
    h = soft(h, .8) + g * .0005 + w * .0008
    col = mix(srgb("#dcae70"), srgb("#c78e55"), unit(w) * .55) * (1 + .05 * g)[..., None]
    col = col * hollow(h, 9, 20)[..., None] * hollow(h, 28, 6)[..., None]
    col = mix(col, srgb("#1a0f08"), np.clip(hole * 1.1, 0, 1) * .93)
    return col, h, np.clip(.84 + .04 * g, .6, 1)


def inlay(seed=30):
    """white marble with flowers of coloured stone and gold lines, same bands as the carving"""
    h, hole, tag = bands(True); v = marble_col(seed); g = noise(seed + 2, 1.2, 20, 400)
    red, green, blue, gold = srgb("#b8503a"), srgb("#4f8f62"), srgb("#4a7fa0"), srgb("#c99a35")
    col = v.copy()
    for t, c in ((2, red), (4, gold), (6, red), (9, green)):
        col = np.where((tag == t)[..., None], c * (1 + .12 * g)[..., None], col)
    fl = (tag == 6); y = np.clip((V - .1875) / .25, 0, 1); cx = (U * 4 * 2) % 1 - .5; cy = y - np.where((U * 8).astype(int) % 2 == 0, .67, .33); inner = np.hypot(cx / 2, cy)
    col = np.where((fl & (inner > .17))[..., None], green * (1 + .1 * g)[..., None], col); col = np.where((fl & (inner < .075))[..., None], gold, col); col = np.where((fl & (inner > .075) & (inner < .17) & ((U * 8).astype(int) % 2 == 1))[..., None], blue, col)
    line = nd.morphological_gradient(tag, 3) > 0; col = np.where((soft(line.astype(float), 1.1) > .32)[..., None], gold, col)
    f = soft(h, 1) * .12
    col = mix(col, srgb("#1c1510"), np.clip(hole * 1.1, 0, 1) * .9)
    f = f - hole * .05
    return col * hollow(h * .5, 12, 9)[..., None], f + g * .00015, np.clip(.30 + .05 * g + hole * .5 + .1 * (tag == 7), .15, 1)


def marble_col(seed):
    a = noise(seed, 2.6, 1, 30); b = noise(seed + 1, 2.0, 2, 60)
    vein = np.exp(-np.abs(np.sin((U + V * .6) * 2 * math.pi * 2 + a * 1.5 + b * .5)) * 13) * unit(b) + .5 * np.exp(-np.abs(np.sin((U - V) * 2 * math.pi * 3 + b * 2.1)) * 22) * unit(a)
    return mix(srgb("#f2ede2"), srgb("#b7ad9e"), np.clip(vein * .55 + .10 * unit(a), 0, 1))


def marble(seed=40):
    d, i, bu, bv, n = blocks(seed, 4, 1.1, 1.7, .004); g = noise(seed + 9, 1.4, 10, 400); e = smooth(.001, .010, d)
    per = rng(seed).uniform(.92, 1.03, n)[i]
    return marble_col(seed) * (per * (.70 + .30 * e))[..., None], e * .003 + g * .00025, np.clip(.32 + .06 * g, .15, .7)


def plaster(seed=50):
    a, b, g = noise(seed, 2.4, 1, 24), noise(seed + 1, 1.7, 4, 120), noise(seed + 2, .9, 40, 500)
    worn = smooth(1.0, 1.7, a * .8 + b * .55); crack_d = cells(seed + 3, 26)[1] - cells(seed + 3, 26)[0]; crack = smooth(.0035, .0008, crack_d + b * .001) * smooth(.1, 1.1, a)
    h = -worn * .006 + g * .0004 + b * .0012 - crack * .004
    col = mix(srgb("#efdcb8"), srgb("#d9bd8d"), unit(b) * .55 + .2 * unit(a)); drip = smooth(.5, 2.4, soft(rng(seed + 5).standard_normal((N, N)), (150, 4)) * 62)
    col = mix(col, srgb("#c08f5c"), worn * .75) * (1 - .14 * drip)[..., None] * (1 - .5 * crack)[..., None] * (1 + .025 * g)[..., None]
    return col * hollow(h, 8, 40)[..., None], h, np.clip(.88 + .03 * g, .6, 1)


def paving(seed=60):
    d, i, bu, bv, n = blocks(seed, 7, .45, 1.15, .012); r = rng(seed); per = lambda a, b: r.uniform(a, b, n)[i]
    w = noise(seed + 1, 2.2, 2, 50); g = noise(seed + 2, .8, 30, 500); e = smooth(.003, .022, d + noise(seed + 3, 1.5, 6, 90) * .005)
    h = e * .014 + per(-.004, .004) * e + g * .0007 + w * .001
    col = mix(srgb("#c9ab80"), srgb("#a88a66"), per(0, 1)) * (1 + .05 * g + .06 * w)[..., None]
    dust = smooth(-.4, 1.6, w); col = mix(col, srgb("#c9a878"), dust * .45); col = mix(srgb("#7a6144"), col, .3 + .7 * e)
    return col * hollow(h, 9, 26)[..., None], h, np.clip(.90 + .03 * g, .6, 1)


def wood(seed=70):
    n = 7; x = U * n; k = np.floor(x).astype(int); f = np.minimum(x % 1, 1 - x % 1) / n * 2
    r = rng(seed); per = lambda a, b: r.uniform(a, b, n)[k % n]
    fib = soft(rng(seed + 1).standard_normal((N, N)), (46, .9)); fib /= fib.std(); wav = noise(seed + 2, 2.4, 2, 24)
    ring = np.sin((x * 9 + wav * 1.3 + per(0, 9)) * 2.2); e = smooth(.002, .012, f)
    crack = smooth(2.0, 2.9, soft(rng(seed + 4).standard_normal((N, N)), (60, .8)) * 26)
    h = e * .010 + fib * .0009 + ring * .0005 - crack * .004 + per(-.002, .002) * e
    col = mix(srgb("#7a4a26"), srgb("#4a2a15"), unit(ring * .8 + fib * .8)) * (per(.8, 1.2) * (1 - .55 * crack))[..., None]
    return mix(srgb("#1b0f07"), col, .2 + .8 * e), h, np.clip(.68 + .06 * fib * .6 + .2 * crack, .4, 1)


def rock(seed=80):
    a, b, g = noise(seed, 2.5, 1, 30), noise(seed + 1, 1.8, 3, 200), noise(seed + 2, .8, 60, 512)
    d0, d1, i, n = cells(seed + 3, 60, jitter=1.0); w = (d1 - d0) + b * .006; r = rng(seed)
    face = r.uniform(-1, 1, n)[i]; tx, ty = r.uniform(-1, 1, n)[i], r.uniform(-1, 1, n)[i]
    big = 1 - np.abs(np.tanh(noise(seed + 6, 2.3, 2, 18))); crack = smooth(.018, .002, w)
    h = a * .10 + big * .10 + face * .07 + (tx * (U % .12) + ty * (V % .12)) * .5 + b * .028 + g * .003 - crack * .10
    col = mix(srgb("#b08a62"), srgb("#8b6a4c"), unit(a * .6 + face)); col = mix(col, srgb("#c9a67a"), smooth(.4, 1.6, b) * .6); col = mix(col, srgb("#6e6a4a"), smooth(.9, 2.0, noise(seed + 9, 2.2, 3, 50)) * .5)
    return col * (1 + .05 * g)[..., None] * (1 - .55 * crack)[..., None] * hollow(h, 16, 3.4)[..., None], h * .55, np.clip(.92 + .02 * g, .6, 1)


def cloth(seed=90):
    k = 170; wx, wy = np.sin(U * 2 * math.pi * k), np.sin(V * 2 * math.pi * k); a = noise(seed, 2.4, 2, 20)
    fold = np.sin((U * 6 + a * .22) * 2 * math.pi)
    h = np.maximum(wx, wy) * .0006 + fold * .010 + a * .004
    v = .84 + .05 * np.maximum(wx, wy) + .06 * fold + .04 * a
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, 2), h, np.clip(.88 + .04 * wx, .6, 1)


def goldleaf(seed=100):
    d0, d1, i, n = cells(seed, 900); g = noise(seed + 1, 1.6, 6, 200); dent = np.cos(np.clip(d0 * 30, 0, 1) * math.pi)
    col = np.ones((N, N, 1)) * np.array([1.0, .72, .29]) * (1 + .05 * g)[..., None]
    return np.clip(col, 0, 1), dent * .0022 + g * .0012, np.clip(.27 + .07 * g, .12, .6)


def grass(seed=110):
    a, b = noise(seed, 2.4, 1, 24), noise(seed + 1, 1.8, 6, 90); bl = np.zeros((N, N)); r = rng(seed)
    for s in range(6):
        t = r.uniform(-.7, .7); f = nd.gaussian_filter(rng(seed + 20 + s).standard_normal((N, N)), (4.6, .75), mode="wrap"); f = nd.shift(f, (r.integers(0, 99), r.integers(0, 99)), mode="wrap")
        sh = np.round(t * (np.arange(N) - N / 2) * .35).astype(int); f = np.stack([np.roll(f[q], sh[q] % N) for q in range(N)]); f[:8] = f[:8]; bl = np.maximum(bl, f / f.std())
    dry = smooth(-.3, 1.5, a * .8 + b * .4); h = bl * .012 + b * .012
    col = mix(srgb("#5d7d2c"), srgb("#8a8a3e"), dry); col = mix(col, srgb("#b39a5e"), smooth(1.1, 2.4, a + b * .3) * .8)
    return col * (np.clip(.42 + .30 * bl, .25, 1.5))[..., None], h, np.full((N, N), .93)


def soil(seed=120):
    a, b, g = noise(seed, 2.2, 1, 40), noise(seed + 1, 1.5, 8, 200), noise(seed + 2, .8, 60, 512); d0, d1, i, n = cells(seed + 3, 1500); r = rng(seed)
    size = r.uniform(.002, .011, n)[i] * (r.random(n) < .33)[i]; st = np.sqrt(np.clip(1 - (d0 / np.maximum(size, 1e-4)) ** 2, 0, 1))
    h = a * .010 + b * .004 + st * size * 2.2 + g * .0008
    col = mix(srgb("#b8925f"), srgb("#93714a"), unit(a * .7 + b * .6)); col = mix(col, srgb("#c4ab86") * r.uniform(.7, 1.1, n)[i][..., None], st * .85) * (1 + .05 * g)[..., None]
    return col * hollow(h, 7, 26)[..., None], h, np.clip(.94 + .02 * g, .6, 1)


def room(seed=130):
    """what you see through a window: a dark hall with a curtain and a lattice of light"""
    a = noise(seed, 2.2, 1, 12); v = .035 + .02 * unit(a)
    return np.repeat(v[..., None], 3, 2) * np.array([1.25, .9, .62]), np.zeros((N, N)), np.full((N, N), .8)


#        name        maker       size of the tile in metres
LAYERS = [("stone", sandstone, 4.0), ("carve", carving, 4.0), ("plaster", plaster, 5.0), ("marble", marble, 4.0), ("pave", paving, 4.0), ("wood", wood, 2.0), ("rock", rock, 9.0),
          ("cloth", cloth, 1.5), ("gold", goldleaf, 1.0), ("grass", grass, 6.0), ("glow", room, 1.0), ("soil", soil, 4.0), ("inlay", inlay, 4.0)]


def save(k, folder):
    name, f, size = LAYERS[k]; col, h, rough = f()
    c = np.clip(col, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    Image.fromarray((c * 255 + .5).astype(np.uint8)).save(f"{folder}/{k}c.webp", quality=80, method=6)
    px = size / N; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    half = lambda z: z.reshape(N // 2, 2, N // 2, 2).mean((1, 3))
    d = np.concatenate([half(n[..., 0]) * .5 + .5, half(n[..., 1]) * .5 + .5, half(rough)], 0)
    Image.fromarray((np.clip(d, 0, 1) * 255 + .5).astype(np.uint8)).save(f"{folder}/{k}d.webp", quality=84, method=6)
    return name, [round(float(x), 3) for x in col.mean((0, 1))], os.path.getsize(f"{folder}/{k}c.webp") // 1024, os.path.getsize(f"{folder}/{k}d.webp") // 1024


if __name__ == "__main__":
    from multiprocessing import Pool
    folder = sys.argv[1]; os.makedirs(folder, exist_ok=True); which = [int(x) for x in sys.argv[2:]] or range(len(LAYERS))
    with Pool(4) as p:
        for r in p.starmap(save, [(k, folder) for k in which]):
            print(*r)
