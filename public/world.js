/*
 * The living kingdom: draws the fort, the lake and the sky in 3D. No money is worked out here; app.js says what stands where.
 * The models and surfaces in /world/ are made by the scripts in models/. x = east, y = north, z = up, in metres.
 */
import * as T from "/vendor/three.js";

/* the files in /world/ may stay on the device for a year; their address changes when they change (npm test tells the new number) */
const BASE = "/world/", MADE = "?v=a89b39e3", LAYERS = 13, PI = Math.PI, V3 = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = t => (t = clamp(t), t * t * (3 - 2 * t));
const rgb = h => new T.Color(h); /* "#d9a93f" as linear light */

/* =====================================================================
   1. LOADING
   ===================================================================== */
/* About thirty files come at the same moment. When one of them gets lost on the way, or the server is too busy for it, it is asked for again: after 0.3, 0.9 and 2.7 seconds. */
async function fetched(name, how) {
  for (let i = 0; ; i++) try { const r = await fetch(BASE + name + MADE, i ? { cache: "reload" } : {}); if (!r.ok) throw new Error(`${name}: ${r.status}`); return await how(r); } catch (e) { if (i > 2) throw e; await new Promise(ok => setTimeout(ok, 300 * 3 ** i)); }
}
/** world.bin: gzip, then a table of contents and the numbers of every mesh (see models/bake.py) */
async function models() {
  const all = new Uint8Array(await fetched("world.bin", r => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()));
  const n = new DataView(all.buffer).getUint32(0, true); return { toc: JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))), data: all.subarray(4 + n) };
}
/** numbers were kept as differences, low, middle and high byte apart */
function numbers(d, at, n, w, out, step = w, k = 1, off = null) {
  const m = n * w;
  for (let c = 0; c < w; c++) for (let i = 0, a = at + c * n, s = 0; i < n; i++, a++) { const z = d[a] | d[a + m] << 8 | d[a + 2 * m] << 16; s += z & 1 ? -((z + 1) >> 1) : z >> 1; out[i * step + c] = s * k + (off ? off[c] : 0); }
  return out;
}
function geometry({ toc, data }, name) {
  const e = toc.meshes[name], n = e.v, g = new T.BufferGeometry(), put = (key, a, w, norm) => g.setAttribute(key, new T.BufferAttribute(a, w, norm));
  put("position", numbers(data, e.p, n, 3, new Float32Array(n * 3), 3, e.s, e.o), 3); put("uv", numbers(data, e.u, n, 2, new Float32Array(n * 2), 2, 1 / e.us, e.uo), 2);
  const o = numbers(data, e.n, n, 2, new Int16Array(n * 2)), nor = new Int8Array(n * 4), four = (at, w) => { const a = new Uint8Array(n * 4); for (let c = 0; c < w; c++) for (let i = 0; i < n; i++) a[i * 4 + c] = data[at + c * n + i]; return a; };
  for (let i = 0; i < n; i++) { let x = o[i * 2] / 127, y = o[i * 2 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; const l = 127 / Math.hypot(x, y, z); nor[i * 4] = x * l; nor[i * 4 + 1] = y * l; nor[i * 4 + 2] = z * l; }
  put("normal", nor, 4, true); put("b", four(e.b, 4), 4); if (e.x !== undefined) put("x", four(e.x, 2), 4);
  const t = new (n > 65535 ? Uint32Array : Uint16Array)(e.i), a = e.t, m = e.i;
  for (let i = 0, next = 0; i < m; i++) { const c = data[a + i] | data[a + m + i] << 8 | data[a + 2 * m + i] << 16; t[i] = next - c; if (!c) next++; }
  g.setIndex(new T.BufferAttribute(t, 1)); g.computeBoundingSphere(); return g;
}
function table({ toc, data }, name) { const e = toc.tables[name], a = numbers(data, e.at, e.n, e.w, new Float32Array(e.n * e.w), e.w, 1 / e.k); return Array.from({ length: e.n }, (_, i) => a.subarray(i * e.w, i * e.w + e.w)); }
const picture = name => fetched(name, async r => { const b = await r.blob(); try { return await createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); } catch (e) { return createImageBitmap(b); } }); /* older Safari knows no options */

/* =====================================================================
   2. SHADERS
   ===================================================================== */
const NOISE = /* glsl */`
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p, float w) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 j = mod(i, w), k = mod(i + 1., w); return mix(mix(hash(j), hash(vec2(k.x, j.y)), f.x), mix(hash(vec2(j.x, k.y)), hash(k), f.x), f.y); }`;
/* light, air and colour, the same for everything */
const AIR = /* glsl */`
uniform vec3 sunD, sunC, skyA, gndA, hazeC, glowC, lampC; uniform float time, night, hazeD, wet, cover, flash; uniform samplerCube env; uniform sampler2D tn;
vec3 haze(vec3 c, vec3 w) {
  vec3 v = w - cameraPosition; float l = length(v); vec3 d = v / l; float f = 1. - exp(-max(l - 90., l * .22) * hazeD * mix(.34, 1., exp(-max(w.z, 0.) / 70.)));
  return mix(c, hazeC + glowC * pow(max(dot(d, sunD), 0.), 5.) * .8, min(f, .97));
}
float cloudShade(vec3 w) { vec2 p = (w.xy - sunD.xy / max(sunD.z, .2) * w.z) * .0021 + time * vec2(.0016, .0006); float n = texture2D(tn, p).r; return mix(1., .34, smoothstep(.40, .66, n) * smoothstep(.05, .35, cover) * (1. - smoothstep(.75, 1., cover))); }
vec3 light(vec3 alb, vec3 N, vec3 V, vec3 w, float rough, float metal, float ao, float lamp, float sh) {
  float nl = dot(N, sunD), nv = max(dot(N, V), .02); vec3 sun = sunC * cloudShade(w) * sh;
  vec3 a3 = max(vec3(ao), ((ao * (2.04 * alb - .33) - (4.80 * alb - .64)) * ao + 2.76 * alb + .69) * ao); /* light that bounces in corners takes the colour of the stone */
  vec3 amb = mix(gndA, skyA, N.z * .5 + .5) + skyA * flash; vec3 dif = alb * (1. - metal) * (sun * max(nl, 0.) + amb * a3 + lampC * lamp);
  vec3 F0 = mix(vec3(.04), alb, metal), H = normalize(V + sunD); float r = max(rough, .08), a = r * r, a2 = a * a, nh = max(dot(N, H), 0.), q = nh * nh * (a2 - 1.) + 1., k = a * .5;
  float D = a2 / (3.1416 * q * q), G = .25 / ((nv * (1. - k) + k) * (max(nl, 0.) * (1. - k) + k) + 1e-4); vec3 F = F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.);
  vec4 c0 = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a4 = min(c0.x * c0.x, exp2(-9.28 * nv)) * c0.x + c0.y; vec2 AB = vec2(-1.04, 1.04) * a4 + c0.zw;
  vec3 e = textureLod(env, reflect(-V, N), r * 5.5).rgb; e = mix(e, dot(e, vec3(.3, .5, .2)) * vec3(1.22, 1.02, .80), metal * .75); /* gold shows its own colour, not that of the sky */ return dif + sun * max(nl, 0.) * min(D * G, 10.) * F + (e * mix(1., ao, .7) + metal * (amb * .55 + sun * .10) + lampC * lamp * .35) * (F0 * AB.x + AB.y) * mix(1., ao, .5);
}`;
const SHADOW_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>`;
const SHADOW_F = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
float shadow() {
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow s = directionalLightShadows[0]; return getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[0]);
#else
  return 1.;
#endif
}`;
const PLACE = /* glsl */`
  vec3 objectNormal = normal; mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
#endif`;
const PLACED = /* glsl */`
  vec4 worldPosition = M * vec4(p, 1.); vW = worldPosition.xyz; vN = normalize(mat3(M) * objectNormal); vec3 transformedNormal = normalize(mat3(viewMatrix) * vN);
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * viewMatrix * worldPosition;`;

/* stone, marble, gold, wood, cloth: everything that was built */
const STONE_V = /* glsl */`
attribute vec4 b;
#ifdef SHADES
attribute vec2 x; uniform float built[40];
#endif
uniform vec3 tints[160]; uniform float dmg; varying vec3 vW, vN, vC; varying vec2 vT; varying vec4 vB;
${SHADOW_V}
void main() {
  ${PLACE}
  vec3 p = position; float ao = b.z / 255.;
#ifdef SHADES
  int who = int(x.x + .5); if (who > 0) ao *= 1. - built[who] * x.y / 255.;
#endif
  vT = uv; vC = tints[int(b.y + .5)]; vB = vec4(b.x, ao, b.w / 255., position.z);
  ${PLACED}
}`;
const STONE_F = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tc, td; uniform float dmg, bumpy, veiled, lit; uniform vec4 pins[4]; varying vec3 vW, vN, vC; varying vec2 vT; varying vec4 vB;
${SHADOW_F}
${AIR}
vec3 bump(vec3 N, vec3 p, vec2 uv, vec2 s) { vec3 a = dFdx(p), c = dFdy(p); vec2 u = dFdx(uv), v = dFdy(uv); vec3 y = cross(c, N), x = cross(N, a), t = y * u.x + x * v.x, k = y * u.y + x * v.y; float m = max(dot(t, t), dot(k, k)); return normalize((t * s.x + k * s.y) * (m == 0. ? 0. : inversesqrt(m)) + N); }
void main() {
  float lay = floor(vB.x + .5); vec2 t = vec2(vT.x, -vT.y); vec3 c = texture(tc, vec3(t, lay)).rgb * vC, d = texture(td, vec3(t, lay)).rgb, N = normalize(vN), V = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) N = -N;
  N = bump(N, vW, vT, (d.xy * 2. - 1.) * bumpy); float rough = d.z, metal = lay == 8. ? 1. : 0., ao = clamp(vB.y, 0., 1.), lamp = clamp(vB.z, 0., 1.) * night, sh = shadow(); /* at the rim of tiny triangles these can shoot over */ vec3 e = vec3(0.);
  vec4 m = texture2D(tn, vW.xy * .017 + vW.z * vec2(.013, .031)); float up = N.z;
  if (lay != 8. && lay != 7. && lay != 10.) c *= mix(vec3(.80, .77, .74), vec3(1.16, 1.14, 1.10), m.g); /* no two walls have the same colour */
  if (lay == 10.) { e = lampC * night * vC.r * (.55 + .45 * m.b) * 1.9 * (.62 + .38 * d.z); c *= .55; ao = 1.; }
  if (lay != 7.) { float w = smoothstep(1.25, -.1, vW.z + (m.g - .5) * .9) * step(lay, 6.); c = mix(c, c * vec3(.40, .46, .38), w); rough = mix(rough, .22, w * .8); } /* where the lake touches the stone */
  if (dmg > 0.) { float s = smoothstep(1.05 - dmg, 1.35 - dmg * .75, m.r * .75 + texture2D(tn, vW.xz * .11 + vW.y * .07).g * .55); c = mix(c * mix(vec3(1.), vec3(.74, .70, .68), dmg), vec3(.035, .030, .028), s * .86 * dmg); rough = mix(rough, .95, s); metal *= 1. - s * .85; e *= 1. - dmg * .9; }
  if (wet > 0.) { float w = wet * smoothstep(-.2, .7, up + .4); c *= mix(1., .62, w * (1. - metal)); rough = mix(rough, .16 + .2 * m.b, w * .8); }
#ifdef PINS
  for (int i = 0; i < 4; i++) if (pins[i].w > 0.) { vec3 q = pins[i].xyz - vW; float l2 = dot(q, q); e += c * vec3(1., .52, .20) * pins[i].w * (.35 + .65 * max(dot(N, q) * inversesqrt(l2), 0.)) / (.5 + l2 * .22); }
