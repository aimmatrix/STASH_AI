// adhoc-email — one-shot, named email campaigns to an EXPLICIT list of users.
//
// Why this exists (2026-09-21 user audit, docs/audits/user-behavior-2026-09-21):
//   • 70% of active users run iOS builds below 2.2.4 and can never receive an
//     OTA fix. The only channel into those devices is email, and the cohort
//     can only be built from PostHog ($app_build), not from the DB — so the
//     caller passes user_ids in.
//   • The 17 Sep win-back email walked six dormant users into the 18 Sep
//     launch crash. They deserve a personal note, not another drip touch.
//
// Deliberately NOT a cron. Fired by a human with the derived cron bearer:
//   Authorization: <public.cron_bearer('adhoc-email')>
//
// Body:
//   { "campaign": "crash_apology" | "update_ios" | "no_expense_backlog" | "pro_ending" | "finish_setup_pro" | "pro_offer" | "first_scan_free",
//     "user_ids": ["<uuid>", ...],      // required except for fixed-list / live-cohort campaigns
//     "dry_run": true,                  // resolve + report, send nothing
//     "only_user_id": "<uuid>",         // preview to ONE inbox (repeatable; bypasses the cohort list)
//     "limit": 80 }                     // cap this run; re-fire to continue (already-sent are skipped)
//
// Compliance lives in _shared/email.ts, not here: suppression list, consent,
// confirmed address, the 7-day marketing cap, unsubscribe link and the
// lifecycle_messages once-guard are all enforced by sendRawProductEmail.
// Rate: batches of 2 with a pause — Resend's documented
// limit is 2 req/s and a 10-wide batch failed 11 of 48 on 2026-09-21.

import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';
import { FOUNDER_SIGNATURE } from '../_shared/emailLayout.ts';
import type { EmailClass } from '../_shared/emailTemplates.ts';
import {
    capBlocksSend, capIgnoredTouchKeys, capLookbackStartIso, isCapExempt, isMissingColumnError, postgrestInList,
} from '../_shared/emailPolicy.ts';

const FN_NAME = 'adhoc-email';
const APP_URL = 'https://stashai.co.uk';
const APP_STORE_URL = 'https://apps.apple.com/app/id6760971684';
const BATCH_SIZE = 2;
const BATCH_PAUSE_MS = 1100;
const MAX_RECIPIENTS = 500;
// Drawn as the sign-off under the button by _shared/emailLayout.ts.
const SIGNATURE = FOUNDER_SIGNATURE;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Owner / demo / QA accounts. They can still be reached via only_user_id
// (that is how a preview lands in your own inbox) but never by a campaign list.
const INTERNAL_USER_IDS = new Set([
    '73d332d3-fa1c-4d4a-a58a-245857dde35a', // owner
    '9dd6c1e2-a756-40f2-9029-095690f49cf9', // owner
    '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', // demo@testing
    '742ac0fd-0d94-43b5-8c7d-52c95d5515ed', // QA
    '8f74438b-8b92-4635-b293-00e6943c8225', // QA
]);

// The two paying users in the crash cohort get an extra paragraph.
const PAYER_USER_IDS = new Set([
    'a4fc2d64-c5aa-4c9a-a55a-2ff3b967348d',
    '04ba256c-4876-4fce-853d-26afb3afe0d9',
]);

interface Recipient {
    id: string;
    email: string | null;
    confirmed: boolean;
    nickname: string | null;
    fullName: string | null;
}

interface Copy {
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
}

interface Campaign {
    touchKey: string;
    emailClass: EmailClass;
    /** When set, the body's user_ids are ignored and this list is used. */
    fixedUserIds?: string[];
    /** When set, the body's user_ids are ignored and the cohort is read live. */
    resolveCohort?: (supabase: ServiceClient) => Promise<string[]>;
    /** A reason the campaign cannot run yet (e.g. missing config), or null. Checked before previews too. */
    preflight?: () => string | null;
    build: (r: Recipient) => Copy;
}

type ServiceClient = ReturnType<typeof createServiceClient>;

