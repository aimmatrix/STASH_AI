// Hardening R6: the one-time export page for "export my data" (DATA_VIEW_ENABLED=1 with PASSKEY_ENABLED unset; lock/exportLink.ts).
//   GET  /export/:token  -> "Your Stash data" and one button. Nothing about the person is on it; the same bytes for every live token. A GET
//                           never uses the link up, so a link preview cannot spend it.
//   POST /export/:token  -> the tap: the link is used up FIRST, the export is built and counted (lock/export.ts takeExport, EXPORTS_PER_DAY),
//                           and the page lists it (the allow-list in lock/export.ts buildExport; nothing else of the record).
// Headers: the link pages' set (server/pageHeaders.ts linkPageHeaders): Cache-Control no-store, Referrer-Policy no-referrer, and a CSP of
// default-src 'none' with only this page's one inline style (by hash), forms to this origin and nothing else (no script at all).
//
// FAIL-SAFE: a wrong, used, expired, failed-out or stopped person's token, or any token while the switches say otherwise, gets the shared
// dead-link page. A tap from another site, or without this token in the form body, counts a failure on the link (VERIFY_MAX_FAILS kills it)
// and gets the same "that didn't go through" page. Per-IP rate limit on every /export request. A token or a value is never logged.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Deps } from '../types';
import { errorName } from '../log';
import { createRateLimiter } from './rateLimit';
import { linkPageHeaders } from './pageHeaders';
import { sendDeadLink } from './deadLink';
import { securityCounters } from './securityCounters';
import { consumeExportLink, exportLinksOn, exportPath, findByExportToken, noteExportFailure } from '../lock/exportLink';
import { takeExport } from '../lock/export';
import * as copy from '../copy/dataExport';
import * as sec from '../copy/security';

const MINUTE = 60 * 1000;
/** /export hits (page and tap together) from one address. */
export const EXPORT_PAGE_PER_IP = { limit: 30, windowMs: MINUTE };

