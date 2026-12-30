// City pass: mid and far LOD of every building. Instances are described in cityenc.ts / docs/runtime/buildings.md §5.
#include "frame.wgsl"
#include "scene.wgsl"
#include "vertex.wgsl"
#if !SHADOW
#include "material.wgsl"
#endif
#include "bld_common.wgsl"
struct CIn { @builtin(vertex_index) vi: u32, @location(0) ab: vec4i, @location(1) yd: vec4i, @location(2) w: vec4u }
struct COut { @builtin(position) pos: vec4f, @location(0) rel: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) cur: vec3f, @location(4) prev: vec3f, @location(5) @interpolate(flat) w: vec4u, @location(6) @interpolate(flat) g: vec4f }
fn corner(k: u32) -> vec2f { let c = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0)); return c[k]; }
fn put(o: ptr<function, COut>, rel: vec3f) { (*o).rel = rel;
#if SHADOW
  (*o).pos = PU.vp * vec4f(rel, 1.0); (*o).pos.z = min((*o).pos.z, 1.0);
#else
  (*o).pos = F.viewProj * vec4f(rel, 1.0); let c = F.viewProjNJ * vec4f(rel, 1.0); let q = F.prevViewProjNJ * vec4f(rel + F.camDelta.xyz, 1.0); (*o).cur = c.xyw; (*o).prev = q.xyw;
#endif
}
fn none() -> COut { var o: COut; o.pos = vec4f(2.0, 2.0, 0.0, 1.0); return o; }
/** hidden, or replaced by the near façade */ fn off(b: Bld) -> bool {
#if SHADOW
  return (b.state & 256u) != 0u || (b.state & 255u) > 127u;
#else
  return (b.state & 256u) != 0u || (b.state & 255u) == 255u;
#endif
}
/** building of an instance: 16 + 4 bits */ fn bid(w: u32) -> u32 { return (w & 0xffffu) | ((w >> 28u) << 16u); }
/** height above which the building no longer exists */ fn keepY(b: Bld) -> f32 { let k = (b.state >> 16u) & 255u; if (k == 0u) { return 1e9; } if (k == 1u) { return 0.0; } return b.gh + f32(k - 2u) * b.fh; }
/** shapes on walls and roofs sink into them before they are dropped: small ones at 480 m, the others at 1500 and 2600 m */ fn shrink(b: Bld, w: u32) -> f32 {
#if SHADOW
  return 1.0;
#else
  let d = distance(vec2f(b.ox, b.oz), F.cam.xz); return select(select(smoothstep(2560.0, 2200.0, d), smoothstep(1480.0, 1250.0, d), ((w >> 16u) & 15u) >= 5u), smoothstep(476.0, 390.0, d), ((w >> 25u) & 1u) == 1u);
#endif
}
fn origin(b: Bld) -> vec3f { return vec3f(b.ox, b.oy, b.oz) - F.cam.xyz; }
#if SHADOW
fn facing(p: vec3f, n: vec3f) -> bool { return dot(F.sunDir.xyz, n) > 0.0; }
#else
fn facing(p: vec3f, n: vec3f) -> bool { return dot(p, n) < 0.0; }
#endif
@vertex fn vsWall(v: CIn) -> COut {
  let b = B[bid(v.w.x)]; if (off(b)) { return none(); } let q = v.vi / 6u; let c = corner(v.vi % 6u); let a = vec2f(v.ab.xy) * 0.01; let e = vec2f(v.ab.zw) * 0.01; let len = distance(a, e); let u = (e - a) / len; let n = vec2f(-u.y, u.x); let par = f32(v.yd.z) * 0.01; let y0 = f32(v.yd.x) * 0.01; let ky = keepY(b); let y1 = min(f32(v.yd.y) * 0.01, ky); if (y0 >= y1 || (q > 0u && (par <= 0.0 || y1 >= ky))) { return none(); }
  var o: COut; var p: vec3f; var nn = vec3f(n.x, 0.0, n.y); let t = 0.13; if (q == 0u) { let s = c.x * len; let y = mix(y0, y1 + select(par, 0.0, y1 >= ky), c.y); p = vec3f(a.x + u.x * s, y, a.y + u.y * s); o.uv = vec2f(s, y); } else if (q == 1u) { let s = c.x * len; let d = -t * c.y; p = vec3f(a.x + u.x * s + n.x * d, y1 + par, a.y + u.y * s + n.y * d); nn = vec3f(0.0, 1.0, 0.0); o.uv = vec2f(s, d); } else { let s = (1.0 - c.x) * len; let y = mix(y1, y1 + par, c.y); p = vec3f(a.x + u.x * s - n.x * t, y, a.y + u.y * s - n.y * t); nn = -nn; o.uv = vec2f(s, y); }
  put(&o, origin(b) + p); o.n = nn; /* w.y of a wall = start of this stretch along the whole wall (cm) */ o.w = vec4u(bid(v.w.x), v.w.z, v.w.w, v.w.y); o.g = vec4f(len, f32(v.yd.y) * 0.01, par, f32(q)); return o; }
