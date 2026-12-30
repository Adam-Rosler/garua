/** Where the north approach meets deck_24315546, the ground tile carries
 * a second kerb across the two lanes. Its top is under 2 cm wide, but
 * the vertical faces stand 15 cm above the asphalt. Level this strip before
 * building the render, collision and walk meshes from the same vertices. */
export function levelVillenaJoint(x: Float32Array, y: Float32Array, z: Float32Array) {
  // Coordinates in tile (-7, 4), starting at world (-775.293, 630.160).
  // Stop short of the longitudinal kerbs on either side of the carriageway.
  for (let i = 0; i < y.length; i++) {
    if (y[i] < 71.548 || y[i] > 71.56) continue;
    const dx = x[i] - 120.707, dz = z[i] - 118.160;
    const across = dx * .84 - dz * .543, along = dx * .543 + dz * .84;
    if (across < -.01 || across > 4.41 || Math.abs(along) > .02) continue;
    // Leave a few millimetres between the cap and its base at 71.40 m so
    // the side triangles retain area. The paint keeps its original offset.
    y[i] -= .145;
  }
}
