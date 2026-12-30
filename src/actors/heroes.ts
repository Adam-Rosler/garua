// Distinctive Peruvian / Lima character styling for Maca Huamán and Teo Zárate:
// surface-conformed embroidered jacket patches, handwoven Andean/coastal textile bands,
// Chakana jewelry, watches, rally hip pouch, and paraglider pilot details.
// Built purely in code from each lead's loaded GMDL surface and painted once into SignAtlas (scene.dyn2).
import type { Ctx } from '../core/types';
import { IF, INST, type MeshData, type ModelHandle } from '../gfx/scene';
import { MF } from '../gfx/materials';
import type { Sign } from '../gfx/signs';
import { J, SK, type SkelClass } from './skel';
import type { Human } from './human';
import type { Attachment } from './index';
import { Kit, type P3 } from '../ai/peds/meshkit';
import { WEAVES, type Detail, type Persona, type Weave } from '../player/identity';

type LeadId = 'maca' | 'teo';
type SlotGroup = 'always' | 'casual' | 'jacket';

interface BodyGeo {
  pos: Float32Array;
  idx: Uint32Array;
  jnt: Uint8Array;
  wgt: Uint8Array;
  /** triangle indices grouped by primary bone for fast O(100) raycasts */
  byBone: Map<number, number[]>;
}

interface HeroPart {
  bone: string;
  model: ModelHandle;
  dyn: boolean;
  hideFP: boolean;
  group: SlotGroup;
}

interface HeroRec {
  att: Attachment;
  dyn: boolean;
  group: SlotGroup;
}

const PI = Math.PI, TAU = PI * 2;
const ATLAS_W = 1024, ATLAS_H = 512;

// ---------------------------------------------------------------------------
// 1. High-DPI 1024x512 Canvas2D Embroidery & Peruvian Woven Textile Atlas
// ---------------------------------------------------------------------------
function drawWeaveNoise(g: OffscreenCanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.09) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = `rgba(255,255,255,${alpha})`;
  for (let py = y; py < y + h; py += 4) g.fillRect(x, py, w, 1);
  g.fillStyle = `rgba(0,0,0,${alpha * 1.15})`;
  for (let px = x; px < x + w; px += 4) g.fillRect(px, y, 1, h);
  g.restore();
}

function drawStitchBorder(g: OffscreenCanvasRenderingContext2D, pts: [number, number][], color: string, width: number, closed = true) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
  if (closed) g.closePath();
  g.stroke();
  // Diagonal satin stitch texture along the border
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = Math.max(1.5, width * 0.22);
  g.setLineDash([3, 5]);
  g.stroke();
  g.restore();
}

function drawChakana(g: OffscreenCanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke?: string, hole?: string) {
  const s = r / 3;
  const pts: [number, number][] = [
    [-s, -3 * s], [s, -3 * s], [s, -2 * s], [2 * s, -2 * s], [2 * s, -s], [3 * s, -s],
    [3 * s, s], [2 * s, s], [2 * s, 2 * s], [s, 2 * s], [s, 3 * s], [-s, 3 * s],
    [-s, 2 * s], [-2 * s, 2 * s], [-2 * s, s], [-3 * s, s], [-3 * s, -s], [-2 * s, -s],
    [-2 * s, -2 * s], [-s, -2 * s],
  ];
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(1.5, r * 0.1);
    g.stroke();
  }
  if (hole) {
    g.beginPath();
    g.arc(0, 0, s * 0.62, 0, TAU);
    g.fillStyle = hole;
    g.fill();
  }
  g.restore();
}

function drawWovenBand(
  g: OffscreenCanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  pal: { base: string; edge: string; stripe: string; primary: string; accent: string; cream: string },
) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  // Base woven cloth
  g.fillStyle = pal.base;
  g.fillRect(x, y, w, h);

  // Selvedge trim stripes top and bottom
  const eh = Math.round(h * 0.14);
  const sh = Math.round(h * 0.08);
  g.fillStyle = pal.edge;
  g.fillRect(x, y, w, eh);
  g.fillRect(x, y + h - eh, w, eh);

  g.fillStyle = pal.cream;
  g.fillRect(x, y + eh, w, Math.round(h * 0.045));
  g.fillRect(x, y + h - eh - Math.round(h * 0.045), w, Math.round(h * 0.045));

  g.fillStyle = pal.stripe;
  g.fillRect(x, y + eh + Math.round(h * 0.055), w, sh);
  g.fillRect(x, y + h - eh - Math.round(h * 0.055) - sh, w, sh);

  // Repeating Andean stepped-diamond (tocapu / guardilla) motifs across the center band
  const cy = y + h * 0.5;
  const cells = 8;
  const cw = w / cells;
  const dr = h * 0.24;
  for (let i = 0; i < cells; i++) {
    const cx = x + (i + 0.5) * cw;
    // Outer stepped diamond in cream
    g.fillStyle = pal.cream;
    g.beginPath();
    g.moveTo(cx, cy - dr);
    g.lineTo(cx + cw * 0.42, cy);
    g.lineTo(cx, cy + dr);
    g.lineTo(cx - cw * 0.42, cy);
    g.closePath();
    g.fill();

    // Mid diamond in primary (terracotta/gold)
    g.fillStyle = i % 2 === 0 ? pal.primary : pal.accent;
    g.beginPath();
    g.moveTo(cx, cy - dr * 0.68);
    g.lineTo(cx + cw * 0.28, cy);
    g.lineTo(cx, cy + dr * 0.68);
    g.lineTo(cx - cw * 0.28, cy);
    g.closePath();
    g.fill();

    // Inner Chakana/pixel eye
    g.fillStyle = pal.edge;
    g.fillRect(cx - cw * 0.08, cy - dr * 0.22, cw * 0.16, dr * 0.44);
    g.fillStyle = pal.cream;
    g.fillRect(cx - cw * 0.035, cy - dr * 0.1, cw * 0.07, dr * 0.2);

    // Interstitial tiny stepped chevrons at cell boundary
    const bx = x + i * cw;
    g.fillStyle = pal.accent;
    g.beginPath();
    g.moveTo(bx, cy - dr * 0.42);
    g.lineTo(bx + cw * 0.1, cy - dr * 0.22);
    g.lineTo(bx, cy - dr * 0.04);
    g.lineTo(bx - cw * 0.1, cy - dr * 0.22);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(bx, cy + dr * 0.42);
    g.lineTo(bx + cw * 0.1, cy + dr * 0.22);
    g.lineTo(bx, cy + dr * 0.04);
    g.lineTo(bx - cw * 0.1, cy + dr * 0.22);
    g.closePath();
    g.fill();
  }

  // Authentic woven warp/weft yarn relief
  for (let py = y; py < y + h; py += 3) {
    g.fillStyle = py % 6 === 0 ? 'rgba(255,248,235,0.12)' : 'rgba(0,0,0,0.15)';
    g.fillRect(x, py, w, 1);
  }
  for (let px = x; px < x + w; px += 5) {
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.fillRect(px, y, 1.5, h);
  }
  g.restore();
}

function drawArcText(g: OffscreenCanvasRenderingContext2D, text: string, cx: number, cy: number, radius: number, startAngle: number, endAngle: number, flip = false) {
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0.5;
    const a = startAngle + (endAngle - startAngle) * u;
    g.save();
    g.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    g.rotate(a + (flip ? -PI / 2 : PI / 2));
    g.fillText(text[i], 0, 0);
    g.restore();
  }
  g.restore();
}

/** colours of the woven bands: the lead's own, or the ones picked in the character creator */
function weavePalette(w: Weave, own: Parameters<typeof drawWovenBand>[5]): Parameters<typeof drawWovenBand>[5] {
  const c = WEAVES[w]?.c;
  return c ? { base: c[0], edge: c[1], stripe: c[2], primary: c[3], accent: c[4], cream: c[5] } : own;
}

