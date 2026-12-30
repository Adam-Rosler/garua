// Bilingual Peruvian Spanish (ES-PE) and English dialogue, choices, HUD cues,
// and Diario La Neblina copy for Bocina. All characters and brands are fictional adults.
import type { L } from '../../types';
import { T } from '../../util';
import { register, registerAll } from '../spoken';
import type { BocinaLine, BocinaOutcome, EscalationKind } from './types';

export const SPEAKERS = {
  ramiro: 'Ramiro',
  braulio: 'Braulio',
  witness: 'Vecina',
  witness2: 'Vecino',
} as const;

export const ACT_TITLE: L = T('En contra', 'Wrong Way');
export const ACT_DESC: L = T(
  'Un choque de egos a bocinazos en plena avenida miraflorina. Baja los humos, mira de lejos o métete antes de que alguien saque fierro.',
  'A horn-blaring ego clash right on a Miraflores avenue. Cool them down, step back and watch, or jump in before someone pulls a weapon.',
);
export const ACT_LABEL: L = T('Ver el pleito en la vía', 'Step into the traffic standoff');

export const GOALS = {
  watch: T('Observa el cruce en la avenida', 'Watch the standoff on the avenue'),
  decide: T('Calma la bronca, aléjate o interviene', 'Defuse the fight, back away, or intervene'),
  fight: T('Frena al conductor en contra', 'Stop the wrong-way driver'),
  disarmBlade: T('¡Sacó cuchilla! Neutralízalo o aléjate', 'He pulled a blade! Stop him or back off'),
  disarmGun: T('¡Armado! Cúbrete, neutralízalo o aléjate', 'Armed driver! Take cover, stop him, or back off'),
} as const;

export const CHOICE_PROMPT: L = T(
  'Están a punto de irse a las manos en medio de la pista.',
  'They are seconds from throwing hands in the middle of the road.',
);

export const CHOICE_OPTIONS = [
  { ...T('Calmarlos antes que llegue el patrullero', 'Cool them down before a patrol car rolls up'), mood: 'calm' as const },
  { ...T('Hacerte a un lado y mirar desde la vereda', 'Back away and watch from the sidewalk'), mood: 'warm' as const },
  { ...T('Meterte a frenar al que viene en contra', 'Step in against the wrong-way driver'), mood: 'tense' as const },
];

export const DEFUSE_FOLLOWUP_PROMPT: L = T(
  'Ramiro no cede. Una frase más define si retrocede o revienta.',
  'Ramiro is digging in. One more line decides whether he backs down or snaps.',
);

export const DEFUSE_FOLLOWUP_OPTIONS = [
  { ...T('«Ya pe, flaco, guarda el ego que nos cae papeleta a todos»', '“Come on, man, drop the ego or we all eat a ticket”'), mood: 'calm' as const },
  { ...T('«Si no retrocedes ahorita, te bajo a la mala»', '“Back up right now or I’ll drag you out myself”'), mood: 'tense' as const },
];

/** Opening argument lines between Braulio (right-way taxi) and Ramiro (wrong-way SUV). */
export const ARGUE_LINES: BocinaLine[] = [
  {
    who: 'braulio',
    mood: 'outraged',
    text: T(
      '¡Oe, causa, estás en contra! ¿Sacaste brevete en la feria?!',
      'Hey pal, wrong way! Did you win your license at a fair?!',
    ),
  },
  {
    who: 'ramiro',
    mood: 'furious',
    text: T(
      '¡Baja el volumen, oe! ¡Retrocede tú que estoy apurado!',
      'Lower your voice! You back up—I’m in a rush!',
    ),
  },
  {
    who: 'braulio',
    mood: 'angry',
    text: T(
      '¡Mira la flecha en la pista, pata! ¡Trancas toda la cuadra!',
      'Look at the arrow on the road! You’re blocking the whole block!',
    ),
  },
  {
    who: 'ramiro',
    mood: 'shouting',
    text: T(
      '¿A quién le gritas, oe? ¡Ahorita mismo arreglamos!',
      'Who are you yelling at?! We’ll settle this right now!',
    ),
  },
];

export const WITNESS_ARGUE: BocinaLine = {
  who: 'witness',
  mood: 'alarmed',
  text: T(
    '¡Uy, ya empezó el show! Otra vez uno en contra en esta avenida…',
    'Oh boy, here we go! Another wrong-way driver on this avenue…',
  ),
};

