import { LandmarkKit } from './kit';

/**
 * Palacio de Gobierno del Perú (Lima):
 * Grand French Neo-Baroque / Beaux-Arts presidential palace facing Plaza Mayor (+Z).
 * Features a formal wrought-iron perimeter fence & lantern piers enclosing the Patio de Honor,
 * pale limestone facade with rusticated base, colossal Corinthian pilasters, projecting central
 * pavilion with 3-arch portico, scrolled coat-of-arms pediment, steep dark slate French mansard
 * roofs with oeil-de-boeuf dormers, symmetrical wings & corner pavilions, and the Peruvian flag.
 */
export function buildPalace(kit: LandmarkKit, w: number, d: number, h: number): void {
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Authentic Palacio de Gobierno palette
  const limestone = 0xe4dfd3;
  const limeShade = 0xd2cbc0;
  const rustBase = 0xc5beb1;
  const corniceWhite = 0xeeeae0;
  const patioPave = 0xcac5b9;
  const lawnGreen = 0x456b3a;
  const slateRoof = 0x3b444e;
  const ironDark = 0x1f2529;
  const glassBlue = 0x263947;
  const gold = 0xd8ad45;
  const lanternGlow = 0xffe4a8;

  // 1. Ceremonial Patio de Honor (forecourt along +Z) & Wrought-Iron Perimeter Fence
  const courtD = Math.min(d * 0.24, 8.2);
  const palaceFrontZ = hd - courtD;
  // Formal courtyard stone paving
  kit.box(0, 0, hd - courtD * 0.5, w, 0.22, courtD, patioPave, { noGroundAO: true });
  // Manicured symmetrical garden beds flanking the central ceremonial approach
  const pathW = Math.min(w * 0.22, 10.5);
  const bedW = Math.max(2, (w - pathW) * 0.38);
  for (const s of [-1, 1]) {
    const bx = s * (pathW * 0.5 + bedW * 0.5 + 1.2);
    kit.box(bx, 0.22, hd - courtD * 0.52, bedW, 0.16, courtD * 0.62, lawnGreen, { noGroundAO: true });
    // Low clipped boxwood accents
    kit.foliage(bx - bedW * 0.28, 0.36, hd - courtD * 0.52, 0.75, 0.55, 0.75, s > 0 ? 11 : 23, { count: 3 });
    kit.foliage(bx + bedW * 0.28, 0.36, hd - courtD * 0.52, 0.75, 0.55, 0.75, s > 0 ? 17 : 29, { count: 3 });
  }

  // Front wrought-iron fence with carved stone piers & warm globe lanterns right along +hd
  const fenceZ = hd - 0.32;
  const gateHalfW = pathW * 0.42;
  const fenceH = Math.min(2.65, h * 0.2);
  const plinthH = 0.68;
  for (const s of [-1, 1]) {
    const xInner = s * gateHalfW;
    const xOuter = s * hw;
    const segLen = Math.abs(xOuter - xInner);
    const segMid = (xInner + xOuter) * 0.5;
    // Stone fence curb
    kit.box(segMid, 0, fenceZ, segLen, plinthH, 0.52, rustBase);
    // Horizontal iron rails
    kit.box(segMid, plinthH + 0.14, fenceZ, segLen, 0.08, 0.12, ironDark, { bucket: 'gloss', noGroundAO: true });
    kit.box(segMid, fenceH - 0.18, fenceZ, segLen, 0.09, 0.12, ironDark, { bucket: 'gloss', noGroundAO: true });
    // Rhythmic vertical wrought-iron pickets with gold tips
    const pickets = Math.max(6, Math.round(segLen / 1.05));
    for (let i = 1; i < pickets; i++) {
      const px = xInner + (xOuter - xInner) * (i / pickets);
      kit.box(px, plinthH, fenceZ, 0.06, fenceH - plinthH, 0.06, ironDark, { bucket: 'gloss', noGroundAO: true });
      kit.box(px, fenceH, fenceZ, 0.09, 0.18, 0.09, gold, { bucket: 'gloss', taperX: 0.2, taperZ: 0.2, noGroundAO: true });
    }
    // Monumental stone gate pier & corner pier with warm globe lamps
    for (const px of [xInner, xOuter - s * 0.45, (xInner + xOuter) * 0.5]) {
      const isGate = px === xInner;
      const pw = isGate ? 1.05 : 0.78;
      const ph = isGate ? fenceH + 1.15 : fenceH + 0.55;
      kit.box(px, 0, fenceZ, pw, ph, pw, limestone, { botColor: rustBase });
      kit.box(px, ph, fenceZ, pw * 1.18, 0.24, pw * 1.18, corniceWhite, { noGroundAO: true });
      kit.cylinder(px, ph + 0.24, fenceZ, 0.12, 0.08, 0.42, 6, ironDark, { bucket: 'gloss', noGroundAO: true });
      kit.dome(px, ph + 0.62, fenceZ, isGate ? 0.34 : 0.24, isGate ? 0.58 : 0.42, 8, 4, lanternGlow, {
        bucket: 'glow',
        noGroundAO: true,
      });
    }
  }

  // 2. Main Palace Building Massing (U-shaped main block + projecting central & corner pavilions)
  const mainD = Math.max(6, d - courtD);
  const mainMidZ = -hd + mainD * 0.5;
  const baseH = h * 0.38; // Rusticated ground floor
  const pianoH = h * 0.52; // Piano nobile (tall ceremonial upper floor)
  const entabH = h * 0.1; // Cornice & entablature reaching y = h
  const roofY = h;
  const balH = Math.min(1.25, h * 0.09);

  // Main long palace body
  const bodyW = w * 0.98;
  kit.box(0, 0, mainMidZ, bodyW, baseH, mainD * 0.92, rustBase, { botColor: 0xaca598 });
  kit.box(0, baseH, mainMidZ, bodyW, pianoH, mainD * 0.92, limestone, { botColor: limeShade, noGroundAO: true });
  // Strong horizontal stringcourses & main cornice
  kit.box(0, baseH - 0.18, mainMidZ, bodyW + 0.55, 0.38, mainD * 0.92 + 0.55, corniceWhite, { noGroundAO: true });
  kit.box(0, roofY - entabH, mainMidZ, bodyW + 0.72, entabH, mainD * 0.92 + 0.72, corniceWhite, { noGroundAO: true });

  // End Corner Pavilions projecting slightly forward on ±X
  const endW = Math.min(w * 0.19, 10.2);
  const endProj = Math.min(1.8, courtD * 0.25);
  const endZ = mainMidZ + endProj * 0.5;
  const endD = mainD * 0.92 + endProj;
  const mansardH = Math.min(h * 0.24, 3.4);

  for (const s of [-1, 1]) {
    const ex = s * (hw - endW * 0.5);
    kit.box(ex, 0, endZ, endW, baseH, endD, rustBase, { botColor: 0xaaa294 });
    kit.box(ex, baseH, endZ, endW, pianoH, endD, limestone, { botColor: limeShade, noGroundAO: true });
    kit.box(ex, baseH - 0.18, endZ, endW + 0.45, 0.38, endD + 0.45, corniceWhite, { noGroundAO: true });
    kit.box(ex, roofY - entabH, endZ, endW + 0.68, entabH, endD + 0.68, corniceWhite, { noGroundAO: true });

    // French Mansard hip roof over each corner pavilion
    kit.box(ex, roofY, endZ, endW * 0.96, mansardH, endD * 0.94, slateRoof, {
      bucket: 'gloss',
      taperX: 0.68,
      taperZ: 0.72,
      noGroundAO: true,
    });
    // Gilded mansard crest rail
    kit.box(ex, roofY + mansardH, endZ, endW * 0.66, 0.22, endD * 0.68, gold, {
      bucket: 'gloss',
      noGroundAO: true,
    });
    // Front bull's-eye / arched dormer on mansard
    kit.box(ex, roofY + mansardH * 0.18, endZ + endD * 0.42, 1.5, mansardH * 0.58, 0.65, corniceWhite, {
      noGroundAO: true,
    });
    kit.box(ex, roofY + mansardH * 0.26, endZ + endD * 0.45, 0.85, mansardH * 0.4, 0.72, glassBlue, {
      bucket: 'gloss',
      noGroundAO: true,
    });

    // Paired pilasters & pedimented French windows on corner pavilion front
    const fz = endZ + endD * 0.5;
    for (const q of [-0.42, 0.42]) {
      kit.box(ex + q * endW, baseH, fz + 0.12, 0.56, pianoH, 0.34, corniceWhite, { noGroundAO: true });
    }
    kit.window(ex, baseH + pianoH * 0.16, fz, Math.min(2.3, endW * 0.34), pianoH * 0.62, '+z', {
      frameCol: corniceWhite,
      glassCol: glassBlue,
      pediment: true,
      balcony: true,
      ironCol: ironDark,
    });
    kit.archedPortal(ex, 0.22, fz, Math.min(2.2, endW * 0.32), baseH * 0.74, 0.36, 0.26, corniceWhite, glassBlue, {
      glass: true,
      mullionCol: corniceWhite,
      mullions: 2,
    });

    // Side facade windows along ±X
    const sBays = Math.max(3, Math.round(endD / 4.8));
    for (let i = 0; i < sBays; i++) {
      const sz = endZ - endD * 0.38 + endD * 0.76 * (i / Math.max(1, sBays - 1));
      kit.window(s * hw, baseH + pianoH * 0.18, sz, 1.45, pianoH * 0.58, s > 0 ? '+x' : '-x', {
        frameCol: corniceWhite,
        glassCol: glassBlue,
        pediment: true,
      });
      kit.window(s * hw, baseH * 0.2, sz, 1.35, baseH * 0.56, s > 0 ? '+x' : '-x', {
        frameCol: limestone,
        glassCol: glassBlue,
      });
    }
  }

  // 3. GRAND PROJECTING CENTRAL PAVILION (Cuerpo Central + Baroque Pediment + Steep Mansard + Flag)
  const cenW = Math.min(w * 0.3, 15.6);
  const cenProj = Math.min(2.9, courtD * 0.38);
  const cenFrontZ = palaceFrontZ + cenProj;
  const cenD = mainD * 0.92 + cenProj;
  const cenMidZ = cenFrontZ - cenD * 0.5;
  const cenTopY = roofY + Math.min(1.1, h * 0.08);
  const cenMansardH = Math.min(h * 0.34, 4.8);

  // Stepped limestone ceremonial entry stairs into the 3-arch portico
  kit.stairs(0, 0.22, 0.95, cenFrontZ + 1.4, cenFrontZ, cenW * 0.76, 4, corniceWhite, rustBase);

  // Central pavilion body
  kit.box(0, 0, cenMidZ, cenW, baseH, cenD, rustBase, { botColor: 0xa69e90 });
  kit.box(0, baseH, cenMidZ, cenW, cenTopY - baseH, cenD, limestone, { botColor: limeShade, noGroundAO: true });
  kit.box(0, baseH - 0.2, cenMidZ, cenW + 0.58, 0.42, cenD + 0.58, corniceWhite, { noGroundAO: true });
  kit.box(0, cenTopY - entabH, cenMidZ, cenW + 0.85, entabH * 1.15, cenD + 0.85, corniceWhite, { noGroundAO: true });

  // 3 monumental arched carriage/ceremonial portals at ground floor + 3 French balconies above
  for (let i = -1; i <= 1; i++) {
    const bx = i * (cenW * 0.28);
    const isMid = i === 0;
    kit.archedPortal(
      bx,
      0.95,
      cenFrontZ,
      isMid ? cenW * 0.2 : cenW * 0.16,
      baseH - 1.2,
      0.46,
      0.3,
      corniceWhite,
      isMid ? 0x2f2119 : glassBlue,
      {
        glass: !isMid,
        keystoneCol: corniceWhite,
        mullionCol: isMid ? gold : corniceWhite,
        mullions: 2,
      }
    );
    kit.window(bx, baseH + pianoH * 0.14, cenFrontZ + 0.04, isMid ? cenW * 0.18 : cenW * 0.14, pianoH * 0.66, '+z', {
      frameCol: corniceWhite,
      glassCol: glassBlue,
      pediment: true,
      balcony: true,
      ironCol: ironDark,
      glow: isMid,
    });
  }

  // 4 pairs of colossal fluted Corinthian columns framing the central pavilion bays
  const colPositions = [-0.46, -0.15, 0.15, 0.46];
  for (const f of colPositions) {
    const cx = f * cenW;
    kit.cylinder(cx, baseH + 0.22, cenFrontZ + 0.38, 0.34, 0.3, cenTopY - baseH - entabH - 0.3, 10, corniceWhite, {
      botColor: limestone,
      noGroundAO: true,
    });
    // Base plinth & ornate capital
    kit.box(cx, baseH + 0.16, cenFrontZ + 0.38, 0.84, 0.38, 0.84, corniceWhite, { noGroundAO: true });
    kit.box(cx, cenTopY - entabH - 0.36, cenFrontZ + 0.38, 0.88, 0.36, 0.88, corniceWhite, {
      taperX: 1.18,
      taperZ: 1.18,
      noGroundAO: true,
    });
  }

  // Ornate Neo-Baroque curved/triangular pediment + vertical Peruvian Coat of Arms medallion
  const pedH = Math.min(3.1, h * 0.22);
  kit.extrudeZ(
    [
      [-cenW * 0.46, cenTopY + 0.1],
      [cenW * 0.46, cenTopY + 0.1],
      [cenW * 0.32, cenTopY + pedH * 0.62],
      [0, cenTopY + pedH],
      [-cenW * 0.32, cenTopY + pedH * 0.62],
    ],
    cenFrontZ - 0.7,
    cenFrontZ + 0.46,
    corniceWhite,
    { noGroundAO: true }
  );
  kit.medallionZ(0, cenTopY + pedH * 0.44, cenFrontZ + 0.45, 0.88, 0.18, 12, gold, { bucket: 'gloss' });

  // Grand curved French mansard roof crown over central pavilion + Peruvian National Flag!
  kit.box(0, cenTopY, cenMidZ + cenD * 0.12, cenW * 0.94, cenMansardH, cenD * 0.68, slateRoof, {
    bucket: 'gloss',
    taperX: 0.66,
    taperZ: 0.64,
    noGroundAO: true,
  });
  kit.box(0, cenTopY + cenMansardH, cenMidZ + cenD * 0.12, cenW * 0.63, 0.32, cenD * 0.44, gold, {
    bucket: 'gloss',
    noGroundAO: true,
  });
  // Peruvian flag flying proudly from the center of the mansard roof deck
  kit.flag(0, cenTopY + cenMansardH + 0.28, cenMidZ + cenD * 0.12, Math.min(4.8, h * 0.34), 1);

  // 4. Symmetrical Recessed Wings (between Central Pavilion and End Pavilions)
  const wingStart = cenW * 0.5;
  const wingEnd = hw - endW;
  const wingW = wingEnd - wingStart;
  const wingFrontZ = palaceFrontZ;
  if (wingW > 1.8) {
    const bays = Math.max(2, Math.round(wingW / 3.4));
    for (const s of [-1, 1]) {
      // Rooftop balustrade along each wing
      kit.balustrade(
        s * wingStart,
        wingFrontZ - 0.25,
        s * wingEnd,
        wingFrontZ - 0.25,
        roofY,
        balH,
        corniceWhite,
        { spacing: 0.62, posts: 3 }
      );
      // Recessed pitched slate roof behind wing balustrade
      kit.box(s * (wingStart + wingW * 0.5), roofY, mainMidZ, wingW + 0.2, mansardH * 0.62, mainD * 0.72, slateRoof, {
        bucket: 'gloss',
        taperZ: 0.55,
        noGroundAO: true,
      });

      for (let i = 0; i < bays; i++) {
        const wx = s * (wingStart + wingW * ((i + 0.5) / bays));
        // Pilasters between bays
        if (i > 0) {
          const px = s * (wingStart + wingW * (i / bays));
          kit.box(px, baseH, wingFrontZ + 0.06, 0.44, pianoH, 0.26, corniceWhite, { noGroundAO: true });
        }
        // Upper piano nobile window with wrought-iron balcony & pediment
        kit.window(wx, baseH + pianoH * 0.16, wingFrontZ, Math.min(1.8, (wingW / bays) * 0.52), pianoH * 0.6, '+z', {
          frameCol: corniceWhite,
          glassCol: glassBlue,
          pediment: true,
          balcony: true,
          ironCol: ironDark,
        });
        // Ground-floor arched window
        kit.archedPortal(wx, 0.75, wingFrontZ, Math.min(1.65, (wingW / bays) * 0.48), baseH * 0.68, 0.32, 0.22, limestone, glassBlue, {
          glass: true,
          mullionCol: corniceWhite,
          mullions: 1,
        });
      }
    }
  }

  // 5. Rear Elevation (-Z) architectural finish so 360° views are complete
  const rearZ = -hd + (d - courtD) * 0.04;
  const rearBays = Math.max(5, Math.round(bodyW / 5.2));
  for (let i = 0; i < rearBays; i++) {
    const rx = -bodyW * 0.42 + bodyW * 0.84 * (i / Math.max(1, rearBays - 1));
    kit.window(rx, baseH + pianoH * 0.18, rearZ, 1.65, pianoH * 0.56, '-z', {
      frameCol: corniceWhite,
      glassCol: glassBlue,
      pediment: true,
    });
    kit.window(rx, baseH * 0.2, rearZ, 1.55, baseH * 0.54, '-z', {
      frameCol: limestone,
      glassCol: glassBlue,
    });
  }
}