function paintHeroAtlas(g: OffscreenCanvasRenderingContext2D, w: number, h: number, weave: Record<LeadId, Weave> = { maca: 'propio', teo: 'propio' }) {
  g.clearRect(0, 0, w, h);

  // =========================================================================
  // TILE A (0, 0, 256, 256): MACA LEFT-SLEEVE RALLY CREST SHIELD ("LIMA · SUR 07")
  // =========================================================================
  {
    const cx = 128, cy = 128;
    const shield: [number, number][] = [
      [34, 34], [128, 22], [222, 34],
      [216, 134], [194, 186], [128, 234],
      [62, 186], [40, 134],
    ];
    g.save();
    g.beginPath();
    shield.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.closePath();
    g.fillStyle = '#18243b'; // deep rally navy twill
    g.fill();
    g.save();
    g.clip();
    // Lower burgundy-crimson chevron field
    g.fillStyle = '#8b1e28';
    g.beginPath();
    g.moveTo(20, 118); g.lineTo(128, 152); g.lineTo(236, 118);
    g.lineTo(236, 245); g.lineTo(20, 245); g.closePath();
    g.fill();
    // Cream racing chevron bar
    g.strokeStyle = '#efe5d0';
    g.lineWidth = 10;
    g.beginPath(); g.moveTo(22, 116); g.lineTo(128, 150); g.lineTo(234, 116); g.stroke();
    // Andean gold trim line
    g.strokeStyle = '#d9a441';
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(22, 126); g.lineTo(128, 160); g.lineTo(234, 126); g.stroke();

    // Stylized Condor wings + central Andean Chakana
    g.fillStyle = '#e5b85c';
    for (const s of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        g.beginPath();
        g.moveTo(cx + s * 14, 92 + f * 10);
        g.lineTo(cx + s * (76 - f * 10), 76 + f * 12);
        g.lineTo(cx + s * (68 - f * 10), 84 + f * 12);
        g.lineTo(cx + s * 16, 98 + f * 10);
        g.closePath();
        g.fill();
      }
    }
    drawChakana(g, cx, 94, 21, '#efe5d0', '#d9a441', '#8b1e28');

    // Crisp stitched lettering
    g.fillStyle = '#efe5d0';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LIMA', cx, 55);
    g.fillStyle = '#f2d388';
    g.font = 'bold 28px sans-serif';
    g.fillText('07', cx, 179);
    g.fillStyle = '#efe5d0';
    g.font = 'bold 16px sans-serif';
    g.fillText('RUTA SUR', cx, 206);

    drawWeaveNoise(g, 20, 20, 216, 220, 0.11);
    g.restore();
    // Merrowed stitched gold-and-cream double border
    drawStitchBorder(g, shield, '#d9a441', 12, true);
    drawStitchBorder(g, shield.map(([px, py]) => [cx + (px - cx) * 0.92, cy + (py - cy) * 0.92]), '#efe5d0', 3, true);
    g.restore();
  }

  // =========================================================================
  // TILE B (256, 0, 256, 256): TEO RIGHT-CHEST PILOT CREST ("COSTA VERDE · LIMA")
  // =========================================================================
  {
    const cx = 384, cy = 128, R = 104;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.closePath();
    g.fillStyle = '#134954'; // deep Pacific teal twill
    g.fill();
    g.save();
    g.clip();

    // Inner sunset sky band + Costa Verde cliffs + Pacific sea
    const sky = g.createLinearGradient(cx, cy - R, cx, cy + 25);
    sky.addColorStop(0, '#123e4a');
    sky.addColorStop(0.65, '#1d5d6b');
    sky.addColorStop(1, '#d86428');
    g.fillStyle = sky;
    g.fillRect(cx - R, cy - R, R * 2, R * 1.25);

    // Golden Andean sun disk behind cliffs
    g.beginPath(); g.arc(cx, cy + 4, 34, 0, TAU);
    g.fillStyle = '#e7a944';
    g.fill();
    // Subtle sun rays
    g.strokeStyle = 'rgba(244,218,148,0.65)';
    g.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const a = -PI + (i / 8) * PI;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 39, cy + 4 + Math.sin(a) * 39);
      g.lineTo(cx + Math.cos(a) * 48, cy + 4 + Math.sin(a) * 48);
      g.stroke();
    }

    // Paraglider wing silhouette soaring high in cream & terracotta
    g.strokeStyle = '#f2e8d4';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy - 8, 44, -PI * 0.78, -PI * 0.22);
    g.stroke();
    g.strokeStyle = '#d95324';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy - 8, 44, -PI * 0.64, -PI * 0.36);
    g.stroke();
    // Glider lines & tiny pilot dot
    g.strokeStyle = 'rgba(242,232,212,0.85)';
    g.lineWidth = 1.6;
    for (const ang of [-PI * 0.72, -PI * 0.56, -PI * 0.44, -PI * 0.28]) {
      g.beginPath();
      g.moveTo(cx + Math.cos(ang) * 42, cy - 8 + Math.sin(ang) * 42);
      g.lineTo(cx, cy - 16);
      g.stroke();
    }
    g.fillStyle = '#102830';
    g.beginPath(); g.arc(cx, cy - 15, 4, 0, TAU); g.fill();

    // Miraflores stepped cliff silhouette
    g.fillStyle = '#243a3e';
    g.beginPath();
    g.moveTo(cx - R, cy + 28);
    g.lineTo(cx - 55, cy + 12);
    g.lineTo(cx - 24, cy + 16);
    g.lineTo(cx - 6, cy + 28);
    g.lineTo(cx + 35, cy + 18);
    g.lineTo(cx + R, cy + 26);
    g.lineTo(cx + R, cy + R);
    g.lineTo(cx - R, cy + R);
    g.closePath();
    g.fill();

    // Pacific wave crests in cream & turquoise
    g.fillStyle = '#103c48';
    g.fillRect(cx - R, cy + 28, R * 2, R);
    g.strokeStyle = '#efe5d0';
    g.lineWidth = 4;
    for (let row = 0; row < 2; row++) {
      const wy = cy + 40 + row * 14;
      g.beginPath();
      for (let wx = cx - 72; wx <= cx + 72; wx += 4) {
        const dy = Math.sin((wx - cx) * 0.12 + row * 1.4) * 3.5;
        wx === cx - 72 ? g.moveTo(wx, wy + dy) : g.lineTo(wx, wy + dy);
      }
      g.stroke();
    }

    // Outer navy-teal legend ring
    g.strokeStyle = '#0e2d35';
    g.lineWidth = 28;
    g.beginPath(); g.arc(cx, cy, R - 14, 0, TAU); g.stroke();

    // Curved typography around the ring
    g.fillStyle = '#f3e9d2';
    g.font = 'bold 19px sans-serif';
    drawArcText(g, 'COSTA VERDE', cx, cy, R - 15, -PI * 0.84, -PI * 0.16, false);
    g.fillStyle = '#f0a642';
    g.font = 'bold 17px sans-serif';
    drawArcText(g, 'LIMA · VUELO', cx, cy, R - 14, PI * 0.80, PI * 0.20, true);

    // Side Chakana stars on ring
    drawChakana(g, cx - R + 16, cy + 2, 7.5, '#e8762c');
    drawChakana(g, cx + R - 16, cy + 2, 7.5, '#e8762c');

    drawWeaveNoise(g, cx - R, cy - R, R * 2, R * 2, 0.11);
    g.restore();

    // Merrowed stitched burnt-orange + cream outer ring
    g.strokeStyle = '#d95823';
    g.lineWidth = 11;
    g.beginPath(); g.arc(cx, cy, R - 3, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 2.5;
    g.setLineDash([4, 5]);
    g.beginPath(); g.arc(cx, cy, R - 3, 0, TAU); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#efe5d0';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, cy, R - 27, 0, TAU); g.stroke();
    g.restore();
  }

  // =========================================================================
  // TILE C (512, 0, 256, 256): TEO LEFT-SLEEVE BADGE ("MALECÓN · 70M")
  // =========================================================================
  {
    const cx = 640, cy = 128;
    const hex: [number, number][] = [
      [640, 24], [736, 76], [736, 180], [640, 232], [544, 180], [544, 76],
    ];
    g.save();
    g.beginPath();
    hex.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.closePath();
    g.fillStyle = '#113a44';
    g.fill();
    g.save();
    g.clip();
    // Diagonal burnt-orange coastal stripe
    g.fillStyle = '#cf5221';
    g.beginPath();
    g.moveTo(530, 126); g.lineTo(750, 126); g.lineTo(750, 166); g.lineTo(530, 166); g.closePath();
    g.fill();
    // Cream divider lines
    g.fillStyle = '#f0e6d2';
    g.fillRect(530, 120, 220, 5);
    g.fillRect(530, 167, 220, 5);

    // Stylized soaring Condor / wing emblem above stripe
    g.fillStyle = '#e9b04a';
    g.beginPath();
    g.moveTo(cx, 74);
    g.lineTo(cx + 58, 92);
    g.lineTo(cx + 38, 104);
    g.lineTo(cx, 92);
    g.lineTo(cx - 38, 104);
    g.lineTo(cx - 58, 92);
    g.closePath();
    g.fill();
    drawChakana(g, cx, 102, 13, '#f0e6d2', '#113a44', '#cf5221');

    g.fillStyle = '#f4ecdb';
    g.font = 'bold 21px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('MALECÓN', cx, 147);
    g.fillStyle = '#f0c05a';
    g.font = 'bold 20px sans-serif';
    g.fillText('70M · PE', cx, 194);

    drawWeaveNoise(g, 530, 20, 220, 220, 0.11);
    g.restore();
    drawStitchBorder(g, hex, '#e39a38', 11, true);
    g.restore();
  }

  // =========================================================================
  // TILE D (768, 0, 256, 256): ENAMEL CHAKANA MEDALLION (LAPEL PIN & COLLAR CHARM)
  // =========================================================================
  {
    const cx = 896, cy = 128;
    drawChakana(g, cx, cy, 102, '#d8a647', '#8c6118');
    drawChakana(g, cx, cy, 82, '#8e1b26', '#f2cf78');
    // Turquoise inner inlay cross
    drawChakana(g, cx, cy, 46, '#1c7a82', '#f2cf78', '#d8a647');
    g.beginPath(); g.arc(cx, cy, 12, 0, TAU);
    g.fillStyle = '#f7df94'; g.fill();
  }

  // =========================================================================
  // TILE E (0, 256, 512, 128): MACA WOVEN ANDEAN FAJA / ARMBAND / PULSERA
  // =========================================================================
  drawWovenBand(g, 0, 256, 512, 128, weavePalette(weave.maca, {
    base: '#7a1924',    // deep crimson-guinda matching Maca's jacket
    edge: '#19253d',    // midnight navy selvedge matching her yoke
    stripe: '#d49a3a',  // Andean ochre gold
    primary: '#c9432a', // warm Peruvian terracotta-red
    accent: '#1f7b80',  // subtle coastal turquoise thread
    cream: '#f0e4cc',   // natural alpaca cream
  }));

  // =========================================================================
  // TILE F (0, 384, 512, 128): TEO WOVEN COASTAL AGUAYO / ARMBAND / PULSERA
  // =========================================================================
  drawWovenBand(g, 0, 384, 512, 128, weavePalette(weave.teo, {
    base: '#124954',    // deep Pacific teal matching Teo's windbreaker
    edge: '#0d2931',    // dark ocean selvedge
    stripe: '#e0a23b',  // golden sunset ochre
    primary: '#d45422', // Costa Verde burnt orange
    accent: '#9c222b',  // Peruvian crimson diamond accent
    cream: '#eee3cb',   // oatmeal heather cream
  }));

  // =========================================================================
  // TILE G1 (512, 256, 256, 256): MACA RALLY CHRONOGRAPH WATCH DIAL
  // =========================================================================
  {
    const cx = 640, cy = 384, R = 108;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#182132'; g.fill();
    g.beginPath(); g.arc(cx, cy, R - 12, 0, TAU); g.fillStyle = '#efe5cf'; g.fill();
    // Burgundy rally tachymeter quadrant
    g.strokeStyle = '#8b1e28'; g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, R - 18, -PI * 0.5, 0); g.stroke();
    // Hour ticks
    g.strokeStyle = '#1a2230'; g.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 30), cy + Math.sin(a) * (R - 30));
      g.lineTo(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15));
      g.stroke();
    }
    // Twin rally subdials
    for (const dx of [-34, 34]) {
      g.beginPath(); g.arc(cx + dx, cy + 4, 22, 0, TAU);
      g.fillStyle = '#202b3d'; g.fill();
      g.strokeStyle = '#d49a3a'; g.lineWidth = 2; g.stroke();
    }
    // Hands
    g.strokeStyle = '#141922'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 34, cy - 36); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 52, cy - 28); g.stroke();
    g.strokeStyle = '#b4222c'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(cx, cy + 16); g.lineTo(cx + 12, cy - 72); g.stroke();
    g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fillStyle = '#d49a3a'; g.fill();
    g.restore();
  }

  // =========================================================================
  // TILE G2 (768, 256, 256, 256): TEO ALTIMETER FLIGHT WATCH DIAL
  // =========================================================================
  {
    const cx = 896, cy = 384, R = 108;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#11191d'; g.fill();
    // Coastal teal & orange altitude ring
    g.strokeStyle = '#1c7c85'; g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, R - 18, PI * 0.75, TAU + PI * 0.25); g.stroke();
    g.strokeStyle = '#d95823'; g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, R - 18, -PI * 0.15, PI * 0.25); g.stroke();
    // Luminous ticks
    g.strokeStyle = '#ede3cc'; g.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 36), cy + Math.sin(a) * (R - 36));
      g.lineTo(cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22));
      g.stroke();
    }
    // Bold pilot hands
    g.strokeStyle = '#f2ead8'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 38, cy - 30); g.stroke();
    g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 24, cy - 62); g.stroke();
    g.strokeStyle = '#e5682a'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 46, cy + 36); g.stroke();
    g.beginPath(); g.arc(cx, cy, 8, 0, TAU); g.fillStyle = '#e5a43b'; g.fill();
    g.restore();
  }
}

