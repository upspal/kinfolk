// Writes the app's text in English letters ("Hinglish") for every language, with Sarvam's hosted models.
// A model may quietly swap a word, so each line is compared by sound with src/lib/roman.ts and redone if they differ.
// Run after changing a translation: SARVAM_API_KEY=... npx tsx scripts/draft-roman.mts [hi ta ...]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { alike, romanize } from '../src/lib/roman';
import { hi, server } from '../src/locales/hi';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const LANGS: Record<string, [string, string]> = {
  hi: ['Hindi', 'aap, hai, mein, nahi, kaam, bagicha'], bn: ['Bengali', 'apnar, ki korbo, jonno, bagan, chhobi'], mr: ['Marathi', 'tumhi, aahe, nahi, kaam, baag'], te: ['Telugu', 'meeru, cheyandi, thota, matladandi'],
  ta: ['Tamil', 'neenga, enna, seyyanum, thottam, pesunga'], gu: ['Gujarati', 'tame, chhe, nathi, kaam, bagicho'], kn: ['Kannada', 'neevu, maadi, thota, kelsa, maathaadi'], ml: ['Malayalam', 'ningal, cheyyoo, poonthottam, samsarikkoo'], pa: ['Punjabi', 'tusi, hai, nahi, kamm, baagh'],
};
const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(), sarvam = createSarvam((k) => process.env[k]);
const schema = { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['n', 'text'], properties: { n: { type: 'integer' }, text: { type: 'string' } } } } } };
const ok = (n: string, r: string) => slots(n) === slots(r) && !/[^\x20-\x7e]/.test(r) && alike(romanize(n), r) >= 0.6;

// Written by hand: a short English word sounds too different once it has been through another script.
const BY_HAND: Record<string, Record<string, string>> = {"hi": {"Medium": "Thoda bada", "Level": "Level", "Together": "Saath"}, "bn": {"Voice": "Voice", "Voice messages": "Voice message"}, "te": {"Voice": "Voice", "Sign out": "Sign out"}, "ta": {"Me": "Naan", "Sign out": "Sign out"}, "gu": {"What do you need?": "Shu joiye chhe?", "See what grew": "Juo shu ugyu", "Together": "Sathe"}, "ml": {"Me": "Njan", "I asked": "Njan chodichathu", "Accepted": "Ettedutthu", "{name} left {x} a voice message": "{name} {x}-nu voice message ayachu"}, "pa": {"Add an item": "Cheez jodo", "Dark": "Goorha", "Which letters?": "Kehde akkhar?"}};
/** Capital first letter; Hindi in its everyday spelling. */
const tidy = (code: string, s: string) => (code === 'hi' ? s.replace(/\b([yY])ah\b/g, '$1eh').replace(/\b([vV])ah\b/g, (_, v) => (v === 'V' ? 'Woh' : 'woh')) : s).replace(/(^|[.!?] )([^\w{]*)([a-z])/g, (_, a, b, c) => a + b + c.toUpperCase());

async function draft(code: string) {
  const native: Record<string, string> = code === 'hi' ? { ...hi, ...server } : JSON.parse(readFileSync(`src/locales/${code}.json`, 'utf8')), path = `src/locales/roman/${code}.json`, out: Record<string, string> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  for (const k in out) if (!native[k] || BY_HAND[code]?.[k] || !ok(native[k], out[k])) delete out[k];
  const [name, like] = LANGS[code], system = `Write each ${name} line in English letters, exactly the way ${name} speakers type it to family on WhatsApp (for example: ${like}). Do not translate and do not change, add or drop a word: the same ${name} words in the same order, only the letters change. English words written in ${name} script go back to normal English spelling (call, photo, message, phone, password). Plain a-z only, no accents or special marks. Start with a capital letter. Use a full stop for "।". Keep {name}, {n}, {x}, {d}, digits, emoji-free punctuation and "XP" exactly.`;
  Object.assign(out, BY_HAND[code]);
  for (let round = 0; round < 4; round++) {
    const size = [30, 12, 6, 3][round], todo = Object.keys(native).filter((k) => !out[k]), groups = Array.from({ length: Math.ceil(todo.length / size) }, (_, i) => todo.slice(i * size, i * size + size));
    if (!todo.length) break;
    for (let i = 0; i < groups.length; i += 5) await Promise.all(groups.slice(i, i + 5).map(async (g) => {
      try {
        const r: any = await sarvam.structured(system, JSON.stringify(g.map((k, n) => ({ n, text: native[k] }))), 'lines', schema);
        for (const { n, text } of r.items ?? []) { const k = g[n], clean = String(text ?? '').trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[–—]/g, '-').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (k && clean && ok(native[k], clean)) out[k] = clean; }
      } catch (e) { console.error(code, (e as Error).message); }
    }));
  }
  const left = Object.keys(native).filter((k) => !out[k]);
  for (const k of left) out[k] = romanize(native[k], code); // still right by sound, only less natural
  writeFileSync(path, JSON.stringify(Object.fromEntries(Object.keys(native).map((k) => [k, tidy(code, out[k])])), null, 1) + '\n');
  console.log(code, Object.keys(native).length, 'by rule:', left.length, left.slice(0, 4).map((k) => out[k]));
}
await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LANGS)).map(draft));
