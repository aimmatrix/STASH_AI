/**
 * Every Supabase edge function must say who may call it.
 *
 * `verify_jwt = false` turns off the gateway's sign-in check, so the function's own code is the
 * only thing between the internet and the service-role key. This guard fails when:
 *   - a function folder is missing from supabase/config.toml (an undeclared function silently gets
 *     the gateway default, which already broke the cron fleet once), or
 *   - a `verify_jwt = false` function has no recognised check of its own and is not on the short,
 *     reasoned list of endpoints that are public on purpose.
 *
 * Adding a new public endpoint means adding it to PUBLIC_ON_PURPOSE with the reason and the
 * property that keeps it safe. Security review 2026-12-04 (docs/security/review-2026-12-04.md).
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..');
const FUNCTIONS_DIR = join(ROOT, 'supabase', 'functions');

const config = readFileSync(join(ROOT, 'supabase', 'config.toml'), 'utf8');

/** `[functions.<name>]` sections and their verify_jwt value ('true' | 'false' | undefined). */
function declaredFunctions(): Map<string, string | undefined> {
    const out = new Map<string, string | undefined>();
    const sections = config.split(/^\[/m).slice(1);
    for (const section of sections) {
        const header = /^functions\.([^\]]+)\]/.exec(section);
        if (!header) continue;
        const verify = /^verify_jwt\s*=\s*(true|false)\s*$/m.exec(section);
        out.set(header[1], verify?.[1]);
    }
    return out;
}

function functionFolders(): string[] {
    return readdirSync(FUNCTIONS_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
        .map((d) => d.name)
        .filter((name) => existsSync(join(FUNCTIONS_DIR, name, 'index.ts')))
        .sort();
}

const source = (name: string) => readFileSync(join(FUNCTIONS_DIR, name, 'index.ts'), 'utf8');

/** A check the function runs itself: a signed-in user, the cron bearer, a provider signature or a database-held secret. */
const OWN_CHECK = new RegExp(
    [
        String.raw`\b(requireAuthenticatedUser|requireProUser|requireBenchAdmin|requireSolonVoiceAccess|requireProOrActiveSolonCall)\s*\(`,
        String.raw`\bassertCronAuth\s*\(`,
        String.raw`\bauth\.getUser\s*\(`,
        String.raw`\bverify\w*(Signature|Webhook|Token)\w*\s*\(`,
        String.raw`\bget_system_secret\b`,
        String.raw`\bREVENUECAT_WEBHOOK_SECRET\b`,
    ].join('|'),
);

/**
 * Endpoints anyone on the internet may call. Each one names why, and `safe` is the property that
 * must stay true for that to be acceptable.
 */
const PUBLIC_ON_PURPOSE: Record<string, { why: string; safe: (src: string) => boolean }> = {
    invite: {
        why: 'Redirects a shared invite link to the landing page; reads nothing.',
        safe: (src) => !/SERVICE_ROLE/.test(src) && !/createClient/.test(src),
    },
    'plaid-redirect': {
        why: "Bounces Plaid's browser back into the app with a fixed list of status parameters.",
        safe: (src) => !/SERVICE_ROLE/.test(src) && !/createClient/.test(src),
    },
    'enablebanking-redirect': {
        why: "Bounces the bank's browser back into the app; the signed state is checked by enablebanking-callback.",
        safe: (src) => !/SERVICE_ROLE/.test(src) && !/createClient/.test(src),
    },
    'invite-preview': {
        why: 'Shows the inviter name and goal or bill title on the public invite pages.',
        safe: (src) => /rate_limit_hit/.test(src),
    },
    'goal-invite': {
        why: 'Old invite landing page. Its only read is get_goal_preview_by_code, which refuses callers without a signed-in user.',
        safe: (src) => !/\.from\(/.test(src) && (src.match(/\.rpc\(/g) ?? []).length === 1 && /get_goal_preview_by_code/.test(src),
    },
    'retry-friend-request-emails-20260910': {
        why: 'Retired one-off; answers 410 to everything.',
        safe: (src) => /status:\s*410/.test(src) && !/SERVICE_ROLE/.test(src),
    },
};

describe('edge function access guard', () => {
    const declared = declaredFunctions();
    const folders = functionFolders();

    it('finds the functions and the config', () => {
        expect(folders.length).toBeGreaterThan(50);
        expect(declared.size).toBeGreaterThan(50);
    });

    it('declares every function in supabase/config.toml with an explicit verify_jwt', () => {
        const missing = folders.filter((name) => declared.get(name) === undefined);
        expect(missing).toEqual([]);
    });

    it('has no config section for a function that does not exist', () => {
        const orphans = [...declared.keys()].filter((name) => !folders.includes(name)).sort();
        expect(orphans).toEqual([]);
    });

    it('gives every verify_jwt = false function its own caller check, or a reason to be public', () => {
        const unguarded = folders
            .filter((name) => declared.get(name) === 'false')
            .filter((name) => !(name in PUBLIC_ON_PURPOSE))
            .filter((name) => !OWN_CHECK.test(source(name)));
        expect(unguarded).toEqual([]);
    });

    it.each(Object.entries(PUBLIC_ON_PURPOSE))('%s stays safe to leave public', (name, entry) => {
        expect(folders).toContain(name);
        expect(declared.get(name)).toBe('false');
        expect(entry.why.length).toBeGreaterThan(10);
        expect(entry.safe(source(name))).toBe(true);
    });

    it('never answers a public endpoint with a wildcard origin and the service-role key together', () => {
        // A wildcard origin is fine on a function that checks a signed-in user (the browser cannot
        // send another site's token). It is not fine on one that is public on purpose.
        const offenders = Object.keys(PUBLIC_ON_PURPOSE).filter((name) => {
            const src = source(name);
            return /Access-Control-Allow-Origin['"]?\s*:\s*['"]\*/.test(src) && /SERVICE_ROLE/.test(src);
        });
        expect(offenders).toEqual([]);
    });
});
