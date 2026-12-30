// Look-up of the sky for reflections: clear sky + city glow + cloud dome. The includer declares `A: Atm` and `tDome`; needs frame, light group and atmo_air.wgsl.
fn domeUV(v: vec3f) -> vec2f { let e = asin(clamp(v.y, 0.0, 1.0)) / (PI * 0.5); return vec2f(fract(atan2(v.z, v.x) / TAU + 1.0), (sqrt(0.1225 + 2.6 * e) - 0.35) / 1.3); }
fn dome(v: vec3f, lod: f32) -> vec4f { let u = domeUV(v); let h = 0.5 * A.dome.w * exp2(lod); let c = textureSampleLevel(tDome, sLinR, vec2f(u.x, clamp(u.y, h, 1.0 - h)), lod); return vec4f(c.rgb * 100.0, c.a); }
fn skyRadiance(v: vec3f, lod: f32) -> vec3f { let d = dome(v, lod); return (skyClear(v) + cityGlow(v)) * d.a + d.rgb; }
