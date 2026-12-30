/** Everything that has a place of its own on the screen while somebody plays. tools/qa/layout.mjs fails for a thing that is
 * drawn there and not named here, and for any two of them that lie on each other. */
export const PLACES = [
  '.mh-radar', '.mh-location', '.mh-street', '.mh-health', '.mh-heal', '.mh-balance', '.mh-stars', '.mh-pause', '.mh-camera', '.mh-objective', '.mh-ahora', '.mh-combi',
  '.mh-stick', '.mh-attack', '.mh-jump', '.mh-weapon', '.mh-reload', '.mh-vehicle', '.mh-gas', '.mh-brake', '.mh-handbrake', '.mh-horn', '.mh-use', '.mh-speed', '.mh-keys',
  '.ph-ask', '.ph-bout>header', '.ph-bout>p', '.ph-steps', '.ph-fists', '.ph-bout>[data-key=leave]',
  '.ph-grill-head', '.ph-grill-pat', '.ph-grill-call', '.ph-grill-slots', '.ph-grill-keys',
  '.gig-tag', '.gig-pause', '.gig-who', '.gig-panel', '.sala-info>button',
];
/** Words that come and go, the most important first. They keep the place the stylesheet gives them while it is free and go to the nearest free one otherwise. */
export const NOTICES = ['.sala-info>.rs-count', '.ph-speech', '.sala-info>.rs-clock', '.mh-toast', '.sala-info>[role=status]', '.mh-guide'];
/** Whole sentences: they may become smaller, and on a very small screen these make room for them while they last, the least important first. */
const LONG: Record<string, string[]> = {
  '.ph-speech': ['.mh-ahora', '.mh-weapon', '.mh-speed', '.mh-combi', '.sala-info>button', '.mh-objective', '.mh-location', '.mh-street', '.ph-grill-head', '.mh-camera', '.mh-horn'],
  '.mh-toast': ['.mh-ahora', '.mh-combi', '.sala-info>button', '.mh-location', '.mh-street', '.mh-objective', '.mh-weapon', '.mh-speed', '.mh-camera', '.mh-horn'],
};

type Box = { left: number; top: number; right: number; bottom: number };
const GAP = 6;
const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const over = (a: Box, b: Box, gap: number) => Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) + gap;

const free = (b: Box, taken: Box[], gap: number) => taken.every(t => over(b, t, gap) <= 0);
const plain = (e: HTMLElement) => { e.style.maxWidth = e.style.width = e.style.boxSizing = ''; };
const narrow = (e: HTMLElement, width: number) => { e.style.boxSizing = 'border-box'; e.style.maxWidth = 'none'; e.style.width = width + 'px'; };

type Spot = { cost: number; width: number; x: number; y: number };
/** The nearest free place, narrower only when that is not enough. */
function find(e: HTMLElement, a: Box & { width: number; height: number }, room: Box, taken: Box[]): Spot | undefined {
  let best: Spot | undefined;
  const full = Math.min(a.width, room.right - room.left);
  for (const part of [1, .85, .7, .58, .47]) {
    const width = Math.round(full * part), loss = (1 - part) * 160;
    if (part < 1 && width < 150 || best && best.cost <= loss) break;
    if (width < a.width) narrow(e, width);
    const { height } = width < a.width ? e.getBoundingClientRect() : a;
    const xs = [a.left + (a.width - width) / 2, room.left, room.right - width, (room.left + room.right - width) / 2], ys = [a.top, a.bottom - height, room.top, room.bottom - height];
    for (const t of taken) { xs.push(t.right + GAP, t.left - GAP - width); ys.push(t.bottom + GAP, t.top - GAP - height); }
    for (const x of xs) if (x >= room.left - 1 && x + width <= room.right + 1) for (const y of ys) {
      if (y < room.top - 1 || y + height > room.bottom + 1) continue;
      const cost = loss + Math.abs(x + width / 2 - a.left - a.width / 2) + Math.abs(y + height / 2 - a.top - a.height / 2);
      if (best && cost >= best.cost) continue;
      if (free({ left: x, top: y, right: x + width, bottom: y + height }, taken, GAP - 1)) best = { cost, width, x, y };
    }
  }
  plain(e);
  return best;
}

