#!/usr/bin/env node
// A local stand-in for the Gemini REST API, for offline rehearsals of
// solon-final-eval.cjs (no paid call is ever made). Listens on 127.0.0.1 only.
//
//   node scripts/bench/solon-eval-stub.cjs --port 0 --log <file.jsonl> [--seed 1]
//        [--fail-every 17] [--garble-every 23] [--hang-at 41,203] [--ready-file <f>]
//
// It answers POST /v1beta/models/<model>:generateContent:
// - a judge prompt (two replies) with a seeded winner and rubric scores;
// - a character-identification prompt with a seeded character;
// - any other request (a Solon generation) with a JSON envelope and usage tokens.
// Faults, counted over generation requests only: every Nth answers 503
// (--fail-every), every Mth answers text that is not JSON (--garble-every), and the
// listed request numbers never answer, so the caller's deadline fires (--hang-at).
// Each request is appended to --log before it is answered; --ready-file receives
// the base URL once listening.

const http = require('http');
const fs = require('fs');
const crypto = require('crypto');

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const port = Number(arg('port', '0'));
const logFile = arg('log');
const seed = arg('seed', '1');
const failEvery = Number(arg('fail-every', '0'));
const garbleEvery = Number(arg('garble-every', '0'));
const hangAt = new Set(String(arg('hang-at', '')).split(',').filter(Boolean).map(Number));
const readyFile = arg('ready-file');

const CHARS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];
const rnd = (s) => crypto.createHash('sha256').update(`${seed}:${s}`).digest()[0];
let total = 0;
let generations = 0;

function reply(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
}
const ok = (text, usage) => ({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: usage, modelVersion: 'stub' });

const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
        total += 1;
        const model = req.url.match(/models\/([^:]+):generateContent/)?.[1] ?? null;
        let body = null;
        try { body = JSON.parse(raw); } catch { /* recorded as unparsed */ }
        const prompt = body?.contents?.[body.contents.length - 1]?.parts?.[0]?.text ?? '';
        const kind = /You are rating two replies/.test(prompt) ? 'judge' : /say which character most likely wrote it/.test(prompt) ? 'id' : 'generation';
        const n = kind === 'generation' ? ++generations : null;
        const rec = { n: total, kind, generation_n: n, model, method: req.method, url: req.url, host: req.headers.host, at: new Date().toISOString() };
        if (logFile) fs.appendFileSync(logFile, `${JSON.stringify(rec)}\n`);
        if (req.method !== 'POST' || !model) return reply(res, 404, { error: { code: 404, message: 'not found' } });
        const usage = { promptTokenCount: Math.round(raw.length / 4), candidatesTokenCount: 60, thoughtsTokenCount: 180 };
        if (kind === 'judge') {
            const r = rnd(prompt);
            const winner = r % 5 === 0 ? 'tie' : r % 2 ? 'A' : 'B';
            const sc = (x) => ({ helpful: 2 + (x % 4), warm: 2 + ((x >> 2) % 4), humor_fit: 3 + (x % 3), character: 2 + ((x >> 3) % 4), correct: x % 7 !== 0, language_ok: true, respects_preferences: x % 11 !== 0 });
            return reply(res, 200, ok(JSON.stringify({ A: sc(r), B: sc(r >> 1), winner, reason: 'stub' }), { promptTokenCount: 900, candidatesTokenCount: 120, thoughtsTokenCount: 300 }));
        }
        if (kind === 'id') {
            return reply(res, 200, ok(JSON.stringify({ character: CHARS[rnd(prompt) % 6], confidence: 'medium' }), { promptTokenCount: 400, candidatesTokenCount: 20, thoughtsTokenCount: 100 }));
        }
        if (hangAt.has(n)) return; // never answers: the caller's deadline must fire
        if (failEvery && n % failEvery === 0) return reply(res, 503, { error: { code: 503, message: 'stub overloaded', status: 'UNAVAILABLE' } });
        if (garbleEvery && n % garbleEvery === 0) return reply(res, 200, ok('Sure! Here is my answer, not in JSON.', usage));
        const user = String(prompt).slice(0, 60);
        const text = `Stub reply ${n} to "${user}". ${['Fair question.', 'Here is the plan.', 'Got you.', 'Right then.'][n % 4]}`;
        return reply(res, 200, ok(JSON.stringify({ type: 'chat', text_reply: text, verdict: null, action_proposal: null }), usage));
    });
});

server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/v1beta`;
    if (readyFile) fs.writeFileSync(readyFile, url);
    console.log(url);
});
