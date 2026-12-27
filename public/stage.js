/*
 * The director: moves the camera through the living kingdom, follows your fingers, opens the gate, plays the short films and
 * keeps everything quick enough for the device. Draws nothing itself (that is world.js) and knows no money (that is app.js).
 */
import { World } from "/world.js";
const PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = t => (t = clamp(t), t * t * (3 - 2 * t)), out = t => 1 - Math.pow(1 - clamp(t), 3);
const PLACES = { palace: [0, 84, 41, 13], vault: [-19, 48, 26, 9], treasury: [19.5, 49, 23, 8], market: [19.5, 14, 11, 10], farm: [-21, 11, 10, 11], granary: [-30, 39, 21, 4.5], gate: [0, -8, 11, 8], north: [62, 218, 0, 16], east: [104, 118, 0, 10], coast: [-84, 6, 9, 15] };
/* where a sign hangs: over the roof of the building */
const SIGNS = { palace: [0, 82, 50], vault: [-19, 48.5, 37], treasury: [19.5, 48, 30], market: [20, 13, 13], farm: [-21, 12, 13], granary: [-30, 39, 25], gate: [0, -9, 23.5], temple: [-26.5, -14, 16], north: [62, 218, 0], east: [104, 118, 0], coast: [-84, 6, 24] };

/** the most the device can surely do; the frame rate then corrects it */
function strength() {
  const small = Math.min(screen.width, screen.height) < 700, cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4; return cores <= 2 || mem <= 2 ? 0 : small ? 1 : 2;
}
export function able() { try { if (typeof DecompressionStream === "undefined") return false; const c = document.createElement("canvas"), g = c.getContext("webgl2"); if (!g) return false; const ok = !!(g.getExtension("EXT_color_buffer_float") || g.getExtension("EXT_color_buffer_half_float")) && g.getParameter(g.MAX_TEXTURE_SIZE) >= 4096; const l = g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); return ok; } catch (e) { return false; } }

