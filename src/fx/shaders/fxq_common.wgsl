// uniforms of the camera and lens passes (src/fx/post.ts writes them, same order)
struct QU {
  dof: vec4f,    // radius of blur = x * (z - D) / (z * (D - f)) in output pixels, focus distance D (0 = measured), focal length f (m), largest radius
  dof2: vec4f,   // strength 0..1, share of the blade polygon, cat's eye, near blur only 0/1
  mb: vec4f,     // share of the frame the shutter is open, largest half length (output px), tiles x, tiles y
  sun: vec4f,    // uv, on screen 0..1, radius of the disc (uv y)
  sunC: vec4f,   // colour of the light (1 = white of the display), star of a small aperture 0..1
  fx: vec4f,     // rush, hurt, low health, pulse 0..1
  fx2: vec4f,    // under water, wet lens, stunned, time
  hit: vec4f,    // screen direction of the last hit, time constant of the focus, 1 = jump
  g0: vec4f,     // look: black and white, saturation, contrast, lifted blacks
  g1: vec4f,     // weights of red green blue in black and white, glow around lights
  g2: vec4f,     // tint of the lights, ghosts of bright lamps
  g3: vec4f,     // tint of the shadows, strength of the look
}
struct Probe { focus: f32, sun: f32, want: f32, pad: f32 }
fn coc(z: f32, U: QU, D: f32) -> f32 { let c = U.dof.x * (z - D) / (max(z, 0.02) * max(D - U.dof.z, 0.02)); let r = clamp(c, -U.dof.w, U.dof.w) * U.dof2.x; return select(r, min(r, 0.0), U.dof2.w > 0.5); }
