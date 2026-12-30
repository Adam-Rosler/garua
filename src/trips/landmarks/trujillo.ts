import { LandmarkKit } from './kit';

/**
 * Catedral de Trujillo (Plaza de Armas de Trujillo):
 * Iconic vibrant golden-mustard / ochre-yellow colonial Baroque & Rococo cathedral
 * articulated with crisp ivory-cream pilasters, cornices, entablatures, and window frames.
 * Features a raised stone atrium & steps facing +Z, three recessed carved wooden portals,
 * a central stepped Baroque scrolled gable crowned by the Risen Christ statue silhouette,
 * twin earthquake-resilient belfry towers with bronze bells & ribbed golden-ochre/white domes,
 * and a vaulted basilica nave with rear crossing cupola.
 */
export function buildTrujillo(kit: LandmarkKit, w: number, d: number, h: number): void {
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Unmistakable Trujillo Cathedral golden-yellow & crisp cream-white palette
  const yellowWall = 0xe3a92b;
  const yellowBot = 0xc5891d;
  const yellowDeep = 0xb57b17;
  const creamTrim = 0xf4efe3;
  const creamShade = 0xe2dac9;
  const plinthStone = 0xc8c0ae;
  const mahogany = 0x452617;
  const mahoganyTrim = 0x6b3e24;
  const bellBronze = 0x997942;
  const domeGold = 0xd99e26;
  const roofTerracotta = 0xb66c49;
  const glassDark = 0x26323c;
  const warmGlass = 0xdba750;
  const gold = 0xe2b746;

  // 1. Elevated colonial atrium plinth & wide front steps facing Plaza de Armas (+Z)
  const plinthH = Math.min(1.5, h * 0.1);
  const stepRun = Math.min(d * 0.12, 4.2);
  const facadeZ = hd - stepRun;

  kit.box(0, 0, -stepRun * 0.5, w, plinthH, d - stepRun, plinthStone, { botColor: 0xa29a89 });
  kit.stairs(0, 0, plinthH, hd, facadeZ, w * 0.62, 6, creamShade, creamTrim);
  // Low yellow-and-white colonial atrium parapet wall with piers on front corners
  const wallGap = w * 0.34;
  for (const s of [-1, 1]) {
    const segStart = s * wallGap;
    const segEnd = s * hw;
    const segLen = Math.abs(segEnd - segStart);
    const segMid = (segStart + segEnd) * 0.5;
    kit.box(segMid, 0, hd - 0.38, segLen, plinthH + 0.72, 0.56, yellowWall, { botColor: yellowBot });
    kit.box(segMid, plinthH + 0.72, hd - 0.38, segLen + 0.08, 0.18, 0.68, creamTrim, { noGroundAO: true });
    // Corner bollard pier
    kit.box(s * (hw - 0.42), 0, hd - 0.42, 0.84, plinthH + 1.15, 0.84, creamTrim);
    kit.dome(s * (hw - 0.42), plinthH + 1.15, hd - 0.42, 0.32, 0.45, 6, 3, creamTrim, { noGroundAO: true });
  }

  // 2. Twin Colonial Bell Tower dimensions & Basilica Nave Body
  const towerW = Math.min(w * 0.275, 8.8);
  const towerD = Math.min(d * 0.19, towerW * 1.02);
  const towerCX = hw - towerW * 0.5;
  const towerCZ = facadeZ - towerD * 0.5;
  const centerW = Math.max(w * 0.42, w - towerW * 2);

  const naveBackZ = -hd + d * 0.03;
  const naveFrontZ = facadeZ - towerD * 0.24;
  const naveD = Math.max(4, naveFrontZ - naveBackZ);
  const naveMidZ = (naveFrontZ + naveBackZ) * 0.5;
  const aisleH = h * 0.74;
  const naveW = centerW * 0.98;
  const naveH = h * 0.96;

  // Yellow plaster side aisles with white entablature cornice
  kit.box(0, plinthH, naveMidZ, w * 0.98, aisleH - plinthH, naveD, yellowWall, { botColor: yellowBot });
  kit.box(0, aisleH - 0.2, naveMidZ, w, 0.42, naveD + 0.34, creamTrim, { noGroundAO: true });
  // Higher central nave + cream vaulted roof
  kit.box(0, aisleH, naveMidZ, naveW, naveH - aisleH, naveD * 0.94, yellowWall, {
    botColor: yellowDeep,
    noGroundAO: true,
  });
  kit.box(0, naveH - 0.15, naveMidZ, naveW + 0.5, 0.36, naveD * 0.95, creamTrim, { noGroundAO: true });
  // Vaulted colonial terracotta/cream roof ridge
  kit.box(0, naveH + 0.18, naveMidZ, naveW * 0.94, Math.min(1.85, h * 0.12), naveD * 0.93, roofTerracotta, {
    taperX: 0.36,
    taperZ: 0.96,
    noGroundAO: true,
  });

  // White flank pilasters & colonial arched windows along ±X
  const sideBays = Math.max(4, Math.round(naveD / 5.8));
  for (const s of [-1, 1]) {
    for (let i = 0; i <= sideBays; i++) {
      const bz = naveFrontZ - towerD * 0.85 - (naveD - towerD * 1.1) * (i / sideBays);
      if (bz < naveBackZ + 0.6) continue;
      kit.box(s * (hw - 0.1), plinthH, bz, 0.58, aisleH - plinthH, 0.68, creamTrim, { botColor: creamShade });
      if (i < sideBays) {
        const wz = bz - (naveD - towerD * 1.1) / (sideBays * 2);
        kit.window(s * (hw * 0.99), plinthH + (aisleH - plinthH) * 0.46, wz, 1.25, (aisleH - plinthH) * 0.34, s > 0 ? '+x' : '-x', {
          frameCol: creamTrim,
          glassCol: glassDark,
          pediment: true,
        });
        kit.window(s * (naveW * 0.5), aisleH + (naveH - aisleH) * 0.22, wz, 1.35, (naveH - aisleH) * 0.48, s > 0 ? '+x' : '-x', {
          frameCol: creamTrim,
          glassCol: warmGlass,
          glow: true,
        });
      }
    }
  }

  // Rear transept crossing cupola dome (yellow drum, cream ribs, white lantern)
  const domeZ = naveBackZ + naveD * 0.3;
  const domeR = Math.min(naveW * 0.38, 4.4);
  const drumH = Math.min(2.6, h * 0.17);
  kit.cylinder(0, naveH - 0.3, domeZ, domeR, domeR, drumH, 12, yellowWall, { botColor: yellowBot, noGroundAO: true });
  kit.cylinder(0, naveH + drumH - 0.35, domeZ, domeR * 1.08, domeR * 1.08, 0.34, 12, creamTrim, { noGroundAO: true });
  kit.dome(0, naveH + drumH - 0.05, domeZ, domeR * 0.98, domeR * 0.86, 12, 6, domeGold, {
    botColor: yellowDeep,
    noGroundAO: true,
  });
  // White vertical dome ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    kit.box(0, naveH + drumH, domeZ, domeR * 2.02, domeR * 0.56, 0.16, creamTrim, {
      yaw: a,
      taperX: 0.35,
      noGroundAO: true,
    });
  }
  kit.cylinder(0, naveH + drumH + domeR * 0.78, domeZ, domeR * 0.25, domeR * 0.22, 1.3, 8, creamTrim, { noGroundAO: true });
  kit.dome(0, naveH + drumH + domeR * 0.78 + 1.25, domeZ, domeR * 0.3, 0.55, 8, 3, creamTrim, { noGroundAO: true });
  kit.cross(0, naveH + drumH + domeR * 0.78 + 1.75, domeZ, 1.1, gold);

  // 3. Vibrant Yellow-and-White Baroque Central Facade (+Z)
  const facH = h * 0.92;
  const midY = plinthH + (facH - plinthH) * 0.54;
  kit.box(0, plinthH, facadeZ - 0.9, centerW + 0.6, facH - plinthH, 1.8, yellowWall, { botColor: yellowBot });
  // Crisp white horizontal stringcourse & grand classical cornice across center
  kit.box(0, midY, facadeZ + 0.18, centerW + 0.7, 0.48, 0.64, creamTrim, { noGroundAO: true });
  kit.box(0, facH - 0.58, facadeZ + 0.22, centerW + 0.9, 0.66, 0.82, creamTrim, { noGroundAO: true });

  // Paired white classical pilasters framing the 3 facade bays
  const pilOffsets = [-0.46, -0.23, 0.23, 0.46];
  for (const f of pilOffsets) {
    const px = f * centerW;
    kit.box(px, plinthH, facadeZ + 0.12, 0.56, facH - plinthH - 0.4, 0.42, creamTrim, { botColor: creamShade });
    // White pilaster capital
    kit.box(px, midY - 0.24, facadeZ + 0.16, 0.76, 0.24, 0.54, creamTrim, { noGroundAO: true });
    kit.box(px, facH - 0.78, facadeZ + 0.16, 0.78, 0.26, 0.56, creamTrim, { noGroundAO: true });
  }

  // Grand central Baroque doorway with cream broken pediment & carved mahogany doors
  const doorW = Math.min(centerW * 0.28, 3.8);
  const doorH = (midY - plinthH) * 0.82;
  kit.archedPortal(0, plinthH, facadeZ, doorW, doorH, 0.48, 0.38, creamTrim, mahogany, {
    archSegs: 10,
    keystoneCol: creamTrim,
    mullionCol: mahoganyTrim,
    mullions: 2,
    pediment: 'broken',
    pedimentCol: creamTrim,
  });

  // Flanking arched side portals (in crisp white surrounds against yellow wall)
  for (const s of [-1, 1]) {
    const sx = s * centerW * 0.345;
    const sw = Math.min(centerW * 0.16, 2.3);
    kit.archedPortal(sx, plinthH, facadeZ, sw, doorH * 0.74, 0.38, 0.28, creamTrim, mahogany, {
      archSegs: 8,
      mullionCol: mahoganyTrim,
      mullions: 1,
      pediment: 'segment',
      pedimentCol: creamTrim,
    });
    // Upper arched niches/windows in cream frames
    kit.window(sx, midY + (facH - midY) * 0.24, facadeZ + 0.02, sw * 0.72, (facH - midY) * 0.46, '+z', {
      frameCol: creamTrim,
      glassCol: glassDark,
      pediment: true,
    });
  }

  // Upper central oval/arched choir window with glowing golden glass
  kit.archedPortal(0, midY + (facH - midY) * 0.16, facadeZ, doorW * 0.66, (facH - midY) * 0.56, 0.36, 0.32, creamTrim, warmGlass, {
    archSegs: 10,
    glow: true,
    pediment: 'segment',
    pedimentCol: creamTrim,
  });

  // Iconic Stepped & Volute-Scrolled Baroque Central Gable (Espadaña) + Risen Christ Statue!
  const gabW = centerW * 0.74;
  const gabH = Math.min(h * 0.34, 5.4);
  // Yellow scrolled pediment core
  kit.extrudeZ(
    [
      [-gabW * 0.5, facH],
      [gabW * 0.5, facH],
      [gabW * 0.44, facH + gabH * 0.28],
      [gabW * 0.28, facH + gabH * 0.46],
      [gabW * 0.24, facH + gabH * 0.78],
      [0, facH + gabH],
      [-gabW * 0.24, facH + gabH * 0.78],
      [-gabW * 0.28, facH + gabH * 0.46],
      [-gabW * 0.44, facH + gabH * 0.28],
    ],
    facadeZ - 0.68,
    facadeZ + 0.16,
    yellowWall,
    { noGroundAO: true }
  );
  // Crisp white Baroque framing trim & volute scroll bosses
  kit.extrudeZ(
    [
      [-gabW * 0.53, facH - 0.05],
      [gabW * 0.53, facH - 0.05],
      [gabW * 0.47, facH + gabH * 0.31],
      [gabW * 0.31, facH + gabH * 0.49],
      [gabW * 0.27, facH + gabH * 0.82],
      [0, facH + gabH + 0.24],
      [-gabW * 0.27, facH + gabH * 0.82],
      [-gabW * 0.31, facH + gabH * 0.49],
      [-gabW * 0.47, facH + gabH * 0.31],
    ],
    facadeZ - 0.5,
    facadeZ + 0.08,
    creamTrim,
    { noGroundAO: true }
  );
  // Decorative central relief cartouche facing +Z on gable
  kit.medallionZ(0, facH + gabH * 0.46, facadeZ + 0.15, 0.86, 0.12, 10, creamTrim);
  kit.medallionZ(0, facH + gabH * 0.46, facadeZ + 0.24, 0.56, 0.12, 10, gold, { bucket: 'gloss' });
  // Pedestal & statue silhouette of the Risen Christ + gilded cross atop the central gable
  const stY = facH + gabH + 0.18;
  kit.box(0, stY, facadeZ - 0.15, 0.92, 0.75, 0.72, creamTrim, { noGroundAO: true });
  kit.cylinder(0, stY + 0.72, facadeZ - 0.15, 0.3, 0.22, 1.55, 8, creamTrim, { noGroundAO: true });
  kit.dome(0, stY + 2.25, facadeZ - 0.15, 0.22, 0.36, 8, 4, creamTrim, { noGroundAO: true });
  kit.cross(0, stY + 1.85, facadeZ - 0.05, 1.4, gold);

  // 4. TWIN BAROQUE BELL TOWERS WITH RIBBED GOLDEN-OCHRE & CREAM DOMES
  const towerBaseTop = facH + 0.3;
  const belfryH = Math.min(h * 0.34, 5.4);
  const domeH = Math.min(h * 0.24, 3.8);

  for (const s of [-1, 1]) {
    const tx = s * towerCX;
    // Lower yellow tower body matching facade height
    kit.box(tx, plinthH, towerCZ, towerW, towerBaseTop - plinthH, towerD, yellowWall, { botColor: yellowBot });
    // Crisp white corner pilasters on all 4 tower corners
    for (const qx of [-1, 1]) {
      for (const qz of [-1, 1]) {
        kit.box(
          tx + qx * (towerW * 0.5 - 0.32),
          plinthH,
          towerCZ + qz * (towerD * 0.5 - 0.32),
          0.78,
          towerBaseTop - plinthH,
          0.78,
          creamTrim,
          { botColor: creamShade }
        );
      }
    }
    // White mid & top entablatures wrapping all 4 sides
    kit.box(tx, midY, towerCZ, towerW + 0.54, 0.48, towerD + 0.54, creamTrim, { noGroundAO: true });
    kit.box(tx, towerBaseTop - 0.55, towerCZ, towerW + 0.72, 0.68, towerD + 0.72, creamTrim, { noGroundAO: true });

    // Front tower blind window / niche with white surround
    kit.window(tx, midY + (towerBaseTop - midY) * 0.25, towerCZ + towerD * 0.5, towerW * 0.28, (towerBaseTop - midY) * 0.4, '+z', {
      frameCol: creamTrim,
      glassCol: glassDark,
      pediment: true,
    });

    // Open Arched Baroque Belfry Tier (yellow piers trimmed in white + suspended bronze bell)
    const belW = towerW * 0.86;
    const belD = towerD * 0.86;
    const pierT = belW * 0.26;
    const belY0 = towerBaseTop;
    const belY1 = belY0 + belfryH;

    for (const px of [-1, 1]) {
      for (const pz of [-1, 1]) {
        const cx = tx + px * (belW * 0.5 - pierT * 0.5);
        const cz = towerCZ + pz * (belD * 0.5 - pierT * 0.5);
        kit.box(cx, belY0, cz, pierT, belfryH, pierT, yellowWall, { botColor: yellowBot, noGroundAO: true });
        // White corner strip on pier
        kit.box(
          cx + px * pierT * 0.28,
          belY0,
          cz + pz * pierT * 0.28,
          pierT * 0.52,
          belfryH,
          pierT * 0.52,
          creamTrim,
          { noGroundAO: true }
        );
      }
    }
    // True arched 4-sided belfry spandrel + dark cavity + prominent bronze bell
    kit.belfryArch(tx, belY0 + belfryH * 0.52, belY1, towerCZ, belW - pierT * 1.4, belD - pierT * 1.4, pierT * 0.6, yellowWall);
    kit.box(tx, belY0 + 0.15, towerCZ, belW * 0.42, belfryH * 0.74, belD * 0.42, 0x26201c, { noGroundAO: true });
    // Bronze bell inside belfry
    const bellR = Math.min(belW * 0.25, 1.15);
    kit.lathe(
      tx,
      belY0 + belfryH * 0.16,
      towerCZ,
      [
        [bellR, 0],
        [bellR * 0.8, bellR * 0.45],
        [bellR * 0.58, bellR * 1.1],
        [0, bellR * 1.5],
      ],
      10,
      bellBronze,
      { bucket: 'gloss', noGroundAO: true }
    );

    // Belfry grand white cornice + 4 corner Baroque obelisk pinnacles
    kit.box(tx, belY1, towerCZ, belW + 0.84, 0.56, belD + 0.84, creamTrim, { noGroundAO: true });
    for (const ux of [-1, 1]) {
      for (const uz of [-1, 1]) {
        const cx = tx + ux * (belW * 0.46);
        const cz = towerCZ + uz * (belD * 0.46);
        kit.box(cx, belY1 + 0.54, cz, 0.56, 0.55, 0.56, creamTrim, { noGroundAO: true });
        kit.box(cx, belY1 + 1.08, cz, 0.42, 0.88, 0.42, creamTrim, { taperX: 0.15, taperZ: 0.15, noGroundAO: true });
      }
    }

    // Iconic Ribbed Golden-Ochre & White Bell Dome + White Lantern + Gilded Cross
    const domY0 = belY1 + 0.56;
    const domR = Math.min(belW, belD) * 0.43;
    kit.cylinder(tx, domY0, towerCZ, domR * 1.02, domR, 0.72, 12, creamTrim, { noGroundAO: true });
    kit.dome(tx, domY0 + 0.68, towerCZ, domR, domeH, 12, 6, domeGold, {
      botColor: yellowDeep,
      pointed: 0.25,
      noGroundAO: true,
    });
    // Crisp white ribs arching over the golden tower dome
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI;
      kit.box(tx, domY0 + 0.72, towerCZ, domR * 2.04, domeH * 0.68, 0.18, creamTrim, {
        yaw: a,
        taperX: 0.28,
        noGroundAO: true,
      });
    }
    // White mini cupola lantern & gilded cross
    const lanY = domY0 + 0.68 + domeH * 0.92;
    kit.cylinder(tx, lanY, towerCZ, domR * 0.28, domR * 0.24, 1.15, 8, creamTrim, { noGroundAO: true });
    kit.dome(tx, lanY + 1.12, towerCZ, domR * 0.32, 0.62, 8, 4, creamTrim, { noGroundAO: true });
    kit.cross(tx, lanY + 1.68, towerCZ, Math.min(2.1, h * 0.14), gold);
  }
}
