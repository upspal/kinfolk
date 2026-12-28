// After the web export: tells the browser about the fonts and first screens at once,
// instead of letting it discover them after the code has arrived.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) => readdirSync(join('dist', dir), { recursive: true }).map((f) => `/${dir}/${f}`.replaceAll('\\', '/'));
const fonts = files('assets').filter((f) => /(Baloo2_500Medium|Baloo2_700Bold|Jersey15_400Regular)\.\w+\.ttf$/.test(f));
const js = files('_expo/static/js/web'), first = js.filter((f) => /\/(_layout|sign-in)-\w+\.js$/.test(f)), // Every other screen is small, and is fetched quietly afterwards, so opening one never waits. Languages load when chosen.
  next = js.filter((f) => !first.includes(f) && !/\/(entry|__\w+|__expo[\w-]*|(hi|bn|mr|te|ta|gu|kn|ml|pa))-\w+\.js$/.test(f));
if (fonts.length !== 3 || first.length < 2) throw new Error(`Unexpected export: ${fonts.length} fonts, ${first.length} first screens`);
const server = process.env.EXPO_PUBLIC_SUPABASE_URL;
const links = [
  ...(server ? [`<link rel="preconnect" href="${new URL(server).origin}" crossorigin />`] : []),
  ...fonts.map((f) => `<link rel="preload" href="${f}" as="font" type="font/ttf" crossorigin />`),
  ...first.map((f) => `<link rel="preload" href="${f}" as="script" />`), ...next.map((f) => `<link rel="prefetch" href="${f}" as="script" />`),
];
const page = readFileSync('dist/index.html', 'utf8');
writeFileSync('dist/index.html', page.replace('</title>', `</title>\n    ${links.join('\n    ')}`));
console.log(`Added ${links.length} early hints`);
