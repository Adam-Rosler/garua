/** relative intensity of a street luminaire at cos(angle from its axis): thrown sideways so that the road is lit evenly from lamp to lamp (1/cos³ up to 45°, flat to 68°, sharp cut-off below the horizon). 1.7 = same lumens as the plain cone the lamps are defined with, plus the share a real lens sends along the road */
fn roadBeam(c: f32) -> f32 { return 1.7 * min(0.354 / max(c * c * c, 1e-3), 1.0) * smoothstep(0.15, 0.38, c); }
/** relative intensity of a dipped head lamp, 1 = just under the edge, straight ahead. w = direction from the lamp, d = where it points */
fn dipBeam(w: vec3f, d: vec3f) -> f32 {
  let f = dot(w.xz, d.xz); if (f <= 0.05) { return 0.0; }
  let a = atan2(w.z * d.x - w.x * d.z, f); /* + = to the right */ let e = atan2(w.y, length(w.xz)) - atan2(d.y, length(d.xz)); /* + = above the axis */
  let cut = clamp(a * 0.27, 0.0, 0.026) - 0.010; let low = max(cut - e, 0.0); let u = low / 0.030; let s = a / (0.17 + 1.3 * low); /* the light for the road right in front of the car is spread wide, and the housing ends it */
  return pow(1.0 + s * s, -0.9) * smoothstep(1.35, 1.0, abs(a)) * pow(1.0 + u * u, -0.8) * smoothstep(0.80, 0.35, low) * mix(0.014, 1.0, smoothstep(cut + 0.003, cut - 0.004, e));
}
/** how much of its intensity (candela) a spot sends along w: plain cone, street luminaire (64) or dipped beam (128) */
fn spotBeam(kind: u32, w: vec3f, d: vec3f, cosO: f32, cosI: f32) -> f32 {
  if ((kind & 128u) != 0u) { return dipBeam(w, d); }
  let c = dot(w, d); if ((kind & 64u) != 0u) { return roadBeam(c); }
  let k = smoothstep(cosO, cosI, c); return k * k;
}
