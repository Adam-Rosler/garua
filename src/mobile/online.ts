import { Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { kinds, type Adapter, type Kind, type Marker, type Peer, type Pose } from '../online/api';
import { packLook, toLook, type Look } from '../online/look';
import { newShots } from '../online/protocol';
import { wearableLook, type Own } from '../player/identity';
import { clamp, delta, type Graphics } from './graphics';
import type { MobileMarker } from './hud';
import type { MobileCar, MobileModels, MobilePerson } from './models';
import type { Held } from './arms';
import type { Action } from './models/motion';
import type { Driver } from './player';
import { activeLead, activeOwn, within, type Profile } from './profile';
import { colorsOfLook, hasCustomColors } from './wardrobe/palette';
import type { MobileWorld } from './world';
import './online.css';

type Host = {
  graphics: Graphics;
  models: MobileModels;
  world: MobileWorld;
  player: Driver;
  host: HTMLElement;
  es: boolean;
  clean: boolean;
  ready: () => boolean;
  lead?: () => 'maca' | 'teo';
  look?: () => Look | null;
  land?: Adapter['land'];
  travel: (x: number, z: number, peer: boolean) => Promise<boolean>;
};
const inCity = (x: number,z: number) => Number.isFinite(x) && Number.isFinite(z) && within(x,z);
const color = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6,'0');
const text = (s: string,n: number) => typeof s === 'string' ? s.slice(0,n) : '';
const height: Record<Kind,number> = { foot:1.97, taxi:2.05, car:1.84, combi:2.72, bus:3.62, truck:3.5, moto:2.1, boat:1.85 };
const validPose = (p: Pose) => inCity(p.x,p.z) && Number.isFinite(p.y) && Number.isFinite(p.yaw) &&
  Number.isFinite(p.speed) && kinds.includes(p.kind) && (p.lead==='maca'||p.lead==='teo');
type Box = { x:number; radius:number; top:number; bottom:number };
const offsets = [0,-18,18,-36,36,-54,54];

/** Build the wire Look for a mobile profile, reusing src/online/look.ts (including publicName + badName). */
export function mobileLookOf(profile: Pick<Profile,'lead'|'looks'|'me'>, leadOverride?: 'maca' | 'teo'): Look | null {
  const own = leadOverride ? null : activeOwn(profile);
  if (own) {
    return toLook(packLook({
      body: own.body,
      hair: own.hair,
      skin: own.skin,
      top: own.top,
      bottom: own.bottom,
      shoes: own.shoes,
      size: own.size,
      build: own.build,
      name: own.nick || own.name,
    }));
  }
  const lead = leadOverride ?? activeLead(profile);
  const fromLooks = profile.looks?.[lead] ? colorsOfLook(profile.looks[lead]) : null;
  const fromMe = profile.me?.[lead];
  const colors = fromLooks ?? {
    top: fromMe?.top ?? '',
    bottom: fromMe?.bottom ?? '',
    shoes: fromMe?.shoes ?? '',
    hair: fromMe?.hair ?? 'propio',
    skin: fromMe?.skin ?? 'propio',
  };
  return toLook(packLook({
    body: lead,
    hair: colors.hair,
    skin: colors.skin,
    top: colors.top,
    bottom: colors.bottom,
    shoes: colors.shoes,
    size: 0,
    build: 0,
    name: '',
  }));
}

/** The look of somebody never changes while they are in the room: read once, not in every picture. */
const worn = new WeakMap<Look, { lead: string; own: Own | null; key: string }>();
function wearing(look: Look | undefined, lead: Pose['lead']) {
  if (!look) return { own: null, key: '' };
  let w = worn.get(look);
  if (!w || w.lead !== lead) { const own = wearableLook(look, lead); worn.set(look, w = { lead, own, key: lookSignature(own) }); }
  return w;
}
function lookSignature(own: Own | null): string {
  if (!own) return '';
  return [own.body, own.hair, own.skin, own.top, own.bottom, own.shoes, own.size, own.build].join('|');
}