/** boxes: only the three faces that look at the camera (or the sun) */
@vertex fn vsBox(v: CIn) -> COut {
  let b = B[bid(v.w.x)]; if (off(b)) { return none(); } let kind = (v.w.x >> 16u) & 15u; let q = v.vi / 6u; let c = corner(v.vi % 6u); let a = vec2f(v.ab.xy) * 0.01; let e = vec2f(v.ab.zw) * 0.01; let len = distance(a, e); let u = (e - a) / max(len, 1e-3); let n = vec2f(-u.y, u.x); let y0 = f32(v.yd.x) * 0.01; let k = shrink(b, v.w.x); if (k <= 0.0) { return none(); } let y1 = mix(y0, f32(v.yd.y) * 0.01, k); let d0 = f32(v.yd.z) * 0.01 * k; let d1 = f32(v.yd.w) * 0.01 * k; if (y0 >= keepY(b) - 0.01) { return none(); }
#if SHADOW
  if (kind == 1u || kind == 2u) { return none(); }
#endif
  let O = origin(b); let N = vec3f(n.x, 0.0, n.y); let U = vec3f(u.x, 0.0, u.y); let A = O + vec3f(a.x, 0.0, a.y); var o: COut; var s: f32; var y: f32; var d: f32; var nn: vec3f; var face = 0.0;
  if (q == 0u) { let f = facing(A + N * (d0 + d1) * 0.5, N); nn = select(-N, N, f); s = select(1.0 - c.x, c.x, f) * len; y = mix(y0, y1, c.y); d = select(d0, d1, f); o.uv = vec2f(s, y); }
  else if (q == 1u) { let f = facing(A + U * len * 0.5, U); nn = select(-U, U, f); s = select(0.0, len, f); y = mix(y0, y1, c.y); d = select(mix(d0, d1, c.x), mix(d1, d0, c.x), f); o.uv = vec2f(d + s, y); face = 1.0; }
  else { let f = facing(A + vec3f(0.0, (y0 + y1) * 0.5, 0.0), vec3f(0.0, 1.0, 0.0)); nn = vec3f(0.0, select(-1.0, 1.0, f), 0.0); s = c.x * len; d = select(mix(d0, d1, c.y), mix(d1, d0, c.y), f); y = select(y0, y1, f); o.uv = vec2f(s, d); face = select(3.0, 2.0, f); }
  put(&o, A + U * s + N * d + vec3f(0.0, y, 0.0)); o.n = nn; let top = face == 2.0 && ((v.w.x >> 24u) & 1u) == 1u; o.w = vec4u(bid(v.w.x), (v.w.x >> 16u) & 0xfffu, select(v.w.y, v.w.z, top), v.w.z); o.g = vec4f(len, y0, y1, face); return o; }
