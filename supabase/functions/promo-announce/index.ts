// promo-announce — one-shot broadcast push for the "all Pro, free" Aug 2026 promo.
//
// Deliberately NOT a cron: it is fired once, by a human, with the cron secret.
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//
// Body (all optional):
//   { "dry_run": true }            → report recipient count, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user's devices (preview
//                                    on your own phone before the broadcast)
//   { "force": true }             → override the already-sent guard
//
// The broadcast path refuses to run twice (promo_announce_log) so a double
// invoke can't double-notify every user; preview sends are not logged.
// Push-permission is the only opt-out that exists for pushes in this app —
// users who declined notifications have no row in push_tokens and are
// naturally excluded.
//
// Copy is localised per profiles.language, same convention as
// _shared/lifecycleTouches.ts: normalise to a 2-letter key, fall back to
// English for an unknown/absent language. The strings are the ones already
// shipped for the in-app promo banner (constants/i18n/supplementalStrings.ts),
// so push and banner say exactly the same thing in every locale.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { type ExpoPushMessage, sendPushAndReconcile } from '../_shared/expoPush.ts';

// Distinct from the earlier ids ('all_pro_aug2026' staged-but-never-fired,
// 'all_pro_extended_aug2026' for the end-of-August window): a new id is what
// lets the double-send guard allow this second-extension broadcast through.
const ANNOUNCE_ID = 'all_pro_extended_sep2026';

type Copy = { title: string; body: string };

const COPY: Record<string, Copy> = {
    en: {
        title: 'All Pro features are free 🎉',
        body:
            'Everything is unlocked for everyone until 30 September — unlimited Atlas, Solon calls, bank linking, cashflow and more.',
    },
    ar: {
        title: 'جميع ميزات Pro مجانية 🎉',
        body:
            'كل شيء مُتاح للجميع حتى 30 سبتمبر — Atlas غير محدود، مكالمات Solon، ربط البنك، التدفق النقدي والمزيد.',
    },
    de: {
        title: 'Alle Pro-Funktionen sind kostenlos 🎉',
        body:
            'Für alle freigeschaltet bis zum 30. September — unbegrenztes Atlas, Solon-Anrufe, Bankverknüpfung, Cashflow und mehr.',
    },
    es: {
        title: 'Todas las funciones Pro son gratis 🎉',
        body:
            'Todo está desbloqueado para todos hasta el 30 de septiembre — Atlas ilimitado, llamadas Solon, vinculación bancaria, flujo de caja y más.',
    },
    fr: {
        title: 'Toutes les fonctionnalités Pro sont gratuites 🎉',
        body:
            "Tout est débloqué pour tout le monde jusqu'au 30 septembre — Atlas illimité, appels Solon, connexion bancaire, flux de trésorerie et plus encore.",
    },
    it: {
        title: 'Tutte le funzioni Pro sono gratuite 🎉',
        body:
            'Tutto è sbloccato per tutti fino al 30 settembre — Atlas illimitato, chiamate Solon, collegamento bancario, flusso di cassa e altro.',
    },
    nl: {
        title: 'Alle Pro-functies zijn gratis 🎉',
        body:
            'Alles is voor iedereen ontgrendeld tot 30 september — onbeperkt Atlas, Solon-gesprekken, bankkoppeling, cashflow en meer.',
    },
    tr: {
        title: 'Tüm Pro özellikleri ücretsiz 🎉',
        body:
            "30 Eylül'e kadar herkes için her şeyin kilidi açık — sınırsız Atlas, Solon aramaları, banka bağlama, nakit akışı ve daha fazlası.",
    },
};

/** Normalise a profiles.language value (e.g. "en-GB", "AR") to a copy key. */
function normaliseLang(language: string | null | undefined): string {
    if (!language) return 'en';
    const key = language.toLowerCase().split('-')[0];
    return key in COPY ? key : 'en';
}

Deno.serve(async (req) => {
    const authFail = assertCronAuth(req, 'LIFECYCLE_CRON_SECRET');
    if (authFail) return authFail;

    let payload: { dry_run?: boolean; only_user_id?: string; force?: boolean } = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast
    }

    const serviceClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // ── Recipient tokens ────────────────────────────────────────────────────
    let tokenQuery = serviceClient.from('push_tokens').select('user_id, token');
    if (payload.only_user_id) tokenQuery = tokenQuery.eq('user_id', payload.only_user_id);
    const { data: rows, error } = await tokenQuery;
    if (error) {
        console.error('[promo-announce] token fetch failed:', error);
        return new Response(JSON.stringify({ error: 'token fetch failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // One push per device token; a user with two devices gets it on both, a
    // token shared across rows (shouldn't happen, but cheap to guard) once.
    const seen = new Set<string>();
    const recipients: { token: string; userId: string }[] = [];
    for (const row of rows ?? []) {
        if (!row.token || seen.has(row.token)) continue;
        seen.add(row.token);
        recipients.push({ token: row.token as string, userId: row.user_id as string });
    }

    // ── Language per recipient ──────────────────────────────────────────────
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
            console.error('promo-announce: language lookup failed', profileError.message);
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
                recipients: recipients.length,
                by_language: byLanguage,
                sample: COPY[Object.keys(byLanguage)[0] ?? 'en'],
            }),
            { headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── Double-send guard (broadcast only — previews are repeatable) ────────
    if (!payload.only_user_id) {
        const { data: existing } = await serviceClient
            .from('promo_announce_log')
            .select('id, sent_at, recipients')
            .eq('id', ANNOUNCE_ID)
            .maybeSingle();
        if (existing && !payload.force) {
            return new Response(
                JSON.stringify({ error: 'already_sent', sent_at: existing.sent_at, recipients: existing.recipients }),
                { status: 409, headers: { 'Content-Type': 'application/json' } },
            );
        }
    }

    const messages: ExpoPushMessage[] = recipients.map(({ token, userId }) => {
        const copy = COPY[langOf(userId)];
        return {
            to: token,
            sound: 'default',
            title: copy.title,
            body: copy.body,
            data: { type: 'promo_all_pro_aug2026' },
        };
    });

    const result = await sendPushAndReconcile(serviceClient, messages, 'promo-announce');

    if (!payload.only_user_id) {
        await serviceClient
            .from('promo_announce_log')
            .upsert({ id: ANNOUNCE_ID, sent_at: new Date().toISOString(), recipients: recipients.length });
    }

    return new Response(
        JSON.stringify({
            sent: result.okCount,
            failed: result.errorCount,
            dead_tokens_pruned: result.deadTokens.length,
            recipients: recipients.length,
            preview: !!payload.only_user_id,
        }),
        { headers: { 'Content-Type': 'application/json' } },
    );
});