// ---------------------------------------------------------------------------
// 2. Exact Body-Surface Raycasting & Bone-Local Mesh Builders
// ---------------------------------------------------------------------------
function toBone(ib: Float32Array, boneIdx: number, p: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * p[0] + ib[o + 1] * p[1] + ib[o + 2] * p[2] + ib[o + 3],
    ib[o + 4] * p[0] + ib[o + 5] * p[1] + ib[o + 6] * p[2] + ib[o + 7],
    ib[o + 8] * p[0] + ib[o + 9] * p[1] + ib[o + 10] * p[2] + ib[o + 11],
  ];
}

function dirToBone(ib: Float32Array, boneIdx: number, d: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * d[0] + ib[o + 1] * d[1] + ib[o + 2] * d[2],
    ib[o + 4] * d[0] + ib[o + 5] * d[1] + ib[o + 6] * d[2],
    ib[o + 8] * d[0] + ib[o + 9] * d[1] + ib[o + 10] * d[2],
  ];
}

function fromBone(ib: Float32Array, boneIdx: number, p: P3): P3 {
  // Inverse of orthonormal 3x4 invBind: R^T * (p - T)
  const o = boneIdx * 12;
  const x = p[0] - ib[o + 3], y = p[1] - ib[o + 7], z = p[2] - ib[o + 11];
  return [
    ib[o] * x + ib[o + 4] * y + ib[o + 8] * z,
    ib[o + 1] * x + ib[o + 5] * y + ib[o + 9] * z,
    ib[o + 2] * x + ib[o + 6] * y + ib[o + 10] * z,
  ];
}

function dirFromBone(ib: Float32Array, boneIdx: number, d: P3): P3 {
  const o = boneIdx * 12;
  return [
    ib[o] * d[0] + ib[o + 4] * d[1] + ib[o + 8] * d[2],
    ib[o + 1] * d[0] + ib[o + 5] * d[1] + ib[o + 9] * d[2],
    ib[o + 2] * d[0] + ib[o + 6] * d[1] + ib[o + 10] * d[2],
  ];
}

function norm3(v: P3): P3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross3(a: P3, b: P3): P3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Ray-triangle hit against body mesh (optionally filtering by bone ownership). Returns outermost hit along ray (smallest positive t). */
function rayBody(
  geo: BodyGeo,
  origin: P3,
  dir: P3,
  maxT: number,
  allowBones?: Set<number>,
): { p: P3; n: P3; t: number } | null {
  const { pos, idx, byBone } = geo;
  let bestT = maxT;
  let hitN: P3 | null = null;
  const checkTri = (i: number) => {
    const ia = idx[i], ib = idx[i + 1], ic = idx[i + 2];
    const ax = pos[ia * 3], ay = pos[ia * 3 + 1], az = pos[ia * 3 + 2];
    const e1x = pos[ib * 3] - ax, e1y = pos[ib * 3 + 1] - ay, e1z = pos[ib * 3 + 2] - az;
    const e2x = pos[ic * 3] - ax, e2y = pos[ic * 3 + 1] - ay, e2z = pos[ic * 3 + 2] - az;
    const px = dir[1] * e2z - dir[2] * e2y;
    const py = dir[2] * e2x - dir[0] * e2z;
    const pz = dir[0] * e2y - dir[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-8) return;
    const inv = 1 / det;
    const tx = origin[0] - ax, ty = origin[1] - ay, tz = origin[2] - az;
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < -1e-4 || u > 1 + 1e-4) return;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * inv;
    if (v < -1e-4 || u + v > 1 + 1e-4) return;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-4 && t < bestT) {
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      if (nx * dir[0] + ny * dir[1] + nz * dir[2] > 0) { nx = -nx; ny = -ny; nz = -nz; }
      bestT = t;
      hitN = [nx, ny, nz];
    }
  };
  if (allowBones) {
    for (const b of allowBones) {
      const list = byBone.get(b);
      if (list) for (let k = 0; k < list.length; k++) checkTri(list[k]);
    }
  } else {
    for (let i = 0; i < idx.length; i += 3) checkTri(i);
  }
  if (!hitN) return null;
  return {
    p: [origin[0] + dir[0] * bestT, origin[1] + dir[1] * bestT, origin[2] + dir[2] * bestT],
    n: hitN,
    t: bestT,
  };
}

