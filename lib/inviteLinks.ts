// lib/inviteLinks.ts
//
// Canonical invite-link builder + parser for shareable links across split
// bills, goals, and any future invite flow.
//
// Why both schemes:
//   - https://stashai.co.uk/join/<code>        (Universal Link — installed app
//                                                opens directly; non-installed
//                                                recipients see a landing page)
//   - https://stash.astraai.co.uk/join/<code>   (legacy host — still parsed, see
//                                                KNOWN_WEB_HOSTS below)
//   - stashai://join-split/<code>              (legacy custom scheme — kept so
//                                                older clients still work; same
//                                                for join-goal / join-challenge)
//   - stashai://join/<code>[?k=goal|challenge] (scheme form the older landing
//                                                pages emitted; kind from ?k=,
//                                                default split)
//
// Every scheme form also parses with a third slash (stashai:///join-split/…),
// which app/_layout.tsx builds for its own push-tap fallback URL.
//
// Producers (the share sheet) should prefer the HTTPS form; consumers (the
// deep-link handler) accept all of them.

export type InviteKind = 'split' | 'goal' | 'challenge';

/**
 * Map a `?k=` value to an invite kind. Anything unknown is 'split' — the route
 * file resolves whether the code is real. Shared by the URL parser and
 * app/join/[code].tsx so the two can never route the same link differently.
 */
export function inviteKindFromParam(k: string | null | undefined): InviteKind {
    // String() because expo-router hands a repeated ?k= over as an array.
    const v = String(k ?? '').toLowerCase();
    return v === 'goal' ? 'goal' : v === 'challenge' ? 'challenge' : 'split';
}

const WEB_HOST = 'https://stashai.co.uk';

/**
 * Every host we still accept on *inbound* links. `stash.astraai.co.uk` is the
 * legacy host: it is compiled into the associated-domains of every build
 * shipped before the stashai.co.uk cutover, and it is baked into every invite
 * link already shared or emailed. It must keep parsing indefinitely — dropping
 * it silently breaks old links for anyone who has not updated.
 */
const KNOWN_WEB_HOSTS = ['stashai.co.uk', 'stash.astraai.co.uk'] as const;

const HOST_ALTERNATION = KNOWN_WEB_HOSTS.map((h) => h.replace(/\./g, '\\.')).join('|');

const INVITE_URL_RE = new RegExp(
    `^https?://(?:www\\.)?(?:${HOST_ALTERNATION})/join/([A-Z0-9]{1,10})(?:[/?#].*)?$`,
    'i',
);

/**
 * Build a shareable HTTPS invite URL. This is what we put in `Share.share`,
 * SMS messages, emails — anywhere a recipient might not have the app yet.
 *
 *   buildInviteUrl('split', 'AB12CD') → 'https://stashai.co.uk/join/AB12CD?k=split'
 */
export function buildInviteUrl(kind: InviteKind, code: string): string {
    const clean = code.trim().toUpperCase();
    return `${WEB_HOST}/join/${encodeURIComponent(clean)}?k=${kind}`;
}


const SCHEME_PATH: Record<InviteKind, string> = {
    split: 'join-split',
    goal: 'join-goal',
    challenge: 'join-challenge',
};

const KIND_LABEL: Record<InviteKind, string> = {
    split: 'split bill',
    goal: 'savings goal',
    challenge: 'challenge',
};

/**
 * Compose the share-sheet message body. Includes both the HTTPS link
 * (recipients without the app get a landing page) and the raw code (for
 * users who prefer to paste it into "Join a bill" inside the app).
 */
export function buildShareMessage(opts: {
    kind: InviteKind;
    code: string;
    title: string;
}): string {
    const url = buildInviteUrl(opts.kind, opts.code);
    const kindLabel = KIND_LABEL[opts.kind];
    return [
        `Join my ${kindLabel} "${opts.title}" on Stash AI:`,
        url,
        '',
        `Or open Stash AI and enter code ${opts.code.toUpperCase()}.`,
    ].join('\n');
}

interface ParsedInvite {
    kind: InviteKind;
    code: string;
}

/**
 * Extract the invite kind + code from any URL we recognise. Returns null if
 * the URL is not an invite link. Accepts the https and every stashai:// form.
 */
export function parseInviteUrl(rawUrl: string): ParsedInvite | null {
    if (!rawUrl) return null;
    const url = rawUrl.trim();

    // ?k= from anywhere in the query (utm params may come first).
    const kindParam = url.match(/[?&]k=([a-z]+)/i)?.[1];

    // https://stashai.co.uk/join/<CODE>?k=split|goal  (universal link).
    // Also matches the legacy stash.astraai.co.uk host — see KNOWN_WEB_HOSTS.
    const httpsMatch = url.match(INVITE_URL_RE);
    if (httpsMatch) {
        // Unknown kinds default to 'split' — we'll route split codes to the
        // split route and the route file itself resolves whether the code is valid.
        return { kind: inviteKindFromParam(kindParam), code: httpsMatch[1].toUpperCase() };
    }

    // stashai://join/<CODE>[?k=goal|challenge]  (scheme form the older landing
    // pages emitted). The code must end at / ? # or the end of the string, so
    // trailing junk (`AB12CD!!`) is rejected rather than half-read. The `join/`
    // slash also keeps join-split/… and joinx/… out of this branch.
    const joinMatch = url.match(/^stashai:\/\/\/?join\/([A-Z0-9]{1,10})(?:[/?#]|$)/i);
    if (joinMatch) {
        return { kind: inviteKindFromParam(kindParam), code: joinMatch[1].toUpperCase() };
    }

    // Legacy per-kind schemes. Like the branch above, they take an optional
    // third slash (stashai:///…) and, unchanged from before, no end anchor.

    // stashai://join-split/<CODE>  (legacy split scheme)
    const splitMatch = url.match(/^stashai:\/\/\/?join-split\/([A-Z0-9]{1,10})/i);
    if (splitMatch) return { kind: 'split', code: splitMatch[1].toUpperCase() };

    // stashai://join-goal/<CODE>   (legacy goal scheme — handled elsewhere
    //                                but parsed here for completeness)
    const goalMatch = url.match(/^stashai:\/\/\/?join-goal\/([A-Z0-9]{1,10})/i);
    if (goalMatch) return { kind: 'goal', code: goalMatch[1].toUpperCase() };

    // stashai://join-challenge/<CODE>
    const challengeMatch = url.match(/^stashai:\/\/\/?join-challenge\/([A-Z0-9]{1,10})/i);
    if (challengeMatch) return { kind: 'challenge', code: challengeMatch[1].toUpperCase() };

    return null;
}

/**
 * In-app destination for a parsed invite. The expo-router path the caller
 * should `router.push()` once the user is authenticated.
 */
export function routeForInvite(invite: ParsedInvite): string {
    return `/${SCHEME_PATH[invite.kind]}/${invite.code}`;
}
