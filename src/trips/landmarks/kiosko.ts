import { LandmarkKit } from './kit';

/**
 * Ornate La Punta / Peruvian Plaza Bandstand (Glorieta / Kiosko de Música):
 * Classic coastal Republican octagonal pavilion with raised granite-and-cream-plaster plinth,
 * grand stepped staircase facing +Z with warm globe newel lamps, tiled bandstand deck,
 * 8 slender Republican columns with delicate curved ironwork spandrel brackets & ornate
 * teal-iron/gold railings, scalloped timber valance eaves, flared bell-curved copper-patina
 * octagonal roof with standing-seam ribs, and a bright white cupola lantern + gilded spire finial.
 */
export function buildKiosko(kit: LandmarkKit, w: number, d: number, h: number): void {
  const rMax = Math.min(w, d) * 0.5;

  // Classic coastal La Punta Republican palette
  const graniteBase = 0x7b7e7d;
  const plinthCream = 0xede7da;
  const creamWhite = 0xf5f1e8;
  const creamShade = 0xded7c7;
  const tileSlate = 0x5c7178;
  const tileCream = 0xe9e2d2;
  const ironTeal = 0x264447;
  const trimTeal = 0x376668;
  const roofCopper = 0x45756f;
  const roofCopperDark = 0x2f5450;
  const ribSilver = 0xd6dbd7;
  const gold = 0xdfb448;
  const lampGlow = 0xffe6aa;

  // Octagonal footprint layout:
  // Rotate octagon by PI/8 so flat faces align cleanly with +Z (front stairs), -Z, +X, -X!
  const rot = Math.PI / 8;
  const cos225 = Math.cos(rot); // ~0.92388
  // Keep main octagonal body slightly inset so front staircase reaches +d/2 cleanly
  // while side plinth ledges span full width!
  const plinthH = Math.min(1.45, Math.max(0.85, h * 0.22));
  const stairRun = Math.min(rMax * 0.34, 1.9);
  // Compute octagonal circumradius so deck + steps stay neatly within w x d
  const octR = Math.min((w * 0.5) / cos225, (d * 0.5 - stairRun * 0.52) / cos225);
  const octCZ = -stairRun * 0.26; // Shift octagon slightly back so stairs project cleanly to +d/2
  const apothem = octR * cos225;

  // 1. Stepped Granite Curb & Raised Octagonal Coastal Cream Plinth
  kit.cylinder(0, 0, octCZ, octR * 1.04, octR * 1.03, 0.28, 8, graniteBase, {
    rotY: rot,
    flat: true,
  });
  kit.cylinder(0, 0.26, octCZ, octR * 0.99, octR * 0.98, plinthH - 0.36, 8, plinthCream, {
    botColor: creamShade,
    rotY: rot,
    flat: true,
  });
  // Molded cornice overhang at bandstand deck level
  kit.cylinder(0, plinthH - 0.14, octCZ, octR * 1.05, octR * 1.06, 0.18, 8, creamWhite, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });

  // Recessed decorative arched plinth panels on the 7 non-stair faces
  for (let i = 0; i < 8; i++) {
    const faceAngle = (i / 8) * Math.PI * 2; // 0=+X, PI/2=+Z, PI=-X, 3PI/2=-Z
    if (Math.abs(faceAngle - Math.PI * 0.5) < 0.15) continue; // Front +Z is staircase
    const fx = Math.cos(faceAngle) * (apothem * 0.985);
    const fz = octCZ + Math.sin(faceAngle) * (apothem * 0.985);
    const panelW = octR * 0.44;
    kit.box(fx, 0.36, fz, 0.14, plinthH - 0.58, panelW, trimTeal, {
      yaw: -faceAngle,
      noGroundAO: true,
    });
  }

  // Ornamental tiled octagonal bandstand floor (alternating cream & coastal slate-blue wedges)
  kit.cylinder(0, plinthH + 0.01, octCZ, octR * 0.92, octR * 0.92, 0.05, 8, tileCream, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  kit.cylinder(0, plinthH + 0.03, octCZ, octR * 0.56, octR * 0.56, 0.05, 8, tileSlate, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  kit.cylinder(0, plinthH + 0.05, octCZ, octR * 0.24, octR * 0.24, 0.05, 8, tileCream, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });

  // 2. Grand Entry Staircase Facing +Z with Curved Cream Cheek Walls & Warm Globe Newel Lamps
  const stairW = Math.min(octR * 0.68, w * 0.38);
  const stairBackZ = octCZ + apothem * 0.96;
  const stairFrontZ = Math.min(d * 0.5, stairBackZ + stairRun);
  kit.stairs(0, 0, plinthH, stairFrontZ, stairBackZ, stairW, 6, creamShade, creamWhite);

  // Flanking newel posts & warm glowing coastal globe lamps at foot of staircase (+Z)
  for (const s of [-1, 1]) {
    const nx = s * (stairW * 0.5 + 0.24);
    const nz = stairFrontZ - 0.24;
    kit.box(nx, 0, nz, 0.46, plinthH * 0.85, 0.46, creamWhite, { botColor: creamShade });
    kit.box(nx, plinthH * 0.85, nz, 0.54, 0.12, 0.54, creamWhite, { noGroundAO: true });
    kit.cylinder(nx, plinthH * 0.85 + 0.12, nz, 0.07, 0.05, 0.48, 6, ironTeal, { bucket: 'gloss', noGroundAO: true });
    kit.dome(nx, plinthH * 0.85 + 0.56, nz, 0.2, 0.34, 8, 4, lampGlow, { bucket: 'glow', noGroundAO: true });
  }

  // 3. 8 Slender Republican Columns, Ornate Wrought-Iron Railings & Arched Spandrel Fretwork
  const colR = octR * 0.89;
  const eaveY = h * 0.68;
  const colH = Math.max(2.0, eaveY - plinthH);
  const railH = Math.min(1.02, colH * 0.32);
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
    verts.push([Math.cos(a) * colR, octCZ + Math.sin(a) * colR]);
  }

  for (let i = 0; i < 8; i++) {
    const [vx, vz] = verts[i];
    const shaftR = Math.max(0.11, octR * 0.036);
    // Teal-iron cast base pedestal
    kit.box(vx, plinthH + 0.04, vz, shaftR * 3.4, railH * 0.52, shaftR * 3.4, creamWhite, { noGroundAO: true });
    kit.box(vx, plinthH + 0.04 + railH * 0.52, vz, shaftR * 3.8, 0.1, shaftR * 3.8, trimTeal, { noGroundAO: true });
    // Slender fluted white Republican column shaft
    kit.cylinder(vx, plinthH + railH * 0.52 + 0.1, vz, shaftR * 1.05, shaftR * 0.88, colH - railH * 0.52 - 0.36, 10, creamWhite, {
      botColor: creamShade,
      noGroundAO: true,
    });
    // Ornate coastal-teal & gold Corinthian/Republican capital
    kit.cylinder(vx, eaveY - 0.32, vz, shaftR * 0.95, shaftR * 1.65, 0.26, 8, trimTeal, { noGroundAO: true });
    kit.box(vx, eaveY - 0.08, vz, shaftR * 3.6, 0.12, shaftR * 3.6, creamWhite, { noGroundAO: true });
  }

  // Connect adjacent columns with ornate wrought-iron railings (skipping front stair bay) & spandrel arches
  for (let i = 0; i < 8; i++) {
    const [x0, z0] = verts[i];
    const [x1, z1] = verts[(i + 1) % 8];
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const span = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dz, dx);
    // Detect the front +Z stair opening (both vertices have z > octCZ and mx ≈ 0)
    const isFrontStair = Math.abs(mx) < 0.25 && mz > octCZ;

    if (!isFrontStair) {
      // Ornate dark teal-iron balustrade with central gilded medallion ring
      kit.box(mx, plinthH + 0.1, mz, span, 0.1, 0.12, ironTeal, { yaw, bucket: 'gloss', noGroundAO: true });
      kit.box(mx, plinthH + railH, mz, span, 0.09, 0.14, ironTeal, { yaw, bucket: 'gloss', noGroundAO: true });
      const pickets = Math.max(5, Math.round(span / 0.32));
      for (let p = 1; p < pickets; p++) {
        const t = p / pickets;
        kit.box(x0 + dx * t, plinthH + 0.16, z0 + dz * t, 0.045, railH - 0.18, 0.045, ironTeal, {
          yaw,
          bucket: 'gloss',
          noGroundAO: true,
        });
      }
      // Gilded diamond/ring ornament in center of each railing panel
      kit.box(mx, plinthH + railH * 0.42, mz, 0.28, 0.28, 0.08, gold, {
        yaw,
        bucket: 'gloss',
        noGroundAO: true,
      });
    }

    // Upper eaves fascia beam + decorative scalloped Republican valance & corner spandrel brackets
    const friezeH = Math.min(0.46, colH * 0.14);
    kit.box(mx, eaveY - friezeH * 0.35, mz, span + 0.22, friezeH, 0.24, creamWhite, {
      yaw,
      noGroundAO: true,
    });
    kit.box(mx, eaveY - friezeH * 0.35 - 0.08, mz, span + 0.24, 0.09, 0.28, trimTeal, {
      yaw,
      noGroundAO: true,
    });
    // Graceful corner spandrel brackets flaring upward into the frieze beam (hugging each column capital)
    for (const end of [0.14, 0.86]) {
      const bx = x0 + dx * end;
      const bz = z0 + dz * end;
      kit.box(bx, eaveY - friezeH * 1.18, bz, span * 0.12, friezeH * 0.82, 0.08, ironTeal, {
        yaw,
        bucket: 'gloss',
        taperX: 2.2,
        noGroundAO: true,
      });
    }
    // Delicate scalloped Republican valance drops along the white frieze
    const drops = Math.max(5, Math.round(span / 0.44));
    for (let k = 1; k < drops; k++) {
      const t = k / drops;
      kit.box(x0 + dx * t, eaveY - friezeH * 0.52, z0 + dz * t, 0.07, 0.13, 0.09, creamWhite, {
        yaw,
        taperX: 1.5,
        noGroundAO: true,
      });
    }
  }

  // Coffered cream interior ceiling & hanging warm pendant chandelier inside bandstand!
  kit.cylinder(0, eaveY + 0.04, octCZ, octR * 0.94, octR * 0.94, 0.14, 8, creamShade, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  kit.cylinder(0, eaveY - 0.55, octCZ, 0.04, 0.04, 0.62, 6, ironTeal, { bucket: 'gloss', noGroundAO: true });
  kit.dome(0, eaveY - 0.82, octCZ, 0.26, 0.34, 8, 4, lampGlow, { bucket: 'glow', noGroundAO: true });

  // 4. Flared Bell-Curved (Ogee) Octagonal Copper-Patina Roof with Crisp Standing-Seam Ribs
  const roofR = octR * 1.1;
  const roofH = Math.max(1.5, h - eaveY);
  // Overhanging cream cornice fascia
  kit.cylinder(0, eaveY + 0.12, octCZ, roofR * 1.02, roofR * 0.99, 0.18, 8, creamWhite, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  // Graceful flared pagoda/bell-curved octagonal roof profile
  kit.lathe(
    0,
    eaveY + 0.28,
    octCZ,
    [
      [roofR * 1.02, 0],
      [roofR * 0.84, roofH * 0.16],
      [roofR * 0.64, roofH * 0.38],
      [roofR * 0.48, roofH * 0.64],
      [roofR * 0.32, roofH * 0.88],
      [roofR * 0.24, roofH],
    ],
    8,
    roofCopper,
    { botColor: roofCopperDark, bucket: 'gloss', rotY: rot, flat: true, noGroundAO: true }
  );

  // Standing-seam silver/cream roof hip ribs running up the 8 octagon ridges
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
    const steps = 4;
    const pts: Array<[number, number]> = [
      [roofR * 1.02, 0],
      [roofR * 0.72, roofH * 0.28],
      [roofR * 0.48, roofH * 0.64],
      [roofR * 0.26, roofH * 0.96],
    ];
    for (let k = 0; k < steps - 1; k++) {
      const rMid = (pts[k][0] + pts[k + 1][0]) * 0.5;
      const yMid = eaveY + 0.28 + pts[k][1];
      const segH = pts[k + 1][1] - pts[k][1];
      kit.box(Math.cos(a) * rMid, yMid, octCZ + Math.sin(a) * rMid, 0.1, segH * 1.08, 0.1, ribSilver, {
        noGroundAO: true,
      });
    }
  }

  // 5. Airy Octagonal Cupola Lantern & Tall Gilded Spire Finial (rising gracefully above h!)
  const cupY0 = eaveY + 0.28 + roofH;
  const cupR = roofR * 0.26;
  const cupH = Math.min(1.25, h * 0.2);
  // Crisp white cupola base collar
  kit.cylinder(0, cupY0 - 0.05, octCZ, cupR * 1.12, cupR * 1.06, 0.22, 8, creamWhite, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  // Warm glowing inner lantern core surrounded by 8 slender white cupola posts
  kit.cylinder(0, cupY0 + 0.16, octCZ, cupR * 0.66, cupR * 0.66, cupH * 0.78, 8, lampGlow, {
    bucket: 'glow',
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
    kit.box(
      Math.cos(a) * cupR * 0.94,
      cupY0 + 0.16,
      octCZ + Math.sin(a) * cupR * 0.94,
      0.09,
      cupH * 0.82,
      0.09,
      creamWhite,
      { noGroundAO: true }
    );
  }
  // Mini curved copper cupola cap
  const capY = cupY0 + 0.16 + cupH * 0.82;
  const capH = cupH * 0.72;
  kit.cylinder(0, capY, octCZ, cupR * 1.15, cupR * 1.1, 0.12, 8, creamWhite, {
    rotY: rot,
    flat: true,
    noGroundAO: true,
  });
  kit.dome(0, capY + 0.1, octCZ, cupR * 1.08, capH, 8, 4, roofCopper, {
    botColor: roofCopperDark,
    bucket: 'gloss',
    rotY: rot,
    flat: true,
    pointed: 0.7,
    noGroundAO: true,
  });
  // Tall slender gilded weathervane finial & orb
  const finY = capY + 0.1 + capH;
  kit.dome(0, finY - 0.04, octCZ, 0.16, 0.28, 8, 4, gold, { bucket: 'gloss', noGroundAO: true });
  kit.cylinder(0, finY + 0.2, octCZ, 0.055, 0.012, Math.min(1.1, h * 0.18), 6, gold, {
    bucket: 'gloss',
    noGroundAO: true,
  });
}
