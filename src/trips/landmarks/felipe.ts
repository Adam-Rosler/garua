import { LandmarkKit } from './kit';

/**
 * Fortaleza del Real Felipe (Callao):
 * 18th-century Vauban star fortress with battered ochre-sandstone ramparts,
 * projecting angular corner bastions, cantilevered corner sentry boxes (garitas),
 * monumental carved stone Portada Principal with drawbridge, bronze cannons,
 * and the iconic twin cylindrical drum towers (Torreón del Rey & Torreón de la Reina).
 */
export function buildFelipe(kit: LandmarkKit, w: number, d: number, h: number): void {
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Authentic Real Felipe ochre-sandstone & weathered calicanto palette
  const ochreWall = 0xc99a52;
  const ochreBot = 0x8b6b3e;
  const ochreParapet = 0xd6ae68;
  const cordonStone = 0xdcc494;
  const stoneGate = 0xb8aa92;
  const stoneTrim = 0xd3c7b0;
  const darkStone = 0x675b4b;
  const courtPave = 0xa99b82;
  const moatFloor = 0x5c584e;
  const woodBridge = 0x6b472b;
  const darkGate = 0x2c2018;
  const bronzeCannon = 0x3b4139;
  const barrackWall = 0xdac9a4;
  const terracotta = 0xa95b3c;

  // Subtle defensive moat / dry ditch apron along the front street edge (+Z)
  const apronD = Math.min(d * 0.14, 4.5);
  kit.box(0, 0, hd - apronD * 0.5, w * 0.96, 0.18, apronD, moatFloor, { noGroundAO: true });

  // Main fortified perimeter layout (curtain walls recessed behind angular corner bastions)
  const rampH = h;
  const paraH = Math.min(1.65, h * 0.18);
  const bodyH = rampH - paraH;
  const cordonH = Math.max(0.24, h * 0.036);
  const curtZFront = hd - apronD;
  const curtZBack = -hd + d * 0.08;
  const curtHalfW = hw * 0.72;
  const wallThick = Math.min(w, d) * 0.13;
  const batter = Math.min(1.3, bodyH * 0.14);

  // Helper to build a battered Vauban rampart wall segment with stone cordon & crenellated parapet
  const buildCurtain = (
    cx: number,
    cz: number,
    lenX: number,
    lenZ: number,
    crenelAxis: 'x' | 'z',
    crenelSide: 1 | -1,
    gapCenter?: number
  ) => {
    const taperX = crenelAxis === 'z' ? Math.max(0.76, 1 - batter / Math.max(1, lenX)) : 1;
    const taperZ = crenelAxis === 'x' ? Math.max(0.76, 1 - batter / Math.max(1, lenZ)) : 1;
    // Lower dark weathered socle + main battered ochre rampart
    kit.box(cx, 0, cz, lenX, bodyH * 0.22, lenZ, darkStone, {
      taperX: 1 - (1 - taperX) * 0.22,
      taperZ: 1 - (1 - taperZ) * 0.22,
    });
    kit.box(cx, bodyH * 0.2, cz, lenX * (1 - (1 - taperX) * 0.2), bodyH * 0.8, lenZ * (1 - (1 - taperZ) * 0.2), ochreWall, {
      botColor: ochreBot,
      taperX: taperX / (1 - (1 - taperX) * 0.2),
      taperZ: taperZ / (1 - (1 - taperZ) * 0.2),
      jitter: 0.03,
    });
    // Horizontal stone cordon ring (classic Vauban fortress stringcourse)
    const topX = lenX * taperX;
    const topZ = lenZ * taperZ;
    kit.box(cx, bodyH - cordonH * 0.3, cz, topX + 0.32, cordonH, topZ + 0.32, cordonStone, {
      noGroundAO: true,
    });
    // Rampart terreplein walkway behind parapet
    kit.box(cx, bodyH + cordonH * 0.65, cz, topX, 0.24, topZ, courtPave, { noGroundAO: true });

    // Thick ochre parapet with cannon embrasures along outer face
    const pThick = Math.min(1.35, Math.min(topX, topZ) * 0.34);
    const span = crenelAxis === 'x' ? topX : topZ;
    const merlons = Math.max(3, Math.round(span / 3.4));
    const step = span / merlons;
    for (let i = 0; i < merlons; i++) {
      const u = -span * 0.5 + (i + 0.5) * step;
      if (gapCenter !== undefined && Math.abs(u) < gapCenter) continue;
      // Low sill across embrasure + taller merlon block
      const mx = crenelAxis === 'x' ? cx + u : cx + crenelSide * (topX * 0.5 - pThick * 0.5);
      const mz = crenelAxis === 'x' ? cz + crenelSide * (topZ * 0.5 - pThick * 0.5) : cz + u;
      const mw = crenelAxis === 'x' ? step * 0.62 : pThick;
      const md = crenelAxis === 'x' ? pThick : step * 0.62;
      kit.box(mx, bodyH + cordonH * 0.65, mz, mw, paraH, md, ochreParapet, {
        botColor: ochreWall,
        taperX: 0.94,
        taperZ: 0.94,
        noGroundAO: true,
        jitter: 0.035,
      });
      // Embrasure breastwork sill
      const sw = crenelAxis === 'x' ? step : pThick * 0.9;
      const sd = crenelAxis === 'x' ? pThick * 0.9 : step;
      kit.box(mx, bodyH + cordonH * 0.65, mz, sw, paraH * 0.48, sd, ochreWall, { noGroundAO: true });
    }
  };

  // Front, back, left, and right fortress curtain walls
  const gateGapHalf = Math.min(w * 0.11, 5.2);
  buildCurtain(0, curtZFront - wallThick * 0.5, curtHalfW * 2, wallThick, 'x', 1, gateGapHalf);
  buildCurtain(0, curtZBack + wallThick * 0.5, curtHalfW * 2, wallThick, 'x', -1);
  const sideLen = Math.max(2, curtZFront - curtZBack - wallThick);
  const sideMidZ = (curtZFront + curtZBack) * 0.5;
  buildCurtain(-curtHalfW + wallThick * 0.35, sideMidZ, wallThick, sideLen, 'z', -1);
  buildCurtain(curtHalfW - wallThick * 0.35, sideMidZ, wallThick, sideLen, 'z', 1);

  // Inner courtyard paving & colonial vaulted barracks / museum wing inside the fortress
  const innerW = Math.max(4, curtHalfW * 2 - wallThick * 1.9);
  const innerD = Math.max(4, sideLen - wallThick * 0.9);
  kit.box(0, 0, sideMidZ, innerW, 0.22, innerD, courtPave, { noGroundAO: true });
  // Colonial arcaded barracks block along inner rear
  const barrW = innerW * 0.52;
  const barrD = Math.min(innerD * 0.32, 7.5);
  const barrH = Math.min(bodyH * 0.88, 6.2);
  const barrZ = curtZBack + wallThick + barrD * 0.5 + 0.8;
  kit.box(0, 0.22, barrZ, barrW, barrH, barrD, barrackWall, { botColor: 0xb7a685 });
  kit.box(0, 0.22 + barrH, barrZ, barrW + 0.4, 0.35, barrD + 0.4, terracotta, { taperX: 0.94, taperZ: 0.94, noGroundAO: true });
  // Arched casemate windows on barracks facing court
  const bBays = Math.max(3, Math.round(barrW / 3.2));
  for (let i = 0; i < bBays; i++) {
    const bx = -barrW * 0.38 + (barrW * 0.76) * (i / Math.max(1, bBays - 1));
    kit.archedPortal(bx, 0.22, barrZ + barrD * 0.5, barrW / bBays * 0.48, barrH * 0.62, 0.45, 0.2, stoneTrim, darkGate, {
      archSegs: 6,
      darkVoidCol: 0x241f1b,
    });
  }

  // Four projecting Vauban arrow-head / diamond corner bastions reaching ±hw and ±hd
  const buildBastion = (sx: 1 | -1, sz: 1 | -1, addCannons: boolean) => {
    const tipX = sx * hw;
    const tipZ = sz * hd;
    const flankX = sx * (curtHalfW - wallThick * 0.2);
    const flankZ = sz > 0 ? curtZFront - wallThick * 0.15 : curtZBack + wallThick * 0.15;
    const shX = sx * (hw - (hw - curtHalfW) * 0.28);
    const shZ = sz * (hd - (hd - Math.abs(flankZ)) * 0.32);

    const ring: Array<[number, number]> = [
      [flankX - sx * wallThick * 0.4, flankZ - sz * wallThick * 0.4],
      [flankX, sz > 0 ? curtZFront : curtZBack],
      [shX, tipZ - sz * 0.4],
      [tipX, tipZ - sz * (hd - Math.abs(flankZ)) * 0.42],
      [tipX - sx * 0.2, flankZ - sz * wallThick * 0.35],
    ];
    // Lower dark stone foundation & battered ochre bastion mass
    kit.prism(ring, 0, bodyH * 0.22, darkStone, { topScale: 0.97 });
    kit.prism(ring, bodyH * 0.2, bodyH, ochreWall, {
      botColor: ochreBot,
      topScale: 0.91,
      jitter: 0.03,
    });
    // Cordon ledge & top parapet
    kit.prism(ring, bodyH - cordonH * 0.35, bodyH + cordonH * 0.65, cordonStone, {
      topScale: 0.935,
      noGroundAO: true,
    });
    // Raised bastion parapet rim
    kit.prism(ring, bodyH + cordonH * 0.6, bodyH + cordonH * 0.6 + paraH * 0.85, ochreParapet, {
      botColor: ochreWall,
      topScale: 0.88,
      noGroundAO: true,
    });
    // Recessed bastion terreplein deck inside
    kit.prism(ring, bodyH + cordonH * 0.65, bodyH + cordonH * 0.65 + paraH * 0.55, courtPave, {
      topScale: 0.72,
      noGroundAO: true,
    });

    // Iconic cantilevered circular stone sentry box (garita) at the bastion salient corner
    const gx = tipX * 0.91;
    const gz = (tipZ - sz * (hd - Math.abs(flankZ)) * 0.28) * 0.94;
    const gR = Math.min(1.15, Math.min(w, d) * 0.026);
    const gY = bodyH + cordonH * 0.4;
    // Stepped corbel pedestal
    kit.cylinder(gx, gY - gR * 1.6, gz, gR * 0.35, gR * 1.05, gR * 1.65, 8, cordonStone, { noGroundAO: true });
    // Garita cylindrical body with dark lookout slit
    kit.cylinder(gx, gY, gz, gR, gR, gR * 2.15, 8, stoneTrim, { botColor: stoneGate, noGroundAO: true });
    kit.cylinder(gx, gY + gR * 1.15, gz, gR * 1.03, gR * 1.03, gR * 0.32, 8, darkGate, { noGroundAO: true });
    // Conical/bell stone cap & finial
    kit.dome(gx, gY + gR * 2.1, gz, gR * 1.12, gR * 1.2, 8, 4, cordonStone, { pointed: 0.6, noGroundAO: true });
    kit.cylinder(gx, gY + gR * 3.25, gz, gR * 0.14, 0.02, gR * 0.55, 6, stoneTrim, { noGroundAO: true });

    // Bronze cannon barrels pointing boldly outward from front bastions
    if (addCannons) {
      const cY = bodyH + cordonH + paraH * 0.62;
      const cLen = Math.min(2.9, Math.min(w, d) * 0.068);
      const cX = sx * (curtHalfW + (hw - curtHalfW) * 0.36);
      const cZ = curtZFront + (hd - curtZFront) * 0.46;
      // Timber carriage + dark bronze barrel
      kit.box(cX, cY, cZ - cLen * 0.22, 0.82, 0.48, cLen * 0.62, woodBridge, { noGroundAO: true });
      kit.box(cX, cY + 0.42, cZ + cLen * 0.22, 0.42, 0.42, cLen, bronzeCannon, {
        bucket: 'gloss',
        taperX: 0.78,
        noGroundAO: true,
      });
    }
  };

  buildBastion(-1, 1, true);
  buildBastion(1, 1, true);
  buildBastion(-1, -1, false);
  buildBastion(1, -1, false);

  // Monumental Portada Principal (Main Entrance Gate) centered on +Z curtain wall
  const gateW = Math.min(w * 0.22, 10.6);
  const gateH = rampH + Math.min(3.4, h * 0.36);
  // Wooden drawbridge spanning the front moat apron right up to +hd
  const bridgeW = Math.min(gateW * 0.54, 4.8);
  kit.box(0, 0.14, (curtZFront + hd) * 0.5, bridgeW, 0.28, Math.max(0.8, hd - curtZFront), woodBridge, {
    botColor: 0x452d1a,
    noGroundAO: true,
  });
  // Stone bridge curb rails + chains/posts
  for (const s of [-1, 1]) {
    kit.box(s * (bridgeW * 0.5 + 0.18), 0.14, (curtZFront + hd) * 0.5, 0.32, 0.72, Math.max(0.8, hd - curtZFront), stoneGate);
    kit.box(s * (bridgeW * 0.5 + 0.18), 0.14, hd - 0.35, 0.58, 1.35, 0.58, stoneTrim);
  }

  // Carved stone gatehouse massing (front face at gateWallZ, portal projects slightly proud)
  const gateWallZ = curtZFront + wallThick * 0.14;
  kit.box(0, 0, gateWallZ - wallThick * 0.46, gateW, gateH, wallThick * 0.92, stoneGate, {
    botColor: darkStone,
  });
  // Grand arched gateway tunnel + heavy dark studded timber doors clearly recessed in stone frame
  kit.archedPortal(0, 0.22, gateWallZ, bridgeW * 0.86, Math.min(bodyH * 0.76, 5.6), 0.72, 0.56, stoneTrim, darkGate, {
    archSegs: 10,
    keystoneCol: cordonStone,
    mullionCol: 0x5c3c24,
    mullions: 2,
  });
  // Paired Doric stone pilasters flanking the gate arch
  for (const s of [-1, 1]) {
    for (const off of [0.34, 0.46]) {
      const px = s * gateW * off;
      kit.box(px, 0, gateWallZ + 0.36, 0.62, gateH - 1.2, 0.58, stoneTrim, { botColor: stoneGate });
      kit.box(px, gateH - 1.35, gateWallZ + 0.4, 0.86, 0.34, 0.76, cordonStone, { noGroundAO: true });
    }
  }
  // Classical entablature & straight pediment (frontón recto) with vertical escutcheon coat of arms
  kit.box(0, gateH - 0.95, gateWallZ + 0.25, gateW + 0.9, 0.65, 1.0, stoneTrim, { noGroundAO: true });
  kit.box(0, gateH - 0.35, gateWallZ + 0.32, gateW + 1.3, 0.36, 1.25, cordonStone, { noGroundAO: true });
  const pedH = Math.min(2.4, h * 0.25);
  kit.extrudeZ(
    [
      [-gateW * 0.46, gateH],
      [gateW * 0.46, gateH],
      [0, gateH + pedH],
    ],
    gateWallZ - 0.45,
    gateWallZ + 0.62,
    stoneTrim,
    { noGroundAO: true }
  );
  // Vertical royal/Peruvian escutcheon relief medallion facing +Z & flanking stone urns
  kit.medallionZ(0, gateH + pedH * 0.4, gateWallZ + 0.6, 0.66, 0.16, 10, 0xcba14a, { bucket: 'gloss' });
  for (const s of [-1, 1]) {
    kit.box(s * gateW * 0.45, gateH, gateWallZ + 0.25, 0.64, 0.92, 0.64, cordonStone, { taperX: 0.72, taperZ: 0.72, noGroundAO: true });
  }

  // ICONIC TORREÓN DEL REY (Massive cylindrical multi-tier drum tower rising boldly above ramparts)
  const reyR = Math.min(w * 0.15, d * 0.18, 8.0);
  const reyX = -curtHalfW * 0.44;
  const reyZ = sideMidZ - innerD * 0.12;
  const reyH1 = rampH * 1.18;
  const reyH2 = rampH * 1.6;
  // Lower battered drum
  kit.cylinder(reyX, 0.2, reyZ, reyR * 1.08, reyR * 0.97, reyH1, 18, ochreWall, {
    botColor: ochreBot,
  });
  kit.cylinder(reyX, reyH1 - cordonH * 0.4, reyZ, reyR * 1.02, reyR * 1.02, cordonH, 18, cordonStone, {
    noGroundAO: true,
  });
  // Upper recessed circular gun deck & battlemented drum
  kit.cylinder(reyX, reyH1 + cordonH * 0.4, reyZ, reyR * 0.86, reyR * 0.84, reyH2 - reyH1, 18, ochreParapet, {
    botColor: ochreWall,
    noGroundAO: true,
  });
  kit.cylinder(reyX, reyH2, reyZ, reyR * 0.89, reyR * 0.89, cordonH * 0.8, 18, cordonStone, {
    noGroundAO: true,
  });
  // Recessed dark artillery ports around Torreón del Rey
  const ports = 10;
  for (let i = 0; i < ports; i++) {
    const a = (i / ports) * Math.PI * 2;
    const px = reyX + Math.cos(a) * (reyR * 0.84);
    const pz = reyZ + Math.sin(a) * (reyR * 0.84);
    kit.box(px, reyH1 + (reyH2 - reyH1) * 0.42, pz, 0.62, 0.85, 0.42, darkGate, {
      yaw: -a + Math.PI * 0.5,
      noGroundAO: true,
    });
  }
  // Central lookout turret (torrecilla) + Peruvian flag on Torreón del Rey
  const turR = reyR * 0.34;
  const turH = Math.min(2.6, h * 0.28);
  kit.cylinder(reyX, reyH2 + cordonH * 0.6, reyZ, turR, turR * 0.94, turH, 12, stoneTrim, {
    botColor: stoneGate,
    noGroundAO: true,
  });
  kit.dome(reyX, reyH2 + cordonH * 0.6 + turH, reyZ, turR * 1.04, turR * 0.55, 12, 4, cordonStone, {
    noGroundAO: true,
  });
  kit.flag(reyX, reyH2 + cordonH * 0.6 + turH + turR * 0.5, reyZ, Math.min(4.6, h * 0.46), 1);

  // Secondary TORREÓN DE LA REINA (slightly lower cylindrical drum on opposite flank)
  const reinaR = reyR * 0.78;
  const reinaX = curtHalfW * 0.5;
  const reinaZ = sideMidZ - innerD * 0.18;
  const reinaH = rampH * 1.26;
  kit.cylinder(reinaX, 0.2, reinaZ, reinaR * 1.06, reinaR * 0.96, reinaH, 16, ochreWall, {
    botColor: ochreBot,
  });
  kit.cylinder(reinaX, reinaH - cordonH * 0.3, reinaZ, reinaR * 1.02, reinaR * 1.02, cordonH, 16, cordonStone, {
    noGroundAO: true,
  });
  kit.cylinder(reinaX, reinaH + cordonH * 0.5, reinaZ, reinaR * 0.94, reinaR * 0.92, paraH * 0.8, 16, ochreParapet, {
    noGroundAO: true,
  });
  kit.cylinder(reinaX, reinaH + cordonH * 0.5 + paraH * 0.35, reinaZ, reinaR * 0.76, reinaR * 0.76, paraH * 0.5, 16, courtPave, {
    noGroundAO: true,
  });
}
