// Drafts the app's text in more Indian languages with Sarvam's hosted models.
// Drafts only: a native speaker should read each file. Existing entries are kept.
// Run: SARVAM_API_KEY=... npx tsx scripts/draft-translations.mts [bn ta ...]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { errors, hi, server } from '../src/locales/hi';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const LANGS: Record<string, [string, RegExp]> = {
  bn: ['Bengali', /[\u0980-\u09FF]/], ta: ['Tamil', /[\u0B80-\u0BFF]/], te: ['Telugu', /[\u0C00-\u0C7F]/], mr: ['Marathi', /[\u0900-\u097F]/],
  gu: ['Gujarati', /[\u0A80-\u0AFF]/], kn: ['Kannada', /[\u0C80-\u0CFF]/], ml: ['Malayalam', /[\u0D00-\u0D7F]/], pa: ['Punjabi (Gurmukhi script)', /[\u0A00-\u0A7F]/],
};
// [quest, warmth] in each language, and sound-alikes that must never appear: Hindi "kaam" (task)
// copied by sound means "lust" in several of these languages.
const WORDS: Record<string, [string, string, RegExp?]> = {
  bn: ['কাজ', 'আন্তরিকতা', /কাম(?![নরড])|আপনাপন|পিল্লা/], ta: ['வேலை', 'நெருக்கம்', /காம்(?!ப|ர|ெ)|காமை|காமம்|காமத்த|காமுக்க/], te: ['పని', 'అనుబంధం', /కామ(?!ె)/], mr: ['काम', 'जिव्हाळा'],
  gu: ['કામ', 'આત્મીયતા', /અપનાપણ/], kn: ['ಕೆಲಸ', 'ಆಪ್ತತೆ', /ಕಾಮ(?!ೆ)/], ml: ['കാര്യം', 'അടുപ്പം', /കാമ(?!റ)/], pa: ['ਕੰਮ', 'ਅਪਣੱਤ', /ਕਾਮ(?!ਯ)|ਅਪਣਾਪਨ/],
};
/** Also refuses English words left in Latin letters. */
const bad = (code: string, text: string) => WORDS[code][2]?.test(text) || /[A-Za-z]{3,}/.test(text.replace(/\{\w+\}/g, ''));

const source = Object.entries({ ...hi, ...server }).map(([key, h]) => ({ key, en: key.startsWith('err.') ? errors[key.slice(4)] : key, hi: h }));
const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const sarvam = createSarvam((k) => process.env[k]);
const schema = { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, text: { type: 'string' } }, required: ['n', 'text'], additionalProperties: false } } }, required: ['items'], additionalProperties: false };

async function draft(code: string) {
  const [name, script] = LANGS[code], path = `src/locales/${code}.json`;
  const out: Record<string, string> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  for (const k of Object.keys(out)) if (bad(code, out[k])) delete out[k];
  const system = `You localise Kinfolk, a warm family app where people who live apart share a small pixel garden, send each other voice messages, and ask each other for favours called "quests" (in Hindi simply "काम", a task). Translate each item into natural, everyday spoken ${name}, the way a friendly app would speak to a parent.
Rules: respectful "you". Do not assume anyone's gender. Short labels stay short: they are buttons and tabs. Use words families really use, including common English loanwords in ${name} script. Keep {name}, {n}, {x}, {d} exactly as they are. Keep "XP" and digits. "Warmth" means closeness between family members, never temperature. In ${name}, a quest is always "${WORDS[code][0]}" and Warmth is always "${WORDS[code][1]}" (inflect as grammar needs). Never spell a Hindi word in ${name} letters. No Latin letters except XP. "Home" is the home tab. "Me" is the profile tab. The Hindi shows the intended meaning and tone; do not copy Hindi words that ${name} does not use. Reply with every item number once.`;
  for (let round = 0; round < 4; round++) {
    const todo = source.filter((s) => !out[s.key]);
    if (!todo.length) break;
    const groups = Array.from({ length: Math.ceil(todo.length / 25) }, (_, i) => todo.slice(i * 25, i * 25 + 25));
    for (let i = 0; i < groups.length; i += 4) await Promise.all(groups.slice(i, i + 4).map(async (g) => {
      try {
        const r: any = await sarvam.structured(system, JSON.stringify(g.map((s, n) => ({ n, english: s.en, hindi: s.hi }))), 'translations', schema);
        for (const { n, text } of r.items ?? []) {
          const s = g[n], clean = String(text ?? '').trim();
          if (s && clean && slots(clean) === slots(s.hi) && !bad(code, clean) && (script.test(clean) || !/[a-z]{3}/i.test(s.en))) out[s.key] = clean;
        }
      } catch (e) { console.error(code, (e as Error).message); }
    }));
  }
  const sorted = Object.fromEntries(source.filter((s) => out[s.key]).map((s) => [s.key, out[s.key]]));
  writeFileSync(path, JSON.stringify(sorted, null, 1) + '\n');
  console.log(code, Object.keys(sorted).length, 'of', source.length, 'missing:', source.filter((s) => !out[s.key]).map((s) => s.key).slice(0, 5));
}
await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LANGS)).map(draft));
