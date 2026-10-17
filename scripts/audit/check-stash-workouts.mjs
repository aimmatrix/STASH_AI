#!/usr/bin/env node
// Local-only geometry regression viewer. Run after build-stash-pet-scene.mjs,
// open the printed URL and choose Run geometry checks. No app/account writes.
import http from 'node:http';
import { readFileSync } from 'node:fs';
const page = new URL('../../stash-pet/workout-check.html', import.meta.url);
const scene = new URL('../../marketing-site/pet/scene.js', import.meta.url);
const port = Number(process.env.STASH_WORKOUT_CHECK_PORT || 8766);
http.createServer((req, res) => {
  const file = req.url === '/progress' ? new URL('../../stash-pet/progress-check.html', import.meta.url) : req.url === '/' ? page : req.url === '/scene.js' ? scene : null;
  if (!file) { res.writeHead(404).end(); return; }
  res.writeHead(200, {
    'Content-Type': req.url !== '/scene.js' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`Workout checks: http://127.0.0.1:${port}`));