export const DEFUSE_LINES = {
  playerStart: {
    who: 'player' as const,
    mood: 'firm',
    text: T(
      '¡Tranqui los dos! Bajen dos cambios y retrocedan antes que caiga serenazgo.',
      'Easy, both of you! Take it down two notches and back out before patrol rolls up.',
    ),
  },
  ramiroPushback: {
    who: 'ramiro' as const,
    mood: 'annoyed',
    text: T(
      '¿Y tú quién eres, inspector de tránsito? ¡Este pata me cerró primero!',
      'And who are you, traffic control? This guy cut me off first!',
    ),
  },
  playerClose: {
    who: 'player' as const,
    mood: 'calm',
    text: T(
      'Ya pe, flaco, guarda el ego. Todos queremos llegar, nadie quiere comisaría hoy.',
      'Come on, man, drop the ego. Everybody wants to get home, nobody wants the station today.',
    ),
  },
  ramiroFold: {
    who: 'ramiro' as const,
    mood: 'annoyed',
    text: T(
      'Tss… puro figureti en esta cuadra. Ya, ya, ahí retrocedo, no hagan drama.',
      'Tch… whole block full of show-offs. Fine, fine, I’m backing out, quit the drama.',
    ),
  },
  braulioThanks: {
    who: 'braulio' as const,
    mood: 'warm',
    text: T(
      'Gracias, mano, me salvaste la tarde. Toma pa’ tu emoliente, en serio.',
      'Thanks, friend, you saved my afternoon. Take this for a hot drink, seriously.',
    ),
  },
  armedDefuseFail: {
    who: 'ramiro' as const,
    mood: 'outraged',
    text: T(
      '¡Oe, guarda eso! ¡Conmigo no te vengas a hacer el bravazo!',
      'Hey, put that away! Don’t you try acting tough with me!',
    ),
  },
};

export const INTERVENE_LINES = {
  playerChallenge: {
    who: 'player' as const,
    mood: 'firm',
    text: T(
      '¡Oe, respeta la vía! Estás en contra, sube a tu camioneta y retrocede.',
      'Hey, respect the lane! You’re going the wrong way—get back in your SUV and reverse.',
    ),
  },
  ramiroSnap: {
    who: 'ramiro' as const,
    mood: 'furious',
    text: T(
      '¡Tú no te metas, choche! ¡Si quieres bronca, aquí hay pa’ los dos!',
      'Stay out of it, pal! If you want a fight, there’s plenty for both of you!',
    ),
  },
};

export const BRAWL_LINES = {
  shove: {
    who: 'ramiro' as const,
    mood: 'furious',
    text: T(
      '¡Saca la mano de mi carro, oe! ¡A ver si eres tan gallito!',
      'Get your hands off my hood! Let’s see how tough you really are!',
    ),
  },
  braulioHit: {
    who: 'braulio' as const,
    mood: 'angry',
    text: T(
      '¡Qué te pasa, loco! ¡Defiéndete como gente, oe!',
      'What’s wrong with you, man! Fight like a decent person!',
    ),
  },
  witnessGasp: {
    who: 'witness' as const,
    mood: 'scared',
    text: T(
      '¡Se están dando duro en plena pista! ¡Llamen a serenazgo!',
      'They’re throwing hands right in the lane! Somebody call patrol!',
    ),
  },
};

export const ESCALATE_LINES: Record<Exclude<EscalationKind, 'none'>, { draw: BocinaLine; react: BocinaLine; witness: BocinaLine }> = {
  blade: {
    draw: {
      who: 'ramiro',
      mood: 'furious',
      text: T(
        '¿Ah, te crees bravazo? ¡Ahorita vas a respetar, espera un toque!',
        'Oh, think you’re tough?! You’re about to show some respect, hold on!',
      ),
    },
    react: {
      who: 'braulio',
      mood: 'scared',
      text: T(
        '¡Oe, está safado, sacó machete! ¡Atrás, atrás!',
        'Whoa, he lost it—he pulled a blade! Back up, back up!',
      ),
    },
    witness: {
      who: 'witness',
      mood: 'panicked',
      text: T(
        '¡Tiene arma blanca! ¡Salgan de ahí!',
        'He’s got a blade! Get out of there!',
      ),
    },
  },
  handgun: {
    draw: {
      who: 'ramiro',
      mood: 'furious',
      text: T(
        '¡Nadie se mueva, carajo! ¡Todo el mundo atrás que no estoy jugando!',
        'Nobody move, dammit! Everybody back off, I’m not playing around!',
      ),
    },
    react: {
      who: 'braulio',
      mood: 'panicked',
      text: T(
        '¡Tiene pistola! ¡Al piso, oe, está loco!',
        'He’s got a gun! Get down, he’s crazy!',
      ),
    },
    witness: {
      who: 'witness',
      mood: 'panicked',
      text: T(
        '¡Disparó! ¡Corran, llamen a la policía!',
        'He fired! Run, call the police!',
      ),
    },
  },
};

