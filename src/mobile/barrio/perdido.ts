// One mototaxi in all of Miraflores, and it should not be there.
// Shares Yordy's coordinates, rules, payouts and bilingual dialogue with src/game/live/perdido/rules.ts,
// and reuses the procedural 3-wheel mototaxi geometry from src/trips/moto.ts (zero new downloads).
import * as T from 'three';
import {
  AGAIN, BEYOND, CORNER, EDGE, FAR, PERDIDO_ASK, PERDIDO_CHOICES, PERDIDO_FIRST_TOAST,
  PERDIDO_GOALS, PERDIDO_LATER, PERDIDO_PROMPT, PERDIDO_TABLE, PERDIDO_TAKEN,
  YORDY_META, perdidoLostKey, perdidoReward, type End, type PerdidoLine, type Spot,
} from '../../game/live/perdido/rules';
import { cab, rider, wheel } from '../../trips/moto';
import type { MobileCar } from '../models';
import type { Pose, Ride, Site } from '../navigation';
import { aim, along, distance, type Car } from '../streets';
import type { Ask } from './ask';
import type { Extra, Hold, Role } from './actor';
import { Scene, type City, type Script } from './scene';
import { Haul, Track } from './track';

export interface PerdidoState { home: number; met: number; wait: number }

const yordyRole: Role = { name: YORDY_META.name, model: 'm_adult_03', fallback: 7, coat: YORDY_META.coat, scale: .96 };
const BENCH: [number, number, number] = [0, .38, -.82];
const SADDLE: [number, number, number] = [0, .38, .18];
// The city clock runs at 95 real seconds per in-game hour.
const cooldown=(end:End)=>AGAIN[end]*95/60;

/** Procedural three-wheel mototaxi built from existing src/trips/moto.ts geometry (zero asset download). */
export function mototaxiModel(color = YORDY_META.coat): MobileCar & { driverMesh: T.Mesh } {
  const shellGeo = cab(color,.16);
  const wheelGeo = wheel();
  const riderGeo = rider();
  const lightGeo = new T.BoxGeometry(.118, .12, .022);
  const contactGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const paintMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .68, metalness: .12 });
  const rubberMat = new T.MeshLambertMaterial({ vertexColors: true });
  const darkMat = new T.MeshBasicMaterial({ color: 0x191824, transparent: true, opacity: .35, depthWrite: false });
  const brakeMat = new T.MeshBasicMaterial({ color: 0xdd180b });
  const lampsMat = new T.MeshBasicMaterial({ color: 0xe9ebe3 });

  const root = new T.Group(); root.name = 'Mototaxi';
  const frame = new T.Group();
  const shade = new T.Mesh(contactGeo, darkMat);
  shade.position.set(0, .022, -.19); shade.scale.set(.85, 1, 1.53);
  root.add(frame, shade);
  frame.add(new T.Mesh(shellGeo, paintMat));

  const driverMesh = new T.Mesh(riderGeo, rubberMat);
  driverMesh.name = 'mototaxi_driver';
  driverMesh.visible = false;
  frame.add(driverMesh);

  const front = new T.Mesh(lightGeo, lampsMat);
  front.scale.set(1.71, 1, 1); front.position.set(0, .866, 1.22);
  frame.add(front);

  const tires: T.Mesh[] = [];
  for (const i of [-1, 1, 0]) {
    const t = new T.Mesh(wheelGeo, rubberMat);
    t.position.set(.582 * i, .255, i === 0 ? 1.054 : -.892);
    root.add(t); tires.push(t);
    if (i) {
      const l = new T.Mesh(lightGeo, brakeMat);
      l.position.set(.55 * i, .758, -1.387);
      frame.add(l);
    }
  }
  let spin = 0;
  return {
    root, driverMesh, length: 2.78, width: 1.44,
    update(dt, speed, steer, brake, night) {
      spin = (spin + speed * dt / .252) % (Math.PI * 2);
      tires.forEach((t, i) => t.rotation.set(spin, i === 2 ? steer * .5 : 0, 0, 'YXZ'));
      frame.rotation.z = T.MathUtils.damp(frame.rotation.z, -steer * Math.min(.049, Math.abs(speed) * .0046), 8, dt);
      brakeMat.color.setHex(brake ? 0xff2216 : night ? 0xc6180c : 0x772323);
      lampsMat.color.setHex(night ? 0xfff8cc : 0xd3d6cd);
    },
    dispose() {
      root.removeFromParent();
      shellGeo.dispose(); wheelGeo.dispose(); riderGeo.dispose(); lightGeo.dispose(); contactGeo.dispose();
      paintMat.dispose(); rubberMat.dispose(); darkMat.dispose(); brakeMat.dispose(); lampsMat.dispose();
    },
  };
}

