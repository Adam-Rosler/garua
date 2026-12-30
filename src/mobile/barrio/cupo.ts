import * as T from 'three';
import {
  CALLE_CHOICES, CALLE_NAMES, CALLE_PROMPT, CALLE_TEXT, CUPO, SCHOOL_CLEARANCE,
  calleEligibleHour, calleLineId, calleOutcome, type CalleChoice, type CalleRef, type CalleRole,
} from '../../game/live/deuda/calleRules';
import type { Pose, Ride, Site } from '../navigation';
import { aim, along, distance } from '../streets';
import { Scene, type City, type Script } from './scene';
import type { Ask } from './ask';
import type { Extra, Hold, Role } from './actor';
import { schoolNear } from './texts';
import { fight, punch } from './fight';

// Adults only (from the base cast), fictional names only.
const roles: Record<CalleRole, Role> = {
  casera2: { name: 'Casera', model: 'f_adult_13', fallback: 8, coat: 0x2a7b78, scale: .92 },
  cobra: { name: 'Cobrador', model: 'm_adult_12', fallback: 11, coat: 0x1b1e24 },
  cobra2: { name: 'El otro', model: 'm_adult_06', fallback: 3, coat: 0x4b4f56, scale: 1.03 },
};

const FRUIT_COLORS = [0x3d6e2d, 0x6ea832, 0xc7382c] as const;

/** Free-roam fruit-stand extortion confrontation: pay, film/talk, step in, or walk on.
 * Shares desktop rules, constants, dialogue and recorded audio IDs from deuda/calleRules.ts. */
export class Cupo extends Scene {
  private at?: Pose;
  private casera!: Extra;
  private collectors: Extra[] = [];
  readonly hp = new Map<Extra, number>();
  readonly stagger = new Map<Extra, number>();
  private crates: Site[] = [];
  private fighting = false;
  outcome?: 'backdown' | 'brawl' | 'film' | 'pay' | 'walk';

  constructor(c: City, ask: Ask, hand: Hold) {
    super(c, ask, hand);
    this.start();
  }

  static due(c: City): boolean {
    if (c.player.car) return false;
    if (!calleEligibleHour(c.ui.profile.hour)) return false;
    return !schoolNear(c.player.pos.x, c.player.pos.z, SCHOOL_CLEARANCE);
  }

  private get later(): boolean {
    const history = this.c.ui.profile.stories?.history ?? {};
    return Object.keys(history).some(k => k.startsWith('deuda_'));
  }

  private get known(): boolean {
    return this.later || this.c.ui.profile.street.helped >= 4;
  }

  targetable(who: Extra) {
    return this.collectors.includes(who) && (this.hp.get(who) ?? 0)>0 && (!this.outcome || this.fighting);
  }
  foe(who: Extra): boolean {
    return this.fighting && this.collectors.includes(who);
  }

  strike(who: Extra, hard: boolean): boolean {
    if (!this.targetable(who)) return false;
    this.fighting = true;
    punch(this, who, hard);
    return true;
  }

  blocks(x: number, z: number, r: number): boolean {
    return this.crates.some(b => Math.hypot(b.x - x, b.z - z) < r + .32);
  }

  protected tick(dt: number) {
    for (const a of this.collectors) {
      const s = this.stagger.get(a) ?? 0;
      if (s > 0) {
        const next = s - dt;
        this.stagger.set(a, next);
        if (next <= 0 && a.action === 'clip:hit_body_f') a.action = undefined;
      }
    }
  }

  private *sayBlock(ref: CalleRef): Script {
    const rows = CALLE_TEXT[ref];
    for (let i = 0; i < rows.length; i++) {
      const [who, , es, en] = rows[i];
      this.c.talk.enqueue([{
        speaker: this.pair(CALLE_NAMES[who]),
        text: this.t(es, en),
        barrio: calleLineId(ref, i),
      }]);
      yield* this.hush(10);
      yield* this.wait(.14);
    }
  }

  private *road(): Script<Ride | undefined> {
    let ride: Ride | undefined, done = false;
    void this.c.nav.ride(this.pos, 'snatch').then(r => { ride = r; done = true; });
    yield* this.until(() => done, 3);
    return ride;
  }

