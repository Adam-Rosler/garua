import { whole } from './price';
import { clock as lasting } from '../game/live/sabor/food';
import './hud.css';
import { icon } from './hud/icons';
import { TouchInput } from './hud/input';
import { DeskView } from './hud/desk';
import { keepClear } from './hud/places';
import { TouchMap } from './hud/map';
import type { MobileHUDOptions, MobileHUDState, MobileInput } from './hud/types';
import { clamp, distance, formatDistance, setText } from './hud/types';

export type { MobileAction, MobileCombatState, MobileHUDOptions, MobileHUDState, MobileInput, MobileMarker, MobileTargetMark } from './hud/types';

const markup = (es: boolean) => {
  const say = (a: string, b: string) => es ? a : b;
  const button = (id: keyof typeof import('./hud/icons').symbols, name: string, label = '', extra = '') =>
    `<button type="button" data-action="${id}" class="mh-key mh-${id}" aria-label="${name}">
      ${icon(id)}${label ? '<span>' + label + '</span>' : ''}${extra}
    </button>`;
  return `
    <div class="mh-play">
      <div class="mh-corner">
        <button type="button" class="mh-radar" data-action="map" aria-label="${say('Abrir mapa','Open map')}">
          <canvas width="240" height="240"></canvas><span>${icon('expand')}</span>
        </button>
        <div class="mh-info">
          <div class="mh-location"><span class="mh-zone"></span><time></time></div>
          <strong class="mh-street"></strong>
          <div class="mh-health-row">
            <div class="mh-health" role="meter" aria-label="${say('Salud','Health')}" aria-valuemin="0" aria-valuemax="100">
              ${icon('health')}<div><i></i></div><em class="mh-hp-num">100%</em>
            </div>
            <button type="button" data-action="heal" class="mh-heal" aria-label="${say('Curar salud','Heal health')}">
              ${icon('health')}<span>${say('Curar','Heal')}</span>
            </button>
          </div>
          <div class="mh-balance"><b>S/</b><span>0</span><em class="mh-zest" hidden aria-label="${say('Con energía','Energised')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.500 1L4 13.500h6.500L9 23l10.500-13.500H13z"/></svg><span></span></em><div class="mh-stars" hidden>${icon('star').repeat(5)}</div></div>
        </div>
      </div>
      <div class="mh-tools">
        ${button('pause', say('Pausa','Pause'))}
        ${button('camera', say('Cambiar cámara','Change camera'))}
      </div>
      <button type="button" class="mh-objective" data-action="mission" aria-label="${say('Misiones','Missions')}">
        ${icon('mission')}<span></span><i class="mh-way" hidden aria-hidden="true">${icon('way')}</i><b hidden></b>${icon('chevron')}
      </button>
      <button type="button" class="mh-ahora" data-action="ahora" hidden>${icon('ask')}<span></span></button>
      <div class="mh-combi" hidden aria-live="polite">
        <em class="mh-combi-code">R1</em>
        <div class="mh-combi-body">
          <strong class="mh-combi-stop"></strong>
          <small class="mh-combi-meta"></small>
        </div>
        <span class="mh-combi-badge" hidden></span>
      </div>
      <div class="mh-stick" aria-hidden="true">
        <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="m8 46-3 4 3 4m84 0 3-4-3-4"/>
          <path d="m46 92 4 3 4-3m-8-80 4-3 4 3m-8-5 4-3 4 3"/>
        </svg>
        <div class="mh-thumb"></div>
      </div>
      <div class="mh-actions">
        ${button('attack', say('Golpear','Attack'))}
        ${button('jump', say('Saltar','Jump'), say('Saltar','Jump'))}
        ${button('weapon', say('Cambiar equipo','Switch weapon'), say('Puños','Fists'))}
        <button type="button" data-action="reload" class="mh-key mh-reload" hidden aria-label="${say('Recargar arma','Reload weapon')}">
          ${icon('reload')}<span class="mh-ammo"><b>15</b><small>/60</small></span><i class="mh-reload-bar" aria-hidden="true"></i>
        </button>
        ${button('vehicle', say('Subir al vehículo','Enter vehicle'))}
        ${button('gas', say('Acelerar','Accelerate'), 'Gas')}
        ${button('brake', say('Frenar o mantener para retroceder','Brake or hold to reverse'), say('Freno','Brake'), '<em class="mh-rev-tag" aria-hidden="true">R</em>')}
        ${button('handbrake', say('Freno de mano','Handbrake'))}
        ${button('horn', say('Bocina','Horn'))}
        <button type="button" class="mh-use" data-action="use" hidden>${icon('use')}<span></span></button>
      </div>
      <div class="mh-reticle" hidden aria-hidden="true">
        <svg class="mh-ret-svg" viewBox="0 0 64 64" fill="none">
          <g class="mh-ret-arms">
            <path class="mh-ret-arm mh-ret-l" d="M21 25 15 32l6 7"/>
            <path class="mh-ret-arm mh-ret-r" d="M43 25 49 32l-6 7"/>
            <circle class="mh-ret-dot" cx="32" cy="32" r="2.1"/>
          </g>
          <circle class="mh-ret-ring" cx="32" cy="32" r="24" stroke-dasharray="151" stroke-dashoffset="151" style="display:none"/>
          <g class="mh-ret-hit" style="display:none">
            <path d="m17 17 8 8m22-8-8 8m-22 22 8-8m22 8-8-8"/>
          </g>
        </svg>
      </div>
      <div class="mh-lock" hidden aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none">
          <path d="M5 15V7a2 2 0 0 1 2-2h8m18 0h8a2 2 0 0 1 2 2v8m0 18v8a2 2 0 0 1-2 2h-8M15 43H7a2 2 0 0 1-2-2v-8"/>
        </svg>
        <span class="mh-lock-dist"></span>
      </div>
      <div class="mh-speed"><em class="mh-gear" hidden>R</em><strong>0</strong><span>km/h</span><div><i></i></div></div>
      <div class="mh-guide" hidden></div>
      <div class="mh-toast" role="status" aria-live="polite" hidden></div>
    </div>`;
};