/** balconies, tanks, awnings */
@vertex fn vsCx(v: CIn) -> COut {
  let b = B[bid(v.w.x)]; if (off(b)) { return none(); } let fl = (v.w.x >> 16u) & 0xfffu; let kind = fl & 15u; let q = v.vi / 6u; let c = corner(v.vi % 6u); let a = vec2f(v.ab.xy) * 0.01; let e = vec2f(v.ab.zw) * 0.01; let len = distance(a, e); let u = (e - a) / max(len, 1e-3); let n = vec2f(-u.y, u.x); let y0 = f32(v.yd.x) * 0.01; let sk = shrink(b, v.w.x); if (sk <= 0.0) { return none(); } let y1 = mix(y0, f32(v.yd.y) * 0.01, sk); let d0 = f32(v.yd.z) * 0.01 * sk; let d1 = f32(v.yd.w) * 0.01 * sk; if (y0 >= keepY(b) - 0.01) { return none(); }
  let O = origin(b); let N = vec3f(n.x, 0.0, n.y); let U = vec3f(u.x, 0.0, u.y); let A = O + vec3f(a.x, 0.0, a.y); var o: COut; var s = 0.0; var y = 0.0; var d = 0.0; var nn = N; var word = v.w.y; var part = f32(q);
  if (kind == 6u) { let t = f32(v.w.w) * 0.01; let rail = (fl >> 4u) & 15u; let yt = y0 + t;
    if (q == 0u) { if (t <= 0.0) { return none(); } s = c.x * len; y = mix(y0, yt, c.y); d = d1; o.uv = vec2f(s, y); } else if (q == 1u) { if (t <= 0.0) { return none(); } let f = facing(A + U * len * 0.5, U); nn = select(-U, U, f); s = select(0.0, len, f); y = mix(y0, yt, c.y); d = select(mix(d0, d1, c.x), mix(d1, d0, c.x), f); o.uv = vec2f(d, y); }
    else if (q == 2u) { if (t <= 0.0) { return none(); } let f = facing(A + vec3f(0.0, (y0 + yt) * 0.5, 0.0), vec3f(0.0, 1.0, 0.0)); nn = vec3f(0.0, select(-1.0, 1.0, f), 0.0); s = c.x * len; d = select(mix(d0, d1, c.y), mix(d1, d0, c.y), f); y = select(y0, yt, f); o.uv = vec2f(s, d); }
    else {
#if SHADOW
      if (rail < 2u) { return none(); }
#endif
      word = v.w.z; y = mix(yt, y1, c.y); let df = d1 - 0.04; if (q == 3u) { s = 0.02 + c.x * (len - 0.04); d = df; o.uv = vec2f(s, y - yt); } else { if (d1 - d0 < 0.1) { return none(); } nn = select(U, -U, q == 4u); s = select(len - 0.03, 0.03, q == 4u); d = mix(d0, df, c.x); o.uv = vec2f(d, y - yt); } part = 3.0 + f32(rail); } }
  else if (kind == 5u) { let ctr = A + U * len * 0.5 + N * (d0 + d1) * 0.5; let r = len * 0.5;
#if SHADOW
    let dir = normalize(F.sunDir.xz + vec2f(1e-4, 0.0));
#else
    let dir = normalize(-ctr.xz + vec2f(1e-4, 0.0));
#endif
    if (q < 4u) { let an = (f32(q) + c.x) * PI / 4.0 - PI * 0.5; let rn = dir * cos(an) + vec2f(-dir.y, dir.x) * -sin(an); nn = vec3f(rn.x, 0.0, rn.y); let yy = mix(y0, y1 - r * 0.35, c.y); put(&o, vec3f(ctr.x + rn.x * r, O.y + yy, ctr.z + rn.y * r)); o.uv = vec2f(an * r, yy); }
    else { let k = v.vi - 24u; let tri = k / 3u; let m = k % 3u; let id = select(select(tri + 2u, tri + 1u, m == 1u), 0u, m == 0u); let an = f32(id) * PI / 3.0; let rn = vec2f(cos(an), -sin(an)); nn = normalize(vec3f(rn.x * 0.5, 1.0, rn.y * 0.5)); put(&o, vec3f(ctr.x + rn.x * r, O.y + y1 - r * 0.35, ctr.z + rn.y * r)); o.uv = rn * r; } o.n = nn; o.w = vec4u(bid(v.w.x), fl, word, 0u); o.g = vec4f(len, y0, y1, 0.0); return o; }
  else { let yv = y0 + 0.17; if (q == 0u) { s = c.x * len; d = mix(d1, d0, c.y); y = mix(yv, y1, c.y); nn = normalize(N * (y1 - yv) + vec3f(0.0, d1 - d0, 0.0)); o.uv = vec2f(s, d); } else if (q == 1u) { s = c.x * len; d = d1; y = mix(y0, yv, c.y); o.uv = vec2f(s, y); } else if (q < 4u) { let l = q == 2u; s = select(len, 0.0, l); nn = select(U, -U, l); d = mix(d0, d1, c.x); y = mix(yv, mix(y1, yv, c.x), c.y); o.uv = vec2f(d, y); } else { return none(); } }
  put(&o, A + U * s + N * d + vec3f(0.0, y, 0.0)); o.n = nn; o.w = vec4u(bid(v.w.x), fl, word, u32(part)); o.g = vec4f(len, y0, y1, part); return o; }
