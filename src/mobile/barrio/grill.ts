import * as T from 'three';
import { GOOD, GRILL, Grill, PLACES, type Input } from '../../game/live/sabor/grill';
import {
  BRASA_ASK, BRASA_ASK_VOICES, BRASA_MEH, BRASA_MEH_VOICES, BRASA_NO, BRASA_NO_VOICES,
  BRASA_OPEN, BRASA_SHUT, BRASA_WANT, BRASA_YES, BRASA_YES_VOICES,
  brasaMedal, brasaMedalBonus, brasaOrderResult, brasaOrderTime, brasaSkewerCall,
  type BrasaSay,
} from '../../game/live/sabor/brasaRules';
import type { Pose } from '../navigation';
import type { Ask, AskPanel } from './ask';
import type { Extra, Hold } from './actor';
import type { City, Script } from './scene';

type GrillAction = 'turn' | 'brush' | 'fan' | 'lift' | 'leave';
const keyMap: Record<string, GrillAction | 'left' | 'right'> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'turn', KeyJ: 'turn',
  KeyR: 'brush', KeyK: 'brush',
  ArrowUp: 'fan', KeyW: 'fan',
  Enter: 'lift', KeyE: 'lift',
  KeyQ: 'leave', Backspace: 'leave',
};

const medals = [['Sin medalla', 'No medal'], ['Bronce', 'Bronze'], ['Plata', 'Silver'], ['Oro', 'Gold']] as const;

/** Touch & keyboard grill rack overlay for Tía Pocha's anticucho cart.
 * Shares desktop Grill state & scoring rules directly from src/game/live/sabor/grill.ts. */
export class GrillPad implements AskPanel {
  private root = document.createElement('section');
  private slots: { btn: HTMLButtonElement; bars: HTMLElement[]; fills: HTMLElement[]; glaze: HTMLElement }[] = [];
  private buttons = {} as Record<GrillAction, HTMLButtonElement>;
  private orderEl = document.createElement('strong');
  private heatEl = document.createElement('span');
  private happyEl = document.createElement('b');
  private patFill = document.createElement('i');
  private callEl = document.createElement('p');
  private held = new Set<number | string>();
  private queued: Input = {};
  private selectSlot = -1;
  private selection = -1;
  private callTimer = 0;
  private closed = false;
  left = false;

  private readonly onKeyUp = (e: KeyboardEvent) => {
    const id = keyMap[e.code];
    if (id === 'fan') this.lift('key:' + e.code);
  };
  private readonly onBlur = () => this.release();