function element(cls: string) {
  const el = document.createElement('div');
  el.className = cls;
  return el;
}

/** Labels share a single passive HUD layer below the touch buttons. */
class Tag {
  private readonly root = element('mh-peer');
  private readonly name = element('mh-peer-name');
  private readonly speech = element('mh-peer-speech');
  private tint = '';
  x = 0;
  top = 0;
  bottom = 0;
  radius = 0;
  constructor(host: HTMLElement, pin=false) {
    if (pin) this.root.classList.add('mh-meeting');
    this.root.append(this.speech,this.name);
    host.append(this.root);
  }
  show(point: Vector3, marker: MobileMarker, phrase: string, distance: number, used: Box[]) {
    if (Math.abs(point.x)>1 || Math.abs(point.y)>1 || Math.abs(point.z)>1) return this.hide();
    const w = window.innerWidth, h = window.innerHeight;
    // Reserve room for a short translated line without reading layout while
    // the camera moves. Stack nearby callsigns and keep touch targets clear.
    this.radius = Math.min(w*.22,95,Math.max(42,marker.name.length*3.9+16,phrase.length*3.8+11));
    const x = Math.round((point.x+1)*w*.5), y = Math.round((1-point.y)*h*.5);
    const size = 30 + (phrase ? phrase.length*7.6 > this.radius*2-16 ? 46 : 32 : 0);
    let best = Infinity;
    for (const offset of offsets) {
      const cx = clamp(x+offset,this.radius+3,w-this.radius-3);
      let bottom = y;
      // Move only far enough to leave the player's head, UI and prior
      // labels unobstructed. The arrow continues to point to its own actor.
      for (let remaining=used.length;remaining;remaining--) {
        const before=bottom;
        for (const b of used) {
          if (Math.abs(cx-b.x) < this.radius+b.radius+3 &&
              bottom>b.top && bottom-size<b.bottom) bottom=b.top-4;
        }
        if (bottom===before || bottom-size<6) break;
      }
      const cost = Math.abs(cx-x)+y-bottom;
      if (bottom-size<6 || cost>=best || y-bottom>104) continue;
      best=cost;
      this.x=cx; this.top=bottom-size; this.bottom=bottom;
      if (!cost) break;
    }
    if (!Number.isFinite(best)) return this.hide();
    used.push(this);
    if (marker.color !== this.tint) this.root.style.setProperty('--friend',this.tint=marker.color!);
    if (this.speech.textContent !== phrase) this.speech.textContent = phrase;
    if (this.name.textContent !== marker.name) this.name.textContent = marker.name;
    this.root.style.setProperty('--point',clamp(x-this.x,-23,23)+'px');
    this.root.hidden = false;
    this.root.style.transform = 'translate3d('+this.x+'px,'+this.bottom+'px,0) translate(-50%,-100%)';
    this.root.style.opacity = String(clamp((123-distance)/17,.12,1));
  }
  hide() { this.root.hidden = true; }
  dispose() { this.root.remove(); }
}

/** Render records own no colliders, gameplay entities, AI or input. */
class Guest {
  readonly tag: Tag;
  readonly face: Box = {x:0,top:0,bottom:0,radius:17};
  readonly kind: Kind;
  readonly lead: Pose['lead'];
  readonly lookKey: string;
  readonly own: Own | null;
  readonly waitRoom: boolean;
  readonly waitOwn: string;
  readonly waitWardrobe: boolean;
  private readonly body?: MobilePerson;
  private readonly vehicle?: MobileCar;
  private readonly rider?: MobilePerson;
  private yaw: number;
  private age = 0;
  /** What they carry. A shot is seen, it cannot hit anybody. */
  private readonly held: Held = { weapon: 'fists', shots: 0, speed: 0 };
  private last?: Pose['gear'];
  private blow = 0;
  private loading = 0;
  frame = 0;