export class Stage {
  /** canvas: full screen. still: no movement of its own. onPick(name, index), onSigns(list), onLost() */
  static async raise(canvas, o = {}) { const tier = o.tier ?? strength(), w = await World.open(canvas, { still: !!o.still, tier, onProgress: o.onProgress }), s = new Stage(canvas, w, o, tier); try { await w.r.compileAsync(w.scene, w.cam); } catch (e) { /* then it happens with the first picture */ } return s; }
  constructor(canvas, w, o, tier) {
    Object.assign(this, { canvas, w, o, tier, still: !!o.still, box: [0, 0, 0, 0], ratio: 1, signs: [], busy: 0, seen: 0, moods: null, away: 0, spin: [0, 0], fingers: new Map(), slow: 0, fast: 0, on: false, dead: false, fly_: null });
    this.best = (navigator.hardwareConcurrency || 4) < 2 ? .5 : Math.min(window.devicePixelRatio || 1, tier ? 2 : 1.25); /* a very small device gets a quarter of the points */ this.ratio = Math.min(this.best, tier === 1 ? 1.6 : this.best); this.fit(); this.hands(); this.tick = this.tick.bind(this);
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.dead = true; this.pause(); if (o.onLost) o.onLost(); });
  }

  /* ---------- the loop: 60 pictures a second while something moves fast, 30 while the kingdom just lives ---------- */
  play() { if (this.on || this.dead) return; this.on = true; this.last = performance.now(); this.next = 0; requestAnimationFrame(this.tick); }
  pause() { this.on = false; }
  wake(ms = 700) { this.awake = Math.max(this.awake || 0, performance.now() + ms); if (this.still) this.dirty = true; }
  tick(now) {
    if (!this.on) return; requestAnimationFrame(this.tick); const quick = this.busy || now < (this.awake || 0), gap = quick ? 14 : now - (this.awake || 0) > 45000 ? 48 : 30; this.w.quick = quick; /* after a while without a touch it breathes more slowly, which saves battery */
    if (now < this.next) return; this.next = now + gap - 4; const dt = Math.min(.1, Math.max(0, (now - this.last) / 1000)); this.last = now;
    if (this.still && !this.dirty && !this.busy && !this.w.jobs.length && !this.w.dirty) return; this.dirty = this.w.dirty = false; this.frame(this.still && !this.busy ? 0 : dt); if (quick && dt > 0) this.pace(dt);
  }
  frame(dt) {
    /* a chart in a panel is drawn every time, the kingdom behind it every third time */
    if (this.jewel && !this.still && !this.busy && this.seen && (this.turn = ((this.turn || 0) + 1) % 3)) { this.owed = (this.owed || 0) + dt; this.jewel(dt); return; } if (this.owed) { dt += this.owed; this.owed = 0; } this.move(dt); this.thunder(dt); this.w.step(dt); this.w.draw(); this.place(); this.seen++; if (this.jewel) this.jewel(dt);
  }
  /** too slow: fewer pixels. Easy: more of them */
  pace(dt) {
    if (dt > .042) { this.slow++; this.fast = 0; } else if (dt < .019) { this.fast++; this.slow = Math.max(0, this.slow - .3); }
    if (this.slow > 14 && this.ratio > .62) { this.slow = 0; this.ratio = Math.max(.62, this.ratio * .84); this.fit(true); } else if (this.fast > 420 && this.ratio < this.best && !this.capped) { this.fast = 0; this.ratio = Math.min(this.best, this.ratio * 1.12); this.fit(true); this.capped = this.ratio >= this.best; }
  }
  fit(keep) { const W = window.innerWidth, H = window.innerHeight; this.W = W; this.H = H; this.w.resize(W, H, this.ratio); this.w.size2 = [W, H]; if (!keep) this.frameAll(); this.dirty = true; }
  /** what covers the screen: top, right, bottom, left in points. The camera looks at the middle of what is left */
  cover(top, right, bottom, left) { this.box = [top, right, bottom, left]; this.frameAll(); }
  frameAll() { const [t, r, b, l] = this.box, W = this.W, H = this.H, w = Math.max(80, W - l - r), h = Math.max(80, H - t - b); this.w.free = [w / W, h / H]; this.aimLens = [(l + w / 2 - W / 2) / (W / 2), -(t + h / 2 - H / 2) / (H / 2)]; if (!this.fly_ && !this.busy && !this.touched) { this.w.lens = this.aimLens.slice(); if (this.at) Object.assign(this.w.view, this.w.where(this.at)); } }

  /* ---------- flights ---------- */
  /** flies to a place. Returns a promise that is kept when it has arrived */
  fly(name, ms = 1500, more = {}) {
    const w = this.w, to = { ...w.where(name), ...more }, from = { ...w.view }; delete from.path; this.at = name; this.touched = false; this.spin = [0, 0]; if (this.fly_) this.fly_.done(false);
    if (this.still || ms <= 0) { w.view = to; w.lens = this.aimLens.slice(); w.aim(); this.dirty = true; return Promise.resolve(true); }
    const l0 = w.lens.slice(); let az = to.az - from.az; az -= Math.round(az / (2 * PI)) * 2 * PI; const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), lift = Math.min(.18, far * .0016); this.busy++;
    return new Promise(ok => { let t = 0; this.fly_ = { step: dt => { t += dt * 1000 / ms; const k = soft(soft(t) * .55 + clamp(t) * .45), v = w.view; for (const n of ["x", "y", "z", "fov"]) v[n] = mix(from[n], to[n], k); v.d = Math.exp(mix(Math.log(from.d), Math.log(to.d), k)) * (1 + Math.sin(PI * clamp(t)) * far * .0012); v.az = from.az + az * k; v.el = mix(from.el, to.el, k) + Math.sin(PI * clamp(t)) * lift; v.close = to.close; delete v.path; w.lens = [mix(l0[0], this.aimLens[0], k), mix(l0[1], this.aimLens[1], k)]; if (t >= 1) { Object.assign(v, w.where(name), more); w.lens = this.aimLens.slice(); this.fly_.done(true); } }, done: v => { this.fly_ = null; this.busy--; ok(v); } }; });
  }
  /** along points: [[time 0..1, x, y, z, look x, look y, look z, fov], ...] */
  ride(points, ms) {
    const w = this.w, P = points, n = P.length, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), v3 = (x, y, z) => { const v = w.cam.position.clone(); return v.set(x, y, z); }; if (this.fly_) this.fly_.done(false); this.busy++;
    return new Promise(ok => { let t = 0; this.fly_ = { step: dt => { t = Math.min(1, t + dt * 1000 / ms); let i = 0; while (i < n - 2 && t > P[i + 1][0]) i++; const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], f = clamp((t - b[0]) / (c[0] - b[0])), q = k => cr(a[k], b[k], c[k], d[k], f); w.view.path = { p: v3(q(1), q(2), q(3)), t: v3(q(4), q(5), q(6)) }; w.view.fov = q(7); if (t >= 1) this.fly_.done(true); }, done: v => { this.fly_ = null; this.busy--; ok(v); } }; });
  }
  /** a moment that lasts: f(0..1) every picture */
  during(ms, f) { return new Promise(ok => { let t = 0; const me = dt => { t += dt * 1000 / ms; const end = t >= 1 || this.skipping; f(end ? 1 : clamp(t)); this.dirty = true; if (end) { ok(); return true; } }; this.w.jobs.push(me); }); }
  move(dt) {
    if (this.fly_) { this.fly_.step(this.skipping ? 99 : dt); return; } const v = this.w.view, s = this.spin; if (this.fingers.size || (!s[0] && !s[1])) return; v.az += s[0] * dt; v.el += s[1] * dt; const k = Math.exp(-4.2 * dt); s[0] *= k; s[1] *= k; if (Math.abs(s[0]) + Math.abs(s[1]) < .003) this.spin = [0, 0]; this.hold(); this.wake(120);
  }
  hold() { const v = this.w.view, h = this.w.where("home"); v.az = clamp(v.az, h.az - 1.15, h.az + 1.15); v.el = clamp(v.el, .06, 1.05); v.d = clamp(v.d, 26, h.d * 1.35); v.x = clamp(v.x, -70, 80); v.y = clamp(v.y, -45, 125); v.z = clamp(v.z, 4, 60); }

  /* ---------- your fingers ---------- */
  hands() {
    const c = this.canvas, F = this.fingers; let moved = 0, down = 0, two = null, lastT = 0; c.style.touchAction = "none"; const free = () => !this.locked && !this.busy;
    c.addEventListener("pointerdown", e => { if (this.film_) return this.skip(); if (this.o.onTouch && this.o.onTouch()) return; if (this.fly_ && !this.locked) this.fly_.done(false); /* your finger is stronger than a flight */ if (!free()) return; try { c.setPointerCapture(e.pointerId); } catch (x) { /* a finger that has gone already */ } F.set(e.pointerId, [e.clientX, e.clientY]); this.spin = [0, 0]; two = null; if (F.size === 1) { moved = 0; down = performance.now(); } else moved = 99; this.wake(); });
    c.addEventListener("pointermove", e => {
      const p = F.get(e.pointerId); if (!p || !free()) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], v = this.w.view; moved += Math.abs(dx) + Math.abs(dy); F.set(e.pointerId, [e.clientX, e.clientY]); if (moved < 7) return; this.touched = true; delete v.path;
      if (F.size === 1) { const k = Math.min(1, v.d / 160) * .7 + .3, a = -dx / this.W * 1.9 * k, b = dy / this.H * 1.5 * k, now = performance.now(), dt = Math.max(8, now - lastT) / 1000; lastT = now; v.az += a; v.el += b; this.spin = [mix(this.spin[0], clamp(a / dt, -2.4, 2.4), .4), mix(this.spin[1], clamp(b / dt, -1.6, 1.6), .4)]; }
      else { const q = [...F.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), x = (q[0][0] + q[1][0]) / 2, y = (q[0][1] + q[1][1]) / 2; if (two) { v.d *= two.d / Math.max(20, d); this.slide(x - two.x, y - two.y); } two = { d, x, y }; } this.hold(); this.wake();
    });
    const up = e => { const had = F.delete(e.pointerId); two = null; if (!had) return; if (performance.now() - lastT > 90) this.spin = [0, 0]; if (!F.size && moved < 9 && performance.now() - down < 500 && e.type === "pointerup" && free()) this.pick(e.clientX, e.clientY); this.wake(); }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); if (!free()) return; const v = this.w.view; this.touched = true; delete v.path; if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) v.d *= Math.exp(clamp(e.deltaY, -60, 60) * (e.ctrlKey ? .010 : .0024)); else v.az += clamp(e.deltaX, -60, 60) * .0016; this.hold(); this.wake(); }, { passive: false });
  }
  slide(dx, dy) { const v = this.w.view, k = v.d * Math.tan(v.fov * PI / 360) * 2 / this.H, c = Math.cos(v.az), s = Math.sin(v.az); v.x += (-dx * c + dy * -s * -1) * k * (dx || dy ? 1 : 0); v.y += (-dx * s + dy * c) * k * 1.3; }
  /** keys: arrows turn, + and - go nearer */
  key(k) { const v = this.w.view; const d = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .07], ArrowDown: [0, -.07] }[k]; if (d) { v.az += d[0]; v.el += d[1]; } else if (k === "+" || k === "=") v.d *= .88; else if (k === "-") v.d *= 1.13; else return false; this.touched = true; delete v.path; this.hold(); this.wake(); return true; }
  spots() { const w = this.w, L = Object.entries(PLACES).map(([n, p]) => { const f = { north: w.hillfort, east: w.tower, coast: w.lakepalace }[n]; return [n, f ? f.position.x : p[0], f ? f.position.y : p[1], f ? f.position.z + 8 : p[2], p[3]]; }); w.camps.forEach((c, i) => { if (c.kind) L.push(["camp", c.x, c.y, c.z + 3, 7.5, i]); }); if (w.dragon.visible) L.push(["dragon", w.dragon.position.x, w.dragon.position.y, w.dragon.position.z, 17]); return L; }
  pick(px, py) {
    const c = this.w.cam, o = c.position, d = o.clone().set(px / this.W * 2 - 1, 1 - py / this.H * 2, .5).unproject(c).sub(o).normalize(); let best = null; for (const s of this.spots()) { const v = o.clone().set(s[1], s[2], s[3]).sub(o), t = v.dot(d), q = v.lengthSq() - t * t; if (t > 0 && q < s[4] * s[4] && (!best || q / (s[4] * s[4]) + t * .002 < best.k)) best = { k: q / (s[4] * s[4]) + t * .002, s }; } if (this.o.onPick) this.o.onPick(best ? best.s[0] : "", best ? best.s[5] : undefined);
  }
  /** where the signs are on the screen: [{ name, i, x, y, far }] */
  place() {
    if (!this.o.onSigns) return; const c = this.w.cam, v = c.position.clone(), L = [], put = (name, x, y, z, i) => { v.set(x, y, z).project(c); if (v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.1) L.push({ name, i, x: (v.x * .5 + .5) * this.W, y: (.5 - v.y * .5) * this.H, far: v.z }); }, w = this.w;
    for (const n in SIGNS) { const p = SIGNS[n], f = { north: w.hillfort, east: w.tower, coast: w.lakepalace }[n]; put(n, f ? f.position.x : p[0], f ? f.position.y : p[1], f ? f.position.z + (n === "coast" ? 20 : 26) : n === "palace" ? p[2] + (this.tall || 0) : p[2]); } w.camps.forEach((c2, i) => { if (c2.kind) put("camp", c2.x, c2.y, c2.z + 6.6, i); }); if (w.dragon.visible) put("dragon", w.dragon.position.x, w.dragon.position.y, w.dragon.position.z + 5); this.o.onSigns(L);
  }

  /* ---------- light and weather change slowly ---------- */
  mood(hour, cloudy, storm, ms = 1600) {
    const w = this.w, a = { ...w.sky }, b = { hour, cloudy, storm }; let dh = hour - a.hour; if (dh > 12) dh -= 24; if (dh < -12) dh += 24; if (Math.abs(dh) < .02 && a.cloudy === cloudy && a.storm === storm) return; this.moods = {}; const me = this.moods, set = k => { w.sky = { hour: ((a.hour + dh * k) % 24 + 24) % 24, cloudy: mix(a.cloudy, cloudy, k), storm: mix(a.storm, storm, k) }; w.weather(); };
    if (this.still || ms <= 0) return set(1); let t = 0, n = 0; w.jobs.push(dt => { if (this.moods !== me) return true; t += dt * 1000 / ms; if (t >= 1) { set(1); return true; } if (++n % 3 === 0) set(soft(t)); return false; }); this.wake(ms);
  }
  /** lightning now and then while it storms */
  thunder(dt) { const U = this.w.U.flash; if (this.w.sky.storm < .6 || this.still) { U.value = 0; return; } this.bolt = (this.bolt ?? 4) - dt; if (this.bolt < 0) { this.bolt = 5 + Math.random() * 9; this.flash = 1; } if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 2.4); U.value = Math.pow(this.flash, 2) * (Math.sin(this.flash * 40) > -.3 ? 1 : .2) * 2.2; } else U.value = 0; }

  /* ---------- the month ---------- */
  /** s: what stands (see landState in app.js). how: { hour, now: at once, quick: shorter } */
  show(s, how = {}) {
    const w = this.w, now = how.now || this.still; this.tall = [0, 0, 2, 8, 19, 30][s.stage] || 0; w.stand(s.on, now); w.camping(s.camps, now); w.lands(...s.lands); if (!w.dragonAt) { w.dragon.visible = s.dragon; if (!s.dragon) w.breath.o.geometry.instanceCount = 0; }
    const from = {}, H = ["vault", "market", "farm"]; H.forEach(n => { from[n] = w.parts[n].dmg; }); if (now) H.forEach(n => w.hurt(n, s.hurt[n] ? 1 : 0)); else if (H.some(n => from[n] !== (s.hurt[n] ? 1 : 0))) { const me = this.hurting = {}; let t = 0; w.jobs.push(dt => { if (this.hurting !== me) return true; t += dt / 1.1; H.forEach(n => w.hurt(n, mix(from[n], s.hurt[n] ? 1 : 0, soft(t)))); if (t >= 1) { w.dress(); return true; } }); }
    w.dress(); this.mood(how.hour ?? w.sky.hour, s.sky[0], s.sky[1], now ? 0 : how.quick ? 500 : 1500); this.wake(1800); this.dirty = true;
  }
  /** something was saved: a little light where it belongs */
  ping(name, good) { const p = PLACES[name], w = this.w; if (!p || this.still) return; w.burst(p[0], p[1] - 6, p[2] + 5, good ? 6 : 4, good ? [9, 5.6, 1.8] : [8, 3.2, 1.6], good ? 70 : 40); this.wake(1600); }

  /* ---------- the gate ---------- */
  /** 0..4 lamps burn beside the closed gate */
  lamps(n) {
    const w = this.w, L = this.pins = this.pins || w.m.toc.meshes.fort.marks.filter(m => m[0] === "pin").sort((a, b) => a[1] - b[1]).map(m => ({ at: m.slice(1, 4), now: 0, want: 0 })); L.forEach((p, i) => { p.want = i < n ? 1 : 0; if (this.still) p.now = p.want; }); this.burn(); if (!this.burning && !this.still) { this.burning = true; w.jobs.push(dt => { L.forEach(p => { p.now += (p.want - p.now) * Math.min(1, dt * 9); }); this.burn(); if (L.every(p => Math.abs(p.want - p.now) < .01) && !L.some(p => p.want)) { this.burning = false; return true; } }); } this.wake(900);
  }
  burn() { const w = this.w, P = w.breath, t = w.time; this.pins.forEach((p, i) => w.U.pins.value[i].set(p.at[0], p.at[1], p.at[2] + .2, p.now * 5.2 * (this.still ? 1 : .9 + .1 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.7 + i)))); if (w.dragon.visible) return; this.pins.forEach((p, i) => { for (let k = 0; k < 8; k++) { P.at.setXYZ(i * 8 + k, p.at[0], p.at[1], p.at[2] - .05 + k * .004); P.how.setXYZW(i * 8 + k, k ? 1 : 2, k / 8 + i * .13, p.now > .02 ? (k ? .42 : 1.7) * p.now : 0, 1.3); } }); P.at.needsUpdate = P.how.needsUpdate = true; P.o.geometry.instanceCount = 32; }
  /** stands before the closed gate. Nothing of you is in this picture */
  async knock() { const w = this.w; this.locked = true; w.dragon.visible = false; w.shut(1); this.lamps(0); w.view = w.where("gate"); this.at = "gate"; this.touched = false; w.lens = this.aimLens.slice(); w.weather(); this.dirty = true; }
  /** the gate swings open and the camera flies through, then draws back until the whole kingdom is in sight */
  async enter(onInside) {
    this.film_ = true; this.skipping = false; try { await this.inside(onInside); } finally { this.film_ = this.skipping = false; this.locked = false; }
  }
  async inside(onInside) {
    const w = this.w, g = w.where("gate"), fast = this.entered ? .62 : 1, swing = () => this.during(1200 * fast, k => w.shut(1 - out(k))); /* the first time it takes its time, later it is quicker */ this.entered = true; if (this.still) { w.shut(0); this.lamps(0); w.view.close = false; await this.fly("home", 0); w.weather(); this.locked = false; if (onInside) onInside(); return; }
    const y0 = g.y - Math.cos(g.el) * g.d, z0 = g.z + Math.sin(g.el) * g.d; w.sparks(70, i => ({ p: [(Math.random() - .5) * 4, -7.4, 3 + Math.random() * 6], v: [(Math.random() - .5) * 2, -2.6 - Math.random() * 4, (Math.random() - .3) * 1.5], c: [6, 3.6, 1.3], life: 1.6, size: .13, drag: 1.1, fall: .4, age: -.3 * i })); swing(); w.lens0 = w.lens.slice(); const lens = this.during(1300 * fast, k => { w.lens = [mix(w.lens0[0], this.aimLens[0], soft(k)), mix(w.lens0[1], this.aimLens[1], soft(k))]; });
    await this.ride([[0, 0, y0, z0, 0, -9, g.z, g.fov], [.24, 0, y0 + 9, 7.0, 0, 0, 8.6, g.fov], [.46, 0, -5, 7.2, 0, 26, 15, 58], [.62, 0, 7, 14.5, 0, 60, 30, 62], [.80, -1, 13, 27, 0, 84, 38, 60], [1, -2, 6, 41, 0, 84, 37, 56]], 2150 * fast); await lens; w.view.close = false; w.aim(); if (onInside) onInside();
    const p = w.view.path.p, t = [0, 62, 33], dx = p.x - t[0], dy = p.y - t[1], dz = p.z - t[2], d = Math.hypot(dx, dy, dz); delete w.view.path; Object.assign(w.view, { x: t[0], y: t[1], z: t[2], d, el: Math.asin(dz / d), az: Math.atan2(dx, -dy) }); this.lamps(0); await this.fly("home", 1500 * fast); this.locked = false; w.shut(0);
  }

  /* ---------- films: three to five seconds, a tap ends them ---------- */
  skip() { if (this.film_) { this.skipping = true; this.wake(300); } }
  async film(make) { if (this.still || this.dead || !this.on) return false; if (this.film_) this.skip(); while (this.film_) await new Promise(ok => setTimeout(ok, 40)); this.film_ = true; this.skipping = false; try { await make(); } finally { this.film_ = false; this.skipping = false; } return true; }
  rest(ms) { return this.during(ms, () => {}); }
  /** a new star over the palace */
  starFilm(n = 1) {
    return this.film(async () => { const w = this.w, s = w.star, top = [0, 84, 74 + (this.tall || 0) * .5]; await this.fly("star", 1300); s.visible = true; s.position.set(...top); w.sparks(120, () => { const a = Math.random() * 2 * PI, r = 14 + Math.random() * 10, x = Math.cos(a) * r, z = Math.sin(a) * r; return { p: [top[0] + x, top[1], top[2] + z], v: [-x * 1.5, 0, -z * 1.5], c: [7, 4.2, 1.3], life: .75, drag: .2, fall: 0, size: .55 }; });
      await this.during(650, k => { s.scale.setScalar(.01 + 5.2 * out(k)); s.rotation.set(0, 0, k * PI * 2); s.updateMatrix(); }); w.burst(...top, 17, [9, 5.4, 1.7], 150); [[-22, 76, 82], [20, 90, 86], [-12, 100, 92], [26, 70, 74]].forEach((p, i) => w.burst(...p, 11, [[8, 2.0, 1.2], [1.4, 7, 3.2], [2.2, 4, 9], [9, 6, 2]][i], 70, .35 + i * .28)); w.film.uniforms.veilC.value.set(1, .9, .65);
      await this.during(2100, k => { s.rotation.set(0, Math.sin(k * 9) * .08, k * PI * 1.6); s.scale.setScalar(5.2 + Math.sin(k * 14) * .18); w.film.uniforms.veil.value = Math.max(0, .5 - k * 3); s.updateMatrix(); }); w.film.uniforms.veil.value = 0; await this.during(450, k => s.scale.setScalar(5.2 * (1 - soft(k)) + .01)); s.visible = false; await this.fly("home", 1200); });
  }
  /** an EMI is beaten: its camp burns down, your pavilion rises */
  campFilm(i) {
    return this.film(async () => { const w = this.w, c = w.camps[i]; if (!c) return; c.camp.visible = true; c.won.visible = c.ash.visible = false; c.kind = "enemy"; w.dress(); const cz = c.z + 3; await this.fly({ at: [c.x, c.y, cz + .5], az: 20, el: 15, w: 11, h: 9, fov: 42 }, 1500); const fire = k => { if (Math.random() < k) w.sparks(3, () => ({ p: [c.x + (Math.random() - .5) * 11, c.y + (Math.random() - .5) * 7, c.z + Math.random() * 2], v: [(Math.random() - .5) * 2, (Math.random() - .5) * 2, 4 + Math.random() * 6], c: [9, 2.6 + Math.random() * 2, .5], life: 1.1, size: .9 + Math.random(), drag: .8, fall: -2 })); };
      await this.during(1500, k => { fire(.95); c.camp.position.z = c.z - soft((k - .35) / .65) * 5; c.camp.updateMatrix(); }); c.camp.visible = false; c.camp.position.z = c.z; c.camp.updateMatrix(); c.ash.visible = true; c.kind = ""; w.dress(); await this.rest(350); c.kind = "won"; c.won.visible = true; w.dress(); w.sparks(80, () => ({ p: [c.x + (Math.random() - .5) * 9, c.y + (Math.random() - .5) * 9, c.z + 11 + Math.random() * 5], v: [Math.random() - .5, Math.random() - .5, -1.5], c: [[7, 4, 1.2], [6, 1.2, 1.6], [1.2, 5.5, 2.4]][Math.floor(Math.random() * 3)], life: 2.6, size: .28, drag: .4, fall: .6, wink: true }));
      await this.during(1300, k => { c.won.position.z = c.z - (1 - out(k)) * 8; c.won.updateMatrix(); }); c.ash.visible = false; w.r.shadowMap.needsUpdate = true; w.burst(c.x, c.y, c.z + 13, 8, [9, 5.4, 1.7], 80); await this.rest(900); await this.fly("home", 1300); });
  }
  /** the longest loan is paid off: the dragon falls */
  dragonFilm() {
    return this.film(async () => { const w = this.w, d = w.dragon; d.visible = true; const p0 = d.position.clone().set(-6, 128, 82); w.dragonAt = p0.clone(); await this.fly({ at: [-6, 128, 80], az: -6, el: 3, w: 30, h: 24, fov: 46 }, 1500); w.burst(p0.x, p0.y - 6, p0.z + 2, 9, [9, 7, 3], 120); const smoke = () => w.sparks(4, () => ({ p: [w.dragonAt.x + (Math.random() - .5) * 8, w.dragonAt.y, w.dragonAt.z + (Math.random() - .5) * 4], v: [(Math.random() - .5) * 3, 0, 2 + Math.random() * 3], c: [6, 1.8, .4], life: .9, size: 1.1, drag: 1, fall: -1 }));
      await this.during(2100, k => { smoke(); const f = k * k; w.dragonAt.set(p0.x - 34 * k, p0.y + 46 * k, p0.z - 40 * f); w.view.x = w.dragonAt.x * .85; w.view.y = w.dragonAt.y; w.view.z = w.dragonAt.z; }); w.burst(w.dragonAt.x, w.dragonAt.y - 6, w.dragonAt.z + 6, 16, [9, 4, 1], 160); w.film.uniforms.veilC.value.set(1, .75, .4); d.visible = false; w.breath.o.geometry.instanceCount = 0; await this.during(900, k => { w.film.uniforms.veil.value = Math.max(0, .55 - k * 2); }); w.film.uniforms.veil.value = 0; w.dragonAt = null; [[-16, 110, 88], [10, 116, 94], [-2, 104, 80]].forEach((p, i) => w.burst(...p, 10, [[9, 5.4, 1.7], [1.4, 7, 3.2], [8, 2, 1.2]][i], 80, i * .25)); await this.rest(1300); await this.fly("home", 1400); });
  }
  /** a chest is full: gold pours into the treasury */
  chestFilm() { return this.film(async () => { const w = this.w; await this.fly("treasury", 1300); w.rain(19.5, 41.8, 18.05, 80); w.burst(19.5, 42, 28, 8, [9, 5.6, 1.8], 90, .5); await this.rest(2600); w.coins.visible = false; w.coins.list = null; await this.fly("home", 1200); }); }
  close() { this.pause(); this.dead = true; try { this.w.r.dispose(); this.w.r.forceContextLoss(); } catch (e) { /* it is gone already */ } }
}
