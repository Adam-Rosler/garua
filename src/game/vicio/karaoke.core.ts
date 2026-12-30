// Pure deterministic rhythm engine for KARAOKE using GARÚA's own shipped radio songs.
// Exact BPM/bar/intro timings match public/audio/music.json and public/mobile/audio/radio/song_*.mp3.
import { clamp } from '../../core/math';
import type { Difficulty } from './venues';

export interface KaraokeLyric {
  t0: number;
  t1: number;
  es: string;
  en: string;
}

export interface KaraokeSong {
  id: 'vals_balcon' | 'combi_huayco' | 'vals_festejo';
  difficulty: Difficulty;
  title: string;
  artist: string;
  genre: { es: string; en: string };
  /** Path relative to public/ — already shipped for Causa FM mobile & desktop (0 extra bytes). */
  file: string;
  bpm: number;
  bpb: number;
  /** Seconds from track start where the karaoke round begins (short lead-in before vocals). */
  startAt: number;
  /** Seconds from track start where the karaoke round finishes cleanly on a bar boundary. */
  endAt: number;
  lanes: 3 | 4;
  targetPct: number;
  lyrics: KaraokeLyric[];
}

export interface KaraokeNote {
  id: number;
  /** Track time in seconds. */
  at: number;
  lane: number;
  grade: '' | 'perfect' | 'good' | 'miss';
}

export interface KaraokeFeedback {
  grade: 'perfect' | 'good' | 'miss' | 'extra';
  lane: number;
  at: number;
}

export const KARAOKE_SONGS: [KaraokeSong, KaraokeSong, KaraokeSong] = [
  {
    id: 'vals_balcon',
    difficulty: 0,
    title: 'Balcón sin Dueña',
    artist: 'Los Hermanos Quinta Baja',
    genre: { es: 'Vals criollo', en: 'Criollo waltz' },
    file: 'mobile/audio/radio/song_vals_balcon.mp3',
    bpm: 132,
    bpb: 3,
    startAt: 2.73,
    endAt: 57.27,
    lanes: 3,
    targetPct: 65,
    lyrics: [
      { t0: 5.45, t1: 10.91, es: 'En el balcón de madera cayó la garúa lenta', en: 'On the timber balcony the slow mist fell' },
      { t0: 10.91, t1: 16.36, es: 'Miraflores se despierta con olor a café y sal', en: 'Miraflores wakes to the scent of coffee and salt' },
      { t0: 16.36, t1: 21.82, es: 'Tu pañuelo en la baranda ya no espera la bajada', en: 'Your scarf on the railing waits no more by the cliff road' },
      { t0: 21.82, t1: 27.27, es: 'Solo queda mi guitarra conversando con el mar', en: 'Only my guitar stays talking with the sea' },
      { t0: 27.27, t1: 32.73, es: '¡Ay, balcón sin dueña, dime dónde vas!', en: 'Oh, balcony without its owner, tell me where you go!' },
      { t0: 32.73, t1: 38.18, es: 'Que la tarde limeña no te deja olvidar', en: 'For the Lima afternoon won’t let you forget' },
      { t0: 38.18, t1: 43.64, es: 'Brindo por tus pasos sobre el malecón', en: 'I toast your footsteps along the cliff walk' },
      { t0: 43.64, t1: 49.09, es: 'Mientras un vals antiguo nos aprieta el corazón', en: 'While an old waltz squeezes our hearts' },
      { t0: 49.09, t1: 57.27, es: '¡Que siga la guitarra hasta que aclare el farol!', en: 'Let the guitar play on till the streetlamp fades!' },
    ],
  },
  {
    id: 'combi_huayco',
    difficulty: 1,
    title: 'Huayco de Amor',
    artist: 'Grupo Neblina Roja',
    genre: { es: 'Chicha limeña', en: 'Lima chicha' },
    file: 'mobile/audio/radio/song_combi_huayco.mp3',
    bpm: 96,
    bpb: 4,
    startAt: 10.0,
    endAt: 67.5,
    lanes: 3,
    targetPct: 74,
    lyrics: [
      { t0: 15.0, t1: 20.0, es: 'Baja la combi por Angamos con la radio a todo dar', en: 'The combi rolls down Angamos with the radio turned up high' },
      { t0: 20.0, t1: 25.0, es: 'Me dejaste en el paradero sin siquiera saludar', en: 'You left me at the bus stop without even saying hi' },
      { t0: 25.0, t1: 30.0, es: 'Como un huayco en febrero se me vino tu querer', en: 'Like a February landslide your love came rushing in' },
      { t0: 30.0, t1: 35.0, es: 'Dime si vuelves esta noche o me pongo a padecer', en: 'Tell me if you’re back tonight or I’ll sing the blues again' },
      { t0: 35.0, t1: 40.0, es: '¡Suena la guitarra eléctrica, sabor a Lima en flor!', en: 'Electric guitar rings out, sweet Lima flavour!' },
      { t0: 40.0, t1: 45.0, es: 'Aunque el tráfico nos pare, nadie frena este amor', en: 'Even if traffic stops us, nobody brakes this love' },
      { t0: 45.0, t1: 50.0, es: '¡Baja, baja en la esquina, que ya empieza el vacilón!', en: 'Hop off at the corner, the party’s starting now!' },
      { t0: 50.0, t1: 55.0, es: 'Con tu risa de domingo se me alegra el corazón', en: 'With your Sunday laugh my whole heart lights up' },
      { t0: 55.0, t1: 60.0, es: '¡Huayco de amor, llévame hasta el mar!', en: 'Landslide of love, carry me to the sea!' },
      { t0: 60.0, t1: 67.5, es: '¡Que en la barra de Bonilla todos vamos a cantar!', en: 'At the bar on Bonilla we’re all going to sing!' },
    ],
  },
  {
    id: 'vals_festejo',
    difficulty: 2,
    title: 'Festejo del Espigón',
    artist: 'Cajón y Salitre',
    genre: { es: 'Festejo afroperuano', en: 'Afro-Peruvian festejo' },
    file: 'mobile/audio/radio/song_vals_festejo.mp3',
    bpm: 128,
    bpb: 4,
    startAt: 11.25,
    endAt: 69.375,
    lanes: 4,
    targetPct: 82,
    lyrics: [
      { t0: 15.0, t1: 18.75, es: '¡Suena el cajón en la arena cuando cae el sol!', en: 'The cajón rings on the sand as the sun goes down!' },
      { t0: 18.75, t1: 22.5, es: 'Bate las palmas, vecino, que llegó el sabor', en: 'Clap your hands, neighbour, the groove has arrived' },
      { t0: 22.5, t1: 26.25, es: 'Desde el espigón de la costa sube la marea', en: 'From the coastal jetty the tide rolls right in' },
      { t0: 26.25, t1: 30.0, es: 'Y la quijada repica para que nadie se crea', en: 'And the jawbone rattles so nobody stands still' },
      { t0: 30.0, t1: 33.75, es: '¡Mueve los hombros, cintura y talón!', en: 'Move those shoulders, hips and heels!' },
      { t0: 33.75, t1: 37.5, es: 'Que este festejo levanta hasta el malecón', en: 'This festejo lifts the whole cliffside!' },
      { t0: 37.5, t1: 41.25, es: 'Un golpe seco en el borde, dos en el corazón', en: 'One crisp tap on the rim, two deep in the heart' },
      { t0: 41.25, t1: 45.0, es: '¡Miraflores entero sigue nuestro son!', en: 'All of Miraflores is following our beat!' },
      { t0: 45.0, t1: 52.5, es: '¡Agua de coco, salitre y tambor — sube la voz!', en: 'Coconut water, sea spray and drum — raise your voice!' },
      { t0: 52.5, t1: 60.0, es: '¡Solo de cajón! ¡Marca el paso sin perder el compás!', en: 'Cajón solo! Hold the groove and never drop the beat!' },
      { t0: 60.0, t1: 69.375, es: '¡Hasta el amanecer en el espigón — ¡festejo y sabor!!', en: 'Till dawn out on the jetty — festejo and soul!!' },
    ],
  },
];

