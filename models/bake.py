"""
Puts the kingdom together, bakes soft light into every corner, and packs it for the browser.
  python bake.py <folder> [rays]      writes world.bin (gzip: a table of contents, then the numbers of every mesh)
"""
import sys, json, gzip, time, math
from multiprocessing import Pool
import numpy as np
from kit import *
import fort as F, nature as N, beings as B, jewels as J

#   name       where the part stands (x, y, z, turn)
def parts():
    """every piece that can come and go has its own name; the app decides from the month which ones stand"""
    out = []
    def put(name, f, x=0, y=0, z=0, rz=0.0, s=1.0, *a):
        m = Mesh()
        with m.at(x, y, z, rz=rz, s=s):
            if isinstance(f, Mesh): m.add(f)
            else: f(m, *a)
        out.append((name, m, (x, y, z)))
    base = Mesh()
    for f in (F.gate, F.quay, F.walls, F.terraces): f(base)
    with base.at(-26.5, -14.5): F.temple_base(base)
    with base.at(-27.5, 27.5, F.L1): F.stepwell(base)
    st = B.elephant(True); w = Mesh(); q = st["p"]; fn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9); w.chunks = [(q, box_uv(q, fn, 4.0), st["lay"], st["tint"], np.ones(len(q), int))]; w._g = 1
    for sx in (-1, 1):  # the two elephants of stone that guard the gate
        with base.at(sx * 6.6, -12.4, F.QUAY + 1.7, s=.62, rz=sx * .10): base.add(w)
    out.append(("fort", base, (0, 40, 8)))
    put("wall1", F.breach_whole, 0, 0, 0); put("wall0", F.breach_broken, 0, 0, 0)
    for k in range(1, 6): put(f"palace{k}", F.palace(k))
    put("scaffold", F.scaffold)
    V, TR = (-19, 48.5, F.L2), (19.5, 49, F.L2)
    put("vault", F.vault, *V); put("gold", F.vault_gold, *V)
    put("treasury0", F.treasury(0), *TR); put("treasuryx", F.treasury(-1), *TR)
    for k in (1, 2, 3): put(f"treasury{k}", F.treasury(k), *TR)
    put("market", F.market, 20, 14.6, F.L1); put("farm", F.farm, -21, 11.5, F.L1); put("granary", F.granary, -30, 39.4, F.L2)
    PL = [(11.8, 28.8, F.L1), (-6.6, 13.0, F.L1), (-13.4, 28.6, F.L1), (0, 43.5, F.L2), (7.8, 40.2, F.L2), (31.2, 28.0, F.L1), (-26.5, -14.5, F.QUAY - .5), (27, 58.5, F.L2), (29.4, 39.4, F.L2)]
    for i, f in enumerate((F.house(0), F.tree_seat, F.house(1), F.fountain, F.tree_seat, F.house(2), F.temple, F.garden, F.house(3))): put(f"plot{i}", f, *PL[i], 0.0, .82 if i == 4 else 1)
    for i, wd in ((0, (7.4, 6.4)), (2, (6.6, 6)), (3, (6, 6)), (5, (7.6, 6.2)), (7, (6, 6)), (8, (8, 7))): put(f"empty{i}", F.plot, *PL[i], 0.0, 1, *wd, i)
    # models that the app places itself, some of them many times
    put("camp", F.camp); put("campwon", F.camp_won); put("campash", F.camp_ash); put("boat", F.boat)
    a = Mesh(); F.leaf(a); out.append(("door", a, (0, 0, 0)))
    for n, f in J.ALL.items(): put(n, f)
    put("lakepalace", F.lake_palace); put("hillfort", F.hill_fort); put("tower", F.march_tower)
    h = lambda x, y: float(N.height(np.array([x]), np.array([y]))[0]); r = [(27, 104), (24, 124), (34, 140), (30, 160), (44, 176), (48, 196), (54, 207)]
    put("rampart", F.rampart, 0, 0, 0, 0.0, 1, [(x, y, h(x, y)) for x, y in r])
    r = [(-28, 104), (-32, 122), (-26, 138), (-38, 152), (-44, 166)]; m = Mesh(); F.rampart(m, [(x, y, h(x, y)) for x, y in r]); out[-1][1].add(m)
    return out


