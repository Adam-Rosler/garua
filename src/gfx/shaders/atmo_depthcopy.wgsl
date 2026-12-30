struct FSQ { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@group(0) @binding(0) var tD: texture_depth_2d;
@fragment fn fs(i: FSQ) -> @location(0) f32 { return textureLoad(tD, vec2i(i.pos.xy), 0); }