/** Build a curved, beveled embroidered patch projected directly onto the character's jacket triangles, returned in target bone local space. */
function buildSurfacePatch(
  geo: BodyGeo,
  cls: SkelClass,
  boneIdx: number,
  centerM: P3,
  rightM: P3,
  upM: P3,
  outM: P3,
  width: number,
  height: number,
  uvRect: [number, number, number, number],
  matId: number,
  opts: { nu?: number; nv?: number; proud?: number; rim?: number; allow?: Set<number> } = {},
): MeshData {
  const nu = opts.nu ?? 10, nv = opts.nv ?? 10;
  const proud = opts.proud ?? 0.0032, rim = opts.rim ?? -0.0014;
  const rAxis = norm3(rightM), uAxis = norm3(upM), oAxis = norm3(outM);
  const pts: P3[] = [];
  const nrms: P3[] = [];
  const uvs: [number, number][] = [];
  const [u0, v0, uw, vh] = uvRect;

  for (let j = 0; j <= nv; j++) {
    const fv = j / nv;
    for (let i = 0; i <= nu; i++) {
      const fu = i / nu;
      const sx = (fu - 0.5) * width;
      const sy = (0.5 - fv) * height;
      const base: P3 = [
        centerM[0] + rAxis[0] * sx + uAxis[0] * sy,
        centerM[1] + rAxis[1] * sx + uAxis[1] * sy,
        centerM[2] + rAxis[2] * sx + uAxis[2] * sy,
      ];
      const org: P3 = [base[0] + oAxis[0] * 0.14, base[1] + oAxis[1] * 0.14, base[2] + oAxis[2] * 0.14];
      const hit = rayBody(geo, org, [-oAxis[0], -oAxis[1], -oAxis[2]], 0.24, opts.allow);
      const hp = hit ? hit.p : base;
      const hn = hit ? norm3([hit.n[0] * 0.65 + oAxis[0] * 0.35, hit.n[1] * 0.65 + oAxis[1] * 0.35, hit.n[2] * 0.65 + oAxis[2] * 0.35]) : oAxis;
      const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
      const lift = edge < 0.08 ? rim + (proud - rim) * (edge / 0.08) : proud;
      const lifted: P3 = [hp[0] + hn[0] * lift, hp[1] + hn[1] * lift, hp[2] + hn[2] * lift];
      pts.push(toBone(cls.ib, boneIdx, lifted));
      nrms.push(norm3(dirToBone(cls.ib, boneIdx, hn)));
      uvs.push([u0 + fu * uw, v0 + fv * vh]);
    }
  }

  const pos = new Float32Array(pts.length * 3);
  const nrm = new Float32Array(pts.length * 3);
  const uv = new Float32Array(pts.length * 2);
  for (let k = 0; k < pts.length; k++) {
    pos[k * 3] = pts[k][0]; pos[k * 3 + 1] = pts[k][1]; pos[k * 3 + 2] = pts[k][2];
    nrm[k * 3] = nrms[k][0]; nrm[k * 3 + 1] = nrms[k][1]; nrm[k * 3 + 2] = nrms[k][2];
    uv[k * 2] = uvs[k][0]; uv[k * 2 + 1] = uvs[k][1];
  }
  const idx: number[] = [];
  const W = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      // Check triangle winding against expected outward normal
      const pa = pts[a], pb = pts[b], pc = pts[c];
      const e1: P3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
      const e2: P3 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
      const cr = cross3(e1, e2);
      const dot = cr[0] * nrms[a][0] + cr[1] * nrms[a][1] + cr[2] * nrms[a][2];
      if (dot >= 0) { idx.push(a, b, d, a, d, c); }
      else { idx.push(a, d, b, a, c, d); }
    }
  }
  return { pos, nrm, uv, idx: new Uint32Array(idx), mat: matId };
}

/** Build a 360-degree surface-fitted band wrapping cleanly around a cylindrical bone (sleeve armband, wrist pulsera, or waist belt). */
function buildCylWrap(
  geo: BodyGeo,
  cls: SkelClass,
  boneIdx: number,
  xStart: number,
  xEnd: number,
  uvRect: [number, number, number, number],
  matId: number,
  opts: {
    segU?: number;
    segV?: number;
    proud?: number;
    rim?: number;
    maxR?: number;
    allow?: Set<number>;
    uRepeat?: number;
    padBack?: number;
  } = {},
): MeshData {
  const segU = opts.segU ?? 28, segV = opts.segV ?? 4;
  const proud = opts.proud ?? 0.0032, rim = opts.rim ?? -0.0012;
  const maxR = opts.maxR ?? 0.14;
  const [u0, v0, uw, vh] = uvRect;
  const uRep = opts.uRepeat ?? 1;

  // Sample radial hits around the bone X axis in bone-local frame
  const radii: number[][] = [];
  for (let j = 0; j <= segV; j++) {
    const fv = j / segV;
    const lx = xStart + (xEnd - xStart) * fv;
    const row: number[] = [];
    for (let i = 0; i < segU; i++) {
      const a = (i / segU) * TAU;
      const dy = Math.cos(a), dz = Math.sin(a);
      const orgL: P3 = [lx, dy * maxR, dz * maxR];
      const orgM = fromBone(cls.ib, boneIdx, orgL);
      const dirM = norm3(dirFromBone(cls.ib, boneIdx, [0, -dy, -dz]));
      const hit = rayBody(geo, orgM, dirM, maxR * 1.15, opts.allow);
      if (hit) {
        const hl = toBone(cls.ib, boneIdx, hit.p);
        row.push(Math.max(0.018, hl[1] * dy + hl[2] * dz));
      } else {
        row.push(NaN);
      }
    }
    // Fill any missing rays by neighbor interpolation + smooth radial profile
    const valid = row.filter(Number.isFinite);
    const fallback = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0.045;
    for (let i = 0; i < segU; i++) if (!Number.isFinite(row[i])) row[i] = fallback;
    const sm = row.slice();
    for (let i = 0; i < segU; i++) {
      const p = row[(i - 1 + segU) % segU], c = row[i], n = row[(i + 1) % segU];
      sm[i] = Math.max(c, (p + c * 2 + n) * 0.25);
    }
    radii.push(sm);
  }

  const pts: P3[] = [];
  const nrms: P3[] = [];
  const uvs: [number, number][] = [];
  for (let j = 0; j <= segV; j++) {
    const fv = j / segV;
    const lx = xStart + (xEnd - xStart) * fv;
    const isEdge = j === 0 || j === segV;
    const lift = isEdge ? rim : proud;
    for (let i = 0; i <= segU; i++) {
      const ii = i % segU;
      const a = (ii / segU) * TAU;
      const dy = Math.cos(a), dz = Math.sin(a);
      const r = radii[j][ii] + lift + (opts.padBack && dy < 0 ? opts.padBack * (-dy) : 0);
      pts.push([lx, dy * r, dz * r]);
      nrms.push([isEdge ? (j === 0 ? -0.35 : 0.35) : 0, dy, dz]);
      // Fold U cleanly inside tile bounds when repeating
      const fu = (i / segU) * uRep;
      const uWrapped = fu <= 1 ? fu : 1 - Math.abs(((fu % 2) + 2) % 2 - 1);
      uvs.push([u0 + uWrapped * uw, v0 + fv * vh]);
    }
  }

  const pos = new Float32Array(pts.length * 3);
  const nrm = new Float32Array(pts.length * 3);
  const uv = new Float32Array(pts.length * 2);
  for (let k = 0; k < pts.length; k++) {
    const nn = norm3(nrms[k]);
    pos[k * 3] = pts[k][0]; pos[k * 3 + 1] = pts[k][1]; pos[k * 3 + 2] = pts[k][2];
    nrm[k * 3] = nn[0]; nrm[k * 3 + 1] = nn[1]; nrm[k * 3 + 2] = nn[2];
    uv[k * 2] = uvs[k][0]; uv[k * 2 + 1] = uvs[k][1];
  }
  const idx: number[] = [];
  const W = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      const pa = pts[a], pb = pts[b], pc = pts[c];
      const e1: P3 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
      const e2: P3 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
      const cr = cross3(e1, e2);
      const dot = cr[0] * nrms[a][0] + cr[1] * nrms[a][1] + cr[2] * nrms[a][2];
      if (dot >= 0) { idx.push(a, b, d, a, d, c); }
      else { idx.push(a, d, b, a, c, d); }
    }
  }
  return { pos, nrm, uv, idx: new Uint32Array(idx), mat: matId };
}

/** Merge multiple MeshData parts (with potentially different materials) into one ModelHandle-ready list. */
function concatMeshes(parts: MeshData[]): MeshData[] {
  return parts.filter(m => m.idx.length > 0);
}

/** Build a small 3D accessory mesh anchored cleanly at a raycasted surface point on the body mesh. */
function orientToBone(cls: SkelClass, boneIdx: number, originM: P3, xM: P3, yM: P3, zM: P3) {
  const o = toBone(cls.ib, boneIdx, originM);
  const bx = norm3(dirToBone(cls.ib, boneIdx, xM));
  const by = norm3(dirToBone(cls.ib, boneIdx, yM));
  const bz = norm3(dirToBone(cls.ib, boneIdx, zM));
  return (p: P3): P3 => [
    o[0] + bx[0] * p[0] + by[0] * p[1] + bz[0] * p[2],
    o[1] + bx[1] * p[0] + by[1] * p[1] + bz[1] * p[2],
    o[2] + bx[2] * p[0] + by[2] * p[1] + bz[2] * p[2],
  ];
}