const STYLE = `:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#101211;--card:#181b1a;--ink:#eef0ef;--muted:#9aa19e;--line:#2a2f2d;--brand:#3fb594;--brand-ink:#06261d}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:640px;margin:0 auto;padding:40px 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:24px;overflow-wrap:anywhere}
h1{font-size:24px;margin:0 0 8px}h2{font-size:19px;margin:24px 0 8px}p{margin:8px 0;color:var(--muted)}
ul{margin:0;padding:0 0 0 18px}li{margin:6px 0}dl{margin:0}dt{color:var(--muted);font-size:15px}dd{margin:0 0 6px}
pre{white-space:pre-wrap;font-size:13px;background:var(--bg);padding:12px;border-radius:12px}
.btn{display:block;width:100%;text-align:center;margin-top:16px;background:var(--brand);color:var(--brand-ink);padding:14px;border-radius:12px;border:0;font:600 17px/1.2 inherit;cursor:pointer}`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function shell(body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer"><title>${esc(copy.EXPORT_PAGE_TITLE)}</title>
<style>${STYLE}</style></head><body><main><div class="card">${body}</div></main></body></html>`;
}

/** The page before the tap: the same bytes for every live token except the token in the form (its own path). */
export function renderExportStart(token: string): string {
  return shell(`<h1>${esc(copy.EXPORT_PAGE_TITLE)}</h1><p>${esc(copy.EXPORT_PAGE_LEAD)}</p>
<form method="post" action="${esc(exportPath(token))}"><input type="hidden" name="t" value="${esc(token)}"><button class="btn" type="submit">${esc(copy.EXPORT_PAGE_BUTTON)}</button></form>`);
}

/** "Address", "createdAt" -> "created at". */
const words = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();

/** Any value of the (already allow-listed and scrubbed) export, as HTML: every string escaped. */
function valueHtml(v: unknown, depth = 0): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return esc(v);
  if (typeof v === 'number' || typeof v === 'boolean') return esc(String(v));
  if (Array.isArray(v)) {
    if (v.length === 0) return esc(copy.EXPORT_NONE);
    return `<ul>${v.map((x) => `<li>${valueHtml(x, depth + 1)}</li>`).join('')}</ul>`;
  }
  if (typeof v === 'object' && depth < 6) {
    return `<dl>${Object.entries(v as Record<string, unknown>).map(([k, x]) => `<dt>${esc(words(k))}</dt><dd>${valueHtml(x, depth + 1)}</dd>`).join('')}</dl>`;
  }
  return '';
}

/** The page once tapped: each section of the export under its heading, then the same data as JSON, folded away. */
export function renderExportData(file: Record<string, unknown>): string {
  const sections = Object.entries(file)
    .filter(([k]) => k !== 'about' && k !== 'exportedAt')
    .map(([k, v]) => `<h2>${esc(copy.EXPORT_SECTIONS[k] ?? words(k))}</h2>${valueHtml(v) || esc(copy.EXPORT_NONE)}`)
    .join('\n');
  return shell(`<h1>${esc(copy.EXPORT_PAGE_TITLE)}</h1><p>${esc(copy.EXPORT_SHOWN_LEAD)}</p>
${sections}
<details><summary>${esc(copy.EXPORT_RAW_SUMMARY)}</summary><pre>${esc(JSON.stringify(file, null, 2))}</pre></details>`);
}

function renderExportNote(text: string): string {
  return shell(`<h1>${esc(copy.EXPORT_PAGE_TITLE)}</h1><p>${esc(text)}</p>`);
}

export interface ExportRoutesOptions {
  deps: Deps;
  env: Record<string, string | undefined>;
  /** The public base URL: a tap from any other origin is refused. */
  baseUrl: string;
  /** Wall-clock ms for the rate limit (tests pass a fake). Default Date.now. Token ages use deps.clock. */
  now?: () => number;
  log?: (line: string) => void;
}

function originOf(url: string): string | null {
  try { return new URL(url).origin; } catch { return null; }
}

export function registerExportRoutes(app: FastifyInstance, o: ExportRoutesOptions): void {
  // Off (DATA_VIEW_ENABLED unset, or PASSKEY_ENABLED=1 where the Face ID step stays in front): no route at all, the usual 404.
  if (!exportLinksOn(o.env)) return;
  const { deps, env, baseUrl } = o;
  const log = o.log ?? (() => {});
  const byIp = createRateLimiter({ ...EXPORT_PAGE_PER_IP, now: o.now ?? Date.now, byAddress: true });
  const ownOrigin = originOf(baseUrl);
  const headers = { ...linkPageHeaders(baseUrl, STYLE), 'Content-Type': 'text/html; charset=utf-8' };
  const html = (reply: FastifyReply, status: number, body: string) => reply.code(status).headers(headers).send(body);
  const gone = (reply: FastifyReply, ip: string) => {
    securityCounters().deadToken(ip);
    return sendDeadLink(reply, baseUrl);
  };
  const limited = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!byIp.take(req.ip).ok) return html(reply, 429, renderExportNote(copy.EXPORT_PAGE_BUSY));
  };

  app.get<{ Params: { token: string } }>('/export/:token', { onRequest: limited }, async (req, reply) => {
    const hit = findByExportToken(deps, req.params.token, env);
    if (!hit) return gone(reply, req.ip);
    return html(reply, 200, renderExportStart(hit.link.token));
  });

  app.post<{ Params: { token: string }; Body: unknown }>('/export/:token', { onRequest: limited }, async (req, reply) => {
    const hit = findByExportToken(deps, req.params.token, env);
    if (!hit) return gone(reply, req.ip);
    const { state, link } = hit;
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    // no-referrer page: the real form says Origin: null with Sec-Fetch-Site: same-origin (as the split page's "I've paid").
    const crossOrigin = typeof origin === 'string' && origin !== '' && origin !== 'null' && origin !== ownOrigin;
    const crossSite = typeof site === 'string' && site !== 'same-origin' && site !== 'none';
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (crossOrigin || crossSite || (origin === 'null' && site !== 'same-origin') || body.t !== link.token) {
      noteExportFailure(state, link.token);
      deps.store.put(state);
      return html(reply, 403, renderExportNote(sec.LOCK_UNAVAILABLE));
    }
    // Used up and saved BEFORE anything is built: a second tap, or a failure below, can never show it twice.
    consumeExportLink(state, link.token);
    deps.store.put(state);
    try {
      const file = takeExport(deps, state);
      if (!file) return html(reply, 200, renderExportNote(sec.EXPORT_PAGE_LIMIT));
      return html(reply, 200, renderExportData(file));
    } catch (err) {
      log(`export page failed (${errorName(err)})`);
      return html(reply, 500, renderExportNote(sec.LOCK_UNAVAILABLE));
    }
  });
}
