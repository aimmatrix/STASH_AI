// The activity page (owner request, 4 Dec 2026): what people do with Stash, for the owner only. `GET /ops/activity` (the page) and
// `GET /ops/activity.json` (the same numbers). Report: src/activity.ts buildActivity.
//
// ACTIVITY_SECRET only (at least ACTIVITY_SECRET_MIN characters). Unset or too short: NOT REGISTERED (404), the server is otherwise
// exactly as before. Set, every request needs it: as `x-activity-secret: <secret>` / `Authorization: Bearer <secret>` (a script), or the
// cookie the one-field form at the same address gives (a browser). The cookie holds an HMAC of the secret, never the secret; HttpOnly,
// SameSite=Strict, Path=/ops, 8 hours. Wrong tries are counted per address and turned away with 429 (the admin limit). Compared in
// constant time. The secret, the cookie and a wrong guess are never logged.
//
// WHAT IT SHOWS: first names, feature counts, how many texts were not understood, and what each person's record holds as counts
// (payments made / sent by the bank, requests made / paid, group links and payers, goals, bank linked). NEVER a text, an amount, a phone
// number, a payee, a bank, a merchant or a full name.
import { createHmac } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { buildActivity, FEATURE_LABEL, type ActivityReport } from '../activity';
import type { Deps } from '../types';
import { safeEqual } from './adminAuth';
import { ADMIN_FAILURES_PER_IP, createRateLimiter } from './rateLimit';

export const ACTIVITY_SECRET_MIN = 16;
export const ACTIVITY_PATH = '/ops/activity';
const COOKIE = 'stash_activity';
const COOKIE_MAX_AGE_S = 8 * 60 * 60;

/** The secret when it is usable, else null (the routes are then not registered). */
export function activitySecret(env: Record<string, string | undefined>): string | null {
  const s = env.ACTIVITY_SECRET?.trim() ?? '';
  return s.length >= ACTIVITY_SECRET_MIN ? s : null;
}

export interface ActivityRoutesOptions {
  deps: Pick<Deps, 'store' | 'clock'>;
  env: Record<string, string | undefined>;
  now?: () => number;
  log?: (line: string) => void;
}

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };

export function registerActivityRoutes(app: FastifyInstance, o: ActivityRoutesOptions): void {
  const secret = activitySecret(o.env);
  if (!secret) {
    if (o.env.ACTIVITY_SECRET?.trim()) o.log?.(`activity page off: ACTIVITY_SECRET must be at least ${ACTIVITY_SECRET_MIN} characters`);
    return;
  }
  const now = o.now ?? Date.now;
  const want = createHmac('sha256', secret).update('stash-activity-session-v1').digest('hex');
  const failures = createRateLimiter({ ...ADMIN_FAILURES_PER_IP, now, byAddress: true });
  const secure = /^https:/i.test(o.env.PUBLIC_BASE_URL?.trim() ?? '');

  const allowed = (req: FastifyRequest): boolean => {
    const h = req.headers['x-activity-secret'];
    if (typeof h === 'string' && h && safeEqual(h, secret)) return true;
    const a = req.headers.authorization;
    const m = typeof a === 'string' ? /^Bearer\s+(.+)$/i.exec(a) : null;
    if (m && safeEqual(m[1].trim(), secret)) return true;
    const c = readCookie(req.headers.cookie, COOKIE);
    return c !== undefined && safeEqual(c, want);
  };
  const tooMany = (reply: FastifyReply) => reply.code(429).headers(NO_STORE).header('Retry-After', '60').send({ error: 'Too many wrong tries. Please wait a minute.' });
  const report = (): ActivityReport => {
    const { store, clock } = o.deps;
    const keyOf = store.userKey ? (id: string) => store.userKey!(id) : () => '';
    return buildActivity(store.listEvents(), store.list(), keyOf, clock.now());
  };

  /** Lets the request through, or answers it (the form for a browser, 401 for a script, 429 after too many wrong tries). */
  const gate = async (req: FastifyRequest, reply: FastifyReply, html: boolean): Promise<boolean> => {
    if (!failures.peek(req.ip)) { await tooMany(reply); return false; }
    if (allowed(req)) return true;
    // A browser opening the page with no cookie is not a wrong try; a header that does not match is.
    if (req.headers['x-activity-secret'] || req.headers.authorization) failures.record(req.ip);
    if (html) await reply.code(401).headers(NO_STORE).header('Content-Type', 'text/html; charset=utf-8').send(loginPage());
    else await reply.code(401).headers(NO_STORE).send({ error: 'The activity secret is needed for this.' });
    return false;
  };

  app.get(ACTIVITY_PATH, async (req, reply) => {
    if (!(await gate(req, reply, true))) return reply;
    return reply.code(200).headers(NO_STORE).header('Content-Type', 'text/html; charset=utf-8').send(activityPage(report()));
  });

  app.get(`${ACTIVITY_PATH}.json`, async (req, reply) => {
    if (!(await gate(req, reply, false))) return reply;
    return reply.code(200).headers(NO_STORE).send(report());
  });

  app.post(ACTIVITY_PATH, async (req, reply) => {
    if (!failures.peek(req.ip)) return tooMany(reply);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const given = typeof body.secret === 'string' ? body.secret : '';
    if (!safeEqual(given, secret)) {
      failures.record(req.ip);
      return reply.code(401).headers(NO_STORE).header('Content-Type', 'text/html; charset=utf-8').send(loginPage(true));
    }
    reply.header('Set-Cookie', `${COOKIE}=${want}; Path=/ops; HttpOnly; SameSite=Strict; Max-Age=${COOKIE_MAX_AGE_S}${secure ? '; Secure' : ''}`);
    return reply.headers(NO_STORE).redirect(ACTIVITY_PATH, 303);
  });
}

