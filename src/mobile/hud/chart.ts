import { loadGBin, loadJSON } from '../../core/gbin';
import { numberMatches } from '../../ui/map/doorOverlay';
import type { MobileMarker, Point } from './types';
import { clamp } from './types';
import { chartMarkers, Destinations, type Area, type ChartMarker, type PublicPlace } from './destinations';

type Bounds = [number, number, number, number];
type Line = number[];
type Polygon = Line[];
type Layer = { p: Line | Polygon; k?: string; c?: number };
type Shape = { bounds: Bounds; path: Path2D; group: number };
type Road = { c: number; n: number; p: Line };
type Street = [number, number, number, number, number];
type District = { name: string; label: [number, number]; area: number; district:string; polys:Polygon[] };
interface MapData {
  box: Bounds; names: string[]; roads: Road[]; paths: Layer[]; areas: Area[]; publicStreets?:number[];
  piers: Polygon[]; sea: Polygon[]; coast: Line[]; cliffs: Line[];
  labels: Street[]; zones: District[]; pois: PublicPlace[];
  buildingCell: number;
}
export interface Destination extends MobileMarker { coastal?: boolean; address?: boolean }
const ink = '#0a1b1d';
const land = '#1b3537';
const roadColors = ['#405957', '#526b65', '#83958a', '#a8b3a1', '#d8ccb0', '#e0d0ac'];
const roadIndex = [0, 1, 1, 1, 2, 3, 4, 5, 5, 2];
const widths = [3.1, 5.6, 7.8, 8.4, 9.2, 10.4];
const minWidths = [.75, .76, 1.08, 1.28, 1.6, 2.1];
const parkColors = ['#245343', '#2d6852', '#937852', '#6b5942', '#427585', '#304f4d'];
const areaIndex: Record<string, number> = {
  park: 1, grass: 0, garden: 0, golf: 0, playground: 1, pitch: 1,
  beach: 2, huaca: 3, pool: 4, plaza: 5, cemetery: 0,
};
const hits = (a: Bounds, b: Bounds) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

function shape(lines: Line[], group: number, close = false): Shape {
  const path = new Path2D();
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 2) {
      const x = line[i], z = line[i+1];
      if (!i) path.moveTo(x, z); else path.lineTo(x, z);
      x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
    }
    if (close) path.closePath();
  }
  return { bounds: [x0, z0, x1, z1], path, group };
}

function inside(p: Point, poly: Polygon) {
  let yes = false;
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const az = ring[i+1], bz = ring[j+1];
      if ((az > p.z) !== (bz > p.z) && p.x < ring[i] + (ring[j] - ring[i]) * (p.z - az) / (bz - az)) yes = !yes;
    }
  }
  return yes;
}

// Find a point along the line, including the interior of long segments.
function project(p: Point, lines: Line[], limit = Infinity) {
  let best: Point | null = null, min = limit ** 2;
  for (const line of lines) {
    for (let i = 2; i < line.length; i += 2) {
      const ax = line[i-2], az = line[i-1], dx = line[i] - ax, dz = line[i+1] - az;
      const t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx*dx + dz*dz || 1), 0, 1);
      const x = ax + dx * t, z = az + dz * t, d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < min) { min = d; best = { x, z }; }
    }
  }
  return best;
}

// Keep the 44,000 footprints in compact decimetres. Only visible, zoomed-in
// cells become paths. This keeps the radar independent of building density.
type Block = { x: number; z: number; points: Int16Array; path?: Path2D };
function traceBlock({ points, x, z }: Block) {
  const path = new Path2D();
  let i = 0;
  while (i < points.length) {
    const n = points[i++], end = i + n;
    path.moveTo(x + points[i++] * .1, z + points[i++] * .1);
    while (i < end) path.lineTo(x + points[i++] * .1, z + points[i++] * .1);
    path.closePath();
  }
  return path;
}

