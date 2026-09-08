// supabase/functions/winback-feedback/index.ts
//
// The landing page for the monthly win-back email's one question, and the
// endpoint that pays for the answer.
//
//   GET  ?u=<user_id>&sig=<hmac>&t=<touch_key>  → renders the form.
//   POST same query + form body                 → records the reason, grants
//                                                 30 days of Pro, confirms.
//
// GET NEVER grants. Mail clients and link scanners prefetch URLs; a grant on
// GET would hand out Pro to everyone whose provider follows links, and would
// log a "reason" nobody wrote.
//
// Security: ?sig carries an expiry and HMAC over user, touch and expiry, domain-separated
// from lifecycle-unsubscribe's signature so an unsubscribe link cannot be
// replayed here. Public endpoint by necessity (it is opened from an email, by
// a logged-out browser), so it is deployed with verify_jwt = false and the
// signature IS the authentication.

import { createServiceClient } from '../_shared/email.ts';
import { verifyWinbackToken } from '../_shared/winbackLink.ts';
import { readMasterFromDb } from '../_shared/cronAuth.ts';
import { fetchRevenueCatState } from '../_shared/revenueCatState.ts';

const ACCENT = '#10B981';

function optionalEnv(name: string): string | null {
    const v = Deno.env.get(name);
    return v && v.length > 0 ? v : null;
}

function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function page(inner: string, status = 200): Response {
    return new Response(
        `<!doctype html><html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Stash AI</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f3f4f6; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; color:#111827; padding:24px; }
  .card { max-width:520px; margin:0 auto; background:#fff; border-radius:16px; padding:32px; }
  .brand { font-size:20px; font-weight:700; color:${ACCENT}; margin-bottom:20px; }
  h1 { font-size:22px; margin:0 0 12px; line-height:1.3; }
  p { font-size:15px; line-height:1.6; color:#374151; margin:0 0 16px; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 20px; }
  .chip { position:relative; }
  .chip input { position:absolute; opacity:0; width:100%; height:100%; margin:0; cursor:pointer; }
  .chip span { display:block; padding:10px 14px; border:1.5px solid #e5e7eb; border-radius:999px; font-size:14px; color:#374151; cursor:pointer; transition:all .12s; }
  .chip input:checked + span { border-color:${ACCENT}; background:#ecfdf5; color:#065f46; font-weight:600; }
  .chip input:focus-visible + span { outline:2px solid ${ACCENT}; outline-offset:2px; }
  textarea { width:100%; min-height:110px; padding:14px; border:1.5px solid #e5e7eb; border-radius:12px; font:inherit; font-size:15px; resize:vertical; }
  textarea:focus { outline:none; border-color:${ACCENT}; }
  button { width:100%; margin-top:20px; background:${ACCENT}; color:#fff; border:0; border-radius:12px; padding:15px; font-size:15px; font-weight:700; cursor:pointer; }
  button:hover { filter:brightness(.95); }
  .note { font-size:13px; color:#6b7280; margin:16px 0 0; }
  .big { font-size:40px; line-height:1; margin-bottom:12px; }
</style></head><body><div class="card">
<div class="brand">Stash AI</div>
${inner}
</div></body></html>`,
        { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } },
    );
}

const REASONS = [
    'Too complicated',
    'Did not trust it with my data',
    'Did not need it',
    'Too expensive',
    'Something was broken',
    'Found something better',
];

function formPage(u: string, sig: string, t: string): Response {
    const chips = REASONS
        .map((r, i) => `<label class="chip"><input type="radio" name="reason_code" value="${escapeHtml(r)}"${i === 0 ? '' : ''}><span>${escapeHtml(r)}</span></label>`)
        .join('');
    const q = `u=${encodeURIComponent(u)}&sig=${encodeURIComponent(sig)}&t=${encodeURIComponent(t)}`;
    return page(`
<h1>What made you stop using Stash?</h1>
<p>One honest answer and we will switch Stash Pro back on for a month — free, no card. It applies the second you hit send.</p>
<form method="POST" action="?${escapeHtml(q)}">
  <div class="chips">${chips}</div>
  <textarea name="reason_text" placeholder="Anything else? The specific thing that annoyed you is the most useful bit." aria-label="Tell us more"></textarea>
  <button type="submit">Send and unlock a free month</button>
</form>
<p class="note">We read every response. We will not reply unless you ask us to.</p>`);
}

function thanksPage(grantedUntil: string | null): Response {
    const when = grantedUntil
        ? new Date(grantedUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        : null;
    return page(`
<div class="big">✅</div>
<h1>Thank you — that genuinely helps.</h1>
${when
            ? `<p>Stash Pro is back on for you until <strong>${escapeHtml(when)}</strong>. Open the app and it will already be there.</p>`
            : `<p>Your answer is logged. You already have Pro access, so there was nothing to switch on — the free month applies to accounts without it.</p>`}
<p class="note">Nothing to cancel and no card involved. It simply lapses at the end.</p>`);
}

Deno.serve(async (req: Request) => {
    const url = new URL(req.url);
    const userId = url.searchParams.get('u') ?? '';
    const sig = url.searchParams.get('sig') ?? '';
    const touchKey = url.searchParams.get('t') ?? '';

    if (req.method !== 'GET' && req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
    }

    const secret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? await readMasterFromDb();
    if (!secret) {
        console.error('[winback-feedback] no signing secret configured');
        return page('<h1>Something went wrong</h1><p>This link cannot be verified right now. Please try again later.</p>', 500);
    }

    if (!userId || !sig) {
        return page('<h1>This link is incomplete</h1><p>Please open the link straight from the email.</p>', 400);
    }

    let valid = false;
    try {
        valid = await verifyWinbackToken(userId, sig, secret, touchKey);
    } catch (err) {
        console.error('[winback-feedback] verify failed:', err instanceof Error ? err.message : String(err));
    }
    if (!valid) {
        return page('<h1>This link is not valid</h1><p>It may have been copied incorrectly. Please open it straight from the email.</p>', 403);
    }

    if (req.method === 'GET') return formPage(userId, sig, touchKey);

    // ─── POST: record and grant ─────────────────────────────────────────────
    let code = '';
    let text = '';
    try {
        const form = await req.formData();
        code = String(form.get('reason_code') ?? '').trim();
        text = String(form.get('reason_text') ?? '').trim();
    } catch {
        // Fall through to the empty-answer branch below.
    }

    // Cap the stored text. This is user input landing in a table we read later;
    // there is no reason for a 50KB paste to be persisted.
    const reason = [code, text].filter((s) => s.length > 0).join(' — ').slice(0, 2000);
    if (reason.length === 0) {
        return formPage(userId, sig, touchKey);
    }

    const supabase = createServiceClient();
    // A paid purchase can precede its webhook. Never grant over a live payer,
    // and never interpret an unavailable RevenueCat lookup as a free account.
    let paid: boolean;
    try {
        paid = (await fetchRevenueCatState(userId, Deno.env.get('REVENUECAT_SECRET_API_KEY'))).isPro;
    } catch {
        return page('<h1>Please try again shortly</h1><p>We could not check your Pro access. No changes were made.</p>', 503);
    }
    const { data, error } = await supabase.rpc('submit_winback_feedback', {
        p_user_id: userId,
        p_reason: reason,
        p_touch_key: touchKey,
        p_token: sig,
        p_has_paid_entitlement: paid,
    });

    if (error) {
        console.error('[winback-feedback] submit failed:', error.message);
        return page('<h1>We could not save that</h1><p>Please try again in a moment — your answer has not been saved.</p>', 500);
    }

    return thanksPage((data as string | null) ?? null);
});
