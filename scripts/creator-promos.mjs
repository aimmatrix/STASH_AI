#!/usr/bin/env node
// Trusted operator tool for creator promo codes. Service credentials never
// enter the app or its bundle. Every command is a dry run unless --apply.
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const CREATOR_PROMOS_LAUNCH_ISO = '2026-10-01T00:00:00Z';
const CREATOR_PROMOS_LAUNCH_MS = Date.parse(CREATOR_PROMOS_LAUNCH_ISO);
const APP_STORE_APP_ID = '6760971684';
const storeRedeemLink = code => `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_APP_ID}&code=${encodeURIComponent(code)}`;

const { values: flags, positionals } = parseArgs({ allowPositionals: true, options: {
  name: { type: 'string' }, code: { type: 'string' }, contact: { type: 'string' },
  'creator-id': { type: 'string' }, mode: { type: 'string' }, limit: { type: 'string' },
  expires: { type: 'string' }, 'starts-at': { type: 'string' },
  'apple-code': { type: 'string' }, 'apple-offer': { type: 'string' }, 'apple-product': { type: 'string' },
  'apple-trial-verified': { type: 'boolean' }, 'no-renew-verified': { type: 'boolean' }, gift: { type: 'boolean' },
  'play-product': { type: 'string' }, 'play-option': { type: 'string' }, 'play-offer': { type: 'string' },
  'play-trial-verified': { type: 'boolean' }, 'gift-days': { type: 'string' }, 'trial-days': { type: 'string' },
  creator: { type: 'string' }, 'offer-ref': { type: 'string' },
  activate: { type: 'boolean' }, apply: { type: 'boolean' }, help: { type: 'boolean' },
} });
const command = positionals[0];
// Day-based store trials the app can word and Apple offers. 14 is left out on purpose:
// the Arabic plural needs different wording above ten.
const TRIAL_DAYS_ALLOWED = [3, 7];
const help = `Creator promo operations (dry run unless --apply). An offer is ONE MONTH of Pro unless it sets its own length.

Renewing trial (default; store-billed, renews at the store price unless cancelled):
  issue --name "JSMCC" --code JSMCC --contact "@jsmcc" \\
    --apple-code JSMCC --apple-offer CREATOR1M --apple-product stash_ai_pro_monthly --apple-trial-verified \\
    --play-product stash_ai_pro_monthly --play-option creator-trial --play-offer creator-1m --play-trial-verified \\
    --starts-at 2026-10-01T00:00:00Z --limit 1000 --expires 2026-12-31T00:00:00Z --activate --apply

Renewing trial with its own length (iPhone only; the card-backed 7-day kind, e.g. QUIET):
  issue --name "Quiet" --code QUIET --trial-days 7 \\
    --apple-code QUIET --apple-offer "QUIET 7 day free trial" --apple-product stash_ai_pro_monthly --apple-trial-verified --apply
    (--trial-days is 3 or 7 and needs a FREE offer of that length that an operator redeemed and saw as
     "7 days free, then <price>"; it cannot be combined with Play, and a created code stays a draft until --activate)

Gift (no store billing, ends automatically, never charges):
  issue --name "Maya" --code MAYA --mode gift --gift --activate --apply
  issue --name "Hamzizi" --code HAMZIZI --mode gift --gift --gift-days 7 --activate --apply
    (--gift-days N = a gift of N days instead of one month; server gifts only)
  issue --name "Maya" --code MAYA --mode gift --apple-code MAYA --apple-offer GIFT1M \\
    --apple-product stash_ai_pro_monthly --no-renew-verified --gift --activate --apply

A gift code can be entered from today: the month is banked and starts on
--starts-at. A renewing trial cannot — the store begins it on redemption — so it
stays blocked until then.

  activate --code JSMCC --apply
  pause --code JSMCC --apply
  report --apply

Store offer codes (from 8 Oct; a separate ledger, no in-app claim involved):
  store-code --creator "Sara" --code SARA [--offer-ref "<ASC offer reference name>"] --apply
  store-report --apply
store-code attributes an App Store custom offer code the OWNER already created in
App Store Connect (one offer + one custom code per creator). It reuses the oldest
creator partner with the same name, or creates one. Re-run it with --offer-ref once
store-report shows the reference name under "unmatched". Codes are 3–64 A–Z/0–9.

Optional: --creator-id UUID (add a code to an existing agreed partner), --contact handle/email,
--limit 1000 (default), --expires ISO_DATE, --starts-at ISO_DATE. Issue creates a draft
unless --activate is supplied. Creator offers cannot start before 2026-10-01T00:00:00Z,
when the current all-Pro promotion ends.

Trial mode: App Store codes must FIRST exist under a FREE, 1 MONTH, auto-renewing
introductory/offer-code offer in App Store Connect; --apple-trial-verified attests an
operator redeemed it and saw "1 month free, then <price>". Play codes need the base plan
product, subscription option id and offer id of a 1-month free-trial offer;
--play-trial-verified attests the same for Google Play.
Gift mode: the App Store offer must be FREE, 1 MONTH with auto-renew DISABLED
(--no-renew-verified attests you tested exactly that); --gift enables the no-payment
server gift, which is served on every platform (iPhone included) unless this code
also has a verified Apple no-renew offer. Keep store limits aligned with --limit.

Environment: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server/operator only).
Optional defaults: CREATOR_APPLE_OFFER_REFERENCE, CREATOR_APPLE_PRODUCT_ID.
Pausing here stops in-app claims. Also deactivate the code in App Store Connect / Play.
This tool never sends outreach, changes store billing, or creates store codes.`;

