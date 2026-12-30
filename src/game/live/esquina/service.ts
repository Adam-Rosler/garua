import type { L, P3 } from '../../types';
import type { Game } from '../../game';
import { T, d2, d3 } from '../../util';
import type { BarrioService } from '../barrio';
import {
  ChangeAskerAgent,
  ClownAgent,
  FlowerSellerAgent,
  NightArequipaAgent,
  StrayDogAgent,
  type EsquinaAgent,
} from './agents';
import { discoverAllSpots, type DiscoveredSpots } from './discover';
import { WORN, handBouquetModel, holdUp } from './props';
import type { EsquinaKind, EsquinaOffer, EsquinaSpot, EsquinaStats } from './types';
import { isClownHours, isDayVendorHours, isNightHours, isSafeSidewalkSpot } from './validate';

const SPAWN_DIST: Record<EsquinaKind, number> = {
  clown: 82,
  flower: 74,
  change: 68,
  dog: 78,
  arequipa_night: 82,
};

const DESPAWN_DIST: Record<EsquinaKind, number> = {
  clown: 112,
  flower: 104,
  change: 98,
  dog: 112,
  arequipa_night: 112,
};

const MAX_ACTIVE: Record<EsquinaKind, number> = {
  clown: 2,
  flower: 2,
  change: 2,
  dog: 3,
  arequipa_night: 2,
};

export class EsquinaService implements BarrioService {
  private spots: DiscoveredSpots | null = null;
  private active = new Map<string, EsquinaAgent>();
  private scanTimer = 0;
  private bound = false;
  private disposed = false;

  // Single dynamic proximity interaction (zero leak, reused across all street-life actors)
  private interactionHandle: any = null;
  private promptLabel: L = T('', '');
  private promptPos: P3 = [0, -1e4, 0];
  private currentAction: (() => void) | null = null;

  // Temporary visual bouquet attached to player's hand after buying corner flowers
  private playerBouquet: { remove(): void } | null = null;
  private playerBouquetTimer = 0;

  private counts = {
    clownTips: 0,
    flowersBought: 0,
    changeGiven: 0,
    dogsPetted: 0,
    nightGreetings: 0,
  };

  constructor(private readonly g: Game) { }

  bind() {
    if (this.bound) return;
    this.bound = true;
    this.ensureInteraction();
  }

  private ensureInteraction() {
    if (this.interactionHandle || !this.g.ctx.ents?.addInteraction) return;
    this.interactionHandle = this.g.ctx.ents.addInteraction({
      pos: () => this.promptPos,
      radius: 6.8,
      label: this.promptLabel,
      key: 'use',
      priority: 2,
      enabled: () => !!this.currentAction && this.g.free && !this.g.holds.size,
      action: () => {
        const fn = this.currentAction;
        this.currentAction = null;
        fn?.();
      },
    } as any);
  }

  private ensureDiscovered(): DiscoveredSpots | null {
    if (this.spots) return this.spots;
    const nav: any = this.g.ctx.nav;
    if (!nav?.ok) return null;
    this.spots = discoverAllSpots(this.g);
    return this.spots;
  }

  /** Expose discovered spots cleanly for activities, tests, and trailer capture scripts. */
  getSpots(): DiscoveredSpots | null {
    return this.ensureDiscovered();
  }

  getAgent(id: string): EsquinaAgent | null {
    return this.active.get(id) ?? null;
  }

  listActive(): EsquinaAgent[] {
    return [...this.active.values()];
  }

  stats(): EsquinaStats {
    const s = this.spots;
    const activeByKind: Record<EsquinaKind, number> = {
      clown: 0,
      flower: 0,
      change: 0,
      dog: 0,
      arequipa_night: 0,
    };
    for (const a of this.active.values()) activeByKind[a.kind]++;
    return {
      discovered: {
        clown: s?.clowns.length ?? 0,
        flower: s?.flowers.length ?? 0,
        change: s?.change.length ?? 0,
        dog: s?.dogs.length ?? 0,
        arequipa_night: s?.arequipaNight.length ?? 0,
      },
      active: activeByKind,
      interactions: { ...this.counts },
    };
  }

