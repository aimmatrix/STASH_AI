// Hardening D2 (live probe 8.1, NEW): ONE dead-link page for every token route (/link, /pay, /billing, /s, /verify), whatever the reason:
// an unknown, expired, used, malformed or over-long token gets the same status, the same headers and the same bytes. Before this each
// route had its own wording, which told a prober which kind of link a token was.
import type { FastifyReply } from 'fastify';
import { DEAD_LINK_BODY, DEAD_LINK_TITLE } from '../copy/linkPages';
import { linkPageHeaders } from './pageHeaders';

/** Longest token any route reads (brain/identity.ts cleanToken uses the same bound). Longer: the dead page, nothing looked up. */
export const MAX_TOKEN_LENGTH = 200;

const STYLE = `
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0}
@media (prefers-color-scheme:dark){:root{--bg:#101211;--card:#181b1a;--ink:#eef0ef;--muted:#9aa19e;--line:#2a2f2d}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:440px;margin:0 auto;padding:48px 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:24px}
h1{font-size:24px;margin:0 0 8px}p{margin:8px 0;color:var(--muted)}
`;

/** The page's bytes: fixed, nothing from the request in it. */
export const DEAD_LINK_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${DEAD_LINK_TITLE.replace(/'/g, '&#39;')}</title>
<style>${STYLE}</style></head><body><main><div class="card"><h1>${DEAD_LINK_TITLE.replace(/'/g, '&#39;')}</h1><p>${DEAD_LINK_BODY}</p></div></main></body></html>`;

/** The dead-link page's headers for a server whose public address is `baseUrl` (HSTS on https). */
export function deadLinkHeaders(baseUrl: string | undefined): Record<string, string> {
  return { ...linkPageHeaders(baseUrl, STYLE), 'Content-Type': 'text/html; charset=utf-8' };
}

/** Answers the dead-link page (404). */
export function sendDeadLink(reply: FastifyReply, baseUrl: string | undefined): FastifyReply {
  return reply.code(404).headers(deadLinkHeaders(baseUrl)).send(DEAD_LINK_HTML);
}
