import * as THREE from 'three';
import { LandmarkKit } from './landmarks/kit';
import { buildFelipe } from './landmarks/felipe';
import { buildLimaCathedral } from './landmarks/limaCathedral';
import { buildPlaza } from './landmarks/plaza';
import { buildPalace } from './landmarks/palace';
import { buildTrujillo } from './landmarks/trujillo';
import { buildUtec } from './landmarks/utec';
import { buildKiosko } from './landmarks/kiosko';

export type LandmarkId =
  | 'felipe'
  | 'lima-cathedral'
  | 'plaza'
  | 'palace'
  | 'trujillo'
  | 'utec'
  | 'kiosko';

export const LANDMARK_IDS: readonly LandmarkId[] = [
  'felipe',
  'lima-cathedral',
  'plaza',
  'palace',
  'trujillo',
  'utec',
  'kiosko',
] as const;

export const LANDMARK_RECOMMENDED: Record<
  LandmarkId,
  { width: number; depth: number; height: number; note: string }
> = {
  felipe: {
    width: 56,
    depth: 46,
    height: 9.5,
    note: 'Fortaleza del Real Felipe (Callao); Torreón del Rey rises ~1.5x height + flag.',
  },
  'lima-cathedral': {
    width: 34,
    depth: 52,
    height: 18,
    note: 'Basílica Catedral de Lima; twin Neoclassical slate spires rise ~1.72x height.',
  },
  plaza: {
    width: 10.6, depth: 10.55, height: 16,
    note: 'Monumento de la plaza San Martín, Lima. Relief of La Patria and the helmet crest.',
  },
  palace: {
    width: 52,
    depth: 34,
    height: 14,
    note: 'Palacio de Gobierno del Perú; central French mansard pavilion rises ~1.4x + flag.',
  },
  trujillo: {
    width: 32,
    depth: 48,
    height: 15.5,
    note: 'Catedral de Trujillo; twin yellow-and-cream Baroque bell towers rise ~1.58x height.',
  },
  utec: {
    width: 54,
    depth: 32,
    height: 24,
    note: 'UTEC Barranco (Grafton Architects); stepped concrete cliff peaks at ~1.0x height.',
  },
  kiosko: {
    width: 11,
    depth: 11,
    height: 6.2,
    note: 'La Punta / Plaza de Armas Republican bandstand; cupola finial rises ~1.3x height.',
  },
};

function buildFallback(kit: LandmarkKit, w: number, d: number, h: number): void {
  kit.box(0, 0, 0, w, h * 0.92, d, 0xd8cfc0, { botColor: 0xbcb2a0 });
  kit.box(0, h * 0.92, 0, w, h * 0.08, d, 0xe8e2d5, { noGroundAO: true });
}

/**
 * Create an original procedural 3D landmark centered at local origin (X=0, Z=0)
 * grounded at Y=0, fitting strictly within [-width/2, +width/2] x [-depth/2, +depth/2]
 * with local +Z facing the street. Landmarks with towers, spires, domes, or cupolas
 * rise gracefully above `height`.
 */
export function landmark(
  id: string,
  width: number,
  depth: number,
  height: number
): THREE.Group {
  const w = Math.max(2, Number.isFinite(width) ? width : 20);
  const d = Math.max(2, Number.isFinite(depth) ? depth : 20);
  const h = Math.max(2, Number.isFinite(height) ? height : 12);

  const key = (id ?? '').trim().toLowerCase();
  const kit = new LandmarkKit();

  switch (key) {
    case 'felipe':
      buildFelipe(kit, w, d, h);
      break;
    case 'lima-cathedral':
      buildLimaCathedral(kit, w, d, h);
      break;
    case 'plaza':
      buildPlaza(kit);
      break;
    case 'palace':
      buildPalace(kit, w, d, h);
      break;
    case 'trujillo':
      buildTrujillo(kit, w, d, h);
      break;
    case 'utec':
      buildUtec(kit, w, d, h);
      break;
    case 'kiosko':
      buildKiosko(kit, w, d, h);
      break;
    default:
      buildFallback(kit, w, d, h);
      break;
  }

  return kit.finalize(`landmark:${key || 'fallback'}`, w, d);
}
