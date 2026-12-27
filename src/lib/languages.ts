/** Each language in its own script, so people can find theirs, and a greeting in both kinds of letters. */
export const LANGUAGES = [
  { value: 'en', label: 'English', hello: 'Hello', latin: 'Hello' }, { value: 'hi', label: 'हिन्दी', hello: 'नमस्ते', latin: 'Namaste' }, { value: 'bn', label: 'বাংলা', hello: 'নমস্কার', latin: 'Nomoshkar' }, { value: 'mr', label: 'मराठी', hello: 'नमस्कार', latin: 'Namaskar' }, { value: 'te', label: 'తెలుగు', hello: 'నమస్తే', latin: 'Namaste' },
  { value: 'ta', label: 'தமிழ்', hello: 'வணக்கம்', latin: 'Vanakkam' }, { value: 'gu', label: 'ગુજરાતી', hello: 'નમસ્તે', latin: 'Namaste' }, { value: 'kn', label: 'ಕನ್ನಡ', hello: 'ನಮಸ್ಕಾರ', latin: 'Namaskara' }, { value: 'ml', label: 'മലയാളം', hello: 'നമസ്കാരം', latin: 'Namaskaram' }, { value: 'pa', label: 'ਪੰਜਾਬੀ', hello: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', latin: 'Sat sri akal' },
] as const;
export type Lang = (typeof LANGUAGES)[number]['value'];
export const isLang = (s: string): s is Lang => LANGUAGES.some((l) => l.value === s);

const SCRIPTS: [RegExp, Lang][] = [
  [/[\u0900-\u097F]/, 'hi'], [/[\u0980-\u09FF]/, 'bn'], [/[\u0A00-\u0A7F]/, 'pa'], [/[\u0A80-\u0AFF]/, 'gu'],
  [/[\u0B80-\u0BFF]/, 'ta'], [/[\u0C00-\u0C7F]/, 'te'], [/[\u0C80-\u0CFF]/, 'kn'], [/[\u0D00-\u0D7F]/, 'ml'],
];
/** The device voice to use for a piece of text, judged by its script. */
export const speechLocale = (text: string, locale: string) => {
  const found = SCRIPTS.find(([r]) => r.test(text))?.[1];
  return !found || (found === 'hi' && locale === 'mr-IN') ? locale : `${found}-IN`;
};
