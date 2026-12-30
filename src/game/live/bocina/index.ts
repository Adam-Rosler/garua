// Bocina — adult GTA-style original GARÚA road-rage BarrioModule.
// Exports named `bocina: BarrioModule` with both a spontaneous BarrioEvent and a replayable ActDef.
import type { ActDef, Spot } from '../../acts';
import { MEDAL, medalOf } from '../../acts/common';
import type { Game } from '../../game';
import { T, d2, yawTo } from '../../util';
import type { BarrioEvent, BarrioModule, BarrioService } from '../barrio';
import { bocinaRecord, getActiveBocina, runBocinaEncounter } from './encounter';
import { ACT_DESC, ACT_LABEL, ACT_TITLE } from './lines';
import { BOCINA_SPOTS, findRoadStage, findSpontaneousStage } from './stage';
import { BOCINA_ACT_ID, BOCINA_EVENT_ID } from './types';

export { BOCINA_ACT_ID, BOCINA_EVENT_ID } from './types';
export type {
  BocinaConsequences,
  BocinaOptions,
  BocinaOutcome,
  BocinaPhase,
  BocinaRecord,
  EscalationKind,
  RoadStage,
} from './types';
export { BocinaFSM } from './fsm';
export { BOCINA_SPOTS, buildStageFromPose, findRoadStage, findSpontaneousStage } from './stage';
export { bocinaRecord, getActiveBocina, runBocinaEncounter } from './encounter';

const EVENT_COOLDOWN_MINUTES = 10;

function isStreetEligible(g: Game): boolean {
  if (!g.free) return false;
  const P: any = g.ctx.player;
  if (!P?.ent || P.inside) return false;
  if (P.mode !== 'foot' && P.mode !== 'vehicle') return false;
  if ((g.ctx.police?.level ?? 0) > 0) return false;
  const rec = bocinaRecord(g);
  if (g.clock.minutes - rec.lastEventMin < EVENT_COOLDOWN_MINUTES) return false;
  return !!findSpontaneousStage(g);
}

const bocinaEvent: BarrioEvent = {
  id: BOCINA_EVENT_ID,
  weight: 1.25,
  eligible: isStreetEligible,
  async run(s) {
    const stage = findSpontaneousStage(s.g);
    if (!stage) return;
    await runBocinaEncounter(s, { stage, activity: false });
  },
};

function makeActDef(): ActDef {
  return {
    id: BOCINA_ACT_ID,
    kind: 'errand',
    title: ACT_TITLE,
    desc: ACT_DESC,
    icon: 'car',
    label: ACT_LABEL,
    mark: true,
    r: 2.8,
    total: 3,
    unlocked: () => true,
    spots(g: Game): Spot[] {
      const out: Spot[] = [];
      for (const s of BOCINA_SPOTS) {
        const st = findRoadStage(g, s.pos, { fallbackYaw: s.yaw, fallbackStreet: s.street });
        if (!st) continue;
        out.push({
          id: s.id,
          pos: st.kerb,
          yaw: yawTo(st.kerb, st.center),
          mark: s.id === 'diagonal',
        });
      }
      return out;
    },
    done: g => Math.max(medalOf(g, BOCINA_ACT_ID), bocinaRecord(g).bestMedal),
    best: g => {
      const m = Math.max(medalOf(g, BOCINA_ACT_ID), bocinaRecord(g).bestMedal);
      if (m > 0) {
        const rec = bocinaRecord(g);
        return T(
          `${MEDAL[m].es} · ${rec.played} cruces`,
          `${MEDAL[m].en} · ${rec.played} standoffs`,
        );
      }
    },
    async run(s, at) {
      const ref = BOCINA_SPOTS.find(x => x.id === at.id) ?? BOCINA_SPOTS[0];
      const stage = findRoadStage(s.g, ref.pos, {
        fallbackYaw: ref.yaw,
        fallbackStreet: ref.street,
      });
      if (!stage) return;
      // Ensure the player has a clear view from the kerb if started remotely via API/agenda.
      if (d2(s.pos, stage.center) > 22) {
        await s.place(stage.kerb, yawTo(stage.kerb, stage.center), { fade: !s.g.testing });
      }
      const rec = bocinaRecord(s.g);
      await runBocinaEncounter(s, {
        stage,
        activity: true,
        // Rotate escalation flavors on replays so players can experience fists, blade, and handgun.
        seed: rec.played * 3 + 1,
      });
    },
  };
}

function mountBocina(g: Game): BarrioService {
  let hornTimer = 28;
  return {
    bind() {
      void bocinaRecord(g);
    },
    update(dt: number) {
      // Lightweight ambient horn-tension pulse when free-roaming near Miraflores avenues.
      if (!g.free || getActiveBocina()) return;
      if ((hornTimer -= dt) > 0) return;
      hornTimer = 42;
    },
    clear() {
      hornTimer = 28;
    },
    reset() {
      hornTimer = 28;
      if (g.acts?.data) delete g.acts.data.bocina;
    },
    dispose() {
      hornTimer = 28;
    },
  };
}

export const bocina: BarrioModule = {
  activities: () => [makeActDef()],
  events: [bocinaEvent],
  mount: mountBocina,
};
