// What fighters and officers shout. Voices come from the audio system when it has the context; text for the people close to the player goes to the subtitles. One mouth at a time per squad.
import { Rng } from '../core/rng'; import type { Actor, Ctx, Entity } from './types';
type L = [es: string, en: string];
export const LINES: Record<string, L[]> = {
  combat_huh: [['¿Quién anda ahí?', 'Who\'s there?'], ['¿Escuchaste eso?', 'Did you hear that?'], ['Espérate. Vi algo.', 'Hold on. I saw something.'], ['¿Hola? Salga, por favor.', 'Hello? Come out, please.']],
  combat_warn: [['Oiga, acá no puede estar.', 'Hey, you can\'t be here.'], ['Propiedad privada. Dese la vuelta.', 'Private property. Turn around.'], ['Última vez que se lo digo.', 'Last time I tell you.'], ['Señor, se me retira.', 'Sir, you need to leave.']],
  combat_spot: [['¡Ahí está!', 'There!'], ['¡Contacto, al frente!', 'Contact, up front!'], ['¡Lo tengo, lo tengo!', 'Got him, got him!'], ['¡Ese es! ¡Ese es!', 'That\'s the one! That\'s the one!']],
  combat_lost: [['¿Dónde se metió?', 'Where did he go?'], ['Lo perdí. ¿Alguien lo ve?', 'Lost him. Anyone see him?'], ['No puede estar lejos.', 'Can\'t be far.']],
  combat_reload: [['¡Recargo!', 'Reloading!'], ['¡Cúbreme, recargo!', 'Cover me, reloading!'], ['¡Cambio cargador!', 'Changing mags!']],
  combat_cover: [['¡A cubierto!', 'Take cover!'], ['¡Agáchate, agáchate!', 'Down, get down!'], ['¡Nos están dando!', 'We\'re taking fire!']],
  combat_flank: [['Voy por la izquierda.', 'Going left.'], ['Lo rodeo, aguanten.', 'I\'m going around, hold him.'], ['Dale por el otro lado.', 'Take the other side.']],
  combat_push: [['¡Avancen!', 'Move up!'], ['¡Ya, ya, ya!', 'Go, go, go!'], ['¡No lo dejen respirar!', 'Don\'t let him breathe!']],
  combat_suppress: [['¡Que no saque la cabeza!', 'Keep his head down!'], ['¡Dispara, dispara!', 'Shoot, shoot!']],
  combat_down: [['¡Le dieron! ¡Le dieron!', 'He\'s hit! He\'s hit!'], ['¡Hombre caído!', 'Man down!'], ['No, no, no… ¡Compadre!', 'No, no, no… Buddy!']],
  combat_retreat: [['¡Atrás! ¡Atrás!', 'Back! Back!'], ['Esto no me lo pagan.', 'They don\'t pay me for this.'], ['¡Vámonos de acá!', 'Let\'s get out of here!']],
  combat_surrender: [['¡Ya, ya! ¡Me rindo!', 'Okay, okay! I give up!'], ['¡No dispares, tengo familia!', 'Don\'t shoot, I\'ve got a family!'], ['¡Tranquilo! Ya solté todo.', 'Easy! I dropped everything.']],
  combat_taunt: [['¡Ven, pues!', 'Come on, then!'], ['¿Eso es todo?', 'Is that all?'], ['Te equivocaste de barrio.', 'Wrong neighbourhood.']],
  combat_fire: [['¡Fuego! ¡Quema, quema!', 'Fire! It burns!'], ['¡Agua, carajo, agua!', 'Water, damn it, water!']],
  combat_smoke: [['¡Humo! No veo nada.', 'Smoke! I can\'t see a thing.'], ['¡Cuidado con el humo!', 'Watch the smoke!']],
  combat_boss: [['Llamen al ingeniero Farallón.', 'Call Mr Farallón.'], ['El jefe no quiere testigos.', 'The boss wants no witnesses.']],
  police_stop: [['¡Alto, policía!', 'Stop, police!'], ['¡Quieto ahí!', 'Hold it right there!'], ['Buenas. Un momentito, por favor.', 'Good day. One moment, please.']],
  police_chase: [['¡No corras, va a ser peor!', 'Don\'t run, you\'ll make it worse!'], ['¡Se va por ahí!', 'He\'s going that way!'], ['¡Párate, oe!', 'Hey, stop!']],
  police_arrest: [['Las manos donde las vea.', 'Hands where I can see them.'], ['Queda detenido.', 'You are under arrest.']],
  police_gun: [['¡Suelta el arma! ¡Suéltala!', 'Drop the weapon! Drop it!'], ['¡Arma al suelo, ya!', 'Weapon on the ground, now!']],
  police_shots: [['¡Disparos! ¡Disparos!', 'Shots fired! Shots fired!'], ['¡Nos disparan, manden apoyo!', 'They\'re shooting at us, send support!']],
  police_radio: [['Central, sospechoso a la vista.', 'Dispatch, suspect in sight.'], ['Central, lo tenemos en Miraflores.', 'Dispatch, we have him in Miraflores.'], ['Necesito refuerzos, por favor.', 'I need backup, please.']],
  police_lost: [['Lo perdimos. Peinen la zona.', 'We lost him. Sweep the area.'], ['Negativo, no lo veo.', 'Negative, no visual.']],
  police_free: [['Circulen, por favor. No hay nada que ver.', 'Move along, please. Nothing to see.'], ['Todo en orden acá.', 'All in order here.']],
  police_cuff: [['Tiene derecho a guardar silencio. Se lo recomiendo.', 'You have the right to remain silent. I recommend it.'], ['Quietecito. Eso es.', 'Nice and still. There you go.']],
  medic_move: [['Permiso, permiso. Abran espacio.', 'Excuse us. Make some room.'], ['Un paso atrás, por favor.', 'One step back, please.']],
  medic_help: [['Tranquilo, ya estamos acá.', 'Easy, we\'re here now.'], ['¿Me escucha? Míreme.', 'Can you hear me? Look at me.'], ['Respire hondo. Conmigo.', 'Deep breath. With me.']],
  medic_lift: [['A la de tres. Uno, dos…', 'On three. One, two…'], ['Con cuidado con la cabeza.', 'Mind the head.']],
  medic_dead: [['Ya no hay nada que hacer.', 'There\'s nothing left to do.'], ['Hora de defunción… anota tú.', 'Time of death… you write it down.']],
  medic_none: [['¿Quién llamó? Acá no hay nadie herido.', 'Who called? Nobody is hurt here.'], ['Falsa alarma. Una más.', 'False alarm. One more.']],
  medic_hold: [['Hasta que no dejen de disparar, no bajamos.', 'We are not getting out until the shooting stops.']],
  fire_go: [['¡Agua! ¡Dale agua!', 'Water! Give me water!'], ['¡Estira la manguera!', 'Pull the hose!'], ['¡Atrás todos, atrás!', 'Everybody back, back!']],
  fire_out: [['Controlado. Enfría un rato más.', 'Under control. Cool it down a bit more.'], ['Ya está. Voluntarios y con hambre.', 'Done. Volunteers, and hungry.']],
  clerk_hello: [['Depósito municipal. ¿Placa?', 'Municipal depot. Plate number?'], ['Diga. Y no me llore, que ya lloró el anterior.', 'Yes? And no crying, the last one already did.']],
};
export class Barks { private rng = new Rng(0xba4c); private last = new Map<string, number>(); private mouth = new Map<string, number>(); private recent = new Map<string, number>(); constructor(private ctx: Ctx) { }
  /** p = chance; key = who shares the mouth (squad id) */
  say(a: Actor | Entity, context: string, key = 'solo', o: { p?: number; force?: boolean; gap?: number } = {}): boolean { const now = this.ctx.time.now; if (a.alive === false || (a as any).ragdoll || (o.p !== undefined && !this.rng.bool(o.p))) return false; if (!o.force) { if (now < (this.mouth.get(key) ?? 0) || now < (this.last.get(key + context) ?? 0)) return false; } const L = LINES[context]; const cam = this.ctx.view.pos, d = Math.hypot(a.pos[0] - cam[0], a.pos[1] - cam[1], a.pos[2] - cam[2]); this.mouth.set(key, now + 1.5); this.last.set(key + context, now + (o.gap ?? 7)); if (d > 70) return true;
    let dur = 0; const au = this.ctx.audio; if (au?.bark) dur = au.bark(context, a as Entity, { force: o.force }) || 0; if (!dur && L && d < 24) { let i = this.rng.int(0, L.length - 1); if (L.length > 1 && this.recent.get(context) === i) i = (i + 1) % L.length; this.recent.set(context, i); const n = 1 + L[i][0].length * .055; this.ctx.ui?.subtitle?.((a as any).title ?? (a.name && typeof a.name === 'string' ? a.name : this.label(a)), L[i][0], L[i][1], n); (a as any).speaking = Math.max((a as any).speaking ?? 0, .6); dur = n; } if (dur) this.mouth.set(key, now + dur + .35); return true; }
  private label(a: Entity) { const f = a.faction; return f === 'police' ? this.ctx.ui?.lang?.('Policía', 'Police') ?? 'Policía' : f === 'gang' ? this.ctx.ui?.lang?.('Seguridad', 'Security') ?? 'Seguridad' : (a as any).duty === 'rescue' ? (a as any).title ?? this.ctx.ui?.lang?.('Emergencias', 'Emergency crew') ?? 'Emergencias' : ''; }
}
