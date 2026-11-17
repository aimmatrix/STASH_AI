// The simulator / control-panel lock (Phase 3, task 3.1).
//
// Two switches, both must be right:
//   1. SIMULATOR=1: without it the panel, the simulator pages and every admin route are NOT REGISTERED (404).
//   2. ADMIN_SECRET: even with SIMULATOR=1 every one of them needs it. The server REFUSES TO START when
//      SIMULATOR=1 and ADMIN_SECRET is missing or shorter than ADMIN_SECRET_MIN_LENGTH (fail-safe choice:
//      a half-configured server never comes up open).
//
// The secret travels as `x-admin-secret: <secret>` or `Authorization: Bearer <secret>`. A browser cannot send
// a header on a page load or an EventSource, so the panel logs in once (POST /admin/login, a small form) and gets an
// HttpOnly, SameSite=Strict cookie holding an HMAC of the secret (never the secret itself). The secret is never
// accepted in a URL (it would end up in logs and history), so /api/stream works through the cookie.
// Every comparison is constant-time. Wrong attempts are counted per address (ADMIN_FAILURES_PER_IP) and
// turned away with 429 once over; the secret, a cookie and a wrong guess are never logged.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ADMIN_FAILURES_PER_IP, createRateLimiter } from './rateLimit';

type Env = Record<string, string | undefined>;

export const ADMIN_SECRET_MIN_LENGTH = 16;
export const ADMIN_COOKIE = 'stash_admin';
export const ADMIN_LOGIN_PATH = '/admin/login';
/** How long a panel log-in lasts. */
export const ADMIN_COOKIE_MAX_AGE_S = 8 * 60 * 60;

/** True only for the exact value "1". Anything else (unset, "true", "0") leaves the simulator off. */
export const simulatorOn = (env: Env): boolean => env.SIMULATOR === '1';

/** Why the admin secret is not usable, or null when it is fine. */
export function adminSecretProblem(env: Env): string | null {
  const secret = env.ADMIN_SECRET ?? '';
  if (secret.length >= ADMIN_SECRET_MIN_LENGTH) return null;
  return `SIMULATOR=1 needs ADMIN_SECRET to be set, at least ${ADMIN_SECRET_MIN_LENGTH} characters (for example openssl rand -hex 24). The server will not start without it.`;
}

/** Constant-time string compare that does not leak the length: both sides are hashed first. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

function cookieValue(secret: string): string {
  return createHmac('sha256', secret).update('stash-admin-session-v1').digest('hex');
}

function readCookie(header: unknown, name: string): string | undefined {
  if (typeof header !== 'string') return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

const LOGIN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stash admin</title></head>
<body style="font:17px/1.5 -apple-system,Segoe UI,sans-serif;max-width:380px;margin:64px auto;padding:0 16px">
<h1 style="font-size:22px">Stash admin</h1><p>Enter the admin secret to open the control panel.</p>
<form method="post" action="${ADMIN_LOGIN_PATH}"><input type="password" name="secret" autocomplete="current-password" autofocus required style="width:100%;padding:12px;font-size:17px;box-sizing:border-box">
<button style="margin-top:12px;width:100%;padding:12px;font-size:17px">Open</button></form></body></html>`;

export interface AdminAuth {
  /** onRequest hook for one admin route: lets the request through or answers 401 / 429 itself. */
  guard(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | void>;
  /** Handler for POST /admin/login. */
  login(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply>;
  /** Does this request carry the secret (header, bearer or panel cookie)? Counts nothing. */
  isAdmin(req: FastifyRequest): boolean;
}

/** Only call when simulatorOn(env) and adminSecretProblem(env) === null. */
export function createAdminAuth(env: Env, o: { now: () => number }): AdminAuth {
  const secret = env.ADMIN_SECRET as string;
  const want = cookieValue(secret);
  const failures = createRateLimiter({ ...ADMIN_FAILURES_PER_IP, now: o.now, byAddress: true });
  const secure = /^https:/i.test(env.PUBLIC_BASE_URL?.trim() ?? '');

  const header = (req: FastifyRequest): string | undefined => {
    const h = req.headers['x-admin-secret'];
    if (typeof h === 'string' && h) return h;
    const a = req.headers.authorization;
    const m = typeof a === 'string' ? /^Bearer\s+(.+)$/i.exec(a) : null;
    return m ? m[1].trim() : undefined;
  };
  const isAdmin = (req: FastifyRequest): boolean => {
    const h = header(req);
    if (h !== undefined && safeEqual(h, secret)) return true;
    const c = readCookie(req.headers.cookie, ADMIN_COOKIE);
    return c !== undefined && safeEqual(c, want);
  };
  const tooMany = (reply: FastifyReply) =>
    reply.code(429).header('Retry-After', '60').send({ error: 'Too many wrong tries. Please wait a minute.' });

  return {
    isAdmin,
    async guard(req, reply) {
      if (!failures.peek(req.ip)) return tooMany(reply);
      if (isAdmin(req)) return;
      failures.record(req.ip);
      reply.header('Cache-Control', 'no-store');
      const wantsPage = req.method === 'GET' && String(req.headers.accept ?? '').includes('text/html')
        && (req.url.split('?')[0] === '/' || req.url.split('?')[0] === '/chat');
      if (wantsPage) return reply.code(401).header('Content-Type', 'text/html; charset=utf-8').send(LOGIN_PAGE);
      return reply.code(401).send({ error: 'The admin secret is needed for this.' });
    },
    async login(req, reply) {
      if (!failures.peek(req.ip)) return tooMany(reply);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const given = typeof body.secret === 'string' ? body.secret : '';
      if (!safeEqual(given, secret)) {
        failures.record(req.ip);
        return reply.code(401).header('Cache-Control', 'no-store').send({ error: 'That secret is not right.' });
      }
      reply.header('Cache-Control', 'no-store');
      reply.header('Set-Cookie',
        `${ADMIN_COOKIE}=${want}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_COOKIE_MAX_AGE_S}${secure ? '; Secure' : ''}`);
      if (String(req.headers['content-type'] ?? '').includes('application/x-www-form-urlencoded')) return reply.redirect('/', 303);
      return reply.send({ ok: true });
    },
  };
}
