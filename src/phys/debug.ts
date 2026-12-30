// ?physdebug: what the physics sees. Wireframe of all collision near the camera (lines behind something are dim), contact points, joints, ropes, holes, wind fields,
// the numbers of stats() and what the middle of the screen points at. ?physdebug=dyn leaves the static world out, =all adds plants and sensors; &physr=60 sets the radius.
import type { Ctx } from '../core/types';
import { LAYER, PS } from '../core/types';
import { device, registerShader, shader, bgl, BindCache, buffer, BU, tex2D, viewOf } from '../gfx/gpu';
import type { Feature, Renderer } from '../gfx/renderer';
import type { Phys } from './service';

registerShader('phys_debug.wgsl', `#include "frame.wgsl"
@group(1) @binding(0) var tC: texture_2d<f32>;
@group(1) @binding(1) var tD: texture_depth_2d;
struct V { @builtin(position) pos: vec4f, @location(0) col: vec4f };
@vertex fn full(@builtin(vertex_index) i: u32) -> V { var o: V; o.pos = vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.5, 1.0); return o; }
@fragment fn copy(v: V) -> @location(0) vec4f { return textureLoad(tC, vec2i(v.pos.xy), 0); }
@vertex fn vs(@builtin(vertex_index) i: u32, @location(0) a: vec3f, @location(1) ca: vec4f, @location(2) b: vec3f) -> V {
  var o: V; var p = F.viewProjNJ * vec4f(a - F.cam.xyz, 1.0); var q = F.viewProjNJ * vec4f(b - F.cam.xyz, 1.0); let n = 0.06; o.col = ca;
  if (p.w < n && q.w < n) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); return o; } if (p.w < n) { p = mix(p, q, (n - p.w) / (q.w - p.w)); } else if (q.w < n) { q = mix(q, p, (n - q.w) / (p.w - q.w)); }
  let e = array<vec2f, 6>(vec2f(0, -1), vec2f(1, -1), vec2f(0, 1), vec2f(0, 1), vec2f(1, -1), vec2f(1, 1))[i]; let d = (q.xy / q.w - p.xy / p.w) * F.out.xy; let l = max(length(d), 1e-4); let s = vec2f(-d.y, d.x) / l * (F.out.y / 900.0) * 1.1 * F.out.zw;
  let c = select(p, q, e.x > 0.5); o.pos = vec4f(c.xy + s * e.y * c.w, c.zw); return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f { let uv = v.pos.xy * F.out.zw; let d = textureLoad(tD, vec2i(uv * F.res.xy), 0); let seen = v.pos.z >= d * 0.985; return vec4f(pow(v.col.rgb, vec3f(2.2)) * 0.9, select(0.13, 0.9, seen)); }`);

