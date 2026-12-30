import type { Actor } from '../../../core/types';
import type { Human } from '../../../actors/human';
import type { Game } from '../../game';
import { box, lathe, put, rod } from '../../dressing';
import { el, hasDom, style } from '../../minis';
import { soles, T } from '../../util';
import { smooth } from '../../../core/math';

// Printed fare and stub. Only one on screen, on the same clock as the handoff.
const CSS = `
.hud > .mini:has(> .micro-boleto) { top:0; pointer-events:none; }
.micro-boleto { position:absolute; right:3.4rem; top:25rem; width:29rem; max-width:39vw;
  pointer-events:none; display:flex; color:#23262a; background:#fee699; text-shadow:none;
  text-align:left; font:750 1.54rem/1.08 var(--text, sans-serif); font-stretch:75%;
  box-shadow:0 .28rem .7rem #0004; border-left:.63rem solid var(--line); }
.micro-boleto .boleto-main { display:block; padding:1rem 1.1rem .92rem 1.5rem; flex:1; min-width:0; }
.micro-boleto small { display:block; letter-spacing:.06em; font-size:1.25rem; text-transform:uppercase; }
.micro-boleto strong { display:block; margin-top:.34rem; font-weight:850; font-size:1.9rem;
  overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.micro-boleto .boleto-stub { padding:.65rem 1.3rem; align-content:center; text-align:center;
  border-left:.17rem dashed #63472890; background:#fbc557; }
.micro-boleto b { display:block; margin-top:.08rem; font:900 2.7rem/1 var(--poster, sans-serif); font-stretch:62%; }
.hud.ph .micro-boleto { visibility:hidden; }
@media (max-height:540px) { .micro-boleto { top:26rem; max-width:31vw; } }
`;

export class Boletos {
  count = 0;
  private paper?: HTMLElement;
  private age = 0;
  constructor(private g: Game, private line: { id: string; color: string }) { }

  reset() { this.hide(); this.count = 0; }

  /** The number advances only when the aisle accepts that rider and reserves their seat. */
  issue(to: string, price: number) {
    const no = String(++this.count).padStart(4, '0');
    if (!hasDom()) return;
    style(CSS, 'micro-boleto-style');
    const lang = (es: string, en: string) => this.g.hud.t(T(es, en));
    const main = el('div', 'boleto-main', el('small', '', this.line.id + ' · ' + lang('Boleto', 'Ticket') + ' ' + no), el('strong', '', to));
    const stub = el('div', 'boleto-stub', el('small', '', lang('Pagado', 'Paid')), el('b', '', soles(price)));
    if (!this.paper) {
      this.paper = el('div', 'micro-boleto');
      this.paper.style.setProperty('--line', this.line.color);
      this.g.hud.mini('micro-boleto', this.paper);
    }
    this.paper.replaceChildren(main, stub);
    this.age = 0;
    this.tick(0);
  }

  tick(dt: number) {
    if (!this.paper) return;
    this.age += dt;
    if (this.age > 1.6) return this.hide();
    const k = smooth(0, .14, this.age) * (1 - smooth(1.32, 1.6, this.age));
    this.paper.style.opacity = String(k);
    if ((this.g.ctx.settings.user as any).motion !== false)
      this.paper.style.transform = 'translateY(' + ((1 - k) * -1.2) + 'rem) rotate(' + (1 - k * 2) + 'deg)';
  }

  hide() {
    if (this.paper?.isConnected) this.g.hud.mini(null, this.paper);
    this.paper = undefined;
  }
}

/** The ticket book rides in a zippered waist pouch. Its paper and brass
 * match the loose ticket and coin used in the handoff. Reused per scene. */
export function fareProp(g: Game, actor: Actor, kind: 'coin' | 'ticket' | 'pouch') {
  const gfx = g.ctx.gfx, id = 'micro/' + kind;
  if (!gfx?.scene?.registerModel || !gfx?.mats?.define || !actor.attach) return;
  let model = gfx.scene.model(id);
  if (!model) {
    const mat = (name: string, r: number, g: number, b: number, metal = false) =>
      gfx.mats.define({ name: 'micro/' + name, baseColor: [r, g, b, 1], roughness: metal ? .33 : .76, metalness: metal ? .9 : 0 });
    if (kind === 'coin') {
      const disk = (r: number, h: number, m: number) => lathe([[.0001, -h], [r, -h], [r, h], [.0001, h]], 20, m);
      model = gfx.scene.registerModel(id, [[disk(.016, .0017, mat('silver', .78, .8, .8, true)),
        disk(.010, .0019, mat('brass', .88, .54, .08, true))]], [14]);
    } else if (kind === 'pouch') {
      const leather = mat('leather', .12, .041, .025), trim = mat('trim', .034, .016, .013);
      const brass = mat('brass', .88, .54, .08, true), paper = mat('paper', .99, .74, .25);
      const bag = lathe([[.001, -.078], [.065, -.077], [.113, -.062], [.141, -.033],
        [.14, .04], [.121, .061], [.001, .061]], 24, leather, { squash: .345 });
      const zip = lathe([[.14, .027], [.143, .03], [.14, .035]], 24, trim, { squash: .355 });
      const book = [box(.039, .025, .009, paper), box(.038, .003, .0095, trim, [0, .015, 0])];
      model = gfx.scene.registerModel(id, [[bag, zip,
        box(.158, .025, .023, trim, [0, .025, -.044]),
        box(.057, .025, .007, leather, [0, -.012, .045]),
        box(.058, .003, .008, trim, [0, -.014, .046]),
        rod([0, -.014, .053], [0, -.014, .058], .008, brass),
        rod([-.074, .031, .044], [-.084, .007, .047], .004, brass),
        ...book.map(m => put(m, [.048, .063, .008], -.15, .08, -.14))]], [23]);
    } else {
      const paper = mat('paper', .99, .74, .25), ink = mat('ink', .035, .084, .15), red = mat('edge', .74, .07, .018);
      const strip = [box(.036, .001, .063, paper), box(.036, .0012, .006, red, [0, 0, .052])];
      for (let k = 0; k < 6; k++) strip.push(box(.0032, .0013, .001, ink, [k * .011 - .028, 0, -.026]));
      for (let k = 0; k < 3; k++) strip.push(box(.024 - .004 * k, .0013, k ? .0015 : .004, ink, [-.004 * k, 0, .026 - k * .012]));
      model = gfx.scene.registerModel(id, [[...strip.map(m => put(m, [0, .004, .038], -.08, -.39, .12))]], [20]);
    }
  }
  const h = actor as unknown as Human;
  return kind === 'pouch' ? h.attach(model, 'belt_front', [.02, -.014, .033]) : h.attach(model, 'grip_r');
}
