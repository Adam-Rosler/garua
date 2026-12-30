import { invitation } from '../online/invitation';
import { draft } from '../player/creator';
import { onPages } from '../core/distribution';
/** Start of the real game (page without ?scene): loading screen → title over the living city → new game, continue or load.
 *  ?skip            straight to Parque Kennedy with full control, no title, no story running
 *  ?at=x,z[&yaw=]   the same at another place · ?place=faro_door (names of story/places.json)
 *  ?tod=17 ?weather=garua ?day=100 ?who=teo ?money=5000 ?pass=m05 (missions up to m05 count as finished) ?mission=m03[&stage=wash]
 *  ?new             new game without the title · ?sys= ?nosys= ?nofeat= leave parts out (tests) */
import type { Engine } from '../engine'; import type { Game } from './game'; import type { L } from './types'; import { aim, bringUp, startReport } from './start'; import type { TitleResult, TitleWait } from '../ui/api'; import { modeOf } from '../core/settings'; import { arrived } from '../core/gbin'; import { TitleCam } from './title'; import { Store, ROAM_SLOT } from './save'; import { T } from './util'; import { START_DAY } from './clock'; import RAW from './story/places.json';
import { lateGo, lateNow, pipelinesReady, smokeGo } from '../gfx/gpu'; import { trial } from '../taller/card'; import { sight } from './sight'; import { START } from './ahora/ideas'; import { ahead, streetBehind, towards, undecided } from './ahead';
const PAGE = import.meta.glob('../ui/loading.ts');
/** how much of the bar every part gets, and what the city is doing meanwhile */
const PLAN: Record<string, [number, L]> = {
  phys: [2, T('Poniendo la gravedad', 'Switching on gravity')], ui: [2, T('Imprimiendo los letreros', 'Printing the signs')], fx: [1, T('Levantando el polvo', 'Raising the dust')], audio: [2, T('Afinando el mar', 'Tuning the sea')], world: [5, T('Asfaltando las calles', 'Paving the streets')], buildings: [6, T('Levantando los edificios', 'Raising the buildings')], interiors: [3, T('Amoblando los departamentos', 'Furnishing the flats')], nav: [3, T('Pintando los cruces', 'Painting the crossings')], actors: [5, T('Despertando a la gente', 'Waking the people up')],
  vehicles: [4, T('Calentando los motores', 'Warming up the engines')], destruct: [1, T('Revisando las columnas', 'Checking the columns')], traffic: [2, T('Armando el tráfico', 'Building the traffic jam')], peds: [3, T('Repartiendo los horarios', 'Handing out the timetables')], animals: [1, T('Dando de comer a los gatos', 'Feeding the cats')], player: [5, T('Buscando a Maca', 'Looking for Maca')], combat: [1, T('Contando a los serenos', 'Counting the night watch')], game: [2, T('Preguntando por las novedades', 'Asking for the news')], city: [8, T('Esperando la neblina', 'Waiting for the mist')],
};
/** parts of the far city (tools/pack/city-parts.mjs) that can be seen from the first street */
const NEAR = 2;
/** bytes until one can play on a first visit, for the percentage and the estimate on slow lines */ const NEED = 150e6;
/** the first view of the menu in every quality, taken from the game itself */
const STILLS = import.meta.glob('./stills/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** without these there is no game */
const NEEDED: Record<string, L> = { buildings: T('los edificios', 'the buildings'), world: T('la ciudad', 'the city'), player: T('el personaje', 'the character'), actors: T('la gente', 'the people') };
export default async (e: Engine) => {
  const c = e.ctx, p = c.params, P: any = RAW; const load: any = await PAGE['../ui/loading.ts']?.().then((m: any) => { m.Loading?.show?.(); return m.Loading ?? null; }).catch(() => null); const got: Record<string, number> = {}, SUM = Object.values(PLAN).reduce((a, x) => a + x[0], 0); const step = (id: string, v: number) => { got[id] = Math.max(got[id] ?? 0, v); let s = 0; for (const k in got) s += (PLAN[k]?.[0] ?? 0) * got[k]; if (gate) { gate.p = Math.min(.99, s / SUM); gate.t = PLAN[id]?.[1] ?? gate.t; } else load?.step?.(Math.min(.99, s / SUM), PLAN[id]?.[1]); };
  let gate: TitleWait | null = null; /** for measurements of the start */ const note = (n: string) => performance.mark('garua:' + n);
  /** false until the first picture is on screen: work for later (world/stream/props.ts) waits for it */ const open = (v: boolean) => { (c as any).opened = v; c.gfx.tex.rough = !v; if (v) void (c.buildings as any)?.city?.rest?.(); /* the far side of the city follows while one plays */ }; open(false);
  // Shaders that no first picture uses are compiled once somebody plays, never behind the title.
  void (async () => { while (!(c as any).opened || !(c.game as any)?.started) await new Promise(r => setTimeout(r, 250)); await new Promise(r => setTimeout(r, 1500)); lateGo(); })();
  // The climate scheduler also needs settings and story state if the optional sky renderer is unavailable.
  c.env.ctx = c;
  if(trial)Store.rehearsal();
  // On the public site an invitation supplies a room only. Do not let
  // test commands in its query override the meeting point or guest save.
  const linked = !!invitation();
  if (onPages && linked) for (const key of ['at','place','yaw','new','mission','stage','who','day','tod','weather','money','pass','sys','nosys','nofeat']) p.delete(key);
  const invited = linked && !p.has('new');
  /** A room is a game without a save: friends meet the character made last on this device, not plain Maca. */
  const guest = async () => {
    const d = draft.read(), W: any = (c.player as any)?.wardrobe; if (!W?.identity || !(d.own && d.on || d.maca || d.teo)) return;
    W.identity.arm(d, true); try { await W.enter(d.lead ?? 'maca'); } catch (e) { console.error('[boot] guest', e); W.identity.disarm(); }
  };
  const place = trial?.start ?? p.get('place'), at = p.get('at'), mission = p.get('mission'), quick = invited || p.has('skip') || !!at || !!place || !!mission || p.has('pass'); const fresh = p.has('new'); let saves = quick || fresh ? [] : await Store.list().catch(() => []);
  let spawn: number[] = invited ? START.p : P.kennedy.p, yaw: number = invited ? START.yaw : P.kennedy.yaw; if (place && P[place]) { const q = trial && place === 'kennedy' ? START : P[place]; spawn = q.p; yaw = q.yaw ?? 0; } else if (at) { const [x, z, y] = at.split(',').map(Number); spawn = [x, y ?? NaN, z]; yaw = 0; } if (p.has('yaw')) yaw = +p.get('yaw')! * Math.PI / 180; if (fresh) { spawn = P.wili_front.p; yaw = P.wili_front.yaw; }
  const first = TitleCam.first();
  // Don't stream and simulate the inland free-roam spawn while the menu is
  // looking at the coast. The selected mode moves to its own start point.
  if (onPages && !quick && !fresh) spawn = [...first.at];
  if (!quick && !fresh) { c.env.setTime(first.tod); c.env.setWeather(first.weather, 0); } else { c.env.setTime(+(p.get('tod') ?? 16.5)); c.env.setWeather(p.get('weather') ?? 'haze', 0); } if (quick || fresh || p.has('day')) { const d = +(p.get('day') ?? START_DAY); if (c.env.setDate) c.env.setDate(d); else c.env.day = d; }
  // ---- The menu is there long before the city: as soon as the interface stands it lies over a still of the first view.
  // A choice is kept and starts by itself. Whoever begins in free roam early never loads the view of the title at all.
  let early: Promise<TitleResult> | null = null, direct = false, upDone = () => { }, liveDone = () => { }, cutNow = () => { }, turn = () => { };
  const up = new Promise<void>(r => { upDone = r; }), alive = new Promise<void>(r => { liveDone = r; }), cut = new Promise<void>(r => { cutNow = r; }), later = (s: number) => new Promise<void>(r => setTimeout(r, s * 1000));
  const street = (r?: TitleResult | null) => !!r && (r.action === 'online' || r.action === 'roam' && !saves.some(s => s.slot === ROAM_SLOT));
  const around = (p: ArrayLike<number>, r: number) => { const w: any = c.world, B: any = c.buildings; /* from the cliff one sees the whole city, from the street the near parts */ return Promise.race([Promise.all([w?.whenReady?.(p, r), B?.whenReady?.(p, r), B?.city?.more?.(p === first.at ? undefined : NEAR)]).catch(() => { }), later(25)]); };
  const menu = () => {
    if (early || !(c.ui as any)?.title) return;
    let chose = () => { }; undecided(c, new Promise<void>(r => { chose = r; }), () => direct);
    const w = gate = { p: 0, t: null, live: false, set: false, again: keep => { /* another quality needs other files and distances: begin again with it, what has arrived is in the cache */ try { sessionStorage.setItem('garua.keep', JSON.stringify(keep)); } catch { } const u = new URL(location.href); for (const k of ['q', 'fixed', 'scale', 'texcap']) u.searchParams.delete(k); location.replace(u); }, bytes: () => arrived.bytes, need: NEED, still: () => STILLS[`./stills/${modeOf(c.settings.q)}.webp`] ?? '', pick: async r => {
      const was = direct; direct = street(r); if (was !== direct && !w.live) { if (direct) { aim(e, START.p, START.yaw); cutNow(); void towards('street'); void around(START.p, 60); } else aim(e, first.at, 0); turn(); }
      if (r !== null) chose();
      await up; if (r === null) return; if (r === undefined) { await alive; return; } if (street(r)) { await around(START.p, 60); if (!w.live) await opened; } } } as TitleWait;
    early = (c.ui as any).title({ canContinue: saves.some(s => !s.roaming && s.slot !== ROAM_SLOT), saves, wait: gate });
    // the clock of the game does not run yet, the menu needs its own
    let last = performance.now(); const beat = () => { if (e.running) return; requestAnimationFrame(beat); const n = performance.now(); c.time.raw = Math.min(.1, (n - last) / 1000); last = n; try { c.input.begin(); (c.ui as any).update(c.time.raw); } catch (err) { console.warn('[boot] menu', err); } }; requestAnimationFrame(beat);
  };
  let openedDone = () => { }; const opened = new Promise<void>(r => { openedDone = r; });
  /** until the first picture is on screen, cars and sounds that nobody asked for leave the line to the city */
  const calm = (v: boolean) => { const V: any = c.vehicles, A: any = c.audio; if (V?.models) V.models.calm = v; if (A?.bank) A.bank.calm = v; };
  const list = (k: string) => p.get(k)?.split(',').filter(Boolean); const missing = new Set<string>();
  /* without one of these there is no game: say so at once, the others may wait minutes for what will not come */ let giveUp = () => { }; const hopeless = new Promise<void>(r => { giveUp = r; });
  await Promise.race([hopeless, bringUp(e, { spawn, yaw, only: list('sys'), skip: list('nosys'), nofeat: list('nofeat'), cut: !quick && !fresh ? cut : undefined, onStep: (n, _k, s) => { if (s === 'load') return; if (n === 'ui' && s === 'done' && !quick && !fresh) menu(); if (!quick && !fresh && (n === 'vehicles' || n === 'audio')) calm(true); if (quick || fresh) void ahead(); if (n === 'world' && s === 'init' && c.ui) { (c.ui as any).tier0 = c.settings.q.tier; if (gate) gate.set = true; } if (s === 'failed' || s === 'late') missing.add(n); if (s === 'failed' && NEEDED[n] && !list('sys')) giveUp(); step(n, s === 'init' ? .3 : 1); } })]);
  const g = c.game as unknown as Game; const lost = Object.keys(NEEDED).filter(n => missing.has(n)), bad = lost.length ? lost : Object.keys(NEEDED).filter(n => !(n === 'buildings' && list('nosys')?.includes(n)) && !(c as any)[n]); if (bad.length && !list('sys')) { const es = bad.map(n => NEEDED[n].es).join(' ni '), en = bad.map(n => NEEDED[n].en).join(' or '); throw new Error(c.settings.user.lang === 'en' ? `We could not load ${en}. It is usually the connection; try again. (${e.errors.slice(0, 2).join(' | ')})` : `No pudimos cargar ${es}. Suele ser la conexión; prueba otra vez. (${e.errors.slice(0, 2).join(' | ')})`); }
  if (!g?.begin && onPages) {
    throw new Error(c.settings.user.lang === 'en'
      ? 'The game menu failed to load. Check your connection and reload.'
      : 'No se pudo cargar el menú del juego. Revisa tu conexión y vuelve a cargar.');
  }
  if (!g?.begin) { step('city', 1); await load?.done?.(); open(true); return; }
  (window as any).__garua.start = startReport; const settle = async () => {
    step('city', .5);
    const sky: any = (c.env as any).w ?? {}, rainy = sky.rain > .01 || sky.wet > .35; /* drops, or drips from the ledges */
    await Promise.all([pipelinesReady(), rainy ? lateNow(/^rain/) : null]); /* the menu did not wait for them, the first picture does */ smokeGo();
    e.start();
    // The first frames tell the streamer what's on screen. Wait for the
    // visible base layers only. Higher resolutions can continue in play.
    const end = performance.now() + 12000;
    await new Promise(r => setTimeout(r, 400));
    while (c.gfx.tex.visibleMissing && performance.now() < end) {
      await new Promise(r => setTimeout(r, 80));
    }
    const w: any = c.world; if (w) w.hurry = true;
    await sight(c, () => true, () => performance.now() < end);
    if (w) w.hurry = false;
    step('city', 1);
  };
  if (quick || fresh) {
    await settle(); if (fresh) { await g.hud.fade(null, 1, .01); await load?.done?.(); open(true); await g.newGame(); return; }
    g.visiting = false; g.temporaryRoom = invited;
    if (trial) g.visiting = true;
    if (invited && !p.get('who')) await guest();
    g.beginRoam(); if (p.has('money')) g.money = +p.get('money')!; if (p.get('pass')) g.debug.pass(p.get('pass')!); if (p.get('who') && g.who !== p.get('who')) await g.asLead(p.get('who') as any, spawn, yaw); c.input && ((c.input as any).wantLock = true); await load?.done?.(); open(true);
    if (trial) {
      document.dispatchEvent(new CustomEvent('garua:rehearsal'));
      void g.acts.start('postal_'+trial.id);
      return;
    }
    if (mission) void g.story.start(mission, p.get('stage') ?? undefined); return;
  }
  // ------------------------------------------------------------ title
  upDone(); note('up');
  const film = new TitleCam(g);
  let run = false, last = 0;
  const tick = (n: number) => {
    if (!run) return;
    film.update(Math.min(.1, Math.max(0, n - last) / 1000));
    last = Math.max(last, n);
    requestAnimationFrame(tick);
  };
  // The camera clock starts when players see the first shot. Until then the
  // renderer is still gathering textures and preparing the initial view.
  const roll = () => { run = true; last = performance.now() + (gate ? 1900 : 0); /* it stands still while the still fades */ requestAnimationFrame(tick); };
  /* the street of the beginning is on screen and the player stands in it */ let standing = false;
  let begun = false; void early?.then(() => { begun = true; turn(); });
  while (!begun && !run) {
    const changed = new Promise<void>(r => { turn = r; }), was = direct;
    if (was) {
      // Straight to the street: it is prepared behind the still, and the choice starts there.
      if (c.env.setDate) c.env.setDate(START_DAY); else c.env.day = START_DAY; c.env.setTime(16.5); c.env.setWeather('haze', 0, 3); const Q: any = c.player; Q?.warp?.(START.p, START.yaw); Q?.lock?.('title');
      await Promise.race([around(START.p, 60), changed]); note('near');
      if (!begun && direct === was) await Promise.race([settle(), changed]);
      if (!begun && direct === was) { note('street'); standing = true; openedDone(); await changed; }
      Q?.unlock?.('title');
    } else {
      c.env.setTime(first.tod); c.env.setWeather(first.weather, 0); film.start(true);
      await Promise.race([around(first.at, first.r), changed]); if (begun || direct !== was) { film.stop(); continue; }
      await Promise.race([settle(), changed]); if (begun || direct !== was) { film.stop(); continue; }
      calm(false); note('live'); if (gate) gate.live = true; openedDone(); liveDone(); await load?.done?.(); open(true); roll();
      // The title view is complete and the line is free: the street comes next, behind the menu. Whoever looks at the menu for a while then starts without a wait.
      if (onPages) void later(1.5).then(() => { if (!begun) return streetBehind().then(() => { if (begun) return; const free = (c.world as any)?.retain?.(START.p); /* held until the walk has begun */ void early?.then(() => later(20)).then(free); void around(START.p, 60); }); });
    }
  }
  open(true);
  // Whoever starts before the title film runs never passes the line above that ends the holding back: it ends as soon as the picture of the game is up.
  // Not earlier: these loads would share the last seconds before control with the city.
  if (begun) { const free = () => { if (g.started && !g.isLoading && !g.hud.black) calm(false); else setTimeout(free, 250); }; free(); }
  const ui: any = c.ui; void (async () => {
    for (; ;) {
      const story = saves.find(s => !s.roaming && s.slot !== ROAM_SLOT);
      const r = early ? await early : ui?.title ? await ui.title({ canContinue: !!story, saves }) : { action: 'new' }; early = null; gate = null;
      // A save may have been deleted while browsing the Load sheet.
      saves = await g.saves();
      // Whoever pressed while the city was loading sees the finished street already, at the hour and in the weather of the beginning. No black screen, no way there: only the menu goes.
      if (standing && direct && r.action === 'roam' && !saves.some(s => s.slot === ROAM_SLOT)) { standing = false; g.temporaryRoom = false; g.beginRoam(); return; }
      standing = false;
      const fade = g.hud.fade(null, 1, direct ? .35 : .9), serial = g.hud.fadeSerial;
      await fade;
      film.stop();
      run = false;
      try {
        if (r.action === 'new') { await g.newGame(); return; }
        if (r.action === 'online' || (r.action === 'roam' && !saves.some(s => s.slot === ROAM_SLOT))) {
          if (c.env.setDate) c.env.setDate(START_DAY); else c.env.day = START_DAY;
          c.env.setTime(16.5);
          // The opening sky lasts one weather interval. Title flyovers and
          // explicit weather links keep their own fixed conditions.
          c.env.setWeather('haze', 0, 3);
          await g.teleport(START.p, START.yaw);
          g.temporaryRoom = r.action === 'online';
          if (g.temporaryRoom) await guest();
          g.beginRoam();
          await g.hud.releaseFade(serial, .5);
          if(g.temporaryRoom)g.openOnline(r.room);
          return;
        }
        const slot = r.action === 'roam' ? ROAM_SLOT : r.slot ?? story?.slot ?? 0;
        if (await g.load(slot)) return;
      } catch (err) { console.error('[boot]', r.action, err); }
      g.hud.toast(r.action === 'new'
        ? T('No se pudo iniciar la partida. Vuelve a intentarlo.', 'Could not start the game. Please try again.')
        : T('Ese guardado no se pudo abrir.', 'That save could not be opened.'), { kind: 'bad' });
      film.start();
      roll();
      await g.hud.releaseFade(serial, .8);
    }
  })();
};