/** Real street and coastline data from the public game build. */
export class Chart {
  private static pending?: Promise<Chart>;
  static load() {
    return this.pending ??= loadJSON<MapData>('mobile/nav/chart.json').then(data => new Chart(data))
      .finally(() => { this.pending = undefined; });
  }
  readonly box: Bounds;
  readonly markers: ChartMarker[];
  private publicStreets?:number[];
  private directory?:Destinations;
  readonly names: string[];
  readonly streets: Street[];
  readonly districts: District[];
  private roads: Road[];
  private pavement: Shape[];
  private parks: Shape[];
  private campuses:(Shape & {marker?:boolean})[]=[];
  private ocean: Path2D;
  private piers: Path2D;
  private coastline: Path2D;
  private cliffs: Path2D;
  private paths: Shape[];
  private sea: Polygon[];
  private pierShapes: Polygon[];
  private coast: Line[];
  private blocks: Block[]=[];
  private nextBlocks = 0;
  private size: number;

  private constructor(data: MapData) {
    this.box = data.box;
    this.names = data.names;
    this.publicStreets=data.publicStreets;
    this.streets = data.labels.sort((a, b) => b[4] - a[4]);
    this.roads = data.roads.sort((a, b) => roadIndex[a.c] - roadIndex[b.c]);
    this.pavement = this.roads.map(r => shape([r.p], roadIndex[r.c]));
    this.parks = data.areas.filter(a => a.k! in areaIndex)
      .map(a => shape(a.p as Polygon, areaIndex[a.k!], true)).sort((a, b) => a.group - b.group);
    this.paths = data.paths.map(p => shape([p.p as Line], 0));
    this.sea = data.sea;
    this.pierShapes = data.piers;
    this.coast = data.coast;
    this.ocean = shape(data.sea.flat(), 0, true).path;
    this.piers = shape(data.piers.flat(), 0, true).path;
    this.coastline = shape(this.coast, 0).path;
    this.cliffs = shape(data.cliffs, 0).path;
    this.size = data.buildingCell;
    this.districts = data.zones.sort((a, b) => b.area - a.area);
    this.markers=chartMarkers(data.pois,data.areas);
    for(const m of this.markers)if(m.verified&&m.kind==='school'){
      if(m.ring?.length)this.campuses.push(shape([m.ring.flat()],0,true));
      else if(m.markerRadius){
        const {x,z,markerRadius:r}=m, path=new Path2D();
        path.arc(x,z,r,0,Math.PI*2);
        this.campuses.push({bounds:[x-r,z-r,x+r,z+r],path,group:0,marker:true});
      }
    }
  }

  search(query:string,from:Point){
    this.directory??=new Destinations({
      names:this.names,publicStreets:this.publicStreets,streets:this.streets,
      roads:this.roads,districts:this.districts,markers:this.markers,
    });
    const places = this.directory.find(query,from);
    if (!/\d/.test(query)) return places;
    const addresses = numberMatches(query,from).map(p => ({ ...p, type:'address' as const }));
    // A verified business and its aliases remain independently searchable.
    const named = places.filter(p => p.type !== 'street' && p.type !== 'district' && p.type !== 'zone');
    return [...named, ...addresses, ...places.filter(p => !named.includes(p))].slice(0,12);
  }

  loadBuildings(redraw:()=>void) {
    if (this.blocks.length || this.nextBlocks>performance.now())return;
    this.nextBlocks=Infinity;
    loadGBin('mobile/nav/blocks.gbin').then(({meta,arr})=>{
      const coords:Int16Array=arr.points;
      this.blocks=meta.blocks.map(([x,z,start,end])=>({x,z,points:coords.subarray(start,end)}));
      redraw();
    }).catch(()=>{this.nextBlocks=performance.now()+10000;});
  }

  district(p:Point) {
    return this.districts.find(d=>d.polys.some(poly=>inside(p,poly)))?.district;
  }

  private water(p: Point) {
    return this.sea.some(poly => inside(p, poly)) && !this.pierShapes.some(poly => inside(p, poly));
  }