  private placeStand(at: Pose) {
    const { c } = this;
    const root = new T.Group();
    root.name = 'Puesto de fruta';
    const geos: T.BufferGeometry[] = [];
    const mats: T.Material[] = [];
    const fruitGeo = new T.SphereGeometry(.11, 7, 5);
    const fruitMat = new T.MeshLambertMaterial();
    const fruit = new T.InstancedMesh(fruitGeo,fruitMat,9);
    const m=new T.Matrix4();
    fruit.count=0;
    root.add(fruit);
    mats.push(fruitMat);
    geos.push(fruitGeo);
    for (let i = 0; i < 3; i++) {
      const side = (i - 1) * .56;
      const q = along(at, 0, side);
      const y = c.world.height(q.x, q.z, at.y);
      if (!Number.isFinite(y) || Math.abs(y - at.y) > .55 || c.world.blocked(q.x, q.z, .22, at.y)) continue;
      const crate = c.models.prop('crate');
      crate.position.set(q.x, y + .01, q.z);
      crate.rotation.y = at.yaw;
      root.add(crate);
      // Simple fruit pile atop each crate (avocados, limes, apples) without extra downloads.
      const color=new T.Color(FRUIT_COLORS[i]);
      for (let k = 0; k < 3; k++) {
        const p=along(at,k===1?.08:-.06,side+(k-1)*.14);
        fruit.setMatrixAt(fruit.count,m.makeScale(1.1,.75,1.1).setPosition(p.x,y+.34,p.z));
        fruit.setColorAt(fruit.count++,color);
      }
      this.crates.push(q);
    }
    c.group.add(root);
    this.defer(() => {
      root.removeFromParent();fruit.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    });
  }

  protected *script(): Script {
    const { c, t } = this;
    if (!Cupo.due(c)) return;
    // Leave the seller visible beside the crates on a head-on approach.
    let site: Pose | undefined, seller: Pose | undefined;
    for (let k = 0; k < 3 && !site; k++) {
      const ride = yield* this.road();
      if (!ride?.kerb || schoolNear(ride.kerb.x, ride.kerb.z, SCHOOL_CLEARANCE)) continue;
      const { kerb } = ride;
      const yaw = aim(kerb, this.pos);
      const stand = this.foot(kerb, kerb.y, yaw, .55);
      if (!stand || distance(stand, this.pos) < 8 || Math.abs(stand.y-this.pos.y)>3) continue;
      if(!this.foot(along(stand,1.15,.82),stand.y)||c.streets.hitCar(stand.x,stand.z,stand.y,1.2))continue;
      const side = this.foot(along(stand, -.62, -1.15), stand.y, yaw);
      if (side && !schoolNear(side.x, side.z, SCHOOL_CLEARANCE) &&
          !c.streets.hitCar(side.x, side.z, side.y, .35) &&
          this.foot(along(stand, 1.05, -.25), stand.y)) {
        site = stand;
        seller = side;
      }
    }
    if (!site || !seller) return;

    this.at = site;
    this.placeStand(site);
    const spot = (f: number, r = 0, yawOff = 0): Pose => {
      const q = along(site!, f, r);
      const y = c.world.height(q.x, q.z, site!.y);
      return { x: q.x, y: Number.isFinite(y) ? y : site!.y, z: q.z, yaw: site!.yaw + yawOff };
    };
    const casera = this.casera = this.add(roles.casera2, seller, .2);
    const a = this.add(roles.cobra, spot(1.05, -.25, Math.PI), .4);
    const b = this.add(roles.cobra2, spot(1.15, .82, Math.PI + .28), .7);
    this.collectors = [a, b];
    this.hp.set(a, 1);
    this.hp.set(b, 1);
    a.look = casera;
    b.look = casera;
    casera.look = a;
    a.action = 'clip:m_gestic_talk_angry_01';
    b.action = 'clip:m_gestic_listen_angry_01';

    this.target = { x: site.x, z: site.z, name: t('Puesto de fruta', 'Fruit stand'), kind: 'mission', color: '#f9af17' };

    // Wait for the player to walk close enough to hear the confrontation.
    const close = yield* this.until(() => {
      const d = distance(site!, this.pos);
      return this.fighting || d > 90 || (d < 13 && !c.player.car);
    }, 60);
    if (!close || (!this.fighting && distance(site, this.pos) > 13) || c.player.car || Math.abs(site.y-this.pos.y)>3) return;
    this.busy=true;

    if (!this.fighting) {
      yield* this.sayBlock(this.later ? 'calle_cobro_b' : 'calle_cobro_a');
    }

    // Approach within talking range or offer to intervene.
    let stepped = false,remaining=20;
    while (!stepped && !this.fighting) {
      const d = distance(site, this.pos);
      if (d > 26 || c.player.car || remaining<=0) {
        this.offers = [];
        yield* this.sayBlock('calle_paga');
        return;
      }
      if (d < 6.8) { stepped = true; break; }
      this.offers = [{
        at: site, r: 10.5, first: 4,
        label: t('Acercarse al puesto', 'Step up to the stand'),
        act: () => { stepped = true; this.offers = []; },
      }];
      remaining-=yield;
    }
    this.offers = [];
    this.target = undefined;

    if (this.fighting) {
      yield* this.brawlAndClose(site);
      return;
    }

    a.look = this.pos;
    b.look = this.pos;
    this.pos.yaw = aim(this.pos, a);
    c.frame(a);
    yield* this.sayBlock('calle_mira');

    if(this.fighting){yield* this.brawlAndClose(site);return;}
    if(c.player.car||distance(site,this.pos)>16)return;
    const choices: CalleChoice[] = c.ui.profile.money >= CUPO
      ? ['step', 'film', 'pay', 'walk']
      : ['step', 'film', 'walk'];
    const labels = choices.map(k => this.pair(CALLE_CHOICES[k]));
    c.frame(a);
    const pickedIdx = yield* this.choose(this.pair(CALLE_PROMPT), labels, 18);
    c.frame();
    const choice: CalleChoice = pickedIdx >= 0 && pickedIdx < choices.length ? choices[pickedIdx] : 'walk';
    const res = calleOutcome(choice, this.known);
    this.outcome = res.mode;

    if (res.mode === 'backdown') {
      yield* this.sayBlock('calle_seva');
      yield* this.leave(site);
      yield* this.thanks();
    } else if (res.mode === 'brawl') {
      this.fighting = true;
      yield* this.sayBlock('calle_noseva');
      yield* this.brawlAndClose(site);
    } else if (res.mode === 'film') {
      this.hand.put('right', 'phone', [.012, .012, .012], [Math.PI / 2, 0, 0]);
      c.player.gesture = 'clip:$_cell_phone_talk_01';
      this.defer(() => { this.hand.take('right'); c.player.gesture = undefined; });
      yield* this.sayBlock('calle_graba');
      this.hand.take('right');
      c.player.gesture = undefined;
      yield* this.leave(site);
      yield* this.thanks();
    } else if (res.mode === 'pay') {
      if (c.ui.profile.money >= res.cost) {
        this.pay(-res.cost, t('El cupo de la casera', 'The fruit seller’s protection money'));
        yield* this.sayBlock('calle_paga');
        yield* this.leave(site);
        yield* this.thanks();
      } else {
        this.outcome = 'walk';
        yield* this.sayBlock('calle_nadie');
        yield* this.leave(site);
      }
    } else {
      this.sound('ui_cash_in_1', site, .45);
      yield* this.sayBlock('calle_nadie');
      yield* this.leave(site);
    }
  }