  private activeCount(kind: EsquinaKind): number {
    let n = 0;
    for (const a of this.active.values()) if (a.kind === kind) n++;
    return n;
  }

  private spotAnchor(s: EsquinaSpot): P3 {
    if (s.kind === 'clown') return s.stagePos;
    if (s.kind === 'dog') return s.midPos;
    return s.pos;
  }

  private spotAllowedNow(s: EsquinaSpot): boolean {
    const hour = this.g.clock.hour;
    if (s.kind === 'clown') return isClownHours(hour);
    if (s.kind === 'flower') return isDayVendorHours(hour);
    if (s.kind === 'arequipa_night') return isNightHours(hour);
    return true;
  }

  private attachPlayerBouquet() {
    this.dropPlayerBouquet();
    const actors: any = this.g.ctx.actors;
    const ent: any = this.g.ctx.player?.ent;
    if (!actors?.attach || !ent) return;
    const h = handBouquetModel(this.g);
    if (!h) return;
    const att = actors.attach(ent, h, ...WORN.bouquet);
    att.up = 0.95;
    this.playerBouquet = att;
    this.playerBouquetTimer = 14;
  }

  private playerWas: P3 = [0, 0, 0];
  private dropPlayerBouquet() {
    if (this.playerBouquet) {
      try { this.playerBouquet.remove(); } catch { /* ignore */ }
      this.playerBouquet = null;
      if (this.g.ctx.player?.ent) holdUp(this.g.ctx.player.ent, false);
    }
    this.playerBouquetTimer = 0;
  }

  private spawnSpot(spot: EsquinaSpot): EsquinaAgent | null {
    const g = this.g;
    if (spot.kind === 'clown') {
      if (!isSafeSidewalkSpot(g.ctx, spot.stagePos, { minRoadMargin: 0.45 })) return null;
      return new ClownAgent(g, spot, () => { this.counts.clownTips++; });
    }
    if (spot.kind === 'flower') {
      if (!isSafeSidewalkSpot(g.ctx, spot.pos, { minRoadMargin: 0.5 })) return null;
      return new FlowerSellerAgent(
        g,
        spot,
        () => { this.counts.flowersBought++; },
        () => this.attachPlayerBouquet(),
      );
    }
    if (spot.kind === 'change') {
      if (!isSafeSidewalkSpot(g.ctx, spot.pos, { minRoadMargin: 0.5 })) return null;
      return new ChangeAskerAgent(g, spot, () => { this.counts.changeGiven++; });
    }
    if (spot.kind === 'dog') {
      return new StrayDogAgent(g, spot, () => { this.counts.dogsPetted++; });
    }
    if (spot.kind === 'arequipa_night') {
      if (!isSafeSidewalkSpot(g.ctx, spot.pos, { minRoadMargin: 0.5 })) return null;
      return new NightArequipaAgent(g, spot, () => { this.counts.nightGreetings++; });
    }
    return null;
  }

  private syncPool() {
    const g = this.g;
    const spots = this.ensureDiscovered();
    if (!spots) return;

    const me = g.pos;
    const quiet = !g.started || !!g.story.active || !!g.cine.active;

    // 1. Cull out-of-range, off-schedule, dead, or story-suppressed agents
    for (const [id, agent] of [...this.active]) {
      const dist = d2(agent.anchorPos, me);
      const maxD = DESPAWN_DIST[agent.kind];
      const spot = this.findSpotById(spots, id);
      const outOfSchedule = spot ? !this.spotAllowedNow(spot) : true;
      if (!agent.alive || quiet || dist > maxD || (outOfSchedule && (!g.inView(agent.anchorPos, 45) || dist > 35))) {
        agent.dispose();
        this.active.delete(id);
      }
    }

    if (quiet || !g.ctx.actors) return;

    // 2. Spawn nearby eligible spots within per-kind budget (closest first)
    const groups: readonly (readonly EsquinaSpot[])[] = [
      spots.clowns,
      spots.flowers,
      spots.change,
      spots.dogs,
      spots.arequipaNight,
    ];

    for (const list of groups) {
      if (!list.length) continue;
      const kind = list[0].kind;
      if (this.activeCount(kind) >= MAX_ACTIVE[kind]) continue;
      const near = list
        .map(s => ({ s, d: d2(this.spotAnchor(s), me) }))
        .filter(x => x.d <= SPAWN_DIST[kind] && !this.active.has(x.s.id) && this.spotAllowedNow(x.s))
        .sort((a, b) => a.d - b.d);

      for (const { s } of near) {
        if (this.activeCount(kind) >= MAX_ACTIVE[kind]) break;
        const agent = this.spawnSpot(s);
        if (agent && agent.alive) {
          this.active.set(s.id, agent);
        } else {
          agent?.dispose();
        }
      }
    }
  }