  destination(p: Point, es: boolean, label?: string): Destination | null {
    const [x0, z0, x1, z1] = this.box;
    if (p.x < x0 || p.z < z0 || p.x > x1 || p.z > z1) return null;
    const within = (q: Point) => ({ x: clamp(q.x, x0 + 10, x1 - 10), z: clamp(q.z, z0 + 10, z1 - 10) });
    let spot = within(p);
    const coastal = this.water(spot);
    if (coastal) {
      const shore = project(spot, this.coast);
      if (!shore) return null;
      const bearing = Math.atan2(shore.z - spot.z, shore.x - spot.x);
      // Preview the actual on-land point before asking for confirmation.
      for (const offset of [0, .65, -.65, 1.5, -1.5, Math.PI]) {
        const q = within({ x: shore.x + 10 * Math.cos(bearing + offset), z: shore.z + 10 * Math.sin(bearing + offset) });
        if (!this.water(q)) { spot = q; break; }
      }
      if (this.water(spot)) return null;
      label ||= 'Costa Verde';
    }
    if (!label) {
      let min = 72;
      for (let i = 0; i < this.roads.length; i++) {
        const r = this.roads[i], b = this.pavement[i].bounds;
        if (!this.names[r.n] || spot.x < b[0] - min || spot.z < b[1] - min ||
          spot.x > b[2] + min || spot.z > b[3] + min) continue;
        const q = project(spot, [r.p], min);
        if (q) { min = Math.hypot(spot.x - q.x, spot.z - q.z); label = this.names[r.n]; }
      }
    }
    return { ...spot, coastal, name: label || (es ? 'Punto marcado' : 'Dropped pin') };
  }

  trim() { for (const b of this.blocks) b.path = undefined; }

  /** Caller sets the world-to-canvas transform. Scale is in CSS pixels per metre. */
  draw(g: CanvasRenderingContext2D, bounds: Bounds, scale: number, mini: boolean) {
    const [x0, z0, x1, z1] = this.box;
    g.fillStyle = land;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    g.save();
    g.beginPath(); g.rect(x0, z0, x1 - x0, z1 - z0); g.clip();
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = '#0c2a34'; g.fill(this.ocean, 'evenodd');
    if (!mini) {
      g.save(); g.clip(this.ocean, 'evenodd');
      for (const [w, hue] of [[550, '#0e303a'], [305, '#113943'], [128, '#164752'], [42, '#1e5963']] as const) {
        g.lineWidth = w; g.strokeStyle = hue; g.stroke(this.coastline);
      }
      g.restore();
    }
    let group = -1;
    for (const a of this.parks) if (hits(bounds, a.bounds)) {
      if (a.group !== group) g.fillStyle = parkColors[group = a.group];
      g.fill(a.path, 'evenodd');
    }
    g.fillStyle = '#adb6a4'; g.fill(this.piers, 'evenodd');
    g.strokeStyle = '#70bec0'; g.lineWidth = Math.max(1 / scale, 2.5); g.stroke(this.coastline);
    g.strokeStyle = '#698176'; g.lineWidth = Math.max(.7 / scale, 1.8); g.stroke(this.cliffs);

    if (!mini && scale >= .58) {
      g.fillStyle = '#28494b';
      for (const block of this.blocks) {
        if (block.x - 50 > bounds[2] || block.z - 50 > bounds[3] ||
          block.x + this.size + 50 < bounds[0] || block.z + this.size + 50 < bounds[1]) {
          block.path = undefined;
        } else {
          block.path ??= traceBlock(block);
          g.fill(block.path);
        }
      }
    }
    if (!mini && scale >= .58 && this.campuses.length) {
      g.fillStyle='#b5a8ff29';g.strokeStyle='#c0b7fcbd';g.lineWidth=1.4/scale;
      for(const area of this.campuses)if(hits(bounds,area.bounds)){
        if(area.marker)g.setLineDash([3/scale,3/scale]);
        else g.fill(area.path);
        g.stroke(area.path);
        if(area.marker)g.setLineDash([]);
      }
    }
    if (scale >= .33) {
      g.strokeStyle = '#506b64'; g.lineWidth = Math.max(.8 / scale, 1.5);
      for (const p of this.paths) if (hits(bounds, p.bounds)) g.stroke(p.path);
    }
    group = -1;
    const minGroup = scale < .082 ? 2 : mini || scale < .23 ? 1 : 0;
    for (const r of this.pavement) if (r.group >= minGroup && hits(bounds, r.bounds)) {
      if (r.group !== group) {
        group = r.group;
        g.strokeStyle = mini && group === 1 ? '#88988a' : roadColors[group];
        g.lineWidth = Math.max((mini ? Math.max(minWidths[group], 1.6) : minWidths[group]) / scale, widths[group]);
      }
      g.stroke(r.path);
    }
    g.restore();
    g.lineWidth = 1 / scale; g.strokeStyle = ink; g.strokeRect(x0, z0, x1-x0, z1-z0);
  }
}