const WIN_PERFECT = 0.085;
const WIN_GOOD = 0.175;

function buildChart(song: KaraokeSong): KaraokeNote[] {
  const beat = 60 / song.bpm;
  const bar = beat * song.bpb;
  const notes: KaraokeNote[] = [];
  let id = 0;

  // Deterministic melodic phrasing patterns per bar that match the track's genre & meter
  const patterns: Record<KaraokeSong['id'], [number, number][][]> = {
    vals_balcon: [
      [[0, 0], [1, 1], [2, 2]],
      [[0, 1], [1.5, 2], [2, 1]],
      [[0, 2], [1, 1], [2, 0]],
      [[0, 0], [1, 2], [2, 1]],
    ],
    combi_huayco: [
      [[0, 0], [1, 1], [2, 2], [3, 1]],
      [[0, 1], [0.5, 2], [1.5, 1], [2.5, 0], [3.5, 1]],
      [[0, 2], [1, 1], [2, 0], [2.5, 1], [3, 2]],
      [[0, 0], [1, 0], [1.5, 1], [2, 2], [3, 1]],
    ],
    vals_festejo: [
      [[0, 0], [0.5, 1], [1.5, 2], [2, 3], [3, 2], [3.5, 1]],
      [[0, 3], [1, 2], [1.5, 1], [2, 0], [2.5, 1], [3, 2]],
      [[0, 0], [0.5, 2], [1, 1], [1.5, 3], [2.5, 2], [3, 0], [3.5, 1]],
      [[0, 1], [0.5, 2], [1, 3], [2, 2], [2.5, 1], [3, 0]],
    ],
  };

  const firstVocal = song.lyrics[0]?.t0 ?? (song.startAt + bar * 2);
  const pats = patterns[song.id];
  let barIndex = 0;
  for (let t = firstVocal; t < song.endAt - bar * 0.4; t += bar) {
    const pat = pats[barIndex % pats.length];
    // Brief breather every 8th bar for vocal phrasing
    const dense = barIndex % 8 === 7 ? pat.slice(0, 2) : pat;
    for (const [bOff, lane] of dense) {
      const at = t + bOff * beat;
      if (at >= firstVocal - 0.05 && at <= song.endAt - 0.5) {
        notes.push({ id: id++, at, lane: lane % song.lanes, grade: '' });
      }
    }
    barIndex++;
  }
  return notes;
}