// ── Free-Pro promo ending (1 Oct 2026 00:00 UTC = 01:00 BST) ─────────────
// Payers and open-ended comped accounts keep Pro, so "your free Pro ends" is
// false for them: both are excluded, same rule as the promo-expiry push.
async function nonPayerIds(supabase: ServiceClient): Promise<Set<string>> {
    const [{ data: payers, error: payErr }, { data: comped, error: compErr }] = await Promise.all([
        supabase.from('recurring_payments').select('user_id').eq('source', 'stash_pro'),
        supabase.from('profiles').select('id').eq('is_pro', true).is('subscription_current_period_end', null),
    ]);
    // Fail closed: a missing exclusion list would tell a paying customer
    // their Pro is ending.
    if (payErr || compErr) throw new Error(`exclusion lookup failed: ${payErr?.message ?? compErr?.message}`);
    return new Set([...(payers ?? []).map((p) => p.user_id as string), ...(comped ?? []).map((p) => p.id as string)]);
}

async function onboardingCohort(supabase: ServiceClient, completed: boolean): Promise<string[]> {
    const { data, error } = await supabase.from('profiles').select('id').eq('has_completed_onboarding', completed);
    if (error) throw new Error(`cohort lookup failed: ${error.message}`);
    const excluded = await nonPayerIds(supabase);
    return (data ?? []).map((p) => p.id as string).filter((id) => !excluded.has(id));
}

// Accounts that have never logged a transaction. PostgREST caps a response at
// 1000 rows, and a truncated "logged" set would mail people who HAVE logged, so
// both lists are paged. Payers and comped Pro are left out: "your first scan is
// free" means nothing to them.
async function pageAll(supabase: ServiceClient, table: string, column: string): Promise<string[]> {
    const out: string[] = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from(table).select(column)
            .order(column, { ascending: true }).range(from, from + 999);
        if (error) throw new Error(`cohort lookup failed: ${error.message}`);
        const rows = (data ?? []) as unknown as Record<string, string>[];
        out.push(...rows.map((row) => row[column]));
        if (rows.length < 1000) return out;
    }
}

async function neverLoggedCohort(supabase: ServiceClient): Promise<string[]> {
    const [profileIds, loggedIds] = await Promise.all([
        pageAll(supabase, 'profiles', 'id'),
        pageAll(supabase, 'transactions', 'user_id'),
    ]);
    const logged = new Set(loggedIds);
    const excluded = await nonPayerIds(supabase);
    return Array.from(new Set(profileIds)).filter((id) => !logged.has(id) && !excluded.has(id));
}

// ── Promo-end offer (first month at the student price) ──────────────────
// The App Store offer code is created by hand in App Store Connect and its
// text set as the PROMO_OFFER_CODE secret; until then the campaign refuses to
// run, so no email can link to a code that does not exist.
const PROMO_END_ISO = '2026-10-01T00:00:00Z';

function promoOfferCode(): string | null {
    const code = (Deno.env.get('PROMO_OFFER_CODE') ?? '').trim();
    return /^[A-Z0-9]{4,64}$/.test(code) ? code : null;
}

function promoOfferUrl(): string {
    const code = promoOfferCode();
    if (!code) throw new Error('PROMO_OFFER_CODE not set');
    return `https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=${encodeURIComponent(code)}`;
}

// Onboarded accounts that had the free-Pro promo and are not Pro now. Anyone
// still holding Pro (a payer, a comped account, a referral or creator month
// that is still running) is left out, as are accounts made after the promo.
async function promoOfferCohort(supabase: ServiceClient): Promise<string[]> {
    const { data, error } = await supabase
        .from('profiles')
        .select('id, is_pro, subscription_current_period_end, created_at')
        .eq('has_completed_onboarding', true)
        .lt('created_at', PROMO_END_ISO);
    if (error) throw new Error(`cohort lookup failed: ${error.message}`);
    const excluded = await nonPayerIds(supabase);
    const now = Date.now();
    return (data ?? [])
        .filter((p) => {
            const end = p.subscription_current_period_end ? Date.parse(p.subscription_current_period_end as string) : null;
            const proNow = p.is_pro === true && (end === null || end > now);
            return !proNow;
        })
        .map((p) => p.id as string)
        .filter((id) => !excluded.has(id));
}

function safeBuild(campaign: Campaign, r: Recipient): Copy | { error: string } {
    try {
        return campaign.build(r);
    } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
    }
}

