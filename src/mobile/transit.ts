import * as T from 'three';
import rawData from './transit/stops.json';
import type { MobileModels, MobilePerson, Part } from './models';
import type { MobileWorld } from './world';
import type { Pose, Site } from './navigation';
import type { MobileMarker } from './hud/types';
import type { Speech } from './story';
import { aim, along, distance, type Car } from './streets';
import { clamp, delta, lerp, smooth } from './graphics';
import {
  CHANGE, DOWN, END, ROOM, WAIT,
  announceLine, callFor, cobradorClip, dispatchLine, type CallLine,
} from '../game/acts/micro/calls';

export const COMBI_VARIANT = 7; // van_rutero ("Andamio Rutero") in fleet.gbin
export const COMBI_CAPACITY = 14;
export const COBRADOR_ROLE: Part & { name: string } = { name: 'Cobrador', model: 'm_adult_06', fallback: 3, coat: 0x26557d };
export const COBRADOR_YAW = -1.2;
export const cobradorDoorPos = (width: number): [number, number, number] => [-(width / 2 + .17), .34, .62];

export interface TransitStop {
  id: number;
  name: string;
  street: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  shelter: boolean;
  waiters: number;
}

export interface TransitRoute {
  id: string;
  sourceLine: string;
  color: string;
  accent: string;
  name: readonly string[];
  board: string;
  fare: number;
  bonus: number;
  length: number;
  stops: TransitStop[];
}

export interface CombiStatus {
  routeId: string;
  routeName: string;
  board: string;
  color: string;
  stopIndex: number;
  stopCount: number;
  stopName: string;
  stopStreet: string;
  aboard: number;
  capacity: number;
  totalBoarded: number;
  earnedFare: number;
  boarding: boolean;
  waitingLeft: number;
  boardedHere: number;
  totalHere: number;
  inBay: boolean;
  atFinal: boolean;
}

export interface CombiCompletion {
  route: TransitRoute;
  stopsServed: number;
  totalBoarded: number;
  fareEarned: number;
  bonus: number;
  totalEarned: number;
}

const catalog = rawData as { version: number; sourceBuild: string; routes: TransitRoute[] };
export const combiRoutes = (): readonly TransitRoute[] => catalog.routes;

export function isCombi(car?: Car): boolean {
  return !!car && (car.variant % 8) === COMBI_VARIANT;
}