function transformMesh(m: MeshData, fn: (p: P3) => P3, nFn?: (n: P3) => P3): MeshData {
  const pos = new Float32Array(m.pos.length);
  const srcN = m.nrm as Float32Array;
  const nrm = new Float32Array(srcN.length);
  const o0 = fn([0, 0, 0]);
  const dx = fn([1, 0, 0]).map((v, i) => v - o0[i]) as P3;
  const dy = fn([0, 1, 0]).map((v, i) => v - o0[i]) as P3;
  const dz = fn([0, 0, 1]).map((v, i) => v - o0[i]) as P3;
  const rotN = nFn ?? ((n: P3) => norm3([
    dx[0] * n[0] + dy[0] * n[1] + dz[0] * n[2],
    dx[1] * n[0] + dy[1] * n[1] + dz[1] * n[2],
    dx[2] * n[0] + dy[2] * n[1] + dz[2] * n[2],
  ]));
  for (let i = 0; i < pos.length; i += 3) {
    const p = fn([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
    pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2];
    const nn = rotN([srcN[i], srcN[i + 1], srcN[i + 2]]);
    nrm[i] = nn[0]; nrm[i + 1] = nn[1]; nrm[i + 2] = nn[2];
  }
  return { ...m, pos, nrm };
}

/** Build a textured flat/beveled circular disc (for watch dial or enamel pin face) in local XY plane (+Z out). */
function discMesh(radius: number, z: number, uvRect: [number, number, number, number], matId: number, seg = 20): MeshData {
  const [u0, v0, uw, vh] = uvRect;
  const pos = new Float32Array((seg + 1) * 3);
  const nrm = new Float32Array((seg + 1) * 3);
  const uv = new Float32Array((seg + 1) * 2);
  pos[2] = z; nrm[2] = 1; uv[0] = u0 + uw * 0.5; uv[1] = v0 + vh * 0.5;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a), k = i + 1;
    pos[k * 3] = c * radius; pos[k * 3 + 1] = s * radius; pos[k * 3 + 2] = z;
    nrm[k * 3 + 2] = 1;
    uv[k * 2] = u0 + (0.5 + c * 0.48) * uw;
    uv[k * 2 + 1] = v0 + (0.5 - s * 0.48) * vh;
  }
  const idx = new Uint32Array(seg * 3);
  for (let i = 0; i < seg; i++) {
    idx[i * 3] = 0; idx[i * 3 + 1] = i + 1; idx[i * 3 + 2] = ((i + 1) % seg) + 1;
  }
  return { pos, nrm, uv, idx, mat: matId };
}

/** Build a small quad in local XY plane (+Z out) mapped to uvRect. */
function quadMesh(hw: number, hh: number, z: number, uvRect: [number, number, number, number], matId: number): MeshData {
  const [u0, v0, uw, vh] = uvRect;
  return {
    pos: new Float32Array([-hw, -hh, z, hw, -hh, z, hw, hh, z, -hw, hh, z]),
    nrm: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uv: new Float32Array([u0, v0 + vh, u0 + uw, v0 + vh, u0 + uw, v0, u0, v0]),
    idx: new Uint32Array([0, 1, 2, 0, 2, 3]),
    mat: matId,
  };
}

// ---------------------------------------------------------------------------
// 3. Hero Styling Manager (attached to ActorService)
// ---------------------------------------------------------------------------
export class HeroStyling {
  private geo = new Map<LeadId, BodyGeo>();
  private parts = new Map<LeadId, HeroPart[]>();
  private worn = new Map<Human, HeroRec[]>();
  private sign: Sign | null = null;
  private rectKey = '';
  private mats: Record<string, number> | null = null;

  private weave: Record<LeadId, Weave> = { maca: 'propio', teo: 'propio' };
  private detail: Record<LeadId, Detail> = { maca: 'todo', teo: 'todo' };

  constructor(private ctx: Ctx, private svc: any) {}

  /** Textile colours and amount of accessories chosen in the character creator. null = the signature look. */
  setStyle(lead: LeadId, me: Persona | null) {
    const weave = me?.weave ?? 'propio', detail = me?.detail ?? 'todo';
    if (this.weave[lead] !== weave) {
      this.weave[lead] = weave;
      if (this.sign) this.ctx.signs?.touch(this.sign);
    }
    this.detail[lead] = detail;
  }

  /** Called by Cast.load() when maca.gmdl or teo.gmdl is parsed, before registration finishes. */
  registerMesh(name: string, g: { meta: any; arr: Record<string, any> }) {
    if (name !== 'maca' && name !== 'teo') return;
    if (this.geo.has(name)) return;
    const p0 = g.meta?.models?.[0]?.lods?.[0]?.prims?.[0];
    if (!p0 || !g.arr?.pos || !g.arr?.idx || !g.arr?.jnt || !g.arr?.wgt) return;
    const bv = p0.baseVertex, nv = p0.vertexCount, fi = p0.firstIndex, ni = p0.indexCount;
    const pos = new Float32Array(nv * 3);
    pos.set(g.arr.pos.subarray(bv * 3, (bv + nv) * 3));
    const jnt = new Uint8Array(nv * 4);
    jnt.set(g.arr.jnt.subarray(bv * 4, (bv + nv) * 4));
    const wgt = new Uint8Array(nv * 4);
    wgt.set(g.arr.wgt.subarray(bv * 4, (bv + nv) * 4));
    const idx = new Uint32Array(ni);
    for (let i = 0; i < ni; i++) idx[i] = g.arr.idx[fi + i];
    const byBone = new Map<number, number[]>();
    const add = (b: number, tri: number) => {
      let a = byBone.get(b);
      if (!a) byBone.set(b, a = []);
      if (a[a.length - 1] !== tri) a.push(tri);
    };
    for (let i = 0; i < ni; i += 3) {
      const ia = idx[i], ib = idx[i + 1], ic = idx[i + 2];
      if (wgt[ia * 4] > 60) add(jnt[ia * 4], i);
      if (wgt[ib * 4] > 60) add(jnt[ib * 4], i);
      if (wgt[ic * 4] > 60) add(jnt[ic * 4], i);
    }
    this.geo.set(name, { pos, idx, jnt, wgt, byBone });
  }

  private ensureAtlas() {
    if (this.sign || !this.ctx.signs || !this.ctx.gfx?.scene) return;
    this.sign = this.ctx.signs.add({
      pos: [0, 0, 0],
      quat: [0, 0, 0, 1],
      w: ATLAS_W / 1024,
      h: ATLAS_H / 1024,
      res: 1024,
      dist: 1e9,
      kind: 'cut',
      paint: (g, w, h) => paintHeroAtlas(g, w, h, this.weave),
    });
  }

  private ensureMats(): Record<string, number> {
    if (this.mats) return this.mats;
    const M = this.ctx.gfx.mats;
    const def = (name: string, d: any) => M.define({ name: 'hero/' + name, ...d });
    this.mats = {
      patch: def('patch', { shading: 'cloth', roughness: 0.82, alphaMode: 'mask', alphaCutoff: 0.42, flags: MF.DYN }),
      textile: def('textile', { shading: 'cloth', roughness: 0.88, flags: MF.DYN }),
      enamel: def('enamel', { roughness: 0.24, metalness: 0.25, clearcoat: 0.8, alphaMode: 'mask', alphaCutoff: 0.42, flags: MF.DYN }),
      dial: def('dial', { roughness: 0.16, clearcoat: 0.9, flags: MF.DYN }),
      brass: def('brass', { baseColor: [0.76, 0.56, 0.22, 1], roughness: 0.28, metalness: 0.92 }),
      silver: def('silver', { baseColor: [0.68, 0.70, 0.72, 1], roughness: 0.26, metalness: 0.94 }),
      titanium: def('titanium', { baseColor: [0.34, 0.37, 0.40, 1], roughness: 0.32, metalness: 0.86 }),
      leather: def('leather', { baseColor: [0.10, 0.055, 0.032, 1], roughness: 0.58, metalness: 0.02 }),
      leatherDark: def('leatherDark', { baseColor: [0.032, 0.024, 0.022, 1], roughness: 0.55, metalness: 0.02 }),
      cord: def('cord', { baseColor: [0.045, 0.036, 0.030, 1], roughness: 0.85 }),
      tortoise: def('tortoise', { baseColor: [0.12, 0.055, 0.022, 1], roughness: 0.18, clearcoat: 0.85 }),
      lens: def('lens', { baseColor: [0.08, 0.045, 0.02, 1], roughness: 0.08, metalness: 0.25, clearcoat: 1.0 }),
      steel: def('steel', { baseColor: [0.58, 0.60, 0.63, 1], roughness: 0.25, metalness: 0.95 }),
      crimsonThread: def('crimsonThread', { baseColor: [0.46, 0.07, 0.09, 1], roughness: 0.86 }),
      tealThread: def('tealThread', { baseColor: [0.05, 0.26, 0.30, 1], roughness: 0.86 }),
      goldThread: def('goldThread', { baseColor: [0.72, 0.46, 0.12, 1], roughness: 0.75 }),
    };
    return this.mats;
  }

