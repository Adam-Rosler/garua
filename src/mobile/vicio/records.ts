// Sanitized persistent best-result records for the 4 Lima minigames on phone.
import type { VicioGameId } from '../../game/vicio/venues';

export interface VicioRecord {
  best: number;
  medal: 0 | 1 | 2 | 3;
  wins: number;
  played: number;
}

export type VicioRecords = Partial<Record<VicioGameId, VicioRecord>>;

const IDS: VicioGameId[] = ['sapo', 'karaoke', 'fulbito', 'fronton'];

function safeInt(v: unknown, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.floor(v)) : 0;
}

export function readVicioRecords(raw: unknown): VicioRecords {
  const out: VicioRecords = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const src = raw as Record<string, any>;
  for (const id of IDS) {
    const r = src[id];
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
    const best = safeInt(r.best, 100000);
    const medal = Math.min(3, safeInt(r.medal, 3)) as 0 | 1 | 2 | 3;
    const wins = safeInt(r.wins, 10000);
    const played = Math.max(wins, safeInt(r.played, 10000));
    if (best || medal || wins || played) {
      out[id] = { best, medal, wins, played };
    }
  }
  return out;
}

export function updateVicioRecord(
  records: VicioRecords,
  id: VicioGameId,
  score: number,
  medal: number,
  won: boolean,
): VicioRecord {
  const cur: VicioRecord = records[id] ?? { best: 0, medal: 0, wins: 0, played: 0 };
  cur.played++;
  if (won) cur.wins++;
  if (score > cur.best) cur.best = Math.floor(score);
  if (medal > cur.medal) cur.medal = Math.min(3, Math.max(0, Math.floor(medal))) as 0 | 1 | 2 | 3;
  records[id] = cur;
  return cur;
}

const MEDAL_ES = ['', 'Bronce', 'Plata', 'Oro'];
const MEDAL_EN = ['', 'Bronze', 'Silver', 'Gold'];

export function formatVicioBest(id: VicioGameId, records: VicioRecords | undefined, es: boolean): string | null {
  const r = records?.[id];
  if (!r || !r.played) return null;
  const m = r.medal ? (es ? MEDAL_ES[r.medal] : MEDAL_EN[r.medal]) + ' · ' : '';
  if (id === 'sapo') return `${m}${r.best} pts`;
  if (id === 'karaoke') return `${m}${r.best}%`;
  return es ? `${m}${r.wins} ganadas` : `${m}${r.wins} won`;
}
