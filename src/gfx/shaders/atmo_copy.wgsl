@group(0) @binding(0) var i: texture_2d<f32>;
struct FSQ { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@fragment fn fs(q: FSQ) -> @location(0) vec4f { return textureLoad(i, vec2i(q.pos.xy), 0); }
