// node scripts/ai-eval/solon-conversation/verify-reuse.mjs <results dir>   (SLICE24=1 applies the base client's 24-turn window)
// Rebuild each recorded baseline FIRST turn's system prompt from today's fixtures at the baseline commit and
// compare the hash with the one recorded when the baseline ran. Offline; no model call.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const { loadBuilder } = await import(path.join(REPO, 'scripts/ai-eval/fixtures.mjs'));
const H = await import(path.join(REPO, 'scripts/ai-eval/solon-conversation/heldout-cases.mjs'));
const K = await import(path.join(REPO, 'scripts/ai-eval/solon-conversation/case-kit.mjs'));
const dir = process.argv[2]; const ref = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')).source_sha;
const b = await loadBuilder(ref, { baseDir: path.join(os.tmpdir(), 'solon-verify') });
const style = await import(path.join(b.root, 'supabase/functions/_shared/conversationStyle.ts')).catch(() => ({}));
const norm = style.normalizeCoachIntensity ?? ((x) => x);
const runs = new Map(K.expand(H.HELDOUT_CASES).map((r) => [r.runId, r]));
const rows = fs.readFileSync(path.join(dir, 'results.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter((r) => r.turn === 1 && r.outcome === 'ok');
let same = 0; const diff = [];
for (const r of rows) {
  const run = runs.get(r.run_id); if (!run) { diff.push(`${r.run_id}: no such run now`); continue; }
  const ctx = H.CONTEXTS_HELDOUT[run.contextKey]; const voice = r.surface === 'voice';
  let hist = (run.history ?? []).map(([role, text]) => ({ role, parts: [{ text }] })); if (process.env.SLICE24) { hist = hist.slice(-24); while (hist.length && hist[0].role === 'model') hist = hist.slice(1); }
  const input = { persona: 'solon', voiceCall: voice, userMessage: r.user, history: hist, contextJSON: JSON.stringify(ctx, null, 2), exchangeRateNote: null, regionCode: 'GB', currencySymbol: '£', currencyCode: 'GBP', affordabilityEnabled: !voice, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, roastLevel: undefined, shoppingListAttached: false, shoppingContext: null, coachIntensity: norm(run.intensity), solonCharacter: run.character, roastSwearing: run.swear === true, languageDirective: '', now: Date.parse('2026-10-14T12:00:00Z'), clientCaps: voice ? null : ['envelope.v1', 'type.chat', 'verdict.v1', 'affordability_result.v1'], userSignals: null, chipId: null };
  let sha = null; try { sha = crypto.createHash('sha256').update(b.buildAtlasRequest(input, { model: 'gemini-3.8-flash' }).systemInstruction).digest('hex').slice(0, 12); } catch (e) { sha = `ERR ${e.message.slice(0, 40)}`; }
  if (sha === r.prompt_sha) same++; else diff.push(`${r.run_id}: recorded ${r.prompt_sha} rebuilt ${sha}`);
}
console.log(`${dir}: first turns ${rows.length}, prompt hash identical ${same}, different ${diff.length}`); for (const d of diff.slice(0, 50)) console.log('  ' + d);
