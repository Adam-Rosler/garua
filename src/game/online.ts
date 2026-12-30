// Desktop presentation for a room. These bodies have no gameplay entity,
// controller or collision shape. Only a local UI action may request travel.
import type { Game } from './game';
import type { Blip } from './hud';
import { ROAM_SLOT } from './save';
import type { Ctx, Vehicle } from '../core/types';
import type { Adapter, Gear, Kind, Marker, Peer, Pose } from '../online/api';
import type { Look } from '../online/look';
import type { Outfit } from '../player/wardrobe';
import { OWN, ownPalette, wearableLook, type Own } from '../player/identity';
import { buildOf, scaleOf } from '../player/own';
import { inCity, limit as roomSize } from '../online/protocol';
import { Human } from '../actors/human';
import { GuestArms } from './online.arms';
import type { Combat } from '../combat';
import type { Service as Actors } from '../actors';
import { isAdultAvatar, makeLook } from '../actors/look';
import { Veh } from '../vehicles/vehicle';
import type { Service as Vehicles } from '../vehicles';
import { LAMP } from '../vehicles/mesh';
import { IF } from '../gfx/scene';
import { project } from '../ui/state';
import type { Ui } from '../ui';

const cars: Record<Exclude<Kind, 'foot'>, string> = {
  car: 'sedan_puquio', taxi: 'taxi_puquio', combi: 'minibus', bus: 'bus_costanero',
  truck: 'truck_carguero', moto: 'moto_400', boat: 'rowboat_motor'
};
const city = (x: number, z: number) => inCity(Math.round(x * 10), Math.round(z * 10));
const height = (y: number) => Number.isFinite(y) && y >= -120 && y <= 1800;
const rgb = (value: number) => '#' + (value & 0xffffff).toString(16).padStart(6, '0');
const limit = (x: number, max: number) => Math.max(-max, Math.min(max, x));
const text = (s: string, n: number) => typeof s === 'string' ? s.slice(0, n) : '';
const ignore = () => {};

function vehicleKind(v: Vehicle): Kind {
  if (v.spec?.cls === 'taxi' || v.spec?.id?.startsWith('taxi_')) return 'taxi';
  if (v.spec?.cls === 'minibus' || v.spec?.cls === 'van') return 'combi';
  switch (v.type) {
    case 'moto': case 'bicycle': return 'moto';
    case 'truck': case 'boat': case 'bus': return v.type;
    default: return 'car';
  }
}

function available(g: Game) {
  const p = g.ctx.player;
  if (g.autoSlot !== ROAM_SLOT || !g.free || g.visiting || g.testing || g.hud.black || g.travel.busy ||
      !p?.ent?.alive || p.inside || p.mode === 'cutscene' || p.mode === 'dead') return false;
  const q = p.pos;
  return !!q && city(q[0], q[2]) && Number.isFinite(q[1]) && !g.ctx.interiors?.at([q[0], q[1] + .85, q[2]]);
}

const shown: Record<string, Gear['weapon']> = { service_pistol: 'pistol', stun_gun: 'stun', bat: 'bat' };
const fired = { shots: 0, since: 9, blow: false };
/** The three weapons that both versions of the game have. Anything else stays unseen for the others. */
function gearOf(g: Game): Gear | undefined {
  const w = (g.ctx.combat as any)?.all?.get(g.ctx.player!.ent.id), weapon = shown[w?.def?.id];
  if (!weapon) return;
  const blow = weapon === 'bat' && w.mode === 'melee';
  if (weapon === 'bat' ? blow && !fired.blow : w.sinceShot < fired.since && w.sinceShot < .4) fired.shots++;
  fired.since = w.sinceShot; fired.blow = blow;
  return { weapon, stance: w.mode === 'reload' ? 'reload' : w.aimK > .5 ? 'aim' : w.readyK > .5 ? 'ready' : 'free', shots: fired.shots & 3 };
}

