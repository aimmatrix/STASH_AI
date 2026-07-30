// lib/inviteLinks.ts
//
// Canonical invite-link builder + parser for shareable links across split
// bills, goals, and any future invite flow.
//
// Why both schemes:
//   - https://stash.astraai.co.uk/join/<code>   (Universal Link — installed app
//                                                opens directly; non-installed
//                                                recipients see a landing page)
//   - stashai://join-split/<code>              (legacy custom scheme — kept so
//                                                older clients still work)
//
// Producers (the share sheet) should prefer the HTTPS form; consumers (the
// deep-link handler) accept both.

export type InviteKind = 'split' | 'goal' | 'challenge';

const WEB_HOST = 'https://stash.astraai.co.uk';

/**
 * Build a shareable HTTPS invite URL. This is what we put in `Share.share`,
 * SMS messages, emails — anywhere a recipient might not have the app yet.
 *
 *   buildInviteUrl('split', 'AB12CD') → 'https://stash.astraai.co.uk/join/AB12CD?k=split'
 */
export function buildInviteUrl(kind: InviteKind, code: string): string {
    const clean = code.trim().toUpperCase();
    return `${WEB_HOST}/join/${encodeURIComponent(clean)}?k=${kind}`;
}

/**
 * Build the legacy `stashai://` deep-link form. Useful for in-app QR codes
 * and any flow we know is between two installed clients.
 */
export function buildSchemeUrl(kind: InviteKind, code: string): string {
    const clean = code.trim().toUpperCase();
    const path = SCHEME_PATH[kind];
    return `stashai://${path}/${encodeURIComponent(clean)}`;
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
 * the URL is not an invite link. Accepts both scheme forms.
 */
export function parseInviteUrl(rawUrl: string): ParsedInvite | null {
    if (!rawUrl) return null;
    const url = rawUrl.trim();

    // https://stash.astraai.co.uk/join/<CODE>?k=split|goal  (universal link)
    const httpsMatch = url.match(
        /^https?:\/\/stash\.astraai\.co\.uk\/join\/([A-Z0-9]{1,10})(?:[/?#].*)?$/i,
    );
    if (httpsMatch) {
        const code = httpsMatch[1].toUpperCase();
        const k = url.match(/[?&]k=([a-z]+)/i)?.[1]?.toLowerCase();
        // Default to 'split' — we'll route split codes to the split route
        // and the route file itself resolves whether the code is valid.
        const kind: InviteKind =
            k === 'goal' ? 'goal' : k === 'challenge' ? 'challenge' : 'split';
        return { kind, code };
    }

    // stashai://join-split/<CODE>  (legacy split scheme)
    const splitMatch = url.match(/^stashai:\/\/join-split\/([A-Z0-9]{1,10})/i);
    if (splitMatch) return { kind: 'split', code: splitMatch[1].toUpperCase() };

    // stashai://join-goal/<CODE>   (legacy goal scheme — handled elsewhere
    //                                but parsed here for completeness)
    const goalMatch = url.match(/^stashai:\/\/join-goal\/([A-Z0-9]{1,10})/i);
    if (goalMatch) return { kind: 'goal', code: goalMatch[1].toUpperCase() };

    // stashai://join-challenge/<CODE>
    const challengeMatch = url.match(/^stashai:\/\/join-challenge\/([A-Z0-9]{1,10})/i);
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