const CAP = 480000, SN = Object.fromEntries(Object.entries(PS).map(([k, v]) => [v, k])), LN: Record<number, string> = Object.fromEntries(Object.entries(LAYER).filter(([, v]) => (v & (v - 1)) === 0).map(([k, v]) => [v, k]));
const rgba = (r: number, g: number, b: number) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
export class PhysDebug implements Feature {
  name = 'physdebug'; radius = 45; mask: number = LAYER.all & ~LAYER.foliage & ~LAYER.sensor; on = true; private vb: GPUBuffer; private ptr = 0; private n = 0; private extra = new Float32Array(16384 * 4); private eu = new Uint32Array(this.extra.buffer); private en = 0; private evb: GPUBuffer; private rt: GPUTexture | null = null; private bind: BindCache; private pc: GPURenderPipeline; private pl: GPURenderPipeline; private hits: { p: number[]; n: number[]; j: number; t: number }[] = []; private box: HTMLElement | null = null; private off: () => void; private nodes = new Float32Array(200); private last = 0;
  constructor(private P: Phys, private ctx: Ctx, r: Renderer, mode = '') {
    this.set(mode); const R = +(ctx.params.get('physr') ?? 0); if (R > 0) this.radius = R; this.vb = buffer(CAP * 16, BU.V, 'physDebug'); this.evb = buffer(this.extra.byteLength, BU.V, 'physDebugX'); const l = bgl(['t', 'td'], 2, 'physDebug'); this.bind = new BindCache(l, 'physDebug'); const m = shader('phys_debug.wgsl'), layout = device.createPipelineLayout({ bindGroupLayouts: [r.frameLayout, l] }), blend: GPUBlendState = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
    this.pc = device.createRenderPipeline({ label: 'physDebugCopy', layout, vertex: { module: m, entryPoint: 'full' }, fragment: { module: m, entryPoint: 'copy', targets: [{ format: 'rgba16float' }] }, primitive: { topology: 'triangle-list' } });
    this.pl = device.createRenderPipeline({ label: 'physDebugLines', layout, vertex: { module: m, entryPoint: 'vs', buffers: [{ arrayStride: 32, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'unorm8x4' }, { shaderLocation: 2, offset: 16, format: 'float32x3' }] }] }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend }] }, primitive: { topology: 'triangle-list' } });
    this.off = P.onContact(c => { if (this.on) { this.hits.push({ p: c.point, n: c.normal, j: c.impulse, t: P.tick }); if (this.hits.length > 300) this.hits.shift(); } }, .5);
    if (typeof document !== 'undefined') { const e = this.box = document.createElement('pre'); e.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;padding:6px 9px;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#cfe8d5;background:rgba(8,12,14,.62);border-radius:4px;pointer-events:none;z-index:50;white-space:pre'; document.body.append(e); }
  }
  /** 'dyn' = without the static world, 'all' = with plants and sensors, 'off' */
  set(mode: string) { this.on = mode !== 'off'; this.mask = mode === 'all' ? LAYER.all : mode === 'dyn' ? LAYER.all & ~(LAYER.world | LAYER.glass | LAYER.foliage | LAYER.sensor) : LAYER.all & ~(LAYER.foliage | LAYER.sensor); if (this.box) this.box.style.display = this.on ? '' : 'none'; }
  resize(r: Renderer) { const o = this.rt; if (o) setTimeout(() => o.destroy(), 400); this.rt = tex2D(r.t.ow, r.t.oh, 'rgba16float', undefined, { label: 'physDebug' }); }
  private line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: number) { const o = this.en * 4, X = this.extra; if (o + 8 > X.length) return; X[o] = ax; X[o + 1] = ay; X[o + 2] = az; this.eu[o + 3] = c; X[o + 4] = bx; X[o + 5] = by; X[o + 6] = bz; this.eu[o + 7] = c; this.en += 2; }
  private collect(r: Renderer) {
    const P = this.P, c = r.view.pos; this.en = 0; if (!this.ptr) this.ptr = P.n.malloc(CAP * 16); this.n = P.n.debug(c[0], c[1], c[2], this.radius, this.mask, this.ptr, CAP); if (this.n) device.queue.writeBuffer(this.vb, 0, P.hv().buffer as ArrayBuffer, this.ptr, this.n * 16);
    for (let i = this.hits.length; i--;) { const h = this.hits[i], age = P.tick - h.t; if (age > 40 || age < 0) { this.hits.splice(i, 1); continue; } const s = .04, l = .08 + .12 * Math.log10(1 + h.j), k = Math.round(255 * Math.min(1, Math.log10(1 + h.j) / 4)), col = rgba(255, 230 - k * .8, 40), [x, y, z] = h.p, d = h.n; this.line(x - s, y, z, x + s, y, z, col); this.line(x, y - s, z, x, y + s, z, col); this.line(x, y, z - s, x, y, z + s, col); this.line(x, y, z, x + d[0] * l, y + d[1] * l, z + d[2] * l, col); this.line(x, y, z, x - d[0] * l, y - d[1] * l, z - d[2] * l, col); }
    for (const q of P.ropes) { if (this.nodes.length < q.n * 3) this.nodes = new Float32Array(q.n * 3); q.render(this.nodes); const N = this.nodes; for (let i = 0; i + 1 < q.n; i++) if (i + 1 !== q.cutAt) this.line(N[i * 3], N[i * 3 + 1], N[i * 3 + 2], N[i * 3 + 3], N[i * 3 + 4], N[i * 3 + 5], rgba(255, 120, 220)); }
    for (const w of P.chars) { const p = w.pos, n = w.groundNormal; if (w.grounded) this.line(p[0], p[1], p[2], p[0] + n[0] * .5, p[1] + n[1] * .5, p[2] + n[2] * .5, rgba(255, 255, 255)); if (w.wall) this.line(w.wall.point[0], w.wall.point[1], w.wall.point[2], w.wall.point[0] + w.wall.normal[0] * .5, w.wall.point[1] + w.wall.normal[1] * .5, w.wall.point[2] + w.wall.normal[2] * .5, rgba(255, 60, 60)); }
    if (this.en) device.queue.writeBuffer(this.evb, 0, this.extra.buffer as ArrayBuffer, 0, this.en * 16);
  }
  private text(r: Renderer) {
    if (!this.box || performance.now() - this.last < 150) return; this.last = performance.now(); const P = this.P, s: any = P.stats(), v = r.view, h = P.raycast(v.pos, v.fwd, 200, LAYER.all & ~LAYER.character & ~LAYER.sensor), e = h?.entity;
    this.box.textContent = `physics ${s.ms.toFixed(2)} ms (max ${s.max.toFixed(1)})  ${s.flavour}\nbodies ${s.bodies}  static ${s.static}  awake ${s.active}  kinematic ${s.kinematic}\njoints ${s.joints}  ropes ${s.ropes}  walkers ${s.chars}  ragdolls ${s.ragdolls}  sim cars ${s.vehicles}\ncontacts ${s.contacts}  holes ${s.ghosts}  fields ${s.fields}  cooking ${s.cooking}  shapes ${s.shapes}\nmemory ${(s.used / 1048576).toFixed(1)} of ${(s.heap / 1048576).toFixed(0)} MB  lines ${this.n >> 1}${this.n >= CAP - 2 ? ' (cut off)' : ''}` + (h ? `\n> ${h.dist.toFixed(2)} m  ${SN[h.surface] ?? h.surface}  sub ${h.sub}  ${LN[P.layerOf(h.body)] ?? '?'} ${P.motionOf(h.body)}${P.mass(h.body) < 1e9 ? ' ' + P.mass(h.body).toFixed(1) + ' kg' : ''}  #${h.body & 0x7fffff}${e ? '  ' + (e.kind ?? '') + ' ' + (e.name ?? '') : ''}` : '');
  }
  post(r: Renderer, enc: GPUCommandEncoder, src: GPUTexture): GPUTexture | void {
    if (!this.on || !this.rt || !this.P.n) return; this.collect(r); this.text(r); const p = enc.beginRenderPass({ label: 'physdebug', colorAttachments: [{ view: viewOf(this.rt), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); p.setBindGroup(0, r.frameGroup); p.setBindGroup(1, this.bind.get([src, r.t.depth])); p.setPipeline(this.pc); p.draw(3); p.setPipeline(this.pl);
    if (this.n) { p.setVertexBuffer(0, this.vb); p.draw(6, this.n >> 1); } if (this.en) { p.setVertexBuffer(0, this.evb); p.draw(6, this.en >> 1); } p.end(); return this.rt;
  }
  remove() { this.on = false; this.off(); this.box?.remove(); this.vb.destroy(); this.evb.destroy(); this.rt?.destroy(); const F = this.ctx.gfx.features, i = F.indexOf(this as any); if (i >= 0) F.splice(i, 1); if (this.ptr) this.P.n.free(this.ptr); this.ptr = 0; }
}