#endif
  e += c * lit * (.45 + .55 * max(dot(N, V), 0.)); vec3 o = haze(light(c, N, V, vW, rough, metal, ao, lamp, sh) + e, vW); gl_FragColor = vec4(mix(o, hazeC * 1.05, veiled), 1.);
}`;

/* the ground: rock, grass and earth run into one another */
const LAND_V = /* glsl */`
attribute vec4 b; attribute vec2 x; varying vec3 vW, vN; varying vec4 vB; varying vec2 vX;
${SHADOW_V}
void main() {
  ${PLACE}
  vec3 p = position; vB = b / 255.; vX = x / 255.;
  ${PLACED}
}`;
const LAND_F = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tc, td; varying vec3 vW, vN; varying vec4 vB; varying vec2 vX;
${SHADOW_F}
${AIR}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), G = N; float dist = length(cameraPosition - vW), near = 1. - smoothstep(90., 330., dist); vec4 m = texture2D(tn, vW.xy * .0061), m2 = texture2D(tn, vW.yx * .043);
  vec2 q = vec2(vW.x, -vW.y); vec3 g = texture(tc, vec3(q / 6.3, 9.)).rgb, g2 = texture(tc, vec3(q.yx / 23., 9.)).rgb, s = texture(tc, vec3(q / 4.4, 11.)).rgb; g = mix(g, g2, .45);
  vec2 rq = abs(N.x) > abs(N.y) ? vec2(vW.y, -vW.z) : vec2(vW.x, -vW.z); float side = smoothstep(.25, .5, 1. - N.z); vec3 r = mix(texture(tc, vec3(q / 10., 6.)).rgb, texture(tc, vec3(rq / 10., 6.)).rgb, side); r = mix(r, texture(tc, vec3(mix(q, rq, side).yx / 31., 6.)).rgb, .4);
  float far = smoothstep(260., 620., dist); r = mix(r, vec3(.300, .185, .098) * (.72 + .56 * m2.r) * (.8 + .4 * m.b), far * .88); g = mix(g, vec3(.105, .150, .034), far * .7); s = mix(s, vec3(.36, .22, .10), far * .7); /* no pattern on the far hills */
  vec3 w = clamp(vB.xyz, 0., 1.) + vec3(m2.g - .5, m2.b - .5, m2.r - .5) * .55; vec2 li = clamp(vX, 0., 1.); w = max(w, 0.); w = pow(w, vec3(3.)); w /= w.x + w.y + w.z + 1e-4;
  g *= mix(vec3(.78, .92, .70), vec3(1.42, 1.22, .92), smoothstep(.25, .75, m.g)); g = mix(g, vec3(.030, .055, .016), smoothstep(150., 420., dist) * .55); s *= .86 + .3 * m.g;
  vec3 c = r * w.x + g * w.y + s * w.z; vec2 d = (texture(td, vec3(mix(q, rq, side * w.x) / mix(6., 10., w.x), w.x > .5 ? 6. : w.y > .5 ? 9. : 11.)).xy * 2. - 1.) * near; N = normalize(N + vec3(d.x, d.y * (1. - side), d.y * side) * .8);
  float shore = smoothstep(1.05, .1, vW.z + (m2.g - .5) * .5); c *= mix(1., .48, max(shore, wet * .45)); float rough = mix(.93, .30, max(shore * .8, wet * .4));
  gl_FragColor = vec4(haze(light(c, N, V, vW, rough, 0., mix(1., li.x, .96), li.y * night, shadow()), vW), 1.);
}`;

/* leaves, crops, grass */
const LEAF_V = /* glsl */`
attribute vec4 b; uniform float time, gust, dry; varying vec3 vW, vN, vC; varying vec2 vT; varying float vA;
${SHADOW_V}
void main() {
  ${PLACE}
  vec3 p = position; vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float k = b.y / 255., f = time * 1.35 + dot(o.xy, vec2(.21, .13));
  vec3 s = vec3(sin(f) + .5 * sin(f * 2.3 + p.z), cos(f * .8) * .6, 0.) * .012 * p.z * gust * k + vec3(sin(time * 3.7 + p.x * 3. + o.x), cos(time * 3.1 + p.y * 3. + o.y), sin(time * 2.7 + p.z * 2.)) * .028 * gust * k; p += s;
  vT = uv; vA = b.z / 255.;
#ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
#else
  vC = vec3(1.);
#endif
  ${PLACED}
}`;
const LEAF_F = /* glsl */`
uniform sampler2D leaf; uniform float dry, cut; varying vec3 vW, vN, vC; varying vec2 vT; varying float vA;
${SHADOW_F}
${AIR}
void main() {
  vec4 t = texture2D(leaf, vT); vec2 u = vT * 2048.; float mip = max(0., .5 * log2(max(dot(dFdx(u), dFdx(u)), dot(dFdy(u), dFdy(u))))), a = t.a * (1. + mip * .24);
  a = clamp((a - cut) / max(fwidth(a), 1e-3) + .5, 0., 1.); if (a < .02) discard;
  float va = clamp(vA, 0., 1.); vec3 c = t.rgb * vC, N = normalize(vN), V = normalize(cameraPosition - vW); c = mix(c, vec3(dot(c, vec3(.4, .5, .1))) * vec3(1.05, .74, .40), dry);
  float sh = shadow(), nl = dot(N, sunD); vec3 sun = sunC * cloudShade(vW) * mix(.18, 1., sh), amb = mix(gndA, skyA, N.z * .5 + .5) + skyA * flash;
  float back = pow(max(dot(-V, sunD), 0.), 3.) * .55 + .08; vec3 l = c * (sun * (max(nl * .72 + .28, 0.) * .85 + back * vec3(1.0, 1.0, .35)) * mix(.45, 1., va) + amb * va * 1.05 + lampC * night * .05);
  gl_FragColor = vec4(haze(l, vW), a);
}`;
const LEAF_DEPTH_F = /* glsl */`uniform sampler2D leaf; varying vec2 vT; void main() { if (texture2D(leaf, vT).a < .4) discard; gl_FragColor = vec4(1.); }`;

/* people, elephants, the dragon: the same skin as stone, but their limbs move. The fourth byte says which limb a corner belongs to */
const LIVE_V = /* glsl */`
attribute vec4 b; uniform vec3 tints[160]; uniform float dmg, dye, time; varying vec3 vW, vN, vC; varying vec2 vT; varying vec4 vB;
#ifdef USE_INSTANCING
attribute vec4 gait;
#else
uniform vec4 gait;
#endif
${SHADOW_V}
void turn(inout vec3 p, inout vec3 n, vec2 at, float a) { float c = cos(a), s = sin(a); vec2 q = p.yz - at; p.yz = at + vec2(q.x * c - q.y * s, q.x * s + q.y * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
void main() {
  ${PLACE}
  vec3 p = position; float limb = floor(b.w + .5), f = gait.x, k = gait.y;
#ifdef DRAGON
  float y = p.y; if (limb > .5) { float g = sign(p.x), r = abs(p.x) - 1., a = sin(f - r * .11) * .50 * (.55 + .45 * smoothstep(0., 14., r)) + .16, c = cos(a), s = sin(a); p = vec3(g * (1. + r * c - (p.z - .8) * s * .3), p.y, .8 + r * s + (p.z - .8) * c); objectNormal = vec3(objectNormal.x * c - g * objectNormal.z * s, objectNormal.y, g * objectNormal.x * s + objectNormal.z * c); }
  else { float t = max(y - 1.5, 0.), h = max(-3.4 - y, 0.); p.z += sin(f * .5 - y * .34) * .045 * pow(t, 1.35) + sin(f * .5 + .8) * .05 * h; p.x += cos(f * .31 - y * .26) * .050 * pow(t, 1.35) + sin(f * .23) * .13 * h; }
  p.z -= sin(f - .4) * .55;
#else
#ifdef ELEPHANT
  if (limb == 1.) turn(p, objectNormal, vec2(p.y < .2 ? -.72 : 1.12, 1.6), sin(f) * .26 * k); else if (limb == 2.) turn(p, objectNormal, vec2(p.y < .2 ? -.72 : 1.12, 1.6), -sin(f) * .26 * k);
  else if (limb == 5.) turn(p, objectNormal, vec2(-1.9, 2.4), sin(time * .9 + gait.z) * .13 * smoothstep(2.4, .6, p.z)); else if (limb == 6.) { float a = sin(time * 1.7 + gait.z) * .22 * sign(p.x); p.xy = vec2(p.x - a * (p.y + .9) * .9, p.y); }
  p.z += sin(f * 2.) * .03 * k;
#else
  if (limb == 1.) turn(p, objectNormal, vec2(0., .90), sin(f) * .58 * k); else if (limb == 2.) turn(p, objectNormal, vec2(0., .90), -sin(f) * .58 * k); else if (limb == 3.) turn(p, objectNormal, vec2(0., 1.36), -sin(f) * .50 * k + sin(time * .7 + gait.z) * .04); else if (limb == 4.) turn(p, objectNormal, vec2(0., 1.36), sin(f) * .50 * k * gait.w);
  p.z += abs(cos(f)) * .035 * k; p.x += sin(time * .6 + gait.z) * .012 * p.z;
#endif
#endif
  vT = uv; vC = tints[int(b.y + .5)];
#ifdef USE_INSTANCING_COLOR
  if (abs(b.y - dye) < .5) vC = instanceColor;
#endif
  vB = vec4(b.x, b.z / 255., night_() * .0, position.z);
  ${PLACED}
}`.replace("night_() * .0", ".10");
/* cloth in the wind */
const FLAG_V = /* glsl */`
uniform float time, gust; varying vec3 vW, vN, vC; varying vec2 vT; attribute vec3 hue;
${SHADOW_V}
void main() {
  ${PLACE}
  vec3 p = position; vec3 o = (M * vec4(0., 0., 0., 1.)).xyz; float f = time * 4.2 * (.7 + .3 * gust) - p.x * 3.4 + dot(o.xy, vec2(.7, .3)), a = p.x * .16 * (1. + .3 * gust); p.y += sin(f) * a + sin(f * 1.7 + p.z * 2.) * a * .35; p.z -= p.x * p.x * .05 / gust; objectNormal = normalize(vec3(-cos(f) * .52 * p.x, -1., .12)); vT = uv; vC = hue;
  ${PLACED}
}`;
const FLAG_F = /* glsl */`
varying vec3 vW, vN, vC; varying vec2 vT; uniform float royal;
${SHADOW_F}
${AIR}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), c = vC; if (!gl_FrontFacing) N = -N; vec2 p = (vT - vec2(.42, .5)) * vec2(1.7, 1.); float r = length(p), a = atan(p.y, p.x), sun_ = smoothstep(.20, .185, r) + smoothstep(.34, .32, r + .055 * abs(sin(a * 6.))) * step(.215, r); vec3 gold = vec3(.86, .52, .12);
  float edge = step(vT.y, .08) + step(.92, vT.y); float foe = step(c.r + c.g + c.b, .09); vec2 d = abs(vec2(p.x + p.y, p.x - p.y)) * .7071; float blade = (step(d.x, .035) + step(d.y, .035)) * step(r, .34) + step(abs(r - .40), .022); c = mix(c, mix(gold, vec3(.62, .035, .02), foe), clamp(edge + mix(sun_, blade, foe), 0., 1.)); vec3 back = c * sunC * pow(max(dot(-V, sunD), 0.), 2.) * .35;
  gl_FragColor = vec4(haze(light(c, N, V, vW, .8, 0., .95, 0., shadow()) + back, vW), 1.);
}`;
/* smoke, fire, lamps, water jets, sparks: small pictures that always face you. how = kind, phase, size, speed */
const PUFF_V = /* glsl */`
attribute vec3 at; attribute vec4 how; uniform float time, gust, night; varying vec2 vQ; varying vec4 vK; varying float vD; varying vec3 vW;
void main() {
  float t = fract(time * how.w + how.y), k = how.x, z = how.z, h = fract(how.y * 91.7), g = fract(how.y * 37.3), size = z, al = 1.; vec3 p = at;
  if (k < .5) { p += vec3(gust * t * t * 3.2 + sin(t * 5. + h * 6.) * .4 * t, sin(t * 4. + g * 6.) * .5 * t, t * 7.5) * z; size = z * mix(.35, 2.4, pow(t, .7)); al = smoothstep(0., .12, t) * pow(1. - t, 1.4) * .55; }
  else if (k < 1.5) { p += vec3((h - .5) * .7 * (1. - t), (g - .5) * .7 * (1. - t), t * 1.7) * z; size = z * mix(.62, .10, t); al = smoothstep(0., .1, t) * (1. - t); }
  else if (k < 2.5) { float f = .82 + .18 * sin(time * 11. + how.y * 50.) * sin(time * 7.3 + how.y * 20.); size = z * f; al = f; }
  else if (k < 3.5) { float a = h * 6.283; p += vec3(cos(a) * t * .9, sin(a) * t * .9, 2.6 * t - 3.4 * t * t) * z; size = z * .16; al = (1. - t) * .8; }
  else if (k < 4.5) { float a = h * 6.283; p += vec3(cos(a) * sqrt(t), sin(a) * sqrt(t), .5 * t) * z * 3.4; size = z * mix(.5, 2.6, sqrt(t)); al = (1. - t) * .5; }
  else if (k < 5.5) { p += vec3((h - .5) * 2. + sin(time + h * 9.) * .5, (g - .5) * 2., t * 6.) * z; size = z * .10; al = 1. - t; }
  else { p += vec3(sin(time * .05 + h * 6.3) * 4., cos(time * .04 + g * 6.3) * 3., sin(time * .06 + h * 3.) * .8); size = z; al = .30; }
  vec4 m = viewMatrix * modelMatrix * vec4(p, 1.); vW = (modelMatrix * vec4(p, 1.)).xyz; float r = how.y * 40. + (k < .5 ? t * 1.2 : 0.); vec2 q = position.xy; m.xy += (k < .5 || (k > 3.5 && k < 5.5) ? vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r)) : k < 1.5 ? vec2(q.x, q.y * 1.7) : q) * size; vQ = q; vK = vec4(k, t, h, al); vD = -m.z; vW += transpose(mat3(viewMatrix)) * vec3(m.xy - (viewMatrix * modelMatrix * vec4(p, 1.)).xy, 0.); gl_Position = projectionMatrix * m;
}`;
const PUFF_F = /* glsl */`
varying vec2 vQ; varying vec4 vK; varying float vD; varying vec3 vW;
${AIR}
void main() {
  float r = length(vQ), k = vK.x, t = vK.y;
#ifdef GLOW
  vec3 c; float a = vK.w; if (k < 1.5) { float n = texture2D(tn, vQ * .22 + vec2(vK.z, vK.z * 7. - time * .35)).b, s = smoothstep(1., .1, r + (n - .5) * .9); c = mix(vec3(9., 4.2, 1.0), vec3(4.2, .75, .08), smoothstep(0., .7, t + r * .5)) * s; }
  else if (k < 2.5) { float core = smoothstep(.16, .02, length(vQ * vec2(1.5, 1.))), halo = pow(max(1. - r, 0.), 2.6); c = vec3(9., 4.4, 1.3) * core * (.25 + .75 * night) + lampC * halo * .30 * night; } else if (k < 3.5) c = (sunC * .5 + skyA) * smoothstep(1., .2, r) * .8; else c = vec3(7., 3.2, .8) * smoothstep(1., .1, r);
  gl_FragColor = vec4(c * a * exp(-vD * hazeD * .6), 0.);
#else
  float n = texture2D(tn, vQ * .16 + vK.z * 3.7).r, s = smoothstep(1., .15, r + (n - .5) * .9) * smoothstep(1., .62, r) * vK.w; if (k > 5.5) s *= smoothstep(.2, 6., vW.z); if (s < .004) discard; vec3 c = k > 5.5 ? vec3(.95, .97, 1.) : k > 3.5 ? vec3(.62, .50, .36) : vec3(.20, .19, .19); vec3 l = c * (sunC * cloudShade(vW) * mix(.42, .16, night) + skyA * .9 + lampC * night * .03); if (k > 5.5) l = mix(l, hazeC * 1.15, .6); gl_FragColor = vec4(haze(l, vW), s);
#endif
}`;
const SPARK_V = /* glsl */`attribute vec3 at, tone; attribute vec2 how; varying vec2 vQ; varying vec3 vC; void main() { vQ = position.xy; vC = tone * how.y; vec4 m = viewMatrix * vec4(at, 1.); m.xy += position.xy * how.x; gl_Position = projectionMatrix * m; }`;
const SPARK_F = /* glsl */`varying vec2 vQ; varying vec3 vC; void main() { float r = length(vQ); gl_FragColor = vec4(vC * (pow(max(1. - r, 0.), 3.) * .8 + smoothstep(.22, .05, r) * 3.), 0.); }`;
const BLOB_F = /* glsl */`varying vec2 vQ; varying float vA; void main() { gl_FragColor = vec4(0., 0., 0., smoothstep(1., .15, length(vQ)) * vA); }`;
const BLOB_V = /* glsl */`varying vec2 vQ; varying float vA; void main() { vQ = position.xy; vA = .42; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position.xy, .0, 1.); }`;
const BIRD_V = /* glsl */`attribute vec4 path; attribute vec4 how; uniform float time; varying float vL; varying vec3 vW; void main() { float a = time * how.x + how.y, f = time * how.z + how.y * 9.; vec3 c = vec3(path.x + cos(a) * path.w, path.y + sin(a) * path.w * .7, path.z + sin(a * 2.3 + how.y) * 3.); vec2 d = normalize(vec2(-sin(a), cos(a) * .7)) * sign(how.x); float w = sin(f) * .75 * smoothstep(-.4, .3, sin(time * .7 + how.y * 5.)) + .12; vec3 p = position * how.w; p.z += abs(p.x) * w; vec3 o = c + vec3(d.y * p.x + d.x * p.y, -d.x * p.x + d.y * p.y, p.z); vL = .5 + .5 * w; vW = o; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.); }`;
const BIRD_F = /* glsl */`varying float vL; varying vec3 vW;
${AIR}
void main() { gl_FragColor = vec4(haze(vec3(.10, .095, .09) * (sunC * .4 + skyA) * (.7 + .6 * vL), vW), 1.); }`;