OPTIONAL_ON_GROUND = ["wall1", "wall0", "palace1", "palace2", "palace3", "palace4", "palace5", "scaffold", "vault", "gold", "treasury0", "market", "farm", "granary"] + [f"plot{i}" for i in range(9)] + [f"empty{i}" for i in (0, 2, 3, 5, 7, 8)]
WITH = {f"palace{k}": [f"palace{j}" for j in range(1, k)] for k in range(2, 6)}
WITH.update({"gold": ["vault"], "treasury1": ["treasury0"], "treasuryx": ["treasury0"], "treasury2": ["treasury0", "treasury1"], "treasury3": ["treasury0", "treasury1", "treasury2"]})
ALONE = {"camp", "campwon", "campash", "boat", "door", "lakepalace", "hillfort", "tower", "rampart", *J.ALL}


# ---------------------------------------------------------------- light
def tracer(P):
    from embreex import rtcore_scene as rtcs
    from embreex.mesh_construction import TriangleMesh
    s = rtcs.EmbreeScene(); TriangleMesh(s, np.asarray(P, np.float32)); return s


def sphere(n):
    """directions over a flat ground, thick where most light comes from"""
    i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.399963; return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)], 1)


def occlusion(scene, p, n, rays, reach=26.0, seed=0):
    """how much of the sky each point sees; far walls give some light back"""
    D = sphere(rays); r = np.random.default_rng(seed); out = np.zeros(len(p)); step = max(1, 1_600_000 // rays)
    for a in range(0, len(p), step):
        q, w = p[a:a + step], n[a:a + step]; k = len(q); t = np.where(np.abs(w[:, 2:3]) < .9, [[0, 0, 1.0]], [[1.0, 0, 0]]); u = np.cross(t, w); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(w, u)
        f = r.uniform(0, TAU, k); c, s = np.cos(f)[:, None], np.sin(f)[:, None]; dx, dy = D[:, 0][None] * c - D[:, 1][None] * s, D[:, 0][None] * s + D[:, 1][None] * c
        d = dx[..., None] * u[:, None] + dy[..., None] * v[:, None] + D[:, 2][None, :, None] * w[:, None]
        o = np.repeat(q, rays, 0).astype(np.float32); d = d.reshape(-1, 3).astype(np.float32); t = scene.run(o, d, dists=np.full(len(o), reach, np.float32), query="DISTANCE").reshape(k, rays)
        hit = t < reach * .999; sky = .55 + .45 * np.clip(d[:, 2].reshape(k, rays) * 2.2 + .6, 0, 1); lum = np.where(hit, .30 * np.clip(t / reach, 0, 1) ** .7, sky); out[a:a + step] = lum.mean(1) / sky.mean(1)
    return np.clip(out, 0, 1)


def lamplight(scene, p, n, lamps, reach=17.0):
    out = np.zeros(len(p))
    for x, y, z, s in lamps:
        d = np.array([x, y, z]) - p; l = np.linalg.norm(d, axis=1); i = np.nonzero(l < reach * s ** .5)[0]
        if not len(i): continue
        c = np.clip((d[i] / l[i, None] * n[i]).sum(1) * .8 + .2, 0, 1); i = i[c > .02]; c = c[c > .02]; e = d[i] / l[i, None]
        block = scene.run((p[i] + n[i] * .02).astype(np.float32), e.astype(np.float32), dists=(l[i] - .45).astype(np.float32), query="OCCLUDED") >= 0
        out[i] += np.where(block, .06, 1) * c * s * 5.5 / (l[i] ** 2 + 1.6) * np.clip(1 - l[i] / (reach * s ** .5), 0, 1)
    return 1 - np.exp(-out)


def corners(m):
    """points, normals, and where to measure the light: a little inside each triangle and above it"""
    P, _, _, _, gr = m.arrays(); g = np.repeat(gr, 3); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); area = np.linalg.norm(fn, axis=1, keepdims=True); fn = fn / np.maximum(area, 1e-12); n = np.repeat(fn, 3, 0); p = P.reshape(-1, 3)
    s = g > 0
    if s.any():
        k = np.concatenate([np.round(p[s] * 1000).astype(np.int64), g[s][:, None]], 1); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); acc = np.zeros((inv.max() + 1, 3)); np.add.at(acc, inv, np.repeat(fn * area, 3, 0)[s]); acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12); n[s] = acc[inv]
    c = np.repeat(P.mean(1), 3, 0); d = c - p; l = np.linalg.norm(d, axis=1, keepdims=True); q = p + d * np.minimum(.3, .30 / np.maximum(l, 1e-6)) + np.repeat(fn, 3, 0) * .025
    return P, p, n, q


