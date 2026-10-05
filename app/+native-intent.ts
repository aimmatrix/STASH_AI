// app/+native-intent.ts
//
// Expo Router's hook for rewriting an incoming native deep-link URL BEFORE it is
// turned into a route. It runs for every cold-start URL (`initial: true`) and
// every warm `url` event (`initial: false`), and whatever we return is what the
// router tries to match. Returning `path` unchanged is a no-op, which is what
// this file does for everything except the two shapes below
// (the https reset-password fragment, and the website money-check link).
//
// ── Why it exists: https + URL fragment ──────────────────────────────────────
// Supabase's password-recovery link carries its credential in the fragment
// (implicit flow: `#access_token=…&refresh_token=…&type=recovery`) or the query
// (PKCE: `?code=…`). Expo Router derives the route with
// `extractExpoPathFromURL`, which treats the two link shapes differently:
//
//   stashai://reset-password#access_token=…   →  "reset-password"          ✅
//   https://<site>/reset-password#access_token=…
//                                             →  "reset-password#access_token=…"  ❌
//
// For custom schemes the fragment is dropped (the URL is rebuilt from
// host + pathname + query). For https universal links the path is taken as
// `href.replace(origin, '')`, so the fragment stays glued to the last segment
// and no longer matches the `reset-password` route — the user lands on
// +not-found instead of the reset screen. The `?code=` shape is unaffected.
//
// So: strip the fragment from https reset-password links. The token is NOT lost
// — app/_layout.tsx registers its own `Linking` listener (and reads
// `getInitialURL()`), both of which see the raw URL with the fragment intact and
// stash it under PENDING_RECOVERY_KEY; app/(auth)/reset-password.tsx reads that
// key (and falls back to `getInitialURL()` itself). This hook only fixes which
// SCREEN gets mounted; it never touches how the token is read.
//
// Deliberately narrow: only http(s) URLs, only the /reset-password path, only
// when a fragment is present. Every other deep link is passed through untouched
// so this file can't regress /join, /add-friend, or the stashai:// scheme.

// confirm-email (signup confirmation) carries its token the same way and needs
// the identical fragment-strip so the https link shape matches its route.
const RESET_PASSWORD_PATH = /^\/(?:reset-password|confirm-email)(?:\/.*)?$/i;

// ── Website money check: /audit/<CODE> → /web-audit/<CODE> ───────────────────
// The in-app /audit route is the Audit tab (app/(tabs)/audit.tsx), so the
// universal link the website QR and emails carry (https://stashai.co.uk/audit/
// <CODE>, also www.) cannot land on a same-named route. It is rewritten to the
// code route, app/web-audit/[code].tsx, which hands the audit to the claim flow
// (lib/webAudit.ts). Exactly ONE segment after /audit/ qualifies: bare /audit
// (the Audit tab / the web page), /audit/ and /audit/<x>/<y> pass through, and
// so does every other host and the stashai:// scheme (whose own web-audit link
// already matches the route). Query and fragment are dropped: the fragment would
// otherwise glue itself to the code (the reset-password problem above), and
// nothing on the route reads either; the raw URL still reaches the root
// deep-link handler, which stores the code.
const WEB_AUDIT_LINK = /^(https:\/\/(?:www\.)?stashai\.co\.uk)?\/audit\/([^/?#]+)\/?(?:[?#].*)?$/i;

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
    try {
        const audit = path.match(WEB_AUDIT_LINK);
        if (audit) return `${audit[1] ?? ''}/web-audit/${audit[2]}`;

        if (!/^https?:\/\//i.test(path)) return path;

        const hashIndex = path.indexOf('#');
        if (hashIndex < 0) return path;

        // Cheap pathname extraction that doesn't depend on a URL polyfill:
        // everything after "scheme://host" up to the first ? or #.
        const afterScheme = path.slice(path.indexOf('://') + 3);
        const slash = afterScheme.indexOf('/');
        if (slash < 0) return path;
        const pathname = afterScheme.slice(slash).split(/[?#]/)[0];
        if (!RESET_PASSWORD_PATH.test(pathname)) return path;

        // Drop the fragment; keep any query string (PKCE `?code=` lives there).
        return path.slice(0, hashIndex);
    } catch {
        // A rewrite must never be able to break deep linking.
        return path;
    }
}
