// moves the new samples into the dome, and builds its mips
struct DU { off: vec2f, alpha: f32, steps: f32 }
@group(0) @binding(0) var iN: texture_2d<f32>;
@group(0) @binding(1) var oD: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> D: DU;
@group(0) @binding(3) var<storage, read> blocks: array<u32>;
@compute @workgroup_size(8, 8) fn put(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_id) l: vec3u) { let b = blocks[w.x >> 2u]; let cell = (vec2u(b & 0xffffu, b >> 16u) * 2u + vec2u(w.x & 1u, (w.x >> 1u) & 1u)) * 8u + l.xy; textureStore(oD, cell * 2u + vec2u(D.off), textureLoad(iN, cell, 0)); }
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) g: vec3u) { let q = vec2i(g.xy) * 2; textureStore(oD, g.xy, (textureLoad(iN, q, 0) + textureLoad(iN, q + vec2i(1, 0), 0) + textureLoad(iN, q + vec2i(0, 1), 0) + textureLoad(iN, q + vec2i(1, 1), 0)) * 0.25); }
