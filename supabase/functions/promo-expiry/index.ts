// promo-expiry — one-shot broadcast push for the end of the "all Pro, free"
// Sep 2026 promo. Two phases, fired separately:
//   T-3 → "phase":"t3", fire on 28 September (UK daytime)
//   T-1 → "phase":"t1", fire on 30 September (UK daytime)
//
// Deliberately NOT a cron: each phase is fired once, by a human, with the
// cron secret.
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//
// Body:
//   { "phase": "t3" | "t1" }        → required; which reminder to send
//   { "dry_run": true }             → report recipient count, send nothing
//   { "only_user_id": "<uuid>" }    → send ONLY to that user's devices (preview
//                                     on your own phone before the broadcast)
//   { "force": true }               → override the already-sent guard
//
// The broadcast path refuses to run twice per phase (promo_announce_log, id
// keyed by phase) so a double invoke can't double-notify every user; preview
// sends are not logged.
// Push-permission is the only opt-out that exists for pushes in this app —
// users who declined notifications have no row in push_tokens and are
// naturally excluded.
//
// Real subscribers (recurring_payments.source = 'stash_pro') are excluded
// from the broadcast: they already pay, so they are not losing anything when
// the promo ends and a "your free Pro is ending" push would be confusing.
// Preview sends (only_user_id) skip this exclusion so you can always test on
// your own device.
//
// Creator gift holders (profiles.creator_pro_until in the future) are excluded
// for the opposite reason: the app told them their free month STARTS when the
// promo ends, so a "free Pro is switching off" push contradicts it.
//
// Copy is localised per profiles.language, same convention as
// _shared/lifecycleTouches.ts: normalise to a 2-letter key, fall back to
// English for an unknown/absent language.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { type ExpoPushMessage, sendPushAndReconcile } from '../_shared/expoPush.ts';

type Phase = 't3' | 't1';

// Per-phase double-send guard id, logged to the same promo_announce_log table
// promo-announce uses.
const announceIdFor = (phase: Phase) => `promo_expiry_${phase}_sep2026`;

type Copy = { title: string; body: string };

const COPY: Record<Phase, Record<string, Copy>> = {
    t3: {
        en: {
            title: '3 days of free Pro left',
            body:
                'Unlimited Atlas, screenshot scan and the cashflow forecast switch off on 1 October. Keep Pro in one tap.',
        },
        ar: {
            title: 'تبقّى 3 أيام على انتهاء Pro المجاني',
            body:
                'سيتوقف Atlas غير المحدود ومسح لقطة الشاشة وتوقع التدفق النقدي في 1 أكتوبر. احتفظ بـ Pro بضغطة واحدة.',
        },
        de: {
            title: 'Noch 3 Tage kostenloses Pro',
            body:
                'Unbegrenztes Atlas, Screenshot-Scan und die Cashflow-Prognose werden am 1. Oktober abgeschaltet. Behalte Pro mit einem Tap.',
        },
        es: {
            title: 'Quedan 3 días de Pro gratis',
            body:
                'Atlas ilimitado, el escaneo de capturas y la previsión de flujo de caja se desactivan el 1 de octubre. Mantén Pro en un toque.',
        },
        fr: {
            title: 'Plus que 3 jours de Pro gratuit',
            body:
                "Atlas illimité, le scan de capture d'écran et la prévision de trésorerie s'arrêtent le 1er octobre. Gardez Pro en un geste.",
        },
        it: {
            title: 'Restano 3 giorni di Pro gratis',
            body:
                "Atlas illimitato, la scansione screenshot e la previsione del flusso di cassa si disattivano il 1° ottobre. Mantieni Pro in un tocco.",
        },
        nl: {
            title: 'Nog 3 dagen gratis Pro',
            body:
                'Onbeperkt Atlas, screenshot-scan en de cashflowprognose worden op 1 oktober uitgeschakeld. Behoud Pro met één tik.',
        },
        tr: {
            title: 'Ücretsiz Pro\'nun bitmesine 3 gün kaldı',
            body:
                "Sınırsız Atlas, ekran görüntüsü tarama ve nakit akışı tahmini 1 Ekim'de kapanıyor. Pro'yu tek dokunuşla koru.",
        },
    },
    t1: {
        en: {
            title: 'Free Pro ends tomorrow',
            body: 'Last day of everything unlocked. Keep Pro today and nothing changes.',
        },
        ar: {
            title: 'ينتهي Pro المجاني غدًا',
            body: 'آخر يوم لفتح كل شيء. احتفظ بـ Pro اليوم ولن يتغيّر شيء.',
        },
        de: {
            title: 'Kostenloses Pro endet morgen',
            body: 'Letzter Tag mit allem freigeschaltet. Behalte Pro heute, und es ändert sich nichts.',
        },
        es: {
            title: 'Pro gratis termina mañana',
            body: 'Último día con todo desbloqueado. Mantén Pro hoy y nada cambia.',
        },
        fr: {
            title: 'Le Pro gratuit se termine demain',
            body: 'Dernier jour avec tout débloqué. Gardez Pro aujourd\'hui et rien ne change.',
        },
        it: {
            title: 'Il Pro gratis finisce domani',
            body: 'Ultimo giorno con tutto sbloccato. Mantieni Pro oggi e non cambia nulla.',
        },
        nl: {
            title: 'Gratis Pro eindigt morgen',
            body: 'Laatste dag met alles ontgrendeld. Behoud Pro vandaag en er verandert niets.',
        },
        tr: {
            title: 'Ücretsiz Pro yarın sona eriyor',
            body: 'Her şeyin açık olduğu son gün. Bugün Pro\'yu koru, hiçbir şey değişmesin.',
        },
    },
};

