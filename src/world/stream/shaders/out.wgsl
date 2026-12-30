// Helpers for geometry of the world area that does not run through the scene materials.
#include "gout.wgsl"
fn packW(alb: vec3f, ao: f32, n: vec3f, rough: f32, metal: f32, shade: u32, flags: u32, p1: f32, sky: f32, cur: vec3f, prev: vec3f, em: vec3f, frag: vec2f) -> GOut { return packG(clamp(alb, vec3f(0.0), vec3f(0.95)), ao, n, rough, metal, shade, flags, p1, sky, motion(cur, prev), em * EX.cur, frag); }
/** clip positions for motion vectors of something that stands still */
fn clipNow(rel: vec3f) -> vec3f { return (F.viewProjNJ * vec4f(rel, 1.0)).xyw; }
fn clipPrev(rel: vec3f) -> vec3f { return (F.prevViewProjNJ * vec4f(rel + F.camDelta.xyz, 1.0)).xyw; }
/** share of light that survives the haze between the camera and rel */
fn airThrough(rel: vec3f) -> vec3f { let d = max(length(rel), 1e-3); let k = F.fog.y; let y0 = max(F.cam.y, 0.0); let s = max(rel.y / d, -y0 / max(d, 1.0)); let b = F.fog.x * exp(-y0 * k); let x = s * d * k; let od = b * select((1.0 - exp(-x)) / (s * k), d * (1.0 - 0.5 * x), abs(x) < 0.02) + F.fog.z * d; return exp(-od * vec3f(0.91, 1.0, 1.13) - d * 1.2e-5 * vec3f(0.5, 1.0, 2.2)); }