function pose(g: Game): Pose | null {
  const c = g.ctx, p = c.player;
  if (!p || !available(g)) return null;
  const h = p.ent, v = p.vehicle;
  const [x, y, z] = v?.pos ?? p.pos;
  const yaw = v?.yaw ?? p.yaw;
  const vx = h.vel[0], vz = h.vel[2], d = Math.hypot(vx, vz);
  const speed = v ? v.speed : vx * Math.sin(yaw) + vz * Math.cos(yaw) < -.1 ? -d : d;
  if (!city(x, z) || !height(y) || !Number.isFinite(yaw) || !Number.isFinite(speed)) return null;
  const anim = h.playing ?? '';
  const action: Pose['action'] = c.time.scale <= 0 ? 'away' : v ? v.braking || v.ctrl.brake > .1 ? 'brake' : 'idle' :
    /wave|attention/.test(anim) ? 'wave' : /danc/.test(anim) ? 'dance' : /sit|seated/.test(anim) ? 'sit' :
    /jump|fall/.test(anim + ' ' + h.gait.style) ? 'jump' : d > 2.45 ? 'run' : 'idle';
  return { x, y, z, yaw, speed: action === 'away' ? 0 : speed, kind: v ? vehicleKind(v) : 'foot', lead: p.who, action, gear: v ? undefined : gearOf(g) };
}

/** What the others are told once, on joining: body, colours and the name of an own character. Maca and Teo keep their names out of it. */
function lookOf(g: Game): Look | null {
  const P: any = g.ctx.player, W = P?.wardrobe; if (!W?.identity) return null;
  const own: Own | null = W.identity.as(P.who), me = own ?? W.identity.of(P.who), o: Outfit = W.get(W.current);
  const hex = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '';
  const cloth = (o.id === OWN ? me && ownPalette(me) : o.palette) ?? {} as any;
  const look: Look = { body: own?.body ?? P.who, hair: me?.hair ?? 'propio', skin: me?.skin ?? 'propio', top: hex(cloth.top), bottom: hex(cloth.bottom), shoes: hex(cloth.shoes), size: own?.size ?? 0, build: own?.build ?? 0, name: own ? own.nick || own.name : '' };
  return look;
}
/** A look that this version of the game can draw, for a player on the record of `lead`. Everything else is Maca or Teo, as before. */
export const wearable = (l: Look | undefined, lead: Pose['lead']): Own | null => wearableLook(l, lead);