function greeting(r: Recipient): string {
    const nick = (r.nickname ?? '').trim();
    if (nick.length > 0) return `Hi ${nick},`;
    const full = (r.fullName ?? '').trim();
    if (full.length > 0) return `Hi ${full.split(/\s+/)[0]},`;
    return 'Hi,';
}

const CAMPAIGNS: Record<string, Campaign> = {
    // Six people: four who opened the app in the bad-OTA window on 18 Sep and
    // never came back, plus the two payers who were on 2.2.6 through it.
    // Transactional: this is an incident notice about their own service, not
    // marketing, so it must reach the one person who opted out of lifecycle mail.
    crash_apology: {
        touchKey: 'adhoc:crash_apology:2026-09',
        emailClass: 'transactional',
        fixedUserIds: [
            '346740eb-77b2-4fdc-8819-76bcc0460ded', // rimisuleiman4
            '93202987-fb97-492b-9f6e-98cc96ac7c2a', // syruplovingmaryam
            'ebcd2fb9-1e3b-4ba8-b97e-623366568cf1', // daberennankwocha
            '48b90b66-78b1-4b38-8f8f-1cf8d110106e', // zabdullahi228 (signed up inside the window)
            'a4fc2d64-c5aa-4c9a-a55a-2ff3b967348d', // dikkojunaid21 (payer)
            '04ba256c-4876-4fce-853d-26afb3afe0d9', // jd8b6sttg2 (payer)
        ],
        build: (r) => {
            const paragraphs = [
                `${greeting(r)} on Thursday 18 September you opened Stash right after an update, and the next time you launched it, it crashed. That was our fault: a bad build setting on our side, nothing on your phone. It was fixed by 4:25pm UK time the same day.`,
                "Everything you had in Stash is still there. If it is still misbehaving for you, reply to this email and I will sort it personally.",
            ];
            if (PAYER_USER_IDS.has(r.id)) {
                paragraphs.push(
                    "You pay for Stash Pro, and Thursday is not the service you paid for. If you would rather not continue, reply and I will cancel and refund the month, no questions.",
                );
            }
            paragraphs.push(SIGNATURE);
            return {
                subject: 'Sorry about Thursday',
                heading: 'That crash was ours',
                paragraphs,
                cta: 'Open Stash',
                ctaUrl: APP_URL,
            };
        },
    },

    // iOS users on native builds < 2.2.4 (build 129): OTA can never reach them.
    // The list comes from scripts/email/build-cohort.mjs (PostHog $app_build).
    update_ios: {
        touchKey: 'adhoc:update_ios:2026-09',
        emailClass: 'marketing',
        build: (r) => ({
            subject: 'Your Stash is a few updates behind',
            heading: 'Update Stash from the App Store',
            paragraphs: [
                `${greeting(r)} the version of Stash on your phone can no longer receive our fixes. Everything shipped since the summer is waiting in the App Store: the faster set-up, the redesigned add-expense screen, Solon's characters, and the notification fixes.`,
                'It takes about a minute: open the App Store, search for Stash AI, tap Update. Your account and everything in it stay exactly as they are.',
                SIGNATURE,
            ],
            cta: 'Update in the App Store',
            ctaUrl: APP_STORE_URL,
        }),
    },

    // Accounts at least 18 days old that never logged a real expense. The ids
    // come from public.get_no_expense_backlog(now()) INSIDE the invoking SQL
    // statement (scripts/lifecycle/no-expense-backlog.sql), so they are
    // re-checked at send time by construction. Marketing: consent, the 7-day
    // cap and the unsubscribe link apply. Send date 9 Oct (D7), after the cap
    // from the 1 Oct win-back lifts.
    no_expense_backlog: {
        touchKey: 'adhoc:no_expense_backlog:2026-10',
        emailClass: 'marketing',
        build: (r) => ({
            subject: "We noticed you haven't logged anything yet",
            heading: 'Your first log takes 10 seconds',
            paragraphs: [
                `${greeting(r)} Stash now works out how much you have a day. Type what you spent, or screenshot your banking app.`,
                'Update the app, log today, and see how much you have a day until your next payment.',
                SIGNATURE,
            ],
            cta: 'Update Stash',
            ctaUrl: APP_STORE_URL,
        }),
    },

    // Accounts that never logged a transaction (55 on 7 Oct, 9 of them
    // finished onboarding). A non-Pro account has one lifetime screenshot scan;
    // this tells them so and shows the fastest way to use it. Marketing: the
    // 7-day cap, consent and unsubscribe link apply.
    first_scan_free: {
        touchKey: 'adhoc:first_scan_free:2026-10',
        emailClass: 'marketing',
        resolveCohort: neverLoggedCohort,
        build: (r) => ({
            subject: 'Your first screenshot scan is free',
            heading: 'Log today in one screenshot',
            paragraphs: [
                `${greeting(r)} you set up Stash but have not logged anything yet. Here is the quickest way to start, and your first scan is on us.`,
                "Take a screenshot of today's activity in your bank app and add it to Stash. It logs every transaction for you, and you check them before anything is saved.",
                SIGNATURE,
            ],
            cta: 'Open Stash',
            ctaUrl: APP_URL,
        }),
    },

    // Everyone who finished onboarding and does not pay: the promo ends, and
    // here are the Pro features worth trying before it does. Picks avoid the
    // three already sent in tips-announce-email (nearby food, notifications,
    // goals with Atlas) and anything behind a hidden flag (bank linking).
    pro_ending: {
        touchKey: 'adhoc:pro_ending:2026-09',
        emailClass: 'marketing',
        resolveCohort: (supabase) => onboardingCohort(supabase, true),
        build: (r) => ({
            subject: 'Free Pro ends on 30 September',
            heading: 'A few days of free Pro left',
            paragraphs: [
                `${greeting(r)} every Pro feature in Stash has been free for everyone since the summer. That ends at midnight on 30 September. Before it does, here are four things worth a go:`,
                '1. Screenshot your bank app. Take a screenshot of your recent transactions, add it to Stash, and it logs every one for you. You check them before anything is saved.',
                '2. Call Solon. Tap the call button and talk your money through out loud: "can I afford a night out on Friday?", "where did it all go this month?" It answers like a person, not a spreadsheet.',
                '3. Ask "what if?". The time-travel simulator shows what happens to your money if you cut takeaways, take a new job, or save £20 more a week.',
                '4. Scan a receipt to split it. After a group meal, snap the receipt and Stash itemises it: who had what, with service shared fairly.',
                'After 30 September, logging your spending, budgets, splitting bills and 5 Atlas chats a day stay free. Everything you have set up stays where it is. If Pro has earned its place, you can keep it from inside the app.',
                SIGNATURE,
            ],
            cta: 'Open Stash',
            ctaUrl: APP_URL,
        }),
    },

    // Accounts still sitting in onboarding. 47 of them got finish-signup-email
    // ("our fault") on 21 Sep and still have not finished, so this one does not
    // repeat the apology: it gives them a reason to come back this week.
    finish_setup_pro: {
        touchKey: 'adhoc:finish_setup_pro:2026-09',
        emailClass: 'marketing',
        resolveCohort: (supabase) => onboardingCohort(supabase, false),
        build: (r) => ({
            subject: 'Your Stash account is one minute from ready',
            heading: 'Finish setting up while Pro is free',
            paragraphs: [
                `${greeting(r)} you made a Stash account but have not finished setting it up yet. It takes about a minute: tell Stash what comes in each month, and it works out what you can safely spend each day.`,
                'Every Pro feature is free for everyone until midnight on 30 September, so this week is the best time to try it: screenshot your bank app and Stash logs the spending for you, or call Solon and ask it anything about your money.',
                'If something stopped you last time, just reply. It comes to me.',
                SIGNATURE,
            ],
            cta: 'Finish setting up',
            ctaUrl: APP_URL,
        }),
    },

    // Free Pro ended on 30 Sept. One offer to the people who used it: the
    // first month at the student price through an App Store offer code. Send
    // on or after 4 Oct (7 days after pro_ending); the 30-day campaign cap in
    // _shared/emailPolicy.ts blocks it unless the owner exempts this key.
    pro_offer: {
        touchKey: 'adhoc:pro_offer:2026-10',
        emailClass: 'marketing',
        resolveCohort: promoOfferCohort,
        preflight: () => (promoOfferCode() ? null : 'promo_offer_code_not_set'),
        build: (r) => ({
            subject: "We don't want to see you go",
            heading: 'Keep Pro for £3.99',
            paragraphs: [
                `${greeting(r)} your free Pro ended on 30 September. Everything you set up is still in Stash, and logging your spending, budgets and 5 Atlas messages a day stay free.`,
                'If Pro was useful, we would like you to keep it: your first month is £3.99, the price we charge students. After that it is £6.99 a month, and you can cancel any time in your App Store settings.',
                'The button opens the App Store with your offer filled in. It runs until 15 October. Prices are for the UK; other countries see their local price.',
                SIGNATURE,
            ],
            cta: 'Keep Pro for £3.99',
            ctaUrl: promoOfferUrl(),
        }),
    },
};