def even(p, n, *vals):
    """corners that meet at the same place on the same surface get the same light"""
    k = np.concatenate([np.round(p * 200).astype(np.int64), np.round(n * 8).astype(np.int64)], 1); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); c = np.bincount(inv); return [np.bincount(inv, v)[inv] / c[inv] for v in vals]


ALL = {}
def lamps(*ms): return [(*q["at"], q["size"]) for m in ms for q in m.marks if q["kind"] in ("lamp", "fire")]


def light(job):
    name, rays = job; m = ALL[name]; P, p, n, q = corners(m); t = time.time()
    if name == "land":
        sc = tracer(np.concatenate([P, ALL["fort"].arrays()[0]])); ao = occlusion(sc, q, n, rays); la = lamplight(sc, q, n, lamps(ALL["fort"])); return name, *even(p, n, ao, la), None, None
    if name != "fort":
        near = [] if name in ALONE else ["fort"] + WITH.get(name, []); lo, hi = p.min(0) - 26, p.max(0) + 26; T = [P]
        for x in near: B = ALL[x].arrays()[0]; T.append(B[((B.max(1) > lo) & (B.min(1) < hi)).all(1)])
        if name in ("camp", "campwon", "campash") or (name in J.ALL and name != "j_room"): T.append(np.array([[(-30, -30, 0), (30, -30, 0), (30, 30, 0)], [(-30, -30, 0), (30, 30, 0), (-30, 30, 0)]], float))
        sc = tracer(np.concatenate(T)); L = lamps(m, *[ALL[x] for x in near]); ao = occlusion(sc, q, n, rays); la = lamplight(sc, q, n, L); return name, *even(p, n, ao, la), None, None
    sc = tracer(P); ao = occlusion(sc, q, n, rays); la = lamplight(sc, q, n, lamps(m)); best = np.zeros(len(p)); who = np.zeros(len(p), int)
    for i, x in enumerate(OPTIONAL_ON_GROUND):  # the shade each building throws on the ground around it
        B = ALL[x].arrays()[0]; lo, hi = B.reshape(-1, 3).min(0) - 6, B.reshape(-1, 3).max(0) + 6; j = np.nonzero(((q > lo) & (q < hi)).all(1))[0]
        if len(j): h = occlusion(tracer(B), q[j], n[j], max(24, rays // 2), 14.0); h = 1 - h; k = h > best[j]; best[j[k]] = h[k]; who[j[k]] = i + 1
    ao, la, best = even(p, n, ao, la, best); return name, ao, la, best, np.where(best > .03, who, 0)


# ---------------------------------------------------------------- packing
def planes(a, bits=16):
    """differences from one number to the next, high and low bytes apart: that packs best"""
    a = np.asarray(a).astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, *a.shape[1:]), np.int64)); m = (1 << bits) - 1; z = ((d << 1) ^ (d >> 63)) & m if bits == 32 else np.where(d >= 0, d * 2, -d * 2 - 1) & ((1 << (bits + 1)) - 1)
    z = z.reshape(len(a), -1).T; k = 3 if bits == 16 else 4; return b"".join(((z >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(k))


class Pack:
    def __init__(self): self.toc, self.data, self.at, self.tints = {"meshes": {}, "tints": []}, [], 0, {}

    def tint(self, t):
        t = tuple(round(float(v), 3) for v in t)
        if t not in self.tints: self.tints[t] = len(self.tints); self.toc["tints"].append(t)
        return self.tints[t]

    def _put(self, b): o = self.at; self.data.append(b); self.at += len(b); return o

    def mesh(self, name, p, n, uv, bytes4, tri=None, extra=None, uvs=1024, **info):
        """p, n, uv, four bytes per corner (and maybe two more), welded where all are equal"""
        lo, hi = p.min(0), p.max(0); s = max(float((hi - lo).max()) / 65534, 1e-6); q = np.round((p - lo) / s).astype(np.int64)
        a = np.abs(n).sum(1, keepdims=True); o = n / a; ox = np.where(o[:, 2:] < 0, (1 - np.abs(o[:, 1::-1])) * np.where(o[:, :2] >= 0, 1, -1), o[:, :2]); ox = np.round(ox * 127).astype(np.int64)
        c = np.round((uv.min(0) + uv.max(0)) / 2) if uvs == 1024 else np.zeros(2); t = np.clip(np.round((uv - c) * uvs), -32767, 32767).astype(np.int64)
        R = [q, ox, t, np.asarray(bytes4).astype(np.int64)] + ([np.asarray(extra).astype(np.int64)] if extra is not None else []); K = np.concatenate(R, 1)
        if tri is None: tri = np.arange(len(p)).reshape(-1, 3)
        _, first, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); idx = inv[tri.reshape(-1)]; seen = {}; order = []; new = np.empty(len(idx), np.int64)
        for j, v in enumerate(idx):
            if v not in seen: seen[v] = len(order); order.append(v)
            new[j] = seen[v]
        f = first[np.array(order)]; high = np.maximum.accumulate(new); code = np.concatenate([[0], high[:-1] + 1]) - new  # 0 = the next new corner
        e = {"v": len(f), "i": len(new), "o": [float(v) for v in lo], "s": s, "uo": [float(v) for v in c], "us": uvs, "p": self._put(planes(q[f])), "n": self._put(planes(ox[f], 16)), "u": self._put(planes(t[f], 16)), "b": self._put(np.asarray(bytes4, np.uint8)[f].T.tobytes())}
        if extra is not None: e["x"] = self._put(np.asarray(extra, np.uint8)[f].T.tobytes())
        c4 = code.astype(np.int64); e["t"] = self._put(b"".join(((c4 >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(3))); e.update(info); self.toc["meshes"][name] = e; return len(new) // 3

    def numbers(self, name, a, scale):
        """a table of plain numbers, rounded to 1/scale"""
        a = np.round(np.asarray(a, float) * scale).astype(np.int64); self.toc.setdefault("tables", {})[name] = {"n": a.shape[0], "w": a.shape[1], "k": scale, "at": self._put(planes(a))}

    def save(self, path):
        self.toc["bytes"] = self.at; j = json.dumps(self.toc, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); raw = len(j).to_bytes(4, "little") + j + b"".join(self.data); open(path, "wb").write(gzip.compress(raw, 9, mtime=0)); return len(raw)


def marks(m, at=(0, 0, 0)):
    return [[q["kind"], *[round(float(v), 2) for v in q["at"]], round(q["size"], 2), *([round(float(v), 3) for v in q["tint"]] if q["kind"] == "flag" else [])] for q in m.marks]


def skin(k, m, ao, la):
    """texture places, and four bytes per corner: layer, tint, sky light, lamp light"""
    _, uv, lay, tint, _ = m.arrays(); u, inv = np.unique(np.round(tint, 3), axis=0, return_inverse=True); t = np.array([k.tint(x) for x in u])[inv.reshape(-1)]
    return uv.reshape(-1, 2), np.stack([np.repeat(lay, 3), np.repeat(t, 3), ao * 255, la * 255], 1)


def leaves(k, name, w, c, **info):
    """a plant: its wood as a normal mesh, its leaves as cards"""
    if w.tris(): P, p, n, q = corners(w); z = np.clip(.45 + .55 * p[:, 2] / max(1, p[:, 2].max()), 0, 1); k.mesh(name + ".wood", p, n, *skin(k, w, z, z * 0), **info)
    p, n = np.array(c.p), np.array(c.n); ao = np.array(c.ao); k.mesh(name + ".leaf", p, n, np.array(c.uv), np.stack([ao * 0, np.array(c.bend) * 255, np.clip(ao, 0, 1) * 255, ao * 0], 1), np.array(c.i), uvs=8192, **info)


def main(folder, rays=64):
    t0 = time.time(); ps = parts()
    for n, m, at in ps: ALL[n] = m
    P, tri, nn, W, wet = N.terrain(); q = len(tri); land = Mesh(); land.chunks = [(P[tri], np.zeros((q, 3, 2)), np.full(q, GRASS), np.ones((q, 3)), np.ones(q, int))]; ALL["land"] = land
    print("models", round(time.time() - t0, 1), "s,", sum(m.tris() for m in ALL.values()), "triangles:", ", ".join(f"{n} {m.tris()}" for n, m in ALL.items() if m.tris() > 2500))
    with Pool(4) as pool: R = {r[0]: r[1:] for r in pool.imap_unordered(light, [("fort", rays), ("land", max(24, rays // 2))] + [(n, rays) for n, m, _ in sorted(ps, key=lambda q: -q[1].tris()) if n != "fort"])}
    print("light", round(time.time() - t0, 1), "s"); k = Pack()
    for n, m, at in ps:
        _, p, nor, _ = corners(m); ao, la, best, who = R[n]
        k.mesh(n, p, nor, *skin(k, m, ao, la), extra=None if best is None else np.stack([who, best * 255], 1), at=[round(float(v), 2) for v in at], marks=marks(m))
    ao, la, *_ = R["land"]; i = tri.reshape(-1); k.mesh("land", P[i], nn[i], np.zeros((len(i), 2)), np.concatenate([np.round(W[i] * 255), np.round(wet[i] * 255)[:, None]], 1), extra=np.stack([ao * 255, la * 255], 1))
    for a, kind in enumerate(("mango", "neem", "palm", "bush", "flower", "ashoka", "banyan")):
        leaves(k, f"tree{a}", *N.tree(kind, 2)); leaves(k, f"far{a}", Mesh() if a in (0, 1, 3, 4) else N.tree(kind, 3, True)[0], N.tree(kind, 3, True)[1]) if a < 5 else None
    for n in ("man", "woman", "guard", "soldier"): B.pack(k, n, B.person(n))
    B.pack(k, "elephant", B.elephant()); B.pack(k, "dragon", B.dragon()); k.toc["dye"] = k.tint(B.DYE)
    leaves(k, "wheat", *N.tuft(5, 3, .62, 1.05)); leaves(k, "grass", *N.tuft(6, 2, .6, .55)); leaves(k, "marigold", *N.tuft(7, 2, .5, .62))
    k.numbers("forest", N.forest(), 100); k.numbers("garden", N.inside(), 100); X = np.array(N.CAMPS); k.numbers("camps", np.stack([X[:, 0], X[:, 1], N.height(X[:, 0], X[:, 1]), X[:, 2]], 1), 100)
    S = np.array([N.LAIR, N.NORTH, N.EAST, N.COAST], float); z = N.height(S[:, 0], S[:, 1]); z[3] = 0; k.numbers("far", np.stack([S[:, 0], S[:, 1], z], 1), 100)
    # how deep the lake is, seen from above, steps included: 256 x 256 over 320 m
    g = (np.arange(256) + .5) / 256 * 320 - 160; gx, gy = np.meshgrid(g, g); o = np.stack([gx, gy, np.zeros_like(gx)], -1).reshape(-1, 3); sc = tracer(np.concatenate([P[tri], ALL["fort"].arrays()[0]])); ray = lambda z, far: sc.run((o + [0, 0, .001 * z]).astype(np.float32), np.tile([0, 0, float(z)], (len(o), 1)).astype(np.float32), dists=np.full(len(o), far, np.float32), query="DISTANCE")
    deep = np.where(N.height(gx, gy).ravel() > 0, 0, ray(-1, 7.0)); deep = np.where(ray(1, 5.0) < 4.99, 0, deep); k.toc["depth"] = k._put(np.clip(deep / 7 * 255, 0, 255).astype(np.uint8).tobytes())
    k.toc["optional"] = OPTIONAL_ON_GROUND; k.toc["fields"] = [[x - 21, y + 11.5, F.L1 + .42, w, d] for x, y, w, d in F.FIELDS]
    raw = k.save(f"{folder}/world.bin"); import os; print("packed", round(time.time() - t0, 1), "s,", raw // 1024, "KB,", os.path.getsize(f"{folder}/world.bin") // 1024, "KB as gzip,", sum(e["v"] for e in k.toc["meshes"].values()), "corners"); return k


if __name__ == "__main__": main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 64)