/** Label and optional short message. Neither string can create markup. */
class Tag {
  readonly el = document.createElement('div');
  private title = document.createElement('span');
  private bubble = document.createElement('span');
  private readonly xy = [0, 0, 0];
  private color = -1;
  private readonly size = [0, 0];
  private textScale = '';
  private w = 0;
  private h = 0;
  private x = 0;
  private bottom = 0;
  private scale = 1;
  private distance = 0;
  constructor(root: HTMLElement, marker = false) {
    this.el.className = marker ? 'sala-pin' : 'sala-name';
    this.el.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:.38rem;max-width:min(33rem,42vw);font:680 clamp(12px,calc(1.8rem * var(--ts,1)),26px)/1.15 var(--text,sans-serif);text-align:center;overflow-wrap:anywhere;filter:drop-shadow(0 2px 3px #03101766)';
    this.title.style.cssText = 'display:block;padding:.34em .64em;background:rgb(6 22 26 / .88);color:#f8efd9;border-left:.3em solid var(--peer);border-radius:3px;white-space:nowrap;max-width:100%;text-overflow:ellipsis;overflow:hidden';
    this.bubble.style.cssText = 'padding:.48em .7em;background:#fff3d7;color:#0a191d;border-radius:6px;font-weight:730';
    const tip = document.createElement('i');
    tip.style.cssText = 'height:0;width:0;border-left:.38em solid transparent;border-right:.38em solid transparent;border-top:.48em solid var(--peer);margin-top:-.42rem';
    this.el.append(this.bubble, this.title, tip);
    root.append(this.el);
  }
  draw(c: Ctx, p: number[], name: string, phrase: string, color: number, dist: number, visible: Tag[]) {
    if (dist >= 150 || !project(c, p, this.xy) || this.xy[2] < .8 || this.xy[0] < 0 || this.xy[0] > innerWidth || this.xy[1] < 14 || this.xy[1] > innerHeight) {
      this.el.style.visibility = 'hidden';
      return;
    }
    if (this.color !== color) { this.el.style.setProperty('--peer', rgb(color)); this.color = color; }
    if (this.title.textContent !== name || this.bubble.textContent !== phrase) {
      this.title.textContent = name; this.bubble.textContent = phrase; this.bubble.hidden = !phrase;
      this.size[0] = 0;
    }
    this.el.style.visibility = '';
    this.distance = dist;
    visible.push(this);
  }
  /** Measure only on a caption or viewport change, before writing transforms.
   * Players at the same meeting point otherwise obscure one another's names. */
  measure(scale: string) {
    if (this.size[0] === innerWidth && this.size[1] === innerHeight && this.textScale === scale) return;
    this.w = this.el.offsetWidth;
    this.h = this.el.offsetHeight;
    if (this.w && this.h) { this.size[0] = innerWidth; this.size[1] = innerHeight; this.textScale = scale; }
  }
  static arrange(tags: Tag[], place: boolean) {
    const css = document.documentElement?.style;
    const scale = css ? css.fontSize + '/' + css.getPropertyValue('--ts') : '';
    for (const tag of tags) tag.measure(scale);
    tags.sort((a, b) => b.xy[1] - a.xy[1]);
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i], dist = t.distance, k = t.scale = Math.round(Math.max(.78, 1 - dist * .003) * 100) / 100;
      // Leave the top centre free for the room status and the race clock.
      const half = t.w * k / 2;
      // Free roam can announce several nearby landmarks in a row. Keep
      // conversations visible beneath their headings, just like the HUD.
      const clearTop = place && Math.abs(t.xy[0] - innerWidth / 2) < innerWidth * .3 + half ?
        innerHeight * .29 : Math.abs(t.xy[0] - innerWidth / 2) < 150 + half ? 92 : 4;
      const min = t.h * k + clearTop;
      // Aim above the avatar first. When the stack hits the top edge, try
      // the nearest spare column to either side of a previous caption.
      let cost = Infinity;
      const column = (x: number) => {
        x = Math.max(half + 3, Math.min(innerWidth - half - 3, x));
        let bottom = Math.max(t.xy[1], min);
        for (let j = 0; j < i; j++) {
          const a = tags[j];
          if (Math.abs(x - a.x) < half + a.w * a.scale / 2 + 4)
            bottom = Math.min(bottom, a.bottom - a.h * a.scale - 3);
        }
        const score = Math.abs(x - t.xy[0]) + Math.abs(bottom - t.xy[1]) + (bottom < min ? innerWidth + innerHeight : 0);
        if (score < cost) { cost = score; t.x = x; t.bottom = bottom; }
      };
      column(t.xy[0]);
      if (t.bottom < min) for (let j = 0; j < i; j++) {
        const a = tags[j], gap = half + a.w * a.scale / 2 + 5;
        column(a.x - gap); column(a.x + gap);
      }
      const style = t.el.style;
      style.transform = 'translate3d(' + Math.round(t.x) + 'px,' + Math.round(t.bottom) + 'px,0) translate(-50%,-100%) scale(' + k.toFixed(2) + ')';
      style.transformOrigin = 'bottom center';
      style.opacity = String(Math.min(1, (150 - dist) / 24));
      style.zIndex = String(Math.round(160 - dist));
    }
  }
}

/** A private driver rig and render record. Never call the vehicle service's
 * spawn, embody, drive or damage paths for another player. */