/** Reusable defaults are a footgun when they are stale: say so out loud. */
function envDefault(name, flag) {
  // Operator flags intentionally select from named environment defaults.
  // eslint-disable-next-line expo/no-dynamic-env-var
  const value = process.env[name];
  if (value) console.warn(`Using ${name}="${value}" from the environment for --${flag}.`);
  return value;
}

function issueOptions() {
  if (!flags.name?.trim() && !flags['creator-id']) throw new Error('--name or --creator-id is required.');
  const mode = flags.mode ?? 'trial';
  if (!['trial', 'gift'].includes(mode)) throw new Error('--mode must be trial (default) or gift.');
  const limit = Number(flags.limit ?? 1000);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) throw new Error('--limit must be 1–1000000.');
  for (const key of ['expires', 'starts-at']) {
    if (flags[key] && !Number.isFinite(Date.parse(flags[key]))) throw new Error(`Invalid --${key} date.`);
  }
  if (flags['starts-at'] && Date.parse(flags['starts-at']) < CREATOR_PROMOS_LAUNCH_MS) {
    throw new Error(`--starts-at cannot be before ${CREATOR_PROMOS_LAUNCH_ISO}; the all-Pro promotion is still active.`);
  }
  const startsAt = flags['starts-at'] ??
    new Date(Math.max(Date.now(), CREATOR_PROMOS_LAUNCH_MS)).toISOString();
  const options = {
    creator_id: flags['creator-id'], contact: flags.contact,
    status: flags.activate ? 'active' : 'draft',
    offer_mode: mode === 'trial' ? 'renewing_trial' : 'gift',
    redemption_limit: limit, expires_at: flags.expires, starts_at: startsAt,
    apple_code: flags['apple-code']?.toUpperCase(),
    apple_offer_reference: flags['apple-offer'] ?? envDefault('CREATOR_APPLE_OFFER_REFERENCE', 'apple-offer'),
    apple_product_id: flags['apple-product'] ?? envDefault('CREATOR_APPLE_PRODUCT_ID', 'apple-product'),
    apple_trial_verified: !!flags['apple-trial-verified'],
    apple_no_renew_verified: !!flags['no-renew-verified'],
    gift_enabled: !!flags.gift,
    play_product_id: flags['play-product'], play_option_id: flags['play-option'], play_offer_id: flags['play-offer'],
    play_trial_verified: !!flags['play-trial-verified'],
    gift_days: flags['gift-days'] === undefined ? undefined : Number(flags['gift-days']),
    trial_days: flags['trial-days'] === undefined ? undefined : Number(flags['trial-days']),
  };
  if (options.trial_days !== undefined) {
    if (mode !== 'trial') throw new Error('--trial-days only applies to a renewing trial (leave off --mode gift).');
    if (!TRIAL_DAYS_ALLOWED.includes(options.trial_days)) throw new Error(`--trial-days must be ${TRIAL_DAYS_ALLOWED.join(' or ')} (leave it off for one month).`);
    // The app only knows how to start a one-month Play phase, so a day-based code would strand Android redeemers as pending.
    if (options.play_product_id || options.play_option_id || options.play_offer_id || options.play_trial_verified) throw new Error('--trial-days is iPhone only; remove the --play-* flags.');
    if (!options.apple_trial_verified) throw new Error('--trial-days needs --apple-trial-verified: an operator must have redeemed the free offer and seen the days and the renewal price.');
  }
  if (options.gift_days !== undefined) {
    if (mode !== 'gift') throw new Error('--gift-days only applies to --mode gift.');
    if (!Number.isInteger(options.gift_days) || options.gift_days < 2 || options.gift_days > 366) throw new Error('--gift-days must be 2–366 (leave it off for one month).');
    // An Apple no-renew offer is a store-side month; only the server gift honours gift_days.
    if (options.apple_no_renew_verified) throw new Error('--gift-days cannot be combined with an Apple no-renew offer.');
  }
  const appleConfigured = options.apple_code && options.apple_offer_reference && options.apple_product_id;
  const playConfigured = options.play_product_id && options.play_option_id && options.play_offer_id;
  if (mode === 'trial') {
    if (options.gift_enabled || options.apple_no_renew_verified) throw new Error('--gift and --no-renew-verified are gift-mode flags. Use --mode gift.');
    if (options.apple_trial_verified && !appleConfigured) throw new Error('--apple-trial-verified requires --apple-code, --apple-offer and --apple-product.');
    if (options.play_trial_verified && !playConfigured) throw new Error('--play-trial-verified requires --play-product, --play-option and --play-offer.');
    if (flags.activate && !options.apple_trial_verified && !options.play_trial_verified) throw new Error('Verify at least one store trial before activation.');
  } else {
    if (options.apple_trial_verified || options.play_trial_verified || playConfigured) throw new Error('Play/trial flags do not apply to gift mode.');
    if (options.apple_no_renew_verified && !appleConfigured) throw new Error('--no-renew-verified requires --apple-code, --apple-offer and --apple-product.');
    if (flags.activate && !options.gift_enabled && !options.apple_no_renew_verified) throw new Error('Configure a delivery method (--gift and/or --no-renew-verified) before activation.');
  }
  return options;
}

