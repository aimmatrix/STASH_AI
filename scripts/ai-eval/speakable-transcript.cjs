// Runs stored eval replies through the CLIENT makeSpeakable (lib/voice/speakableText.ts)
// and writes a transcript table: case, run, language, currency, raw reply, speakable text.
//   node -r sucrase/register scripts/ai-eval/speakable-transcript.cjs <out.md> <results.jsonl>[,<results.jsonl>...] [--config-has <substr>] [--no-ref]
// Selects the candidate config (the one without "@") unless --config-has says otherwise.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const { makeSpeakable } = require(path.join(root, 'lib/voice/speakableText.ts'));
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases-currency.json'), 'utf8'));

const args = process.argv.slice(2);
const out = args[0];
const files = args[1].split(',');
const hasIdx = args.indexOf('--config-has');
const want = hasIdx >= 0 ? args[hasIdx + 1] : null;
const pick = (c) => (want ? c.includes(want) : !c.includes('@'));
const hash = execFileSync('git', ['-C', root, 'hash-object', 'lib/voice/speakableText.ts'], { encoding: 'utf8' }).trim();

const personaCode = Object.fromEntries(cases.personas.map((p) => [p.id, p.server_profile.currency_code]));
const caseLang = Object.fromEntries(cases.cases.map((c) => [c.id, c.language ?? 'en']));
const rows = [];
for (const f of files) {
  for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l);
    if (!pick(r.config) || r.transport_error || !r.envelope) continue;
    let text = '';
    try { text = JSON.parse(r.envelope).text_reply ?? ''; } catch { continue; }
    if (!text) continue;
    const language = caseLang[r.case] ?? 'en';
    const currency = personaCode[r.persona];
    rows.push({ case: r.case, run: `${path.basename(path.dirname(f)).replace('solon-currency-', '')}#${r.run}`, language, currency, raw: text, spoken: makeSpeakable(text, { language, currencyCode: currency }) });
  }
}
rows.sort((a, b) => a.case.localeCompare(b.case) || a.run.localeCompare(b.run));
const esc = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const lines = [
  `# Spoken text: candidate replies through client makeSpeakable`,
  '',
  `- Generated ${new Date().toISOString()}. lib/voice/speakableText.ts git hash-object ${hash}.`,
  `- Command: node -r sucrase/register scripts/ai-eval/speakable-transcript.cjs ${args.join(' ')}`,
  `- Calls: makeSpeakable(text_reply, { language: case language, currencyCode: persona currency }) exactly as app/solon-call.tsx does. ${rows.length} replies.`,
  '',
  '| case | run | lang | cur | raw reply (text_reply) | spoken text (to TTS) |',
  '|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.case} | ${r.run} | ${r.language} | ${r.currency} | ${esc(r.raw)} | ${esc(r.spoken)} |`),
];
fs.writeFileSync(out, `${lines.join('\n')}\n`);
fs.writeFileSync(out.replace(/\.md$/, '.json'), JSON.stringify({ speakableTextHash: hash, rows }, null, 1));
console.log(`wrote ${out} (${rows.length} rows), speakableText hash ${hash}`);