  constructor(private c: City, private ask: Ask) {
    const t = c.ui.say;
    const { root } = this;
    root.className = 'ph-grill';
    root.setAttribute('aria-label', t('Parrilla de anticuchos', 'Anticucho grill'));

    const el = (tag: string, cls: string, ...kids: (Node | string)[]) => {
      const e = document.createElement(tag);
      e.className = cls;
      e.append(...kids);
      return e;
    };

    const leaveBtn = this.makeBtn('leave', t('Salir', 'Leave'));
    this.orderEl.className = 'ph-grill-order';
    this.heatEl.className = 'ph-grill-heat';
    this.happyEl.className = 'ph-grill-happy';
    const header = el('header', 'ph-grill-head',
      el('div', 'ph-grill-meta', this.orderEl, this.happyEl),
      this.heatEl,
      leaveBtn,
    );

    const patBar = el('div', 'ph-grill-pat', this.patFill);
    this.callEl.className = 'ph-grill-call';
    this.callEl.setAttribute('role', 'status');

    const rack = el('div', 'ph-grill-slots');
    for (let n = 0; n < PLACES; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ph-grill-slot';
      btn.dataset.slot = String(n);
      btn.setAttribute('aria-label', t(`Palito ${n + 1}`, `Skewer ${n + 1}`));
      const bars: HTMLElement[] = [];
      const fills: HTMLElement[] = [];
      for (let k = 0; k < 2; k++) {
        const zone = el('u', '');
        zone.style.left = (GOOD[0] / 1.6 * 100).toFixed(1) + '%';
        zone.style.width = ((GOOD[1] - GOOD[0]) / 1.6 * 100).toFixed(1) + '%';
        const fill = el('i', '');
        const bar = el('div', 'ph-grill-bar', zone, fill);
        bars.push(bar);
        fills.push(fill);
      }
      const glaze = el('small', 'ph-grill-glaze', ' ');
      btn.append(...bars, glaze);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.selectSlot = n;
      });
      btn.addEventListener('click', e => {
        if (!e.detail) this.selectSlot = n;
      });
      rack.append(btn);
      this.slots.push({ btn, bars, fills, glaze });
    }

    const keys = el('div', 'ph-grill-keys',
      this.makeBtn('turn', t('Voltear', 'Turn')),
      this.makeBtn('brush', t('Untar', 'Brush')),
      this.makeBtn('fan', t('Avivar', 'Fan')),
      this.makeBtn('lift', t('Servir', 'Serve')),
    );

    ask.mount(this);
    root.append(header, patBar, this.callEl, rack, keys);
    c.ui.view.append(root);
    c.play.dataset.ask = 'grill';
    c.ui.view.dataset.ask = 'grill';
    if (typeof window !== 'undefined') {
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
    }
  }

  private makeBtn(id: GrillAction, label: string): HTMLButtonElement {
    const b = this.buttons[id] = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.key = id;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { b.setPointerCapture?.(e.pointerId); } catch { /* Lost pointer on rotation. */ }
      this.press(e.pointerId, id);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      b.addEventListener(ev, e => this.lift(e.pointerId));
    }
    b.addEventListener('click', e => {
      if (!e.detail) {
        if(id==='fan') this.queued.fan=true;
        else {this.press('click', id);this.lift('click');}
      }
    });
    return b;
  }

  private press(from: number | string, id: GrillAction) {
    if (id === 'leave') { this.left = true; return; }
    if (id === 'fan') {
      this.held.add(from);
      this.buttons.fan.dataset.down = '';
      return;
    }
    this.queued[id] = true;
    this.buttons[id].dataset.down = '';
  }

  private lift(from: number | string) {
    if (this.held.delete(from) && !this.held.size) {
      delete this.buttons.fan.dataset.down;
    }
    for (const k of ['turn', 'brush', 'lift'] as const) delete this.buttons[k].dataset.down;
  }

  key(code: string): boolean {
    const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code);
    if (digit) { this.selectSlot = Number(digit[1]) - 1; return true; }
    const mapped = keyMap[code];
    if (!mapped) return false;
    if (mapped === 'left' || mapped === 'right') {
      this.queued[mapped] = true;
      return true;
    }
    if(mapped==='leave')this.left=true;
    else if(mapped==='fan')this.press('key:' + code, mapped);
    else this.queued[mapped]=true;
    return true;
  }

  release() {
    this.held.clear();this.queued={};this.selectSlot=-1;
    for (const b of Object.values(this.buttons)) delete b.dataset.down;
  }

  hide(on: boolean) {
    this.root.hidden = on;
    if (on) this.release();
  }

  announce(text: string, tone: 'good' | 'ok' | 'burnt' | 'raw') {
    this.callEl.textContent = text;
    this.callEl.dataset.tone = tone;
    this.callTimer = 1.6;
  }

  read(grill: Grill, dt: number): Input {
    if (this.callTimer > 0) {
      this.callTimer = Math.max(0, this.callTimer - dt);
      if (this.callTimer === 0) {
        this.callEl.textContent = '';
        delete this.callEl.dataset.tone;
      }
    }
    if (this.selectSlot >= 0 && this.selectSlot < PLACES) {
      grill.sel = this.selectSlot;
      this.selectSlot = -1;
    }
    const out: Input = { ...this.queued, fan: this.held.size > 0 || !!this.queued.fan };
    this.queued = {};
    return out;
  }

  draw(grill: Grill, orderText: string, happyText: string, patience: number) {
    const t = this.c.ui.say;
    if(this.orderEl.textContent!==orderText)this.orderEl.textContent=orderText;
    if(this.happyEl.textContent!==happyText)this.happyEl.textContent=happyText;
    const heat = grill.heat > 1.2
      ? t('Brasa brava', 'Fierce coals')
      : grill.heat < .8
        ? t('Brasa dormida', 'Sleepy coals')
        : t('Brasa pareja', 'Even coals');
    if(this.heatEl.textContent!==heat)this.heatEl.textContent=heat;
    const width=Math.round(Math.max(0, Math.min(1, patience))*100)+'%';
    if(this.patFill.style.width!==width)this.patFill.style.width=width;

    let readyServe = false;
    for (let n = 0; n < PLACES; n++) {
      const s = grill.on[n];
      const slot = this.slots[n];
      const sel = n === grill.sel;
      if(this.selection<0||sel!==(n===this.selection)){
        if (sel) slot.btn.dataset.sel = '';
        else delete slot.btn.dataset.sel;
        slot.btn.setAttribute('aria-pressed', String(sel));
      }
      if (sel && s.on && s.side[0] >= GOOD[0] && s.side[1] >= GOOD[0] && s.side[0] <= GOOD[1] && s.side[1] <= GOOD[1]) {
        readyServe = true;
      }
      for (let k = 0; k < 2; k++) {
        const v = s.on ? s.side[k] : 0;
        const pct = Math.round(Math.min(1, v / 1.6) * 100);
        if(slot.fills[k].style.width!==pct+'%')slot.fills[k].style.width = pct + '%';
        const cls = 'ph-grill-bar'
          + (s.on && s.down === k ? ' ph-grill-dn' : '')
          + (v > GOOD[1] ? ' ph-grill-bad' : v >= GOOD[0] ? ' ph-grill-ok' : '');
        if(slot.bars[k].className!==cls)slot.bars[k].className=cls;
      }
      const glaze = !s.on ? '…' : s.glaze > .15 ? t('Ají', 'Glaze') : ' ';
      if(slot.glaze.textContent!==glaze)slot.glaze.textContent=glaze;
    }
    this.selection=grill.sel;
    if (readyServe!==('ready' in this.buttons.lift.dataset)) {
      if(readyServe)this.buttons.lift.dataset.ready='';
      else delete this.buttons.lift.dataset.ready;
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.left = true;
    this.release();
    if (typeof window !== 'undefined') {
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
    }
    this.root.remove();
    this.ask.unmount(this);
    delete this.c.play.dataset.ask;
    delete this.c.ui.view.dataset.ask;
  }
}

