/** A short original vals in 3/4. Guitar, cajón, hands, HUD and scorer all read
 * the same score. A tick is a quaver. The last four bars turn back to Am. */
export const BEAT = .5;
export const BAR = 3 * BEAT;
export const TICK = BEAT / 2;
export const COUNT = 2 * BAR;
export const SET = 12 * BAR;
export const LOOP = 16 * BAR;
// A hair below zero rounds up to the full length, one bar past the last.
export const wrap = (t: number, length = LOOP) => { const r = t - length * Math.floor(t / length); return r < length ? r : 0; };

export type Voice = 'clap' | 'bass' | 'edge';
export type Part = 'palmas' | 'cajon';
export type Side = -1 | 1; // model x, right hand is negative
export type Stroke = { at: number; side: Side; voice: 'bass' | 'edge'; force: number };
export type Chord = { bass: number; strings: number[]; lead: number; reply: number; fret: number };

// Strings run from the D string up to the first string. The thumb answers
// the top line in the low octave, then two different rasgueados lift the bar.
export const changes: Chord[] = ([
  [45, 52,57,60,64, 69, 67, 1], [40, 50,56,59,64, 68, 64, 1],
  [43, 52,55,60,64, 67, 64, 3], [48, 52,57,60,64, 60, 64, 5],
  [41, 53,57,60,65, 69, 72, 5], [43, 50,55,59,65, 71, 67, 3],
  [48, 52,55,60,64, 67, 64, 3], [45, 52,55,61,64, 61, 64, 2],
  [38, 50,57,62,65, 65, 69, 1], [41, 53,57,60,65, 72, 69, 5],
  [40, 50,56,59,64, 68, 65, 4], [45, 52,57,60,64, 64, 60, 1],
  [38, 50,57,62,65, 62, 65, 1], [47, 51,57,59,66, 69, 66, 2],
  [40, 50,56,59,64, 64, 68, 4], [45, 52,57,60,64, 69, 71, 5],
]).map(([bass,d,g,b,e,lead,reply,fret]) => ({bass, strings:[d,g,b,e],lead,reply,fret}));

// Uppercase notes are the calls to the player. Lowercase answers and
// grace strokes belong to the percussionist alone.
const percussion = [
  'B.S.S.', 'B.SbS.', 'B.S.S.', 'B.S.Ss',
  'B.S..S', 'B.sBS.', 'B.S.S.', 'B.Sb.S',
  'B.SBS.', 'BsS..S', 'B.SbS.', 'B.S.SB',
  'B.S.S.', 'B.Sb.S', 'B.SBSs', 'B.b.Ss',
];
export const drums: Stroke[] = [];
const accents: Stroke[] = [];
for (let i = 0; i < percussion.length; i++) {
  let hand: Side = -1;
  for (let j = 0; j < 6; j++) {
    const key = percussion[i][j];
    if (key === '.') continue;
    const low = key.toLowerCase() === 'b', strong = key === key.toUpperCase();
    const hit: Stroke = {
      at: i * BAR + j * TICK, side: hand, voice: low ? 'bass' : 'edge',
      force: strong ? (j === 0 ? 1 : j === 2 ? .88 : .76) : .36,
    };
    drums.push(hit);
    if (strong) accents.push(hit);
    hand = hand === 1 ? -1 : 1;
  }
}

export type Grade = 'perfect' | 'early' | 'late' | 'wrong' | 'miss' | 'extra';
export type Note = { at: number; voice: Voice; side: Side; grade?: Grade };
export type Feedback = { grade: Grade; time: number; error: number };
export const WINDOW = .155;
const PERFECT = .075;

/** Play along using one key for handclaps, or mirror all accents on a
 * second cajón. A rising edge can claim only one note, even in the fills. */
export class Round {
  readonly notes: Note[];
  time = -COUNT;
  feedback?: Feedback;
  hit = 0;
  exact = 0;
  streak = 0;
  longest = 0;
  extras = 0;
  private first = 0;
  constructor(readonly part: Part) {
    this.notes = accents.filter(n => n.at < SET && (part === 'cajon' || n.voice === 'edge'))
      .map(n => ({ at:n.at, side:n.side, voice:part === 'cajon' ? n.voice : 'clap' }));
  }
  get over() { return this.time >= SET; }
  get next() { return this.notes[this.first]; }
  get percent() {
    return Math.max(0, Math.round((this.exact * 100 + (this.hit - this.exact) * 65 - this.extras * 40) / this.notes.length));
  }
  private judge(note: Note | undefined, grade: Grade, error = 0) {
    if (note) note.grade = grade;
    this.feedback = {grade, time:this.time, error};
    if (grade === 'perfect' || grade === 'early' || grade === 'late') {
      this.hit++;
      if (grade === 'perfect') this.exact++;
      this.longest = Math.max(this.longest, ++this.streak);
    } else {
      this.streak = 0;
      if (grade === 'extra') this.extras++;
    }
    while (this.next?.grade) this.first++;
  }
  /** Absolute seconds from the first downbeat, monotone even across loop
   * boundaries. Settles every expired target after a dropped frame. */
  advance(time: number) {
    if (time <= this.time) return;
    this.time = time;
    while (this.next && time - this.next.at > WINDOW)
      this.judge(this.next, 'miss', time - this.next.at);
  }
  play(voice: Voice) {
    if (this.over || this.time < (this.notes[0].at - WINDOW)) return;
    let note = this.next;
    // Adjacent quavers have overlapping windows. Use the closest onset.
    const after = this.notes[this.first+1];
    if (note && after && !after.grade && Math.abs(after.at - this.time) < Math.abs(note.at - this.time)) note = after;
    if (!note || Math.abs(this.time - note.at) > WINDOW) {
      this.judge(undefined, 'extra');
      return;
    }
    const error = this.time - note.at;
    this.judge(note, note.voice !== voice ? 'wrong' : Math.abs(error) <= PERFECT ? 'perfect' : error < 0 ? 'early' : 'late', error);
    return note;
  }
}