  constructor(models: MobileModels,host: HTMLElement,p: Peer,own: Own | null) {
    this.tag = new Tag(host);
    this.kind = p.kind;
    this.lead = p.lead;
    this.own = own;
    this.lookKey = lookSignature(own);
    this.yaw = p.yaw;
    const paint = (p.id%4)*16;
    const customBody = own && own.body !== 'maca' && own.body !== 'teo' ? own.body : '';
    const dyedLead = !!own && !customBody && hasCustomColors(own);
    const seed = (p.id * .17157) % 1;
    switch(p.kind) {
      case 'foot': this.body = models.avatar(p.lead, own, seed); break;
      case 'car': this.vehicle = models.car(5+paint); break;
      case 'taxi': this.vehicle = models.car(paint); break;
      case 'combi': this.vehicle = models.car(7+paint); break;
      default: this.vehicle = models.roomCar(p.kind,p.id);
    }
    const drawnHuman = !this.vehicle || !!this.vehicle.seat;
    this.waitOwn = drawnHuman && customBody && !models.ownReady(customBody) ? customBody : '';
    this.waitWardrobe = drawnHuman && dyedLead && !models.wardrobeReady;
    this.waitRoom = !models.roomReady && (p.kind==='foot' ? (!customBody && p.lead==='teo') : !this.vehicle || (!!this.vehicle.seat && !customBody && p.lead==='teo'));
    // A visible stand-in keeps the room playable if an optional pack is offline.
    if (!this.body && !this.vehicle) {
      if (p.kind==='bus' || p.kind==='truck') this.vehicle = models.car(p.kind==='bus' ? 7 : 4);
      else this.body = models.avatar(p.lead, own, seed);
    }
    if (this.vehicle?.seat) {
      this.rider = models.avatar(p.lead, own, seed);
      this.rider.root.position.fromArray(this.vehicle.seat);
      this.vehicle.root.add(this.rider.root);
      // The rider shares the bike's contact. Boats sit right on the water.
      const shade = p.kind==='boat' ? this.vehicle.root : this.rider.root;
      shade.traverse(o=>{if(o.name==='Ground contact')o.visible=false;});
    }
    this.root.rotation.order='YXZ';
  }
  get root() { return (this.vehicle ?? this.body)!.root; }
  readyUpgrade(models: MobileModels) {
    return (this.waitRoom && models.roomReady) ||
      (!!this.waitOwn && models.ownReady(this.waitOwn)) ||
      (this.waitWardrobe && models.wardrobeReady);
  }

  update(p: Peer,dt: number,host: Host,distance: number) {
    this.age += dt;
    const ground = p.kind==='boat' ? p.y : host.world.height(p.x,p.z,p.y);
    const lift = p.action==='jump' ? clamp(p.y-ground,0,2.5) : 0;
    const speed = p.action==='away' ? 0 : clamp(p.speed,-95,95);
    const turn = clamp(delta(this.yaw,p.yaw)*.53/Math.max(.016,dt),-1,1);
    const root = this.root;
    root.position.set(p.x,ground+.012+lift,p.z);
    root.rotation.y = this.yaw = p.yaw;
    if (this.vehicle) {
      this.vehicle.update(dt,speed,turn,p.action==='brake',host.graphics.day<.6);
      if (this.rider) {
        const boat = p.kind==='boat';
        this.rider.update(dt,speed,boat?'boat':'moto');
        if (boat) root.rotation.x = Math.sin(this.age*1.8)*.016;
        else root.rotation.z += (-turn*Math.min(.34,Math.abs(speed)*.023)-root.rotation.z)*(1-Math.exp(-9*dt));
      }
    } else {
      const { gear } = p, { held } = this, shot = newShots(this.last,gear);
      held.shots += shot;
      this.last = gear;
      this.blow = shot && gear?.weapon==='bat' ? .56 : Math.max(0,this.blow-dt);
      const action: Action = this.blow ? `clip:swing_2h_${held.shots%2?'a':'b'}` : p.action==='jump'||p.action==='sit'||p.action==='dance'||p.action==='wave' ? p.action :
        Math.abs(speed)>.2 ? (p.action==='run'||Math.abs(speed)>3?'run':'walk') : 'idle';
      this.body!.update(dt,speed,action,lift);
      this.loading = gear?.stance==='reload' ? this.loading+dt/1.35 : 0;
      held.weapon = gear?.weapon ?? 'fists';
      held.ready = gear?.stance==='ready';
      held.aim = gear?.stance==='aim';
      held.reload = this.loading<1 ? this.loading : 0;
      held.speed = Math.abs(speed);
      held.busy = p.action==='sit'||p.action==='dance'||p.action==='wave';
      held.reach = held.weapon==='stun' ? 7 : 14;
      this.body!.hold?.(dt,held);
    }
    // Everyone may arrive at the same spawn. Never let another body fill the
    // local camera, especially when riding past a bus or sharing a lane.
    const camera = host.graphics.camera.position;
    const reach = (this.vehicle?.length ?? 1)*.5;
    root.visible = distance > (this.vehicle ? 1.55 : .46) &&
      (camera.y > root.position.y+height[p.kind]*(p.kind==='foot'?root.scale.y:1) || Math.hypot(camera.x-p.x,camera.z-p.z)>reach+.3);
  }
  dispose() {
    this.tag.dispose();
    this.rider?.dispose();
    this.body?.dispose();
    this.vehicle?.dispose();
  }
}