  private *brawlAndClose(site: Pose): Script {
    const { c, t } = this;
    this.outcome = 'brawl';
    this.goal = t('Defiende el puesto', 'Defend the stand');
    const end = yield* fight({
      c, men: this.collectors, hp: this.hp, stagger: this.stagger, site,
      mark: foe => { this.target = { x: foe.x, z: foe.z, name: this.pair(CALLE_NAMES.cobra), kind: 'mission', color: '#ff5a3c' }; },
      sound: foe => this.sound('punch_2', foe, .75), over: () => this.over,
    });
    if (end === 'left') {
      if (this.over) return;
      this.goal = undefined;
      this.target = undefined;
      return;
    }
    this.fighting = false;
    this.goal = undefined;
    this.target = undefined;
    yield* this.wait(.9);
    yield* this.thanks();
    yield* this.leave(site);
  }

  private *leave(site: Pose): Script {
    this.collectors.forEach((x, i) => {
      x.look = undefined;
      x.action = undefined;
      x.down = 0;
      x.go(along(site, 24, 14 + i * 2), 2.1, 1);
    });
    yield* this.wait(1.4);
  }

  private *thanks(): Script {
    const { c, casera, t } = this;
    casera.look = this.pos;
    casera.action = 'clip:give_item';
    yield* this.sayBlock('calle_gracias');
    casera.action = undefined;
    c.ui.profile.street.helped++;
    if (c.player.heal(.2) > 0) c.healed();
    c.notify(t('La casera te agradece con fruta fresca', 'The fruit seller thanks you with fresh fruit'), 3200);
    c.save();
    yield* this.wait(1.6);
  }
}