function handoff(code, mode, options, status) {
  const length = options.trial_days ? `${options.trial_days} days` : 'one month';
  const terms = mode === 'trial'
    ? `Eligible new users get ${length} of Stash Pro free. It renews at the price shown in their store unless they cancel before the ${options.trial_days ? 'trial' : 'month'} ends.`
    : 'Eligible new users get one month of Stash Pro free, with no automatic charge.';
  // Only promise the platforms this code can actually serve. A trial verified on
  // one store only, or a gift with no Apple offer, would otherwise hand the
  // creator copy telling their audience to redeem somewhere that returns
  // "not available on your device".
  const apple = mode === 'trial' ? options.apple_trial_verified : options.apple_no_renew_verified;
  const play = mode === 'trial' ? options.play_trial_verified : options.gift_enabled;
  // A server gift reaches every platform, not just Android and the web:
  // redeem_creator_promo resolves the delivery from the CODE, so an iPhone that
  // asks for the App Store is served the in-app gift unless this code has its
  // own verified Apple no-renew offer. Saying "does not work on iPhone" here
  // sent creators to tell an almost entirely iOS audience not to bother.
  const where = mode === 'gift'
    ? (options.gift_enabled
        ? (options.apple_no_renew_verified
            ? ' iPhone users confirm the offer in the App Store; everyone else gets the month in the app, with no store step and no card.'
            : ' It works on iPhone, Android and the web: the month is granted in the app, with no store step and no card.')
        : options.apple_no_renew_verified
            ? ' iPhone users confirm the offer in the App Store. This code does not work on Android yet.'
            : ' WARNING: no delivery is configured for this code yet, so nobody can redeem it.')
    : apple && play ? ' iPhone users confirm the offer in the App Store; Android users confirm it in Google Play.'
    : apple ? ' iPhone users confirm the offer in the App Store. This code does not work on Android yet.'
    : play ? ' Android users confirm the offer in Google Play. This code does not work on iPhone yet.'
    : ' WARNING: no store is verified for this code yet, so nobody can redeem it.';
  const starts = new Date(options.starts_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  // Claimable-from and month-starts-on are the same date for a store trial and
  // different for a gift. Apple and Google start a trial the instant it is
  // redeemed, so a trial genuinely cannot be entered before the program opens;
  // a gift is a server-owned window, so it is banked now and begins on the
  // code's own date.
  const when = mode === 'gift'
    ? `It can be entered now, and the free month starts on ${starts}.`
    : (Date.parse(options.starts_at) <= Date.now()
      ? 'It can be entered now.'
      : `It becomes available on ${starts}, after the current all-Pro promotion ends.`);
  // Eligibility is not a footnote: the code is only open to accounts in their
  // first 30 days, so a creator who tells a long-standing follower to use it
  // sends them to a flat refusal. Say it in the copy the creator actually posts.
  const who = ' It is for people in their first 30 days with Stash, which is everyone who joins from your post.';
  return `\nCreator handoff draft:\nYour Stash code is ${code}. ${when} Your audience enters it in the Creator code field while signing up. ${terms}${who}${where}\nStatus: ${status}. Share only after activation and a tested redemption.`;
}

function storeCodeOptions(code) {
  const creator = flags.creator?.trim();
  if (!creator || creator.length > 120) throw new Error('--creator is required (1–120 characters).');
  const offerRef = flags['offer-ref']?.trim() || null;
  if (offerRef && offerRef.length > 200) throw new Error('--offer-ref must be at most 200 characters.');
  return { p_name: creator, p_code: code, p_offer_reference: offerRef };
}

async function main() {
  if (flags.help || !command) { console.log(help); return; }
  if (!['issue', 'activate', 'pause', 'report', 'store-code', 'store-report'].includes(command)) throw new Error('Unknown command. Use --help.');
  const code = flags.code?.trim().toUpperCase();
  // The in-app entry field shows this as its example placeholder; issuing it
  // would hand a real code to everyone who reads the hint.
  if (code === 'CREATOR01') throw new Error('CREATOR01 is the reserved UI placeholder — pick another code.');
  if (command === 'store-code') {
    if (!/^[A-Z0-9]{3,64}$/.test(code ?? '')) throw new Error('Use a 3–64 character store code: A–Z and 0–9.');
  } else if (!['report', 'store-report'].includes(command) && !/^[A-Z0-9]{4,32}$/.test(code ?? '')) throw new Error('Use a 4–32 character code: A–Z and 0–9.');
  const options = command === 'issue' ? issueOptions() : undefined;
  const storeCode = command === 'store-code' ? storeCodeOptions(code) : undefined;
  if (!flags.apply) {
    if (storeCode) {
      console.log(JSON.stringify({ dry_run: true, command, creator: storeCode.p_name, code, offer_reference: storeCode.p_offer_reference, redeem_link: storeRedeemLink(code) }, null, 2));
      console.log('\nThe owner must already have created this custom code under its own offer in App Store Connect.');
    } else console.log(JSON.stringify({ dry_run: true, command, name: flags.name, code, options }, null, 2));
    if (command === 'issue') console.log(handoff(code, flags.mode ?? 'trial', options, options.status));
    console.log('\nReview the details, then add --apply to execute.');
    return;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your operator environment.');
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(parsed.hostname)) throw new Error('Use HTTPS for remote Supabase.');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  if (command === 'store-code') {
    const { data, error } = await client.rpc('register_creator_store_code', storeCode);
    if (error) throw new Error(error.message);
    console.log(JSON.stringify({ code, creator: storeCode.p_name, creator_id: data, offer_reference: storeCode.p_offer_reference, redeem_link: storeRedeemLink(code) }, null, 2));
  } else if (command === 'store-report') {
    const report = await client.from('creator_store_code_report').select('*').order('creator').order('code');
    if (report.error) throw new Error(report.error.message);
    if (!report.data?.length) console.log('Store offer codes: none registered yet (store-code --creator ... --code ... --apply).');
    else { console.log('Store offer codes (production subscriptions per code):'); console.table(report.data); }
    const unmatched = await client.from('store_offer_codes_unmatched').select('*').order('last_seen_at', { ascending: false });
    if (unmatched.error) throw new Error(unmatched.error.message);
    // This is where the first redemption tells us what Apple actually sends.
    if (!unmatched.data?.length) console.log('Unmatched offer codes: none — every production offer code matches a registered code or reference.');
    else { console.log('Unmatched offer codes (register the right one with --offer-ref, or ignore non-creator offers):'); console.table(unmatched.data); }
  } else if (command === 'issue') {
    const { data, error } = await client.rpc('issue_creator_promo', { p_name: flags.name ?? '', p_code: code, p_options: options });
    if (error) throw new Error(error.message);
    console.log(JSON.stringify(data, null, 2));
    console.log(handoff(code, flags.mode ?? 'trial', options, data.status));
  } else if (command === 'report') {
    const promo = await client.from('creator_promo_report').select('*').order('creator');
    if (promo.error) throw new Error(promo.error.message);
    console.log('Codes (all modes):');
    console.table(promo.data);
    const trials = await client.from('creator_trial_report').select('*').order('creator');
    if (trials.error) throw new Error(trials.error.message);
    // An empty table under a heading reads as "nothing happened"; say why.
    if (!trials.data?.length) console.log('Renewing trials (store outcomes): none — no store-billed code has been redeemed.');
    else { console.log('Renewing trials (store outcomes):'); console.table(trials.data); }
  } else {
    const { data, error } = await client.from('creator_promo_codes')
      .update({ status: command === 'pause' ? 'paused' : 'active' }).eq('code', code).select('code,status,offer_mode').single();
    if (error) throw new Error(error.message);
    console.log(JSON.stringify(data));
    if (command === 'pause') console.log('Also deactivate the native code in App Store Connect / Google Play; store redemption URLs remain usable until then.');
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
