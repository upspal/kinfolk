// Records the demo's Maa once: her hello in every demo garden, and the clips on the front page and /about/how.
// She is a computer voice (Bulbul); her English is that voice copied with Voice Cloning, as in the app.
// To give her another voice, change MAA. Run: SARVAM_API_KEY=... npx tsx scripts/demo-voices.mts, then deploy the `demo` function.
import { readFileSync, writeFileSync } from 'node:fs';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const MAA = 'shalini_hi_companion';
const sarvam = createSarvam((k) => (k === 'SARVAM_TTS_SPEAKER' ? MAA : process.env[k])), save = (name: string, sound: string) => writeFileSync(`public/tour/maa-${name}.mp3`, Buffer.from(sound, 'base64'));
const [hello, ask] = await Promise.all([sarvam.speak('रोहन, आज तुम्हारी बहुत याद आई। खाना खा लिया?', 'hi-IN'), sarvam.speak('बेटा, कल शाम को, उम्म, नहीं नहीं, परसों शाम को मेरी बीपी की दवा ले आना', 'hi-IN')]);
save('hi', hello); save('ask', ask);
save('en', await sarvam.speakLike(new Blob([Buffer.from(hello, 'base64')], { type: 'audio/mpeg' }), 'maa.mp3', 'Rohan, I missed you a lot today. Did you eat?', 'en-IN'));
// The older notes in the demo, the same in every garden, so they ship with the app.
const by = (voice: string) => createSarvam((k) => (k === 'SARVAM_TTS_SPEAKER' ? voice : process.env[k])), ship = (name: string, sound: string) => writeFileSync(`public/tour/${name}.mp3`, Buffer.from(sound, 'base64'));
ship('isha-en', await by('ishita_enhi_companion').speak('Rohan, I got the job! Call me tonight, I want to tell you everything.', 'en-IN'));
ship('papa-hi', await by('amit_hi_conversational').speak('रोहन, तुम्हारे कमरे की खिड़की ठीक करवा दी। अब बस तुम आ जाओ।', 'hi-IN'));
const sweater = await sarvam.speak('बेटा, ठंड बढ़ गई है। स्वेटर पहनकर निकलना।', 'hi-IN');
ship('maa-sweater-hi', sweater);
ship('maa-sweater-en', await sarvam.speakLike(new Blob([Buffer.from(sweater, 'base64')], { type: 'audio/mpeg' }), 'maa.mp3', 'Beta, it has turned cold. Wear a sweater when you go out.', 'en-IN'));
const file = 'supabase/functions/demo/files.ts';
writeFileSync(file, readFileSync(file, 'utf8').replace(/(export const HELLO = ')[^']*/, `$1${hello}`));
