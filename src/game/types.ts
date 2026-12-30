// Public types of the game area (ctx.game). Documented in docs/runtime/game.md.
import type { Actor, Entity, GameService, V3Like, Vehicle } from '../core/types';

/** every player-facing text exists in both languages; Spanish is the original */
export interface L { es: string; en: string }
export type Who = 'maca' | 'teo';
export type P3 = [number, number, number];
export type Barrio = 'centro' | 'santacruz' | 'sanantonio' | 'aurora' | 'armendariz' | 'malecon' | 'costaverde' | 'surquillo' | 'barranco' | 'sanisidro';

// ---------------------------------------------------------------- story
export type MissionState = 'locked' | 'available' | 'active' | 'passed';
export interface MissionInfo { id: string; n: number; act: number; title: L; brief: L; who: Who; giver: string; state: MissionState; pos: P3 | null; reward: number; /** when it can be started, e.g. "de noche" */ when?: L; stage?: string }

// ---------------------------------------------------------------- phone data
export interface Msg { /** 'me' or the contact id */ from: string; text: L; /** absolute game minutes */ t: number; pic?: string }
export interface Reply { id: string; text: L }
export interface Thread { id: string; name: string; seed: number; msgs: Msg[]; unread: number; replies: Reply[] }
export interface Contact { id: string; name: string; role: L; seed: number; /** calling does something right now */ available: boolean }
export interface PhoneData { threads: Thread[]; contacts: Contact[]; readonly unread: number; read(thread: string): void; reply(thread: string, reply: string): void; /** resolves when the call ended */ call(contact: string): Promise<void> }

// ---------------------------------------------------------------- jobs
export type TaxiState = 'off' | 'idle' | 'offer' | 'pickup' | 'boarding' | 'ride' | 'arrived';
export interface TaxiJob { on: boolean; state: TaxiState; rating: number; trips: number; earned: number; /** live meter */ fare: number; km: number; /** passenger mood 0..1 */ mood: number; passenger: { name: string; seed: number; note: L } | null; from: { name: L; pos: P3 } | null; dest: { name: L; pos: P3 } | null; /** app offer waiting for an answer; seconds left */ offer: { fare: number; km: number; left: number } | null; toggle(on?: boolean): void; accept(): void; reject(): void }
export interface DeliveryOffer { id: string; shop: { name: string; pos: P3 }; drop: { name: L; pos: P3; detail: L }; what: L; pay: number; km: number; seconds: number; fragile: number }
export interface DeliveryJob { on: boolean; offers: DeliveryOffer[]; current: DeliveryOffer | null; phase: 'idle' | 'collect' | 'carry'; left: number; /** condition of the food 0..1 */ bag: number; rating: number; done: number; earned: number; streak: number; toggle(on?: boolean): void; accept(id: string): boolean; cancel(): void }

export type BusState = 'off' | 'fetch' | 'drive' | 'stopped' | 'boarding' | 'done';
export interface BusCard { id: string; name: string; color: string; combi: boolean; body: L; fare: number; /** the whole loop */ km: number; stops: number; /** its stop closest to the player, metres */ near: { name: string; pos: P3; d: number }; /** names of the stops in driving order */ calls: string[]; /** finished services and best rating */ done: number; best: number }
export interface BusJob { state: BusState; line: { id: string; name: string; color: string; combi: boolean } | null; next: { name: string; pos: P3 } | null; /** stop k of n */ k: number; n: number; aboard: number; /** at the next stop */ waiting: number; served: number; till: number; /** comfort 0..1 */ mood: number; /** seconds to spare, negative = late */ left: number; /** metres to the next stop */ dist: number; /** ends at the next stop */ closing: boolean; full: boolean; rating: number; shifts: number; earned: number; carried: number; last: { line: string; served: number; pay: number; stars: number } | null; lines(): BusCard[]; start(line: string, full?: boolean): boolean; finish(): void; cancel(): void }

// ---------------------------------------------------------------- money
export interface Movement { t: number; amount: number; why: L; account: 'cash' | 'bank' }
export interface Bank { balance: number; movements: Movement[]; loan: { owed: number; due: number } | null; loanMax: number; deposit(n: number): boolean; withdraw(n: number): boolean; takeLoan(n: number): boolean; payLoan(n: number): boolean }
export interface Property { id: string; kind: 'flat' | 'business' | 'garage'; name: string; desc: L; pos: P3; price: number; /** soles per game day (business) */ income: number; owned: boolean; /** uncollected income */ till: number; benefits: L; barrio: Barrio }