/** Yordy's lost mototaxi: drive him to Benavides, ride in the back, take it for a spin, or wish him luck. */
export class Perdido extends Scene {
  readonly id = 'perdido';
  last: End | null = null;
  moto?: Car;
  private motoModel?: MobileCar & { driverMesh: T.Mesh };
  private haul?: Haul;
  private ridingBack = false;
  private hoppedOff = false;
  private end: End = 'left';
  private readonly edgeSite: Site;
  private readonly beyondSite: Site;
  constructor(
    c: City,
    ask: Ask,
    hand: Hold,
    private readonly spot: Spot = CORNER,
    private readonly state: PerdidoState = { home: 0, met: 0, wait: 0 },
    private readonly far = FAR,
    edge: readonly [number, number, number] = EDGE,
    beyond: readonly [number, number, number] = BEYOND,
  ) {
    super(c, ask, hand);
    this.edgeSite = { x: edge[0], z: edge[2] };
    this.beyondSite = { x: beyond[0], z: beyond[2] };
    this.start();
  }
  get at(): Site { return this.moto ?? { x: this.spot.berth[0], z: this.spot.berth[2] }; }

  private speak(k: PerdidoLine, me = false) {
    const [es, en] = PERDIDO_TABLE[k];
    if (me) this.mine([es, en]);
    else this.say(YORDY_META.name, 'yordy', [es, en]);
  }
  private *tell(k: PerdidoLine, me = false, limit = 9): Script {
    this.speak(k, me);
    yield* this.hush(limit);
  }
  private *routeTo(dest: Site, from: Pose): Script<Ride | undefined> {
    let ride: Ride | undefined, done = false;
    const target: Pose = { x: dest.x, y: this.c.world.height(dest.x, dest.z, from.y), z: dest.z, yaw: aim(from, dest) };
    void this.c.nav.ride(target, 'courier', from).then(r => { ride = r; done = true; });
    yield* this.until(() => done, 3);
    return ride;
  }
  private *fleeFrom(from: Pose): Script<Ride | undefined> {
    let ride: Ride | undefined, done = false;
    void this.c.nav.ride(from, 'flee').then(r => { ride = r; done = true; });
    yield* this.until(() => done, 3);
    return ride;
  }
  private addMoto(at: Pose): Car {
    const model = this.motoModel = mototaxiModel(YORDY_META.coat);
    const car: Car = {
      x: at.x, y: at.y, z: at.z, yaw: at.yaw,
      index: 3, speed: 0, blockedFor: 0, stale: false,
      variant: 1, model, steering: 0, tilt: 0, brake: false, pinned: true, chase: false, locked: false, temporary:true,
    };
    model.root.position.set(at.x, at.y + .018, at.z);
    model.root.rotation.set(0, at.yaw, 0, 'YXZ');
    this.c.group.add(model.root);
    this.c.streets.cars.push(car);
    this.cars.push(car);
    this.staged = true;
    return car;
  }
  private dismountBack() {
    if (!this.ridingBack) return;
    this.ridingBack = false;
    const { player, streets, world } = this.c, moto = this.moto;
    player.burden = 1;
    player.gesture = undefined;
    if (moto) {
      const out = streets.exitPoint(moto) ?? { x: moto.x, y: world.height(moto.x, moto.z, moto.y), z: moto.z, yaw: moto.yaw };
      player.reset(out);
      player.model.root.position.set(out.x, out.y + .012, out.z);
      player.model.root.rotation.y = out.yaw;
    }
  }
  private releaseDriver() {
    const { player, streets, world } = this.c, moto = this.moto;
    if (!moto || player.car !== moto) return;
    moto.speed = 0;
    if (!player.exit()) {
      streets.drop(moto);
      moto.model.root.visible = true;
      player.car = undefined;
      player.model.root.visible = true;
      player.reset({ x: moto.x, y: world.height(moto.x, moto.z, moto.y), z: moto.z, yaw: moto.yaw });
    }
  }
  protected tick(dt: number) {
    const { c, moto, motoModel } = this;
    if (moto && this.cars.includes(moto)) moto.pinned = true;
    if (motoModel) motoModel.driverMesh.visible = !!moto && c.player.car === moto;
    if(this.haul){
      const next=this.haul.track.pose(this.haul.s+this.haul.speed*dt+.5);
      if(c.world.ready(next.x,next.z))this.haul.update(dt);
      else this.haul.speed=this.haul.car.speed=0;
    }
    if (this.ridingBack && moto) {
      const bench = along(moto, -.82), { player } = c;
      if (player.jumpHeight > .08) this.hoppedOff = true;
      player.pos.x = bench.x;
      player.pos.z = bench.z;
      player.pos.y = moto.y + .36;
      player.pos.yaw = moto.yaw;
      player.speed = Math.abs(moto.speed);
      player.model.root.position.set(player.pos.x, player.pos.y, player.pos.z);
      player.model.root.rotation.y = player.pos.yaw;
    }
  }