function readCookie(header: unknown, name: string): string | undefined {
  if (typeof header !== 'string') return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

// ---- the page -------------------------------------------------------------------------------------------------------------------

const esc = (s: string): string => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

const STYLE = `
:root{--bg:#f7f3ea;--card:#fffdf8;--ink:#1d2b24;--muted:#5d6b63;--line:#e4ddcd;--accent:#1f5c43;--warn:#a2461f;--bar:#cfe1d6}
@media (prefers-color-scheme:dark){:root{--bg:#121814;--card:#1a221d;--ink:#e9efe9;--muted:#9fb0a6;--line:#2a352f;--accent:#7fc7a2;--warn:#f0a07a;--bar:#2e4a3c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 10px}
.muted{color:var(--muted)}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:16px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px}.tile b{display:block;font-size:24px;font-variant-numeric:tabular-nums}
.tile span{color:var(--muted);font-size:13px}.warn b{color:var(--warn)}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:6px 14px;overflow-x:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:8px 10px 8px 0;border-bottom:1px solid var(--line);vertical-align:top;white-space:nowrap}
th{font-size:12px;color:var(--muted);font-weight:600}tr:last-child td{border-bottom:0}td.wrap{white-space:normal;min-width:220px}
.bar{height:10px;background:var(--bar);border-radius:5px;min-width:2px}.chip{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:0 8px;margin:2px 4px 2px 0;font-size:12px}
.days{display:flex;align-items:flex-end;gap:4px;height:120px;padding:10px 0}.days div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;height:100%}
.days i{display:block;width:100%;background:var(--accent);border-radius:4px 4px 0 0;min-height:2px}.days small{font-size:10px;color:var(--muted)}
.bad{color:var(--warn)}`;

function loginPage(wrong = false): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stash activity</title><style>${STYLE}</style></head>
<body><main style="max-width:380px;padding-top:64px"><h1>Stash activity</h1><p class="muted">Enter the activity secret to see what people are doing.</p>
${wrong ? '<p class="bad">That secret is not right.</p>' : ''}
<form method="post" action="${ACTIVITY_PATH}"><input type="password" name="secret" autocomplete="current-password" autofocus required aria-label="Activity secret" style="width:100%;padding:12px;font-size:17px;border-radius:10px;border:1px solid var(--line)">
<button style="margin-top:12px;width:100%;padding:12px;font-size:17px;border-radius:10px;border:0;background:var(--accent);color:var(--bg)">Open</button></form></main></body></html>`;
}

const pct = (n: number, of: number): string => (of === 0 ? '0%' : `${Math.round((n / of) * 100)}%`);
const ago = (iso: string | undefined, now: number): string => {
  if (!iso) return 'never';
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (mins < 60) return `${mins}m ago`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)}h ago`;
  return `${Math.round(mins / 1440)}d ago`;
};
const day = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });

