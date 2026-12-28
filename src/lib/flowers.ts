import type { Activity, Memory, VoiceMessage } from './types';

/** One talk, remembered as a flower. Nothing extra is stored: it is read from the calls, voice notes and kept lines the family already has. */
export type Flower = { id: string; kind: 'call' | 'voice'; at: string; by: string; to: string; voice?: VoiceMessage; bud: boolean; lines: { who: string; text: string }[]; art: string };

const KEPT = /^(.{1,60}?): “(.+)”$/su;
const colour = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 3;
const HOUR = 3600e3;
/** Newest first. A line kept from a call belongs to the last call that ended before it was kept. */
export function flowersOf(talks: Activity[], voices: VoiceMessage[], me: string, nameOf: (id: string) => string, memories: Memory[] = []): Flower[] {
  const kept = memories.flatMap((m) => { const x = m.media_type === 'note' && KEPT.exec(m.caption ?? ''); return x ? [{ at: Date.parse(m.created_at), who: x[1], text: x[2] }] : []; });
  const calls = talks.filter((a) => a.type === 'call').sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const known = new Set(voices.map((v) => v.id));
  return [
    ...calls.map((a, i): Flower => {
      const from = Date.parse(a.created_at), next = i ? Date.parse(calls[i - 1].created_at) : Infinity;
      return { id: a.id, kind: 'call', at: a.created_at, by: nameOf(a.actor_id), to: a.detail, bud: false, art: `call-${colour(a.id)}`, lines: kept.filter((k) => k.at >= from && k.at < Math.min(next, from + 3 * HOUR)).reverse().map(({ who, text }) => ({ who, text })) };
    }),
    ...voices.map((v): Flower => { const bud = v.receiver_id === me && !v.heard_at; return { id: v.id, kind: 'voice', at: v.created_at, by: nameOf(v.sender_id), to: nameOf(v.receiver_id), voice: v, bud, lines: [], art: bud ? 'bud' : `voice-${colour(v.id)}` }; }),
    // Notes between two other people, or older than the list of recordings: only that they happened.
    ...talks.filter((a) => a.type === 'voice_message' && !(a.reference_id && known.has(a.reference_id))).map((a): Flower => ({ id: a.id, kind: 'voice', at: a.created_at, by: nameOf(a.actor_id), to: a.detail, bud: false, lines: [], art: `voice-${colour(a.id)}` })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Where the flowers that remember stand: clear of the path, the people and the placed things. Newest first. */
export const BEDS: [number, number][] = [[84, 75], [60, 60], [107, 88], [2, 78], [72, 60], [12, 89], [108, 58]];