export const RESOLVE_LINES = {
  ramiroSurrender: {
    who: 'ramiro' as const,
    mood: 'scared',
    text: T(
      '¡Ya, ya, suelta! ¡Me rindo, causa! ¡No pegues más!',
      'Alright, alright, stop! I give up, man! Don’t hit me anymore!',
    ),
  },
  braulioGrateful: {
    who: 'braulio' as const,
    mood: 'warm',
    text: T(
      '¡Bien ahí, mano! Qué palta con este tipo. Toma por dar la cara.',
      'Nice work, friend! What a mess with this guy. Take this for stepping up.',
    ),
  },
  braulioShaken: {
    who: 'braulio' as const,
    mood: 'nervous',
    text: T(
      'Qué locura, oe… mejor me quito antes que se arme más roche.',
      'Pure madness, man… I’m clearing out before this gets any worse.',
    ),
  },
  ramiroFlee: {
    who: 'ramiro' as const,
    mood: 'nervous',
    text: T(
      '¡Ya viene la sirena! ¡Chau, ahí se quedan con su tráfico!',
      'Sirens coming! Later, enjoy your traffic jam!',
    ),
  },
};

export const OUTCOME_SUMMARIES: Record<BocinaOutcome, L> = {
  defused: T(
    'Bajaste la tensión sin un solo golpe. La vía quedó libre.',
    'You talked them down without a single punch thrown. The lane is clear.',
  ),
  stopped_aggressor: T(
    'Frenaste al conductor en contra y dejaste la cuadra en paz.',
    'You stopped the wrong-way driver and restored order on the block.',
  ),
  backed_away: T(
    'Te mantuviste al margen. La cuadra quedó en boca de todos.',
    'You stayed clear of the mess. The whole block is talking about it.',
  ),
  chaotic: T(
    'La bronca se desbordó y la policía tomó nota en la zona.',
    'The street fight spiraled out of control and police took notice.',
  ),
};

export function newsCopy(kind: 'defused' | 'brawl' | 'armed' | 'chaos', street: string): { title: L; body: L } {
  const st = street || 'Miraflores';
  switch (kind) {
    case 'defused':
      return {
        title: T(`Milagro en ${st}: discusión de tráfico termina sin golpes`, `Miracle on ${st}: traffic standoff ends without punches`),
        body: T(
          `Dos conductores quedaron frente a frente en ${st} tras una maniobra en contra. Cuando los vecinos ya sacaban el celular, alguien medió con calma y logró que retrocedieran. «No se veía algo así desde el 98», declaró un testigo.`,
          `Two drivers locked bumpers on ${st} after a wrong-way shortcut. Just as onlookers pulled out their phones, a passerby talked both down and got the lane moving. “Haven’t seen that since ’98,” said one witness.`,
        ),
      };
    case 'armed':
      return {
        title: T(`Tensión armada tras pleito vial en ${st}`, `Armed escalation after road-rage clash on ${st}`),
        body: T(
          `Un altercado por invadir el carril en contra en ${st} escaló de los bocinazos a los golpes y a una amenaza armada en plena pista. Vecinos alertaron a las autoridades mientras el tránsito quedaba detenido varias cuadras.`,
          `An argument over driving the wrong way on ${st} escalated from blaring horns to a fistfight and a drawn weapon in the lane. Residents alerted authorities while traffic backed up for blocks.`,
        ),
      };
    case 'chaos':
      return {
        title: T(`Gresca vehicular paraliza ${st} y moviliza patrulleros`, `Street brawl halts ${st} and draws patrol cars`),
        body: T(
          `Lo que empezó como un cruce en contra en ${st} terminó en tumulto general y reporte policial. Varios transeúntes se resguardaron en bodegas cercanas mientras sonaban las sirenas.`,
          `What began as a wrong-way standoff on ${st} turned into a full street melee and police callout. Pedestrians ducked into nearby corner shops as sirens closed in.`,
        ),
      };
    default:
      return {
        title: T(`En contra y a los puños en ${st}`, `Wrong way and throwing hands on ${st}`),
        body: T(
          `Dos vehículos quedaron nariz con nariz en ${st} y sus conductores bajaron a resolver el reglamento a empujones. El tráfico tardó veinte minutos en moverse; los comentarios de la cuadra durarán una semana.`,
          `Two cars ended up bumper to bumper on ${st} and their drivers stepped out to settle the traffic code by hand. Traffic took twenty minutes to clear; sidewalk commentary will last all week.`,
        ),
      };
  }
}

// Every spoken line gets a recording. What the player says exists in both voices.
const say = (id: string, l: BocinaLine) => l.who === 'player' ? registerAll('bocina_' + id, ['maca', 'teo'], l.mood, l.text) : register('bocina_' + id, l.who, l.mood, l.text);
const snake = (k: string) => k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
ARGUE_LINES.forEach((l, i) => say('argue_' + i, l));
say('argue_witness', WITNESS_ARGUE);
for (const [group, L] of Object.entries({ defuse: DEFUSE_LINES, intervene: INTERVENE_LINES, brawl: BRAWL_LINES, resolve: RESOLVE_LINES }))
  for (const [k, l] of Object.entries(L)) say(group + '_' + snake(k), l as BocinaLine);
for (const [kind, E] of Object.entries(ESCALATE_LINES)) for (const k of ['draw', 'react'] as const) say(kind + '_' + k, E[k]); // the encounter never lets the witness speak here
