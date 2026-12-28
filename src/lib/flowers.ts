import type { Activity, Memory, VoiceMessage } from './types';

/** One talk, remembered as a flower. Nothing extra is stored: it is read from the calls, voice notes and kept lines the family already has. */
/** `ours`: the reader was part of it. The rest of the family's talks only show that they happened. */
export type Flower = { id: string; kind: 'call' | 'voice'; at: string; by: string; to: string; voice?: VoiceMessage; bud: boolean; ours: boolean; lines: Kept[]; art: string };

/** A line somebody kept from a call. `other` is the same line in the other person's language, if there were two. */
export type Kept = { who: string; text: string; other?: string };
const KEPT = /^([^\n]{1,60}?): “([^”]+)”(?:\n“([^”]+)”)?$/u;
/** How a kept line is written down as a memory. */
export const keepLine = (who: string, text: string, other: string) => { const cut = (s: string) => s.replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().slice(0, 215); return `${who}: “${cut(text)}”${cut(other) !== cut(text) ? `\n“${cut(other)}”` : ''}`; };
/** `mine`: is this in the reader's language? Then it is shown first. */
export function keptLine(caption: string | null, mine: (s: string) => boolean = () => true): Kept | null {
  const x = KEPT.exec(caption ?? '');
  if (!x) return null;
  return x[3] && !mine(x[2]) && mine(x[3]) ? { who: x[1], text: x[3], other: x[2] } : { who: x[1], text: x[2], ...(x[3] ? { other: x[3] } : null) };
}
const colour = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 3;
const HOUR = 3600e3;
/** Newest first. A line kept from a call belongs to the last call that ended before it was kept. */
export function flowersOf(talks: Activity[], voices: VoiceMessage[], me: string, nameOf: (id: string) => string, memories: Memory[] = [], mine?: (s: string) => boolean): Flower[] {
  const kept = memories.flatMap((m) => { const x = m.media_type === 'note' && keptLine(m.caption, mine); return x ? [{ at: Date.parse(m.created_at), ...x }] : []; });
  const calls = talks.filter((a) => a.type === 'call').sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const known = new Set(voices.map((v) => v.id));
  return [
    ...calls.map((a, i): Flower => {
      const from = Date.parse(a.created_at), next = i ? Date.parse(calls[i - 1].created_at) : Infinity;
      return { id: a.id, kind: 'call', at: a.created_at, by: nameOf(a.actor_id), to: a.detail, bud: false, ours: a.actor_id === me || a.detail === nameOf(me), art: `call-${colour(a.id)}`, lines: kept.filter((k) => k.at >= from && k.at < Math.min(next, from + 3 * HOUR)).reverse().map(({ at: _, ...line }) => line) };
    }),
    ...voices.map((v): Flower => { const bud = v.receiver_id === me && !v.heard_at; return { id: v.id, kind: 'voice', at: v.created_at, by: nameOf(v.sender_id), to: nameOf(v.receiver_id), voice: v, bud, ours: true, lines: [], art: bud ? 'bud' : `voice-${colour(v.id)}` }; }),
    // Notes between two other people, or older than the list of recordings: only that they happened.
    ...talks.filter((a) => a.type === 'voice_message' && !(a.reference_id && known.has(a.reference_id))).map((a): Flower => ({ id: a.id, kind: 'voice', at: a.created_at, by: nameOf(a.actor_id), to: a.detail, bud: false, ours: false, lines: [], art: `voice-${colour(a.id)}` })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Where the flowers that remember stand: clear of the path, the people and the placed things. Newest first. */
export const BEDS: [number, number][] = [[84, 75], [60, 60], [107, 88], [2, 78], [72, 60], [12, 89], [108, 58]];