/** The page, from the report. Every value that came from a record is escaped. */
export function activityPage(r: ActivityReport): string {
  const now = Date.parse(r.asOf);
  const missed = r.missed.notUnderstood + r.missed.didYouMean + r.missed.modelTrouble + r.missed.failed;
  const tile = (n: string | number, label: string, warn = false) => `<div class="tile${warn ? ' warn' : ''}"><b>${n}</b><span>${label}</span></div>`;
  const maxF = Math.max(1, ...r.features.map((f) => f.texts));
  const maxD = Math.max(1, ...r.days.map((d) => d.texts));

  const features = r.features.length === 0
    ? '<p class="muted">Nothing yet. Each text people send from now on shows here.</p>'
    : `<table><tr><th>Feature</th><th>Texts</th><th>People</th><th>Not understood</th><th style="width:40%"></th></tr>${r.features.map((f) => `<tr><td>${esc(FEATURE_LABEL[f.feature] ?? f.feature)}</td><td>${f.texts}</td><td>${f.people}</td><td${f.missed ? ' class="bad"' : ''}>${f.missed}</td><td><div class="bar" style="width:${Math.round((f.texts / maxF) * 100)}%"></div></td></tr>`).join('')}</table>`;

  const days = `<div class="days" role="img" aria-label="Texts per day, last 14 days">${r.days.map((d) => `<div title="${d.day}: ${d.texts} texts from ${d.people} people"><small>${d.texts || ''}</small><i style="height:${Math.round((d.texts / maxD) * 100)}%"></i><small>${day(d.day)}</small></div>`).join('')}</div>`;

  const people = r.rows.length === 0 ? '<p class="muted">No one has signed up yet.</p>' : `<table>
<tr><th>Person</th><th>Last text</th><th>Texts (7d / all)</th><th>Used (30 days)</th><th>Missed</th><th>Payments (sent / made)</th><th>Requests (paid / made)</th><th>Group links (payers)</th><th>Goals</th><th>Bank</th><th>Joined</th></tr>
${r.rows.map((p) => `<tr>
<td><b>${esc(p.name)}</b><br><span class="muted">${esc(p.channel)}${p.stopped ? ' · stopped' : ''}</span></td>
<td>${ago(p.lastText, now)}</td>
<td>${p.texts7} / ${p.textsAll}</td>
<td class="wrap">${p.features.length ? p.features.slice(0, 5).map((f) => `<span class="chip">${esc(FEATURE_LABEL[f.feature] ?? f.feature)} ${f.n}</span>`).join('') : '<span class="muted">nothing yet</span>'}</td>
<td${p.notUnderstood30 ? ' class="bad"' : ''}>${p.notUnderstood30}</td>
<td>${p.payments.sent} / ${p.payments.made}${p.payments.notSent ? ` <span class="bad">(${p.payments.notSent} failed)</span>` : ''}${p.payments.booked ? `<br><span class="muted">${p.payments.booked} booked</span>` : ''}</td>
<td>${p.requests.paid} / ${p.requests.made}</td>
<td>${p.groups.made}${p.groups.made ? ` (${p.groups.payers})` : ''}</td>
<td>${p.goals}</td>
<td>${p.bankLinked ? 'Linked' : '<span class="muted">No</span>'}</td>
<td>${day(p.joinedAt)}</td></tr>`).join('')}</table>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stash activity</title><style>${STYLE}</style></head>
<body><main>
<h1>What people are doing</h1>
<p class="muted">Updated ${esc(new Date(r.asOf).toLocaleString('en-GB', { timeZone: 'Europe/London' }))} (UK time). Reload for the latest.${r.since ? ` Feature tracking since ${esc(day(r.since))}.` : ' Feature tracking starts with the next text.'} No message text or amount is ever kept here.</p>
<div class="tiles">
${tile(r.people.today, 'people texted today')}${tile(r.people.week, 'people this week')}${tile(r.people.month, 'people in 30 days')}${tile(r.people.total, 'signed up')}
${tile(r.texts.week, 'texts this week')}${tile(pct(missed, r.missed.of), 'not understood this week', missed > 0)}
</div>
<h2>Texts per day</h2><div class="card">${days}</div>
<h2>What they use (last 30 days)</h2><div class="card">${features}</div>
<h2>Results so far</h2>
<div class="tiles">
${tile(`${r.totals.paymentsSent} / ${r.totals.payments}`, 'payments sent by the bank / set up')}${tile(`${r.totals.requestsPaid} / ${r.totals.requests}`, 'requests paid / made')}
${tile(`${r.totals.groups} (${r.totals.groupPayers})`, 'group links (people paid)')}${tile(r.totals.goals, 'goals running')}${tile(`${r.totals.banksLinked} / ${r.people.total}`, 'banks linked')}
</div>
<h2>People</h2><div class="card">${people}</div>
<p class="muted" style="margin-top:16px">Not understood this week: ${r.missed.notUnderstood} "not sure what you mean", ${r.missed.didYouMean} "did you mean", ${r.missed.modelTrouble} model trouble, ${r.missed.failed} errors, of ${r.missed.of} texts.</p>
</main></body></html>`;
}