class Pin {
  readonly ring = new Mesh(new RingGeometry(1,1.13,32),new MeshBasicMaterial({
    transparent:true,opacity:.87,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
  }));
  readonly tag: Tag;
  constructor(host: HTMLElement) {
    this.tag = new Tag(host,true);
    this.ring.rotation.x = -Math.PI/2;
  }
  dispose() {
    this.tag.dispose();
    this.ring.removeFromParent();
    this.ring.material.dispose();
    this.ring.geometry.dispose();
  }
}

export class MobileOnline implements Adapter {
  readonly markers: MobileMarker[] = [];
  target?: MobileMarker;
  private readonly layer = element('mh-friends');
  private readonly spots: Box[] = [];
  private readonly controls: Box[] = [];
  private observer?: ResizeObserver;
  private readonly point = new Vector3();
  private readonly guests = new Map<number,Guest>();
  private pin?: Pin;
  private frame = 0;
  private loading = false;
  private retry = 0;
  private readonly ownLoading = new Set<string>();
  private readonly ownRetry = new Map<string,number>();
  private wardrobeLoading = false;
  private wardrobeRetry = 0;
  private disposed = false;

  constructor(private host: Host) {
    this.layer.hidden = host.clean;
    host.host.prepend(this.layer);
  }

  land(x:number,z:number,yaw:number) {
    return !!this.host.land?.(x,z,yaw);
  }
  sample(): Pose | null {
    if (this.disposed || !this.host.ready()) return null;
    const {pos,car,speed,jumpHeight,model,weapon,held} = this.host.player;
    const index = car ? car.variant%8 : -1;
    const kind: Kind = !car ? 'foot' : car.stunt ? 'moto' : index===0&&car.variant!==8 ? 'taxi' :
      index===7 ? 'combi' : index===4 ? 'truck' : 'car';
    const lead = this.host.lead?.() ?? (model.root.name==='teo'?'teo':'maca');
    const pose: Pose = {
      x:pos.x,y:pos.y+(car?0:jumpHeight),z:pos.z,yaw:pos.yaw,kind,speed,lead,
      action:car ? (car.brake?'brake':'idle') : jumpHeight>.001 ? 'jump' : speed>3 ? 'run' : 'idle',
      gear:car||!held||held.busy ? undefined : {weapon,stance:held.reload?'reload':held.ready?'ready':'free',shots:held.shots},
    };
    return validPose(pose) ? pose : null;
  }

  look(): Look | null {
    if (this.disposed) return null;
    return this.host.look?.() ?? null;
  }

  private requestModels() {
    if (this.host.models.roomReady || this.loading || this.retry>performance.now()) return;
    this.loading = true;
    void this.host.models.loadRoom().catch(()=>{this.retry=performance.now()+30000;})
      .finally(()=>{this.loading=false;});
  }