  private buildLead(lead: LeadId): HeroPart[] | null {
    const existing = this.parts.get(lead);
    if (existing) return existing;
    const geo = this.geo.get(lead);
    if (!geo || !SK?.classes) return null;
    this.ensureAtlas();
    const m = this.ensureMats();
    const S = this.ctx.gfx.scene;
    const cls = SK.classes[lead === 'maca' ? 'f' : 'm'];
    const reg = (name: string, meshes: MeshData[], dist = [48]): ModelHandle =>
      S.registerModel(`hero/${lead}/${name}`, [concatMeshes(meshes)], dist);

    const out: HeroPart[] = [];
    const uvOf = (x: number, y: number, w: number, h: number): [number, number, number, number] =>
      [x / ATLAS_W, y / ATLAS_H, w / ATLAS_W, h / ATLAS_H];

    if (lead === 'maca') {
      const armLSet = new Set<number>([J.upperarm_l, J.uptwist_l]);
      const armRSet = new Set<number>([J.upperarm_r, J.uptwist_r]);
      const wristLSet = new Set<number>([J.foretwist_l, J.forearm_l, J.hand_l]);
      const wristRSet = new Set<number>([J.foretwist_r, J.forearm_r, J.hand_r]);
      const torsoSet = new Set<number>([J.spine3, J.spine2, J.clavicle_l, J.clavicle_r]);
      const pelvisSet = new Set<number>([J.pelvis, J.spine1, J.thigh_l, J.thigh_r]);

      // 1) Left upper-sleeve embroidered "LIMA · RUTA SUR 07" Rally Shield Patch (sits cleanly on red sleeve below white chevron)
      {
        const b = J.upperarm_l;
        const cM = fromBone(cls.ib, b, [0.162, 0.0, 0.052]);
        const alongM = norm3(dirFromBone(cls.ib, b, [1, 0, 0])); // down sleeve
        const outM = norm3(dirFromBone(cls.ib, b, [0, 0.12, 1])); // outer deltoid facing outward/slightly forward
        const rightM = norm3(cross3(outM, alongM));
        const upM: P3 = [-alongM[0], -alongM[1], -alongM[2]];
        const patch = buildSurfacePatch(geo, cls, b, cM, rightM, upM, outM, 0.076, 0.082, uvOf(0, 0, 256, 256), m.patch, {
          nu: 9, nv: 9, proud: 0.0032, rim: -0.0012, allow: armLSet,
        });
        out.push({ bone: 'upperarm_l', model: reg('sleeve_patch_l', [patch]), dyn: true, hideFP: false, group: 'jacket' });
      }

      // 2) Right upper-sleeve handwoven Peruvian Guarda Andina armband (cleanly covers sleeve band below white stripe)
      {
        const band = buildCylWrap(geo, cls, J.upperarm_r, 0.144, 0.184, uvOf(0, 256, 512, 128), m.textile, {
          segU: 26, segV: 4, proud: 0.0030, rim: -0.0012, maxR: 0.095, allow: armRSet, uRepeat: 1,
        });
        out.push({ bone: 'upperarm_r', model: reg('armband_r', [band]), dyn: true, hideFP: false, group: 'jacket' });
      }

      // 3) Collar Brass & Enamel Andean Chakana Lapel Pin on left navy collar (near face!)
      {
        const b = J.spine3;
        const hit = rayBody(geo, [0.064, 1.418, 0.18], [0, -0.15, -1], 0.30, torsoSet);
        const hp: P3 = hit ? [hit.p[0] + hit.n[0] * 0.0022, hit.p[1] + hit.n[1] * 0.0022, hit.p[2] + hit.n[2] * 0.0022] : [0.064, 1.418, 0.032];
        const hn = hit ? hit.n : norm3([0.28, 0.35, 0.89]);
        const rx = norm3(cross3([0, 1, 0], hn));
        const ry = norm3(cross3(hn, rx));
        const xform = orientToBone(cls, b, hp, rx, ry, hn);
        const k = new Kit();
        k.at(0, 0, 0.0012).lathe([[0, -0.0016], [0.0115, -0.0016], [0.0125, 0], [0.0112, 0.0018], [0, 0.0018]], 16, m.brass);
        // Rotate lathe (which is around Y) to align with +Z outward normal
        const backing = transformMesh(k.mesh(), p => xform([p[0], p[2], p[1]]));
        const face = transformMesh(quadMesh(0.013, 0.013, 0.0034, uvOf(768, 0, 256, 256), m.enamel), xform);
        out.push({ bone: 'spine3', model: reg('collar_pin', [backing, face]), dyn: true, hideFP: true, group: 'always' });
      }

      // 4) Left wrist handwoven Peruvian pulsera bracelet (on foretwist_l)
      {
        const pulsera = buildCylWrap(geo, cls, J.foretwist_l, 0.068, 0.094, uvOf(0, 256, 512, 128), m.textile, {
          segU: 22, segV: 3, proud: 0.0035, rim: -0.0008, maxR: 0.075, allow: wristLSet, uRepeat: 1,
        });
        out.push({ bone: 'foretwist_l', model: reg('pulsera_l', [pulsera]), dyn: true, hideFP: false, group: 'always' });
      }

      // 5) Right wrist sleek vintage rally chronograph watch (at cuff/wrist edge on foretwist_r)
      {
        const b = J.foretwist_r;
        const strap = buildCylWrap(geo, cls, b, 0.096, 0.114, uvOf(0, 256, 512, 128), m.leatherDark, {
          segU: 20, segV: 3, proud: 0.0024, rim: -0.0006, maxR: 0.072, allow: wristRSet,
        });
        const dialOrgM = fromBone(cls.ib, b, [0.105, 0.0, -0.09]);
        const dialDirM = norm3(dirFromBone(cls.ib, b, [0, 0, 1]));
        const hit = rayBody(geo, dialOrgM, dialDirM, 0.12, wristRSet);
        const pL = hit ? toBone(cls.ib, b, hit.p) : ([0.105, 0.0, -0.032] as P3);
        const outL: P3 = [0, 0, -1];
        const k = new Kit();
        k.lathe([[0, 0], [0.0155, 0], [0.0162, 0.0022], [0.0150, 0.0054], [0.0128, 0.0058], [0, 0.0058]], 18, m.steel);
        k.at(0.0168, 0.0028, 0, 0, 0, PI / 2).lathe([[0, -0.0016], [0.0022, -0.0016], [0.0022, 0.0020], [0, 0.0020]], 10, m.brass);
        const toWrist = (p: P3): P3 => [pL[0] + p[0], pL[1] + p[2], pL[2] + outL[2] * (p[1] + 0.0012)];
        const bezel = transformMesh(k.mesh(), toWrist);
        const face = transformMesh(discMesh(0.0130, 0.0061, uvOf(512, 256, 256, 256), m.dial, 18), p => [pL[0] + p[0], pL[1] + p[1], pL[2] - p[2] - 0.0012]);
        out.push({ bone: 'foretwist_r', model: reg('watch_r', [strap, bezel, face]), dyn: true, hideFP: false, group: 'always' });
      }

      // 6) Tailored Peruvian Faja Waist Belt (at natural jean waistband) + Slim Contoured Co-Driver Hip Pouch (on pelvis)
      {
        const b = J.pelvis;
        // Seated cleanly right where the grey undershirt meets her dark jeans waistband (y ≈ 0.942..0.978)
        const belt = buildCylWrap(geo, cls, b, 0.020, 0.056, uvOf(0, 256, 512, 128), m.textile, {
          segU: 34, segV: 4, proud: 0.0046, rim: -0.0015, maxR: 0.24, allow: pelvisSet, uRepeat: 2,
        });
        const frontHit = rayBody(geo, [0, 0.961, 0.24], [0, 0, -1], 0.30, pelvisSet);
        const fM: P3 = frontHit ? [frontHit.p[0], frontHit.p[1], frontHit.p[2] + 0.005] : [0, 0.961, 0.104];
        const fXform = orientToBone(cls, b, fM, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        const bk = new Kit();
        bk.box(0.024, 0.0185, 0.0038, m.brass, 0.0018);
        bk.box(0.014, 0.011, 0.0044, m.leatherDark, 0.001);
        bk.box(0.0026, 0.013, 0.0050, m.brass, 0.0008, -0.005, 0, 0);
        const buckle = transformMesh(bk.mesh(), fXform);

        // Slim contoured weathered-espresso leather co-driver hip pouch on right hip + subtle woven fob
        const hipHit = rayBody(geo, [-0.28, 0.945, 0.11], [0.92, 0, -0.39], 0.30, pelvisSet);
        const hM: P3 = hipHit ? [hipHit.p[0] + hipHit.n[0] * 0.011, hipHit.p[1] - 0.022, hipHit.p[2] + hipHit.n[2] * 0.011] : [-0.168, 0.92, 0.042];
        const hOut = hipHit ? norm3([hipHit.n[0], 0, hipHit.n[2]]) : norm3([-0.92, 0, 0.39]);
        const hFwd = norm3(cross3([0, 1, 0], hOut));
        const hXform = orientToBone(cls, b, hM, hFwd, [0, 1, 0], hOut);
        const pk = new Kit();
        // Rounded slim saddle-pouch silhouette via smooth curved sheets
        pk.sheet(12, 8, (u, v) => {
          const a = (u - 0.5) * PI;
          const x = Math.sin(a) * 0.042;
          const y = 0.044 - v * 0.088;
          const taper = 1 - 0.18 * Math.pow(Math.max(0, v - 0.5) * 2, 2);
          const bulge = Math.cos(a) * Math.sin(v * PI) * 0.005;
          return [x * taper, y, 0.009 * Math.cos(a) + bulge];
        }, m.leatherDark, { two: true });
        // Back leather panel hugging hip
        pk.box(0.038, 0.044, 0.005, m.leatherDark, 0.003, 0, 0, -0.004);
        // Contoured rounded flap & antique brass snap clasp
        pk.box(0.039, 0.021, 0.0045, m.leather, 0.0035, 0, 0.023, 0.011);
        pk.at(0, 0.010, 0.0155, PI / 2).lathe([[0, 0], [0.0055, 0], [0.0055, 0.0028], [0, 0.0032]], 12, m.brass);
        // Subtle brass D-ring + short dark crimson leather/woven key loop
        pk.at();
        pk.tube([[0.036, 0.030, 0.008], [0.043, 0.008, 0.012], [0.041, -0.018, 0.010]], 0.0024, 6, m.crimsonThread);
        pk.at(0.041, -0.020, 0.010).ball(0.0042, 0.0055, 0.0042, 8, m.brass);
        const pouch = transformMesh(pk.mesh(), hXform);
        // Slim woven Peruvian accent stripe across pouch flap
        const flapStripe = transformMesh(quadMesh(0.035, 0.0068, 0.0160, uvOf(0, 256, 512, 128), m.textile), hXform);

        out.push({ bone: 'pelvis', model: reg('faja_belt', [belt, buckle]), dyn: true, hideFP: true, group: 'casual' });
        out.push({ bone: 'pelvis', model: reg('hip_pouch', [pouch, flapStripe]), dyn: true, hideFP: true, group: 'casual' });
      }
    } else {
      // =====================================================================
      // TEO ZÁRATE (Costa Verde Tandem Paraglider Pilot · Miraflores Malecón)
      // =====================================================================
      const armLSet = new Set<number>([J.upperarm_l, J.uptwist_l]);
      const armRSet = new Set<number>([J.upperarm_r, J.uptwist_r]);
      const wristLSet = new Set<number>([J.foretwist_l, J.forearm_l, J.hand_l]);
      const wristRSet = new Set<number>([J.foretwist_r, J.forearm_r, J.hand_r]);
      const torsoSet = new Set<number>([J.spine3, J.spine2, J.clavicle_l, J.clavicle_r]);
      const pelvisSet = new Set<number>([J.pelvis, J.spine1, J.thigh_l, J.thigh_r]);

      // 1) Right-Chest Circular Embroidered "COSTA VERDE · LIMA · VUELO" Pilot Crest (cleanly seated on upper teal yoke above orange chevron!)
      {
        const b = J.spine3;
        const cM: P3 = [-0.092, 1.448, 0.11];
        const hit = rayBody(geo, [cM[0], cM[1], 0.25], [0, -0.15, -1], 0.30, torsoSet);
        const outM = hit ? norm3([hit.n[0] * 0.55 - 0.15, hit.n[1] * 0.55 + 0.22, hit.n[2] * 0.55 + 0.82]) : norm3([-0.28, 0.34, 0.90]);
        const rightM = norm3(cross3([0, 1, 0], outM));
        const upM = norm3(cross3(outM, rightM));
        const patch = buildSurfacePatch(geo, cls, b, cM, rightM, upM, outM, 0.068, 0.068, uvOf(256, 0, 256, 256), m.patch, {
          nu: 9, nv: 9, proud: 0.0034, rim: -0.0012, allow: torsoSet,
        });
        out.push({ bone: 'spine3', model: reg('chest_crest', [patch]), dyn: true, hideFP: true, group: 'jacket' });
      }

      // 2) Left upper-sleeve embroidered "MALECÓN · 70M · PE" Coastal Glider Patch
      {
        const b = J.upperarm_l;
        const cM = fromBone(cls.ib, b, [0.155, 0.0, 0.06]);
        const alongM = norm3(dirFromBone(cls.ib, b, [1, 0, 0]));
        const outM = norm3(dirFromBone(cls.ib, b, [0, 0.06, 1]));
        const rightM = norm3(cross3(outM, alongM));
        const upM: P3 = [-alongM[0], -alongM[1], -alongM[2]];
        const patch = buildSurfacePatch(geo, cls, b, cM, rightM, upM, outM, 0.076, 0.078, uvOf(512, 0, 256, 256), m.patch, {
          nu: 9, nv: 9, proud: 0.0036, rim: -0.0012, allow: armLSet,
        });
        out.push({ bone: 'upperarm_l', model: reg('sleeve_patch_l', [patch]), dyn: true, hideFP: false, group: 'jacket' });
      }

      // 3) Right upper-sleeve handwoven Peruvian Coastal Aguayo armband
      {
        const band = buildCylWrap(geo, cls, J.upperarm_r, 0.140, 0.184, uvOf(0, 384, 512, 128), m.textile, {
          segU: 28, segV: 4, proud: 0.0034, rim: -0.0012, maxR: 0.115, allow: armRSet, uRepeat: 1,
        });
        out.push({ bone: 'upperarm_r', model: reg('armband_r', [band]), dyn: true, hideFP: false, group: 'jacket' });
      }

      // 4) Woven Peruvian Costa Verde Zipper-Pull Tab at center hoodie zip + Silver-Enamel Chakana Collar Pin (eyes & face 100% open!)
      {
        const b = J.spine3;
        const zHit = rayBody(geo, [0.0, 1.464, 0.25], [0, -0.20, -1], 0.30, torsoSet);
        const zp: P3 = zHit ? [zHit.p[0] + zHit.n[0] * 0.0045, zHit.p[1] + zHit.n[1] * 0.0045, zHit.p[2] + zHit.n[2] * 0.0045] : [0.0, 1.464, 0.105];
        const zn = zHit ? norm3([0, zHit.n[1] * 0.4 + 0.25, zHit.n[2] * 0.8 + 0.25]) : norm3([0, 0.35, 0.94]);
        const zrx = norm3(cross3([0, 1, 0], zn));
        const zry = norm3(cross3(zn, zrx));
        const zXform = orientToBone(cls, b, zp, zrx, zry, zn);

        const zk = new Kit();
        // Brushed titanium zipper slider & short woven aguayo pull tab
        zk.box(0.0055, 0.0075, 0.0032, m.titanium, 0.0012, 0, 0.003, 0.002);
        zk.box(0.0058, 0.018, 0.0020, m.tealThread, 0.0008, 0, -0.015, 0.0035);
        zk.box(0.0064, 0.0035, 0.0026, m.brass, 0.0006, 0, -0.032, 0.0036);
        const zFace = transformMesh(quadMesh(0.0054, 0.015, 0.0058, uvOf(0, 384, 256, 128), m.textile), zXform);
        const zipPull = transformMesh(zk.mesh(), zXform);

        // Silver-enamel Chakana pin clipped onto left hoodie upper teal yoke (above trazo fino)
        const pinHit = rayBody(geo, [0.072, 1.462, 0.24], [0, -0.25, -1], 0.30, torsoSet);
        const pp: P3 = pinHit ? [pinHit.p[0] + pinHit.n[0] * 0.0024, pinHit.p[1] + pinHit.n[1] * 0.0024, pinHit.p[2] + pinHit.n[2] * 0.0024] : [0.072, 1.462, 0.088];
        const pn = pinHit ? pinHit.n : norm3([0.2, 0.45, 0.87]);
        const prx = norm3(cross3([0, 1, 0], pn));
        const pry = norm3(cross3(pn, prx));
        const pXform = orientToBone(cls, b, pp, prx, pry, pn);
        const pk = new Kit();
        pk.at(0, 0, 0.0012).lathe([[0, -0.0015], [0.0110, -0.0015], [0.0120, 0], [0.0108, 0.0016], [0, 0.0016]], 14, m.silver);
        const pinBack = transformMesh(pk.mesh(), p => pXform([p[0], p[2], p[1]]));
        const pinFace = transformMesh(quadMesh(0.0126, 0.0126, 0.0032, uvOf(768, 0, 256, 256), m.enamel), pXform);

        out.push({ bone: 'spine3', model: reg('zip_pull', [zipPull, zFace]), dyn: true, hideFP: true, group: 'jacket' });
        out.push({ bone: 'spine3', model: reg('collar_chakana', [pinBack, pinFace]), dyn: true, hideFP: true, group: 'always' });
      }

      // 5) Left wrist sleek titanium altimeter flight watch (at cuff/wrist edge on foretwist_l)
      {
        const b = J.foretwist_l;
        const strap = buildCylWrap(geo, cls, b, 0.098, 0.118, uvOf(0, 384, 512, 128), m.leatherDark, {
          segU: 20, segV: 3, proud: 0.0024, rim: -0.0006, maxR: 0.082, allow: wristLSet,
        });
        const dialOrgM = fromBone(cls.ib, b, [0.108, 0.0, 0.10]);
        const dialDirM = norm3(dirFromBone(cls.ib, b, [0, 0, -1]));
        const hit = rayBody(geo, dialOrgM, dialDirM, 0.14, wristLSet);
        const pL = hit ? toBone(cls.ib, b, hit.p) : ([0.108, 0.0, 0.036] as P3);
        const k = new Kit();
        k.lathe([[0, 0], [0.0175, 0], [0.0185, 0.0026], [0.0172, 0.0064], [0.0145, 0.0068], [0, 0.0068]], 18, m.titanium);
        k.at(0.0192, 0.0034, 0, 0, 0, PI / 2).lathe([[0, -0.0016], [0.0026, -0.0016], [0.0026, 0.0024], [0, 0.0024]], 10, m.brass);
        const toWrist = (p: P3): P3 => [pL[0] + p[0], pL[1] + p[2], pL[2] + (p[1] + 0.0014)];
        const bezel = transformMesh(k.mesh(), toWrist);
        const face = transformMesh(discMesh(0.0148, 0.0072, uvOf(768, 256, 256, 256), m.dial, 18), p => [pL[0] + p[0], pL[1] + p[1], pL[2] + p[2] + 0.0014]);
        out.push({ bone: 'foretwist_l', model: reg('altimeter_watch', [strap, bezel, face]), dyn: true, hideFP: false, group: 'always' });
      }

      // 6) Right wrist handwoven Peruvian coastal pulsera (on foretwist_r)
      {
        const pulsera = buildCylWrap(geo, cls, J.foretwist_r, 0.072, 0.098, uvOf(0, 384, 512, 128), m.textile, {
          segU: 22, segV: 3, proud: 0.0035, rim: -0.0008, maxR: 0.082, allow: wristRSet, uRepeat: 1,
        });
        out.push({ bone: 'foretwist_r', model: reg('pulsera_r', [pulsera]), dyn: true, hideFP: false, group: 'always' });
      }

      // 7) Right-hip brushed-titanium paraglider carabiner + woven Peruvian wind-tell ribbon (on pelvis)
      {
        const b = J.pelvis;
        const hipHit = rayBody(geo, [-0.30, 0.925, 0.14], [0.90, 0, -0.44], 0.32, pelvisSet);
        const hM: P3 = hipHit ? [hipHit.p[0] + hipHit.n[0] * 0.010, hipHit.p[1], hipHit.p[2] + hipHit.n[2] * 0.010] : [-0.195, 0.92, 0.055];
        const hOut = hipHit ? norm3([hipHit.n[0], 0, hipHit.n[2]]) : norm3([-0.90, 0, 0.44]);
        const hFwd = norm3(cross3([0, 1, 0], hOut));
        const hXform = orientToBone(cls, b, hM, hFwd, [0, 1, 0], hOut);

        const ck = new Kit();
        // Sleek brushed titanium paraglider carabiner loop
        const ring: P3[] = [];
        for (let i = 0; i <= 18; i++) {
          const a = (i / 18) * TAU;
          ring.push([Math.sin(a) * 0.016, -0.022 + Math.cos(a) * 0.027, 0.003]);
        }
        ck.tube(ring, 0.0034, 7, m.titanium, false);
        // Brass screw-lock gate sleeve
        ck.tube([[0.016, -0.012, 0.003], [0.016, -0.032, 0.003]], 0.0046, 8, m.brass, true);
        // Woven coastal wind-tell ribbon hanging beneath carabiner (curved slightly in coastal breeze)
        const rib = new Kit();
        rib.sheet(2, 8, (u, v) => {
          const w = (u - 0.5) * 0.020;
          const y = -0.054 - v * 0.115;
          const sway = Math.sin(v * PI * 1.1) * 0.010;
          return [w, y, 0.005 + sway];
        }, m.textile, { su: 0, sv: 0, two: true });
        // Remap ribbon UVs explicitly to Tile F (Teo woven aguayo)
        const ribMesh = rib.mesh();
        const [u0, v0, uw, vh] = uvOf(0, 384, 512, 128);
        const uv = ribMesh.uv;
        for (let i = 0; i < ribMesh.pos.length / 3; i++) {
          const y = ribMesh.pos[i * 3 + 1];
          const x = ribMesh.pos[i * 3];
          const fu = Math.min(1, Math.max(0, (-0.054 - y) / 0.115));
          const fv = Math.min(1, Math.max(0, (x + 0.010) / 0.020));
          uv[i * 2] = u0 + fu * uw * 0.5;
          uv[i * 2 + 1] = v0 + fv * vh;
        }
        const carabiner = transformMesh(ck.mesh(), hXform);
        const ribbon = transformMesh(ribMesh, hXform);
        out.push({ bone: 'pelvis', model: reg('carabiner_ribbon', [carabiner, ribbon]), dyn: true, hideFP: true, group: 'casual' });
      }
    }

    this.parts.set(lead, out);
    return out;
  }

  /** Attach signature Peruvian Lima styling to Maca or Teo once their body model is resident. */
  ensure(h: Human) {
    const lead = (h.av?.name === 'maca' || h.av?.name === 'teo') ? h.av.name as LeadId : null;
    if (!lead || h.removed || this.worn.has(h)) return;
    const parts = this.buildLead(lead);
    if (!parts) return;
    const list: HeroRec[] = [];
    for (const p of parts) {
      const att = this.svc.attach(h, p.model, p.bone, [0, 0, 0], [0, 0, 0, 1], h.scale);
      att.hideFP = p.hideFP;
      list.push({ att, dyn: p.dyn, group: p.group });
    }
    this.worn.set(h, list);
    this.syncOutfit(h, lead, h.outfit ?? 'casual');
    this.bindAtlas(list);
    // A cutscene may bring the other lead as an ordinary actor, without the wardrobe. A created character looks the same there.
    const W = (this.ctx.player as any)?.wardrobe;
    if (!h.outfit && W?.identity?.of(lead)) W.paint(h, lead, (this.ctx.player as any).leads[lead].outfit);
  }

  /** Adapt accessory visibility cleanly across outfits (e.g. refined formal wear in 'gala'). */
  syncOutfit(h: Human, who: string, outfit: string) {
    const list = this.worn.get(h);
    if (!list) return;
    const detail = this.detail[who as LeadId] ?? 'todo';
    const formal = outfit === 'gala' || detail === 'sobrio';
    for (const r of list) {
      r.att.visible = detail !== 'nada' && (!formal || r.group === 'always');
    }
  }

  private bindAtlas(list: HeroRec[]) {
    const r = this.sign?.rect;
    if (!r) return;
    const S = this.ctx.gfx.scene;
    const w0 = r.x | (r.y << 16);
    const w1 = (r.w | (r.h << 13) | (r.l << 26)) >>> 0;
    for (const rec of list) {
      if (!rec.dyn || rec.att.inst < 0) continue;
      S.setFlag(rec.att.inst, IF.DYNUV, true);
      const o = rec.att.inst * INST.W;
      if (S.inst.u32[o + 26] !== w0 || S.inst.u32[o + 27] !== w1) {
        S.inst.u32[o + 26] = w0;
        S.inst.u32[o + 27] = w1;
        S.inst.touch(rec.att.inst);
      }
    }
  }

  /** Called every frame from ActorService.update/lateUpdate to keep the SignAtlas tile alive and bound. */
  tick() {
    if (this.sign) {
      // Keep the atlas slot pinned against LRU eviction and hide the dummy SignAtlas quad.
      const f = (this.ctx.signs as any)?.frame;
      if (typeof f === 'number') this.sign.last = f;
      if (this.sign.inst >= 0) this.ctx.gfx.scene.setFlag(this.sign.inst, IF.HIDDEN, true);
    }
    const r = this.sign?.rect;
    const key = r ? `${r.x},${r.y},${r.w},${r.h},${r.l}` : '';
    const changed = key !== this.rectKey;
    if (changed) this.rectKey = key;
    for (const [h, list] of this.worn) {
      if (h.removed) { this.worn.delete(h); continue; }
      if (r && (changed || list.some(x => x.dyn && x.att.inst >= 0 && !(this.ctx.gfx.scene.inst.u32[x.att.inst * INST.W + 31] & IF.DYNUV)))) {
        this.bindAtlas(list);
      }
    }
  }
}