  private findSpotById(spots: DiscoveredSpots, id: string): EsquinaSpot | null {
    for (const list of [spots.clowns, spots.flowers, spots.change, spots.dogs, spots.arequipaNight]) {
      for (const s of list) if (s.id === id) return s;
    }
    return null;
  }

  update(dt: number) {
    if (this.disposed) return;
    if (!this.bound) this.bind();

    // Update temporary player bouquet attachment
    if (this.playerBouquet) {
      this.playerBouquetTimer -= dt;
      if (this.playerBouquetTimer <= 0 || this.g.ctx.player?.vehicle) {
        this.dropPlayerBouquet();
      } else {
        // Held up in front while standing or strolling; running, fighting or a scene has the arm to itself.
        // The hand is led by one step of the body, or the flowers would trail behind it.
        const a: any = this.g.ctx.player?.ent, was = this.playerWas;
        if (a) {
          const step: P3 = [a.pos[0] - was[0], a.pos[1] - was[1], a.pos[2] - was[2]], pace = Math.hypot(step[0], step[2]) / Math.max(dt, 1e-3);
          holdUp(a, pace < 2.2 && this.g.free && !a.ragdoll && !(this.g.ctx.player as any).weapon, step);
          this.playerWas = [a.pos[0], a.pos[1], a.pos[2]];
        }
      }
    }

    // Staggered spawn/cull pass (performance conscious: runs every 0.45s)
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) {
      this.scanTimer = 0.45;
      this.syncPool();
    }

    // Tick active agents and resolve closest available interaction offer
    let bestOffer: EsquinaOffer | null = null;
    let bestDist = Infinity;
    const me = this.g.pos;

    for (const [id, agent] of [...this.active]) {
      if (!agent.alive) {
        agent.dispose();
        this.active.delete(id);
        continue;
      }
      agent.update(dt);
      if (!this.g.free) continue;
      const o = agent.offer();
      if (!o) continue;
      const d = d3(me, o.pos);
      if (d < bestDist) {
        bestDist = d;
        bestOffer = o;
      }
    }

    if (bestOffer && this.g.free) {
      this.promptLabel.es = bestOffer.label.es;
      this.promptLabel.en = bestOffer.label.en;
      this.promptPos[0] = bestOffer.pos[0];
      this.promptPos[1] = bestOffer.pos[1];
      this.promptPos[2] = bestOffer.pos[2];
      this.currentAction = bestOffer.action;
    } else {
      this.promptPos[1] = -1e4;
      this.currentAction = null;
    }
  }

  fixed(_dt: number) {
    // Movement and AI are smoothly integrated in update(dt) using frame delta
  }

  clear() {
    for (const a of this.active.values()) a.dispose();
    this.active.clear();
    this.dropPlayerBouquet();
    this.promptPos[1] = -1e4;
    this.currentAction = null;
    this.scanTimer = 0;
  }

  reset() {
    this.clear();
    this.spots = null;
    this.counts = {
      clownTips: 0,
      flowersBought: 0,
      changeGiven: 0,
      dogsPetted: 0,
      nightGreetings: 0,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    if (this.interactionHandle) {
      try { this.g.ctx.ents?.removeInteraction?.(this.interactionHandle); } catch { /* ignore */ }
      this.interactionHandle = null;
    }
    this.spots = null;
  }
}