class Ride {
  private car?: Veh;
  private lamps = new Float32Array(20);
  private bits = -1;
  constructor(private service: Vehicles, private id: string, private seed: number) {
    void service.models.load(id, 4);
  }
  update(p: Peer, dt: number, dist: number): Veh | undefined {
    const s = this.service, model = s.models.get(this.id);
    if (model.state !== 'ready' || !model.looks.length || !model.mesh || !model.rig) return;
    if (!this.car) {
      this.car = new Veh(s, this.id, model, [p.x, p.y, p.z], p.yaw, { mode: 'rail', seed: this.seed, locked: true });
      this.car.damage = ignore;
    }
    const v = this.car, turn = p.yaw - v.yaw;
    const steer = limit(Math.atan2(Math.sin(turn), Math.cos(turn)) / Math.max(dt, .016) * .43, .9);
    v.steer += (steer - v.steer) * (1 - Math.exp(-12 * dt));
    v.speed = p.action === 'away' ? 0 : limit(p.speed, 100);
    v.yaw = p.yaw; v.dist = dist; v.tilt = 0;
    v.rpos[0] = v.pos[0] = p.x; v.rpos[1] = v.pos[1] = p.y; v.rpos[2] = v.pos[2] = p.z;
    v.rquat[0] = v.rquat[2] = 0; v.rquat[1] = Math.sin(p.yaw / 2); v.rquat[3] = Math.cos(p.yaw / 2);
    v.vel[0] = Math.sin(p.yaw) * v.speed; v.vel[2] = Math.cos(p.yaw) * v.speed;
    if (v.rec < 0) v.show();
    if (v.rec < 0) return;
    s.R.setPose(v.rec, v.rpos, v.rquat);
    for (let i = 0; i < v.ang.length; i++) {
      const wheel = v.spec.wheels[i];
      v.ang[i] += v.speed * dt / Math.max(.1, wheel.r);
      v.ws1[3 * i + 1] = wheel.steer ? v.steer * .45 : 0;
    }
    v.articulate(1, dt);
    const dark = s.ctx.env.state.lamps > .2, brake = p.action === 'brake';
    const bits = +dark + 2 * +brake + 4 * +(v.speed < -.2);
    if (bits !== this.bits) {
      this.bits = bits;
      const a = this.lamps;
      a[LAMP.head - 1] = a[LAMP.tail - 1] = a[LAMP.plate - 1] = +dark;
      a[LAMP.reverse - 1] = +(v.speed < -.2); a[LAMP.brake - 1] = +brake;
      a[LAMP.taxi - 1] = +(p.kind === 'taxi'); a[LAMP.drl - 1] = .35;
      s.R.setLamps(v.rec, a);
    }
    // Regular vehicle streaming resets the minimum every 300 ms. Add this
    // record's current demand without lowering a local car's detail.
    const tex = s.ctx.gfx.tex, pixels = s.ctx.canvas.height / (2 * Math.tan(s.ctx.view.fov / 2) * Math.max(.6, dist));
    for (const entry of model.sets) {
      const t = tex.sets.get(entry.set);
      if (!t) continue;
      t.min = Math.max(t.min, entry.mpr * pixels); t.last = tex.frame;
      if (t.state === 'none') tex.request(entry.set);
    }
    return v;
  }
  dispose() { this.car?.hide(); this.car = undefined; }
}

