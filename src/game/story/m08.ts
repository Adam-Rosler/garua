// 8 · La gata del parque — ninety-four cats with lawyers, one with a memory card, and a photograph that is an address.
import { keepClear } from './stagecraft'; import { levelWalk } from './surface'; import type { MissionDef } from '../mission'; import type { Scr } from '../script'; import type { P3 } from '../types'; import { T, ahead, d2, d3, yawTo } from '../util'; import * as S from './sets'; import { grain, lightTable, type Pic } from '../minis';
const SHELTER: P3 = [-88.4, NaN, -91.6], WALLS: P3[] = [[-144.8, NaN, -27.7], [-141.2, NaN, 26.4], [-172.4, NaN, -1.2]];
/** an animal of our own that sits where it was put; the colony of the park goes on with its life */
function decoy(m: Scr, sp: string, p: P3, yaw: number, seed: number): { pos: any; remove(): void } { const A: any = m.ctx.actors; let a: any = null; try { a = A?.spawnAnimal?.(sp, { pos: p, yaw, seed }); if (a) { a.brain = 'game'; a.play?.({ clip: 'sit', loop: true }); } } catch (e) { console.warn('[m08]', e); } const h = { pos: a?.pos ?? p, remove() { if (a && !a.removed) A.remove(a); a = null; } }; m.f.defer(() => h.remove()); return h; }
const night = (c: CanvasRenderingContext2D, w: number, h: number, a = '#0b1214', b = '#05080a') => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.18, `rgba(${col},${a * .55})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
const slope = (c: CanvasRenderingContext2D, w: number, h: number, k: number) => { c.fillStyle = '#0d0f0d'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * (.42 + k * .1), 0); for (let i = 0; i <= 14; i++) c.lineTo(w * (.42 + k * .1 - i * .022 + Math.sin(i * 2.3 + k) * .012), h * (i / 14) * .72); c.lineTo(0, h * .74); c.fill(); };
/** water truck at night: silhouette, wet tank with a long highlight, lamps, mud */
const truck = (k: number, plate: string) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  night(c, w, h, '#11181a'); slope(c, w, h, k); c.filter = `blur(${w / 640}px)`; const x = w * (.34 + k * .05), y = h * .5, L = w * .42, H = h * .24; c.fillStyle = '#1c1a15'; c.fillRect(0, h * .72, w, h * .28); glow(c, x + L * 1.02, y + H * .8, w * .3, '255,226,160', .85); glow(c, x + L * 1.02, y + H * .8, w * .05, '255,250,230', 1); const g = c.createLinearGradient(0, y, 0, y + H); g.addColorStop(0, '#39403f'); g.addColorStop(.25, '#a9aea6'); g.addColorStop(.38, '#4b514e'); g.addColorStop(1, '#161a1a'); c.fillStyle = g; c.beginPath(); (c as any).roundRect(x, y, L * .74, H, H * .45); c.fill(); c.fillStyle = '#222a2b'; c.beginPath(); (c as any).roundRect(x + L * .77, y + H * .02, L * .23, H * .98, H * .12); c.fill(); c.fillStyle = 'rgba(180,196,190,.35)'; c.fillRect(x + L * .86, y + H * .14, L * .12, H * .3); c.fillStyle = '#080a0a'; for (const q of [.12, .27, .88]) { c.beginPath(); c.arc(x + L * q, y + H * 1.12, H * .24, 0, 7); c.fill(); } c.fillStyle = 'rgba(200,190,160,.16)'; c.fillRect(x + L * .9, y + H * 1.3, w * .4, h * .03); c.fillStyle = '#d9d2bd'; c.fillRect(x + L * .03, y + H * .86, L * .13, H * .14); c.fillStyle = '#1b1b1b'; c.font = `700 condensed ${H * .11}px "Garua Text",sans-serif`; c.fillText(plate, x + L * .04, y + H * .965); c.filter = 'none'; grain(c, w, h, .16, 3 + k); c.fillStyle = 'rgba(255,150,40,.85)'; c.font = `600 ${h * .032}px monospace`; c.fillText(`07-04  23:${12 + k * 9}`, w * .8, h * .95);
};
const hole = (c: CanvasRenderingContext2D, w: number, h: number) => { night(c, w, h, '#0e1516'); slope(c, w, h, 3); c.filter = `blur(${w / 700}px)`; glow(c, w * .36, h * .58, w * .3, '255,214,140', .55); c.fillStyle = '#020303'; c.beginPath(); c.moveTo(w * .28, h * .74); c.lineTo(w * .28, h * .5); c.quadraticCurveTo(w * .36, h * .38, w * .44, h * .5); c.lineTo(w * .44, h * .74); c.fill(); glow(c, w * .37, h * .66, w * .07, '255,232,180', .7); c.fillStyle = '#c98b12'; for (let i = 0; i < 4; i++) c.fillRect(w * (.3 + i * .034), h * .56, w * .008, h * .05); c.fillStyle = '#0a0b0b'; c.beginPath(); c.ellipse(w * .5, h * .62, w * .014, h * .036, 0, 0, 7); c.fill(); c.fillRect(w * .486, h * .64, w * .028, h * .12); c.filter = 'none'; grain(c, w, h, .17, 8); c.fillStyle = 'rgba(255,150,40,.85)'; c.font = `600 ${h * .032}px monospace`; c.fillText('08-04  23:41', w * .8, h * .95); };
/** flash portrait, too close and frightened; behind him a tower throws four beats of light */
const selfie = (c: CanvasRenderingContext2D, w: number, h: number) => {
  night(c, w, h, '#0a1013', '#070a0b'); c.fillStyle = '#0c1213'; c.fillRect(0, h * .7, w, h * .3); const tx = w * .82, ty = h * .3; c.fillStyle = '#1d2526'; c.beginPath(); c.moveTo(tx - w * .017, h * .72); c.lineTo(tx - w * .009, ty); c.lineTo(tx + w * .009, ty); c.lineTo(tx + w * .017, h * .72); c.fill(); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#2b3838' : '#141b1c'; c.fillRect(tx - w * (.011 + i * .0016), ty + (i + .6) * h * .085, w * (.022 + i * .0032), h * .045); } glow(c, tx, ty - h * .015, w * .16, '255,248,224', .95); [0, 1, 3].forEach((q, i) => { glow(c, tx - w * .15 + q * w * .035, ty - h * .16 + i * h * .004, w * .024, '255,246,216', .9); }); c.strokeStyle = 'rgba(255,246,216,.12)'; c.lineWidth = h * .02; c.beginPath(); c.moveTo(tx, ty - h * .015); c.lineTo(0, ty - h * .24); c.stroke();
  c.filter = `blur(${w / 480}px)`; const fx = w * .36, fy = h * .52; c.fillStyle = '#6e5a1c'; c.beginPath(); c.ellipse(fx, h * 1.12, w * .25, h * .34, 0, 0, 7); c.fill(); c.fillStyle = '#b98a68'; c.fillRect(fx - w * .05, h * .68, w * .1, h * .16); const g = c.createRadialGradient(fx - w * .02, fy - h * .06, w * .02, fx, fy, w * .17); g.addColorStop(0, '#f2cba8'); g.addColorStop(.6, '#c99773'); g.addColorStop(1, '#7c5640'); c.fillStyle = g; c.beginPath(); c.ellipse(fx, fy, w * .115, h * .245, 0, 0, 7); c.fill(); c.fillStyle = '#14100e'; c.beginPath(); c.ellipse(fx, fy - h * .19, w * .128, h * .125, 0, Math.PI, 0); c.fill(); for (let i = -4; i < 5; i++) { c.beginPath(); c.ellipse(fx + i * w * .026, fy - h * .19 + Math.abs(i) * h * .008, w * .02, h * .05, i * .16, 0, 7); c.fill(); } for (const s of [-1, 1]) { c.fillStyle = '#f7f2ea'; c.beginPath(); c.ellipse(fx + s * w * .042, fy - h * .035, w * .018, h * .021, 0, 0, 7); c.fill(); c.fillStyle = '#2a1710'; c.beginPath(); c.ellipse(fx + s * w * .042 + w * .003, fy - h * .034, w * .0095, h * .016, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(fx + s * w * .042 - w * .002, fy - h * .042, w * .0035, h * .005); c.strokeStyle = '#1a120e'; c.lineWidth = h * .009; c.beginPath(); c.moveTo(fx + s * w * .022, fy - h * .088 - (s > 0 ? h * .008 : 0)); c.quadraticCurveTo(fx + s * w * .044, fy - h * .108, fx + s * w * .066, fy - h * .08); c.stroke(); } c.strokeStyle = '#8a5a44'; c.lineWidth = h * .006; c.beginPath(); c.moveTo(fx + w * .004, fy - h * .01); c.quadraticCurveTo(fx + w * .014, fy + h * .055, fx - w * .006, fy + h * .06); c.stroke(); c.fillStyle = '#5d2c24'; c.beginPath(); c.ellipse(fx, fy + h * .125, w * .026, h * .014, .08, 0, 7); c.fill(); c.filter = 'none'; grain(c, w, h, .14, 21); c.fillStyle = 'rgba(255,150,40,.85)'; c.font = `600 ${h * .032}px monospace`; c.fillText('11-04  02:17', w * .8, h * .95);
};
const PICS: Pic[] = [{ paint: truck(0, 'C4F-913'), caption: T('Camión, 23:12', 'Truck, 23:12') }, { paint: truck(1, 'C4F-917'), caption: T('Otro camión, 23:21', 'Another truck, 23:21') }, { paint: hole, caption: T('Un hueco en el cerro, 23:41', 'A hole in the cliff, 23:41') }, { paint: truck(2, 'C4F-920'), caption: T('Camión, 23:30', 'Truck, 23:30') }, { paint: selfie, caption: T('Beto. Dos horas antes de hundirse', 'Beto. Hours before he went under'), at: [.8, .2], zoom: 2.9 }];
const pew = (m: Scr) => S.at(m.g, 'church', 'aisle_r2');
export const m08: MissionDef = {
  id: 'm08', n: 8, act: 2, title: T('La gata del parque', 'The Park Cat'), brief: T('Doce soles en un collar antipulgas', 'Twelve soles for a flea collar'), who: 'maca', giver: 'nena', at: () => [SHELTER[0] + 1.6, NaN, SHELTER[2] + 1.4], yaw: -2.3, need: ['m07'], when: [15, 18.6], whenText: T('la hora en que comen los gatos', 'the hour when the cats are fed'), reward: 0, respect: 5, start: T('Preguntar por una gata', 'Ask about a cat'),
  invite: { from: 'teo', text: T('Una pregunta. ¿Por qué un alérgico compra un collar antipulgas con cascabel? Piensa en gatos. En el parque Kennedy hay como cien.', 'One question. Why would a man with an allergy buy a flea collar with a bell? Think cats. There are about a hundred in Parque Kennedy.'), after: 100 },
  async dress(s) { const p = s.at(SHELTER, .8, 1.3); s.npc('nena', 'nena', p, .9); s.prop('cat_bowl', s.at(SHELTER, 1.4, .9), 0); },
  stages: [
    { id: 'nena', async run(m) {
      const p = m.at(SHELTER, .8, 1.3), n = m.npc('nena', 'nena', p, .9, { gaze: true });
      if (m.resumed) await m.place(m.at(p, .9, 2), .9 + Math.PI);
      else if (d2(m.pos, p) > 8) {
        // Keep a remote start out of the first frame. Walk the last two
        // metres from the same side of the shelter as a nearby arrival.
        const entry = m.at(p, yawTo(p, m.pos), 3.35);
        await m.place(entry, yawTo(entry, p), { fade: false });
      }
      m.weather('overcast', 25); m.music('calm', .5); g_hide(m); decoy(m, 'cat', m.at(SHELTER, 2.2, 1.2), .4, 61); decoy(m, 'cat', m.at(SHELTER, .1, 1.7), 2, 62); await m.converse('m08_nena', [n, m.me], { wide: true, before: async s => { const q = m.at(p, yawTo(p, m.pos), 1.35); await s.walkMe(q, yawTo(q, p), 3); } }); m.ctx.player!.give?.('anchovetas', 1); m.toast('La señora Nena te da una lata de anchovetas.', 'Señora Nena gives you a tin of anchovies.', { icon: 'food' });
    } },
    { id: 'buscar', async run(m) {
      const wall = m.at([-108, NaN, -22], .4, 0), sit: P3 = [wall[0], wall[1] + .02, wall[2]]; keepClear(m, sit);
      const g = m.g; if (m.resumed) await m.place(m.at(SHELTER, .9, 3), 3); m.music('calm', .55); g_hide(m); const L = g.dialog.ids('m08_search'); const kinds = ['cat', 'dog', 'cat']; let n = 0; const items = WALLS.map((w, i) => { const p = m.at(w, i, .6), d = decoy(m, kinds[i], p, i * 2, 70 + i * 3); return { id: 'cat' + i, pos: () => [d.pos[0], d.pos[1], d.pos[2]] as P3, label: T('Mirar el collar', 'Check the collar'), r: 1.9, icon: 'cat' }; });
      m.goal('Busca a la gata plomiza cerca de los refugios', 'Look for the grey cat near the shelters'); await m.collect(items, async (_id, s) => { await s.say(L[n]); n++; m.goal(`Busca a la gata plomiza (${n} de 3)`, `Look for the grey cat (${n} of 3)`); });
      g.milka.sit(sit, 2.4); m.sfx('bell_cart', sit, { gain: .8 }); await m.goTo(sit, { r: 6, by: 'foot', goal: T('Un cascabel que no suena. Ahí', 'A bell that does not ring. There'), icon: 'cat' }); const door = m.p('church'), A = S.at(g, 'church', 'nave1').p;
      await m.scene('m08_found', async s => {
        const eyes = () => { const q = g.milka.pos; return [q[0], q[1] + .19, q[2]]; };
        s.shot({ from: ahead(sit, 2.4, 1.1, .4, .25), to: ahead(sit, 2.4, .8, .3, .22),
          look: eyes, fov: 26, dur: 6, clear: false, aperture: .7, focus: eyes });
        const F = g.dialog.ids('m08_found'); await s.say(F[0]);
        m.side('runs', async k => { await g.milka.lead(k.f, [sit, ahead(sit, yawTo(sit, door), d2(sit, door) * .55), door, A], { wait: 999, speed: 5.2 }); });
        // Stay low on the church side. She runs towards the lens with
        // Maca behind her, clear of the passing feet by the shelter.
        const path = yawTo(sit, door);
        s.shot({ from: () => ahead(g.milka.pos, path, 3.6, -1.6, .48),
          to: () => ahead(g.milka.pos, path, 2.16, -1, .39), look: eyes,
          fov: 27, dur: 1.22, focus: eyes, aperture: 3.2, hand: .15 });
        await s.wait(1.2);
        // Land on Maca's reaction after the cat bolts.
        s.shot(s.cine.single(m.me, null, { close: true }));
        await s.say(F[1]);
      });
      await m.goTo(door, { r: 3.5, by: 'foot', goal: T('¡Se metió en la iglesia!', 'She ran into the church!'), icon: 'cat' });
    } },
    { id: 'iglesia', async run(m) {
      const g = m.g, door = m.p('church'); if (m.resumed) await m.place(door, m.yaw('church')); m.weather('overcast', m.resumed ? 5 : 30); m.music('sad', .25); const f0 = S.at(g, 'church', 'father'), o = S.at(g, 'church', 'organ'), fa = m.npc('anselmo', 'anselmo', f0.p, yawTo(f0.p, door), { gaze: true }); g.milka.sit(o.p, yawTo(o.p, f0.p)); m.sfx('organ_coral', o.p, { loop: true, gain: .5 }); m.f.defer(() => { (m.ctx.audio as any)?.stopId?.('organ_soft'); });
      await m.goTo(() => fa.pos, { r: 3.2, by: 'foot', h: 3, goal: T('Busca a Milka en la iglesia', 'Look for Milka in the church'), icon: 'church', route: false }); await m.converse('m08_father', [fa, m.me], { wide: true, before: async shot => {
        // Stop in the aisle facing Anselmo, even if the approach ended on
        // his exact coordinates. Both profiles need room in the master.
        const mark = m.at(fa.pos, yawTo(fa.pos, door), 1.72, .18);
        await shot.walkMe(mark, yawTo(mark, fa.pos), 2.8);
      } }); fa.gaze(null); void fa.goTo(levelWalk(m, f0.p, f0.yaw, [[0, -2.5], [0, 2.5], [-2.5, 0], [2.5, 0], [-1.4, 0], [1.4, 0]]));
      let bold = 0; m.goal('Acércate despacio (C para agacharte)', 'Go slowly (C to crouch)'); m.f.every(dt => { if (d2(m.pos, o.p) < 7 && Math.hypot(m.me.vel?.[0] ?? 0, m.me.vel?.[2] ?? 0) > 3) { bold += dt; if (bold > .5) { bold = -6; m.toast('Se le erizó el lomo. Más despacio.', 'Her back went up. Slower.', { icon: 'cat', kind: 'bad' }); } } else if (bold < 0) bold = Math.min(0, bold + dt); });
      await m.use(o.p, T('Acercarle una anchoveta', 'Offer her an anchovy'), { r: 1.9, hold: .8, icon: 'cat', enabled: () => bold >= 0 }); m.ctx.player!.inventory?.take?.('anchovetas', 1);
      await m.scene('m08_card', async s => { const p = o.p, y = yawTo(p, m.pos); s.crouch(); s.shot({ from: ahead(p, y + .9, 1.25, 0, .5), to: ahead(p, y + .6, .95, 0, .42), look: () => { const q = g.milka.pos; return [q[0], q[1] + .2, q[2]]; }, fov: 30, dur: 7, clear: false, aperture: .6 }); const L = g.dialog.ids('m08_card'); await s.say(L[0]); s.shot({ from: ahead(p, y - .7, 1.5, 0, .7), look: m.me, fov: 27, dur: 6, clear: false, aperture: .6, focus: m.me }); await s.say(L[1]); await s.wait(.3); await s.say(L[2]); }); g.flags.card = true;
    } },
    { id: 'fotos', async run(m) {
      const g = m.g, b = pew(m); if (m.resumed) await m.place(b.p, b.yaw); const q = m.at(b.p, b.yaw + Math.PI / 2, .85), teo = m.npc('teo', 'teo', q, yawTo(q, b.p), { gaze: true }); m.music('tension', .3); const L = g.dialog.ids('m08_photos'); await m.goTo(b.p, { r: 2.2, by: 'foot', goal: T('Mira las fotos con Teo', 'Look at the photos with Teo'), route: false });
      await m.scene('m08_photos', async s => { await s.walkMe(b.p, yawTo(b.p, q), 3); s.cine.cover([teo.a, m.me], { wideFirst: true }); await s.wait(.5); }); void (async () => { try { await m.say(L[0]); } catch { } })(); m.goal('Revisa las fotos. Hay una que no es como las otras', 'Go through the photos. One of them is not like the others'); let last = false;
      await lightTable(m, PICS, { good: i => i === 4, onLook: i => { if (i !== 4) m.toast('Placa, hora, llantas hundidas. Ya lo sabemos.', 'Plate, time, sunken tyres. We know that already.'); else if (!last) { last = true; m.talkOver(L[1]); } } }); m.goal(null); await m.until(() => !g.dialog.now, 'line'); await m.scene('m08_faro', async s => { s.cine.cover([m.me, teo.a], { wideFirst: false }); for (const id of L.slice(2)) await s.say(id); await s.wait(.6); }); g.flags.faro = true;
    } },
  ],
  after(g) { g.phone.meet('nena'); g.milka.hide(); g.phone.chat('nena_gatos', 700); },
};
function g_hide(m: Scr) { m.g.milka.hide(); }
void d3;