// ---------------------------------------------------------------- shops, wardrobe, garages: one panel model for all
export type ItemKind = 'food' | 'drink' | 'health' | 'med' | 'armor' | 'tool' | 'weapon' | 'ammo' | 'clothes' | 'book' | 'quest' | 'sport' | 'bait' | 'gift' | 'service' | 'misc';
export interface ItemDef { id: string; name: L; desc: L; kind: ItemKind; price: number; /** health points 0..100, stamina 0..1, armour 0..100 given when consumed (applied by the player system) */ hp?: number; stamina?: number; armor?: number; /** prop shown in the hand (PROPS.md id) */ model?: string; stack?: number; text?: L; weapon?: string; ammo?: number }
export interface PanelItem { id: string; name: L; desc?: L; price?: number; /** small state text on the right: "tuyo", "agotado", "x3" */ tag?: L; kind: ItemKind | 'paint' | 'part' | 'outfit' | 'action'; swatch?: [number, number, number]; disabled?: L; /** live preview while focused (paint, clothes); called with false when focus leaves */ preview?(on: boolean): void }
export interface PanelTab { id: string; title: L; items: PanelItem[] }
/** a counter, wardrobe, garage, bank window… The UI renders it and calls pick(); without a UI panel the game falls back to ui.choose */
export interface PanelSession { id: string; kind: 'shop' | 'wardrobe' | 'garage' | 'bank' | 'property' | 'bookshelf' | 'jobs'; title: string; sub: L; /** invented brand colour, linear rgb */ color?: [number, number, number]; greeting?: L; keeper?: Actor | null; readonly tabs: PanelTab[]; readonly balance: number; pick(item: string, n?: number): PanelResult | Promise<PanelResult>; close(): void; readonly open: boolean }
export interface PanelResult { ok: boolean; msg: L; close?: boolean; /** long text to show (books, notices) */ text?: L }
export interface ShopRef { key: string; name: string; cat: string; pos: P3; hours: [number, number][]; bldg?: string; open: boolean }

// ---------------------------------------------------------------- world state
export interface Article { id: string; t: number; section: 'policial' | 'local' | 'opinion' | 'cultura' | 'deportes' | 'economia' | 'clima' | 'clasificados'; title: L; body: L; by: string; /** the player caused it */ yours?: boolean; /** gallery photo id */ photo?: string; /** short version read by the radio */ radio?: L }
export interface Postal { id: string; name: L; desc: L; hidden?: boolean; got: boolean; t?: number; progress: number; goal: number }
export interface StatDef { id: string; name: L; value: number; unit: '' | 'km' | 'S/' | 'min' | 'm' | '%'; group: 'historia' | 'calle' | 'trabajo' | 'aire' | 'mar' | 'ciudad' }
export interface ActivityInfo { id: string; kind: 'race' | 'taxi' | 'bus' | 'delivery' | 'glider' | 'surf' | 'fishing' | 'football' | 'chess' | 'gym' | 'emoliente' | 'cats' | 'photos' | 'kites' | 'errand' | 'tour'; title: L; desc: L; pos: P3; icon: string; unlocked: boolean; /** gold/silver/bronze or progress text */ best?: L; done: number; total: number }
export interface OwnedVehicle { id: string; spec: string; name: string; paint: [number, number, number]; plate: string; hp: number; parts: string[]; where: 'street' | 'garage' | 'impound' | 'wrecked'; pos: P3; yaw: number }
export interface SaveInfo { slot: number; auto: boolean; roaming?: boolean; temporary?: boolean; when: number; day: number; hour: number; who: Who; /** an own character's name; Maca and Teo have none here */ name?: string; money: number; title: L; progress: number; playtime: number }
export interface GameClock { /** days since the story began (0 = first day) */ day: number; hour: number; /** 0 = Monday */ weekday: number; /** absolute minutes since the story began */ minutes: number; readonly night: boolean; label(): L; hhmm(): string }

export interface GameApi extends GameService {
  clock: GameClock;
  missions: MissionInfo[]; startMission(id: string, stage?: string): Promise<boolean>; abandonMission(): void; retryMission(): void; skipStage(): void; /** objective line currently shown */ goal: L | null;
  activities: ActivityInfo[]; startActivity(id: string): Promise<boolean>; activity: string | null; stopActivity(): void;
  phone: PhoneData; taxi: TaxiJob; delivery: DeliveryJob; bus: BusJob; bank: Bank; properties: Property[]; buyProperty(id: string): boolean;
  news: Article[]; postales: Postal[]; stats: Record<string, number>; statList(): StatDef[]; rep: Record<Barrio, number>; addRep(barrio: Barrio | V3Like, n: number, why?: string): void; barrioAt(p: V3Like): Barrio;
  items: Record<string, ItemDef>; useItem(id: string): boolean; shopsNear(p: V3Like, r: number): ShopRef[]; openShop(key: string): Promise<void>;
  vehicles: OwnedVehicle[]; ownsVehicle(v: Vehicle): boolean; wardrobe(): Promise<void>;
  saves(): Promise<SaveInfo[]>; deleteSave(slot: number): Promise<void>; /** false during missions stages that cannot be saved, minigames, falls… */ canSave: boolean; newGame(): Promise<void>; /** 0..1 */ progress(): number;
  /** a line of dialogue with voice, lips and subtitle; resolves when it ended */ say(line: string, e?: Entity | null): Promise<void>;
  bot: any; debug: any;
}
