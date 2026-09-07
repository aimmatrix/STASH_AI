// Wraps each body fragment (bodies/*.html) with the shared helmet into <Name>.dc.html.
// Run: node build.mjs   (then seed with the design helper)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const helmet = readFileSync(join(here, 'helmet.html'), 'utf8');
for (const f of readdirSync(join(here, 'bodies'))) {
  if (!f.endsWith('.html')) continue;
  const body = readFileSync(join(here, 'bodies', f), 'utf8');
  const out = `<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <script src="./support.js"></script>\n</head>\n<body>\n<x-dc>\n${helmet}\n${body}\n</x-dc>\n</body>\n</html>\n`;
  writeFileSync(join(here, basename(f, '.html') + '.dc.html'), out);
}