/** Normalise a profiles.language value (e.g. "en-GB", "AR") to a copy key. */
function normaliseLang(language: string | null | undefined): string {
    if (!language) return 'en';
    const key = language.toLowerCase().split('-')[0];
    return key in COPY.t3 ? key : 'en';
}

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'promo-expiry');
    if (authFail) return authFail;

    let payload: {
        phase?: Phase;
        dry_run?: boolean;
        only_user_id?: string;
        force?: boolean;
    } = {};
    try {
        payload = await req.json();
    } catch {
        // fall through — missing phase is caught below
    }

    if (payload.phase !== 't3' && payload.phase !== 't1') {
        return new Response(JSON.stringify({ error: 'phase must be t3 or t1' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    const phase = payload.phase;
    const announceId = announceIdFor(phase);
    const copyForPhase = COPY[phase];

    const serviceClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // ── Recipient tokens ────────────────────────────────────────────────────
    let tokenQuery = serviceClient.from('push_tokens').select('user_id, token');
    if (payload.only_user_id) tokenQuery = tokenQuery.eq('user_id', payload.only_user_id);
    const { data: rows, error } = await tokenQuery;
    if (error) {
        console.error('[promo-expiry] token fetch failed:', error);
        return new Response(JSON.stringify({ error: 'token fetch failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // One push per device token; a user with two devices gets it on both, a
    // token shared across rows (shouldn't happen, but cheap to guard) once.
    const seen = new Set<string>();
    let recipients: { token: string; userId: string }[] = [];
    for (const row of rows ?? []) {
        if (!row.token || seen.has(row.token)) continue;
        seen.add(row.token);
        recipients.push({ token: row.token as string, userId: row.user_id as string });
    }

    // ── Exclude real subscribers ────────────────────────────────────────────
    // They already pay for Pro, so they are not losing the promo — skip this
    // for a preview so testing on your own device always sends.
    let excludedSubscribers = 0;
    if (!payload.only_user_id) {
        const { data: subRows, error: subError } = await serviceClient
            .from('recurring_payments')
            .select('user_id')
            .eq('source', 'stash_pro');
        if (subError) {
            console.error('[promo-expiry] subscriber lookup failed:', subError);
            return new Response(JSON.stringify({ error: 'subscriber lookup failed' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        const subscriberIds = new Set((subRows ?? []).map((r) => r.user_id as string));
        // Lifetime owners have no recurring row (paid once) — exclude them by
        // the plan marker. Tolerant of the column not existing yet so a deploy
        // ahead of the migration only logs.
        const { data: lifetimeRows, error: lifetimeError } = await serviceClient
            .from('profiles')
            .select('id')
            .eq('pro_plan', 'lifetime');
        if (lifetimeError) console.warn('[promo-expiry] lifetime lookup failed (continuing):', lifetimeError.message);
        for (const r of lifetimeRows ?? []) subscriberIds.add(r.id as string);
        const beforeCount = recipients.length;
        recipients = recipients.filter((r) => !subscriberIds.has(r.userId));
        excludedSubscribers = beforeCount - recipients.length;
    }

    // ── Language per recipient ──────────────────────────────────────────────
    // Open-ended comped / lifetime accounts (is_pro with no period end) were
    // skipped by the promo grant itself — nothing of theirs is ending.
    let excludedComped = 0;
    if (!payload.only_user_id) {
        const { data: compRows, error: compError } = await serviceClient
            .from('profiles')
            .select('id')
            .eq('is_pro', true)
            .is('subscription_current_period_end', null);
        if (compError) {
            console.error('[promo-expiry] comped lookup failed:', compError);
            return new Response(JSON.stringify({ error: 'comped lookup failed' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        const comped = new Set((compRows ?? []).map((r) => r.id as string));
        const before = recipients.length;
        recipients = recipients.filter((r) => !comped.has(r.userId));
        excludedComped = before - recipients.length;
    }

    // Creator gift holders (JSMCC) are told in the app that their free month
    // STARTS on 1 October, because the all-Pro promotion covers them until
    // then. Pushing them "your free Pro switches off on 1 October — keep it for
    // £x" on the 28th says the opposite of what the app said, and invites them
    // to pay for the month they were just given. profiles.creator_pro_until is
    // the server-owned window; it is only ever in the future while the gift is
    // live, so this filter empties itself once the gifts run out.
    let excludedCreatorGift = 0;
    if (!payload.only_user_id) {
        const { data: giftRows, error: giftError } = await serviceClient
            .from('profiles')
            .select('id')
            .gt('creator_pro_until', new Date().toISOString());
        if (giftError) {
            console.error('[promo-expiry] creator gift lookup failed:', giftError);
            return new Response(JSON.stringify({ error: 'creator gift lookup failed' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        const gifted = new Set((giftRows ?? []).map((r) => r.id as string));
        const before = recipients.length;
        recipients = recipients.filter((r) => !gifted.has(r.userId));
        excludedCreatorGift = before - recipients.length;
    }

    // Double-send guard, looked up BEFORE dry_run so a rehearsal also reports
    // "already sent". A failed lookup is a hard stop: guessing "not sent" is
    // exactly how a phase would reach every user twice.
    let existing: { id: string; sent_at: string; recipients: number } | null = null;
    if (!payload.only_user_id) {
        const { data: existingRow, error: existingError } = await serviceClient
            .from('promo_announce_log')
            .select('id, sent_at, recipients')
            .eq('id', announceId)
            .maybeSingle();
        if (existingError) {
            console.error('[promo-expiry] send-log lookup failed:', existingError);
            return new Response(JSON.stringify({ error: 'send-log lookup failed — not sending' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        existing = (existingRow as { id: string; sent_at: string; recipients: number } | null) ?? null;
    }

    const userIds = [...new Set(recipients.map((r) => r.userId).filter(Boolean))];
    const langByUser = new Map<string, string>();
    if (userIds.length > 0) {
        const { data: profiles, error: profileError } = await serviceClient
            .from('profiles')
            .select('id, language')
            .in('id', userIds);
        if (profileError) {
            // Language is a nicety, not a gate — fall through to English rather
            // than failing a broadcast that is otherwise ready to go.
            console.error('promo-expiry: language lookup failed', profileError.message);
        }
        for (const p of profiles ?? []) langByUser.set(p.id as string, normaliseLang(p.language));
    }

    const langOf = (userId: string) => langByUser.get(userId) ?? 'en';

    if (payload.dry_run) {
        const byLanguage: Record<string, number> = {};
        for (const r of recipients) {
            const lang = langOf(r.userId);
            byLanguage[lang] = (byLanguage[lang] ?? 0) + 1;
        }
        return new Response(
            JSON.stringify({
                dry_run: true,
                already_sent: existing ? { sent_at: existing.sent_at, recipients: existing.recipients } : null,
                phase,
                recipients: recipients.length,
                excluded_subscribers: excludedSubscribers,
                excluded_comped: excludedComped,
                excluded_creator_gift: excludedCreatorGift,
                by_language: byLanguage,
                sample: copyForPhase[Object.keys(byLanguage)[0] ?? 'en'],
            }),
            { headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── Double-send guard (broadcast only — previews are repeatable) ────────
    if (existing && !payload.force) {
        return new Response(
            JSON.stringify({ error: 'already_sent', sent_at: existing.sent_at, recipients: existing.recipients }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
    }

    const messages: ExpoPushMessage[] = recipients.map(({ token, userId }) => {
        const copy = copyForPhase[langOf(userId)];
        return {
            to: token,
            sound: 'default',
            title: copy.title,
            body: copy.body,
            data: { type: 'promo_expiry', phase },
        };
    });

    const result = await sendPushAndReconcile(serviceClient, messages, 'promo-expiry');

    let logFailed = false;
    if (!payload.only_user_id) {
        const { error: logError } = await serviceClient
            .from('promo_announce_log')
            .upsert({ id: announceId, sent_at: new Date().toISOString(), recipients: recipients.length });
        if (logError) {
            // The pushes went out but the guard row did not land: say so loudly
            // so the operator does not re-fire this phase without checking.
            console.error('[promo-expiry] send-log write failed after sending:', logError);
            logFailed = true;
        }
    }

    return new Response(
        JSON.stringify({
            phase,
            sent: result.okCount,
            failed: result.errorCount,
            dead_tokens_pruned: result.deadTokens.length,
            recipients: recipients.length,
            excluded_subscribers: excludedSubscribers,
                excluded_comped: excludedComped,
                excluded_creator_gift: excludedCreatorGift,
            preview: !!payload.only_user_id,
            log_failed: logFailed,
            warning: logFailed ? 'pushes sent but promo_announce_log write failed — do NOT re-fire this phase' : undefined,
        }),
        { status: logFailed ? 500 : 200, headers: { 'Content-Type': 'application/json' } },
    );
});
