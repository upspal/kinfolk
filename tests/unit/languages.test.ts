import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hi, server } from '../../src/locales/hi.ts';
import { letters } from '../../src/lib/letters-of.ts';
import { alike, learn, romanize } from '../../src/lib/roman.ts';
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

test('every language can be written in English letters, with nothing left in another script or lost', () => {
  for (const code of ['hi', ...Object.keys(SCRIPT)]) {
    const native: Record<string, string> = code === 'hi' ? all : JSON.parse(readFileSync(new URL(`../../src/locales/${code}.json`, import.meta.url), 'utf8')), roman: Record<string, string> = JSON.parse(readFileSync(new URL(`../../src/locales/roman/${code}.json`, import.meta.url), 'utf8'));
    for (const [key, n] of Object.entries(native)) {
      assert.ok(roman[key], `${code} missing: ${key}`);
      assert.equal(slots(roman[key]), slots(n), `${code}: ${key}`);
      assert.doesNotMatch(roman[key], /[^\x20-\x7e]/, `${code}: ${key}`);
      assert.doesNotMatch(romanize(n, code), /[\u0900-\u0D7F]/, `${code}: ${key}`);
    }
    // "kaam" (task) must not turn into the word for lust here either.
    if ('ta kn ml'.includes(code)) assert.doesNotMatch(Object.values(roman).join('\n'), /\bkaa?m(a|am|ai)?\b/i);
  }
});

test('what the family says is written the way people text it', () => {
  assert.equal(romanize('कबीर, आज तुम्हारी बहुत याद आई। खाना खा लिया?'), 'Kabir, aaj tumhari bahut yaad aayi. Khana kha liya?');
  assert.equal(romanize('मैं २ बजे से इंतज़ार कर रही हूँ।'), 'Main 2 baje se intazar kar rahi hoon.');
  assert.equal(romanize('இன்னைக்கு நான் என்ன செய்யணும்?'), 'Innaikku naan enna seyyanum?');
  assert.equal(romanize('Milk and दूध at 5'), 'Milk and doodh at 5');
  assert.equal(romanize('Call Maa'), 'Call Maa');
  const words = learn({ a: 'कॉल करें' }, { a: 'Call karen' });
  assert.equal(romanize('कल कॉल करना', 'hi', words), 'Kal call karna');
  assert.ok(alike('Aaj tumhari yaad aayi', 'aj tumhaari yad aai') > 0.9); assert.ok(alike('kaam karo', 'velai seyyunga') < 0.6);
});

test('text appears letter by letter without cutting a joined letter', () => {
  assert.deepEqual(letters('नमस्ते!'), ['न', 'म', 'स्ते', '!']);
  for (const s of ['Meow, hi', 'க்ஷமிக்கவும் சரி', 'ಸ್ವಲ್ಪ ನೋಡಿ', 'ബാഗ് ന്റെ']) assert.equal(letters(s).join(''), s);
});
