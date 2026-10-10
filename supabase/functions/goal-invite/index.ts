// recovered from production 2026-10-10, version 38 (edge function "goal-invite"; body below this header is the deployed source, unchanged)
// supabase/functions/goal-invite/index.ts
// Public landing page for shared-goal invites.
//
// Why this exists:
// React Native's Share.share() previously sent a `stashai://join-goal/CODE`
// custom scheme URL. Messaging apps (iMessage, WhatsApp, Mail, Discord,
// etc.) do NOT auto-linkify custom schemes — recipients saw plain text
// they couldn't tap. This function exposes an https URL that:
//   1. Renders a styled preview of the goal (name, emoji, % progress)
//      using the existing `get_goal_preview_by_code` RPC.
//   2. Auto-attempts a `stashai://join-goal/CODE` redirect — if the app
//      is installed, the OS hands off to the Stash AI deep-link handler
//      and the user lands on the join-goal screen inside the app.
//   3. Falls back to a clear "Open in Stash" button + invite-code display
//      so users without the app installed still know what to do.
//
// Public function: verify_jwt = false (see ../../config.toml). The
// `get_goal_preview_by_code` RPC is GRANTed to authenticated only, so we
// invoke it server-side using the service-role key — never exposed to the
// client. Codes are unguessable random strings; serving previews to
// anyone with the code matches the in-app preview behaviour.

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const APP_NAME = 'Stash AI';
const APP_SCHEME = 'stashai';
const SUPPORT_EMAIL = 'support@astraai.co.uk';

interface GoalPreview {
    goal_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    currency_code?: string;
    percent_complete: number;
}

function htmlEscape(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatMoney(amount: number, currencyCode?: string): string {
    const code = (currencyCode || 'GBP').toUpperCase();
    try {
        return new Intl.NumberFormat('en-GB', {
            style: 'currency',
            currency: code,
            maximumFractionDigits: 0,
        }).format(amount);
    } catch {
        return `${code} ${Math.round(amount)}`;
    }
}

async function fetchPreview(code: string): Promise<GoalPreview | null> {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return null;
    try {
        const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data, error } = await admin.rpc('get_goal_preview_by_code', {
            p_invite_code: code,
        });
        if (error || !data || (data as { error?: string }).error) return null;
        return data as GoalPreview;
    } catch {
        return null;
    }
}