class Guest {
  private actor?: Human;
  private arms?: GuestArms;
  private ride?: Ride;
  private gesture = '';
  private head = [0, 0, 0];
  private tag: Tag;
  private own: Own | null;
  constructor(root: HTMLElement, private c: Ctx, private actors: Actors | undefined, readonly lead: Pose['lead'], readonly kind: Kind, readonly id: number, readonly look: Look | undefined) {
    this.own = wearable(look, lead);
    this.tag = new Tag(root);
    if (kind !== 'foot' && c.vehicles) this.ride = new Ride(c.vehicles as Vehicles, cars[kind], id);
  }
  private body(p: Peer) {
    const a = this.actors;
    if (!a?.cast || !a.people) return;
    const own = this.own, fresh = !!own && own.body !== this.lead;
    const av = a.cast.by.get(own?.body ?? this.lead);
    if (!av || !isAdultAvatar(av)) { this.own = null; return; }
    a.cast.need(av);
    if (av.state !== 2 || !a.textured({ av })) return;
    const look = makeLook(a.cast, av, this.id, own && fresh ? { scale: scaleOf(own.body, own.size), build: buildOf(own.build), skin: [1, 1, 1], hair: [1, 1, 1] } : undefined);
    const h = new Human(a, this.c, { av, cls: a.classOf(av), pos: [p.x, p.y, p.z], yaw: p.yaw, seed: this.id, scale: look.scale, age: 'adult' });
    h.look = look; h.autoLook = false; h.nextIdle(true);
    h.inst = this.c.gfx.scene.addInstance(av.h, { pos: h.pos, scale: h.scale, dynamic: true, flags: IF.HIDDEN });
    if (own) (this.c.player as any)?.wardrobe?.paint?.(h, this.lead, own.top || own.bottom || own.shoes ? OWN : 'casual', 0, 0, own);
    av.users = (av.users ?? 0) + 1;
    // This set drives visibility, skeletal skinning and LOD only. Avoid the
    // combat/AI set, entity registry, hero wardrobe and local rider tables.
    a.people.add(h);
    return h;
  }
  draw(p: Peer, dt: number, dist: number, visible: Tag[]) {
    const v = this.ride?.update(p, dt, dist);
    if (!this.actor && (this.kind === 'foot' || v)) this.actor = this.body(p);
    const h = this.actor;
    if (h && v) {
      if (!h.seat && v.spec.seats.length) { h.seat = { v: v as unknown as Vehicle, i: 0 }; v.seats[0] = h; }
    } else if (h) {
      const jump = Math.hypot(h.pos[0] - p.x, h.pos[1] - p.y, h.pos[2] - p.z) > 6;
      const speed = p.action === 'away' ? 0 : limit(p.speed, 12);
      h.pos[0] = p.x; h.pos[1] = p.y; h.pos[2] = p.z; h.yaw = p.yaw;
      h.vel[0] = Math.sin(p.yaw) * speed; h.vel[2] = Math.cos(p.yaw) * speed;
      h.gait.speed = speed;
      h.gait.style = p.action === 'jump' ? 'fall' : undefined;
      if (jump) h.reset();
      const clip = p.action === 'wave' ? 'wave' : p.action === 'dance' ? 'dance' : p.action === 'sit' ? 'sit_chair_idle_neutral_01' : '';
      if (clip !== this.gesture) {
        if (this.gesture) h.stop(undefined, .15);
        this.gesture = clip;
        if (clip && h.svc.has(clip, h.sex)) h.play({ clip, root: 'none', upper: clip === 'wave', loop: true, fade: .18 });
      }
      if (p.gear && !this.arms && this.c.combat) this.arms = new GuestArms(h, this.c, this.c.combat as unknown as Combat);
      this.arms?.update(p.gear, Math.abs(speed), !!clip, dt);
    }
    const head = this.head;
    head[0] = p.x; head[1] = p.y + Math.max(2.05, (v?.height ?? 0) + .4); head[2] = p.z;
    this.tag.draw(this.c, head, text(p.name, 32), text(p.phrase, 100), p.color, dist, visible);
  }
  dispose() {
    this.tag.el.remove();
    this.arms?.dispose(); this.arms = undefined;
    const h = this.actor;
    if (h && this.actors) {
      h.seat = null; h.removed = true;
      this.actors.people.delete(h);
      if (h.inst >= 0) this.c.gfx.scene.removeInstance(h.inst);
      h.inst = -1; h.av.users--;
    }
    this.ride?.dispose();
  }
}