export function nearestCombiRoute(pos: Site, preferIndex = 0): TransitRoute {
  const routes = catalog.routes;
  let best = routes[preferIndex % routes.length];
  let bestDist = Infinity;
  for (const r of routes) {
    const d = distance(pos, r.stops[0]);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

export function stopShortName(stop: TransitStop): string {
  return stop.name.length > 22 ? stop.name.slice(0, 21) + '…' : stop.name;
}

function signCanvasTexture(code: string, title: string, bg: string, accent: string, small = false): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = small ? 256 : 512;
  canvas.height = small ? 64 : 112;
  const g = canvas.getContext('2d')!;
  const w = canvas.width, h = canvas.height;
  g.fillStyle = '#0c1b20';
  g.fillRect(0, 0, w, h);
  // Bright colored header badge for the route code
  const badgeW = Math.round(w * .27);
  g.fillStyle = bg;
  g.fillRect(4, 4, badgeW - 6, h - 8);
  // Accent stripe along bottom
  g.fillStyle = accent;
  g.fillRect(badgeW + 2, h - (small ? 8 : 13), w - badgeW - 6, small ? 4 : 7);
  // Route code text
  g.fillStyle = '#081518';
  g.font = `900 ${small ? 28 : 50}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(code, 4 + (badgeW - 6) / 2, h / 2 + 1);
  // Corridor title
  g.fillStyle = '#fff5dd';
  g.font = `800 ${small ? 20 : 34}px system-ui, sans-serif`;
  g.textAlign = 'left';
  g.fillText(title, badgeW + (small ? 10 : 18), h / 2 - (small ? 2 : 3), w - badgeW - (small ? 16 : 28));
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function paraderoSignTexture(stopName: string, code: string, color: string): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#124e78';
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = '#fff3da';
  g.lineWidth = 8;
  g.strokeRect(8, 8, 240, 176);
  g.fillStyle = color;
  g.fillRect(14, 14, 228, 48);
  g.fillStyle = '#08171a';
  g.font = '900 28px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`PARADERO · ${code}`, 128, 39, 214);
  // Simple bus pictogram in middle
  g.fillStyle = '#fff5dd';
  g.fillRect(92, 74, 72, 46);
  g.fillStyle = '#124e78';
  g.fillRect(100, 82, 56, 20);
  g.fillStyle = '#f9af17';
  g.fillRect(98, 108, 10, 6);
  g.fillRect(148, 108, 10, 6);
  // Stop name at bottom
  g.fillStyle = '#fff5dd';
  g.font = '800 24px system-ui, sans-serif';
  g.fillText(stopName.toUpperCase(), 128, 152, 218);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CombiKit {
  setBoarding(active: boolean): void;
  update(dt: number, night: boolean): void;
  dispose(): void;
}

/**
 * Adds recognizable Lima combi route signage, roof stripes and a curbside
 * boarding light directly onto the van_rutero model root.
 */
export function attachCombiKit(car: Car, route: TransitRoute): CombiKit {
  const kit = new T.Group();
  kit.name = 'CombiRouteKit';
  const geos: T.BufferGeometry[] = [];
  const mats: T.Material[] = [];
  const texs: T.Texture[] = [];
  const track = <G extends T.BufferGeometry>(g: G) => { geos.push(g); return g; };
  const trackMat = <M extends T.Material>(m: M) => { mats.push(m); return m; };

  const routeColor = new T.Color(route.color);
  const accentColor = new T.Color(route.accent);
  const housingMat = trackMat(new T.MeshPhongMaterial({ color: 0x162228, shininess: 35 }));
  const stripeMat = trackMat(new T.MeshPhongMaterial({ color: routeColor, shininess: 48 }));
  const accentMat = trackMat(new T.MeshPhongMaterial({ color: accentColor, shininess: 40 }));

  const label = route.board.includes('·') ? route.board.split('·')[1].trim() : route.name[0];
  const frontTex = signCanvasTexture(route.id, label, route.color, route.accent, false);
  const rearTex = signCanvasTexture(route.id, label, route.color, route.accent, true);
  texs.push(frontTex, rearTex);

  const frontSignMat = trackMat(new T.MeshBasicMaterial({ map: frontTex }));
  const rearSignMat = trackMat(new T.MeshBasicMaterial({ map: rearTex }));

  // Front illuminated destination board perched neatly on the van_rutero roof brow
  const frontHousing = new T.Mesh(track(new T.BoxGeometry(1.16, .24, .18)), housingMat);
  frontHousing.position.set(0, 2.34, 1.06);
  const frontFace = new T.Mesh(track(new T.PlaneGeometry(1.10, .19)), frontSignMat);
  frontFace.position.set(0, 2.34, 1.155);

  // Rear destination board — hugs the upper rear roof edge, always legible in chase camera
  const rearHousing = new T.Mesh(track(new T.BoxGeometry(.96, .22, .12)), housingMat);
  rearHousing.position.set(0, 2.27, -2.33);
  const rearFace = new T.Mesh(track(new T.PlaneGeometry(.90, .18)), rearSignMat);
  rearFace.position.set(0, 2.27, -2.395);
  rearFace.rotation.y = Math.PI;

  // Roof-edge Lima combi rails tucked snugly onto the van_rutero roof taper (±0.74m)
  const sideGeo = track(new T.BoxGeometry(.05, .075, 3.22));
  const leftStripe = new T.Mesh(sideGeo, stripeMat);
  leftStripe.position.set(.74, 2.22, -.64);
  const rightStripe = new T.Mesh(sideGeo, stripeMat);
  rightStripe.position.set(-.74, 2.22, -.64);

  // Flush waist accent band along the lower cabin flanks (±0.905m)
  const lowerGeo = track(new T.BoxGeometry(.035, .07, 3.18));
  const leftLower = new T.Mesh(lowerGeo, accentMat);
  leftLower.position.set(.905, 1.13, -.42);
  const rightLower = new T.Mesh(lowerGeo, accentMat);
  rightLower.position.set(-.905, 1.13, -.42);

  // Roof vent / combi beacon bar centered on roof crown
  const roofBar = new T.Mesh(track(new T.BoxGeometry(1.06, .06, .34)), accentMat);
  roofBar.position.set(0, 2.28, -.35);

  // Sliding door (curbside, -x) boarding indicator strip flush above sliding rail
  const doorGlowMat = trackMat(new T.MeshBasicMaterial({
    color: 0xffd15c, transparent: true, opacity: .18, depthWrite: false,
  }));
  const doorLamp = new T.Mesh(track(new T.BoxGeometry(.05, .07, .86)), doorGlowMat);
  doorLamp.position.set(-.86, 1.96, .16);

  kit.add(frontHousing, frontFace, rearHousing, rearFace, leftStripe, rightStripe, leftLower, rightLower, roofBar, doorLamp);
  car.model.root.add(kit);

  let boarding = false;
  let pulse = 0;
  return {
    setBoarding(active: boolean) {
      boarding = active;
      if (!active) doorGlowMat.opacity = .18;
    },
    update(dt: number, night: boolean) {
      pulse += dt * 5;
      if (boarding) {
        doorGlowMat.color.setHex(0x63f0c8);
        doorGlowMat.opacity = .55 + Math.sin(pulse) * .32;
      } else {
        doorGlowMat.color.setHex(0xffd15c);
        doorGlowMat.opacity = night ? .55 : .14;
      }
    },
    dispose() {
      kit.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
    },
  };
}

interface Rider {
  model: MobilePerson;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  state: 'wait' | 'board' | 'alight';
  delay: number;
  targetX: number;
  targetZ: number;
  age: number;
  farePaid: boolean;
}

export interface CombiEvents {
  onFare: (amount: number, count: number, totalFare: number) => void;
  onStopComplete: (stop: TransitStop, nextStop: TransitStop | undefined, boardedHere: number, fareHere: number) => void;
  onComplete: (summary: CombiCompletion) => void;
  onDoorSound: () => void;
  onNotify: (msg: string, ms?: number) => void;
  onSpeak?: (line: Speech) => boolean | void;
  t: (es: string, en: string) => string;
}

/**
 * Player-driven Lima combi shift controller.
 * Manages real-stop progression, 3D paradero bay & sign, visible waiting/boarding/alighting
 * passengers, per-rider fares, completion bonus, and full teardown on cancel.
 */
export class CombiShift {
  readonly route: TransitRoute;
  readonly combi: Car;
  private kit: CombiKit;
  private stopIndex = 0;
  private aboard = 0;
  private totalBoarded = 0;
  private earnedFare = 0;
  private stopsServed = 0;
  private boardedHere = 0;
  private fareHere = 0;
  private totalHere = 0;
  private boarding = false;
  private inBay = false;
  private doorSoundPlayed = false;
  private finalTimer = 0;
  private alightedAtStop = false;
  private clock = 0;
  private activeStopId = -1;
  private riders: Rider[] = [];
  private disposed = false;

  // Onboard adult cobrador hanging out the curbside door calling stops
  private cobrador?: MobilePerson;
  private cobradorStep?: T.Mesh;
  private stepFromBarrio = false;
  private cobradorHeight = .34;
  private announcedStop = -1;
  private cruiseCallTimer = 3.5;
  private boardTime = 0;
  private boardCallPending: CallLine | null = null;
  private invitePending = false;
  private fareCallDone = false;
  private holdingCalled = false;
  private handoffTimer = 0;

  // 3D Paradero bay & sign group
  private stopGroup = new T.Group();
  private bayFillMat: T.MeshBasicMaterial;
  private bayRimMat: T.MeshBasicMaterial;
  private bayMesh: T.Mesh;
  private bayRim: T.Mesh;
  private signPost: T.Group;
  private signFaceMat?: T.MeshBasicMaterial;
  private signTex?: T.CanvasTexture;
  private signBoardMesh: T.Mesh;
  private stopGeos: T.BufferGeometry[] = [];
  private stopMats: T.Material[] = [];

  constructor(
    route: TransitRoute,
    combi: Car,
    private root: T.Group,
    private world: MobileWorld,
    private models: MobileModels,
    private events: CombiEvents,
  ) {
    this.route = route;
    this.combi = combi;
    this.kit = attachCombiKit(combi, route);

    // Build reusable 3D Paradero stop marker & road bay
    const trackG = <G extends T.BufferGeometry>(g: G) => { this.stopGeos.push(g); return g; };
    const trackM = <M extends T.Material>(m: M) => { this.stopMats.push(m); return m; };

    this.bayFillMat = trackM(new T.MeshBasicMaterial({
      color: 0xffc447, transparent: true, opacity: .26, side: T.DoubleSide, depthWrite: false,
    }));
    this.bayRimMat = trackM(new T.MeshBasicMaterial({
      color: 0xffe082, transparent: true, opacity: .88, side: T.DoubleSide, depthWrite: false,
    }));
    this.bayMesh = new T.Mesh(trackG(new T.CircleGeometry(4.4, 32).rotateX(-Math.PI / 2)), this.bayFillMat);
    this.bayRim = new T.Mesh(trackG(new T.RingGeometry(4.0, 4.55, 36).rotateX(-Math.PI / 2)), this.bayRimMat);

    this.signPost = new T.Group();
    const poleMat = trackM(new T.MeshPhongMaterial({ color: 0xc9d1d6, shininess: 40 }));
    const pole = new T.Mesh(trackG(new T.CylinderGeometry(.055, .065, 2.75, 8)), poleMat);
    pole.position.y = 1.375;
    const frame = new T.Mesh(trackG(new T.BoxGeometry(.96, .74, .09)), poleMat);
    frame.position.y = 2.52;
    this.signBoardMesh = new T.Mesh(trackG(new T.PlaneGeometry(.90, .68)));
    this.signBoardMesh.position.set(0, 2.52, .052);
    const backBoard = new T.Mesh(trackG(new T.PlaneGeometry(.90, .68)));
    backBoard.position.set(0, 2.52, -.052);
    backBoard.rotation.y = Math.PI;
    backBoard.name = 'backBoard';
    this.signPost.add(pole, frame, this.signBoardMesh, backBoard);

    this.stopGroup.add(this.bayMesh, this.bayRim, this.signPost);
    this.stopGroup.visible = false;
    this.root.add(this.stopGroup);

    this.mountCobrador();
  }

  private mountCobrador() {
    const pos = cobradorDoorPos(this.combi.model.width);
    this.cobradorHeight = pos[1];
    if (typeof this.models.storyActor === 'function') {
      const actor = this.models.storyActor(COBRADOR_ROLE.name, COBRADOR_ROLE, .7);
      actor.root.position.set(pos[0], pos[1], pos[2]);
      actor.root.rotation.set(0, COBRADOR_YAW, 0);
      this.combi.model.root.add(actor.root);
      this.cobrador = actor;
    }
    this.attachStep(pos);
  }

  private attachStep(pos: [number, number, number]) {
    if (this.cobradorStep) {
      this.cobradorStep.removeFromParent();
      this.cobradorStep = undefined;
    }
    if (this.models.barrioReady && typeof this.models.prop === 'function') {
      const step = this.models.prop('step');
      step.position.set(pos[0], pos[1], pos[2]);
      this.combi.model.root.add(step);
      this.cobradorStep = step;
      this.stepFromBarrio = true;
    } else if (this.cobrador) {
      const geo = new T.BoxGeometry(.34, .05, .44);
      const mat = new T.MeshPhongMaterial({ color: 0x263238, shininess: 24 });
      this.stopGeos.push(geo);
      this.stopMats.push(mat);
      const step = new T.Mesh(geo, mat);
      step.name = 'cobrador_step';
      step.position.set(pos[0], pos[1], pos[2]);
      this.combi.model.root.add(step);
      this.cobradorStep = step;
      this.stepFromBarrio = false;
    }
  }

  private retryCallAt = 0;
  private speak(line: CallLine): boolean {
    if (!this.events.onSpeak) return true;
    // Four desktop calls only have Ogg recordings. Keep the subtitles on
    // every route, and request audio only from the phone's MP3 bank.
    const clip = cobradorClip(line);
    const heard = this.events.onSpeak({
      speaker: this.events.t('Cobrador', 'Fare collector'),
      text: this.events.t(line[0], line[1]),
      clip: clip?.startsWith('mobile/audio/') ? clip : undefined,
    }) !== false;
    this.retryCallAt = heard ? 0 : this.clock + .2;
    return heard;
  }

  private remainingNames(afterIndex: number): string[] {
    return this.route.stops.slice(afterIndex + 1).map(s => s.name);
  }

  get currentStop(): TransitStop {
    return this.route.stops[Math.min(this.stopIndex, this.route.stops.length - 1)];
  }

  get finished(): boolean {
    return this.stopIndex >= this.route.stops.length;
  }

  get targetMarker(): MobileMarker {
    const s = this.currentStop;
    return { x: s.x, z: s.z, name: `${this.route.id} · ${s.name}`, kind: 'mission' };
  }

  get status(): CombiStatus {
    const s = this.currentStop;
    const waitingLeft = this.riders.filter(r => r.state === 'wait' || r.state === 'board').length;
    return {
      routeId: this.route.id,
      routeName: this.route.name[0],
      board: this.route.board,
      color: this.route.color,
      stopIndex: Math.min(this.stopIndex, this.route.stops.length - 1),
      stopCount: this.route.stops.length,
      stopName: s.name,
      stopStreet: s.street,
      aboard: this.aboard,
      capacity: COMBI_CAPACITY,
      totalBoarded: this.totalBoarded,
      earnedFare: this.earnedFare,
      boarding: this.boarding,
      waitingLeft,
      boardedHere: this.boardedHere,
      totalHere: this.totalHere,
      inBay: this.inBay,
      atFinal: this.stopIndex === this.route.stops.length - 1,
    };
  }

  private clearRiders() {
    for (const r of this.riders) r.model.dispose();
    this.riders = [];
  }

  private setupStopVisuals(stop: TransitStop) {
    this.clearRiders();
    this.activeStopId = stop.id;
    this.boardedHere = 0;
    this.fareHere = 0;
    this.totalHere = stop.waiters;
    this.boarding = false;
    this.doorSoundPlayed = false;
    this.alightedAtStop = false;
    this.finalTimer = 0;

    // Update Paradero sign canvas texture
    this.signTex?.dispose();
    this.signFaceMat?.dispose();
    this.signTex = paraderoSignTexture(stopShortName(stop), this.route.id, this.route.color);
    this.signFaceMat = new T.MeshBasicMaterial({ map: this.signTex });
    this.signBoardMesh.material = this.signFaceMat;
    const back = this.signPost.getObjectByName('backBoard') as T.Mesh | undefined;
    if (back) back.material = this.signFaceMat;

    // Position the bay on the road and the paradero sign + waiting passengers slightly to the curb side
    const sy = this.world.height(stop.x, stop.z, stop.y);
    this.bayMesh.position.set(stop.x, sy + .075, stop.z);
    this.bayRim.position.set(stop.x, sy + .09, stop.z);

    // Determine sidewalk offset using road tangent toward next (or from prev) stop
    const next = this.route.stops[this.stopIndex + 1];
    const prev = this.route.stops[this.stopIndex - 1];
    const heading = next ? aim(stop, next) : prev ? aim(prev, stop) : stop.yaw;
    const rightX = -Math.cos(heading), rightZ = Math.sin(heading);

    // Find an open sidewalk/curb point ~3.8m to the right (or fallback to nearestOpen)
    const signCandidate = this.world.nearestOpen(stop.x + rightX * 3.8, stop.z + rightZ * 3.8, .35, sy);
    const signY = this.world.height(signCandidate.x, signCandidate.z, sy);
    this.signPost.position.set(signCandidate.x, signY, signCandidate.z);
    this.signPost.rotation.y = heading + Math.PI * .5;

    // Spawn visible waiting passengers standing naturally beside the paradero sign
    const count = stop.waiters;
    for (let i = 0; i < count; i++) {
      const alongOff = (i - (count - 1) * .5) * 1.18;
      const depthOff = (i % 2 === 0 ? 0.5 : 1.05);
      const wx = signCandidate.x + Math.sin(heading) * alongOff + rightX * depthOff;
      const wz = signCandidate.z + Math.cos(heading) * alongOff + rightZ * depthOff;
      const spot = this.world.nearestOpen(wx, wz, .35, sy);
      const wy = this.world.height(spot.x, spot.z, sy);
      const variant = 2 + ((stop.id * 3 + i * 5) % 11);
      const model = this.models.person(variant);
      const yaw = aim(spot, stop);
      model.root.position.set(spot.x, wy + .012, spot.z);
      model.root.rotation.y = yaw;
      this.root.add(model.root);
      this.riders.push({
        model,
        x: spot.x, y: wy, z: spot.z, yaw,
        homeX: spot.x, homeZ: spot.z,
        state: 'wait',
        delay: i * .45,
        targetX: stop.x, targetZ: stop.z,
        age: 0,
        farePaid: false,
      });
    }
  }

  private spawnAlighting(count: number) {
    if (count <= 0) return;
    const door = along(this.combi, .2, 1.25);
    const awaySide = along(this.combi, .2, 5.2);
    for (let i = 0; i < count; i++) {
      const start = along(this.combi, .2 + (i - (count - 1) * .5) * .65, 1.35);
      const y = this.world.height(start.x, start.z, this.combi.y);
      const variant = 2 + ((this.stopIndex * 7 + i * 3 + this.totalBoarded) % 11);
      const model = this.models.person(variant);
      const target = {
        x: awaySide.x + Math.sin(this.combi.yaw) * ((i - .5) * 1.9),
        z: awaySide.z + Math.cos(this.combi.yaw) * ((i - .5) * 1.9),
      };
      const yaw = aim(door, target);
      model.root.position.set(start.x, y + .012, start.z);
      model.root.rotation.y = yaw;
      this.root.add(model.root);
      this.riders.push({
        model,
        x: start.x, y, z: start.z, yaw,
        homeX: start.x, homeZ: start.z,
        state: 'alight',
        delay: i * .35,
        targetX: target.x, targetZ: target.z,
        age: 0,
        farePaid: true,
      });
    }
  }

  private finishStop() {
    const served = this.currentStop;
    const servedIndex = this.stopIndex;
    this.stopsServed++;
    this.boarding = false;
    this.kit.setBoarding(false);
    this.boardCallPending = null;
    this.invitePending = false;
    this.stopIndex++;
    if (this.stopIndex >= this.route.stops.length) {
      const bonus = this.route.bonus;
      const summary: CombiCompletion = {
        route: this.route,
        stopsServed: this.stopsServed,
        totalBoarded: this.totalBoarded,
        fareEarned: this.earnedFare,
        bonus,
        totalEarned: this.earnedFare + bonus,
      };
      this.events.onComplete(summary);
      return;
    }
    this.speak(dispatchLine(servedIndex, this.aboard >= COMBI_CAPACITY));
    this.cruiseCallTimer = 14;
    const next = this.currentStop;
    this.events.onStopComplete(served, next, this.boardedHere, this.fareHere);
    this.activeStopId = -1; // triggers setup for next stop once near
  }

  update(dt: number, playerPos: Pose, drivingCar: Car | undefined, night: boolean) {
    if (this.disposed || this.finished) return;
    this.clock += dt;
    this.kit.update(dt, night);
    if (this.cobrador && !this.stepFromBarrio && this.models.barrioReady && typeof this.models.prop === 'function') {
      this.attachStep(cobradorDoorPos(this.combi.model.width));
    }

    const stop = this.currentStop;
    const distCombi = distance(this.combi, stop);
    const distPlayer = distance(playerPos, stop);
    const near = Math.min(distCombi, distPlayer) < 125 && this.world.ready(stop.x, stop.z);
    this.stopGroup.visible = near;

    if (near && this.activeStopId !== stop.id) {
      this.setupStopVisuals(stop);
    }

    const drivingCombi = drivingCar === this.combi;
    const stoppedInBay = drivingCombi && distCombi < 17 && Math.abs(this.combi.speed) < 1.8;
    this.inBay = drivingCombi && distCombi < 17;
    const isFinalStop = this.stopIndex === this.route.stops.length - 1;

    // Onboard cobrador stop calls while driving & approaching
    if (drivingCombi && !this.boarding) {
      if (distCombi <= 65 && distCombi > 17 && this.announcedStop !== this.stopIndex) {
        this.announcedStop = this.stopIndex;
        this.speak(announceLine(stop.name, isFinalStop, this.aboard > 0));
        this.cruiseCallTimer = 18;
      } else if (distCombi > 65 && Math.abs(this.combi.speed) > 1.8) {
        this.cruiseCallTimer -= dt;
        if (this.cruiseCallTimer <= 0) {
          this.cruiseCallTimer = 18;
          this.speak(callFor(this.route.sourceLine, this.route.stops.slice(this.stopIndex).map(s => s.name), this.stopIndex));
        }
      }
    }

    if (near) {
      const pulse = 1 + Math.sin(this.clock * 4) * .045;
      this.bayRim.scale.setScalar(pulse);
      if (stoppedInBay || this.boarding) {
        this.bayFillMat.color.setHex(0x52e5c1);
        this.bayRimMat.color.setHex(0x88ffdf);
        this.bayFillMat.opacity = .34;
      } else if (this.inBay) {
        this.bayFillMat.color.setHex(0xffd25a);
        this.bayRimMat.color.setHex(0xfff1a8);
        this.bayFillMat.opacity = .32;
      } else {
        this.bayFillMat.color.setHex(0xffb52e);
        this.bayRimMat.color.setHex(0xffe082);
        this.bayFillMat.opacity = .22;
      }
    }

    // Begin / pause boarding when stopped inside the paradero bay
    if (stoppedInBay) {
      if (!this.boarding) {
        this.boarding = true;
        this.kit.setBoarding(true);
        if (!this.doorSoundPlayed) {
          this.doorSoundPlayed = true;
          this.events.onDoorSound();
        }
        // Alight passengers on intermediate or final stops
        let dropped = 0;
        if (!this.alightedAtStop && this.aboard > 0) {
          this.alightedAtStop = true;
          const dropCount = isFinalStop ? this.aboard : Math.min(this.aboard, Math.max(1, Math.floor(this.aboard / 3)));
          dropped = dropCount;
          this.aboard = Math.max(0, this.aboard - dropCount);
          this.spawnAlighting(Math.min(dropCount, 4));
        }
        // Switch waiting passengers to boarding
        let stagger = 0;
        let waitingCount = 0;
        for (const r of this.riders) {
          if (r.state === 'wait') {
            r.state = 'board';
            r.delay = stagger;
            stagger += .38;
            waitingCount++;
          }
        }
        this.boardTime = 0;
        this.fareCallDone = false;
        this.holdingCalled = false;
        this.invitePending = !isFinalStop && dropped > 0 && waitingCount > 0;
        this.boardCallPending = isFinalStop
          ? END
          : dropped > 0
            ? DOWN
            : waitingCount > 0
              ? callFor(this.route.sourceLine, this.remainingNames(this.stopIndex), this.stopIndex)
              : null;
      }
      this.boardTime += dt;
      // Let the current line finish without rebuilding a new call every frame.
      if (this.clock >= this.retryCallAt) {
        if (this.boardCallPending && this.boardTime > .22) {
          if (this.speak(this.boardCallPending)) this.boardCallPending = null;
        } else if (this.invitePending && this.boardTime > 1.6) {
          if (this.speak(callFor(this.route.sourceLine, this.remainingNames(this.stopIndex), this.stopIndex))) {
            this.invitePending = false;
          }
        } else if (this.boardTime > 3.35 && !this.fareCallDone && !isFinalStop) {
          if (this.speak(this.stopIndex > 0 && this.stopIndex % 2 === 0 ? ROOM : CHANGE)) this.fareCallDone = true;
        }
      }
    } else if (this.boarding && (!drivingCombi || distCombi > 20 || Math.abs(this.combi.speed) > 3.2)) {
      // Player pulled away before boarding finished
      this.boarding = false;
      this.kit.setBoarding(false);
      this.doorSoundPlayed = false;
      this.boardCallPending = null;
      this.invitePending = false;
      for (const r of this.riders) {
        if (r.state === 'board') r.state = 'wait';
      }
      if (this.riders.some(r => r.state === 'wait')) {
        if (!this.holdingCalled) {
          this.holdingCalled = true;
          this.speak(WAIT);
        }
        this.events.onNotify(
          this.events.t('Detente en el paradero para que suban los pasajeros', 'Stop inside the bus stop so passengers can board'),
          2400,
        );
      }
    }

    // Animate waiting, boarding & alighting passengers
    const rightDoor = along(this.combi, .2, 1.18);
    const leftDoor = along(this.combi, .2, -1.18);
    const doorPos = !this.world.blocked(rightDoor.x, rightDoor.z, .32, this.combi.y) ? rightDoor : leftDoor;
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const r = this.riders[i];
      r.age += dt;

      if (r.state === 'wait') {
        const targetYaw = aim(r, this.combi);
        r.yaw += delta(r.yaw, targetYaw) * smooth(6, dt);
        r.model.root.position.set(r.x, r.y + .012, r.z);
        r.model.root.rotation.y = r.yaw;
        r.model.update(dt, 0, 'idle');
        continue;
      }

      if (r.delay > 0) {
        r.delay -= dt;
        const targetYaw = r.state === 'board' ? aim(r, doorPos) : r.yaw;
        r.yaw += delta(r.yaw, targetYaw) * smooth(8, dt);
        r.model.root.position.set(r.x, r.y + .012, r.z);
        r.model.root.rotation.y = r.yaw;
        r.model.update(dt, 0, 'idle');
        continue;
      }

      if (r.state === 'board') {
        const dx = doorPos.x - r.x, dz = doorPos.z - r.z;
        const dist = Math.hypot(dx, dz);
        const speed = 2.65;
        if (dist < .72 || r.age > 9) {
          // Rider steps aboard the combi!
          r.model.dispose();
          this.riders.splice(i, 1);
          if (this.aboard < COMBI_CAPACITY) this.aboard++;
          this.totalBoarded++;
          this.boardedHere++;
          const fare = this.route.fare;
          this.earnedFare += fare;
          this.fareHere += fare;
          this.handoffTimer = .72;
          this.events.onFare(fare, this.boardedHere, this.earnedFare);
          continue;
        }
        const step = Math.min(dist, speed * dt);
        r.x += (dx / dist) * step;
        r.z += (dz / dist) * step;
        const hy = this.world.height(r.x, r.z, r.y);
        if (Number.isFinite(hy) && Math.abs(hy - r.y) < 1.5) r.y = hy;
        const targetYaw = Math.atan2(dx, dz);
        r.yaw += delta(r.yaw, targetYaw) * smooth(12, dt);
        r.model.root.position.set(r.x, r.y + .012, r.z);
        r.model.root.rotation.y = r.yaw;
        r.model.update(dt, speed, 'walk');
        continue;
      }

      if (r.state === 'alight') {
        const dx = r.targetX - r.x, dz = r.targetZ - r.z;
        const dist = Math.hypot(dx, dz);
        const speed = 2.15;
        if (dist < .45 || r.age > 3.2) {
          r.model.dispose();
          this.riders.splice(i, 1);
          continue;
        }
        const step = Math.min(dist, speed * dt);
        const nx = r.x + (dx / dist) * step;
        const nz = r.z + (dz / dist) * step;
        if (!this.world.blocked(nx, nz, .24, r.y)) {
          r.x = nx;
          r.z = nz;
          const hy = this.world.height(r.x, r.z, r.y);
          if (Number.isFinite(hy) && Math.abs(hy - r.y) < 1.2) r.y = hy;
        }
        r.yaw = lerp(r.yaw, Math.atan2(dx, dz), smooth(10, dt));
        r.model.root.position.set(r.x, r.y + .012, r.z);
        r.model.root.rotation.y = r.yaw;
        r.model.update(dt, speed, 'walk');
      }
    }

    // Animate onboard cobrador hanging from the doorway
    if (this.cobrador) {
      this.handoffTimer = Math.max(0, this.handoffTimer - dt);
      const cobradorAction = this.handoffTimer > 0
        ? 'clip:give_item'
        : this.boarding || this.inBay
          ? 'wave'
          : drivingCombi && Math.abs(this.combi.speed) > 1
            ? (Math.floor(this.clock / 2.6) % 2 ? 'clip:point' : 'wave')
            : 'idle';
      this.cobrador.update(dt, 0, cobradorAction, this.cobradorHeight);
    }

    // Complete stop once all waiting passengers have boarded (or after brief final drop-off dwell)
    if (this.boarding) {
      const remainingBoarders = this.riders.filter(r => r.state === 'wait' || r.state === 'board').length;
      if (remainingBoarders === 0) {
        const isFinal = this.stopIndex === this.route.stops.length - 1;
        this.finalTimer += dt;
        const dwell = isFinal ? 1.55 : .45;
        if (this.finalTimer >= dwell) {
          this.finishStop();
        }
      }
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearRiders();
    this.cobrador?.dispose();
    this.cobrador = undefined;
    this.cobradorStep?.removeFromParent();
    this.cobradorStep = undefined;
    this.kit.dispose();
    this.stopGroup.removeFromParent();
    this.signTex?.dispose();
    this.signFaceMat?.dispose();
    for (const g of this.stopGeos) g.dispose();
    for (const m of this.stopMats) m.dispose();
    this.stopGeos = [];
    this.stopMats = [];
  }
}
