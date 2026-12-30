// Drop-in for passes that shade in the forward pipeline: haze(rel, col) and aerial(rel, uv, col). Include after lights.wgsl.
#include "atmo_air.wgsl"
/** analytic haze only (col pre-exposed) */
fn haze(rel: vec3f, col: vec3f) -> vec3f { return air(rel, col); }
#include "atmo_fog.wgsl"
/** haze + volumetric fog (froxels) at screen position uv */
fn aerial(rel: vec3f, uv: vec2f, col: vec3f) -> vec3f { return fogApply(rel, uv, col, 0.0); }
