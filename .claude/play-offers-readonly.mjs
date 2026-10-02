// READ-ONLY. Lists Play subscriptions, base plans, offers (tags, phases, eligibility). Usage (from STASH_AI-main): node .claude/play-offers-readonly.mjs ./google-play-service-account.json
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
const key = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pkg = 'com.ammadd04.stashai';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 })}`;
const sig = createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
const tok = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }) })).json();
if (!tok.access_token) { console.log('token error:', tok.error, tok.error_description); process.exit(1); }
const get = async p => { const r = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/${p}`, { headers: { authorization: `Bearer ${tok.access_token}` } }); return { status: r.status, body: await r.json() }; };
const subs = await get('subscriptions');
if (subs.status !== 200) { console.log('subscriptions:', subs.status, subs.body?.error?.message); process.exit(1); }
for (const s of subs.body.subscriptions ?? []) {
  console.log(`SUB ${s.productId} archived=${!!s.archived}`);
  for (const bp of s.basePlans ?? []) {
    console.log(`  BASE ${bp.basePlanId} state=${bp.state} period=${bp.autoRenewingBasePlanType?.billingPeriodDuration ?? bp.prepaidBasePlanType?.billingPeriodDuration} tags=${JSON.stringify((bp.offerTags ?? []).map(t => t.tag))}`);
    const offers = await get(`subscriptions/${s.productId}/basePlans/${bp.basePlanId}/offers`);
    if (offers.status !== 200) { console.log('    offers:', offers.status, offers.body?.error?.message); continue; }
    for (const o of offers.body.subscriptionOffers ?? []) {
      const el = o.targeting ? Object.keys(o.targeting).join('|') : 'none';
      const phases = (o.phases ?? []).map(p => `${p.duration}x${p.recurrenceCount}:${p.regionalConfigs?.[0]?.free ? 'free' : p.regionalConfigs?.[0]?.relativeDiscount != null ? 'disc' + p.regionalConfigs[0].relativeDiscount : p.regionalConfigs?.[0]?.price ? 'price' : '?'}`);
      console.log(`    OFFER ${o.offerId} state=${o.state} eligibility=${el}${o.targeting?.acquisitionRule ? JSON.stringify(o.targeting.acquisitionRule) : ''} tags=${JSON.stringify((o.offerTags ?? []).map(t => t.tag))} phases=${JSON.stringify(phases)}`);
    }
  }
}
