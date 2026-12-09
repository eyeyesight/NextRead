import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const htmlPath = resolve('dist/index.html');
let html = await readFile(htmlPath, 'utf8');
const hashes = [];
// This operates only on Vite's generated static entry, never on user content.
for (const match of [...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g)]) {
  const asset = resolve('dist', match[1].replace(/^\/NextRead\//, ''));
  const hash = 'sha384-' + createHash('sha384').update(await readFile(asset)).digest('base64');
  hashes.push(`'${hash}'`);
  html = html.replace(match[0], match[0].replace('<script ', `<script integrity="${hash}" `));
}
if (!hashes.length) throw new Error('No entry script found for CSP.');
const policy = `default-src 'none'; script-src ${hashes.join(' ')} 'strict-dynamic'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.crossref.org https://api.openalex.org https://api.semanticscholar.org; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`;
html = html.replace('<!-- NEXTREAD_CSP -->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`);
await writeFile(htmlPath, html);
await writeFile(resolve('dist/.nojekyll'), '');
