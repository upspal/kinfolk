// After the web export: tells the browser about the fonts and first screens at once,
// instead of letting it discover them after the code has arrived.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) => readdirSync(join('dist', dir), { recursive: true }).map((f) => `/${dir}/${f}`.replaceAll('\\', '/'));
const fonts = files('assets').filter((f) => /(Baloo2_500Medium|Baloo2_700Bold|Jersey15_400Regular)\.\w+\.ttf$/.test(f));
if (fonts.length !== 3) throw new Error(`Unexpected export: ${fonts.length} fonts`);
const server = process.env.EXPO_PUBLIC_SUPABASE_URL;
const links = [
  ...(server ? [`<link rel="preconnect" href="${new URL(server).origin}" crossorigin />`] : []),
  ...fonts.map((f) => `<link rel="preload" href="${f}" as="font" type="font/ttf" crossorigin />`),
];
const page = readFileSync('dist/index.html', 'utf8');
writeFileSync('dist/index.html', page.replace('</title>', `</title>\n    ${links.join('\n    ')}`));
console.log(`Added ${links.length} early hints`);
