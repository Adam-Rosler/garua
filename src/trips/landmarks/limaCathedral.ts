import { LandmarkKit } from './kit';

/**
 * Basílica Catedral de Lima (Plaza Mayor):
 * Pale cream-limestone Renaissance/Baroque frontispiece contrasted by its iconic
 * dark carved granite retablo Portada del Perdón + twin side portals, raised
 * limestone atrium & steps facing +Z, twin Neoclassical El Escorial bell towers
 * with bronze bells and dark blue-grey slate spires, basilica nave, and crossing dome.
 */
export function buildLimaCathedral(kit: LandmarkKit, w: number, d: number, h: number): void {
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Authentic Cathedral of Lima palette
  const creamWall = 0xe3dac7;
  const creamShade = 0xcfc3ac;
  const limestone = 0xd9d0bd;
  const plinthStone = 0xc2b9a6;
  const darkPortada = 0x73695d;
  const portadaHighlight = 0x8d8274;
  const portadaDeep = 0x564e44;
  const cedarDoor = 0x3b2418;
  const slateSpire = 0x35404b;
  const slateRib = 0xc7c2b6;
  const bellBronze = 0x997942;
  const gold = 0xd9af44;
  const terracottaRoof = 0xa97254;
  const stainedGlass = 0xc99c52;
  const glassDark = 0x26323c;

  // 1. Raised stone atrium plinth & full-width front Plaza Mayor steps (+Z)
  const plinthH = Math.min(1.65, h * 0.1);
  const stepRun = Math.min(d * 0.12, 4.4);
  const facadeZ = hd - stepRun;
  // Plinth under main cathedral footprint
  kit.box(0, 0, -stepRun * 0.5, w, plinthH, d - stepRun, plinthStone, { botColor: 0x9c9382 });
  // Broad front stone steps descending to +hd
  kit.stairs(0, 0, plinthH, hd, facadeZ, w * 0.84, 6, limestone, plinthStone);
  // Corner atrium piers on front edge
  const pierW = Math.max(0.7, w * 0.055);
  for (const s of [-1, 1]) {
    kit.box(s * (hw - pierW * 0.5), 0, hd - pierW * 0.5, pierW, plinthH + 0.9, pierW, limestone);
    kit.box(s * (hw - pierW * 0.5), plinthH + 0.9, hd - pierW * 0.5, pierW * 1.15, 0.25, pierW * 1.15, creamWall, {
      noGroundAO: true,
    });
  }

  // 2. Twin Bell Tower layout & Main Basilica Body
  const towerW = Math.min(w * 0.255, 8.6);
  const towerD = Math.min(d * 0.18, towerW * 1.05);
  const towerCX = hw - towerW * 0.5;
  const towerCZ = facadeZ - towerD * 0.5;
  const centerW = Math.max(w * 0.44, w - towerW * 2);

  // Basilica nave & side aisles extending to -hd
  const naveBackZ = -hd + d * 0.03;
  const naveFrontZ = facadeZ - towerD * 0.22;
  const naveD = Math.max(4, naveFrontZ - naveBackZ);
  const naveMidZ = (naveFrontZ + naveBackZ) * 0.5;
  const aisleH = h * 0.72;
  const naveW = centerW * 0.96;
  const naveH = h * 0.98;

  // Lower side aisles across full width
  kit.box(0, plinthH, naveMidZ, w * 0.98, aisleH - plinthH, naveD, creamWall, { botColor: creamShade });
  // Side aisle cornice & roof slab
  kit.box(0, aisleH, naveMidZ, w, 0.36, naveD + 0.3, limestone, { noGroundAO: true });
  // Central higher nave clerestory rising to h
  kit.box(0, aisleH, naveMidZ, naveW, naveH - aisleH, naveD * 0.94, creamWall, {
    botColor: creamShade,
    noGroundAO: true,
  });
  // Pitched / vaulted basilica nave roof
  kit.box(0, naveH, naveMidZ, naveW + 0.4, Math.min(2.0, h * 0.11), naveD * 0.95, terracottaRoof, {
    taperX: 0.28,
    taperZ: 0.96,
    noGroundAO: true,
  });

  // Side flank buttresses & arched clerestory windows along ±X
  const sideBays = Math.max(4, Math.round(naveD / 6.2));
  for (const s of [-1, 1]) {
    for (let i = 0; i <= sideBays; i++) {
      const bz = naveFrontZ - towerD * 0.85 - (naveD - towerD * 1.1) * (i / sideBays);
      if (bz < naveBackZ + 0.6) continue;
      kit.box(s * (hw - 0.12), plinthH, bz, 0.65, aisleH - plinthH, 0.72, limestone, { botColor: plinthStone });
      if (i < sideBays) {
        const wz = bz - (naveD - towerD * 1.1) / (sideBays * 2);
        // Aisle window
        kit.window(s * (hw * 0.99), plinthH + (aisleH - plinthH) * 0.42, wz, 1.35, (aisleH - plinthH) * 0.36, s > 0 ? '+x' : '-x', {
          frameCol: limestone,
          glassCol: glassDark,
          mullionCol: creamWall,
        });
        // Clerestory window on upper nave
        kit.window(s * (naveW * 0.5), aisleH + (naveH - aisleH) * 0.24, wz, 1.45, (naveH - aisleH) * 0.5, s > 0 ? '+x' : '-x', {
          frameCol: limestone,
          glassCol: stainedGlass,
          glow: true,
        });
      }
    }
  }

  // Rear apse / sanctuary projection & crossing dome
  const apseR = Math.min(naveW * 0.34, d * 0.08);
  kit.cylinder(0, plinthH, naveBackZ + apseR * 0.4, apseR, apseR, aisleH - plinthH, 10, creamWall, {
    botColor: creamShade,
  });
  kit.dome(0, aisleH, naveBackZ + apseR * 0.4, apseR * 1.02, apseR * 0.55, 10, 4, terracottaRoof, {
    noGroundAO: true,
  });

  // Crossing cupola dome over transept
  const domeZ = naveBackZ + naveD * 0.28;
  const domeR = Math.min(naveW * 0.36, 4.6);
  const drumH = Math.min(2.8, h * 0.16);
  kit.cylinder(0, naveH - 0.4, domeZ, domeR, domeR, drumH, 12, creamWall, { noGroundAO: true });
  kit.cylinder(0, naveH + drumH - 0.45, domeZ, domeR * 1.06, domeR * 1.06, 0.32, 12, limestone, { noGroundAO: true });
  kit.dome(0, naveH + drumH - 0.15, domeZ, domeR * 0.98, domeR * 0.85, 12, 6, terracottaRoof, {
    botColor: 0x8a5b40,
    noGroundAO: true,
  });
  kit.cylinder(0, naveH + drumH + domeR * 0.78, domeZ, domeR * 0.24, domeR * 0.22, 1.35, 8, creamWall, { noGroundAO: true });
  kit.dome(0, naveH + drumH + domeR * 0.78 + 1.32, domeZ, domeR * 0.28, 0.55, 8, 3, slateSpire, {
    bucket: 'gloss',
    noGroundAO: true,
  });
  kit.cross(0, naveH + drumH + domeR * 0.78 + 1.85, domeZ, 1.15, gold);

  // 3. Monumental Front Facade Wall (+Z) between Twin Towers
  const facH = h * 0.94;
  kit.box(0, plinthH, facadeZ - 0.9, centerW + 0.6, facH - plinthH, 1.8, creamWall, {
    botColor: creamShade,
  });
  // Horizontal Renaissance stringcourses & grand entablature cornice
  const midY = plinthH + (facH - plinthH) * 0.52;
  kit.box(0, midY, facadeZ + 0.14, centerW + 0.6, 0.46, 0.56, limestone, { noGroundAO: true });
  kit.box(0, facH - 0.65, facadeZ + 0.18, centerW + 0.8, 0.72, 0.74, limestone, { noGroundAO: true });
  // Balustraded rooftop attic parapet + central scrolled Baroque gable
  const atticH = Math.min(1.6, h * 0.09);
  kit.balustrade(-centerW * 0.48, facadeZ - 0.1, centerW * 0.48, facadeZ - 0.1, facH, atticH, limestone, {
    spacing: 0.65,
    posts: 4,
  });
  // Central Baroque pediment cresting above Portada del Perdón
  const crestW = centerW * 0.44;
  const crestH = Math.min(3.8, h * 0.22);
  kit.extrudeZ(
    [
      [-crestW * 0.54, facH],
      [crestW * 0.54, facH],
      [crestW * 0.42, facH + crestH * 0.48],
      [crestW * 0.26, facH + crestH * 0.68],
      [0, facH + crestH],
      [-crestW * 0.26, facH + crestH * 0.68],
      [-crestW * 0.42, facH + crestH * 0.48],
    ],
    facadeZ - 0.55,
    facadeZ + 0.28,
    creamWall,
    { noGroundAO: true }
  );
  kit.cross(0, facH + crestH - 0.05, facadeZ - 0.1, Math.min(2.1, h * 0.12), gold);

  // 4. ICONIC DARK CARVED STONE PORTADA DEL PERDÓN (Central 3-tier retablo facade)
  const portW = Math.min(centerW * 0.46, 8.2);
  const portTop = facH + crestH * 0.58;
  // Carved dark stone retablo backdrop rising 3 stories
  kit.box(0, plinthH, facadeZ + 0.08, portW, midY - plinthH, 0.56, darkPortada, {
    botColor: portadaDeep,
  });
  kit.box(0, midY + 0.35, facadeZ + 0.06, portW * 0.86, facH - midY - 0.5, 0.52, darkPortada, {
    botColor: portadaDeep,
    noGroundAO: true,
  });
  kit.box(0, facH - 0.1, facadeZ + 0.04, portW * 0.56, portTop - facH, 0.48, darkPortada, {
    noGroundAO: true,
  });
  // Grand central arched portal (Puerta del Perdón) projecting crisply off the dark granite retablo
  const doorW = portW * 0.46;
  const doorH = (midY - plinthH) * 0.78;
  kit.archedPortal(0, plinthH, facadeZ + 0.36, doorW, doorH, 0.52, 0.4, portadaHighlight, cedarDoor, {
    archSegs: 10,
    keystoneCol: limestone,
    mullionCol: 0x614028,
    mullions: 2,
    pediment: 'broken',
    pedimentCol: portadaHighlight,
  });
  // Paired fluted dark-stone columns flanking the 2 tiers of the retablo
  for (const s of [-1, 1]) {
    for (const f of [0.35, 0.46]) {
      const cx = s * portW * f;
      kit.cylinder(cx, plinthH, facadeZ + 0.46, 0.26, 0.23, midY - plinthH - 0.1, 8, portadaHighlight, {
        botColor: portadaDeep,
      });
      kit.box(cx, midY - 0.22, facadeZ + 0.46, 0.68, 0.24, 0.68, portadaHighlight, { noGroundAO: true });
    }
    for (const f of [0.3, 0.41]) {
      const cx = s * portW * f;
      kit.cylinder(cx, midY + 0.42, facadeZ + 0.42, 0.22, 0.19, facH - midY - 0.9, 8, portadaHighlight, {
        noGroundAO: true,
      });
    }
    // Carved saint niches with pale stone statue silhouettes
    const nx = s * portW * 0.355;
    kit.box(nx, midY + (facH - midY) * 0.28, facadeZ + 0.38, 0.55, 1.35, 0.22, portadaDeep, { noGroundAO: true });
    kit.cylinder(nx, midY + (facH - midY) * 0.3, facadeZ + 0.46, 0.18, 0.14, 1.15, 6, creamWall, { noGroundAO: true });
  }
  // Upper-tier central glowing stained-glass window & vertical Peruvian shield medallion
  kit.archedPortal(0, midY + (facH - midY) * 0.16, facadeZ + 0.34, portW * 0.28, (facH - midY) * 0.52, 0.36, 0.26, portadaHighlight, stainedGlass, {
    archSegs: 8,
    glow: true,
    pediment: 'segment',
    pedimentCol: portadaHighlight,
  });
  kit.medallionZ(0, facH + crestH * 0.38, facadeZ + 0.28, 0.68, 0.16, 10, gold, { bucket: 'gloss' });

  // Two flanking side portals (Puerta de los Judíos & Puerta de los Naranjos style)
  for (const s of [-1, 1]) {
    const sx = s * (portW * 0.5 + (centerW * 0.5 - portW * 0.5) * 0.52);
    const sideW = Math.min((centerW - portW) * 0.36, 3.4);
    const sideH = doorH * 0.78;
    // Darker carved stone surround
    kit.box(sx, plinthH, facadeZ + 0.04, sideW * 1.48, midY - plinthH - 0.2, 0.44, darkPortada, {
      botColor: portadaDeep,
    });
    kit.archedPortal(sx, plinthH, facadeZ + 0.26, sideW * 0.82, sideH, 0.42, 0.3, portadaHighlight, cedarDoor, {
      archSegs: 8,
      mullionCol: 0x5c3c24,
      mullions: 1,
      pediment: 'triangle',
      pedimentCol: portadaHighlight,
    });
    // Upper arched niche/window above side portal
    kit.window(sx, midY + (facH - midY) * 0.26, facadeZ + 0.02, sideW * 0.62, (facH - midY) * 0.44, '+z', {
      frameCol: limestone,
      glassCol: glassDark,
      pediment: true,
    });
  }

  // 5. ICONIC TWIN NEOCLASSICAL BELL TOWERS (El Escorial spires rising well above height!)
  const towerBaseTop = facH + 0.4;
  const belfryH = Math.min(h * 0.36, 6.8);
  const lanternH = Math.min(h * 0.14, 2.6);
  const spireH = Math.min(h * 0.34, 6.4);

  for (const s of [-1, 1]) {
    const tx = s * towerCX;
    // Lower massive square tower shaft (matching facade height)
    kit.box(tx, plinthH, towerCZ, towerW, towerBaseTop - plinthH, towerD, creamWall, {
      botColor: creamShade,
    });
    // Rusticated corner quoins / paired pilasters on tower shaft
    for (const qx of [-1, 1]) {
      for (const qz of [-1, 1]) {
        kit.box(
          tx + qx * (towerW * 0.5 - 0.28),
          plinthH,
          towerCZ + qz * (towerD * 0.5 - 0.28),
          0.72,
          towerBaseTop - plinthH,
          0.72,
          limestone,
          { botColor: plinthStone }
        );
      }
    }
    // Horizontal belt courses on tower shaft
    kit.box(tx, midY, towerCZ, towerW + 0.48, 0.46, towerD + 0.48, limestone, { noGroundAO: true });
    kit.box(tx, towerBaseTop - 0.55, towerCZ, towerW + 0.65, 0.68, towerD + 0.65, limestone, { noGroundAO: true });

    // Lower blind/glazed tower window on front face
    kit.window(tx, midY + (towerBaseTop - midY) * 0.26, towerCZ + towerD * 0.5, towerW * 0.28, (towerBaseTop - midY) * 0.38, '+z', {
      frameCol: limestone,
      glassCol: glassDark,
      pediment: true,
    });

    // Belfry Tier (open arched piers + bronze bell inside + corner balustrades/urns)
    const belW = towerW * 0.84;
    const belD = towerD * 0.84;
    const pierT = belW * 0.24;
    const belY0 = towerBaseTop;
    const belY1 = belY0 + belfryH;

    // 4 corner masonry piers of the belfry leaving open archways on all 4 sides
    for (const px of [-1, 1]) {
      for (const pz of [-1, 1]) {
        kit.box(
          tx + px * (belW * 0.5 - pierT * 0.5),
          belY0,
          towerCZ + pz * (belD * 0.5 - pierT * 0.5),
          pierT,
          belfryH,
          pierT,
          creamWall,
          { botColor: creamShade, noGroundAO: true }
        );
      }
    }
    // True arched 4-sided belfry spandrel header + recessed shadow cavity
    kit.belfryArch(tx, belY0 + belfryH * 0.54, belY1, towerCZ, belW - pierT * 1.5, belD - pierT * 1.5, pierT * 0.58, creamWall);
    kit.box(tx, belY0 + 0.15, towerCZ, belW * 0.44, belfryH * 0.76, belD * 0.44, 0x262324, {
      noGroundAO: true,
    });
    // Suspended warm-bronze bell prominently visible inside the open belfry arches
    const bellR = Math.min(belW * 0.25, 1.25);
    kit.lathe(
      tx,
      belY0 + belfryH * 0.18,
      towerCZ,
      [
        [bellR, 0],
        [bellR * 0.82, bellR * 0.45],
        [bellR * 0.62, bellR * 1.15],
        [bellR * 0.45, bellR * 1.45],
        [0, bellR * 1.6],
      ],
      10,
      bellBronze,
      { bucket: 'gloss', noGroundAO: true }
    );

    // Belfry grand overhanging cornice & corner classical urn finials
    kit.box(tx, belY1, towerCZ, belW + 0.78, 0.52, belD + 0.78, limestone, { noGroundAO: true });
    for (const ux of [-1, 1]) {
      for (const uz of [-1, 1]) {
        const cx = tx + ux * (belW * 0.48);
        const cz = towerCZ + uz * (belD * 0.48);
        kit.box(cx, belY1 + 0.5, cz, 0.52, 0.65, 0.52, limestone, { noGroundAO: true });
        kit.dome(cx, belY1 + 1.12, cz, 0.32, 0.55, 6, 3, creamWall, { noGroundAO: true });
      }
    }

    // Upper stepped Neoclassical octagonal drum / clock tier
    const lanY0 = belY1 + 0.52;
    const lanR = Math.min(belW, belD) * 0.39;
    kit.cylinder(tx, lanY0, towerCZ, lanR * 1.06, lanR * 0.98, lanternH, 8, creamWall, {
      rotY: Math.PI / 8,
      flat: true,
      noGroundAO: true,
    });
    kit.cylinder(tx, lanY0 + lanternH - 0.2, towerCZ, lanR * 1.08, lanR * 1.08, 0.3, 8, limestone, {
      rotY: Math.PI / 8,
      flat: true,
      noGroundAO: true,
    });

    // Iconic dark blue-grey El Escorial ogee/pyramidal slate spire!
    const spY0 = lanY0 + lanternH + 0.08;
    kit.lathe(
      tx,
      spY0,
      towerCZ,
      [
        [lanR * 1.04, 0],
        [lanR * 0.92, spireH * 0.14],
        [lanR * 0.66, spireH * 0.36],
        [lanR * 0.36, spireH * 0.68],
        [lanR * 0.14, spireH * 0.92],
        [0, spireH],
      ],
      8,
      slateSpire,
      { bucket: 'gloss', rotY: Math.PI / 8, flat: true, noGroundAO: true }
    );
    // Subtle pale corner ribs on the slate spire
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      const rx = tx + Math.cos(a) * lanR * 0.72;
      const rz = towerCZ + Math.sin(a) * lanR * 0.72;
      kit.box(rx, spY0, rz, 0.14, spireH * 0.38, 0.14, slateRib, { noGroundAO: true });
    }
    // Golden orb + tall slender gilded cross at spire apex
    kit.dome(tx, spY0 + spireH - 0.1, towerCZ, 0.36, 0.62, 8, 4, gold, { bucket: 'gloss', noGroundAO: true });
    kit.cross(tx, spY0 + spireH + 0.45, towerCZ, Math.min(2.6, h * 0.15), gold);
  }
}