export class MobileHud {
  get playLayer(){return this.ui.play;}
  readonly input: MobileInput;
  private root = document.createElement('div');
  private events = new AbortController();
  private controls: TouchInput;
  private desk: DeskView;
  private map: TouchMap;
  private toastTimer = 0;
  private healFlashTimer = 0;
  private ui: Record<string, HTMLElement> = {};
  private driving = false;
  private inside = false;
  private hp = -1;
  private zest = 0;
  private cash = NaN;
  private speed = NaN;
  private stars = -1;
  private reverseState: 'off' | 'ready' | 'active' = 'off';
  private weaponId = 'fists';
  private formatCash = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });

  constructor(host: HTMLElement, private opts: MobileHUDOptions) {
    const { signal } = this.events;
    this.root.className = 'mh-root';
    this.root.lang = opts.es ? 'es' : 'en';
    this.root.innerHTML = markup(opts.es);
    for (const cls of [
      'play', 'street', 'zone', 'health', 'heal', 'balance', 'stars', 'objective',
      'combi', 'vehicle', 'attack', 'weapon', 'reload', 'reticle', 'lock', 'brake', 'use', 'speed', 'guide', 'toast', 'ahora', 'way',
    ]) {
      this.ui[cls] = this.root.querySelector('.mh-' + cls)!;
    }
    for (const [key, selector] of Object.entries({
      time: 'time',
      gauge: '.mh-health i',
      hpNum: '.mh-hp-num',
      zest: '.mh-zest',
      zestText: '.mh-zest span',
      healLabel: '.mh-heal span',
      cash: '.mh-balance span',
      mission: '.mh-objective span',
      distance: '.mh-objective b',
      combiCode: '.mh-combi-code',
      combiStop: '.mh-combi-stop',
      combiMeta: '.mh-combi-meta',
      combiBadge: '.mh-combi-badge',
      brakeLabel: '.mh-brake span',
      handbrake: '.mh-handbrake',
      weaponLabel: '.mh-weapon span',
      ammoMag: '.mh-ammo b',
      ammoRes: '.mh-ammo small',
      reloadBar: '.mh-reload-bar',
      retArms: '.mh-ret-arms',
      retRing: '.mh-ret-ring',
      retHit: '.mh-ret-hit',
      lockDist: '.mh-lock-dist',
      prompt: '.mh-use span',
      ahoraLabel: '.mh-ahora span',
      gear: '.mh-gear',
      kmh: '.mh-speed strong',
      revs: '.mh-speed i',
    })) this.ui[key] = this.root.querySelector(selector)!;
    host.append(this.root);
    this.controls = new TouchInput(this.ui.play, key => {
      if (key === 'map') this.showMap(true);
      else if (key === 'mission' && this.inside) opts.onAction('vehicle');
      else opts.onAction(key);
    }, signal);
    this.desk = new DeskView(this.ui.play, opts.es, signal, () => this.controls.reset(), (x, y) => this.controls.look(x, y), on => this.controls.strike(on),
      () => this.notify(opts.es ? 'Mueve el mouse para mirar · clic golpea · Esc suelta el mouse' : 'Move the mouse to look · click to hit · Esc frees the mouse', 4200));
    this.input = this.controls.input;
    this.map = new TouchMap(this.root, opts, () => this.showMap(false), signal);
    keepClear(host, this.ui.play, signal);
    this.root.addEventListener('contextmenu', e => { if(!(e.target instanceof HTMLInputElement))e.preventDefault(); }, { signal });
    window.addEventListener('blur', () => this.reset(), { signal });
    window.addEventListener('pagehide', () => this.reset(), { signal });
    window.addEventListener('resize', () => this.reset(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); }, { signal });
  }

  district(p: { x: number; z: number }) { return this.map.district(p); }

  flashHeal() {
    this.ui.health.classList.remove('mh-healed');
    void this.ui.health.offsetWidth;
    this.ui.health.classList.add('mh-healed');
    clearTimeout(this.healFlashTimer);
    this.healFlashTimer = window.setTimeout(() => this.ui.health.classList.remove('mh-healed'), 700);
  }

  update(state: MobileHUDState) {
    const ui = this.ui, es = this.opts.es;
    if (state.driving !== this.driving || !!state.inside !== this.inside) {
      if (!!state.inside !== this.inside) {
        ui.objective.firstElementChild!.outerHTML = icon(state.inside ? 'exit' : 'mission');
        ui.objective.setAttribute('aria-label', state.inside ? (es ? 'Volver a la calle' : 'Back outside') : (es ? 'Misiones' : 'Missions'));
      }
      this.driving = state.driving;
      this.inside = !!state.inside;
      this.controls.setDriving(state.driving);
      ui.play.classList.toggle('mh-driving', state.driving);
      ui.play.classList.toggle('mh-inside', this.inside);
      ui.vehicle.innerHTML = icon(this.inside || state.driving ? 'exit' : 'vehicle');
      ui.vehicle.setAttribute('aria-label', this.inside ? (es ? 'Salir del edificio' : 'Leave building') : state.driving
        ? (es ? 'Bajar del vehículo' : 'Exit vehicle') : (es ? 'Subir al vehículo' : 'Enter vehicle'));
    }
    this.map.update(state);
    if (this.root.hidden || this.map.open) return;
    this.desk.tick();

    const hp = clamp(Math.round(state.hp > 1 ? state.hp : 100 * state.hp), 0, 100);
    if (hp !== this.hp) {
      if (this.hp >= 0 && hp > this.hp + 8) this.flashHeal();
      this.hp = hp;
      ui.health.setAttribute('aria-valuenow', String(hp));
      ui.gauge.style.transform = 'scaleX(' + hp * .01 + ')';
      setText(ui.hpNum, hp + '%');
      ui.health.classList.toggle('mh-low', hp <= 30);
    }

    // Energy from the last meal: how long it still lasts
    const zest=Math.ceil(state.energy??0);
    if(zest!==this.zest) {
      this.zest=zest;
      ui.zest.hidden=zest<=0;
      setText(ui.zestText,lasting(zest));
    }

    // On-demand heal button feedback
    const cd = Math.ceil(state.healCooldown ?? 0);
    const injured = hp < 100;
    const healReady = injured && cd <= 0;
    ui.heal.classList.toggle('mh-heal-ready', healReady);
    ui.heal.classList.toggle('mh-heal-urgent', healReady && hp <= 45);
    ui.heal.classList.toggle('mh-heal-cool', cd > 0);
    ui.heal.classList.toggle('mh-heal-full', !injured && cd <= 0);
    const healText = cd > 0 ? cd + 's' : (es ? 'Curar' : 'Heal');
    setText(ui.healLabel, healText);
    ui.heal.setAttribute('aria-label', cd > 0
      ? (es ? `Botiquín en ${cd} segundos` : `First aid ready in ${cd} seconds`)
      : injured
        ? (es ? 'Curar salud ahora' : 'Heal health now')
        : (es ? 'Salud completa' : 'Health full'));

    if (this.cash !== state.money) {
      this.cash = state.money;
      setText(ui.cash, this.formatCash.format(state.money));
    }
    const stars = clamp(Math.floor(state.wanted || 0), 0, 5);
    if (this.stars !== stars) {
      this.stars = stars;
      ui.stars.hidden = stars === 0;
      Array.from(ui.stars.children).forEach((s, i) => (s as SVGElement).style.display = i < stars ? '' : 'none');
      ui.stars.setAttribute('aria-label', (es ? 'Búsqueda ' : 'Wanted ') + stars);
    }

    if (this.driving) {
      const bike = !!state.motorbike;
      if (ui.handbrake.classList.contains('mh-lift') !== bike) {
        ui.handbrake.classList.toggle('mh-lift',bike);
        const label = bike ? (es?'Caballito':'Wheelie') : (es?'Freno de mano':'Handbrake');
        ui.handbrake.setAttribute('aria-label',label);
        ui.handbrake.innerHTML = bike ? '<span>'+label+'</span>' : icon('handbrake');
      }
      const speed = Math.round(state.speed * 3.6);
      const rev = state.reverseState ?? (state.speed < -.12 ? 'active' : Math.abs(state.speed) <= .45 ? 'ready' : 'off');
      if (speed !== this.speed || rev !== this.reverseState) {
        this.speed = speed;
        this.reverseState = rev;
        const reversing = rev === 'active' || speed < 0;
        ui.gear.hidden = !reversing;
        setText(ui.kmh, String(Math.abs(speed)));
        ui.revs.style.transform = 'scaleX(' + Math.min(1, Math.abs(speed) / (reversing ? 36 : 160)) + ')';
        ui.speed.classList.toggle('mh-reversing', reversing);
        ui.brake.classList.toggle('mh-rev-ready', rev === 'ready');
        ui.brake.classList.toggle('mh-reversing', reversing);
        setText(ui.brakeLabel, reversing
          ? (es ? 'Reversa' : 'Reverse')
          : rev === 'ready'
            ? (es ? 'Mantén' : 'Hold')
            : (es ? 'Freno' : 'Brake'));
      }
    } else if (this.reverseState !== 'off') {
      this.reverseState = 'off';
      ui.speed.classList.remove('mh-reversing');
      ui.brake.classList.remove('mh-rev-ready', 'mh-reversing');
      ui.gear.hidden = true;
    }

    // On-foot weapon switcher feedback
    if (!this.driving && state.weapon) {
      if (state.weapon.id !== this.weaponId) {
        this.weaponId = state.weapon.id;
        const sym = state.weapon.id === 'fists' ? 'attack' : state.weapon.id;
        ui.weapon.firstElementChild!.outerHTML = icon(sym);
        ui.attack.firstElementChild!.outerHTML = icon(sym);
      }
      const label = state.combat?.style === 'pistol'
        ? state.weapon.label
        : (state.weapon.ammo ? `${state.weapon.label} ${state.weapon.ammo}` : state.weapon.label);
      setText(ui.weaponLabel, label);
      ui.weapon.classList.toggle('mh-armed', state.weapon.id !== 'fists');
    }

    // Combat reticle, magazine/reserve reload button, target-lock bracket & hit feedback
    const combat = !this.driving && !this.inside ? state.combat : null;
    const showReload = !!combat && combat.style === 'pistol';
    if (ui.reload.hidden === !!showReload) ui.reload.hidden = !showReload;
    ui.play.classList.toggle('mh-has-reload', showReload);
    if (showReload && combat) {
      setText(ui.ammoMag, String(combat.mag));
      setText(ui.ammoRes, '/' + combat.reserve);
      ui.reload.classList.toggle('mh-reload-low', combat.advice === 'reload');
      ui.reload.classList.toggle('mh-reload-empty', combat.advice === 'none');
      ui.reload.classList.toggle('mh-reload-busy', combat.reloading);
      ui.reload.classList.toggle('mh-reload-full', !combat.reloading && combat.mag >= combat.magSize);
      ui.reloadBar.style.transform = `scaleX(${combat.reloading ? combat.reloadProgress : 0})`;
      const label = combat.reloading
        ? (es ? 'Recargando' : 'Reloading')
        : combat.advice === 'none'
          ? (es ? 'Sin munición' : 'No ammunition')
          : (es ? `Recargar · ${combat.mag} en el cargador, ${combat.reserve} de reserva` : `Reload · ${combat.mag} loaded, ${combat.reserve} in reserve`);
      if (ui.reload.getAttribute('aria-label') !== label) ui.reload.setAttribute('aria-label', label);
    }

    const hitOn = !!combat?.hitActive;
    ui.attack.classList.toggle('mh-hit-pulse', hitOn);
    ui.lock.classList.toggle('mh-lock-hit', hitOn);
    if (!hitOn && ui.reticle.dataset.hit) delete ui.reticle.dataset.hit;
    const showReticle = !!combat && (combat.reticle || hitOn);
    if (ui.reticle.hidden === !!showReticle) ui.reticle.hidden = !showReticle;
    if (showReticle && combat) {
      ui.retArms.style.display = combat.reticle ? '' : 'none';
      ui.reticle.style.setProperty('--ret-spread', `${Math.round(combat.spread * 11)}px`);
      ui.reticle.classList.toggle('mh-ret-foe', !!combat.lock?.hostile);
      ui.reticle.classList.toggle('mh-ret-target', !!combat.lock && !combat.lock.hostile);
      ui.reticle.classList.toggle('mh-ret-stun', combat.style === 'stun');
      ui.reticle.classList.toggle('mh-ret-low', combat.advice === 'reload' || combat.advice === 'none');
      ui.retRing.style.display = combat.reloading ? '' : 'none';
      if (combat.reloading) {
        ui.retRing.setAttribute('stroke-dashoffset', (151 * (1 - clamp(combat.reloadProgress, 0, 1))).toFixed(1));
      }
      ui.retHit.style.display = hitOn ? '' : 'none';
      if (hitOn) ui.reticle.dataset.hit = combat.hitKind;
    }

    const lock = combat?.lock ?? null;
    if (ui.lock.hidden === !!lock) ui.lock.hidden = !lock;
    if (lock) {
      ui.lock.style.left = (clamp(lock.x, .04, .96) * 100).toFixed(2) + '%';
      ui.lock.style.top = (clamp(lock.y, .06, .92) * 100).toFixed(2) + '%';
      ui.lock.classList.toggle('mh-lock-foe', lock.hostile);
      setText(ui.lockDist, Math.max(1, Math.round(lock.distance)) + ' m');
    }

    // Combi shift live HUD strip
    const combi = !this.inside ? state.combi : null;
    if (ui.combi.hidden === !!combi) ui.combi.hidden = !combi;
    ui.play.classList.toggle('mh-has-combi', !!combi);
    if (combi) {
      setText(ui.combiCode, combi.routeId);
      ui.combiCode.style.backgroundColor = combi.color;
      setText(ui.combiStop, `${combi.stopIndex + 1}/${combi.stopCount} · ${combi.stopName}`);
      setText(ui.combiMeta, es
        ? `${combi.aboard}/${combi.capacity} pasaj. · S/ ${combi.earnedFare}`
        : `${combi.aboard}/${combi.capacity} riders · S/ ${combi.earnedFare}`);
      const badge = combi.boarding
        ? (combi.atFinal
            ? (es ? 'Bajando…' : 'Drop-off…')
            : (es ? `Subiendo ${combi.boardedHere}/${combi.totalHere}` : `Boarding ${combi.boardedHere}/${combi.totalHere}`))
        : combi.inBay
          ? (es ? 'Detente aquí' : 'Stop here')
          : '';
      ui.combiBadge.hidden = !badge;
      ui.combi.classList.toggle('mh-combi-boarding', combi.boarding);
      if (badge) setText(ui.combiBadge, badge);
    }

    // Contextual guidance line
    const guide = !this.inside ? state.guide : null;
    ui.guide.hidden = !guide;
    if (guide) setText(ui.guide, guide);
    const teach = guide && state.teach || '';
    if (ui.play.dataset.teach !== teach) ui.play.dataset.teach = teach;
    const ahora = this.inside ? null : state.ahora;
    if (ui.ahora.hidden === !!ahora) { ui.ahora.hidden = !ahora; ui.play.classList.toggle('mh-has-ahora', !!ahora); }
    if (ahora) { setText(ui.ahoraLabel, ahora.label); ui.ahora.classList.toggle('mh-call', ahora.call); }

    const zone = state.zone || 'Miraflores';
    if (ui.street.dataset.full !== state.street) {
      ui.street.dataset.full = state.street;
      const street = state.street || zone;
      setText(ui.street, street);
      ui.street.classList.toggle('mh-long', street.length > 16);
    }
    if (!state.street) setText(ui.street, zone);
    setText(ui.zone, state.street && state.street !== zone ? zone : 'Lima');
    setText(ui.time, state.time || '');
    const objective = this.inside ? (es ? 'Volver a la calle' : 'Back outside') :
      state.objective || state.target?.name || (es ? 'Misiones' : 'Missions');
    setText(ui.mission, objective);
    const target = this.inside ? null : state.target;
    if (ui.distance.hidden === !!target) ui.distance.hidden = !target;
    if (target) setText(ui.distance, formatDistance(distance(state, target), es));
    const turn = target && state.bearing != null ? Math.round(state.bearing * 12) : null;
    if (ui.way.hidden === (turn !== null)) ui.way.hidden = turn === null;
    if (turn !== null) ui.way.style.transform = `rotate(${(turn / 12).toFixed(2)}rad)`;
    ui.vehicle.classList.toggle('mh-ready', !state.driving && !!state.canEnter);
    if (ui.use.hidden === !!state.use) ui.use.hidden = !state.use;
    if (state.use) setText(ui.prompt, state.use);
  }

  showMap(open: boolean) {
    if (this.map.open === open) return;
    if (open) this.desk.free();
    this.reset();
    this.ui.play.hidden = open;
    this.map.show(open);
    this.opts.onMap(open);
  }

  setVisible(show: boolean) {
    if (!show) {
      this.desk.free();
      this.reset();
      this.ui.toast.hidden = true;
      clearTimeout(this.toastTimer);
    }
    this.root.hidden = !show;
  }

  get canNotify() { return this.ui.toast.hidden && !this.root.hidden; }
  notify(message: string, durationMs = 2200) {
    const toast = this.ui.toast;
    clearTimeout(this.toastTimer);
    setText(toast, whole(message));
    toast.hidden = !message;
    // A message that had to wait for a free place (hud/places.ts) gets its whole time once it stands there, unless that takes too long.
    let patience = 30000;
    const end = () => {
      if (!('waits' in toast.dataset) || patience <= 0) { toast.hidden = true; return; }
      this.toastTimer = window.setTimeout(() => {
        patience -= 250;
        if ('waits' in toast.dataset) end();
        else this.toastTimer = window.setTimeout(() => { toast.hidden = true; }, durationMs);
      }, 250);
    };
    if (message) this.toastTimer = window.setTimeout(end, durationMs);
  }

  reset() {
    this.controls.reset();
    this.map.reset();
  }

  dispose() {
    this.events.abort();
    this.reset();
    clearTimeout(this.toastTimer);
    clearTimeout(this.healFlashTimer);
    this.map.dispose();
    this.root.remove();
  }
}
