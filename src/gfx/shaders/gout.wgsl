// G-buffer encoding. Every pass that writes the G-buffer uses packG(), every pass that reads it uses the decode helpers.
struct GOut {
  @location(0) albedo: vec4f, // rgb linear albedo (srgb target), a = ambient occlusion
  @location(1) nrm: vec4f,    // octahedral normal (dithered 10 bit), roughness
  @location(2) misc: vec4f,   // metalness, shading model << 4 | flags, p1 (clearcoat / translucency), sky visibility
  @location(3) vel: vec2f,    // uv motion: current - previous
  @location(4) hdr: vec4f     // pre-exposed emission + baked indoor light, a = share that is emission (occlusion between things on screen darkens only the rest)
}
/** flag bits: 1 moving object (person, car, prop), 2 thin (wires, railings, leaves): temporal filters treat them differently */
const GF_MOVING = 1u; const GF_THIN = 2u;
fn packShade(shade: u32, flags: u32) -> f32 { return f32((shade << 4u) | flags) / 255.0; }
fn unpackShade(m: f32) -> u32 { return u32(m * 255.0 + 0.5) >> 4u; }
/** passes that write (shade + 0.5) / 16 without flags are fine too: they end up with a low half byte of 7 or 8 */
fn unpackFlags(m: f32) -> u32 { let f = u32(m * 255.0 + 0.5) & 15u; return select(f, 0u, f == 7u || f == 8u); }
/** hdr = nits x EX.cur. frag = pixel position (dither) */
fn packG(albedo: vec3f, ao: f32, n: vec3f, rough: f32, metal: f32, shade: u32, flags: u32, p1: f32, sky: f32, vel: vec2f, hdr: vec3f, frag: vec2f) -> GOut {
  var o: GOut;
  o.albedo = vec4f(albedo, ao);
  o.nrm = vec4f(octEnc(n) + (ignS(frag) - 0.5) / 1023.0, rough, 0.0);
  o.misc = vec4f(metal, packShade(shade, flags), p1, sky);
  o.vel = vel;
  o.hdr = vec4f(hdr, 1.0);
  return o;
}
/** motion vector from two clip-space positions given as (x, y, w) */
fn motion(cur: vec3f, prev: vec3f) -> vec2f { return (cur.xy / cur.z - prev.xy / prev.z) * vec2f(0.5, -0.5); }
