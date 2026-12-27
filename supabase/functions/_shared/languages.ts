// The app's languages, on the server side.
export const NAMES: Record<string, string> = {
  en: 'simple English', hi: 'simple Hindi in Devanagari', bn: 'simple Bengali in Bengali script', mr: 'simple Marathi in Devanagari', te: 'simple Telugu in Telugu script',
  ta: 'simple spoken Tamil in Tamil script', gu: 'simple Gujarati in Gujarati script', kn: 'simple Kannada in Kannada script', ml: 'simple Malayalam in Malayalam script', pa: 'simple Punjabi in Gurmukhi',
};
export const toBcp47 = (lang: string) => (lang in NAMES ? `${lang}-IN` : 'en-IN');

/** "A quest from Maa.", spoken before a quest is read aloud. */
export const FROM: Record<string, (name: string) => string> = {
  en: (n) => `A quest from ${n}.`, hi: (n) => `${n} की तरफ़ से एक काम।`, bn: (n) => `${n}-এর কাছ থেকে একটা কাজ।`, mr: (n) => `${n} यांच्याकडून एक काम.`, te: (n) => `${n} నుంచి ఒక పని.`,
  ta: (n) => `${n} கிட்ட இருந்து ஒரு வேலை.`, gu: (n) => `${n} તરફથી એક કામ.`, kn: (n) => `${n} ಅವರಿಂದ ಒಂದು ಕೆಲಸ.`, ml: (n) => `${n} തന്ന ഒരു കാര്യം.`, pa: (n) => `${n} ਵੱਲੋਂ ਇੱਕ ਕੰਮ।`,
};

const SCRIPTS: [RegExp, string][] = [
  [/[\u0900-\u097F]/, 'hi'], [/[\u0980-\u09FF]/, 'bn'], [/[\u0A00-\u0A7F]/, 'pa'], [/[\u0A80-\u0AFF]/, 'gu'],
  [/[\u0B80-\u0BFF]/, 'ta'], [/[\u0C00-\u0C7F]/, 'te'], [/[\u0C80-\u0CFF]/, 'kn'], [/[\u0D00-\u0D7F]/, 'ml'],
];
/** Whether a line is written only in this language's script. English letters are fine anywhere, for names and words like "TV"; several scripts share the full stop "।". */
export function inScript(text: string, lang: string): boolean {
  const own = lang === 'mr' ? 'hi' : lang, plain = text.replace(/[\u0964\u0965]/g, '');
  return SCRIPTS.every(([r, l]) => r.test(plain) === (l === own));
}
/** Judged by script. Hindi and Marathi share one, so the writer's own language settles it. */
export function languageOf(text: string, writer?: string): string {
  const found = SCRIPTS.find(([r]) => r.test(text))?.[1] ?? 'en';
  return found === 'hi' && writer === 'mr' ? 'mr' : found;
}
