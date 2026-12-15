// After `expo export --platform web`: puts the web app's path (EXPO_BASE_URL, e.g. "/SchildiApp")
// into the files from public/ that need it, adds the Umami analytics script when
// EXPO_PUBLIC_UMAMI_URL and EXPO_PUBLIC_UMAMI_WEBSITE_ID are set (otherwise nothing is loaded),
// and adds the fallback page for GitHub Pages.
//   node scripts/finish-web-build.mjs [dist]
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');

for (const file of ['index.html', 'manifest.json']) {
  const p = path.join(dist, file);
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll('%BASE_URL%', base));
}

// Umami (cookieless, on our own server). Same URL rule as src/analytics/umami.ts:
// a bare server URL gets "/script.js", a URL to a .js file stays as it is.
const umamiBase = (process.env.EXPO_PUBLIC_UMAMI_URL ?? '').trim().replace(/\/+$/, '');
const umamiId = (process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID ?? '').trim();
if (umamiBase && umamiId) {
  const src = /\.js$/i.test(umamiBase) ? umamiBase : `${umamiBase}/script.js`;
  if (!/^https:\/\//i.test(src)) throw new Error(`EXPO_PUBLIC_UMAMI_URL must start with https:// (got "${umamiBase}")`);
  const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // data-do-not-track: browsers with "Do Not Track" switched on are not counted.
  // data-auto-track off: the app counts each screen as its route pattern (src/analytics/umami.ts),
  // so addresses with ids, sign-up codes (/login?code=) or reset tokens never reach Umami.
  // Search and hash are excluded as well, in case anything is ever counted by URL.
  const tag =
    `<script defer src="${attr(src)}" data-website-id="${attr(umamiId)}" data-do-not-track="true"` +
    ` data-auto-track="false" data-exclude-search="true" data-exclude-hash="true"></script>`;
  for (const file of ['index.html']) {
    const p = path.join(dist, file);
    const html = fs.readFileSync(p, 'utf8');
    if (!html.includes('</head>')) throw new Error(`no </head> in ${p}`);
    fs.writeFileSync(p, html.replace('</head>', `  ${tag}\n  </head>`));
  }
  console.log(`Umami analytics added (${new URL(src).host})`);
} else {
  console.log('Umami analytics off (EXPO_PUBLIC_UMAMI_URL / EXPO_PUBLIC_UMAMI_WEBSITE_ID not set)');
}
// Single-page app: GitHub Pages answers unknown paths (e.g. /chat/abc) with 404.html
fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log(`web build finished for base "${base || '/'}"`);
