// Indian scripts written in English letters, the way people text: "Aaj tumhari bahut yaad aayi".
// Used for what the family says and writes; the app's own words are in src/locales/roman.
const BLOCKS: [number, string][] = [[0x900, 'hi'], [0x980, 'bn'], [0xa00, 'pa'], [0xa80, 'gu'], [0xb80, 'ta'], [0xc00, 'te'], [0xc80, 'kn'], [0xd00, 'ml']];
const INDIC = /[\u0900-\u0963\u0970-\u0D65\u0D70-\u0D7F\u200c\u200d]+/g;
export const hasIndic = (s: string) => /[\u0900-\u0D7F]/.test(s);

// Every one of these blocks keeps the same sound at the same place.
const VOWEL: Record<number, string> = { 0x05: 'a', 0x06: 'A', 0x07: 'i', 0x08: 'I', 0x09: 'u', 0x0a: 'U', 0x0b: 'ri', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au', 0x72: 'e' };
const SIGN: Record<number, string> = { 0x3e: 'A', 0x3f: 'i', 0x40: 'I', 0x41: 'u', 0x42: 'U', 0x43: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au', 0x57: 'au' };
const FIRST = 0x15, SOUNDS = 'k kh g gh n ch chh j jh n t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h'.split(' ');
const DOT: Record<string, string> = { j: 'z', d: 'r', dh: 'rh', ph: 'f', s: 'sh' };
const CHILLU: Record<number, string> = { 0x7a: 'n', 0x7b: 'n', 0x7c: 'r', 0x7d: 'l', 0x7e: 'l', 0x7f: 'k' };
const NORTH = ['hi', 'mr', 'gu', 'pa', 'bn'];
type Bit = { c: string; at: number; v: string; own: boolean }; // consonant (may be ''), its place, vowel (may be ''), and whether the vowel is only implied

function word(w: string, lang: string): string {
  const base = BLOCKS.find(([b]) => { const c = [...w].find((x) => x > '\u0900' && x < '\u0d80')?.charCodeAt(0) ?? 0; return c >= b && c < b + 0x80; })?.[0];
  if (base === undefined) return '';
  const bits: Bit[] = [];
  let twice = false;
  for (const ch of w.normalize('NFC')) {
    const at = ch.charCodeAt(0) - base, last = bits[bits.length - 1];
    if (at < 0 || at > 0x7f) continue;
    if (at >= FIRST && at <= 0x39) {
      let c = SOUNDS[at - FIRST];
      if (lang === 'bn' && at === 0x2f) c = last && !last.v ? 'y' : 'j';
      if ((lang === 'ta' || lang === 'ml') && at === 0x24) c = 'th';
      if (twice) { bits.push({ c: c[0], at, v: '', own: false }); twice = false; }
      bits.push({ c, at, v: lang === 'bn' ? 'o' : 'a', own: true });
    } else if (VOWEL[at]) bits.push({ c: '', at, v: VOWEL[at], own: false });
    else if (SIGN[at] && last) { last.v = SIGN[at]; last.own = false; }
    else if (at === 0x4d && last) { last.v = ''; last.own = false; }
    else if (at === 0x3c && last) last.c = lang === 'bn' && last.at === 0x2f ? 'y' : DOT[last.c] ?? last.c;
    else if (at === 0x01 || at === 0x02 || at === 0x70) bits.push({ c: 'N', at, v: '', own: false });
    else if (at === 0x5c) bits.push({ c: 'r', at, v: 'a', own: true });
    else if (at === 0x71) twice = true;
    else if (CHILLU[at] && lang === 'ml') bits.push({ c: CHILLU[at], at, v: '', own: false });
    else if (at === 0x4e && lang === 'bn') bits.push({ c: 't', at, v: '', own: false });
  }
  if (NORTH.includes(lang)) { // unspoken vowels: "kaama" is said "kaam", "aapakaa" is said "aapka"
    const n = bits.length, end = bits[n - 1], joined = n > 1 && !bits[n - 2].v && bits[n - 2].c !== 'N';
    if (end?.own && n > 1 && !(joined && (lang === 'bn' || /^[yrlvmn]$/.test(end.c)))) end.v = '';
    for (let i = n - 2; i > 0; i--) if (bits[i].own && bits[i - 1].v && bits[i + 1].v && bits[i + 1].c) { bits[i].v = ''; i--; }
  }
  if ((lang === 'mr' || lang === 'gu') && bits.length > 1 && bits[bits.length - 1].c === 'N') bits.pop(); // written, but hardly said: "jhala", "badhu"
  if (lang === 'ta') bits.forEach((b, i) => { // one Tamil letter stands for a hard and a soft sound
    const p = bits[i - 1], next = bits[i + 1], pair = (p && !p.v && p.at === b.at) || (!b.v && next?.at === b.at), soft = i > 0 && !pair && (p.v || /^(n|m)$/.test(p.c));
    if (b.at === 0x15 && soft) b.c = 'g';
    if (b.at === 0x1f && soft) b.c = 'd';
    if (b.at === 0x2a && soft) b.c = 'b';
    if (b.at === 0x1a) b.c = pair ? (b.v ? 'ch' : '') : p && !p.v && p.c === 'n' ? 'j' : 's';
    if (b.at === 0x24 && pair && !b.v) b.c = 't';
    if (b.at === 0x31 && p && !p.v) b.c = p.at === 0x31 ? 'r' : p.c === 'n' ? 'dr' : 'r';
    if (b.at === 0x31 && pair && !b.v) b.c = 't';
    if (b.at === 0x19 && next && !b.v) b.c = 'n';
  });
  const short = bits.filter((b) => b.v).length === 1 && !bits[bits.length - 1].v; // "kaam", "theek", "phool", but "khana"
  return bits.map((b, i) => {
    const next = bits[i + 1]?.c ?? '', c = b.c === 'N' ? (/^[pbmf]/.test(next) || (!next && !NORTH.includes(lang)) ? 'm' : 'n') : b.c;
    const long = short || (i === 0 && !b.c && ['hi', 'mr', 'gu', 'pa'].includes(lang) && bits.length > 1);
    return c + b.v.replace('A', long ? 'aa' : 'a').replace('I', short ? 'ee' : 'i').replace('U', short ? 'oo' : 'u');
  }).join('').replace(/chch/g, 'cch').replace(/thth/g, 'tth').replace(/shsh/g, 'ssh');
}

// Words the rules cannot know: habits of spelling, and English words that came back in another script.
const HABITS: Record<string, string> = { में: 'mein', मैं: 'main', यह: 'yeh', वह: 'woh', नहीं: 'nahi', और: 'aur', है: 'hai', हैं: 'hain', हूँ: 'hoon', हाँ: 'haan', माँ: 'Maa', मां: 'Maa', क्या: 'kya', गई: 'gayi', आई: 'aayi', गए: 'gaye', आए: 'aaye', लिए: 'liye', चाय: 'chai', बहुत: 'bahut', 'मा': 'Maa', 'মা': 'Maa', 'மா': 'Maa', 'మా': 'maa', 'મા': 'Maa', 'ਮਾਂ': 'Maa' };
const HABIT = new Map(Object.entries(HABITS).map(([k, v]) => [k.normalize('NFC'), v]));
/** Words learnt from the app's own two spellings, so a word looks the same everywhere. */
export function learn(native: Record<string, string>, roman: Record<string, string>): Map<string, string> {
  const seen = new Map<string, Map<string, number>>(), out = new Map<string, string>();
  const parts = (s: string) => s.replace(/\{\w+\}/g, ' ').replace(/[.,!?…:;"'“”()।]/g, ' ').split(/\s+/).filter(Boolean);
  for (const k in native) {
    const a = parts(native[k].normalize('NFC')), b = parts(roman[k] ?? '');
    if (a.length === b.length) a.forEach((w, i) => { if (!hasIndic(w) || w.includes('-')) return; const m = seen.get(w) ?? seen.set(w, new Map()).get(w)!, r = b[i].toLowerCase(); m.set(r, (m.get(r) ?? 0) + 1); });
  }
  seen.forEach((m, w) => out.set(w, [...m].sort((x, y) => y[1] - x[1])[0][0]));
  return out;
}
export function romanize(text: string, lang?: string, known?: Map<string, string>): string {
  if (!hasIndic(text)) return text;
  const out = text.normalize('NFC').replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g, (d) => String((d.charCodeAt(0) & 15) - 6)).replace(/[।॥]/g, '.')
    .replace(INDIC, (w) => {
      const found = BLOCKS.find(([b]) => w.charCodeAt(0) >= b && w.charCodeAt(0) < b + 0x80)?.[1] ?? 'hi', mine = found === lang || (found === 'hi' && lang === 'mr');
      return HABIT.get(w) ?? (mine ? known?.get(w) : undefined) ?? word(w, found === 'hi' && lang === 'mr' ? 'mr' : found);
    });
  return out.replace(/(^|[.!?]\s+)([^\w\s{]*)([a-z])/g, (_, a, b, c) => a + b + c.toUpperCase());
}

/** The consonants two spellings share, from 0 to 1. Catches a wrong word, not a different spelling. */
export function alike(a: string, b: string): number {
  const bones = (s: string) => s.toLowerCase().replace(/\{\w+\}/g, '').replace(/ph/g, 'f').replace(/ch|sh|zh/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/w/g, 'v').replace(/[zg]e/g, 's').replace(/[jz]/g, 's').replace(/g/g, 'k').replace(/d/g, 't').replace(/b/g, 'p').replace(/m/g, 'n').replace(/[^a-z]|[aeiouhy]/g, '').replace(/(.)\1+/g, '$1');
  const x = bones(a), y = bones(b); if (!x || !y) return 1;
  let row = [...Array(y.length + 1).keys()];
  for (let i = 1; i <= x.length; i++) row = row.reduce<number[]>((r, _, j) => { r.push(j ? Math.min(row[j] + 1, r[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)) : i); return r; }, []);
  return 1 - row[y.length] / Math.max(x.length, y.length);
}