/** Its height once it is as wide as that place. */
function tall(e: HTMLElement, a: Box & { width: number; height: number }, to: Spot) {
  if (to.width >= a.width) return a.height;
  narrow(e, to.width);
  const { height } = e.getBoundingClientRect();
  plain(e);
  return height;
}

/** Moves it there and gives the place it has then. */
function put(e: HTMLElement, a: Box & { width: number }, to: Spot): DOMRect {
  if (to.width < a.width) narrow(e, to.width);
  e.style.translate = '';
  const b = e.getBoundingClientRect();
  e.style.translate = `${Math.round(to.x - b.left)}px ${Math.round(to.y - b.top)}px`;
  return e.getBoundingClientRect();
}

/** Where a notice stands and with which words, until it closes. */
type Stand = { words: string; room: string; x: number; y: number; width: number; small?: string };
let stands = new WeakMap<Element, Stand>();
const edges = (r: Box) => [r.left, r.top, r.right, r.bottom].map(Math.round).join();
/** A race clock changes its words all the time and stays the same notice. */
const wordsOf = (name: string, e: Element) => name in LONG ? e.textContent ?? '' : '';
/** Puts it back exactly where it stood, whatever the stylesheet says about its place by now. */
function again(e: HTMLElement, s: Stand): Box {
  e.style.translate = '';
  if (s.small) e.dataset.small = s.small; else delete e.dataset.small;
  if (Math.abs(e.getBoundingClientRect().width - s.width) > 1) narrow(e, s.width);
  const b = e.getBoundingClientRect();
  if (Math.abs(b.left - s.x) > .5 || Math.abs(b.top - s.y) > .5) e.style.translate = `${s.x - b.left}px ${s.y - b.top}px`;
  return e.getBoundingClientRect();
}

