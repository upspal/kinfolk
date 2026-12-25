// Builds the web app for GitHub Pages into dist/. Needs the hosted project's public settings:
// EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_KEY and EXPO_PUBLIC_WEB_URL.
import { execFileSync } from 'node:child_process';
import { copyFileSync, writeFileSync } from 'node:fs';

const need = (k) => process.env[k] || (console.error(`Set ${k} first (see docs/SETUP.md).`), process.exit(1));
need('EXPO_PUBLIC_SUPABASE_URL');
if (!need('EXPO_PUBLIC_SUPABASE_KEY').startsWith('sb_publishable_') && !process.env.KINFOLK_ALLOW_LOCAL_KEY) {
  console.error('EXPO_PUBLIC_SUPABASE_KEY must be the publishable key. Never ship a secret key.'); process.exit(1);
}
const base = new URL(need('EXPO_PUBLIC_WEB_URL')).pathname.replace(/\/$/, '');
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear'], { stdio: 'inherit', env: { ...process.env, KINFOLK_BASE_PATH: base } });
copyFileSync('dist/index.html', 'dist/404.html'); // Pages has no rewrites: this opens deep links
writeFileSync('dist/.nojekyll', ''); // otherwise Pages drops the _expo folder