  protected *script(): Script {
    const { c, spot, state } = this;
    const metBefore = state.met;
    this.defer(() => {
      this.dismountBack();
      this.releaseDriver();
      if (this.end === 'left' && state.met > metBefore) this.end = 'parted';
      this.last = this.end;
      const wait = cooldown(this.end);
      if (wait) {state.wait = Math.max(state.wait, wait);c.save();}
      c.frame();
    });

    const berth: Pose = {
      x: spot.berth[0], z: spot.berth[2],
      y: c.world.height(spot.berth[0], spot.berth[2], spot.berth[1]),
      yaw: spot.yaw,
    };
    const blocking = c.streets.hitCar(berth.x, berth.z, berth.y, 1.4);
    // Never delete traffic or the player's parked taxi to make room.
    if(blocking)return;
    const moto = this.moto = this.addMoto(berth);
    const stand: Pose = {
      x: spot.stand[0], z: spot.stand[2],
      y: c.world.height(spot.stand[0], spot.stand[2], berth.y),
      yaw: aim({ x: spot.stand[0], z: spot.stand[2] }, berth),
    };
    const yo = this.add(yordyRole, stand, .35);
    yo.action = 'clip:m_cell_phone_talk_01';

    // ---- 1. He hails passers-by until talked to, driven off with, or left behind
    let plan: 'drive' | 'ride' | 'taken' | null = null;
    let told = false, talkNow = false, hailIndex = 0, hailWait = 0;
    while (!plan) {
      const dt = yield;
      if (distance(this.pos, berth) > this.far) { this.end = 'left'; return; }
      if (c.player.car === moto) { plan = 'taken'; break; }
      const d = distance(yo, this.pos);
      hailWait = Math.max(0, hailWait - dt);
      if (!talkNow && d < 17 && c.player.speed < 9 && hailWait <= 0 && !c.talk.speaking && !c.hushed) {
        hailWait = 24;
        yo.look = this.pos;
        this.speak((['hail_0', 'hail_1', 'hail_2'] as const)[hailIndex++ % 3]);
      }
      this.offers = !c.player.car && d < 3.4 ? [{
        at: yo, r: 3.4, first: 5, label: this.pair(PERDIDO_PROMPT), act: () => { talkNow = true; },
      }] : [];
      if (!talkNow) continue;
      talkNow = false; this.offers = [];
      this.busy = true;
      yo.action = undefined; yo.look = this.pos;
      moto.locked=true;
      this.pos.yaw = aim(this.pos, yo);
      c.talk.clear(); c.frame(yo);
      if (!told) {
        told = true;
        yield* this.tell(perdidoLostKey(state.home));
        if (!state.home) { yield* this.tell('where', true); yield* this.tell('why'); }
        yield* this.tell('stares');
      }
      const pick = yield* this.choose(this.pair(PERDIDO_ASK), PERDIDO_CHOICES.map(p => this.pair(p)), 24);
      c.frame();
      if (pick === 0) plan = 'drive';
      else if (pick === 1) plan = 'ride';
      else {
        yield* this.tell('no');
        moto.locked=false;
        yo.action = 'clip:m_cell_phone_talk_01';
        this.busy = false;
      }
    }

    this.offers = [];
    this.busy = true;
    state.met++;
    yo.look = undefined; yo.action = undefined;
    moto.locked = plan==='ride';

    // ---- 2. Both get aboard (or player drives off straight away on 'taken')
    let aboard = false;
    if (plan === 'taken') {
      c.talk.clear();
      this.speak('taken');
      let wait = 0;
      while (wait < 10 && distance(yo, moto) < 30) {
        const dt = yield; wait += dt;
        if (distance(this.pos, moto) > 130) { this.end = 'parted'; return; }
        if (distance(yo, moto) < 2.6 && Math.abs(moto.speed) < 1.5) {
          yo.ride(moto, BENCH); yo.action = 'clip:moto_pillion';
          aboard = true; break;
        }
        yo.go(along(moto, -1.5, 1.1), 3.6, 1.0);
      }
      if (!aboard) {
        this.remove(yo);
        yield* this.wait(.5);
        c.notify(`${YORDY_META.name}: ${this.pair(PERDIDO_TAKEN)}`, 6500);
      }
    } else if (plan === 'drive') {
      yield* this.tell('you_drive');
      yo.go(along(moto, -.8, .85), 2.4, .7);
      yield* this.until(() => yo.arrived || distance(this.pos, moto) > 120, 8);
      if (distance(this.pos, moto) > 120) { this.end = 'parted'; return; }
      yo.ride(moto, BENCH); yo.action = 'clip:moto_pillion'; aboard = true;
      this.goal = this.pair(PERDIDO_GOALS.board);
      this.target = { x: moto.x, z: moto.z, name: this.pair(PERDIDO_GOALS.board), kind: 'mission', color: '#f3b63a' };
      const boarded = yield* this.until(() => {
        if (c.player.car === moto) return true;
        if (distance(this.pos, moto) > 120) return true;
        this.offers = !c.player.car ? [{
          at: moto, r: 3.4, first: 6, label: this.pair(PERDIDO_GOALS.board),
          act: () => { if (!c.player.car) c.player.enter(moto); },
        }] : [];
        return false;
      }, 90);
      this.offers = [];
      if (!boarded || c.player.car !== moto) { this.end = 'parted'; return; }
    } else {
      // plan === 'ride': Yordy takes the handlebars, player rides on the rear bench
      yield* this.tell('i_drive');
      yo.go(along(moto, .2, .85), 2.4, .7);
      yield* this.until(() => yo.arrived || distance(this.pos, moto) > 120, 8);
      if (distance(this.pos, moto) > 120) { this.end = 'parted'; return; }
      yo.ride(moto, SADDLE); yo.action = 'clip:moto_ride'; aboard = true;
      this.goal = this.pair(PERDIDO_GOALS.backSeat);
      this.target = { x: moto.x, z: moto.z, name: this.pair(PERDIDO_GOALS.backSeat), kind: 'mission', color: '#f3b63a' };
      let sat = false;
      const gotOn = yield* this.until(() => {
        if (sat || c.player.car === moto || distance(this.pos, moto) > 120) return true;
        this.offers = !c.player.car ? [{
          at: moto, r: 3.5, first: 6, label: this.pair(PERDIDO_GOALS.backSeat), act: () => { sat = true; },
        }] : [];
        return false;
      }, 90);
      this.offers = [];
      if (!gotOn || distance(this.pos, moto) > 120) { this.end = 'parted'; return; }
      if (c.player.car === moto) {
        // Player opted to take the handlebars directly after all
        yo.ride(moto, BENCH); yo.action = 'clip:moto_pillion';
        plan = 'drive';
      } else {
        const route = yield* this.routeTo(this.edgeSite, moto);
        if(c.player.car||distance(this.pos,moto)>6){this.end='parted';return;}
        if (!route || route.track.length<6) {
          moto.locked=false;
          c.notify(this.t('No hay ruta. Maneja tú hasta Benavides.','No route available. Drive to Benavides yourself.'));
          // Offline nav fallback: never softlock, let the player drive instead
          yo.ride(moto, BENCH); yo.action = 'clip:moto_pillion';
          plan = 'drive';
          c.player.enter(moto);
        } else {
          moto.locked = true;
          this.ridingBack = true;
          this.hoppedOff = false;
          c.player.reset({...c.player.pos});
          c.player.burden = 0;
          c.player.gesture = 'clip:moto_pillion';
          this.haul = new Haul(moto, new Track(route.track), c.streets, c.world, 0);
          this.haul.want = 11.5;
        }
      }
    }

    // ---- 3. On the road to Avenida Benavides
    const small: PerdidoLine[] = (['ride_0', 'ride_1', 'ride_2', 'ride_3', 'ride_4'] as const)
      .slice().sort(() => Math.random() - .5);
    let chatTimer = 8, fastSaid = false, away = 0;
    this.target = { x: this.edgeSite.x, z: this.edgeSite.z, name: this.pair(PERDIDO_GOALS.edgeLabel), kind: 'mission', color: '#f3b63a' };
    if (plan === 'ride') {
      let stuck=0;
      this.goal = this.pair(PERDIDO_GOALS.ride);
      for (;;) {
        const dt = yield;
        const distEdge = distance(moto, this.edgeSite);
        if (distEdge < 18 || (this.haul!.done && distEdge < 42)) break;
        stuck=Math.abs(moto.speed)<.5?stuck+dt:0;
        if (this.haul!.done || stuck>8) {
          c.notify(this.t('Hasta acá llego, causa. Te toca manejar.','That’s as far as I can go. Your turn to drive.'));
          // Route ended short of the district line: let the player finish driving
          this.haul = undefined;
          this.dismountBack();
          moto.locked = false;
          yo.ride(moto, BENCH); yo.action = 'clip:moto_pillion';
          c.player.enter(moto);
          plan = 'drive';
          break;
        }
        this.offers = [{ at: moto, r: 4, first: 6, label: this.pair(PERDIDO_GOALS.hopOff), act: () => { this.hoppedOff = true; } }];
        if (this.hoppedOff) {
          this.offers = [];
          this.haul!.want = 0;
          yield* this.until(() => Math.abs(moto.speed) < .4, 3);
          this.haul = undefined;
          this.dismountBack();
          this.goal = undefined; this.target = undefined;
          if (distance(yo, this.pos) < 30) yield* this.tell('hop_off');
          this.end = 'parted'; return;
        }
        chatTimer -= dt;
        if (chatTimer <= 0 && !c.talk.speaking && small.length) {
          this.speak(small.pop()!); chatTimer = 17;
        }
      }
      this.offers = [];
      if (plan === 'ride') {
        this.haul!.want = 0;
        yield* this.until(() => Math.abs(moto.speed) < .4, 3);
        this.haul = undefined;
        this.dismountBack();
      }
    }

    if (plan !== 'ride') {
      for (;;) {
        const dt = yield;
        const driving = c.player.car === moto;
        this.goal = this.pair(driving ? PERDIDO_GOALS.drive : PERDIDO_GOALS.returnMoto);
        this.target = driving
          ? { x: this.edgeSite.x, z: this.edgeSite.z, name: this.pair(PERDIDO_GOALS.edgeLabel), kind: 'mission', color: '#f3b63a' }
          : { x: moto.x, z: moto.z, name: this.pair(PERDIDO_GOALS.returnMoto), kind: 'mission', color: '#f3b63a' };
        if (driving && distance(moto, this.edgeSite) < 16 && Math.abs(moto.speed) < 1.2) break;
        away = driving ? 0 : away + dt;
        if (!driving && (distance(this.pos, moto) > 130 || away > 240)) {
          this.goal = undefined; this.target = undefined;
          if (aboard && distance(yo, this.pos) < 30) yield* this.tell('hop_off');
          this.end = 'parted'; return;
        }
        if (aboard && driving) {
          chatTimer -= dt;
          if (!fastSaid && Math.abs(moto.speed) > 15.5 && !c.talk.speaking) {
            fastSaid = true; this.speak('fast'); chatTimer = Math.max(chatTimer, 7);
          } else if (chatTimer <= 0 && !c.talk.speaking && small.length) {
            this.speak(small.pop()!); chatTimer = 17;
          }
        }
      }
    }

    // ---- 4. Miraflores ends here
    this.offers = [];
    this.goal = undefined;
    this.target = undefined;
    let he = yo;
    if (!aboard) {
      const kerb = this.foot(along(moto, 4, 2.5), moto.y, aim(along(moto, 4, 2.5), moto))
        ?? { x: moto.x + 2.4, y: moto.y, z: moto.z + 2.4, yaw: aim({ x: moto.x + 2.4, z: moto.z + 2.4 }, moto) };
      he = this.add(yordyRole, kerb, .35);
      he.go(along(moto, 1.4, 1.5), 1.8, .5);
      yield* this.tell('combi');
    }
    yield* this.tell('home');
    const payout = perdidoReward(state.home);
    c.ui.profile.street.helped++;
    // Commit the visit before pay() saves, even if interrupted during goodbye.
    this.end='home';state.home++;state.wait=cooldown('home');
    this.pay(payout, this.pair(PERDIDO_GOALS.payReason));
    if (state.home === 1) c.notify(this.pair(PERDIDO_FIRST_TOAST), 6500);
    else {
      const note = PERDIDO_LATER[(state.home - 2) % PERDIDO_LATER.length];
      c.notify(`${YORDY_META.name}: ${this.pair(note)}`, 5500);
    }

    moto.locked=true;
    if (c.player.car === moto) {
      this.goal = this.pair(PERDIDO_GOALS.exit);
      yield* this.until(() => {
        if (c.player.car !== moto) return true;
        this.offers = [{
          at: moto, r: 4, first: 6, wheels: true, label: this.pair(PERDIDO_GOALS.exit),
          act: () => { this.releaseDriver(); },
        }];
        return false;
      }, 40);
      this.offers = [];
      this.goal = undefined;
      if (c.player.car === moto) this.releaseDriver();
    }

    moto.locked = true;
    if (he.mounted) { he.ride(moto, SADDLE); he.action = 'clip:moto_ride'; }
    else {
      he.go(along(moto, .2, .9), 2.2, .6);
      yield* this.until(() => he.arrived, 5);
      he.ride(moto, SADDLE); he.action = 'clip:moto_ride';
    }
    this.speak('bye');
    this.end = 'home';

    const out = (yield* this.routeTo(this.beyondSite, moto)) ?? (yield* this.fleeFrom(moto));
    if (out && out.track.length>=6) {
      this.haul = new Haul(moto, new Track(out.track), c.streets, c.world, 0);
      this.haul.want = 11;
      yield* this.until(() => {
        const d = distance(moto, this.pos);
        return this.haul!.done || d > 130 || (d > 42 && !this.facing(moto, 1.3));
      }, 30);
    } else {
      yield* this.wait(3);
    }
  }
}