/** Moves every notice off whatever stands in its place. Once it stands somewhere it stays there until it closes, unless a button or another notice comes up right there. */
export function arrange(room: Box, fresh = false) {
  if (fresh) stands = new WeakMap();
  const size = edges(room), known = (name: string, e: Element) => { const s = stands.get(e); return s && s.room === size && s.words === wordsOf(name, e) ? s : undefined; };
  // What made room for a sentence stays away as long as those words stand there.
  for (const name in LONG) {
    const e = document.querySelector<HTMLElement>(name);
    if (!e || !shown(e) || !known(name, e)) for (const y of document.querySelectorAll<HTMLElement>(`[data-yields="${name}"]`)) delete y.dataset.yields;
  }
  let taken: Box[] = [];
  const owner = new Map<Box, Element>();
  for (const p of PLACES) for (const e of document.querySelectorAll(p)) if (shown(e)) { const b = e.getBoundingClientRect(); taken.push(b); owner.set(b, e); }
  for (const name of NOTICES) {
    const e = document.querySelector<HTMLElement>(name);
    if (!e) continue;
    delete e.dataset.waits;
    if (!shown(e)) { stands.delete(e); plain(e); e.style.translate = ''; delete e.dataset.small; continue; }
    const before = known(name, e);
    if (before) {
      const b = again(e, before);
      // Places are rounded to whole pixels, so it may stand half a pixel further out than a new one could.
      if (b.left >= room.left - 2 && b.right <= room.right + 2 && b.top >= room.top - 2 && b.bottom <= room.bottom + 2) {
        const hit = taken.filter(t => over(b, t, 0) > 0);
        // Something less important that comes up behind words somebody is reading makes room for them, not the other way round.
        if (name in LONG && hit.every(t => LONG[name].some(y => owner.get(t)!.matches(y)))) {
          for (const t of hit) (owner.get(t) as HTMLElement).dataset.yields = name;
          taken = taken.filter(t => !hit.includes(t)); hit.length = 0;
        }
        if (!hit.length) { taken.push(b); owner.set(b, e); continue; }
      }
    }
    stands.delete(e);
    plain(e);
    e.style.translate = '';
    delete e.dataset.small;
    const stay = (b: Box & { width: number }) => stands.set(e, { words: wordsOf(name, e), room: size, x: b.left, y: b.top, width: b.width, small: e.dataset.small });
    let a = e.getBoundingClientRect();
    if (free(a, taken, 0) && a.left >= room.left - 1 && a.right <= room.right + 1) { taken.push(a); owner.set(a, e); stay(a); continue; }
    let best = find(e, a, room, taken);
    let least = taken, gone: Box[] = [];
    if (!best && name in LONG) {
      // Many words on a small screen: smaller letters over the whole width, then the less important things make room, then letters as small as those of the buttons.
      const all = taken;
      for (const [size, yields] of [['1', 0], ['1', 6], ['2', 99]] as const) {
        e.dataset.small = size;
        a = e.getBoundingClientRect();
        taken = all; gone = [];
        best = find(e, a, room, taken);
        for (const y of LONG[name].slice(0, yields)) {
          if (best) break;
          const b = taken.find(t => owner.get(t)?.matches(y));
          if (!b) continue;
          gone.push(b);
          taken = taken.filter(t => t !== b);
          best = find(e, a, room, taken);
        }
        if (best) break;
      }
      if (best) {
        // Only what really stands in its place goes.
        const at = { left: best.x, top: best.y, right: best.x + best.width, bottom: best.y + tall(e, a, best) };
        for (const b of gone) if (over(b, at, GAP - 1) > 0) (owner.get(b) as HTMLElement).dataset.yields = name; else taken.push(b);
      } else { least = taken; taken = all; }
    }
    if (!best && name in LONG) {
      // The countdown of a race stands in the middle: it moves aside if both have room then.
      const count = least.find(t => owner.get(t)?.matches(NOTICES[0]));
      if (count) {
        const c = owner.get(count) as HTMLElement, rest = least.filter(t => t !== count), here = find(e, a, room, rest);
        const words = here && put(e, a, here), aside = words && find(c, c.getBoundingClientRect(), room, [...rest, words]);
        if (aside) {
          const b = put(c, c.getBoundingClientRect(), aside);
          taken = [...rest, words, b]; owner.set(words, e); owner.set(b, c); stay(words);
          for (const g of gone) if ([words, b].some(t => over(g, t, GAP - 1) > 0)) (owner.get(g) as HTMLElement).dataset.yields = name; else taken.push(g);
          stands.set(c, { words: '', room: size, x: b.left, y: b.top, width: b.width });
          continue;
        }
        plain(e); e.style.translate = '';
      }
    }
    // No room anywhere: what matters less waits until there is.
    if (!best) { e.dataset.waits = ''; continue; }
    const b = put(e, a, best);
    taken.push(b); owner.set(b, e); stay(b);
  }
}

/** Keeps the notices in free places: looks again whenever something on the screen appears, goes or changes its size, before it is drawn. */
export function keepClear(view: HTMLElement, play: HTMLElement, signal: AbortSignal) {
  if (typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
  const room = document.createElement('div');
  room.className = 'mh-room';
  play.append(room);
  const seen = new WeakSet<Element>(), look = () => { if (play.isConnected) arrange(room.getBoundingClientRect()); };
  const sizes = new ResizeObserver(look), words = new MutationObserver(look);
  const watch = () => {
    for (const p of PLACES) for (const e of document.querySelectorAll(p)) if (!seen.has(e)) { seen.add(e); sizes.observe(e); }
    for (const n of NOTICES) for (const e of document.querySelectorAll(n)) if (!seen.has(e)) { seen.add(e); words.observe(e, { attributes: true, attributeFilter: ['hidden', 'class'], childList: true, characterData: true, subtree: true }); }
  };
  const layers = new MutationObserver(() => { watch(); look(); });
  layers.observe(view, { childList: true });
  layers.observe(document.body, { childList: true });
  layers.observe(play, { attributes: true, attributeFilter: ['hidden', 'class', 'data-ask', 'data-story', 'data-collection'] });
  sizes.observe(room);
  watch();
  signal.addEventListener('abort', () => { sizes.disconnect(); words.disconnect(); layers.disconnect(); });
}
