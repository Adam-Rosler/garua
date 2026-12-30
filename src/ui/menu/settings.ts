/** Settings: every option works at once; graphics are judged on the living city at the right. */
import type { Ui } from '../index';
import { onPages } from '../../core/distribution';
import './settings.css';
import type { Action } from '../../core/input';
import { MODES, TARGETS, modeOf, type Mode as Preset, type Quality, type TextureDetail } from '../../core/settings';
import { ACTION_GROUPS, ACTION_NAMES, DEF, glyph } from '../core/binds';
import { bi, Canvas, clear, cls, fill, h, setL, text } from '../core/dom';
import { icon } from '../core/icons';
import { getLang, l, num, tr, type L, type Txt } from '../core/lang';
import { sfx } from '../core/sound';
import { unit } from '../core/scale';
import { getVar } from '../hud/top';
import { button, choice, Dialog, head, section, Sheet, slider, toggle } from './kit';
import { POTHOLE_DISCLAIMER } from '../../world/potholes';
type Mode = Preset | 'auto';
const TIER: Record<Preset, L> = { rescue: l('Mínimo', 'Minimum'), low: l('Rendimiento', 'Performance'), medium: l('Equilibrado', 'Balanced'), high: l('Calidad', 'Quality'), ultra: l('Ultra', 'Ultra') };
const HELP: Record<Mode, L> = {
  auto: l('Mide los FPS mientras juegas y ajusta la ciudad a tu equipo.', 'Measures your frame rate during play and adapts the city to your hardware.'),
  rescue: l('Para equipos modestos: 30 FPS estables, con menos gente y sombras. Las texturas siguen nítidas.', 'For modest computers: a steady 30 FPS with fewer people and shadows. Textures stay sharp.'),
  low: l('Más fluidez con menos sombras, reflejos y tráfico.', 'Smoother motion with fewer shadows, reflections and cars.'),
  medium: l('Conserva los reflejos y aligera las sombras y el tráfico.', 'Keeps reflections and reduces shadows and traffic.'),
  high: l('Más detalle a lo lejos, luz indirecta y calles concurridas.', 'Longer views, indirect lighting and busier streets.'),
  ultra: l('Sombras más nítidas y la mayor distancia de dibujo.', 'Sharper shadows and the longest draw distance.')
};
const pct = (v: number) => `${Math.round(v * 100)} %`;
interface Page { id: string; icon: string; t: Txt; /** shows the real HUD beside the options */ hud?: boolean; build(): HTMLElement[] }
export class SettingsSheet extends Sheet {
  private side = h('nav.snav', { 'data-zone': '' }); private body = h('div.sbody.scroll', { 'data-zone': '' }); private note = h('p.snote'); private pages: Page[]; private page = 0; private graph = new Canvas('fgraph'); private meter = h('div.meter'); private mt = [h('b'), h('span'), h('span')]; private ms: number[] = []; private slow = 0; private waiting: ((code: string) => void) | null = null;
  constructor(ui: Ui) {
    super(ui, 'settings', 'set.see'); this.pages = this.defs(); this.meter.append(this.mt[0], this.mt[1], this.mt[2], this.graph.el);
    this.el.append(h('div.bgd'), h('div.col', head(l('Ajustes', 'Settings')), this.side), h('div.panel', this.body, this.note), this.meter); this.scroll = this.body;
    this.pages.forEach((p, i) => { const b = h('button.sn', { 'data-nav': '', onclick: () => { this.go(i); this.ui.layers.focus(this.body.querySelector('[data-nav]')); } }, icon(p.icon), h('span', bi(p.t))); b.addEventListener('focused', () => this.go(i)); this.side.append(b); });
    this.body.addEventListener('focused', e => this.tell(e.target as HTMLElement), true); this.side.addEventListener('focused', () => setL(this.note, ''), true); this.hints([['ok', l('Cambiar', 'Change')], ['tabs', l('Sección', 'Section')], ['back', l('Volver', 'Back'), () => this.back()]]);
  }
  open(page?: string) { const i = this.pages.findIndex(p => p.id === page); this.go(i < 0 ? this.page : i, true); [...this.side.children].forEach((e, k) => e.toggleAttribute('data-first', k === this.page)); super.open(); const f = this.side.children[this.page] as HTMLElement; this.ui.layers.focus(f, false, true); }
  tab(d: 1 | -1) { const i = (this.page + d + this.pages.length) % this.pages.length; this.ui.layers.focus(this.side.children[i] as HTMLElement); sfx(this.c, 'tab'); }
  back() { if (this.waiting) return; const f = this.ui.layers.focused; if (f && this.body.contains(f) && !this.ui.layers.hot) { sfx(this.c, 'back'); this.ui.layers.focus(this.side.children[this.page] as HTMLElement); return; } super.back(); }
  private go(i: number, force = false) { if (i === this.page && !force && this.body.firstChild) return; this.cancelCapture(); this.page = i; const p = this.pages[i]; [...this.side.children].forEach((e, k) => cls(e, 'cur', k === i)); clear(this.body); this.body.append(...p.build()); this.body.scrollTop = 0; setL(this.note, ''); this.ui.demo = !!p.hud; const say = p.id === 'text'; cls(this.ui.hud_.talk.el, 'demo', say); if (say) this.sample(); else this.ui.hush(); }
  private cancelCapture() {
    if (this.waiting && this.ui.layers.capture === this.waiting) this.ui.layers.capture = null;
    this.waiting = null;
  }
  protected onClose() { if (this.pendingScale) this.applyScale(); this.cancelCapture(); this.ui.demo = false; cls(this.ui.hud_.talk.el, 'demo', false); this.ui.hush(); }
  private tell(e: HTMLElement) { setL(this.note, (e as any).note ?? ''); }
  private rebuild() { const f = this.ui.layers.focused, i = f ? [...this.body.querySelectorAll('[data-nav]')].indexOf(f) : -1, y = this.body.scrollTop; this.go(this.page, true); this.body.scrollTop = y; const t = this.body.querySelectorAll<HTMLElement>('[data-nav]')[i]; if (t) this.ui.layers.focus(t, false, true); }
  private request = 0;
  private pendingScale = 0;
  private detecting?: Promise<import('../../core/tier').TierInfo>;
  private modeRow?: HTMLElement;
  /** Manual edits take ownership of the current preset. Keep any slider that
   * has captured the pointer alive until the end of the drag. */
  private applyScale() {
    window.clearTimeout(this.pendingScale);
    this.pendingScale = 0;
    this.ui.quality();
  }
  private q(change: Partial<Quality>) {
    this.request++;
    this.c.settings.edit(change);
    if ('renderScale' in change) {
      // One resize at the end of a fast drag avoids keeping every intermediate
      // set of full-screen render targets alive during the gesture.
      window.clearTimeout(this.pendingScale);
      this.pendingScale = window.setTimeout(() => this.applyScale(), 85);
    } else this.applyScale();
    if ('dynamicRes' in change) { this.rebuild(); return; }
    if (this.modeRow) this.paintMode(this.modeRow);
  }
  private paintMode(row: HTMLElement) {
    const S = this.c.settings, tier = modeOf(S.q);
    const mode = S.stored ? tier : 'auto', custom = S.stored && Object.keys(S.custom).length > 0;
    const label = TIER[tier];
    const status = S.stored ? label : l('Auto · ' + label.es, 'Auto · ' + label.en);
    setL(row.querySelector('strong')!, custom ? l(label.es + ' · Personalizado', label.en + ' · Custom') : status);
    for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    setL(row.querySelector('p')!, HELP[mode]);
  }
  private modes() {
    const label = l('Modo gráfico', 'Graphics mode');
    const row = this.modeRow = h('div.modeRow', { 'data-nav': '', 'data-adj': '' });
    const options: Mode[] = ['auto', ...MODES];
    const choose = (t: Mode) => {
      this.request++;
      sfx(this.c, 'tab');
      if (t === 'auto') { void this.detect(this.request); return; }
      this.c.settings.setTier(t);
      this.applyScale();
      this.rebuild();
    };
    const step = (d: number) => {
      const S = this.c.settings, i = options.indexOf(S.stored ? modeOf(S.q) : 'auto');
      choose(options[(i + d + options.length) % options.length]);
    };
    row.append(h('header', bi(label), h('strong')),
      h('div.modeList', { role: 'group', 'aria-label': tr(label) }, options.map(t =>
        h('button', { data: { mode: t }, onclick: (e: MouseEvent) => { e.stopPropagation(); choose(t); } }, bi(t === 'auto' ? 'Auto' : TIER[t])))),
      h('p'));
    row.addEventListener('adj', (e: any) => step(e.detail));
    row.onclick = () => step(1);
    (row as any).note = l('El modo cambia las luces, las sombras y la densidad de la ciudad. El detalle de las texturas se elige aparte.', 'The mode controls lighting, shadows and city density. Choose texture detail separately.');
    this.paintMode(row);
    return row;
  }
  private graphics() {
    const ui = this.ui, S = this.c.settings, q = S.q, user = S.user, textures = S.texture0 !== user.textures;
    return [
      this.modes(),
      toggle(ui, { label: l('Mostrar FPS', 'Show FPS'), note: l('Muestra los cuadros por segundo durante la partida.', 'Shows the measured frame rate during play.'), get: () => user.showFps, set: v => ui.set('showFps', v) }),
      toggle(ui, { label: l('Resolución dinámica', 'Dynamic resolution'), note: l('Ajusta la resolución interna según la carga gráfica. La interfaz conserva su nitidez.', 'Adjusts internal resolution to match GPU load. The interface stays sharp.'), get: () => q.dynamicRes, set: v => this.q({ dynamicRes: v }) }),
      q.dynamicRes ? choice<number>(ui, { label: l('Objetivo de FPS', 'Target frame rate'), note: l('Si la imagen da saltos, prueba con 30 o 45 FPS. El objetivo guía la resolución dinámica.', 'For steadier motion, try 30 or 45 FPS. This target guides dynamic resolution.'), items: TARGETS.map(v => ({ v, t: v + ' FPS' })), get: () => q.targetFps, set: v => this.q({ targetFps: v }) })
        : slider(ui, { label: l('Resolución interna', 'Internal resolution'), note: l('Sube el porcentaje para ganar nitidez. El 100 % usa la resolución de la pantalla.', 'Raise the percentage for a sharper image. At 100% the game renders at the output resolution.'), min: .4, max: 1, step: .05, get: () => q.renderScale, set: v => this.q({ renderScale: v }), fmt: pct }),
      choice<TextureDetail>(ui, { label: l('Texturas', 'Textures'), note: l('Usa el modo compacto si falta memoria gráfica. Los cambios se aplican al recargar la ciudad.', 'Use Compact if graphics memory is limited. Changes take effect when the city reloads.'), items: [
        { v: 'compact', t: l('Compactas', 'Compact') }, { v: 'high', t: l('Altas', 'High') }, { v: 'ultra', t: 'Ultra' }
      ], get: () => user.textures, set: v => { ui.set('textures', v); this.rebuild(); } }),
      ...(textures || q.tier !== ui.tier0 ? [button({
        label: textures ? l('Reiniciar para cargar texturas', 'Restart to load textures') : l('Reiniciar para actualizar distancias', 'Restart to update draw distance'),
        note: l('Las luces, las sombras y los reflejos ya cambiaron. Al reiniciar se actualizan las texturas, la vegetación y la distancia de dibujo.', 'Lighting, shadows and reflections changed immediately. Restart to update textures, vegetation and draw distance.'),
        run: () => void this.relight(), value: () => '↻'
      })] : []),
      // The second client is part of the published edition only.
      ...(onPages ? [button({
        label: l('Versión ligera', 'Light version'),
        note: l('Una edición más sencilla para equipos sin una buena tarjeta gráfica. También se juega con el teclado y guarda su propia partida.', 'A simpler edition for computers without a good graphics card. It also plays with the keyboard and keeps its own save.'),
        run: () => void this.lighter(), value: () => '↗'
      })] : []),
      section(l('Ciudad y cámara', 'City and camera')),
      slider(ui, { label: l('Campo de visión', 'Field of view'), note: l('Más alto se ve más calle, más bajo se siente más cerca.', 'Higher shows more street, lower feels closer.'), min: 50, max: 90, step: 1, get: () => user.fov, set: v => ui.set('fov', v), fmt: v => Math.round(v) + '°' }),
      slider(ui, { label: l('Gente en la calle', 'People in the street'), min: 10, max: 150, step: 10, get: () => q.pedMax, set: v => this.q({ pedMax: v }), fmt: v => String(Math.round(v)), note: l('Personas con cuerpo completo cerca de ti. Las demás siguen su día aunque no las veas.', 'People with a full body near you. Everybody else goes on with their day even if you cannot see them.') }),
      slider(ui, { label: l('Tráfico', 'Traffic'), min: 10, max: 100, step: 5, get: () => q.carMax, set: v => this.q({ carMax: v }), fmt: v => String(Math.round(v)), note: l('Autos con motor, frenos y paciencia limitada.', 'Cars with an engine, brakes and limited patience.') }),
      slider(ui, { label: l('Desenfoque al moverse', 'Motion blur'), min: 0, max: 1, step: .1, get: () => q.motionBlur, set: v => this.q({ motionBlur: v }), fmt: v => v ? pct(v) : tr(l('No', 'Off')) }),
      toggle(ui, { label: l('Profundidad de campo', 'Depth of field'), get: () => q.dof, set: v => this.q({ dof: v }) })
    ];
  }
  private defs(): Page[] {
    const ui = this.ui, u: any = this.c.settings.user, set = (k: string) => (v: any) => ui.set(k, v), get = (k: string, d: any) => () => u[k] ?? d; const vol = (k: string, a: string, b: string, d: number, n?: Txt) => slider(ui, { label: l(a, b), note: n, min: 0, max: 1, step: .05, get: get(k, d), set: v => { ui.set(k, v); if (k === 'voice') this.c.audio?.play?.('phone_pickup', { bus: 'voice' }); }, fmt: pct });
    return [
      { id: 'video', icon: 'screen', t: l('Gráficos', 'Graphics'), build: () => this.graphics() },
      { id: 'control', icon: 'pad', t: l('Controles', 'Controls'), build: () => [
        section(l('Mouse', 'Mouse')), slider(ui, { label: l('Sensibilidad', 'Sensitivity'), min: .2, max: 3, step: .05, get: get('mouse', 1), set: set('mouse'), fmt: v => num(v, 2) }), toggle(ui, { label: l('Invertir vertical', 'Invert vertical'), get: get('invertY', false), set: set('invertY') }),
        section(l('Control', 'Gamepad')), slider(ui, { label: l('Sensibilidad', 'Sensitivity'), min: .2, max: 3, step: .05, get: get('padSens', 1), set: set('padSens'), fmt: v => num(v, 2) }), toggle(ui, { label: l('Invertir vertical', 'Invert vertical'), get: get('padInvertY', false), set: set('padInvertY') }), slider(ui, { label: l('Vibración', 'Vibration'), min: 0, max: 1, step: .1, get: get('vibration', 1), set: v => { ui.set('vibration', v); ui.rumble(.5 * v, .5 * v, 160); }, fmt: v => v ? pct(v) : tr(l('No', 'Off')) }),
        section(l('Mantener o alternar', 'Hold or toggle')), ...(['aim', 'sprint', 'crouch'] as const).map(k => choice<boolean>(ui, { label: ACTION_NAMES[k]!, items: [{ v: false, t: l('Mantener', 'Hold') }, { v: true, t: l('Alternar', 'Toggle') }], get: () => !!(u.holdToggle?.[k]), set: v => ui.set('holdToggle', { ...(u.holdToggle ?? {}), [k]: v }) })),
        section(l('Cámara', 'Camera')), slider(ui, { label: l('Sacudidas', 'Shake'), note: l('Golpes, explosiones y pistas con baches.', 'Hits, explosions and bumpy roads.'), min: 0, max: 1, step: .1, get: get('shake', 1), set: set('shake'), fmt: v => v ? pct(v) : tr(l('No', 'Off')) })] },
      { id: 'keys', icon: 'menu', t: l('Teclas', 'Keys'), build: () => this.keys() },
      { id: 'sound', icon: 'sound', t: l('Sonido', 'Sound'), build: () => [vol('master', 'General', 'Master', .9), vol('music', 'Música', 'Music', .6), vol('voice', 'Voces', 'Voices', 1), vol('sfx', 'Efectos', 'Effects', 1), vol('ambience', 'Ciudad y mar', 'City and sea', 1), vol('uiVol', 'Interfaz', 'Interface', 1),
        choice<boolean>(ui, { label: l('Salida', 'Output'), note: l('Con audífonos el sonido te rodea: sabrás de qué esquina viene el claxon.', 'With headphones the sound surrounds you: you will know which corner the horn came from.'), items: [{ v: true, t: l('Audífonos', 'Headphones') }, { v: false, t: l('Parlantes', 'Speakers') }], get: get('headphones', true), set: set('headphones') })] },
      { id: 'text', icon: 'chat', t: l('Idioma y subtítulos', 'Language and subtitles'), build: () => [choice<'es' | 'en'>(ui, { label: l('Idioma de los textos', 'Text language'), note: l('Las voces hablan siempre en castellano de Lima.', 'The voices always speak the Spanish of Lima.'), items: [{ v: 'es', t: 'Español' }, { v: 'en', t: 'English' }], get: () => getLang(), set: v => { ui.set('lang', v); this.rebuild(); } }),
        choice<any>(ui, { label: l('Subtítulos', 'Subtitles'), items: [{ v: false, t: l('No', 'Off') }, { v: true, t: l('Un idioma', 'One language') }, { v: 'both', t: l('Los dos idiomas', 'Both languages') }], get: get('subtitles', true), set: v => { ui.set('subtitles', v); this.sample(); } }), slider(ui, { label: l('Tamaño', 'Size'), min: .8, max: 1.8, step: .1, get: get('subSize', 1), set: v => { ui.set('subSize', v); this.sample(); }, fmt: pct }), slider(ui, { label: l('Fondo oscuro', 'Dark backing'), min: 0, max: 1, step: .1, get: get('subBg', .5), set: v => { ui.set('subBg', v); this.sample(); }, fmt: pct })] },
      { id: 'screen', icon: 'layers', t: l('Pantalla y clima', 'Screen & weather'), hud: true, build: () => [choice<string>(ui, { label: l('Información en pantalla', 'On-screen information'), note: l('En «Lo justo» cada cosa aparece solo cuando cambia o importa.', 'With “Just enough” things appear only when they change or matter.'), items: [{ v: 'full', t: l('Completa', 'Full') }, { v: 'min', t: l('Lo justo', 'Just enough') }, { v: 'off', t: l('Nada', 'Nothing') }], get: get('hudMode', 'full'), set: set('hudMode') }), toggle(ui, { label: l('El mapa gira contigo', 'Map turns with you'), get: get('mapRotate', true), set: set('mapRotate') }), slider(ui, { label: l('Tamaño de la interfaz', 'Interface size'), min: .75, max: 1.35, step: .05, get: get('uiScale', 1), set: set('uiScale'), fmt: pct }), slider(ui, { label: l('Tamaño del texto', 'Text size'), min: .9, max: 1.4, step: .05, get: get('textScale', 1), set: set('textScale'), fmt: pct }),
        section(l('Clima', 'Weather')),
        choice<string>(ui, {
          label: l('Clima al explorar', 'Free-roam weather'),
          note: l('Al volver al juego, el cielo cambia en unos segundos. Las misiones y actividades conservan su propio clima.', 'The sky changes over a few seconds when you resume. Missions and activities keep their own weather.'),
          items: [{ v: 'auto', t: l('Automático', 'Automatic') }, { v: 'garua', t: l('Garúa', 'Garúa (drizzle)') }, { v: 'clear', t: l('Despejado', 'Clear skies') }],
          get: get('weatherMode', 'auto'), set: v => { ui.set('weatherMode', v); this.rebuild(); }
        }),
        ...(u.weatherMode === 'garua' || u.weatherMode === 'clear' ? [] : [
          toggle(ui, { label: l('Clima real de Lima', 'Live weather from Lima'), note: l('Consulta el tiempo que hace ahora mismo en Miraflores. Solo pide datos de una ubicación fija, nunca la tuya. Datos de Open-Meteo.com (CC BY 4.0).', 'Looks up the weather in Miraflores right now. It only asks about one fixed place, never yours. Weather data by Open-Meteo.com (CC BY 4.0).'), get: get('liveWeather', false), set: set('liveWeather') })
        ]),
        section(l('Pistas', 'Roads')),
        toggle(ui, { label: l('Modo baches', 'Pothole mode'), note: l(POTHOLE_DISCLAIMER.es, POTHOLE_DISCLAIMER.en), get: get('potholes', false), set: set('potholes') })] },
      { id: 'access', icon: 'eye', t: l('Accesibilidad', 'Accessibility'), hud: true, build: () => [choice<string>(ui, { label: l('Colores', 'Colours'), note: l('Cambia los colores de alerta, amigos y rutas; las formas siempre dicen lo mismo.', 'Changes the colours for alerts, friends and routes; the shapes always say the same thing.'), items: [{ v: 'none', t: l('Originales', 'Original') }, { v: 'prot', t: l('Protanopía', 'Protanopia') }, { v: 'deut', t: l('Deuteranopía', 'Deuteranopia') }, { v: 'trit', t: l('Tritanopía', 'Tritanopia') }], get: get('colour', 'none'), set: set('colour') }), toggle(ui, { label: l('Contraste alto', 'High contrast'), get: get('contrast', false), set: set('contrast') }), toggle(ui, { label: l('Menos movimiento', 'Reduced motion'), note: l('Sin sacudidas, sin vaivén y con cortes en lugar de animaciones.', 'No shaking, no swaying, and cuts instead of animations.'), get: () => u.motion === false, set: v => ui.set('motion', !v) }), slider(ui, { label: l('Tamaño del texto', 'Text size'), min: .9, max: 1.4, step: .05, get: get('textScale', 1), set: set('textScale'), fmt: pct }), toggle(ui, { label: l('Sangre', 'Blood'), get: get('gore', true), set: set('gore') })] },
    ];
  }
  private sample() { this.ui.hud_.talk.subtitle('Don Wili', 'Con limón aparte, señorita. Lo demás se lo pone la vida.', 'Lime on the side, miss. Life adds the rest.', 4); }
  private async detect(request: number) {
    if (this.modeRow) setL(this.modeRow.querySelector('strong')!, l('Midiendo…', 'Measuring…'));
    this.detecting ??= import('../../core/tier').then(m => m.detectTier(true)).finally(() => { this.detecting = undefined; });
    const d = await this.detecting.catch(() => null);
    if (request !== this.request || !this.isOpen) return;
    if (!d) {
      if (this.modeRow) this.paintMode(this.modeRow);
      this.ui.toast('No pudimos medir la tarjeta gráfica. Conservamos tus ajustes.', 'Could not measure your graphics card. Your settings were kept.', { icon: 'screen' });
      return;
    }
    this.c.settings.auto(d.tier);
    this.ui.store();
    this.applyScale();
    if (this.pages[this.page].id === 'video') this.rebuild();
  }
  private relight() {
    const url = new URL(location.href);
    for (const key of ['q', 'fixed', 'scale', 'texcap']) url.searchParams.delete(key);
    if (url.searchParams.has('lang')) url.searchParams.set('lang', getLang());
    return this.leave(l('¿Reiniciar el juego?', 'Restart the game?'), l('Reiniciar', 'Restart'), l('Reiniciar sin guardar', 'Restart without saving'), url);
  }
  private lighter() {
    return this.leave(l('¿Abrir la versión ligera?', 'Open the light version?'), l('Abrir', 'Open'), l('Abrir sin guardar', 'Open without saving'), new URL('/?mobile=1&lang=' + getLang(), location.href));
  }
  /** another page takes over: save first when that is possible, and say what happens to the game */
  private async leave(title: L, go: L, lose: L, url: URL) {
    const G: any = this.c.game, on = this.ui.started && !!G?.save, can = on && !G.visiting && G.canSave !== false;
    const note = !on ? l('La página se volverá a cargar.', 'The page will reload.')
      : can ? l('Antes guardaremos tu progreso.', 'Your progress will be saved first.')
      : G.visiting ? l('Esta visita no se guarda automáticamente. Usa un boleto manual para conservarla.', 'Visits have autosave off. Use a manual ticket to keep this visit.')
      : l('Ahora no se puede guardar. Volverás al último guardado.', 'Saving is unavailable. You will return to your last save.');
    if (await new Dialog(this.ui, title,
      [{ t: go }, { t: l('Ahora no', 'Not now') }], note).ask() !== 0) return;
    if (can) {
      const saved = await (G.writeSave ? G.writeSave(0) : Promise.resolve(G.save(0)).then(() => true)).catch(() => false);
      if (!saved && await new Dialog(this.ui, l('No se pudo guardar', 'Could not save'),
        [{ t: l('Quedarme', 'Stay') }, { t: lose, danger: true }],
        l('Si sigues, perderás los últimos cambios de la partida.', 'If you go on, you will lose your latest progress.')).ask() !== 1) return;
    }
    await this.ui.fade(1, .5);
    location.assign(url.href);
  }
  // ------------------------------------------------------------ key list
  private keys(): HTMLElement[] {
    const o: HTMLElement[] = [], B = this.ui.binds; for (const g of ACTION_GROUPS) { o.push(section(g.t)); for (const a of g.a) { const k = h('span.ks'); const draw = () => fill(k, B.codes(a).slice(0, 2).map(c => glyph1(B.name(c), c, this.ui))); draw(); const e = h('div.row.kb', { 'data-nav': '', onclick: () => this.remap(a, e, k) }, h('span.lb', bi(ACTION_NAMES[a]!)), h('span.ct', k)); (e as any).note = B.user[a] ? l('Tecla cambiada por ti.', 'Key changed by you.') : ''; o.push(e); if (a === 'wheel') o.push(h('div.row.kb.fixed', h('span.lb', bi(l('Arma siguiente o anterior', 'Next or previous weapon'))), h('span.ct', bi(l('Rueda del mouse', 'Mouse wheel'))))); } }
    o.push(button({ label: l('Restablecer todas las teclas', 'Reset all keys'), run: () => void this.reset() })); return o;
  }
  private async reset() { if (await new Dialog(this.ui, l('¿Volver a las teclas originales?', 'Go back to the original keys?'), [{ t: l('Restablecer', 'Reset') }, { t: l('Cancelar', 'Cancel') }]).ask() !== 0) return; for (const a in DEF) this.ui.binds.set(a as Action, null); this.ui.set('keys', {}); this.rebuild(); }
  private remap(a: Action, e: HTMLElement, k: HTMLElement) {
    const B = this.ui.binds;
    cls(e, 'wait', true);
    fill(k, h('i.press', bi(l('Presiona una tecla', 'Press a key'))));
    this.ui.layers.capture = this.waiting = code => {
      this.waiting = null;
      cls(e, 'wait', false);
      if (code !== 'Escape' || a === 'pause') {
        const other = B.owner(code, a), theirs = other ? B.codes(other) : [], [mine, ...rest] = B.codes(a);
        // Swap just the occupied slots. Choosing one's own secondary promotes it to first.
        B.set(a, [code, ...rest.map(c => c === code ? mine : c)]);
        if (other) {
          B.set(other, theirs.map(c => c === code ? mine : c));
          this.ui.toast(`${ACTION_NAMES[other]!.es} pasa a ${B.name(mine)}.`, `${ACTION_NAMES[other]!.en} is now ${B.name(mine)}.`, { icon: 'shuffle' });
        }
        this.ui.set('keys', { ...B.user });
        sfx(this.c, 'ok');
      }
      this.rebuild();
    };
  }
  // The game is paused here. Label the live graph as a preview and keep the
  // last measured gameplay result distinct from the preview's GPU load.
  update(dt: number) {
    super.update(dt);
    // Over the still of a slow title nothing is drawn: there is no frame rate to show.
    const video = this.pages[this.page].id === 'video' && !this.c.engine?.title?.idle();
    cls(this.meter, 'on', video);
    if (!video) return;
    const raw = this.c.time.raw * 1000;
    if (raw > 0 && raw < 500) this.ms.push(raw);
    if (this.ms.length > 150) this.ms.shift();
    if ((this.slow -= dt) > 0) return;
    this.slow = .1;
    const fps = this.c.engine?.frameBudget?.fps, G = this.c.gfx, gp = G?.stats?.gpuMs;
    const n = this.ms.slice(-60);
    const preview = n.length ? Math.round(1000 * n.length / n.reduce((a, b) => a + b, 0)) : 0;
    text(this.mt[0], fps ? Math.round(fps) : preview || '–');
    setL(this.mt[1], fps ? l('FPS antes de pausar', 'FPS before pause') : l('FPS en vista previa', 'Preview FPS'));
    text(this.mt[2], [tr(l('Vista previa', 'Preview')), gp ? 'GPU ' + num(gp, 1) + ' ms' : '', G?.t ? G.t.w + ' × ' + G.t.h : ''].filter(Boolean).join(' · '));
    const w = 300 * unit, H = 46 * unit, cv = this.graph;
    cv.size(w, H);
    const g = cv.begin(), goal = 1000 / this.c.settings.q.targetFps, bw = w / 150;
    const hot = getVar('--coral'), warm = getVar('--aji'), good = 'rgb(' + getVar('--sandc') + ' / .7)';
    this.ms.forEach((m, i) => {
      const hh = Math.min(1, m / (goal * 2.2)) * H;
      g.fillStyle = m > goal * 1.35 ? hot : m > goal * 1.08 ? warm : good;
      g.fillRect(i * bw, H - hh, Math.max(1, bw * .72), hh);
    });
  }
}
const glyph1 = (n: string, code: string, ui: Ui): HTMLElement => { if (code === 'Mouse0' || code === 'Mouse2') { const b: any = { codes: () => [code], name: () => n }; const dev = ui.c.input.lastDevice; ui.c.input.lastDevice = 'kb'; const g = glyph(b, ui.c.input, 'fire'); ui.c.input.lastDevice = dev; return g; } return h('kbd.gl.key' + (n.length > 2 ? '.wide' : ''), n); };