struct TIn { @location(0) xy: vec2i, @location(1) zb: vec2u, @location(2) n: vec4f, @location(3) w: u32 }
@vertex fn vsTri(v: TIn) -> COut { let id = v.zb.y | (u32(round(max(v.n.w, 0.0) * 127.0)) << 16u); let b = B[id]; if (off(b)) { return none(); } var z = f32(v.zb.x); if (z > 32767.5) { z -= 65536.0; } let p = vec3f(f32(v.xy.x), f32(v.xy.y), z) * 0.01; if (p.y > keepY(b) - 0.05) { return none(); } var o: COut; put(&o, origin(b) + p); o.n = v.n.xyz; o.uv = p.xz; o.w = vec4u(id, 0u, v.w, 0u); o.g = vec4f(0.0, p.y, 0.0, 0.0); return o; }

#if !SHADOW
fn vo(i: COut, n: vec3f, uv: vec2f, word: u32, ao: f32, sky: f32) -> VOut { var o: VOut; o.pos = i.pos; o.rel = i.rel; o.n = n; o.uv = uv; o.col = vec4f(tintW(word), ao); o.light = vec4f(0.0, 0.0, 1.0, sky); o.cur = i.cur; o.prev = i.prev; o.lpos = i.rel; o.mat = PT[word >> 24u]; o.inst = PT[128]; return o; }
fn fadeOut(i: COut, b: Bld) { let nf = f32(b.state & 255u) / 255.0; if (nf > 0.0 && ign(i.pos.xy) <= nf) { discard; } }
const WHITE = 0xffffffu;
/** colour of the garage doors of a building: 5:6:5 in the outer bytes of misc */ fn garCol(b: Bld) -> u32 { let c = (b.misc & 255u) | ((b.misc >> 16u) & 0xff00u); return ((c & 31u) * 255u / 31u) | ((((c >> 5u) & 63u) * 255u / 63u) << 8u) | (((c >> 11u) * 255u / 31u) << 16u); }
@fragment fn fsWall(i: COut) -> GOut {
  let b = B[i.w.x]; fadeOut(i, b); let s = i.uv.x; let y = i.uv.y; let ps = max(fwidth(s), 1e-4); let py = max(fwidth(y), 1e-4); let px = max(ps, py); let n = normalize(i.n); let v = normalize(i.rel); let ex = i.w.z; let L0 = ex & 255u; let L1 = (ex >> 8u) & 255u; let wi = (ex >> 16u) & 1023u; let cls = (ex >> 26u) & 3u; let T = vec3f(n.z, 0.0, -n.x); let noise = ign(i.pos.xy + 7.0); let outer = i.g.w < 0.5; let seed = f32(b.seed & 65535u) / 65535.0; let wear = f32((b.info >> 24u) & 15u) / 15.0;
  var k = 0u; var yl = y; var h = b.gh; if (y >= b.gh) { let q = (y - b.gh) / b.fh; let f = floor(q); k = 1u + u32(f); yl = (q - f) * b.fh; h = b.fh; } let span = L1 - L0; let above = !outer || y >= i.g.y - 0.001; k = clamp(k, L0, L1); let r = k - L0; var word = i.w.y; if (span > 0u) { var idx = 1u; if (r == 0u) { idx = 0u; } else if (r == span) { idx = min(span, 3u); } else if (span > 2u && r > 1u) { idx = 2u; } word = PT[PB + word + idx]; } let at = PB + (word & 0x3fffffu) * 4u + 1u; let cnt = i32((word >> 22u) & 127u);
  var slot = word >> 29u; var hit = -1; var dSill = 9.0; var ao = 1.0; var relief = 0.0; let far = !above && cnt > 0 && smoothstep(0.7, 1.7, px) > noise;
  if (!above && !far) { for (var j = cnt - 1; j >= 0; j--) { let w0 = PT[at + u32(j) * 2u]; let w1 = PT[at + u32(j) * 2u + 1u]; let s0 = f32(w0 & 0xffffu) * 0.01; let s1 = f32(w0 >> 16u) * 0.01; if (s < s0 - ps || s > s1 + ps) { continue; } let a0 = f32(w1 & 255u) * 0.025; let a1 = f32((w1 >> 8u) & 255u) * 0.025; let kd = (w1 >> 16u) & 31u;
      if (kd == 18u) { let pr = f32((w1 >> 25u) & 3u); if (s < s0 || s >= s1) { continue; } if (yl >= a0 && yl < a1) { slot = (w1 >> 21u) & 15u; relief = pr; break; } if (pr > 0.0 && yl < a0) { ao *= 1.0 - 0.45 * smoothstep(0.16, 0.0, a0 - yl); } }
      else { if (yl > a0 - py && yl < a1 + py) { if (hit < 0) { let c = clamp(min(min(s - s0, s1 - s) / ps, min(yl - a0, a1 - yl) / py) + 0.5, 0.0, 1.0); if (c > noise) { hit = j; } } } else if (yl <= a0 && kd < 9u) { dSill = min(dSill, a0 - yl); } } } }
  var fin = b.frame; if (slot < 5u) { fin = b.fin[slot]; } else { fin = (b.frame & 0xffffffu) | (${S_TIMBER}u << 24u); } var mode = 0u; var nn = n; var q = vec2f(0.0); var W = 1.0; var H = 1.0; var kind = 0u; var px0 = 1.0; var y0 = 0.0; var oh = 0u; var side = false; var shop = 0u; var sty = 0u; let off = f32(i.w.w) * 0.01; var uvm = vec2f(s + off + f32(wi) * 3.7, -y); let vt = vec3f(dot(v, T), v.y, max(dot(v, -n), 0.05));
  let blind = slot == 4u && cls == 3u && outer && i.g.x > 1.2; var tone = 1.0;
  if (blind && !above) { let pm = b.fin[4] >> 24u; if (pm == ${S_PAND}u || pm == ${S_BLOCK}u) { /* same bays as blind() in compose.ts */ let L = i.g.x; let bw = (L - 0.3) / max(1.0, ceil((L - 0.3) / 4.6)); let xc = abs(fract((s - 0.15) / bw + 0.5) - 0.5) * bw; if (max(lineCov(xc, 0.15, ps), lineCov(h - yl, 0.32, py)) > noise) { fin = ${RAWFIN}u; } } else { tone = 0.94 + 0.12 * f32(whash(b.seed, k, 812u) & 255u) / 255.0; } }
  if (hit >= 0) { let w0 = PT[at + u32(hit) * 2u]; let w1 = PT[at + u32(hit) * 2u + 1u]; let s0 = f32(w0 & 0xffffu) * 0.01; W = f32(w0 >> 16u) * 0.01 - s0; y0 = f32(w1 & 255u) * 0.025; H = f32((w1 >> 8u) & 255u) * 0.025 - y0; kind = (w1 >> 16u) & 31u; let isShop = kind >= 7u && kind <= 9u; let nx = max(1.0, f32((w1 >> 21u) & 15u)); let ny = select(max(1.0, f32((w1 >> 25u) & 3u)), 1.0, isShop); px0 = nx; let aux = w1 >> 27u; if (isShop) { shop = aux & 15u; sty = ((w1 >> 25u) & 3u) | ((aux >> 4u) << 2u); } q = vec2f(s - s0, yl - y0); oh = whash(b.seed, k * 97u + wi, u32(round((s0 + off + W * 0.5) * 10.0)));
    var D = f32(b.frame >> 24u) * 0.01; if (kind == 2u) { D = 0.03; } if (kind == 15u) { D = 1.2; } let q2 = q + vt.xy / vt.z * D;
    if (q2.x < 0.0 || q2.x > W || q2.y < 0.0 || q2.y > H) { side = true; let tx = select(-q.x / min(vt.x, -1e-4), (W - q.x) / max(vt.x, 1e-4), vt.x > 0.0); let ty = select(-q.y / min(vt.y, -1e-4), (H - q.y) / max(vt.y, 1e-4), vt.y > 0.0); if (tx < ty) { nn = -T * sign(vt.x); } else { nn = vec3f(0.0, -sign(vt.y), 0.0); } ao *= 0.72; }
    else { q = q2; let closed = !shopOpen(b, shop);
      if (kind <= 8u || kind == 14u || kind == 20u) { let cw = W / nx; let dx = abs(fract(q.x / cw + 0.5) - 0.5) * cw; let ch = H / ny; let dy = abs(fract(q.y / ch + 0.5) - 0.5) * ch; let bx = min(q.x, W - q.x); let by = min(q.y, H - q.y); var hb = 0.055; var hm = 0.032; if (kind == 2u) { hb = 0.03; hm = 0.03; } if (kind == 3u || kind == 20u) { hm = 0.022; } var cv = max(max(lineCov(bx, hb, ps), lineCov(by, hb, py)), max(lineCov(dx, hm, ps), lineCov(dy, hm, py)));
        if (kind == 2u && q.y < 0.62) { cv = max(cv, 0.0); if (q.y < 0.60) { mode = 3u; } } if (aux == 1u && (b.glass & 0x2000000u) != 0u && kind != 2u && !isShop) { cv = max(cv, max(lineCov(abs(fract(q.x / 0.13) - 0.5) * 0.13, 0.007, ps), lineCov(abs(fract(q.y / 0.45) - 0.5) * 0.45, 0.008, py))); }
        if (cv > noise) { fin = (b.frame & 0xffffffu) | (${S_FRAME}u << 24u); mode = 0u; } else if (mode == 0u) { mode = 1u; } if (isShop && q.y + y0 > 2.225 && q.y + y0 < 2.275 && H + y0 > 2.75) { fin = (b.frame & 0xffffffu) | (${S_FRAME}u << 24u); mode = 0u; } if (isShop && closed && ((whash(b.seed, shop, 5u) >> 8u) & 3u) > 1u) { mode = 0u; fin = 0xb4b6b8u | (${S_ROLL}u << 24u); } }
      else if (kind == 9u) { if (closed) { fin = select(0xb4b6b8u, 0x8a8e90u, (oh & 4u) == 0u) | (${S_ROLL}u << 24u); } else { mode = 1u; kind = 7u; } } else if (kind == 10u) { fin = garCol(b) | (${S_GAR}u << 24u); } else if (kind == 11u) { fin = WHITE | (${S_GWOOD}u << 24u); } else if (kind == 12u) { fin = 0xd8e4f0u | (${S_DOOR}u << 24u); } else if (kind == 13u) { fin = (b.frame & 0xffffffu) | (${S_FRAME}u << 24u); } else { mode = 2u; } } }
  else if (far) { let share = f32(PT[at - 1u] & 255u) / 255.0; let cell = floor((s + off) / 3.1); oh = whash(b.seed, k * 97u + wi, u32(cell)); if (h8(oh, 20u) * 0.6 + noise * 0.4 < share * 1.05) { mode = 1u; kind = 0u; q = vec2f(0.9, 0.7); W = 1.8; H = 1.4; y0 = 0.9; } }
  var skyv = 1.0; let ya = y + 0.3; if (cls == 0u) { skyv = mix(0.70, 1.0, sat(ya / 15.0)); } else if (cls == 1u) { skyv = mix(0.62, 1.0, sat(ya / 13.0)); } else if (cls == 2u) { skyv = mix(0.30, 1.0, sat((ya - 2.0) / 11.0)); } if (i.g.w > 0.5) { skyv = 1.0; uvm = i.uv; }
  wallWear = grime(wear); var sf = evalMaterial(vo(i, nn, uvm, fin, ao, skyv), true, i.pos.xy); if ((fin >> 24u) == ${S_ROLL}u && mode == 0u) { zincSheet(&sf, tintW(fin) * tintW(fin), 0.0, 0.5); }
  if (mode == 1u) { let gt = tintW(b.glass); let dir = vec3f(vt.xy, dot(v, -n)); var rad: vec3f; var alb: vec3f; let S = sunLocal(n, T); if (kind >= 7u && kind <= 9u) { let R = shopRoom(vec2f(q.x, q.y + y0), W, y0 + H, dir, whash(b.seed, shop, 9u), sty, shopLight(b, shop), px, S); rad = R.rad; alb = R.alb; } else { let cls2 = select((b.info >> 20u) & 15u, (b.info >> 16u) & 15u, k > 0u); let R = room(q, W, H, y0, dir, oh, cls2, litAt(b, cls2, oh, k, dot(i.rel.xz + F.cam.xz, T.xz)), select(curtainOf(oh), 0.0, cls2 == 4u), px, S, select(px0, 1.0, kind == 2u)); rad = R.rad; alb = R.alb; if (kind == 4u) { alb = vec3f(0.22, 0.24, 0.24); rad = vec3f(lum(rad)) * 0.8 + F.interior.rgb * 0.05; } }
    glassSurface(&sf, n, T, v, q + vec2f(f32(oh & 255u)), rad, alb, oh, gt * gt, (b.glass & 0x8000000u) != 0u, px); sf.albedo += vec3f(0.030, 0.031, 0.032) * smoothstep(0.05, 0.5, px); }
  else if (mode == 2u) { sf.albedo *= 0.22; sf.ao *= 0.35; sf.sky *= 0.4; } else if (mode == 3u) { let gt = tintW(b.glass); sf.albedo = gt * gt * 0.22; sf.metal = 1.0; sf.rough = 0.08; sf.p1 = 0.0; }
  else if ((outer && hit < 0) || side) { let dTop = select(max(0.0, i.g.y + i.g.z - y), 9.0, L1 + 1u < (b.info & 255u)) * select(1.0, 0.35, blind); let j = select(0.0, smoothstep(0.014 + py, 0.004, abs(yl)) * (1.0 - smoothstep(0.02, 0.2, py)) * 0.35, k > 0u && !above); let w = weather(sf.albedo * ((1.0 - j) * tone), sf.rough, uvm.x, y, dTop, dSill, wear, seed, px); sf.albedo = w.alb; sf.rough = w.rough; if (relief > 0.0) { sf.albedo *= 1.03; } }
  if (i.g.w > 0.5) { sf.albedo = mix(sf.albedo, vec3f(0.40, 0.36, 0.30), 0.30 * wear); }
  return gout(sf, 0u, i.pos.xy, i.cur, i.prev); }