export function desktopOnline(g: Game): Adapter {
  const c = g.ctx, guests = new Map<number, Guest>(), seen = new Set<number>();
  const visible: Tag[] = [];
  let root: HTMLElement | undefined, disposed = false;
  let marker: { data: Marker; tag: Tag; blip: Blip; pos: number[] } | undefined;
  let actors: Actors | undefined;
  let pin: [number, number] | undefined;
  const clearWaypoint = () => {
    // The desktop GPS retains the tuple itself. A replacement placed by the
    // player belongs to them even if it has exactly the same coordinates.
    const map = c.ui?.map;
    if (pin && map?.waypoint === pin) map.setWaypoint(null);
    pin = undefined;
  };
  const layer = () => {
    if (!root) {
      root = document.createElement('div');
      root.className = 'sala-world';
      root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;isolation:isolate';
      c.uiRoot.prepend(root);
    }
    return root;
  };
  const clearMarker = () => { marker?.tag.el.remove(); marker?.blip.remove(); marker = undefined; };
  return {
    sample: () => disposed ? null : pose(g),
    land(x,z,yaw) {
      const player:any=c.player;
      if(disposed||!available(g)||player.vehicle||!c.world||!c.physics||!player.warp)return false;
      const feet=g.travel.landing(x,z);
      if(!feet||Math.abs(feet[1]-player.pos[1])>1)return false;
      for(const a of c.actors?.all??[])if(a!==player.ent&&Math.hypot(a.pos[0]-x,a.pos[2]-z)<1)return false;
      player.warp(feet,yaw);
      player.cam.yaw=yaw;player.cam.snap();
      return true;
    },
    look: () => disposed ? null : lookOf(g),
    draw(peers, dt, mark) {
      if (disposed) return;
      const playing = available(g), view = c.view.pos;
      seen.clear(); visible.length = 0;
      if (playing) for (const p of peers) {
        if (seen.size === roomSize - 1) break;
        if (!Number.isSafeInteger(p.id) || p.id <= 0 || seen.has(p.id) || !city(p.x, p.z) ||
          !height(p.y) || !Number.isFinite(p.yaw) || !Number.isFinite(p.speed) || !Number.isFinite(p.age) || p.age >= 16 ||
          (p.lead !== 'teo' && p.lead !== 'maca') || (p.kind !== 'foot' && !Object.hasOwn(cars, p.kind))) continue;
        const d = Math.hypot(p.x - view[0], p.y - view[1], p.z - view[2]);
        if (d >= 150) continue;
        seen.add(p.id);
        let guest = guests.get(p.id);
        if (!guest || guest.lead !== p.lead || guest.kind !== p.kind || guest.look !== p.look) {
          guest?.dispose();
          if (!actors && c.actors) {
            // Seat animation normally updates the spatial index via moved().
            // Detached bodies should never appear in that index.
            actors = Object.create(c.actors) as Actors;
            actors.moved = ignore;
            actors.ragdoll = ignore;
            actors.damage = ignore;
            actors.footstep = ignore;
          }
          guest = new Guest(layer(), c, actors, p.lead, p.kind, p.id, p.look);
          guests.set(p.id, guest);
        }
        guest.draw(p, Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0, d, visible);
      }
      for (const [id, guest] of guests) if (!seen.has(id)) { guest.dispose(); guests.delete(id); }
      if (!playing || !mark || !city(mark.x, mark.z)) clearMarker();
      else {
        const m = marker?.data;
        if (!m || m.x !== mark.x || m.z !== mark.z || m.color !== mark.color || m.label !== mark.label) {
          clearMarker();
          const ground = c.world?.groundY(mark.x, mark.z) ?? 0;
          const pos = [mark.x, (Number.isFinite(ground) ? ground : 0) + 2, mark.z];
          const blip = g.hud.blip({ pos, icon: 'objective', label: text(mark.label, 50), color: rgb(mark.color), prio: 8 });
          marker = { data: { ...mark }, tag: new Tag(layer(), true), blip, pos };
        }
        const from = c.player?.pos ?? view;
        const dist = Math.hypot(mark.x - from[0], mark.z - from[2]);
        if (marker) marker.tag.draw(c, marker.pos, text(mark.label, 50) + ' · ' + Math.round(dist) + ' m', '', mark.color, dist, visible);
      }
      if (root) {
        const hud = (c.ui as Ui | undefined)?.hud_;
        const place = hud?.cards.active === 'place';
        root.hidden = !playing || !visible.length || !c.settings.user.hud || c.time.scale === 0 ||
          !!hud && (!hud.want || hud.mode === 'off' || hud.covered || hud.photo || !!hud.cards.active && !place);
        if (!root.hidden) Tag.arrange(visible, place);
      }
    },
    async travel(x, z) {
      if (disposed || !available(g) || !city(x, z) || g.travel.blocked()) return false;
      return g.travel.to(x, z);
    },
    waypoint(x, z) {
      if (disposed || !available(g) || !city(x, z) || !c.ui?.map) return;
      pin = [x, z];
      c.ui.map.setWaypoint(pin);
    },
    clearWaypoint,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const guest of guests.values()) guest.dispose();
      guests.clear(); seen.clear(); visible.length = 0; clearMarker(); clearWaypoint(); root?.remove();
    }
  };
}
