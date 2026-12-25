/** Each language in its own script, so people can find theirs. */
export const LANGUAGES = [
  { value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी' }, { value: 'bn', label: 'বাংলা' }, { value: 'mr', label: 'मराठी' }, { value: 'te', label: 'తెలుగు' },
  { value: 'ta', label: 'தமிழ்' }, { value: 'gu', label: 'ગુજરાતી' }, { value: 'kn', label: 'ಕನ್ನಡ' }, { value: 'ml', label: 'മലയാളം' }, { value: 'pa', label: 'ਪੰਜਾਬੀ' },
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