function renderPage(code: string, preview: GoalPreview | null): string {
    const safeCode = htmlEscape(code);
    const deepLink = `${APP_SCHEME}://join-goal/${safeCode}`;
    const name = preview?.name ? htmlEscape(preview.name) : 'A shared goal';
    const emoji = preview?.emoji || '🎯';
    const hasPreview = preview !== null;

    const previewBlock = hasPreview
        ? `
            <div class="emoji">${htmlEscape(emoji)}</div>
            <h1>You're invited to join<br/><span class="goal-name">${name}</span></h1>
            <div class="progress-row">
                <div class="progress-track">
                    <div class="progress-fill" style="width:${Math.min(preview!.percent_complete, 100)}%"></div>
                </div>
                <div class="progress-caption">
                    ${preview!.percent_complete}% — ${htmlEscape(formatMoney(preview!.current_amount, preview!.currency_code))} of ${htmlEscape(formatMoney(preview!.target_amount, preview!.currency_code))} saved
                </div>
            </div>
        `
        : `
            <div class="emoji">🎯</div>
            <h1>You're invited to a Stash savings goal</h1>
            <p class="muted">Open the app to see the details and join.</p>
        `;

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<title>Join ${hasPreview ? name : 'a shared goal'} on ${APP_NAME}</title>
<meta name="description" content="You've been invited to a shared savings goal on ${APP_NAME}. Tap to join." />
<meta property="og:title" content="${hasPreview ? name : 'Shared goal invite'}" />
<meta property="og:description" content="You've been invited to a shared savings goal on ${APP_NAME}." />
<meta name="theme-color" content="#111827" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    background: #111827;
    color: #FFFFFF;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px 20px env(safe-area-inset-bottom) 20px;
    -webkit-font-smoothing: antialiased;
  }
  .card {
    width: 100%;
    max-width: 420px;
    background: #1F2937;
    border-radius: 24px;
    padding: 32px 24px 24px;
    text-align: center;
    box-shadow: 0 20px 60px rgba(0,0,0,0.4);
    border: 1px solid rgba(255,255,255,0.04);
  }
  .emoji { font-size: 72px; line-height: 1; margin-bottom: 8px; }
  h1 {
    font-size: 22px;
    line-height: 1.3;
    font-weight: 700;
    margin: 8px 0 16px;
  }
  .goal-name { color: #10B981; }
  .muted { color: #9CA3AF; font-size: 15px; line-height: 1.5; }
  .progress-row { margin: 16px 0 4px; }
  .progress-track {
    height: 10px;
    background: #374151;
    border-radius: 5px;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #10B981, #34D399);
    border-radius: 5px;
    transition: width .4s ease;
  }
  .progress-caption {
    font-size: 13px;
    color: #9CA3AF;
    margin-top: 8px;
  }
  .cta {
    display: block;
    width: 100%;
    background: #10B981;
    color: #000000;
    text-decoration: none;
    font-weight: 700;
    font-size: 16px;
    padding: 16px 20px;
    border-radius: 14px;
    margin-top: 24px;
    border: none;
    cursor: pointer;
  }
  .cta:active { opacity: 0.85; }
  .secondary {
    display: block;
    margin-top: 14px;
    color: #9CA3AF;
    font-size: 13px;
    text-decoration: none;
  }
  .code-box {
    margin-top: 24px;
    padding: 16px 12px;
    border: 1px dashed #374151;
    border-radius: 14px;
  }
  .code-label { font-size: 12px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.06em; }
  .code-value {
    margin-top: 6px;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 22px;
    font-weight: 700;
    color: #10B981;
    letter-spacing: 0.18em;
  }
  .footer {
    margin-top: 28px;
    color: #6B7280;
    font-size: 12px;
    line-height: 1.5;
  }
  .footer a { color: #9CA3AF; }
  .notice {
    margin-top: 16px;
    background: #1E3A2F;
    border: 1px solid rgba(16,185,129,0.25);
    color: #6EE7B7;
    border-radius: 12px;
    padding: 10px 12px;
    font-size: 12px;
    line-height: 1.5;
  }
</style>
</head>
<body>
<div class="card">
  ${previewBlock}

  <a id="open-app" class="cta" href="${deepLink}">Open in ${APP_NAME}</a>
  <a class="secondary" href="${deepLink}">Already installed? Tap here to open the app</a>

  <div class="code-box">
    <div class="code-label">Invite code</div>
    <div class="code-value">${safeCode}</div>
  </div>

  <div class="notice">
    📊 Tracking only — no real money moves yet.
  </div>

  <div class="footer">
    Don't have ${APP_NAME} yet? Install it from your app store, sign in, then enter the invite code above under <strong>Goals → Join a Goal</strong>.<br/><br/>
    Questions? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>
  </div>
</div>

<script>
  // Best-effort auto-launch into the app. We delay slightly so the page
  // paints first (so users with the app see a flash of the preview, and
  // users without never see a broken-redirect error). The browser will
  // silently no-op the scheme launch if the app isn't installed.
  (function () {
    try {
      var deepLink = ${JSON.stringify(deepLink)};
      // Don't auto-redirect if the page was opened by a search-engine bot
      // or a link-preview crawler — they should index the preview HTML.
      var ua = (navigator.userAgent || '').toLowerCase();
      var isBot = /bot|crawl|spider|preview|facebookexternalhit|slackbot|whatsapp|twitter/i.test(ua);
      if (isBot) return;
      setTimeout(function () {
        // Use location.href (not replace) so the back button still works
        // for users who landed here intentionally.
        window.location.href = deepLink;
      }, 350);
    } catch (e) { /* no-op */ }
  })();
</script>
</body>
</html>`;
}

function extractCodeFromUrl(url: URL): string | null {
    // Match the last non-empty path segment after /goal-invite/
    // Examples that should resolve to ABC123:
    //   /functions/v1/goal-invite/ABC123
    //   /functions/v1/goal-invite/ABC123/
    //   /goal-invite/ABC123 (when called locally)
    const parts = url.pathname.split('/').filter((p) => p.length > 0);
    const idx = parts.lastIndexOf('goal-invite');
    if (idx === -1 || idx === parts.length - 1) return null;
    const raw = parts[idx + 1];
    // Codes are 4-12 alphanumeric chars. Reject anything else to avoid
    // serving HTML for arbitrary path probing.
    if (!/^[A-Z0-9]{4,12}$/i.test(raw)) return null;
    return raw.toUpperCase();
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405 });
    }

    const url = new URL(req.url);
    const code = extractCodeFromUrl(url);

    const headers: Record<string, string> = {
        'Content-Type': 'text/html; charset=utf-8',
        // Short cache — preview can change as people contribute, but we
        // don't need real-time freshness. CDN caches reduce server load.
        'Cache-Control': 'public, max-age=60',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
    };

    if (!code) {
        return new Response(
            renderPage('', null).replace(
                'You\'re invited to a Stash savings goal',
                'Invalid or missing invite code',
            ),
            { status: 404, headers },
        );
    }

    const preview = await fetchPreview(code);
    return new Response(renderPage(code, preview), { status: 200, headers });
});