export class KaraokeGame {
  readonly song: KaraokeSong;
  readonly notes: KaraokeNote[];
  /** Current track timestamp in seconds. */
  time: number;
  score = 0;
  combo = 0;
  maxCombo = 0;
  perfect = 0;
  good = 0;
  miss = 0;
  /** Crowd hype 0..1. */
  hype = 0.5;
  feedback: KaraokeFeedback | null = null;
  private cursor = 0;

  constructor(difficulty: Difficulty = 0) {
    this.song = KARAOKE_SONGS[difficulty];
    this.notes = buildChart(this.song);
    this.time = this.song.startAt;
  }

  get duration(): number { return this.song.endAt - this.song.startAt; }
  get elapsed(): number { return clamp(this.time - this.song.startAt, 0, this.duration); }
  get progress(): number { return clamp(this.elapsed / Math.max(1, this.duration), 0, 1); }
  get over(): boolean { return this.time >= this.song.endAt; }

  get judged(): number { return this.perfect + this.good + this.miss; }
  get percent(): number {
    if (!this.notes.length) return 0;
    const weighted = this.perfect * 1 + this.good * 0.65;
    return Math.round((weighted / this.notes.length) * 100);
  }
  get won(): boolean { return this.percent >= this.song.targetPct; }

  get medal(): number {
    const p = this.percent;
    if (p >= Math.min(94, this.song.targetPct + 16)) return 3;
    if (p >= Math.min(86, this.song.targetPct + 8)) return 2;
    if (p >= this.song.targetPct) return 1;
    return 0;
  }

  get currentLyric(): KaraokeLyric | null {
    for (const l of this.song.lyrics) {
      if (this.time >= l.t0 - 0.35 && this.time <= l.t1) return l;
    }
    return null;
  }

  get nextLyric(): KaraokeLyric | null {
    for (const l of this.song.lyrics) {
      if (l.t0 > this.time) return l;
    }
    return null;
  }

  /** Next unjudged note (used by bots and indicators). */
  get nextNote(): KaraokeNote | null {
    while (this.cursor < this.notes.length && this.notes[this.cursor].grade) this.cursor++;
    return this.notes[this.cursor] ?? null;
  }

  /** Advance clock and mark notes whose good window has elapsed as missed. */
  advance(trackTime: number): boolean {
    this.time = Math.max(this.time, trackTime);
    let missedNow = false;
    while (this.cursor < this.notes.length) {
      const n = this.notes[this.cursor];
      if (n.grade) { this.cursor++; continue; }
      if (this.time - n.at > WIN_GOOD) {
        n.grade = 'miss';
        this.miss++;
        this.combo = 0;
        this.hype = clamp(this.hype - 0.08, 0, 1);
        this.feedback = { grade: 'miss', lane: n.lane, at: this.time };
        this.cursor++;
        missedNow = true;
      } else {
        break;
      }
    }
    return missedNow;
  }

  /** Player hits a lane (0..lanes-1). Returns grade for SFX/VFX. */
  hit(lane: number): KaraokeFeedback['grade'] {
    if (this.over || lane < 0 || lane >= this.song.lanes) return 'extra';
    let best: KaraokeNote | null = null;
    let bestAbs = 1e9;
    for (let i = Math.max(0, this.cursor - 2); i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.grade) continue;
      if (n.at - this.time > WIN_GOOD) break;
      if (n.lane !== lane) continue;
      const d = Math.abs(n.at - this.time);
      if (d <= WIN_GOOD && d < bestAbs) {
        best = n;
        bestAbs = d;
      }
    }

    if (!best) {
      this.combo = 0;
      this.hype = clamp(this.hype - 0.04, 0, 1);
      this.feedback = { grade: 'extra', lane, at: this.time };
      return 'extra';
    }

    const grade: 'perfect' | 'good' = bestAbs <= WIN_PERFECT ? 'perfect' : 'good';
    best.grade = grade;
    if (grade === 'perfect') this.perfect++;
    else this.good++;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = 1 + Math.min(3, Math.floor(this.combo / 8));
    this.score += (grade === 'perfect' ? 120 : 75) * mult;
    this.hype = clamp(this.hype + (grade === 'perfect' ? 0.06 : 0.03), 0, 1);
    this.feedback = { grade, lane, at: this.time };
    return grade;
  }
}