@fragment fn fsShape(i: COut, @builtin(front_facing) ff: bool) -> GOut {
  let b = B[i.w.x]; fadeOut(i, b); let fl = i.w.y; let kind = fl & 15u; var n = normalize(i.n); let v = normalize(i.rel); if (kind >= 6u && !ff) { n = -n; } let noise = ign(i.pos.xy + 3.0); let px = max(fwidth(i.uv.x), fwidth(i.uv.y)); let ps = fwidth(i.uv.x); let word = i.w.z; let part = i.w.w; var glassy = false; var ao = 1.0; var bars = kind == 2u; let y = i.uv.y; let wear = f32((b.info >> 24u) & 15u) / 15.0; let seed = f32(b.seed & 65535u) / 65535.0; var em = vec3f(0.0); var tint = word;
  if (kind == 6u && part >= 3u) { let rail = part - 3u; if (rail == 0u) { let edge = step(i.g.z - i.g.y - 0.26, y); if (edge < 0.5) { if (noise > 0.40) { discard; } glassy = true; } } else if (rail == 1u) { bars = true; } }
  if (bars) { let H = i.g.z - i.g.y; let yy = select(y, y - i.g.y, kind == 2u); let c = max(lineCov(abs(fract(i.uv.x / 0.12) - 0.5) * 0.12, 0.009, ps), max(step(yy, 0.05), step(H - 0.26 * f32(kind == 6u) - 0.05, yy))); if (c < noise) { discard; } }
  if (n.y < -0.5) { ao = 0.55; } let up = n.y > 0.6; let uv = select(vec2f(i.uv.x, -i.uv.y), i.uv, up || n.y < -0.6); let sky = select(mix(0.72, 1.0, sat((i.g.y + 1.0) / 14.0)), 1.0, up) * select(1.0, 0.45, n.y < -0.5);
  wallWear = grime(wear); var sf = evalMaterial(vo(i, n, uv, word, ao, sky), true, i.pos.xy);
  if (glassy) { sf.shade = SH_GLASS; sf.p1 = 1.0; sf.albedo = vec3f(0.03, 0.04, 0.038); sf.rough = 0.07; sf.metal = 0.0; sf.emissive = vec3f(0.0); }
  else if (kind == 4u) { let H = i.g.z - i.g.y; let t = (y - i.g.y) / max(H, 0.1); let h = i.w.w; let x = i.uv.x / max(H * 0.42, 0.05); let g = hash21(vec2f(floor(x), f32(h & 1023u))); let on = step(0.16, fract(x)) * step(fract(x), 0.62 + 0.3 * g) * step(0.27, t) * step(t, 0.72) * step(0.12, g) * step(0.35, i.uv.x) * step(i.uv.x, i.g.x - 0.35); let ink = select(vec3f(0.85, 0.82, 0.74), vec3f(0.06, 0.06, 0.07), lum(sf.albedo) > 0.35); let cov = mix(on, 0.45, smoothstep(0.05, 0.22, px)); sf.albedo = mix(sf.albedo, ink, cov * step(0.5, abs(n.x) + abs(n.z))); if (((fl >> 4u) & 1u) == 1u && !dark(b)) { sf.emissive = sf.albedo * 95.0 * F.misc.w * step(0.5, abs(n.x) + abs(n.z)); } }
  else if (kind == 6u && part == 7u) { let H = i.g.z - i.g.y; let cx = abs(fract(i.uv.x / 0.52) - 0.5) * 0.52; if (y > 1.0 && y < 2.2 && cx < 0.2) { sf.albedo *= 0.10; sf.rough = 0.12; } else if (cx > 0.235 || abs(y - 0.96) < 0.05) { sf.albedo *= 0.7; } }
  else if (kind == 0u || kind == 6u) { let w = weather(sf.albedo, sf.rough, i.uv.x + f32(fl) * 0.37, select(5.0, i.uv.y + 0.4, !up && i.g.y < 0.3), select(9.0, max(0.0, i.g.z - y), !up), 9.0, wear * 0.8, seed, px); sf.albedo = w.alb; sf.rough = w.rough; }
  return gout(sf, 0u, i.pos.xy, i.cur, i.prev); }
