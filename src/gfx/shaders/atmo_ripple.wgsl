// One 1/60 s step of the ripple field: wave equation with damping, sources from moving bodies, foam that spreads and dissolves. rgba = height (m), velocity (m/s), foam, age
struct RU { sx: i32, sz: i32, n: i32, clear: i32, x0: f32, z0: f32, cell: f32, dt: f32, e: array<vec4f, ${MAXE}> }
@group(0) @binding(0) var<uniform> U: RU;
@group(0) @binding(1) var iT: texture_2d<f32>;
@group(0) @binding(2) var oT: texture_storage_2d<rgba16float, write>;
const N = ${N};
fn at(q: vec2i) -> vec4f { if (U.clear > 0 || any(q < vec2i(0)) || any(q >= vec2i(N))) { return vec4f(0.0); } return textureLoad(iT, q, 0); }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy) + vec2i(U.sx, U.sz); let c = at(q); let a = at(q + vec2i(1, 0)); let b = at(q - vec2i(1, 0)); let d = at(q + vec2i(0, 1)); let e = at(q - vec2i(0, 1)); let k = at(q + vec2i(1, 1)); let l = at(q - vec2i(1, 1)); let m = at(q + vec2i(1, -1)); let n = at(q + vec2i(-1, 1));
  let lap = ((a.x + b.x + d.x + e.x) * 4.0 + (k.x + l.x + m.x + n.x) - 20.0 * c.x) / (6.0 * U.cell * U.cell); let C = 2.3;
  var v = c.y + lap * C * C * U.dt; let vl = (a.y + b.y + d.y + e.y) * 0.25; v = mix(v, vl, 0.03) * (1.0 - 0.55 * U.dt); var h = (c.x + v * U.dt) * (1.0 - 0.35 * U.dt);
  var foam = mix(c.z, (a.z + b.z + d.z + e.z) * 0.25, 0.05) * exp(-U.dt / 5.5);
  let p = vec2f(U.x0, U.z0) + (vec2f(g.xy) + 0.5) * U.cell;
  for (var i = 0; i < U.n; i++) { let s = U.e[i]; let o = p - s.xy; let r = max(s.z, U.cell * 0.8); let x = dot(o, o) / (r * r); if (x < 6.0) { let w = exp(-x * 1.5); v -= s.w * w * (1.0 - 0.6 * x) * 1.6; foam = min(1.0, foam + max(abs(s.w) - 0.12, 0.0) * w * 0.55); } }
  let edge = vec2f(min(g.xy, vec2u(N - 1) - g.xy)); let f = smoothstep(0.0, 24.0, min(edge.x, edge.y)); h *= mix(0.94, 1.0, f); v *= mix(0.94, 1.0, f);
  textureStore(oT, g.xy, vec4f(clamp(h, -0.6, 0.6), clamp(v, -4.0, 4.0), foam, 0.0));
}
