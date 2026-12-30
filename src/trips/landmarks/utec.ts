import { LandmarkKit } from './kit';

/**
 * UTEC — Universidad de Ingeniería y Tecnología (Barranco, Lima — Grafton Architects):
 * Monumental contemporary exposed-concrete "man-made cliff" with massive parallel
 * sloped/cantilevered A-frame concrete structural plates, cascading open-air stepped
 * terraces facing the street (+Z), dramatic soaring entry soffit, criss-crossing
 * exterior concrete stairs/bridges, recessed dark glass volumes, crisp aluminum
 * horizontal & vertical sun louvers (brise-soleil), and lush overflowing hanging gardens.
 */
export function buildUtec(kit: LandmarkKit, w: number, d: number, h: number): void {
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Exposed architectural board-formed concrete, anodized glass, aluminum louvers & lush Barranco gardens
  const concLight = 0xb9bbb6;
  const concMid = 0xa4a7a3;
  const concDark = 0x828684;
  const concSoffit = 0x6b7072;
  const concPlinth = 0x949692;
  const glassCurtain = 0x2a404f;
  const mullionDark = 0x262d32;
  const louverMetal = 0xc6ccd0;
  const louverShade = 0x7b848a;
  const soilDark = 0x4b3b2c;
  const terraceWalk = 0xc2c0b8;
  const floraPalette = [0x29572f, 0x3b6e37, 0x4f833e, 0x679444, 0x224a27];
  const bloomPalette = [0x3b6e37, 0x4f833e, 0xb64566, 0x679444, 0x29572f];

  // 1. Ground plaza plinth & soaring street-facing concrete apron (+Z)
  kit.box(0, 0, 0, w, 0.34, d, concPlinth, { noGroundAO: true });

  // 2. Massive Parallel Sloped Concrete Structural A-Frame Shear-Wall Plates!
  // UTEC's unmistakable skeleton: 7-9 giant raw concrete plates running from the sheer cliff (-Z)
  // down in a dramatic angled/cascading profile toward the Barranco street (+Z).
  const finCount = Math.max(5, Math.min(9, Math.round(w / 7.2) + 1));
  const finThick = Math.min(1.45, w * 0.028);
  const marginX = finThick * 0.65;
  const finSpanX = w - marginX * 2;
  const finXs: number[] = [];
  for (let i = 0; i < finCount; i++) {
    finXs.push(-finSpanX * 0.5 + finSpanX * (i / Math.max(1, finCount - 1)));
  }

  // Z coordinates: -hd is the soaring Malecón cliff rear, +hd is the cascading Barranco front
  const cliffBackZ = -hd;
  const frontToeZ = hd;
  const levels = 6;
  const levelH = h / levels;

  // Function giving the cascading front Z edge of each terrace level (steps back dramatically as y rises!)
  const terraceZ = (lvl: number): number => {
    const t = lvl / levels; // 0 at ground, 1 at top cliff roof
    // Ground & podium project boldly to +hd; upper terraces step back smoothly toward -Z
    return hd - d * (0.04 + 0.58 * Math.pow(t, 1.08));
  };

  for (let i = 0; i < finCount; i++) {
    const fx = finXs[i];
    const isEnd = i === 0 || i === finCount - 1;
    const thick = isEnd ? finThick * 1.25 : finThick;
    // Dramatic sculpted concrete structural fin profile in (Z, Y):
    // Stepped cantilevered Brutalist cliff notches on the end walls & cascading terraced fins
    // facing Barranco (+Z) so the side elevation reads as Grafton's sculpted concrete cliff!
    const zBackBot = cliffBackZ + d * 0.08;
    const zBackMid = cliffBackZ + d * 0.01;
    const zBackTop = cliffBackZ;
    const zTopFront = terraceZ(levels);
    const zStep4 = terraceZ(4) + d * 0.04;
    const zStep2 = terraceZ(2) + d * 0.05;
    const zLowCant = frontToeZ;
    const zLegInner = frontToeZ - d * 0.14;
    const zUndercut = zBackBot + d * 0.24;

    const finProfile: Array<[number, number]> = isEnd
      ? [
          [zBackBot, 0],
          [zBackMid, h * 0.42],
          [zBackTop, h],
          [zTopFront, h],
          [zTopFront, levelH * 4.7],
          [zStep4, levelH * 4.7],
          [zStep4, levelH * 3.1],
          [zStep2, levelH * 2.5],
          [zLowCant, levelH * 1.5],
          [zLowCant, levelH * 0.95],
          [zLegInner, 0],
          [zLegInner - d * 0.11, 0],
          [zLegInner - d * 0.05, h * 0.15],
          [zUndercut, h * 0.15],
          [zUndercut - d * 0.06, 0],
        ]
      : [
          [zBackBot, 0],
          [zBackMid, h * 0.42],
          [zBackTop, h],
          [zTopFront, h],
          [zStep4, h * 0.66],
          [zStep2, h * 0.42],
          [zLowCant, h * 0.24],
          [zLowCant, h * 0.16],
          [zLegInner, 0],
          [zLegInner - d * 0.09, 0],
          [zLegInner - d * 0.04, h * 0.14],
          [zUndercut, h * 0.14],
          [zUndercut - d * 0.06, 0],
        ];
    kit.extrudeX(finProfile, fx - thick * 0.5, fx + thick * 0.5, isEnd ? concLight : concMid, {
      botColor: concDark,
      jitter: 0.025,
      seed: 100 + i,
    });

    // Dramatic projecting diagonal concrete strut/pier on the street side for A-frame rhythm
    if (!isEnd && i % 2 === 1) {
      kit.extrudeX(
        [
          [frontToeZ - d * 0.15, 0],
          [frontToeZ - d * 0.07, 0],
          [terraceZ(2) + d * 0.04, levelH * 2.1],
          [terraceZ(2) - d * 0.04, levelH * 2.1],
        ],
        fx - thick * 0.42,
        fx + thick * 0.42,
        concLight,
        { botColor: concDark }
      );
    }
  }

  // 3. Cascading Open-Air Concrete Terrace Slabs, Hanging Gardens, Recessed Glass Volumes & Sun Louvers!
  for (let lvl = 0; lvl < levels; lvl++) {
    const y0 = lvl * levelH;
    const ySlab = y0 + levelH;
    const zFront = terraceZ(lvl);
    const zNextFront = terraceZ(lvl + 1);
    const zBack = cliffBackZ + d * (lvl === 0 ? 0.1 : lvl === 1 ? 0.06 : 0.02);
    const slabD = Math.max(3, zFront - zBack);
    const slabMidZ = (zFront + zBack) * 0.5;
    const slabThick = Math.max(0.48, levelH * 0.16);

    // Cantilevered horizontal concrete floor/terrace slab spanning across all fins
    if (lvl > 0) {
      kit.box(0, y0 - slabThick * 0.35, slabMidZ, w * 0.99, slabThick, slabD, concLight, {
        botColor: concSoffit,
        noGroundAO: true,
      });
      // Concrete parapet / deep planter trough lip along the cascading +Z terrace edge
      const parapetH = Math.min(1.05, levelH * 0.28);
      kit.box(0, y0 + slabThick * 0.62, zFront - 0.55, w * 0.985, parapetH, 1.1, concMid, {
        botColor: concDark,
        noGroundAO: true,
      });
      // Dark rich planter soil strip inside each terrace planter
      kit.box(0, y0 + slabThick * 0.62 + parapetH - 0.16, zFront - 0.62, w * 0.94, 0.18, 0.78, soilDark, {
        noGroundAO: true,
      });
    }

    // Recessed dark-glass academic studio & laboratory boxes tucked between structural fins!
    const glassZ = lvl === 0 ? zFront - d * 0.22 : Math.min(zFront - 2.2, zNextFront + 0.55);
    const volD = Math.max(2.4, glassZ - zBack - 0.5);
    const volMidZ = (glassZ + zBack + 0.5) * 0.5;
    const bayH = levelH - slabThick * 0.65;

    for (let i = 0; i < finCount - 1; i++) {
      const x0 = finXs[i] + finThick * 0.55;
      const x1 = finXs[i + 1] - finThick * 0.55;
      const bayW = x1 - x0;
      const bayCX = (x0 + x1) * 0.5;
      if (bayW < 0.8) continue;

      // Leave dramatic open-air double-height breeze voids on selected bays (true to UTEC's porous section!)
      const isOpenVoid = (lvl === 1 && (i === 1 || i === finCount - 3)) || (lvl === 3 && i === Math.floor((finCount - 1) / 2));

      if (!isOpenVoid) {
        // Solid concrete interior floor/wall core slightly behind glass
        kit.box(bayCX, y0 + slabThick * 0.3, volMidZ - 0.15, bayW, bayH, volD, concDark, {
          botColor: concSoffit,
          noGroundAO: lvl > 0,
        });
        // Floor-to-ceiling reflective blue-grey glazed curtain wall facing +Z
        kit.box(bayCX, y0 + slabThick * 0.45, glassZ + 0.04, bayW * 0.96, bayH * 0.9, 0.12, glassCurtain, {
          bucket: 'gloss',
          noGroundAO: lvl > 0,
        });
        // Crisp dark-anodized vertical mullions
        const muls = Math.max(2, Math.round(bayW / 1.8));
        for (let m = 1; m < muls; m++) {
          const mx = x0 + bayW * (m / muls);
          kit.box(mx, y0 + slabThick * 0.45, glassZ + 0.11, 0.09, bayH * 0.9, 0.14, mullionDark, {
            bucket: 'gloss',
            noGroundAO: lvl > 0,
          });
        }

        // SIGNATURE SUN LOUVERS (Brise-soleil): crisp projecting metallic aluminum shading screens!
        if (lvl >= 1 && (i + lvl) % 2 === 0) {
          // Projecting horizontal metallic sun louver canopy & slats
          const slats = 4;
          for (let s = 0; s < slats; s++) {
            const sy = y0 + slabThick * 0.55 + bayH * (0.24 + 0.19 * s);
            kit.box(bayCX, sy, glassZ + 0.62, bayW * 0.96, 0.14, 0.82, 0xd8dfe3, {
              bucket: 'gloss',
              botColor: louverShade,
              noGroundAO: true,
            });
          }
        } else if (lvl >= 1) {
          // Rhythmic vertical brise-soleil aluminum fins catching daylight
          const blades = Math.max(4, Math.min(7, Math.round(bayW / 1.15)));
          for (let b = 0; b < blades; b++) {
            const bx = x0 + bayW * ((b + 0.5) / blades);
            kit.box(bx, y0 + slabThick * 0.48, glassZ + 0.56, 0.14, bayH * 0.86, 0.68, 0xd8dfe3, {
              bucket: 'gloss',
              botColor: louverShade,
              noGroundAO: true,
            });
          }
        }
      } else {
        // Open-air social bridge / cantilevered sky-walk deck crossing the open void!
        kit.box(bayCX, y0 + slabThick * 0.25, zFront - 1.6, bayW, 0.34, 2.2, terraceWalk, {
          botColor: concSoffit,
          noGroundAO: true,
        });
        // Sleek glass & steel guardrail along the open sky-bridge
        kit.box(bayCX, y0 + slabThick * 0.58, zFront - 0.55, bayW, 0.92, 0.07, glassCurtain, {
          bucket: 'gloss',
          noGroundAO: true,
        });
        kit.box(bayCX, y0 + slabThick * 0.58 + 0.92, zFront - 0.55, bayW, 0.08, 0.1, louverMetal, {
          bucket: 'gloss',
          noGroundAO: true,
        });
      }

      // LUSH CASCADING HANGING GARDENS overflowing every terrace planter box!
      if (lvl >= 1) {
        const py = y0 + slabThick * 0.62 + Math.min(1.05, levelH * 0.28) - 0.06;
        const lushCount = Math.max(2, Math.min(3, Math.round(bayW / 2.8)));
        for (let g = 0; g < lushCount; g++) {
          const gx = x0 + bayW * ((g + 0.5) / lushCount);
          const hasBlooms = (lvl + i + g) % 4 === 0;
          kit.foliage(gx, py, zFront - 0.52, Math.min(1.6, bayW * 0.36), Math.min(1.38, levelH * 0.36), 0.98, lvl * 97 + i * 29 + g * 13, {
            palette: hasBlooms ? bloomPalette : floraPalette,
            count: 3,
            drape: Math.min(1.7, levelH * 0.44),
          });
        }
      }
    }

    // Exterior Diagonal Concrete Staircases criss-crossing the open-air cascading atrium (+Z)!
    if (lvl >= 0 && lvl < levels - 1 && finCount >= 5) {
      const stairBay = lvl % 2 === 0 ? 1 : finCount - 3;
      const sx = (finXs[stairBay] + finXs[stairBay + 1]) * 0.5;
      const sw = Math.min(2.1, (finXs[stairBay + 1] - finXs[stairBay]) * 0.34);
      const zBot = zFront - 1.1;
      const zTop = zNextFront - 0.9;
      kit.extrudeX(
        [
          [zBot, y0 + 0.2],
          [zBot - 0.9, y0 + 0.2],
          [zTop - 0.9, ySlab + 0.2],
          [zTop, ySlab + 0.2],
          [zTop, ySlab + 1.15],
          [zBot, y0 + 1.15],
        ],
        sx - sw * 0.5,
        sx + sw * 0.5,
        concLight,
        { botColor: concDark, noGroundAO: true }
      );
    }
  }

  // 4. Dramatic Top Cliff Crown Slab & Rooftop Sun Louver Pergola (right at height h)
  const topZFront = terraceZ(levels);
  const topD = Math.max(3, topZFront - cliffBackZ);
  const topMidZ = (topZFront + cliffBackZ) * 0.5;
  kit.box(0, h - 0.72, topMidZ, w, 0.72, topD, concLight, { botColor: concSoffit, noGroundAO: true });
  // Deep cantilevered concrete overhang fascia along the top cliff edge
  kit.box(0, h - 1.15, topZFront - 0.35, w * 0.99, 1.15, 0.7, concMid, { botColor: concDark, noGroundAO: true });
  // Rooftop aluminum sun-louver pergola beams & lush green roof strip
  const pergolaBeams = Math.max(6, Math.round(w / 4.2));
  for (let p = 0; p < pergolaBeams; p++) {
    const px = -hw * 0.88 + w * 0.88 * (p / Math.max(1, pergolaBeams - 1));
    kit.box(px, h, topMidZ, 0.22, 0.32, topD * 0.82, louverMetal, { bucket: 'gloss', noGroundAO: true });
  }
  // Lush green roof planters peeking along top terrace edge
  for (let i = 0; i < finCount - 1; i++) {
    const bx = (finXs[i] + finXs[i + 1]) * 0.5;
    kit.foliage(bx, h - 0.05, topZFront - 0.8, 1.4, 0.9, 0.85, 500 + i * 23, {
      palette: floraPalette,
      count: 3,
      drape: 1.15,
    });
  }

  // 5. Iconic Sheer Brutalist Rear Cliff Articulation (-Z, Malecón Armendáriz face)
  // Deep cantilevered concrete horizontal bands, recessed shadow slots & glazed highway windows
  for (let lvl = 1; lvl < levels; lvl++) {
    const y0 = lvl * levelH;
    const zFace = cliffBackZ + d * (lvl === 1 ? 0.06 : 0.02);
    // Bold horizontal concrete cantilevered hood beam on rear cliff
    kit.box(0, y0 - 0.35, zFace + 0.38, w * 0.98, 0.72, 0.85, concLight, { botColor: concSoffit, noGroundAO: true });
    // Recessed dark glass band between concrete ribs on rear elevation
    for (let i = 0; i < finCount - 1; i++) {
      const bx = (finXs[i] + finXs[i + 1]) * 0.5;
      const bw = (finXs[i + 1] - finXs[i]) - finThick * 1.1;
      if (bw < 0.8) continue;
      kit.box(bx, y0 + 0.42, zFace + 0.22, bw * 0.92, levelH * 0.62, 0.16, glassCurtain, {
        bucket: 'gloss',
        noGroundAO: true,
      });
    }
  }
}
