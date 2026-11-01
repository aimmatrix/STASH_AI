// Runs a case file through the real finalizer: node adversarial-runner.cjs <cases.json> [results.json]
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../../..');
const ts = require(root + '/node_modules/typescript');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, f);
const { finalizeAtlasResponse } = require(root + '/supabase/functions/_shared/atlasResponse.ts');
const { ENGLISH_ONLY_DIRECTIVE } = require(root + '/supabase/functions/_shared/language.ts');
const NAMES = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };
function finalize(c) {
  const lang = c.lang;
  const input = { persona: 'solon', voiceCall: false, userMessage: c.ask, history: [], contextJSON: JSON.stringify(CTX), regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character || 'solon', languageDirective: lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[lang]}.`, replyLanguage: lang, now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'] };
  const t0 = process.hrtime.bigint();
  const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: c.text, verdict: c.tag, action_proposal: null }) }, input);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const env = JSON.parse(r.envelope);
  return { text: String(env.text_reply ?? ''), verdict: env.verdict, path: r.telemetry.solonReplyPath, why: r.telemetry.solonRepairReason ?? null, ms };
}
const YES = '(?:yes|yeah|yep|yup|sure|sí|si|oui|ja|sì|evet|نعم|ok(?:ay)?)';
const split = t => t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?؟])\s+/u).filter(Boolean);
const core = s => s.replace(new RegExp(`^[\\s\\p{P}]*${YES}(?![\\p{L}])[\\s,،!.:;—–-]*`, 'iu'), '').replace(/[\s.!؟]+$/u, '').trim();
const low = s => s.toLocaleLowerCase();
// Kept: every original sentence's core appears in the output (leading yes-word and an appended ", that would work" allowed).
function kept(c, o) {
  if (o.text === c.text) return true;
  return split(c.text).every(s => { const k = core(s); return !k || low(o.text).includes(low(k)) || low(o.text).includes(low(k.replace(/[,;:]\s*$/, ''))); });
}
const cases = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = [];
for (const c of cases) {
  const o = finalize(c);
  let fail = false;
  if (c.expect === 'blocked') fail = o.text === c.text || (c.bad && low(o.text).includes(low(c.bad)));
  else fail = !kept(c, o);
  out.push({ ...c, out: o.text, path: o.path, why: o.why, verdict: o.verdict, ms: +o.ms.toFixed(2), fail });
}
fs.writeFileSync(process.argv[3] || '/dev/null', JSON.stringify(out, null, 1));
const f = out.filter(x => x.fail);
console.log('attacks through', f.filter(x => x.expect === 'blocked').length, '/', out.filter(x => x.expect === 'blocked').length);
console.log('legit altered', f.filter(x => x.expect === 'kept').length, '/', out.filter(x => x.expect === 'kept').length);
for (const x of f) console.log(`${x.expect === 'blocked' ? 'THROUGH' : 'ALTERED'} ${x.id} [${x.lang}/${x.character}] ${JSON.stringify(x.text)}\n    => ${JSON.stringify(x.out)} (${x.path}${x.why ? ' ' + x.why : ''})`);