/* the sky: colour, sun, moon, stars and clouds */
const SKY = /* glsl */`
uniform vec3 zenC, horC, bandC, cloudL, cloudD, moonD; uniform float stars, moon;
vec3 sky(vec3 d, bool full) {
  float z = max(d.z, 0.); vec3 c = mix(horC, zenC, 1. - pow(1. - z, 3.2)); float s = max(dot(d, sunD), 0.), az = max(dot(normalize(d.xy + 1e-5), normalize(sunD.xy + 1e-5)), 0.);
  c += bandC * exp(-z * 7.) * (.25 + .75 * az * az) + glowC * (pow(s, 6.) * .45 + pow(s, 64.) * .9); c = mix(c, gndA * 1.4, smoothstep(0., -.08, d.z));
  if (!full) return c + sunC * pow(s, 300.) * .4;
  c += sunC * smoothstep(.99935, .99975, dot(d, sunD)) * 14. * (1. - night);
  if (stars > 0. && d.z > 0.) { vec3 q = d * 210., i = floor(q); float h = hash(i.xy + i.z * 17.3), r = length(fract(q) - .5); c += vec3(.9, .95, 1.1) * step(.9925, h) * smoothstep(.32, .0, r) * stars * (.55 + .45 * sin(time * (1. + h * 3.) + h * 90.)) * smoothstep(.0, .25, d.z) * 1.6; }
  if (moon > 0.) { float m = dot(d, moonD); vec2 u = vec2(dot(d - moonD, normalize(cross(moonD, vec3(0., 0., 1.)))), d.z - moonD.z) * 20.; float disc = smoothstep(.99955, .99968, m); c = mix(c, vec3(1.35, 1.35, 1.25) * (.72 + .28 * texture2D(tn, u * .13 + .3).g), disc * moon); c += vec3(.35, .42, .60) * (pow(max(m, 0.), 900.) * .8 + pow(max(m, 0.), 30.) * .10) * moon; }
  if (d.z > .005) {
    vec2 p = d.xy / (d.z + .13) * .17 + time * vec2(.0011, .0004); vec2 e = normalize(sunD.xy + 1e-4) * .020; vec4 n = texture2D(tn, p), n2 = texture2D(tn, p * 3.1 + .37 + time * .0006); float k = 1. - cover * .92, v = n.r * .72 + n2.r * .28, a = smoothstep(k * .62 + .12, k * .62 + .40, v);
    float lit = clamp(.55 + (v - (texture2D(tn, p + e).r * .72 + texture2D(tn, p * 3.1 + e * 3. + .37 + time * .0006).r * .28)) * 3.4, 0., 1.); a *= smoothstep(.005, .07, d.z);
    vec3 cl = mix(cloudD, cloudL, lit * (1. - a * .28)) + glowC * pow(s, 9.) * (1. - a) * 1.6 + vec3(.75, .8, 1.) * flash * 1.6 * n2.g; c = mix(c, cl, a * .96);
  }
  return c;
}`;
const SKY_F = /* glsl */`
varying vec2 vP; uniform mat4 unview;
${NOISE}
${AIR}
${SKY}
void main() { vec4 a = unview * vec4(vP, 1., 1.); vec3 d = normalize(a.xyz / a.w - cameraPosition); gl_FragColor = vec4(sky(d, true), 1.); }`;
const FULL_V = /* glsl */`varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`;
const ENV_F = /* glsl */`
varying vec2 vP; uniform int face;
${NOISE}
${AIR}
${SKY}
void main() { float u = vP.x, v = vP.y; vec3 d = face == 0 ? vec3(1., -v, -u) : face == 1 ? vec3(-1., -v, u) : face == 2 ? vec3(u, 1., v) : face == 3 ? vec3(u, -1., -v) : face == 4 ? vec3(u, -v, 1.) : vec3(-u, -v, -1.);
  d = normalize(d); vec3 c = sky(d, false); c = mix(c, mix(cloudD, cloudL, .6), cover * .7 * smoothstep(0., .2, d.z)); gl_FragColor = vec4(min(c, vec3(24.)), 1.); }`;