@fragment fn fsTri(i: COut) -> GOut { let b = B[i.w.x]; fadeOut(i, b); let n = normalize(i.n); let p = i.rel + F.cam.xyz; var uv = p.xz; if (length(n.xz) > 0.03) { let T = normalize(cross(vec3f(0.0, 1.0, 0.0), n)); let S = cross(n, T); uv = vec2f(dot(p, T), -dot(p, S)); } let wear = f32((b.info >> 24u) & 15u) / 15.0; wallWear = grime(wear); var sf = evalMaterial(vo(i, n, uv, i.w.z, select(0.6, 1.0, n.y > -0.2), 1.0), true, i.pos.xy);
  if (n.y > 0.9) { let sd = f32(b.seed & 1023u); let f1 = fbm(p.xz * 0.35 + sd); let f2 = vnoise(p.xz * 1.9 + sd); let pud = smoothstep(0.52, 0.64, f1); sf.albedo *= mix(1.10, 0.68, pud * (0.3 + 0.5 * wear)); sf.albedo = mix(sf.albedo, vec3f(0.44, 0.39, 0.32), 0.22 * smoothstep(0.4, 0.7, f2) * (0.4 + wear)); } else { let f1 = vnoise(uv * vec2f(0.6, 0.25)); sf.albedo = mix(sf.albedo, sf.albedo * vec3f(0.62, 0.58, 0.52), 0.5 * f1 * (0.08 + 1.2 * wallWear)); }
  return gout(sf, 0u, i.pos.xy, i.cur, i.prev); }
#endif