  private requestOwn(body: string) {
    if (this.host.models.ownReady(body) || this.ownLoading.has(body) || (this.ownRetry.get(body)??0)>performance.now()) return;
    this.ownLoading.add(body);
    void this.host.models.loadOwn(body).catch(()=>{this.ownRetry.set(body,performance.now()+30000);})
      .finally(()=>{this.ownLoading.delete(body);});
  }

  private requestWardrobe() {
    if (this.host.models.wardrobeReady || this.wardrobeLoading || this.wardrobeRetry>performance.now()) return;
    this.wardrobeLoading = true;
    void this.host.models.loadWardrobe().catch(()=>{this.wardrobeRetry=performance.now()+30000;})
      .finally(()=>{this.wardrobeLoading=false;});
  }

  private reserveHud() {
    if (!this.observer) {
      const play=this.host.host;
      const watched=[
        ...play.querySelectorAll('.mh-radar,.mh-info>*,.mh-tools,.mh-objective,.mh-toast,.mh-stick,.mh-actions'),
        ...document.querySelectorAll('.sala-info.touch>*'),
      ];
      const measure=()=>{
        this.controls.length=0;
        for (const el of watched) {
          const {x,width,top,bottom}=el.getBoundingClientRect();
          if (width && bottom>top) this.controls.push({x:x+width/2,radius:width/2,top,bottom});
        }
      };
      // Nothing in the animation loop measures layout after this initial pass.
      this.observer=new ResizeObserver(measure);
      this.observer.observe(play);
      for (const el of watched) this.observer.observe(el);
      measure();
    }
    this.spots.push(...this.controls);
    const {model}=this.host.player;
    if (model.root.visible) {
      this.point.copy(model.root.position);
      this.point.y+=1.86;
      this.point.project(this.host.graphics.camera);
      const top=(1-this.point.y)*innerHeight*.5;
      this.spots.push({x:(1+this.point.x)*innerWidth*.5,radius:22,top:top-5,bottom:top+86});
    }
  }

