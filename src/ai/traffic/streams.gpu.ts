// Draws the lamps of streams.ts: additive sprites, at least one and a half pixels wide, dimmed so that the light they send stays the same. Loaded only where there is a graphics card.
import { BU, buffer, device, registerShader, shader } from '../../gfx/gpu'; import { DEPTH, HDR } from '../../gfx/formats'; import type { Feature, Renderer } from '../../gfx/renderer'; import type { Streams } from './streams';
registerShader('traffic_streams.wgsl', /* wgsl */`
#include "frame.wgsl"
const Q = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
struct O { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f }
/** a: place, radius (m) · b: luminance in the middle (nits), smallest radius in pixels */
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> O {
  let rel = a.xyz - F.cam.xyz; let d = max(length(rel), 0.01); let q = Q[vi]; let px = F.camU.w * 2.0 * d * F.res.w; let s = max(a.w, px * b.w);
  // the road far away is drawn coarser than it is: the lamps come a little towards the eye so that it does not swallow them
  let p = rel * (1.0 - min(0.004, 6.0 / d)) + (F.camR.xyz * q.x + F.camU.xyz * q.y) * s;
  var o: O; o.pos = F.viewProj * vec4f(p, 1.0); o.uv = q; let k = a.w / s; o.col = b.rgb * (k * k * exp(-d * F.fog.x * 0.8)); return o; }
@fragment fn fs(i: O) -> @location(0) vec4f { let r = dot(i.uv, i.uv); if (r > 1.0) { discard; } return vec4f(i.col * ((1.0 - r) * exp(-r * 4.5) * EX.cur), 0.0); }
`);
export class StreamPass implements Feature {
  name = 'traffic-streams'; private B: GPUBuffer; private pipe: GPURenderPipeline | null = null; private asked = false;
  constructor(private S: Streams) { this.B = buffer(S.D.byteLength, BU.V, 'traffic-streams'); }
  private make(r: Renderer) { this.asked = true; const m = shader('traffic_streams.wgsl', {}), one: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one' }, v4 = [0, 1].map(k => ({ shaderLocation: k, offset: k * 16, format: 'float32x4' as GPUVertexFormat })); device.createRenderPipelineAsync({ label: 'traffic-streams', layout: device.createPipelineLayout({ bindGroupLayouts: [r.frameLayout] }), vertex: { module: m, entryPoint: 'vs', buffers: [{ arrayStride: 32, stepMode: 'instance', attributes: v4 }] }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: HDR, blend: { color: one, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: DEPTH, depthCompare: 'greater', depthWriteEnabled: false } }).then(q => { this.pipe = q; }).catch(e => console.error('[traffic] light streams', e)); }
  forward(r: Renderer, p: GPURenderPassEncoder) { const S = this.S; if (!S.n) return; if (!this.asked) this.make(r); if (!this.pipe) return; device.queue.writeBuffer(this.B, 0, S.D, 0, S.n * 8); p.setPipeline(this.pipe); p.setBindGroup(0, r.frameGroup); p.setVertexBuffer(0, this.B); p.draw(6, S.n); }
}
