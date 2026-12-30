import type { ActDef } from '../acts';
import type { Game } from '../game';
import type { Scr } from '../script';

/** Activities live in the agenda and can be replayed. The director only starts
 * a spontaneous event between scripted sequences. Clean up via the Scr flow. */
export interface BarrioEvent {
  id: string;
  weight: number;
  eligible?: (g: Game) => boolean;
  run: (s: Scr) => Promise<void>;
}
export interface BarrioService {
  bind?(): void;
  update?(dt: number): void;
  fixed?(dt: number): void;
  clear?(): void;
  reset?(): void;
  dispose?(): void;
}
export interface BarrioModule {
  activities?: (g: Game) => ActDef[];
  events?: BarrioEvent[];
  mount?: (g: Game) => BarrioService;
}