  draw(peers: readonly Peer[],dt: number,marker?: Marker) {
    if (this.disposed || !this.host.ready()) { this.clear(); return; }
    const {player,world,graphics,models,clean} = this.host;
    const here = player.pos;
    const range = (p: {x:number;z:number}) => Math.hypot(p.x-here.x,p.z-here.z);
    if (this.target && range(this.target)<(player.car?6:3.5)) this.clearWaypoint();
    this.frame++;
    this.spots.length = this.markers.length = 0;
    if (peers.length || marker) {
      graphics.camera.updateMatrixWorld();
      if (!clean) this.reserveHud();
    }
    if (marker && inCity(marker.x,marker.z)) {
      const {x,z} = marker, distance = range(marker);
      const pin: MobileMarker = {x,z,name:text(marker.label,36)||this.meetingName,kind:'meeting',color:color(marker.color)};
      this.markers.push(pin);
      const selected=this.target?.x===x&&this.target.z===z;
      // Race gates can be announced just before their first draw call.
      if (selected) this.target!.name=pin.name;
      // The local GPS already draws an arrow and a ring for a selected pin.
      if (!clean && distance<120 && !selected && world.ready(x,z)) {
        if (!this.pin) {
          this.pin = new Pin(this.layer);
          graphics.root.add(this.pin.ring);
        }
        const {ring} = this.pin;
        ring.visible = true;
        ring.material.color.setHex(marker.color & 0xffffff);
        ring.position.set(x,world.height(x,z)+.1,z);
        ring.scale.setScalar(Math.max(1,distance*.036));
      } else if (this.pin) {
        this.pin.ring.visible=false;
        this.pin.tag.hide();
      }
    } else if (this.pin) { this.pin.dispose(); this.pin=undefined; }

    for (let i=0; i<Math.min(7,peers.length); i++) {
      const p = peers[i];
      if (!p || !Number.isSafeInteger(p.id) || p.id<=0 || !validPose(p)) continue;
      const distance = range(p);
      const item: MobileMarker = {x:p.x,z:p.z,name:text(p.name,28),color:color(p.color),kind:'peer'};
      this.markers.push(item);
      let guest = this.guests.get(p.id);
      if (distance>(guest?123:117) || (p.kind!=='boat' && !world.ready(p.x,p.z))) continue;
      const { own, key } = wearing(p.look, p.lead);
      const customBody = own && own.body !== 'maca' && own.body !== 'teo' ? own.body : '';
      const needRoom = (!customBody && p.lead==='teo')||p.action==='wave'||p.action==='dance'||p.kind==='bus'||p.kind==='truck'||p.kind==='moto'||p.kind==='boat';
      if (needRoom) this.requestModels();
      if (customBody && (p.kind==='foot'||p.kind==='moto'||p.kind==='boat')) this.requestOwn(customBody);
      else if (own && !customBody && hasCustomColors(own) && (p.kind==='foot'||p.kind==='moto'||p.kind==='boat')) this.requestWardrobe();
      if (!guest || guest.kind!==p.kind || guest.lead!==p.lead || guest.lookKey!==key || guest.readyUpgrade(models)) {
        guest?.dispose();
        guest = new Guest(models,this.layer,p,own);
        this.guests.set(p.id,guest);
        graphics.root.add(guest.root);
      }
      guest.frame=this.frame;
      guest.update(p,dt,this.host,distance);
      if (!clean) {
        const tall = p.kind==='foot' ? height.foot * guest.root.scale.y : height[p.kind];
        this.point.set(p.x,guest.root.position.y+tall,p.z).project(graphics.camera);
        guest.tag.show(this.point,item,text(p.phrase,54),distance,this.spots);
        if (distance<20 && guest.root.visible && Math.abs(this.point.z)<1 && (p.kind==='foot'||p.kind==='moto')) {
          const box=guest.face;
          box.x=(1+this.point.x)*innerWidth*.5;
          box.top=(1-this.point.y)*innerHeight*.5;
          box.bottom=box.top+48;
          this.spots.push(box);
        }
      }
    }
    for (const [id,guest] of this.guests) if (guest.frame!==this.frame) {
      guest.dispose(); this.guests.delete(id);
    }
    if (marker && this.pin?.ring.visible) {
      const {tag,ring} = this.pin;
      this.point.copy(ring.position); this.point.y+=1.5;
      tag.show(this.point.project(graphics.camera),this.markers[0],'',range(marker),this.spots);
    }
  }

  private get meetingName() { return this.host.es?'Punto de encuentro':'Meeting point'; }
  waypoint(x: number,z: number) {
    if (!inCity(x,z) || this.disposed || !this.host.ready()) return;
    const match = this.markers.find(o=>o.x===x && o.z===z);
    // Freeze a local snapshot. Later movements or incoming pins cannot
    // redirect the navigation worker without a new local choice.
    this.target = {x,z,name:match?.name || this.meetingName,kind:'meeting',color:match?.color};
  }
  clearWaypoint() { this.target=undefined; }
  async travel(x: number,z: number) {
    if (!inCity(x,z) || this.disposed || !this.host.ready()) return false;
    const peer=this.markers.some(m=>m.kind==='peer' && Math.hypot(m.x-x,m.z-z)<2.5);
    return this.host.travel(x,z,peer);
  }
  clear() {
    if (!this.observer && !this.target && !this.pin && !this.guests.size && !this.markers.length) return;
    this.observer?.disconnect(); this.observer=undefined;
    this.controls.length=0;
    this.clearWaypoint();
    if (this.guests.size) {
      for (const guest of this.guests.values()) guest.dispose();
      this.guests.clear();
    }
    if (this.pin) { this.pin.dispose(); this.pin=undefined; }
    this.markers.length=this.spots.length=0;
  }
  dispose() {
    this.disposed = true;
    this.clear();
    this.layer.remove();
  }
}