type Body = {
    campaign?: string;
    user_ids?: unknown;
    dry_run?: boolean;
    only_user_id?: string;
    /** Send to at most this many not-yet-sent recipients; re-fire to continue. */
    limit?: number;
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN_NAME);
    if (authFail) return authFail;

    let body: Body = {};
    try {
        body = (await req.json()) as Body;
    } catch {
        return json({ error: 'bad_json' }, 400);
    }

    const campaign = body.campaign && Object.prototype.hasOwnProperty.call(CAMPAIGNS, body.campaign)
        ? CAMPAIGNS[body.campaign]
        : undefined;
    if (!campaign) {
        return json({ error: 'unknown_campaign', campaigns: Object.keys(CAMPAIGNS) }, 400);
    }
    const notReady = campaign.preflight?.() ?? null;
    if (notReady) return json({ error: notReady }, 400);

    // ── Resolve the id list ───────────────────────────────────────────────
    let ids: string[];
    if (body.only_user_id) {
        // A preview is for putting the copy in YOUR inbox. It bypasses the
        // campaign list and clears the once-guard for that user, so it must
        // never be pointed at a real recipient — that would be a real send plus
        // a wiped proof-of-send. Internal accounts only.
        if (!UUID_RE.test(body.only_user_id)) return json({ error: 'bad_only_user_id' }, 400);
        if (!INTERNAL_USER_IDS.has(body.only_user_id)) {
            return json({ error: 'preview_internal_only', internal: [...INTERNAL_USER_IDS] }, 400);
        }
        ids = [body.only_user_id];
    } else if (campaign.fixedUserIds) {
        ids = campaign.fixedUserIds;
    } else if (campaign.resolveCohort) {
        try {
            ids = await campaign.resolveCohort(createServiceClient());
        } catch (err) {
            console.error(`[${FN_NAME}] cohort failed:`, err instanceof Error ? err.message : String(err));
            return json({ error: 'cohort_failed' }, 500);
        }
        if (ids.length > MAX_RECIPIENTS) return json({ error: 'too_many', max: MAX_RECIPIENTS }, 400);
    } else {
        if (!Array.isArray(body.user_ids) || body.user_ids.length === 0) {
            return json({ error: 'user_ids_required', hint: 'run scripts/email/build-cohort.mjs' }, 400);
        }
        const bad = body.user_ids.filter((v) => typeof v !== 'string' || !UUID_RE.test(v));
        if (bad.length > 0) return json({ error: 'bad_user_ids', bad: bad.slice(0, 5) }, 400);
        ids = Array.from(new Set(body.user_ids as string[]));
        if (ids.length > MAX_RECIPIENTS) return json({ error: 'too_many', max: MAX_RECIPIENTS }, 400);
    }

    const preview = !!body.only_user_id;
    const candidates = preview ? ids : ids.filter((id) => !INTERNAL_USER_IDS.has(id));
    if (candidates.length === 0) {
        return json({ error: 'no_candidates', requested: ids.length, internal_skipped: ids.length }, 400);
    }

    // ── Resolve recipients: email lives on auth.users, names on profiles ──
    const supabase = createServiceClient();
    const admin = supabase.auth.admin;

    const { data: profileRows, error: profileError } = await supabase
        .from('profiles')
        .select('id, nickname, full_name')
        .in('id', candidates);
    if (profileError) {
        console.error(`[${FN_NAME}] profiles lookup failed:`, profileError.message);
        return json({ error: 'profiles_failed', detail: profileError.message }, 500);
    }
    const profileById = new Map((profileRows ?? []).map((p) => [p.id as string, p]));

    // Admin lookups in chunks of 10: the caller's pg_net request has a finite
    // timeout, and 50+ serial round trips ahead of the send loop would eat it.
    const recipients: Recipient[] = [];
    const missing: string[] = [];
    const LOOKUP_CHUNK = 10;
    for (let i = 0; i < candidates.length; i += LOOKUP_CHUNK) {
        const chunk = candidates.slice(i, i + LOOKUP_CHUNK);
        const looked = await Promise.all(chunk.map(async (id) => ({ id, res: await admin.getUserById(id) })));
        for (const { id, res } of looked) {
            if (res.error || !res.data?.user) {
                missing.push(id);
                continue;
            }
            const p = profileById.get(id);
            recipients.push({
                id,
                email: res.data.user.email ?? null,
                confirmed: !!res.data.user.email_confirmed_at,
                nickname: (p?.nickname as string | null) ?? null,
                fullName: (p?.full_name as string | null) ?? null,
            });
        }
    }

    // Never mail an address its owner has not confirmed (the audit found
    // unconfirmed sign-ups receiving marketing). sendRawProductEmail now also
    // refuses unconfirmed marketing, but filtering here keeps the dry run's
    // would_send honest and covers the transactional crash notice too.
    const sendable = recipients.filter((r) => r.confirmed && !!r.email);
    const unconfirmed = recipients.filter((r) => !r.confirmed || !r.email).map((r) => r.id);

    // ── Dry run: the resolved list, plus the live state the send gate checks ──
    // Suppression and the once guard for every campaign; for marketing also
    // consent and the marketing cap (7 days, 30 between campaigns; same query
    // and decision as _shared/email.ts's isMarketingCapped), so would_send is
    // who the real send would reach.
    if (body.dry_run) {
        const emails = sendable.map((r) => r.email!.toLowerCase());
        const sendableIds = sendable.map((r) => r.id);
        const isMarketing = campaign.emailClass === 'marketing';
        const checkCap = isMarketing && !isCapExempt(campaign.touchKey);
        const now = Date.now();
        const none = Promise.resolve({ data: [] as Record<string, unknown>[], error: null });
        const [{ data: supp }, { data: prior }, prefsRes, capRes] = await Promise.all([
            supabase.from('email_suppressions').select('email').in('email', emails),
            supabase.from('lifecycle_messages').select('user_id')
                .eq('touch_key', campaign.touchKey).eq('channel', 'email').in('user_id', sendableIds),
            isMarketing
                ? supabase.from('user_notification_prefs').select('user_id, notify_lifecycle_email').in('user_id', sendableIds)
                : none,
            checkCap
                ? supabase.from('lifecycle_messages').select('user_id, touch_key, sent_at')
                    .eq('channel', 'email')
                    .eq('email_class', 'marketing')
                    .gt('sent_at', capLookbackStartIso(campaign.touchKey, now))
                    .not('touch_key', 'in', postgrestInList(capIgnoredTouchKeys(campaign.touchKey)))
                    .in('user_id', sendableIds)
                : none,
        ]);
        if (prefsRes.error) {
            return json({ error: 'dry_run_consent_lookup_failed', detail: prefsRes.error.message }, 500);
        }
        if (capRes.error && !isMissingColumnError(capRes.error)) {
            return json({ error: 'dry_run_cap_lookup_failed', detail: capRes.error.message }, 500);
        }
        const suppressed = new Set((supp ?? []).map((s) => (s.email as string).toLowerCase()));
        const alreadySent = new Set((prior ?? []).map((p) => p.user_id as string));
        const optedOut = new Set((prefsRes.data ?? [])
            .filter((p) => p.notify_lifecycle_email === false)
            .map((p) => p.user_id as string));
        const capRows = new Map<string, { touch_key: string; sent_at: string }[]>();
        for (const row of capRes.error ? [] : (capRes.data ?? [])) {
            const list = capRows.get(row.user_id as string) ?? [];
            list.push({ touch_key: row.touch_key as string, sent_at: row.sent_at as string });
            capRows.set(row.user_id as string, list);
        }
        const capped = new Set([...capRows].filter(([, rows]) => capBlocksSend(campaign.touchKey, rows, now)).map(([id]) => id));
        const blocked = (r: Recipient) =>
            suppressed.has(r.email!.toLowerCase()) || alreadySent.has(r.id) || optedOut.has(r.id) || capped.has(r.id);
        return json({
            dry_run: true,
            campaign: body.campaign,
            touch_key: campaign.touchKey,
            requested: ids.length,
            internal_skipped: ids.length - candidates.length,
            missing,
            unconfirmed,
            // Ids, never addresses: this body is stored in net._http_response
            // (pg_net callers) and read into operator transcripts.
            would_send: sendable
                .filter((r) => !blocked(r))
                .map((r) => ({ id: r.id, greeting: greeting(r) })),
            suppressed: sendable.filter((r) => suppressed.has(r.email!.toLowerCase())).map((r) => r.id),
            already_sent: sendable.filter((r) => alreadySent.has(r.id)).map((r) => r.id),
            opted_out: sendable.filter((r) => optedOut.has(r.id)).map((r) => r.id),
            // Another counted marketing email inside the cap window: the real
            // send answers 'capped' for these until it lifts.
            would_be_capped: sendable.filter((r) => capped.has(r.id)).map((r) => r.id),
            cap_checked: checkCap && !capRes.error,
            sample_copy: sendable[0] ? safeBuild(campaign, sendable[0]) : null,
        });
    }

    // A preview must stay repeatable while copy is iterated: clear the
    // once-guard row for that one user so the send is not reported as
    // 'already_sent' (same trick as finish-signup-email).
    if (preview) {
        await supabase
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', body.only_user_id!)
            .eq('touch_key', campaign.touchKey)
            .eq('channel', 'email');
    }

    // Skip anyone already sent before pacing, so a re-fire after a chunked or
    // timed-out run spends its time budget on new recipients only.
    let toSend = sendable;
    if (!preview) {
        const { data: prior } = await supabase.from('lifecycle_messages').select('user_id')
            .eq('touch_key', campaign.touchKey).eq('channel', 'email').in('user_id', sendable.map((r) => r.id));
        const done = new Set((prior ?? []).map((p) => p.user_id as string));
        toSend = sendable.filter((r) => !done.has(r.id));
    }
    const limit = typeof body.limit === 'number' && body.limit > 0 ? Math.floor(body.limit) : undefined;
    const remaining = limit ? Math.max(0, toSend.length - limit) : 0;
    if (limit) toSend = toSend.slice(0, limit);

    // ── Send in batches of 2 ──────────────────────────────────────────────
    const results: Partial<Record<SendResult, number>> = {};
    const tally = (k: SendResult) => { results[k] = (results[k] ?? 0) + 1; };

    for (let i = 0; i < toSend.length; i += BATCH_SIZE) {
        const batch = toSend.slice(i, i + BATCH_SIZE);
        const outcomes = await Promise.all(batch.map(async (r): Promise<SendResult> => {
            try {
                const copy = campaign.build(r);
                return await sendRawProductEmail({
                    supabase,
                    userId: r.id,
                    email: r.email,
                    subject: copy.subject,
                    heading: copy.heading,
                    paragraphs: copy.paragraphs,
                    cta: copy.cta,
                    ctaUrl: copy.ctaUrl,
                    touchKey: campaign.touchKey,
                    emailClass: campaign.emailClass,
                    once: true,
                });
            } catch (err) {
                console.error(`[${FN_NAME}] send error for ${r.id}:`, err instanceof Error ? err.message : String(err));
                return 'send_failed';
            }
        }));
        outcomes.forEach(tally);
        if (i + BATCH_SIZE < toSend.length) await sleep(BATCH_PAUSE_MS);
    }

    console.log(`[${FN_NAME}] ${body.campaign} complete`, JSON.stringify({ total: toSend.length, unconfirmed: unconfirmed.length, missing: missing.length, ...results }));
    return json({ ok: true, campaign: body.campaign, preview, total: toSend.length, remaining, unconfirmed, missing, results });
});
