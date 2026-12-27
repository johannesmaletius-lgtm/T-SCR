// Last step of `npm run build`: writes the Content-Security-Policy into dist/index.html. The game is one file and talks to
// nobody, so only its own inline scripts may run and nothing may be sent anywhere.
// A page that is embedded elsewhere and brings its own policy (preview artifact) is built with OHNE_CSP=1.
import { createHash } from 'node:crypto';
import fs from 'node:fs';

if (!process.env.OHNE_CSP) {
  const file = 'dist/index.html';
  const html = fs.readFileSync(file, 'utf8');
  const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  if (!hashes.length) throw Error('No inline script found');
  const policy = `default-src 'none'; script-src ${hashes.join(' ')} 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src data: blob:; worker-src blob:; media-src data: blob:; base-uri 'none'; form-action 'none'; object-src 'none'`;
  const tag = '<meta charset="utf-8" />';
  if (html.split(tag).length !== 2) throw Error('Place for the policy not found');
  fs.writeFileSync(file, html.replace(tag, () => `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n    <meta name="referrer" content="no-referrer" />`));
}
