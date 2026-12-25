import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hi, server } from '../../src/locales/hi.ts';
import { FROM, languageOf, NAMES, toBcp47 } from '../../supabase/functions/_shared/languages.ts';

const all: Record<string, string> = { ...hi, ...server };
const SCRIPT: Record<string, RegExp> = { bn: /[\u0980-\u09FF]/, mr: /[\u0900-\u097F]/, te: /[\u0C00-\u0C7F]/, ta: /[\u0B80-\u0BFF]/, gu: /[\u0A80-\u0AFF]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/, pa: /[\u0A00-\u0A7F]/ };
const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

for (const [code, script] of Object.entries(SCRIPT)) test(`${code}: every line is there, in its own script, with its placeholders`, () => {
  const words: Record<string, string> = JSON.parse(readFileSync(new URL(`../../src/locales/${code}.json`, import.meta.url), 'utf8'));
  for (const [key, h] of Object.entries(all)) {
    assert.ok(words[key], `missing: ${key}`);
    assert.equal(slots(words[key]), slots(h), key);
    assert.ok(script.test(words[key]) || !/[a-z]{3}/i.test(key), key);
    assert.doesNotMatch(words[key].replace(/\{\w+\}/g, ''), /[A-Za-z]{3,}/, key);
  }
  // Hindi "kaam" (task) copied by sound means "lust" in these languages.
  if ('ta kn ml'.includes(code)) assert.doesNotMatch(Object.values(words).join('\n'), /காமை|காமம்|(^|\s)காம்|ಕಾಮ(?!ೆ)|കാമ(?!റ)|(^|\s)കാം\s/);
});

test('languages are recognised by script, and Marathi by its writer', () => {
  assert.deepEqual(['दवा लाना', 'மருந்து', 'milk', 'Red பூ'].map((s) => languageOf(s)), ['hi', 'ta', 'en', 'ta']);
  assert.equal(languageOf('औषधं आण', 'mr'), 'mr');
  assert.deepEqual([toBcp47('ta'), toBcp47('xx')], ['ta-IN', 'en-IN']);
  assert.deepEqual(Object.keys(NAMES).sort(), Object.keys(FROM).sort());
});
