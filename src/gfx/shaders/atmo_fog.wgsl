// Look-up of the froxel volume tFog (haze, fog banks, drizzle mist with shadows and lamps): rgb in-scattered light (nits), a transmittance; slices in view depth z = FOGN * (FOGF/FOGN)^w.
// Without a volume (1×1 texture, tier low) the same haze is evaluated analytically.
const FOGN = 1.0; const FOGF = 5000.0;
fn fogSlice(z: f32) -> f32 { return log(max(z, FOGN) / FOGN) / log(FOGF / FOGN); }
fn fogZ(w: f32) -> f32 { return FOGN * pow(FOGF / FOGN, w); }
fn fogOn() -> bool { return textureDimensions(tFog).x > 1u; }
/** col (pre-exposed) of something at rel, on the screen at uv. jit = noise −0.5 … 0.5 of a slice */
fn fogApply(rel: vec3f, uv: vec2f, col: vec3f, jit: f32) -> vec3f { if (!fogOn()) { return air(rel, col); } let z = max(dot(rel, F.camF.xyz), 0.01); let d = length(rel); let d0 = FOGF * d / z; let c = airThin(rel / d, min(d, d0), airFar(rel, col, d0)); let f = textureSampleLevel(tFog, sLinC, vec3f(uv, fogSlice(z) + jit / f32(textureDimensions(tFog).z)), 0.0); return c * f.a + f.rgb * EX.cur; }
/** … of the sky, whose haze beyond the volume is in col already (airSkyFrom) */
fn fogApplySky(uv: vec2f, col: vec3f) -> vec3f { if (!fogOn()) { return col; } let f = textureSampleLevel(tFog, sLinC, vec3f(uv, 1.0), 0.0); return col * f.a + f.rgb * EX.cur; }
