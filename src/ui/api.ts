/** Public shapes of ctx.ui beyond core/types.ts. Documentation: docs/runtime/ui.md */
import type { Interaction, UiService, V3Like } from '../core/types';
import type { PanelSession, SaveInfo } from '../game/types';
import type { L } from './core/lang';
export type { L } from './core/lang';
export interface ToastOpt { kind?: 'info' | 'good' | 'bad' | 'money' | 'item' | 'news'; icon?: string; title?: L; dur?: number; pic?: string }
export interface BlipDef { pos: V3Like | (() => V3Like); icon: string; color?: string; label?: string | L; route?: boolean; /** metres beyond which the mark is not clamped to the edge but hidden (default: story marks always clamp, places never) */ dist?: number; /** show height arrow when above / below */ h?: boolean; prio?: number }
export interface Blip extends BlipDef { id: number; remove(): void }
export interface AskOpt { who?: string; es: string; en?: string; options: { es: string; en?: string; mood?: 'calm' | 'tense' | 'funny' | 'warm'; disabled?: boolean }[]; timeout?: number; fallback?: number }
export interface ChooseItem { es: string; en?: string; detail?: string | L; price?: number; disabled?: boolean; icon?: string }
export interface TitleOpt { canContinue: boolean; saves: SaveInfo[]; /** the city is still on its way: the menu lies over a still of it */ wait?: TitleWait }
/** What the menu knows about a city that is still loading (game/boot.ts fills it in) */
export interface TitleWait {
  /** share of the work that is really done, 0..1 */ p: number; /** what is happening */ t: L | null; /** bytes that have arrived */ bytes(): number; /** bytes it takes until one can play, measured */ need: number; /** the living city can be shown */ live: boolean; /** the city is being built for the quality of that moment */ set: boolean;
  /** begin again for another quality; keep = the chosen row and its result, handed to the next menu */ again(keep: { i: number; r?: TitleResult } | null): void;
  /** picture of the same view in the mode that is set now */ still(): string;
  /** A row was chosen (undefined: one that opens a page of its own; null: taken back). Resolves when it can start without a wait */ pick(r: TitleResult | null | undefined): Promise<unknown>;
}
export type TitleResult = { action: 'new' | 'roam' | 'online' | 'continue' | 'load'; slot?: number; /** online: the room chosen while the city was loading */ room?: string };
export interface MissionEnd { passed: boolean; title: L; reason?: L; reward?: number; stats?: { label: L; value: string }[]; canSkip?: boolean; respect?: number }
export interface RaceInfo { pos?: number; of?: number; lap?: number; laps?: number; gate?: number; gates?: number; time?: number; best?: number; delta?: number; wrong?: boolean; title?: L }
export interface PhoneApi {
  open(app?: string): void; close(): void; toggle(): void; readonly isOpen: boolean; readonly app: string | null;
  ring(o: { contact: string; name?: string; es?: string; en?: string; seed?: number; timeout?: number; onAnswer?(): void; onReject?(): void }): Promise<boolean>;
  notify(o: { title: string | L; body: string | L; icon?: string; app?: string; from?: string }): void;
  badge(app: string, n: number): void; shoot(): Promise<string | null>; photos: { list(): Promise<PhotoMeta[]>; url(id: string): Promise<string | null>; add(b: Blob, m: Partial<PhotoMeta>): Promise<string>; remove(id: string): Promise<void> };
}
export interface PhotoMeta { id: string; t: number; w: number; h: number; place: string; zone: string; clock: string; weather: string; who: string; subjects: string[]; fav?: boolean; selfie?: boolean }
export interface MapApi {
  open(o?: { focus?: [number, number]; pick?: boolean; filter?: string }): Promise<[number, number] | null>; close(): void; readonly isOpen: boolean;
  waypoint: [number, number] | null; setWaypoint(p: [number, number] | null): void; discover(id: string): boolean; discovered: Set<string>; nameAt(x: number, z: number): { street: string; zone: string };
}
export interface UiApi extends UiService {
  phone: PhoneApi; map: MapApi; readonly busy: boolean; started: boolean;
  // game.md §4
  loading(s: { p: number; es: string; en: string }): void; title(o: TitleOpt): Promise<TitleResult>; panel(s: PanelSession): Promise<void>; missionEnd(o: MissionEnd): Promise<'ok' | 'retry' | 'quit' | 'skip'>;
  letterbox(on: boolean, o?: { skip?: () => void }): void; speech(o: { who: string; es: string; en: string; dur: number; color?: string }): void; mini(o: { id: string; el: HTMLElement } | null): void;
  timer(o: { t: number; total: number; es: string; en: string } | null): void; progress(o: { v: number; es: string; en: string; danger?: boolean } | null): void; notify(o: { title: string; body: string; icon: string; app?: string }): void;
  // extras
  pause(on?: boolean): void; ask(o: AskOpt): Promise<number>; race(o: RaceInfo | null): void; count(n: number, es?: string, en?: string): void; read(o: { title: string | L; body: string | L; by?: string; kind?: 'book' | 'note' | 'news' }): Promise<void>; keypad(o: { es: string; en?: string; len: number }): Promise<string | null>;
  confirm(o: { es: string; en?: string; yes?: L; no?: L; danger?: boolean }): Promise<boolean>; hit(kind: 'hit' | 'head' | 'kill' | 'armor'): void; damageFrom(pos: V3Like, amount: number): void; prompt(i: Interaction | null): void; photoMode(on?: boolean): void; wheel(on: boolean): void;
  save(): any; load(d: any): void;
}