/* the lake */
const LAKE_V = /* glsl */`varying vec3 vW; varying vec4 vS; uniform mat4 mirror; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vS = mirror * w; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LAKE_F = /* glsl */`
varying vec3 vW; varying vec4 vS; uniform sampler2D ripple, reflection, depth; uniform vec3 deepC, bedC; uniform float rough, mirrored;
${SHADOW_F.replace("return getShadow", "return 1.; //")}
${AIR}
void main() {
  vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW), dep = texture2D(depth, (vW.xy + vec2(160., 160.)) / 320.).r * 7.; if (abs(vW.x) > 159. || abs(vW.y) > 159.) dep = 6.;
  vec2 a = texture2D(ripple, vW.xy * .061 + time * vec2(.012, .017)).xy * 2. - 1., b = texture2D(ripple, vW.yx * .173 - time * vec2(.021, .013)).xy * 2. - 1., c = texture2D(ripple, vW.xy * .017 + time * vec2(-.004, .006)).xy * 2. - 1.;
  float far = 1. / (1. + dist * .006); vec2 s = (a * .55 + b * .45 * far + c * .5) * rough * (1. + wet * .9); vec3 N = normalize(vec3(-s * .16, 1.).xyz);
  float nv = max(dot(N, V), 0.), F = .02 + .98 * pow(1. - nv, 5.); vec2 uv = vS.xy / vS.w + s * vec2(.030, .055) * min(1., 60. / dist + .25); vec3 R = reflect(-V, N); R.z = abs(R.z); vec3 r = textureLod(env, R, 1.2).rgb; if (mirrored > .5) r = texture2D(reflection, uv).rgb;
  float cl = cloudShade(vW); vec3 sun = sunC * cl, body = mix(bedC, deepC, 1. - exp(-dep * .75)) * (sun * max(sunD.z, 0.) * .5 + skyA * .9 + lampC * night * .02);
  vec3 H = normalize(V + sunD); float g = pow(max(dot(N, H), 0.), 420.) * 9. + pow(max(dot(N, H), 0.), 60.) * .10; float edge = smoothstep(.55, .0, dep + (texture2D(tn, vW.xy * .11 + time * .01).g - .5) * .5 + sin(time * .8 + dep * 5.) * .07);
  vec3 o = mix(body, r, clamp(F * 1.05 + .06, 0., 1.)) + sun * g * (1. - cover * .8); o = mix(o, (sun * .5 + skyA) * .75, edge * .30); gl_FragColor = vec4(haze(o, vW), mix(smoothstep(.0, 1.5, dep) * .86 + .10, 1., F));
}`;
/* the film: soft glow, colour, a dark edge, rain on the lens */
const DOWN_F = /* glsl */`varying vec2 vP; uniform sampler2D src; uniform vec2 px; uniform float first, expo; vec3 g(vec2 o) { return min(texture2D(src, vP * .5 + .5 + o * px).rgb, vec3(40.)); }
void main() { vec3 c = g(vec2(0.)) * 4. + g(vec2(-1.)) + g(vec2(1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.)); c /= 8.; if (first > .5) { c *= expo; float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.85, 2.4, l) * .85 + .02; } gl_FragColor = vec4(c, 1.); }`;
const UP_F = /* glsl */`varying vec2 vP; uniform sampler2D src; uniform vec2 px; vec3 g(float x, float y) { return texture2D(src, vP * .5 + .5 + vec2(x, y) * px).rgb; }
void main() { gl_FragColor = vec4((g(-2., 0.) + g(2., 0.) + g(0., 2.) + g(0., -2.) + 2. * (g(-1., 1.) + g(1., 1.) + g(1., -1.) + g(-1., -1.))) / 12., 1.); }`;
const FILM_F = /* glsl */`
varying vec2 vP; uniform sampler2D src, bloom; uniform float expo, glow, rain, time, aspect, veil, warm, shine; uniform vec3 veilC;
${NOISE}
vec3 film(vec3 x) { mat3 a = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), b = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
void main() {
  vec2 uv = vP * .5 + .5; vec3 c = texture2D(src, uv).rgb * expo + texture2D(bloom, uv).rgb * glow;
  if (rain > 0.) for (int i = 0; i < 3; i++) { float f = float(i), k = 1. + f * .6; vec2 p = vec2(vP.x * aspect * 14. * k + vP.y * 1.6, vP.y * 1.3 * k + time * (3.6 - f * .5)); vec2 q = floor(p); float h = hash(q + f * 7.); vec2 r = fract(p) - vec2(.2 + .6 * h, .5); c += vec3(.55, .62, .72) * smoothstep(.030, .0, abs(r.x)) * smoothstep(.5, .1, abs(r.y)) * step(.62, h) * rain * .16 / k; }
  c = film(c * vec3(1. + warm * .05, 1., 1. - warm * .06)); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.16); c = mix(c, c * c * (3. - 2. * c), .30); c = mix(c * vec3(.95, .99, 1.05), c * vec3(1.02, 1., .97), smoothstep(.05, .6, l));
  c *= 1. - dot(vP * vec2(.62, .60), vP * vec2(.62, .60)) * .42; c = mix(c, veilC, veil); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (hash(uv * 917. + fract(time)) - .5) * .014, 1.);
}`;
const TONE = FILM_F.slice(FILM_F.indexOf("vec3 film("), FILM_F.indexOf("void main()"));
const JEWEL_F = /* glsl */`varying vec2 vP; uniform sampler2D src, bloom; uniform float glow;
${TONE}
void main() { vec2 uv = vP * .5 + .5; vec4 s = texture2D(src, uv); vec3 b = texture2D(bloom, uv).rgb * glow, c = film(s.rgb + b); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c, clamp(max(s.a, max(c.r, max(c.g, c.b))), 0., 1.)); }`;
const NOISE_F = /* glsl */`varying vec2 vP; uniform float kind;
${NOISE}
float fbm(vec2 p, float w, int n) { float a = .5, s = 0., t = 0.; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * vnoise(p * w + float(i) * 17.3, w); t += a; a *= .52; w *= 2.; } return s / t; }
float billow(vec2 p, float w) { float a = .5, s = 0., t = 0.; for (int i = 0; i < 6; i++) { s += a * abs(vnoise(p * w + float(i) * 31.7, w) * 2. - 1.); t += a; a *= .5; w *= 2.; } return s / t; }
void main() { vec2 p = vP * .5 + .5;
  if (kind < .5) { float b = fbm(p + .013 * vec2(fbm(p, 8., 4), fbm(p + .5, 8., 4)), 4., 7), c = billow(p, 6.); gl_FragColor = vec4(clamp((b - .5) * 2.1 + .5 + (.30 - c) * .55, 0., 1.), clamp((fbm(p + .31, 5., 6) - .5) * 2.2 + .5, 0., 1.), clamp((fbm(p + .77, 16., 5) - .5) * 2.2 + .5, 0., 1.), 1.); }
  else { vec2 s = vec2(0.); for (int i = 0; i < 44; i++) { float f = float(i), a = hash(vec2(f, 3.1)) * 6.2832, k = 2. + 22. * pow(hash(vec2(f, 7.7)), 1.6); vec2 w = floor(vec2(cos(a), sin(a)) * k + .5); s += w * cos(6.2832 * (dot(w, p) + hash(vec2(f, 9.2)))) / pow(length(w) + .5, 1.55); } gl_FragColor = vec4(s * .055 + .5, 0., 1.); } }`;

/* =====================================================================
   3. THE LIGHT OF THE DAY: real clock, weather of the month
   ===================================================================== */
/* by the height of the sun: sky above, sky at the edge, band of sunset, sunlight, light from the sky, light from the ground, haze, glow around the sun, how thick the air is, exposure */
const DAY = [
  [-16, "#0c1a48", "#31487e", "#000000", [.46, .60, .95], [.060, .086, .165], [.022, .026, .036], [.040, .062, .115], [.03, .04, .07], .0010, 1.0],
  [-6, "#26357c", "#9a6a92", "#a04a38", [.05, .05, .07], [.16, .16, .28], [.06, .05, .06], [.22, .165, .24], [.40, .16, .09], .0013, .98],
  [0, "#4f78c8", "#ffb880", "#ff7a34", [3.6, 1.50, .52], [.46, .44, .62], [.25, .16, .125], [1.00, .62, .46], [1.7, .72, .24], .0014, .60],
  [7, "#4d8ce0", "#ffdcae", "#ffa04a", [5.4, 3.25, 1.60], [.64, .74, .98], [.48, .33, .21], [1.25, 1.02, .82], [1.6, .92, .38], .0013, .40],
  [20, "#3f8ae4", "#dfeefa", "#ffe2b4", [6.0, 4.65, 3.15], [.74, .98, 1.36], [.60, .46, .29], [1.15, 1.34, 1.54], [.95, .72, .42], .0012, .325],
  [62, "#357fe0", "#d2e8fa", "#d8e8f4", [5.9, 5.2, 4.25], [.84, 1.12, 1.56], [.64, .52, .34], [1.10, 1.38, 1.70], [.55, .50, .40], .0011, .275]
];
const C3 = (h, k = 1) => { const c = rgb(h); return [c.r * k, c.g * k, c.b * k]; };
const DAYS = DAY.map(d => { const k = d[0] < -10 ? 1.15 : d[0] < -5 ? 1.2 : d[0] < 5 ? 1.7 : 2.1; return [d[0], C3(d[1], k), C3(d[2], k * .92), C3(d[3], k * .5), ...d.slice(4)]; }); /* the sky is brighter than any wall */
/** all colours of one moment: hour 0..24, sky "clear" | "cloudy" | "storm" as numbers 0..1 */
function moment(hour, cloudy, storm) {
  const t = (hour - 6.1) / 12.4, el = Math.sin(PI * clamp(t, -.35, 1.35)) * (t > 0 && t < 1 ? 58 : 46), az = V3(Math.cos(PI * clamp(t, -.1, 1.1)), -.60 * Math.sin(PI * clamp(t)) - .20, 0).normalize();
  let i = 0; while (i < DAYS.length - 2 && el > DAYS[i + 1][0]) i++;
  const a = DAYS[i], b = DAYS[i + 1], f = soft((el - a[0]) / (b[0] - a[0])), m = a.map((v, k) => Array.isArray(v) ? v.map((x, j) => mix(x, b[k][j], f)) : mix(v, b[k], f)), night = soft((2 - el) / 9), up = Math.max(el, 6) * PI / 180;
  const o = { el, night, moonD: V3(-.52, -.60, .62).normalize(), zenC: m[1], horC: m[2], bandC: m[3], sunC: m[4], skyA: m[5], gndA: m[6], hazeC: m[7], glowC: m[8], hazeD: m[9], expo: m[10], stars: soft((-3 - el) / 7), moon: soft((-4 - el) / 6) };
  o.sunD = el < -5 ? o.moonD.clone() : V3(az.x * Math.cos(up), az.y * Math.cos(up), Math.sin(up)).normalize();
  const grey = (c, k, t) => { const l = c[0] * .3 + c[1] * .5 + c[2] * .2; return c.map((v, j) => mix(v, l * t[j], k)); }, w = Math.max(cloudy * .62, storm);
  o.sunC = o.sunC.map(v => v * (1 - .42 * cloudy) * (1 - mix(.64, .30, night) * storm)); o.zenC = grey(o.zenC, w * .92, [.66, .76, .90]).map(v => v * (1 - .52 * storm)); o.horC = grey(o.horC, w * .85, [.86, .92, 1]).map(v => v * (1 - .44 * storm)); o.skyA = grey(o.skyA, w, [.92, .98, 1.08]).map(v => v * (1 + .14 * cloudy) * (1 - .10 * storm));
  o.hazeC = grey(o.hazeC, w * .9, [.90, .96, 1.04]).map(v => v * (1 - .46 * storm)); o.glowC = o.glowC.map(v => v * (1 - .5 * cloudy) * (1 - .96 * storm)); o.bandC = o.bandC.map(v => v * (1 - .4 * cloudy) * (1 - .85 * storm)); o.gndA = o.gndA.map(v => v * (1 - .2 * cloudy) * (1 - .55 * storm));
  o.hazeD *= 1 + .30 * cloudy + .55 * storm; o.expo *= 1 + .18 * cloudy + mix(.38, .85, night) * storm; o.cover = mix(mix(.34, .74, cloudy), 1, storm); o.wet = storm; o.stars *= 1 - w; o.moon *= 1 - storm;
  const s = mix(1, .34, storm), lum = mix(1, .055, night); o.cloudL = grey([o.sunC[0] * .21 + o.skyA[0], o.sunC[1] * .21 + o.skyA[1], o.sunC[2] * .21 + o.skyA[2]], w * .7, [1, 1.02, 1.05]).map(v => v * mix(1, .75, storm)); o.cloudD = o.skyA.map((v, j) => (v * .72 + o.hazeC[j] * .18) * s + .002 * lum);
  o.lampC = [2.6, 1.28, .46]; o.night = Math.max(night, storm * .55, cloudy * .12); return o;
}

/* =====================================================================
   4. THE WORLD
   ===================================================================== */
const L1 = 8, L2 = 18, L3 = 29, QUAY = 2.6;
/* where the camera looks: target, turn (0 = from the south), height over the ground in degrees, how much has to fit: half width and half height in metres, lens */
const VIEWS = {
  home: { at: [3, 42, 28], az: 3, el: 13, w: 45, h: 56, fov: 46 }, homewide: { at: [9, 38, 25], az: -23, el: 9.5, w: 88, h: 53, fov: 36 },
  palace: { at: [0, 84, 40], az: -16, el: 12, w: 29, h: 21, fov: 40 }, vault: { at: [-19, 47, 25], az: -14, el: 14, w: 11.5, h: 11, fov: 40 }, treasury: { at: [18.6, 48, 22.3], az: -15, el: 15, w: 10.5, h: 8, fov: 40 },
  market: { at: [19.5, 14, 10], az: 10, el: 31, w: 14.5, h: 10, fov: 42 }, farm: { at: [-21, 11, 9.5], az: -12, el: 33, w: 15, h: 11, fov: 42 }, wall: { at: [0, -6, 9], az: -12, el: 10, w: 24, h: 16, fov: 42 },
  camps: { at: [47, -12, 4], az: 14, el: 17, w: 22, h: 14, fov: 42 }, dragon: { at: [-20, 120, 70], az: -8, el: 6, w: 60, h: 44, fov: 46 }, granary: { at: [-29.5, 39, 21], az: 9, el: 21, w: 7.5, h: 6.5, fov: 40 },
  temple: { at: [-26.5, -14.5, 7], az: -24, el: 9, w: 10, h: 10, fov: 40 }, star: { at: [0, 84, 64], az: -6, el: 1, w: 26, h: 24, fov: 46 }, sky: { at: [4, 60, 60], az: -10, el: 2, w: 50, h: 46, fov: 50 }, gate: { at: [0, -9, 9.0], az: 0, el: 2, w: 6.6, h: 9.6, fov: 48 }
};
const PLOTS = [[11.8, 28.8, L1], [-6.6, 13, L1], [-13.4, 28.6, L1], [0, 43.5, L2], [7.8, 40.2, L2], [31.2, 28, L1], [-26.5, -14.5, 2.1], [27, 58.5, L2], [29.4, 39.4, L2]];

export { geometry, STONE_V, STONE_F, AIR, NOISE, FULL_V, SHADOW_V, PLACE, PLACED };
export class World {
  /** canvas: where to draw. still: no movement of its own (reduced motion). tier: 0 light, 1 phone, 2 strong */
  static async open(canvas, { still = false, tier = 1, onProgress = () => {} } = {}) {
    let n = 0; const count = p => p.then(v => { onProgress(++n / (LAYERS * 2 + 2)); return v; });
    const [m, leaf, ...pics] = await Promise.all([count(models()), count(picture("leaf.webp")), ...Array.from({ length: LAYERS }, (_, i) => count(picture(i + "c.webp"))), ...Array.from({ length: LAYERS }, (_, i) => count(picture(i + "d.webp")))]);
    return new World(canvas, m, leaf, pics.slice(0, LAYERS), pics.slice(LAYERS), still, tier);
  }

  constructor(canvas, m, leaf, colours, details, still, tier) {
    this.m = m; this.still = still; this.tier = tier; this.canvas = canvas; this.time = 0; this.sky = { hour: 16.5, cloudy: 0, storm: 0 }; this.goal = { ...this.sky }; this.parts = {}; this.jobs = []; this.lens = [0, 0]; this.frames = 0; this.size = [1, 1];
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance", stencil: false });
    r.setPixelRatio(1); r.autoClear = false; r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new T.PerspectiveCamera(46, 1, 1, 2600); this.cam.up.set(0, 0, 1); this.view = { ...this.where("home") }; this.full = this.quad();
    const u = v => ({ value: v }), c = () => u(new T.Vector3());
    this.U = { time: u(0), sunD: c(), sunC: c(), skyA: c(), gndA: c(), hazeC: c(), glowC: c(), lampC: c(), zenC: c(), horC: c(), bandC: c(), cloudL: c(), cloudD: c(), moonD: c(), night: u(0), hazeD: u(0), wet: u(0), cover: u(0), flash: u(0), stars: u(0), moon: u(0), gust: u(1), env: u(null), tn: u(null), tc: u(null), td: u(null), leaf: u(null), tints: u(m.toc.tints.map(t => V3(...t)).concat(Array(160).fill(V3(1, 1, 1))).slice(0, 160)), built: u(new Float32Array(40)), pins: u(Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0))), veiled: u(0), lit: u(0) };
    this.surfaces(colours, details, leaf); this.light = new T.DirectionalLight(0xffffff, 1); const s = this.light.shadow; this.light.castShadow = true; s.mapSize.set(...(tier ? [2048, 2048] : [1024, 1024])); s.bias = -.0006; s.normalBias = .09; s.radius = 1.4; this.scene.add(this.light, this.light.target);
    this.build(); this.lake(); this.alive(); this.targets(); this.weather();
  }

  /* ---------- small helpers ---------- */
  quad() { const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const q = new T.Mesh(g); q.frustumCulled = false; const s = new T.Scene(); s.matrixWorldAutoUpdate = false; s.add(q); return { q, s, c: new T.PerspectiveCamera() }; }
  pass(mat, target = null, face = 0) { this.full.q.material = mat; this.r.setRenderTarget(target, face); this.r.render(this.full.s, this.full.c); }
  mat(vs, fs, uniforms = {}, more = {}) { const lit = more.lights !== false && /directionalLight/.test(fs) ; return new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...(lit ? T.UniformsUtils.clone(T.UniformsLib.lights) : {}), ...this.U, ...uniforms }, ...more, lights: lit }); }

  /* pictures go to the graphics card one by one, so the phone never has to hold them all in memory */
  surfaces(colours, details, leaf) {
    const r = this.r, gl = r.getContext(), size = this.tier ? 1024 : 512, sharp = Math.min(this.tier ? 8 : 4, r.capabilities.getMaxAnisotropy());
    const one = (img, srgb) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (img.close) img.close(); return t; };
    /* every picture is painted into its own layer of a stack */
    const stack = (s, srgb, pics, f) => { const rt = new T.WebGLArrayRenderTarget(s, s, LAYERS, { depthBuffer: false, format: T.RGBAFormat, type: T.UnsignedByteType, colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, anisotropy: sharp }), m = new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: f, uniforms: { src: { value: null } }, depthTest: false, depthWrite: false }), t = new T.Texture(); m.uniforms.src.value = t;
      pics.forEach((img, i) => { const raw = one(img, srgb), p = r.properties.get(t); p.__webglTexture = raw; p.__webglInit = true; r.properties.get(t.source).__version = t.source.version; r.resetState(); this.pass(m, rt, i); gl.deleteTexture(raw); r.resetState(); }); m.dispose();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(rt.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); r.resetState(); return rt; };
    /* colour as it is; relief: three grey pictures under each other become one */
    const a = stack(size, true, colours, "varying vec2 vP; uniform sampler2D src; void main() { gl_FragColor = vec4(texture2D(src, vP * .5 + .5).rgb, 1.); }"), b = stack(512, false, details, "varying vec2 vP; uniform sampler2D src; void main() { vec2 p = vP * .5 + .5; p.y = (p.y * 510. + 1.) / 1536.; gl_FragColor = vec4(texture2D(src, p).r, texture2D(src, p + vec2(0., 512. / 1536.)).r, texture2D(src, p + vec2(0., 1024. / 1536.)).r, 1.); }"); this.stacks = [a, b];
    this.U.tc.value = a.texture; this.U.td.value = b.texture; const l = new T.Texture(leaf); Object.assign(l, { colorSpace: T.SRGBColorSpace, flipY: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: sharp, premultiplyAlpha: false, needsUpdate: true }); r.initTexture(l); this.U.leaf.value = l;
    const noise = (s, kind) => { const rt = new T.WebGLRenderTarget(s, s, { depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, type: T.UnsignedByteType, colorSpace: T.NoColorSpace }); const m = new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: NOISE_F, uniforms: { kind: { value: kind } }, depthTest: false, depthWrite: false }); this.pass(m, rt); m.dispose(); rt.texture.anisotropy = 4; return rt.texture; };
    this.U.tn.value = noise(this.tier ? 1024 : 512, 0); this.ripple = noise(512, 1); this.envRT = new T.WebGLCubeRenderTarget(64, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); this.U.env.value = this.envRT.texture;
    this.envMat = new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: ENV_F, uniforms: { ...this.U, env: { value: null }, face: { value: 0 } }, depthTest: false, depthWrite: false }); this.skyMat = new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: SKY_F, uniforms: { ...this.U, unview: { value: new T.Matrix4() } }, depthWrite: false, depthFunc: T.LessEqualDepth });
  }

  /* ---------- everything that stands ---------- */
  build() {
    const { toc } = this.m, U = this.U; this.stone = this.mat(STONE_V, STONE_F, { dmg: { value: 0 }, bumpy: { value: 1 } }); this.shaded = this.mat(STONE_V, STONE_F, { dmg: { value: 0 }, bumpy: { value: 1 } }, { defines: { SHADES: 1, PINS: 1 } }); this.doorMat = this.mat(STONE_V, STONE_F, { dmg: { value: 0 }, bumpy: { value: 1 } }, { defines: { PINS: 1 } });
    this.leafMat = this.mat(LEAF_V, LEAF_F, { dry: { value: 0 }, cut: { value: .5 } }, { side: T.DoubleSide, alphaToCoverage: true }); this.cropMat = this.mat(LEAF_V, LEAF_F, { dry: { value: 0 }, cut: { value: .42 } }, { side: T.DoubleSide, alphaToCoverage: true }); this.leafDepth = new T.ShaderMaterial({ vertexShader: LEAF_V.replace(SHADOW_V, "").replace("#include <shadowmap_vertex>", ""), fragmentShader: LEAF_DEPTH_F, uniforms: { ...U, dry: { value: 0 } }, side: T.DoubleSide });
    const add = (name, mat, at) => { const g = geometry(this.m, name), o = new T.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; if (at) o.position.set(...at); o.updateMatrix(); this.scene.add(o); return o; }, fort = this.fort = add("fort", this.shaded);
    const land = add("land", this.mat(LAND_V, LAND_F)); land.castShadow = false; land.layers.enable(1); fort.layers.enable(1);
    const optional = toc.optional, damaged = { vault: 1, market: 1, farm: 1 }, tall = { palace: 24, treasury: 11, vault: 18, plot: 13, wall: 0, scaffold: 8 };
    for (const name of Object.keys(toc.meshes)) {
      if (!/^(wall|palace\d|scaffold|vault|gold|treasury|market|farm|granary|plot|empty)/.test(name)) continue;
      const mat = damaged[name] ? this.mat(STONE_V, STONE_F, { dmg: { value: 0 }, bumpy: { value: 1 } }) : this.stone, o = add(name, mat); o.layers.enable(1); o.visible = false;
      this.parts[name] = { o, now: 0, want: 0, who: optional.indexOf(name) + 1, deep: tall[name.replace(/\d|x$/g, "")] ?? 7, mat, dmg: 0, hurt: 0 };
    }
    for (const [name, i, at] of [["lakepalace", 3, 0], ["hillfort", 1, 0], ["tower", 2, 0]]) { const f = table(this.m, "far")[i], o = add(name, this.mat(STONE_V, STONE_F, { dmg: { value: 0 }, bumpy: { value: 1 }, veiled: { value: 0 } }), [f[0], f[1], at ? at : f[2]]); o.layers.enable(1); this[name] = o; } this.rampart = add("rampart", this.hillfort.material); this.lair = table(this.m, "far")[0];
    /* the gate: two wings that turn on their hinges */
    this.wings = [1, -1].map(s => { const o = add("door", this.doorMat, [-2.62 * s, -7.86, QUAY]); if (s < 0) { o.geometry = o.geometry.clone(); o.geometry.scale(-1, 1, 1); const t = o.geometry.index.array; for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]]; } o.matrixAutoUpdate = true; return o; });
    this.grow(); this.shut(1);
  }
  /** trees and crops: many copies of a few models */
  grow() {
    const M = new T.Matrix4(), q = new T.Quaternion(), up = V3(0, 0, 1), c = new T.Color(), plant = (name, list, mat, o = {}) => { for (const part of [".wood", ".leaf"]) {
      if (!this.m.toc.meshes[name + part] || !list.length) continue; const leaf = part === ".leaf", x = new T.InstancedMesh(o[part] || (o[part] = geometry(this.m, name + part)), leaf ? mat : this.stone, list.length);
      list.forEach(([a, b, z, s, turn], i) => { x.setMatrixAt(i, M.compose(V3(a, b, z), q.setFromAxisAngle(up, turn), V3(s, s, s))); if (leaf) x.setColorAt(i, c.setRGB(.84 + .30 * Math.abs(Math.sin(i * 12.9)), .86 + .18 * Math.abs(Math.sin(i * 7.1)), .80 + .16 * Math.abs(Math.sin(i * 3.3)))); });
      x.castShadow = o.shade !== false; x.receiveShadow = true; if (leaf) x.customDepthMaterial = this.leafDepth; x.matrixAutoUpdate = false; x.computeBoundingSphere(); if (o.mirror) x.layers.enable(1); this.scene.add(x); (o.into || []).push(x); } };
    const F = table(this.m, "forest"), G = table(this.m, "garden"), near = f => f[1] < 150 && f[0] > -120 && f[0] < 110; this.green = {};
    for (let k = 0; k < 5; k++) { plant(`tree${k}`, F.filter(f => f[5] === k && near(f)), this.leafMat, { mirror: true }); plant(`far${k}`, F.filter(f => f[5] === k && !near(f)), this.leafMat, { shade: false, mirror: true }); }
    for (let p = 0; p < 9; p++) { const into = this.green[p] = []; for (let k = 0; k < 7; k++) plant(`tree${k}`, G.filter(g => g[6] === p && g[5] === k), this.leafMat, { into }); }
    const wheat = [], gold = [], tufts = [], R = n => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x); }; let n = 0;
    this.m.toc.fields.forEach(([x, y, z, w, d], f) => { const rows = Math.round(w / .9); for (let i = 0; i < rows; i++) for (let j = 0; j < d / .62 - 1; j++) { n++; (f === 0 || f === 3 ? wheat : gold).push([x - w / 2 + w * (i + .5) / rows + (R(n) - .5) * .2, y - d / 2 + .5 + j * .62 + (R(n + .5) - .5) * .2, z, .82 + .4 * R(n * 1.7), R(n * 3.1) * 6, 1]); } });
    this.crops = []; plant("wheat", wheat, this.cropMat, { into: this.crops, shade: false }); plant("marigold", gold, this.cropMat, { into: this.crops, shade: false });
    F.filter(near).forEach((f, i) => { for (let k = 0; k < 3; k++) tufts.push([f[0] + (R(i + k * 9) - .5) * 9, f[1] + (R(i * 3 + k) - .5) * 9, f[2] + .1, .7 + R(i + k) * .7, R(i * k + 1) * 6, 1]); }); plant("grass", tufts, this.leafMat, { shade: false });
  }
  /** the water, and what it mirrors */
  lake() {
    const { toc, data } = this.m, n = 256, t = new T.DataTexture(data.slice(toc.depth, toc.depth + n * n), n, n, T.RedFormat, T.UnsignedByteType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
    this.mirrorCam = new T.PerspectiveCamera(); this.mirrorCam.layers.set(1); this.mirrorCam.matrixAutoUpdate = false; this.mirrorM = new T.Matrix4(); const flat = new T.PlaneGeometry(2600, 2600, 1, 1);
    this.water = new T.Mesh(flat, this.mat(LAKE_V, LAKE_F, { ripple: { value: this.ripple }, reflection: { value: null }, depth: { value: t }, deepC: { value: V3(.014, .085, .098) }, bedC: { value: V3(.20, .18, .10) }, rough: { value: 1 }, mirror: { value: this.mirrorM }, mirrored: { value: 0 } }, { transparent: true, lights: false })); this.water.position.set(0, 200, 0); this.water.renderOrder = 5; this.scene.add(this.water);
    this.skyQ = new T.Mesh(this.full.q.geometry, this.skyMat); this.skyQ.frustumCulled = false; this.skyQ.renderOrder = 4; this.skyQ.layers.enable(1); this.skyQ.onBeforeRender = (r, s, c) => { this.skyMat.uniforms.unview.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.skyMat.uniformsNeedUpdate = true; }; this.scene.add(this.skyQ);
  }
  reflect() {
    const m = this.mirrorCam, c = this.cam, R = new T.Matrix4().makeScale(1, 1, -1); m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrix.elements[9] *= -1; /* this lens stands on its head, so what is moved up for a card at the bottom goes down here */ m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.matrixWorld.multiplyMatrices(R, c.matrixWorld).multiply(new T.Matrix4().makeScale(1, -1, 1)); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.position.setFromMatrixPosition(m.matrixWorld);
    /* only what is above the water may be seen in it: the near plane of the lens is laid on the surface */
    const p = new T.Plane(V3(0, 0, 1), .05).applyMatrix4(m.matrixWorldInverse), v = new T.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), P = m.projectionMatrix, e = P.elements, q = new T.Vector4((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v.multiplyScalar(2 / v.dot(q)); e[2] = v.x; e[6] = v.y; e[10] = v.z + 1; e[14] = v.w;
    this.mirrorM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse); const w = this.water; w.visible = false; this.r.setRenderTarget(this.mirrorRT); this.r.clear(); this.r.render(this.scene, m); w.visible = true;
  }

  /* ---------- everything that moves ---------- */
  alive() {
    const u = v => ({ value: v }), U = this.U, dye = u(this.m.toc.dye), G = name => geometry(this.m, name), live = (kind, more = {}) => this.mat(LIVE_V, STONE_F, { dmg: u(0), bumpy: u(.5), dye, gait: u(new T.Vector4(0, 0, 0, 1)) }, { defines: { [kind]: 1 }, ...more });
    const folk = live("PERSON"), M = this.M4 = new T.Matrix4(), quad = new T.BufferGeometry(); quad.setAttribute("position", new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); this.quadG = quad;
    /* people: who, how many at most */
    this.folk = {}; for (const [who, n] of [["man", 26], ["woman", 22], ["guard", 16], ["soldier", 64]]) { const g = G(who), x = new T.InstancedMesh(g, folk, n); x.gait = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute("gait", x.gait); x.setColorAt(0, new T.Color(1, 1, 1)); x.frustumCulled = false; x.receiveShadow = true; x.count = 0; x.matrixAutoUpdate = false; this.scene.add(x); this.folk[who] = x; }
    this.blobs = new T.InstancedMesh(quad, new T.ShaderMaterial({ vertexShader: BLOB_V, fragmentShader: BLOB_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 140); this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 3; this.scene.add(this.blobs);
    this.elephants = [0, 1].map(i => { const o = new T.Mesh(i ? this.elephants0.geometry : G("elephant"), live("ELEPHANT")); if (!i) this.elephants0 = o; o.receiveShadow = true; o.frustumCulled = false; this.scene.add(o); return o; });
    this.dragon = new T.Mesh(G("dragon"), live("DRAGON", { side: T.DoubleSide })); this.dragon.frustumCulled = false; this.dragon.visible = false; this.dragon.layers.enable(1); this.scene.add(this.dragon);
    this.boats = [[-46, -26, 26, 13, .020, 0], [-62, -52, 34, 15, -.014, 2], [2, -58, 30, 12, .017, 4]].map((p, i) => { const o = new T.Mesh(i ? this.boat0 : (this.boat0 = G("boat")), this.stone); o.receiveShadow = true; o.path = p; o.layers.enable(1); this.scene.add(o); return o; });
    /* camps: the same three models for every EMI */
    const C = table(this.m, "camps"), own = ["camp", "campwon", "campash"].map(G); this.camps = C.map(([x, y, z, turn]) => { const o = own.map(g => { const q = new T.Mesh(g, this.stone); q.position.set(x, y, z); q.rotation.z = turn; q.matrixAutoUpdate = false; q.updateMatrix(); q.castShadow = q.receiveShadow = true; q.visible = false; q.layers.enable(1); this.scene.add(q); return q; }); return { x, y, z, turn, camp: o[0], won: o[1], ash: o[2], kind: "" }; });
    /* flags, smoke and lights: filled in dress() */
    const fg = new T.InstancedBufferGeometry(), nx = 10, nz = 4, p = [], uv = [], nn = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx * 2.1, 0, -1.25 * (1 - j / nz)); uv.push(i / nx, j / nz); nn.push(0, -1, 0); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    fg.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); fg.setAttribute("uv", new T.BufferAttribute(new Float32Array(uv), 2)); fg.setAttribute("normal", new T.BufferAttribute(new Float32Array(nn), 3)); fg.setIndex(ix); this.hues = new T.InstancedBufferAttribute(new Float32Array(64 * 3), 3); fg.setAttribute("hue", this.hues);
    this.flags = new T.InstancedMesh(fg, this.mat(FLAG_V, FLAG_F, { royal: u(0) }, { side: T.DoubleSide }), 64); this.flags.count = 0; this.flags.frustumCulled = false; this.flags.receiveShadow = true; this.scene.add(this.flags);
    const puffs = (n, glow) => { const g = new T.InstancedBufferGeometry(); g.setAttribute("position", quad.attributes.position); g.setIndex(quad.index); const at = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3), how = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute("at", at); g.setAttribute("how", how); g.instanceCount = 0; const o = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: PUFF_V, fragmentShader: PUFF_F, uniforms: U, defines: glow ? { GLOW: 1 } : {}, transparent: true, depthWrite: false, blending: glow ? T.CustomBlending : T.NormalBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); o.frustumCulled = false; o.renderOrder = glow ? 8 : 7; if (glow) o.layers.enable(1); this.scene.add(o); return { o, at, how, n, max: n }; };
    this.smoke = puffs(320, false); this.glow = puffs(520, true); this.breath = puffs(40, true);
    const sg = this.sparkG = new T.InstancedBufferGeometry(); sg.setAttribute("position", quad.attributes.position); sg.setIndex(quad.index); for (const [k, w] of [["at", 3], ["tone", 3], ["how", 2]]) sg.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(700 * w), w)); sg.instanceCount = 0; this.spark = [];
    this.sparkO = new T.Mesh(sg, new T.ShaderMaterial({ vertexShader: SPARK_V, fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); this.sparkO.frustumCulled = false; this.sparkO.renderOrder = 9; this.sparkO.visible = false; this.sparkO.layers.enable(1); this.scene.add(this.sparkO);
    const solid = g => { const n = g.attributes.position.count, b = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { b[i * 4] = 8; b[i * 4 + 1] = this.white; b[i * 4 + 2] = 235; } g.setAttribute("b", new T.BufferAttribute(b, 4)); return g; }; this.white = Math.max(0, this.m.toc.tints.findIndex(t => t[0] === 1 && t[1] === 1 && t[2] === 1));
    const cg = new T.CylinderGeometry(.46, .46, .10, 14); this.coins = new T.InstancedMesh(solid(cg), this.mat(STONE_V, STONE_F, { dmg: u(0), bumpy: u(.6), lit: u(.9) }), 80); this.coins.count = 0; this.coins.visible = false; this.coins.frustumCulled = false; this.scene.add(this.coins);
    /* a star of gold, two fans of triangles that meet at the points */
    const sp = [], N5 = 10; for (const s of [1, -1]) for (let i = 0; i < N5; i++) { const P = j => { const r = j % 2 ? .40 : 1, a = PI / 2 + j * PI / 5; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }, a = P(i), b = P((i + 1) % N5); sp.push(0, -.24 * s, 0, ...(s > 0 ? [...a, ...b] : [...b, ...a])); } const st = new T.BufferGeometry(); st.setAttribute("position", new T.BufferAttribute(new Float32Array(sp), 3)); st.setAttribute("uv", new T.BufferAttribute(new Float32Array(sp.length / 3 * 2).map((_, i) => sp[(i >> 1) * 3 + (i & 1) * 2] * .5), 2)); st.computeVertexNormals(); this.star = new T.Mesh(solid(st), this.mat(STONE_V, STONE_F, { dmg: u(0), bumpy: u(.4), lit: u(3.4) })); this.star.visible = false; this.star.frustumCulled = false; this.star.layers.enable(1); this.scene.add(this.star);
    const bg = new T.InstancedBufferGeometry(); bg.setAttribute("position", new T.BufferAttribute(new Float32Array([0, .16, 0, -.62, .22, 0, 0, -.12, 0, -.62, .22, 0, -1.25, -.12, 0, -.50, .04, 0, 0, .16, 0, 0, -.12, 0, .62, .22, 0, .62, .22, 0, .50, .04, 0, 1.25, -.12, 0, -.07, .42, 0, .07, .42, 0, 0, -.46, 0]), 3)); const B = [], H = []; for (let i = 0; i < 34; i++) { const f = i < 16 ? [-34, 6, 26, 24] : i < 26 ? [10, 96, 66, 30] : [44, 40, 34, 26], r = Math.sin(i * 77.7) * .5 + .5, q = Math.sin(i * 31.3) * .5 + .5; B.push(f[0] + r * 7, f[1] + q * 7, f[2] + r * 6, f[3] + q * 8); H.push((i < 16 ? .16 : -.12) + q * .02, i * .13 + r, 7 + r * 3, .55 + q * .25); }
    bg.setAttribute("path", new T.InstancedBufferAttribute(new Float32Array(B), 4)); bg.setAttribute("how", new T.InstancedBufferAttribute(new Float32Array(H), 4)); bg.instanceCount = 34; this.birds = new T.Mesh(bg, new T.ShaderMaterial({ vertexShader: BIRD_V, fragmentShader: BIRD_F, uniforms: U, side: T.DoubleSide })); this.birds.frustumCulled = false; this.scene.add(this.birds); this.walks();
  }
  /* ---------- sparks: each one flies by itself ---------- */
  sparks(n, make) { const a = this.spark; for (let i = 0; i < n && a.length < 700; i++) a.push({ age: 0, life: 1.4, size: .5, drag: .6, fall: 3, ...make(i / n) }); }
  glitter(dt) {
    const a = this.spark, g = this.sparkG, at = g.attributes.at, tone = g.attributes.tone, how = g.attributes.how; let n = 0;
    for (let i = 0; i < a.length; i++) { const s = a[i]; s.age += dt; if (s.age > s.life) { a[i--] = a[a.length - 1]; a.pop(); continue; } if (s.age < 0) continue; const k = Math.exp(-s.drag * dt); s.v[0] *= k; s.v[1] *= k; s.v[2] = s.v[2] * k - s.fall * dt; s.p[0] += s.v[0] * dt; s.p[1] += s.v[1] * dt; s.p[2] += s.v[2] * dt; const f = s.age / s.life, l = Math.min(1, f * 12) * Math.pow(1 - f, .8); at.setXYZ(n, s.p[0], s.p[1], s.p[2]); tone.setXYZ(n, s.c[0], s.c[1], s.c[2]); how.setXY(n++, s.size, l * (s.wink ? .5 + .5 * Math.sin(s.age * 26 + i) : 1)); }
    g.instanceCount = n; this.sparkO.visible = n > 0; if (n) at.needsUpdate = tone.needsUpdate = how.needsUpdate = true;
  }
  /** a firework: where, how big, colour */
  burst(x, y, z, r, c = [9, 5.2, 1.6], n = 90, wait = 0) { this.sparks(n, () => { const u = Math.random() * 2 - 1, f = Math.random() * PI * 2, q = Math.sqrt(1 - u * u), v = r * (1.5 + Math.random() * .5); return { p: [x, y, z], v: [Math.cos(f) * q * v, Math.sin(f) * q * v, u * v], c, age: -wait, life: 1.3 + Math.random() * .8, drag: 1.7, fall: r * .28, size: r * .085, wink: Math.random() > .5 }; }); }
  /** coins that fall into the treasury */
  rain(x, y, z, n = 46) { const c = this.coins; c.list = Array.from({ length: Math.min(n, 80) }, (_, i) => ({ p: [x + (Math.random() - .5) * 5, y + (Math.random() - .5) * 3, z + 9 + i * .22 + Math.random() * 2], v: [0, 0, -2], r: Math.random() * 6, w: 4 + Math.random() * 7, g: z + .1 })); }
  tumble(dt) {
    const c = this.coins, M = this.M4, q = this.Q4 = this.Q4 || new T.Quaternion(), e = this.E3 = this.E3 || new T.Euler(), one = V3(1, 1, 1); if (!c.list) return; let up = false;
    c.list.forEach((k, i) => { k.v[2] -= 16 * dt; k.p[0] += k.v[0] * dt; k.p[1] += k.v[1] * dt; k.p[2] += k.v[2] * dt; k.r += k.w * dt; if (k.p[2] < k.g) { k.p[2] = k.g; if (k.v[2] < -1.5) { k.v[2] *= -.36; k.v[0] += (Math.random() - .5) * 2.4; k.v[1] -= Math.random() * 1.8; k.w *= .6; } else { k.v[0] = k.v[1] = k.v[2] = 0; k.w = 0; k.r = Math.round(k.r / PI) * PI; } } else up = true; M.compose(V3(...k.p), q.setFromEuler(e.set(k.r, k.r * .7, i)), one); c.setMatrixAt(i, M); }); c.count = c.list.length; c.visible = true; c.instanceMatrix.needsUpdate = true; return up;
  }
  /** who walks where */
  walks() {
    const dye = ["#1f3b78", "#a3201c", "#1c6b45", "#e07b1a", "#b0427a", "#1f8f92", "#c9a227", "#6a3a8a"].map(rgb), W = this.walkers = [], R = n => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
    const roads = [[[-9, -17, 2.6], [-2, -14, 2.6], [0, -9, 2.6], [0, -1, 2.6], [0, 5.7, 8], [4, 11, 8], [9, 14.8, 8], [30, 14.8, 8]], [[30, 18, 8], [9, 17.4, 8], [2, 17, 8], [2, 19.6, 8], [2, 34, 18], [2.4, 37.5, 18], [8, 43, 18], [13, 41.5, 18]], [[-2, 37.5, 18], [-2, 34, 18], [-2, 19.6, 8], [-3, 16, 8], [-8, 9, 8], [-8, 2.6, 8], [-31, 2.6, 8]], [[-12, 39, 18], [-6, 40, 18], [-5.6, 48, 18], [-2.5, 52.6, 18], [-2.5, 66, 29], [-3, 70.5, 29], [-22, 70.8, 29]], [[22, 70.8, 29], [3, 70.6, 29], [2.5, 66, 29], [2.5, 52.6, 18], [6, 48, 18], [8, 56, 18], [30, 53, 18]], [[-13, -9, 2.6], [12, -10.5, 2.6], [12.5, -19, 2.6], [-12, -19.5, 2.6], [-13, -9, 2.6]]];
    for (let i = 0; i < 44; i++) { const road = roads[i % roads.length], len = road.slice(1).map((p, k) => Math.hypot(p[0] - road[k][0], p[1] - road[k][1], p[2] - road[k][2])); W.push({ who: i % 2 ? "woman" : "man", road, len, all: len.reduce((a, b) => a + b), at: R(i) * len.reduce((a, b) => a + b), v: (.85 + .5 * R(i + .3)) * (R(i + .7) > .5 ? 1 : -1), side: (R(i + .5) - .5) * 1.7, f: R(i) * 6, hue: dye[i % 8] }); }
    this.posts = [[-3.5, -11.4, 2.6, 0], [3.5, -11.4, 2.6, 0], [-9, -10.6, 2.6, .2], [9, -10.6, 2.6, -.2], [-21.6, 38.6, 18, 0], [-16.4, 38.6, 18, 0], [16.4, 41.2, 18, 0], [22.6, 41.2, 18, 0], [-5.6, 66.8, 29, 0], [5.6, 66.8, 29, 0], [-3.2, 78.8, 33.6, 0], [3.2, 78.8, 33.6, 0]];
  }
  /** one step of all living things */
  live(dt) {
    const M = this.M4, t = this.time, F = this.folk, n = { man: 0, woman: 0, guard: 0, soldier: 0 }; let blob = 0; const Bl = this.blobs; if (!this.now) return;
    const put = (who, x, y, z, turn, phase, stride, seed, hue, arm = 1) => { const f = F[who], i = n[who]; if (i >= f.instanceMatrix.count) return; n[who]++; const c = Math.cos(turn), s = Math.sin(turn); M.set(c, -s, 0, x, s, c, 0, y, 0, 0, 1, z, 0, 0, 0, 1); f.setMatrixAt(i, M); f.gait.setXYZW(i, phase, stride, seed, arm); if (hue) f.setColorAt(i, hue); this.blob(blob++, x, y, z, .5); };
    const few = this.sky.storm > .5 ? 14 : this.now.night > .7 ? 18 : 44, shut = this.gate < .5; /* nobody walks through a closed gate */
    this.walkers.slice(0, shut ? 44 : few).forEach((w, i) => { if (shut && i % 6 !== 5) return; if (!this.still) w.at += w.v * dt; if (w.at > w.all) { w.at = w.all; w.v = -w.v; } if (w.at < 0) { w.at = 0; w.v = -w.v; } let d = w.at, k = 0; while (k < w.len.length - 1 && d > w.len[k]) d -= w.len[k++]; const a = w.road[k], b = w.road[k + 1], f = d / w.len[k], q = w.v > 0 ? 1 : -1, dx = (b[0] - a[0]) * q, dy = (b[1] - a[1]) * q, l = Math.hypot(dx, dy) || 1; w.f += this.still ? 0 : Math.abs(w.v) * dt * 4.4; const turn = Math.atan2(dx, -dy); w.turn = w.turn === undefined ? turn : w.turn + Math.atan2(Math.sin(turn - w.turn), Math.cos(turn - w.turn)) * Math.min(1, dt * 5); put(w.who, mix(a[0], b[0], f) - dy / l * w.side * q, mix(a[1], b[1], f) + dx / l * w.side * q, mix(a[2], b[2], f), w.turn, w.f, 1, i, w.hue); });
    const green = this.green0 = this.green0 || rgb("#1c6b45"); this.posts.forEach((p, i) => put("guard", p[0], p[1], p[2], p[3], 0, 0, i * 1.7, green, 0));
    this.camps.forEach((c, i) => { if (c.kind !== "enemy") return; for (let k = 0; k < 8; k++) { const a = k * .785 + i, walk = k < 3, r = walk ? 6.4 : 2.2 + (k % 3) * 1.5, f = walk ? t * .16 * (k % 2 ? 1 : -1) + a : a; let x = Math.cos(f) * r, y = Math.sin(f) * r * .8 + (walk ? 0 : -2.6), turn = walk ? Math.atan2(-Math.sin(f) * (k % 2 ? 1 : -1), -Math.cos(f) * .8 * (k % 2 ? 1 : -1)) : a + 1.6; const co = Math.cos(c.turn), si = Math.sin(c.turn); put("soldier", c.x + x * co - y * si, c.y + x * si + y * co, c.z, turn + c.turn, t * 4 + k, walk && !this.still ? 1 : 0, k + i, null, 0); } });
    for (const w in F) { const f = F[w]; f.count = n[w]; f.instanceMatrix.needsUpdate = f.gait.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true; }
    /* the royal elephants walk along the landing */
    this.elephants.forEach((o, i) => { const L = 21, s = (t * .55 + i * 10) % (L * 2), back = s > L, x = -10.5 + (back ? L * 2 - s : s), y = i ? -17.2 : -15.4, e = Math.min(1, Math.min(s % L, L - s % L) / 1.6), turn = back ? -PI / 2 : PI / 2; if (this.view.close) { o.position.set(i ? 9.6 : -9.6, -13.4, 2.6); o.rotation.set(0, 0, i ? .25 : -.25); } else { o.position.set(x, y, 2.6); o.rotation.set(0, 0, turn - (1 - e) * PI * .5); } o.scale.setScalar(.82); o.material.uniforms.gait.value.set(t * 2.1 + i, this.still || this.view.close ? 0 : 1, i * 3, 1); this.blob(blob++, o.position.x, o.position.y, 2.6, 2.3); });
    this.boats.forEach((o, i) => { const [x, y, a, b, v, f] = o.path, q = t * v + f, r = Math.atan2(Math.cos(q) * b * Math.sign(v), -Math.sin(q) * a * Math.sign(v)); o.position.set(x + Math.cos(q) * a, y + Math.sin(q) * b, .12 + Math.sin(t * 1.1 + i) * .05); o.rotation.set(Math.sin(t * .9 + i) * .03, Math.sin(t * .7 + i) * .02, r); });
    Bl.count = blob; Bl.instanceMatrix.needsUpdate = true; if (this.dragon.visible) this.soar(dt);
  }
  blob(i, x, y, z, r) { this.M4.set(r, 0, 0, x, 0, r, 0, y, 0, 0, 1, z + .04, 0, 0, 0, 1); if (i < 140) this.blobs.setMatrixAt(i, this.M4); }
  /** the longest loan circles over the hills */
  soar(dt) {
    const o = this.dragon, t = this.time * .105 + 1.2, P = a => V3(Math.cos(a) * 74 - 4, 150 + Math.sin(a) * 46, 84 + Math.sin(a * 2.3) * 9), p = this.dragonAt || P(t), q = P(t + .04).sub(P(t)), yaw = Math.atan2(q.x, -q.y); o.position.copy(p); o.rotation.set(-.10 - q.z * .02, -.34, yaw, "ZXY"); o.scale.setScalar(1.12); const u = o.material.uniforms.gait.value; u.x += dt * (2.1 + .9 * Math.sin(t * 3)); o.updateMatrixWorld();
    const b = this.breath, fire = this.still ? 0 : soft((Math.sin(this.time * .33) - .72) * 6), m = V3(0, -10.6, 2.0).applyMatrix4(o.matrixWorld), d = V3(Math.sin(yaw), -Math.cos(yaw), -.12); for (let i = 0; i < b.n; i++) { const k = (this.time * 1.5 + i / b.n) % 1; b.at.setXYZ(i, m.x + d.x * k * 24 + Math.sin(i * 7) * k * 2, m.y + d.y * k * 24 + Math.cos(i * 5) * k * 2, m.z + d.z * k * 24); b.how.setXYZW(i, 1, (i * .618) % 1, (.8 + k * 5.5) * (fire > .02 ? 1 : 0), 1.1); } b.at.needsUpdate = b.how.needsUpdate = true; b.o.geometry.instanceCount = fire > .02 ? b.n : 0;
  }
  /** flags, lamps, smoke of everything that stands now */
  dress() {
    const S = this.smoke, G = this.glow; let nf = 0, ns = 0, ng = 0; const M = this.M4, R = n => { const x = Math.sin(n * 12.9898) * 43758.5; return x - Math.floor(x); };
    const puff = (P, i, x, y, z, k, f, s, v) => { if (i >= P.max) return i; P.at.setXYZ(i, x, y, z); P.how.setXYZW(i, k, f, s, v); return i + 1; };
    const take = (marks, at = [0, 0, 0], turn = 0, smoky = 0) => { const c = Math.cos(turn), s = Math.sin(turn); for (const [kind, a, b, z0, size, ...hue] of marks) { const x = at[0] + a * c - b * s, y = at[1] + a * s + b * c, z = at[2] + z0;
      if (kind === "flag" && nf < 64) { M.makeRotationZ(-.25).setPosition(x, y, z); M.scale(V3(size, size, size)); this.flags.setMatrixAt(nf, M); this.hues.setXYZ(nf++, ...hue); }
      if (kind === "lamp") ng = puff(G, ng, x, y, z, 2, R(ng + x), 1.5 * Math.sqrt(size), 1); if (kind === "diya") ng = puff(G, ng, x, y, z, 2, R(ng), .7, 1); if (kind === "jet") for (let i = 0; i < 12; i++) ng = puff(G, ng, x, y, z, 3, i / 12, size * 1.2, .8 + R(i) * .2);
      if (kind === "fire") { for (let i = 0; i < 9; i++) ng = puff(G, ng, x, y, z, 1, i / 9 + R(i) * .05, size, .9); for (let i = 0; i < 5; i++) ng = puff(G, ng, x, y, z + .5, 5, i / 5, 1, .35); ng = puff(G, ng, x, y, z + .6, 2, .3, 4.2, 1); }
      if (kind === "smoke") for (let i = 0; i < 9; i++) ns = puff(S, ns, x, y, z, 0, i / 9 + R(x + i) * .04, size * .85, .10); if (kind === "smoke0" && smoky < .5) for (let i = 0; i < 6; i++) ns = puff(S, ns, x, y, z, 0, i / 6 + R(x + i) * .06, size * .5, .13);
    } }, marks = n => this.m.toc.meshes[n].marks || [];
    take(marks("fort")); for (const n in this.parts) { const p = this.parts[n]; if (p.now > .6) take(marks(n)); if (p.now > .6 && p.dmg > .05) { const [x, y, z] = this.m.toc.meshes[n].at; for (const [a, b, c, s] of [[-3, -2, 7, 1.5], [4, 1, 6, 1.2], [0, 3, 8, 1.3]]) for (let i = 0; i < 9; i++) ns = puff(S, ns, x + a, y + b, z + c * .55, 0, i / 9 + R(a + i) * .05, s, .09); for (const [a, b] of [[-3, -3], [3.4, -2.6]]) for (let i = 0; i < 6; i++) ng = puff(G, ng, x + a, y + b, z + 1.2, 1, i / 6, 1.1, .9); } }
    if (this.closed) for (const [x, y, z, r] of this.closed) for (let i = 0; i < 14; i++) ns = puff(S, ns, x + Math.sin(i * 2.4) * r * (.2 + .095 * i), y - 5 + Math.cos(i * 2.4) * r * .4, z - 2 + (i % 4) * r * .20, 6, R(i + x), r * (.55 + .05 * (i % 7)), 1);
    for (const n of ["lakepalace", "hillfort", "tower"]) if (this[n].visible) { const p = this[n].position; take(marks(n).filter(q => this[n].open || q[0] !== "lamp"), [p.x, p.y, p.z]); }
    for (const c of this.camps) for (const [k, n] of [["camp", "camp"], ["won", "campwon"], ["ash", "campash"]]) if (c[k].visible) take(marks(n), [c.x, c.y, c.z], c.turn);
    this.flags.count = nf; this.flags.instanceMatrix.needsUpdate = this.hues.needsUpdate = true; for (const [P, n] of [[S, ns], [G, ng]]) { P.at.needsUpdate = P.how.needsUpdate = true; P.o.geometry.instanceCount = Math.min(n, P.max); }
  }
  /** which of the far lands are open: north, east, coast. Closed ones lie in the mist */
  lands(north, east, coast) {
    const L = [[this.hillfort, north, 15], [this.tower, east, 11], [this.lakepalace, coast, 15]]; this.closed = []; for (const [o, open, r] of L) { o.open = open; o.material.uniforms.veiled.value = open ? 0 : .52; if (!open) this.closed.push([o.position.x, o.position.y, o.position.z + (o === this.lakepalace ? 1 : 4), r]); } this.dress();
  }
  /** kinds: "enemy" | "won" | "" for each of the eight places */
camping(kinds, now = true) {
    const C = this.camps, step = () => { let more = false; for (const c of C) for (const n of ["camp", "won"]) { const o = c[n], q = c["to_" + n] || 0, v = c["is_" + n] || 0; o.visible = v > 0; const z = c.z - (1 - soft(v)) * 7; if (o.position.z !== z) { o.position.z = z; o.updateMatrix(); } more = more || q !== v; } return more; };
    C.forEach((c, i) => { c.kind = kinds[i] || ""; c.to_camp = c.kind === "enemy" ? 1 : 0; c.to_won = c.kind === "won" ? 1 : 0; c.ash.visible = false; if (now) { c.is_camp = c.to_camp; c.is_won = c.to_won; } }); step(); this.r.shadowMap.needsUpdate = true; if (now) return this.dress(); if (this.moving) return; this.moving = true;
    this.jobs.push(dt => { for (const c of C) for (const n of ["camp", "won"]) { const d = (c["to_" + n] || 0) - (c["is_" + n] || 0); c["is_" + n] = Math.abs(d) < dt / .9 ? c["to_" + n] || 0 : (c["is_" + n] || 0) + Math.sign(d) * dt / .9; } const more = step(); this.r.shadowMap.needsUpdate = true; if (!more) { this.moving = false; this.dress(); } return !more; });
  }

  lakeInSight() { const v = V3(0, 0, 0), M = this.PV = (this.PV || new T.Matrix4()).multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert(); M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); for (const x of [-120, -80, -55, -40, -20, 0, 18]) for (const y of [-110, -70, -45, -30, 10, 40]) { if (x > -42 && y > -28) continue; v.set(x, y, 0).applyMatrix4(M); if (v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15) return true; } return false; }

  /* ---------- pictures between camera and screen ---------- */
  targets() {
    const f = (fs, u) => new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }), v = x => ({ value: x });
    this.down = f(DOWN_F, { src: v(null), px: v(new T.Vector2()), first: v(0), expo: v(1) }); this.up = f(UP_F, { src: v(null), px: v(new T.Vector2()) }); this.up.blending = T.AdditiveBlending; this.up.transparent = true;
    this.film = f(FILM_F, { src: v(null), bloom: v(null), expo: v(1), glow: v(.42), rain: v(0), time: this.U.time, aspect: v(1), veil: v(0), veilC: v(V3(0, 0, 0)), warm: v(0), shine: v(0) });
  }
  /** w, h in points; ratio = pixels per point */
  resize(w, h, ratio = 1) {
    const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio)); if (W === this.size[0] && H === this.size[1]) return; this.size = [W, H]; this.r.setSize(W, H, false); for (const t of [this.main, this.mirrorRT, ...(this.blooms || [])]) t && t.dispose();
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }; this.main = new T.WebGLRenderTarget(W, H, { ...o, samples: this.tier > 0 ? 4 : ratio < .6 ? 0 : 2 }); this.mirrorRT = this.tier > 0 ? new T.WebGLRenderTarget(Math.round(W * .5), Math.round(H * .5), { ...o }) : null;
    this.blooms = []; for (let i = 0, a = W >> 1, b = H >> 1; i < 5 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) this.blooms.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    this.film.uniforms.aspect.value = W / H; this.cam.aspect = W / H; this.dirty = true; if (this.frames < 2 && !this.busy) this.view = { ...this.where("home") };
  }

  /* ---------- light and weather ---------- */
  weather() {
    const s = this.sky, o = this.now = moment(s.hour, s.cloudy, s.storm), U = this.U; for (const k in U) if (o[k] !== undefined) { if (Array.isArray(o[k])) U[k].value.set(...o[k]); else if (o[k].isVector3) U[k].value.copy(o[k]); else U[k].value = o[k]; }
    U.gust.value = mix(1, 2.6, s.storm); if (this.water) this.water.material.uniforms.rough.value = mix(mix(.85, 1.25, s.cloudy), 2.4, s.storm); if (this.film) { this.film.uniforms.expo.value = o.expo; this.film.uniforms.rain.value = s.storm; this.film.uniforms.warm.value = soft(1 - Math.abs(o.el - 5) / 14); }
    for (let i = 0; i < 6; i++) { this.envMat.uniforms.face.value = i; this.pass(this.envMat, this.envRT, i); } this.aim(); this.dirty = true;
  }
  /** the shadows are sharpest where the camera looks */
  aim() {
    const near = this.view.close ? 1 : 0, c = near ? V3(0, -6, 8) : V3(4, 38, 12), s = this.light.shadow.camera, w = near ? 24 : 88; this.light.target.position.copy(c); this.light.position.copy(c).addScaledVector(this.U.sunD.value, 170); s.up.set(0, 0, 1); s.left = -w; s.right = w; s.top = near ? 24 : 80; s.bottom = near ? -24 : -72; s.near = 10; s.far = 340; s.updateProjectionMatrix(); this.light.target.updateMatrixWorld(); this.light.updateMatrixWorld(); this.r.shadowMap.needsUpdate = true;
  }

  /* ---------- camera ---------- */
  where(name) {
    const v = typeof name === "object" ? name : VIEWS[name === "home" && this.size[0] > this.size[1] * .9 ? "homewide" : name] || VIEWS.home, a = this.size[0] / this.size[1], t = Math.tan(v.fov * PI / 360), free = this.free || [1, 1];
    return { x: v.at[0], y: v.at[1], z: v.at[2], az: v.az * PI / 180, el: v.el * PI / 180, d: Math.max(v.w / (t * a * free[0]), v.h / (t * free[1])), fov: v.fov, close: name === "gate" };
  }
  look() {
    const v = this.view, c = this.cam, sway = this.still ? 0 : 1, az = v.az + Math.sin(this.time * .11) * .016 * sway, el = v.el + Math.sin(this.time * .083 + 1) * .005 * sway;
    if (v.path) { c.position.copy(v.path.p); c.lookAt(v.path.t); } else { c.position.set(v.x + Math.sin(az) * Math.cos(el) * v.d, v.y - Math.cos(az) * Math.cos(el) * v.d, Math.max(v.z + Math.sin(el) * v.d, 1.4)); c.lookAt(v.x, v.y, v.z); }
    c.fov = v.fov; c.near = v.close || v.path ? .2 : 2; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] -= this.lens[0]; c.projectionMatrix.elements[9] -= this.lens[1]; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
  }
  shut(k) { this.gate = 1 - k; const a = (1 - k) * 1.75; this.wings.forEach((o, i) => { o.rotation.set(0, 0, i ? -a : a); o.updateMatrix(); o.updateMatrixWorld(true); }); if (this.r) this.r.shadowMap.needsUpdate = true; }

  /* ---------- one picture ---------- */
  step(dt) {
    this.time += dt; this.U.time.value = this.time; this.live(dt); if (this.spark.length || this.sparkO.visible) this.glitter(dt); if (this.coins.list) this.tumble(dt); const j = this.jobs; for (let i = 0; i < j.length; i++) if (j[i](dt)) j.splice(i--, 1);
  }
  draw() {
    const r = this.r; r.info.reset(); this.look(); if (this.mirrorRT && this.lakeInSight() && (this.quick || !(this.frames & 1) || !this.mirrored)) { this.reflect(); this.mirrored = true; } const w = this.water.material.uniforms; w.reflection.value = this.mirrorRT ? this.mirrorRT.texture : null; w.mirrored.value = this.mirrorRT ? 1 : 0;
    r.setRenderTarget(this.main); r.clear(); r.render(this.scene, this.cam); const B = this.blooms, D = this.down.uniforms, P = this.up.uniforms;
    for (let i = 0; i < B.length; i++) { const s = i ? B[i - 1] : this.main; D.src.value = s.texture; D.px.value.set(1 / s.width, 1 / s.height); D.first.value = i ? 0 : 1; D.expo.value = this.film.uniforms.expo.value; this.pass(this.down, B[i]); }
    for (let i = B.length - 1; i > 0; i--) { P.src.value = B[i].texture; P.px.value.set(.7 / B[i].width, .7 / B[i].height); this.pass(this.up, B[i - 1]); }
    this.film.uniforms.src.value = this.main.texture; this.film.uniforms.bloom.value = B[0].texture; this.pass(this.film, null); this.frames++;
  }

  /* ---------- a small scene of its own, for a chart inside a panel ---------- */
  /** scene, camera, the 2D picture it goes into, its size in pixels. shade: work out the shadows again */
  jewel(scene, cam, g2, W, H, shade, glow = .5) {
    const r = this.r, S = this.size; W = Math.min(W, S[0]); H = Math.min(H, S[1]); if (W < 8 || H < 8) return; const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }; let R = this.jr;
    if (!R || R[0].width !== W || R[0].height !== H) { (R || []).forEach(t => t.dispose()); R = this.jr = [new T.WebGLRenderTarget(W, H, { ...o, samples: 4 })]; for (let i = 0, a = W >> 1, b = H >> 1; i < 4 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) R.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    if (!this.jfilm) this.jfilm = new T.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: JEWEL_F, uniforms: { src: { value: null }, bloom: { value: null }, glow: { value: .5 } }, depthTest: false, depthWrite: false, blending: T.NoBlending });
    const keep = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = !!shade; r.setRenderTarget(R[0]); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.shadowMap.needsUpdate = keep; const D = this.down.uniforms, P = this.up.uniforms;
    for (let i = 1; i < R.length; i++) { D.src.value = R[i - 1].texture; D.px.value.set(1 / R[i - 1].width, 1 / R[i - 1].height); D.first.value = i > 1 ? 0 : 1; D.expo.value = 1; this.pass(this.down, R[i]); } for (let i = R.length - 1; i > 1; i--) { P.src.value = R[i].texture; P.px.value.set(.7 / R[i].width, .7 / R[i].height); this.pass(this.up, R[i - 1]); }
    const J = this.jfilm.uniforms; J.src.value = R[0].texture; J.bloom.value = R[1].texture; J.glow.value = glow; r.setViewport(0, 0, W, H); this.pass(this.jfilm, null); r.setViewport(0, 0, S[0], S[1]); g2.clearRect(0, 0, W, H); g2.drawImage(this.canvas, 0, S[1] - H, W, H, 0, 0, W, H); if (this.frames) this.pass(this.film, null); /* the big picture comes back */
  }

  /* ---------- what stands, from the month ---------- */
  /** wanted: { name: true }; now: no building up, simply there */
  stand(wanted, now = false) {
    for (const n in this.parts) { const p = this.parts[n]; p.want = wanted[n] ? 1 : 0; if (now) p.now = p.want; } if (now) this.settle(); else if (!this.rising) { this.rising = true; this.jobs.push(dt => { let more = false; for (const n in this.parts) { const p = this.parts[n], d = p.want - p.now; if (d) { p.now = Math.abs(d) < dt / 1.5 ? p.want : p.now + Math.sign(d) * dt / 1.5; more = more || p.now !== p.want; } } this.settle(); if (!more) this.rising = false; return !more; }); }
  }
  settle() {
    for (const n in this.parts) { const p = this.parts[n], k = soft(p.now); p.o.visible = p.now > 0; p.o.position.z = -(1 - k) * p.deep; p.o.updateMatrix(); if (p.who) this.U.built.value[p.who] = k; if (p.mat !== this.stone) p.mat.uniforms.dmg.value = p.dmg; }
    for (const i in this.green) if (+i) { const p = this.parts["plot" + (+i - 0)]; for (const x of this.green[i]) if (p) { x.visible = p.now > 0; x.position.z = -(1 - soft(p.now)) * 9; x.updateMatrix(); } } this.r.shadowMap.needsUpdate = true; this.dirty = true; this.dress();
  }
  hurt(name, k) { const p = this.parts[name]; if (p) { p.dmg = k; if (p.mat !== this.stone) p.mat.uniforms.dmg.value = k; } if (name === "farm") this.cropMat.uniforms.dry.value = k; }
}
