// Hardening D2 (live probe 8.1, NEW): ONE dead-link page for every token route (/link, /pay, /billing, /s, /verify), whatever the reason:
// an unknown, expired, used, malformed or over-long token gets the same status, the same headers and the same bytes. Before this each
// route had its own wording, which told a prober which kind of link a token was.
import type { FastifyReply } from 'fastify';
import { DEAD_LINK_BODY, DEAD_LINK_TITLE } from '../copy/linkPages';
import { linkPageHeaders } from './pageHeaders';
import { heading, ICON, iconTile, THEME_STYLE, themedPage } from './theme';

/** Longest token any route reads (brain/identity.ts cleanToken uses the same bound). Longer: the dead page, nothing looked up. */
export const MAX_TOKEN_LENGTH = 200;

/**
 * The page's bytes: fixed, nothing from the request in it. The stashai.co.uk look (server/theme.ts, owner 24 Nov 2026), its one style
 * THEME_STYLE by hash (linkPageHeaders).
 */
export const DEAD_LINK_HTML = themedPage({
  title: DEAD_LINK_TITLE,
  body: `${iconTile(ICON.clock, 'calm')}${heading('This link isn\u2019t', 'working.')}<p>${DEAD_LINK_BODY}</p>`
    + '<p class="note">Need help? <a href="mailto:support@stashai.co.uk">support@stashai.co.uk</a></p>',
});

/** The dead-link page's headers for a server whose public address is `baseUrl` (HSTS on https). */
export function deadLinkHeaders(baseUrl: string | undefined): Record<string, string> {
  return { ...linkPageHeaders(baseUrl, THEME_STYLE), 'Content-Type': 'text/html; charset=utf-8' };
}

/** Answers the dead-link page (404). */
export function sendDeadLink(reply: FastifyReply, baseUrl: string | undefined): FastifyReply {
  return reply.code(404).headers(deadLinkHeaders(baseUrl)).send(DEAD_LINK_HTML);
}
