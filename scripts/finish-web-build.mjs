// After `expo export --platform web`: puts the web app's path (EXPO_BASE_URL, e.g. "/SchildiApp")
// into the files from public/ that need it, and adds the fallback page for GitHub Pages.
//   node scripts/finish-web-build.mjs [dist]
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');

for (const file of ['index.html', 'manifest.json']) {
  const p = path.join(dist, file);
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll('%BASE_URL%', base));
}
// Single-page app: GitHub Pages answers unknown paths (e.g. /chat/abc) with 404.html
fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`web build finished for base "${base || '/'}"`);
