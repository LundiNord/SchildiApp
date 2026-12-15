import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Runs scripts/finish-web-build.mjs on a minimal export and returns the finished index.html */
function finish(env: Record<string, string>) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'schildi-web-'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><head><title>x</title></head><body></body></html>');
  fs.writeFileSync(path.join(dist, 'manifest.json'), '{"start_url":"%BASE_URL%/"}');
  const base: NodeJS.ProcessEnv = { ...process.env };
  delete base.EXPO_PUBLIC_UMAMI_URL;
  delete base.EXPO_PUBLIC_UMAMI_WEBSITE_ID;
  execFileSync(process.execPath, [path.join(__dirname, '../../../scripts/finish-web-build.mjs'), dist], {
    env: { ...base, ...env },
    stdio: 'pipe',
  });
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  fs.rmSync(dist, { recursive: true, force: true });
  return html;
}

describe('finish-web-build and Umami', () => {
  it('loads Umami without automatic tracking, search or hash', () => {
    const html = finish({ EXPO_PUBLIC_UMAMI_URL: 'https://stats.example.org', EXPO_PUBLIC_UMAMI_WEBSITE_ID: 'abc' });
    const tag = html.match(/<script[^>]*stats\.example\.org[^>]*>/)?.[0];
    expect(tag).toBeDefined();
    for (const attr of ['data-auto-track="false"', 'data-exclude-search="true"', 'data-exclude-hash="true"', 'data-do-not-track="true"']) {
      expect(tag).toContain(attr);
    }
  });

  it('adds no script when Umami is off', () => {
    expect(finish({})).not.toContain('<script');
  });
});