export interface GrillContext {
  c: City;
  ask: Ask;
  hand: Hold;
  at: Pose;
  vendor: Extra;
  loc: (x: number, z: number, yaw?: number) => Pose;
}

/** Play one evening of «Corazón a la brasa» at Tía Pocha's anticucho cart.
 * Uses desktop's Grill state machine and brasaRules scoring/payout/medal math directly. */
export function* runGrill(ctx: GrillContext): Script<{ happy: number; total: number; earned: number; tips: number; medal: number; left: boolean }> {
  const { c, ask, hand, at, vendor, loc } = ctx;
  const t = c.ui.say;
  const book = c.ui.profile.street;
  const chapter = Math.min(2, book.grill);
  const orders = BRASA_WANT[chapter];
  const total = orders.length;
  const savedPos = { ...c.player.pos };
  const savedWeapon = c.player.weapon;
  const savedVendor = { x: vendor.x, y: vendor.y, z: vendor.z, yaw: vendor.yaw };

  // Build 5 visible skewers across the anticucho cart grill rack using existing barrio prop
  const skewerRoot = new T.Group();
  skewerRoot.name = 'Parrilla palitos';
  skewerRoot.position.set(at.x, at.y + .012, at.z);
  skewerRoot.rotation.y = at.yaw;
  const skewers: T.Mesh[] = [];
  for (let n = 0; n < PLACES; n++) {
    const m = c.models.prop('skewer_done');
    const x=GRILL.x[0]+(GRILL.x[1]-GRILL.x[0])*(n+.5)/PLACES;
    m.position.set(x, GRILL.y, GRILL.z);
    m.rotation.set(0, Math.PI / 2, 0, 'YXZ');
    skewerRoot.add(m);
    skewers.push(m);
  }
  c.group.add(skewerRoot);

  // Move player behind the grill with the marinade brush, Tía Pocha steps beside the cart
  const cookPos = loc(-.2, -.86, 0);
  if (savedWeapon !== 'fists') c.player.gear('fists');
  c.player.reset(cookPos);
  vendor.stop();vendor.hold.take('right');
  c.player.gesture = 'clip:cook_stir';
  hand.put('right', 'brush');
  const sidePos = loc(-1.25, -.55, .8);
  vendor.x = sidePos.x; vendor.y = sidePos.y; vendor.z = sidePos.z; vendor.yaw = sidePos.yaw;
  vendor.look = c.player.pos;
  vendor.action = undefined;
  c.frame(at);

  let pad: GrillPad | undefined;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    pad?.close();
    pad = undefined;
    skewerRoot.removeFromParent();
    hand.take('right');
    c.player.gesture = undefined;
    c.player.reset(savedPos);
    vendor.hold.put('right','brush');
    if (savedWeapon !== 'fists') c.player.gear(savedWeapon);
    vendor.x = savedVendor.x; vendor.y = savedVendor.y; vendor.z = savedVendor.z; vendor.yaw = savedVendor.yaw;
    vendor.look = undefined;
    vendor.action = 'clip:cook_stir';
    c.frame();
  };


  const speakSay = function* (sayList: BrasaSay, prefix: string): Script {
    for (let i = 0; i < sayList.length; i++) {
      const [who, [es, en]] = sayList[i];
      c.talk.enqueue([{
        speaker: who === 'p' ? 'Tía Pocha' : 'Don Nico',
        text: t(es, en),
        barrio: `sabor_brasa_${prefix}_${i}`,
      }]);
      while (c.talk.speaking) yield;
    }
  };

  let happy = 0;
  let earned = 0;
  let tips = 0;
  let left = false;

  try {
    yield* speakSay(BRASA_OPEN[chapter], `open_${chapter}`);

    const grill = new Grill(1 + chapter * .12);
    pad = new GrillPad(c, ask);
    pad.announce(t('Dora ambos lados, unta ají y sirve','Brown both sides, brush and serve'),'ok');
    const spin = new Float32Array(PLACES);

    for (let i = 0; i < total; i++) {
      if (pad.left) { left = true; break; }
      const want = orders[i];
      const askIdx = (i + chapter) % BRASA_ASK.length;
      const voice = BRASA_ASK_VOICES[askIdx];
      c.talk.enqueue([{
        speaker: t('Cliente', 'Customer'),
        text: t(BRASA_ASK[askIdx][0], BRASA_ASK[askIdx][1]),
        barrio: `sabor_brasa_ask_${askIdx}_${voice}`,
      }]);

      const got: number[] = [];
      let patience = 1;
      const timeLimit = brasaOrderTime(want, chapter);
      let drawIn = 0,lastSelection=-1;

      while (got.length < want && patience > 0 && !pad.left) {
        const dt = yield;
        patience = Math.max(0, patience - dt / timeLimit);
        if (pad.left)break;
        const input=pad.read(grill,dt);
        if (input.turn) void c.ui.audio.play('punch_whoosh_1', .25, 1.5);
        if (input.brush) void c.ui.audio.play('land_concrete_1', .25, 1.6);
        const lifted = grill.tick(dt, input);
        if (lifted) {
          got.push(lifted.q);
          c.player.gesture = 'clip:give_item';
          void c.ui.audio.play('ui_checkpoint', .42, lifted.q > .8 ? 1.15 : .88);
          const call = brasaSkewerCall(lifted.q, Math.max(lifted.k.side[0], lifted.k.side[1]));
          pad.announce(
            call === 'good' ? t('¡En su punto!', 'Just right!')
              : call === 'ok' ? t('Pasa.', 'It’ll do.')
                : call === 'burnt' ? t('Quemado.', 'Burnt.')
                  : t('Crudo.', 'Raw.'),
            call,
          );
        } else {
          c.player.gesture = 'clip:cook_stir';
        }

        // Update 3D skewer meshes over the cart
        for (let n = 0; n < PLACES; n++) {
          const s = grill.on[n];
          const mesh = skewers[n];
          mesh.visible = s.on;
          if (!s.on) continue;
          const targetSpin = s.down ? Math.PI : 0;
          spin[n] += (targetSpin - spin[n]) * Math.min(1, dt * 12);
          const lift = Math.sin(Math.min(1, Math.abs(targetSpin - spin[n])) * Math.PI) * .05 + (n === grill.sel ? .02 : 0);
          mesh.position.y = GRILL.y + lift;
          mesh.rotation.set(0, Math.PI / 2, spin[n], 'YXZ');
        }

        drawIn-=dt;
        if(drawIn<=0||lifted||input.turn||input.brush||grill.sel!==lastSelection){
          drawIn = c.ui.profile.batterySaver ? .12 : .075;
          lastSelection=grill.sel;
          const orderText=t(`Palitos ${got.length}/${want}`,`Skewers ${got.length}/${want}`);
          const happyText=t(`Pedido ${i+1}/${total} · ${happy} felices`,`Order ${i+1}/${total} · ${happy} happy`);
          pad.draw(grill, orderText, happyText, patience);
        }
      }

      if (pad.left) { left = true; break; }

      const out = brasaOrderResult(want, got, patience);
      if (out.served) {
        const payAmt = Math.round(out.total);
        earned += payAmt;
        tips += out.tip;
        c.ui.profile.money += payAmt;
        c.save();
        void c.ui.audio.play('ui_cash_in_1', .62);
      }
      if (out.happy) happy++;

      if (out.reaction === 'yes') {
        const idx = i % BRASA_YES.length;
        c.talk.enqueue([{
          speaker: t('Cliente', 'Customer'),
          text: t(BRASA_YES[idx][0], BRASA_YES[idx][1]),
          barrio: `sabor_brasa_yes_${idx}_${BRASA_YES_VOICES[idx]}`,
        }]);
      } else if (out.reaction === 'meh') {
        const idx = i % BRASA_MEH.length;
        c.talk.enqueue([{
          speaker: t('Cliente', 'Customer'),
          text: t(BRASA_MEH[idx][0], BRASA_MEH[idx][1]),
          barrio: `sabor_brasa_meh_${idx}_${BRASA_MEH_VOICES[idx]}`,
        }]);
      } else {
        const v = BRASA_NO_VOICES[i % BRASA_NO_VOICES.length];
        c.talk.enqueue([{
          speaker: t('Cliente', 'Customer'),
          text: t(BRASA_NO[1][0], BRASA_NO[1][1]),
          barrio: `sabor_brasa_no_1_${v}`,
        }]);
      }
      let pause = 1.1;
      while (pause > 0 && !pad.left) pause -= yield;
    }

    pad.close();
    pad = undefined;
    if (left) {c.talk.clear();return { happy, total, earned, tips, medal: 0, left: true };}

    const rank = brasaMedal(happy, total);
    yield* speakSay(BRASA_SHUT[chapter][rank >= 2 ? 0 : 1], `${rank >= 2 ? 'good' : 'bad'}_${chapter}`);

    const bonus = brasaMedalBonus(book.grillMedal, rank);
    if (rank > book.grillMedal) book.grillMedal = rank;
    if (bonus > 0) {
      c.ui.profile.money += bonus;
      earned += bonus;
      void c.ui.audio.play('ui_cash_in_1', .82);
    }
    if (rank >= 2) {
      book.grill = Math.min(3, book.grill + 1);
      if (book.grill === 3) {
        for (const id of ['pocha', 'nico', 'flor']) book.loyal[id] = Math.max(book.loyal[id] ?? 0, 6);
      }
    }
    cleanup();
    c.save();
    c.notify(
      t(
        `${medals[rank][0]} · ${happy}/${total} contentos · + S/ ${Math.round(earned)}`,
        `${medals[rank][1]} · ${happy}/${total} happy · + S/ ${Math.round(earned)}`,
      ),
      4500,
    );
    return { happy, total, earned, tips, medal: rank, left: false };
  } finally {
    cleanup();
  }
}
