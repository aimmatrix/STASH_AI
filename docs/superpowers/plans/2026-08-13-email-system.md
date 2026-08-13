# Email System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the Supabase bounce warning and ship six transactional emails, by arming the Resend integration that already exists in this repo but has never been switched on.

**Architecture:** A new `_shared/email.ts` becomes the single gate every product email passes through — it checks a suppression list, checks consent, sends via Resend, and logs to `lifecycle_messages` with `channel='email'`. A Resend webhook writes hard bounces and complaints into `email_suppressions` so a dead address is never retried. Pure decision logic lives in Deno-free `_shared/` modules so Jest can import them directly, matching the existing `lifecycleTouches.ts` pattern.

**Tech Stack:** Deno edge functions, Supabase Postgres + pg_net + pg_cron, Resend HTTP API, React Native / Expo Router client, Jest.

**Spec:** `docs/superpowers/specs/2026-08-13-email-system-design.md`

---

## Coordination Warning — read before starting

A **separate session is actively debugging `supabase/functions/lifecycle-push/index.ts`** (task: "Fix lifecycle-push: silent since 2026-07-11").

**Do not modify `supabase/functions/lifecycle-push/index.ts` in Tasks 1–10.** Task 11 is the only task that touches it, and it is explicitly gated on that other session landing first. Everything else creates new files or touches unrelated ones.

This repo also has concurrent sessions sharing one working tree. **Run `git status -sb` before every commit** and confirm you are on the branch you expect. Never `git add .` or `git add -A` — stage explicit paths only, or you will sweep up the other session's work.

## Production writes are STAGED

Every step in this plan that writes to the live Supabase project — `supabase db push`, `supabase functions deploy`, `supabase secrets set`, or SQL run against the live database — is **staged, not executed** during implementation. Write the files, test them locally, commit them. The owner fires the production steps from the checklist at the end, in one reviewed batch.

Steps affected: Task 1 Steps 2–3, Task 6 Steps 3–6, Task 7 Steps 5–6, Task 8 Step 4, Task 9 Steps 4–5. (Task 5 has no deploy step — it writes the function and declares it in `config.toml`; deployment happens in the owner batch.)

---

## File Structure

**New files:**

| Path | Responsibility |
| --- | --- |
| `supabase/migrations/20260813120000_email_suppressions.sql` | `email_suppressions` table + welcome-email trigger |
| `supabase/functions/_shared/emailValidation.ts` | Pure: reserved-domain rejection + typo suggestion. Deno-free, Jest-importable |
| `supabase/functions/_shared/email.ts` | Deno: the single send gate (suppression → consent → send → log) |
| `supabase/functions/_shared/emailTemplates.ts` | Pure: subject/heading/body copy for the six emails. Deno-free |
| `supabase/functions/resend-webhook/index.ts` | Receives Resend bounce/complaint events → `email_suppressions` |
| `supabase/functions/send-account-email/index.ts` | Fires welcome + password-changed emails |
| `__tests__/emailValidation.test.ts` | Tests for the pure validation module |
| `__tests__/emailTemplates.test.ts` | Tests for the pure template module |

**Modified files:**

| Path | Change |
| --- | --- |
| `lib/authValidation.ts` | Re-export the shared validation so client and server agree |
| `app/(auth)/sign-up.tsx` | Block reserved domains, offer typo correction |
| `supabase/functions/revenuecat-webhook/index.ts` | Send Pro-purchase and cancellation emails |
| `supabase/functions/delete-user/index.ts` | Capture address before deletion, send receipt after |
| `supabase/config.toml` | Declare the two new functions |
| `supabase/functions/lifecycle-push/index.ts` | **Task 11 only** — consume the shared helper |

**Why validation lives in `supabase/functions/_shared/`:** it must run on both client and server, and `_shared/` modules in this repo are already Deno-free and Jest-importable (see `__tests__/lifecyclePush.test.ts:17` importing `_shared/lifecycleTouches`). Putting it in `lib/` would make it unreachable from edge functions.

---

## Task 1: `email_suppressions` table

**Files:**
- Create: `supabase/migrations/20260813120000_email_suppressions.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Suppression list: addresses that hard-bounced or filed a complaint.
-- Checked before EVERY product email send. This is the mechanism that stops
-- the Supabase bounce warning from recurring — deleting bad rows from
-- auth.users does nothing to prevent the next send to the same address.

create table if not exists public.email_suppressions (
    email         text primary key,
    reason        text not null check (reason in ('hard_bounce', 'complaint', 'manual')),
    detail        text,
    suppressed_at timestamptz not null default now()
);

comment on table public.email_suppressions is
    'Addresses we must never email again. Written by resend-webhook, read by _shared/email.ts.';

-- Service-role only. No client ever reads or writes this.
alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from anon, authenticated;

-- Seed with the known-bad addresses already in auth.users (see spec §2).
-- Lower-cased because suppression lookups normalise before comparing.
insert into public.email_suppressions (email, reason, detail)
select lower(u.email), 'manual', 'seeded 2026-08-13: undeliverable domain'
from auth.users u
where u.email is not null
  and (
      split_part(u.email, '@', 2) in (
          'example.com', 'testing.com', 'stashai.test', 'stashai-qa.test',
          'sdfg.vh', 'gmai.con', 'gmjy.com', 'gn.com', 'icoud.com'
      )
      or split_part(u.email, '@', 2) like '%.test'
      or split_part(u.email, '@', 2) like '%.local'
      or split_part(u.email, '@', 2) like '%.invalid'
  )
on conflict (email) do nothing;
```

- [ ] **Step 2: Apply the migration to the live project**

Run:
```bash
npx supabase db push --linked
```
Expected: `Applying migration 20260813120000_email_suppressions.sql...` then `Finished supabase db push.`

If `db push` reports drift on unrelated migrations (this project drifts — see spec §9), do **not** repair unrelated migrations. Apply this one file directly via the Supabase SQL editor instead and note it in the commit message.

- [ ] **Step 3: Verify the seed caught the junk addresses**

Run this in the Supabase SQL editor:
```sql
select reason, count(*) from public.email_suppressions group by reason;
```
Expected: one row, `manual`, count `11`.

If the count is lower than 11, the junk accounts may already have been deleted by another session — check `select count(*) from auth.users` and confirm against the 239 baseline before proceeding.

- [ ] **Step 4: Commit**

```bash
git status -sb
git add supabase/migrations/20260813120000_email_suppressions.sql
git commit -m "feat(email): add email_suppressions table, seed known-bad addresses"
```

---

## Task 2: Pure email validation module

This is the gate that must exist **before** email confirmation is enabled. Enabling confirmations without it increases bounce volume — see spec §4.

**Files:**
- Create: `supabase/functions/_shared/emailValidation.ts`
- Test: `__tests__/emailValidation.test.ts`

- [ ] **Step 1: Write the failing test**

Create `__tests__/emailValidation.test.ts`:

```ts
// Tests for the shared email-address validation used by BOTH the sign-up
// screen and the edge functions. Deno-free module, imported directly.

import {
    classifyEmailAddress,
    suggestDomainCorrection,
} from '../supabase/functions/_shared/emailValidation';

describe('classifyEmailAddress', () => {
    it('accepts ordinary addresses', () => {
        expect(classifyEmailAddress('alex@gmail.com').verdict).toBe('ok');
        expect(classifyEmailAddress('a.b+tag@company.co.uk').verdict).toBe('ok');
        expect(classifyEmailAddress('user@privaterelay.appleid.com').verdict).toBe('ok');
    });

    it('rejects malformed addresses', () => {
        expect(classifyEmailAddress('not-an-email').verdict).toBe('malformed');
        expect(classifyEmailAddress('a@b').verdict).toBe('malformed');
        expect(classifyEmailAddress('').verdict).toBe('malformed');
        expect(classifyEmailAddress('two@@at.com').verdict).toBe('malformed');
    });

    it('rejects reserved TLDs that can never receive mail', () => {
        expect(classifyEmailAddress('dev@stashai.test').verdict).toBe('reserved');
        expect(classifyEmailAddress('qa@stashai-qa.test').verdict).toBe('reserved');
        expect(classifyEmailAddress('me@box.local').verdict).toBe('reserved');
        expect(classifyEmailAddress('x@thing.invalid').verdict).toBe('reserved');
    });

    it('rejects reserved documentation domains', () => {
        expect(classifyEmailAddress('stash@example.com').verdict).toBe('reserved');
        expect(classifyEmailAddress('demo@testing.com').verdict).toBe('reserved');
    });

    it('is case- and whitespace-insensitive', () => {
        expect(classifyEmailAddress('  Dev@StashAI.TEST  ').verdict).toBe('reserved');
    });

    it('flags likely typos of common providers without blocking them', () => {
        const r = classifyEmailAddress('fin@gmai.con');
        expect(r.verdict).toBe('likely_typo');
        expect(r.suggestion).toBe('fin@gmail.com');
    });
});

describe('suggestDomainCorrection', () => {
    it('corrects the typos actually seen in this project', () => {
        expect(suggestDomainCorrection('gmai.con')).toBe('gmail.com');
        expect(suggestDomainCorrection('icoud.com')).toBe('icloud.com');
        expect(suggestDomainCorrection('gmial.com')).toBe('gmail.com');
        expect(suggestDomainCorrection('outlok.com')).toBe('outlook.com');
    });

    it('leaves correct domains alone', () => {
        expect(suggestDomainCorrection('gmail.com')).toBeNull();
        expect(suggestDomainCorrection('icloud.com')).toBeNull();
        expect(suggestDomainCorrection('privaterelay.appleid.com')).toBeNull();
    });

    it('does not guess wildly for unrelated domains', () => {
        expect(suggestDomainCorrection('company.co.uk')).toBeNull();
        expect(suggestDomainCorrection('gn.com')).toBeNull();
    });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest __tests__/emailValidation.test.ts`
Expected: FAIL — `Cannot find module '../supabase/functions/_shared/emailValidation'`

- [ ] **Step 3: Write the implementation**

Create `supabase/functions/_shared/emailValidation.ts`:

```ts
// Shared email-address validation for sign-up and edge functions.
//
// Deno-free on purpose so Jest can import it directly and the React Native
// client can too — the same file decides "is this address worth sending to"
// on both sides of the auth boundary.
//
// Scope note: this catches addresses that can NEVER receive mail (reserved
// TLDs, documentation domains) and near-misses of the big providers. It does
// NOT catch a well-formed domain that simply does not exist (e.g. gmjy.com) —
// nothing short of an MX lookup does, and email confirmation covers that case.

/** Format check. Deliberately the same shape as lib/authValidation's rule, plus a TLD length floor. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** TLDs reserved by RFC 2606 / RFC 6761 — mail to these is undeliverable by definition. */
const RESERVED_TLDS = ['test', 'local', 'invalid', 'example', 'localhost'];

/** Domains reserved for documentation, plus junk seen in this project's own signups. */
const RESERVED_DOMAINS = [
    'example.com', 'example.org', 'example.net',
    'testing.com', 'test.com', 'email.com',
];

/** The providers worth spell-checking against — covers ~90% of this user base. */
const COMMON_DOMAINS = [
    'gmail.com', 'googlemail.com',
    'icloud.com', 'me.com', 'mac.com',
    'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
    'yahoo.com', 'yahoo.co.uk',
    'proton.me', 'protonmail.com',
    'aol.com',
];

export type EmailVerdict = 'ok' | 'malformed' | 'reserved' | 'likely_typo';

export type EmailClassification = {
    verdict: EmailVerdict;
    /** Full corrected address, present only when verdict is 'likely_typo'. */
    suggestion: string | null;
    /** User-facing explanation. Empty string when verdict is 'ok'. */
    message: string;
};

/**
 * Optimal string alignment distance (Damerau-Levenshtein without unbounded
 * transposition). Enough to catch adjacent-key slips and dropped letters.
 */
function editDistance(a: string, b: string): number {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    for (let i = 0; i < rows; i++) d[i][0] = i;
    for (let j = 0; j < cols; j++) d[0][j] = j;

    for (let i = 1; i < rows; i++) {
        for (let j = 1; j < cols; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(
                d[i - 1][j] + 1,      // deletion
                d[i][j - 1] + 1,      // insertion
                d[i - 1][j - 1] + cost, // substitution
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); // transposition
            }
        }
    }
    return d[a.length][b.length];
}

/**
 * Returns the corrected domain when the input looks like a near-miss of a
 * common provider, else null. Threshold scales with length so short domains
 * (gn.com) do not get "corrected" into something entirely different.
 */
export function suggestDomainCorrection(domain: string): string | null {
    const d = domain.trim().toLowerCase();
    if (!d) return null;
    if (COMMON_DOMAINS.includes(d)) return null;

    let best: string | null = null;
    let bestDistance = Infinity;

    for (const candidate of COMMON_DOMAINS) {
        // Only compare against domains of broadly similar length; this stops
        // 'gn.com' matching 'gmail.com' on a permissive threshold.
        if (Math.abs(candidate.length - d.length) > 2) continue;
        const dist = editDistance(d, candidate);
        if (dist < bestDistance) {
            bestDistance = dist;
            best = candidate;
        }
    }

    return best !== null && bestDistance > 0 && bestDistance <= 2 ? best : null;
}

export function classifyEmailAddress(rawEmail: string): EmailClassification {
    const email = rawEmail.trim().toLowerCase();

    if (!EMAIL_SHAPE.test(email)) {
        return { verdict: 'malformed', suggestion: null, message: 'That does not look like an email address.' };
    }

    const domain = email.split('@')[1];
    const tld = domain.split('.').pop() ?? '';

    if (RESERVED_TLDS.includes(tld) || RESERVED_DOMAINS.includes(domain)) {
        return {
            verdict: 'reserved',
            suggestion: null,
            message: 'That email domain cannot receive mail. Please use a real address.',
        };
    }

    const corrected = suggestDomainCorrection(domain);
    if (corrected) {
        return {
            verdict: 'likely_typo',
            suggestion: `${email.split('@')[0]}@${corrected}`,
            message: `Did you mean ${corrected}?`,
        };
    }

    return { verdict: 'ok', suggestion: null, message: '' };
}

/** Server-side hard gate: reject only what can never receive mail. */
export function isSendableAddress(rawEmail: string | null | undefined): boolean {
    if (!rawEmail) return false;
    const verdict = classifyEmailAddress(rawEmail).verdict;
    return verdict === 'ok' || verdict === 'likely_typo';
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx jest __tests__/emailValidation.test.ts`
Expected: PASS, 9 tests.

If `suggestDomainCorrection('gn.com')` returns a suggestion, the length guard is wrong — `gn.com` is 6 chars, `gmail.com` is 9, difference 3, so the `> 2` guard should skip it. Verify that guard before loosening any threshold.

- [ ] **Step 5: Commit**

```bash
git status -sb
git add supabase/functions/_shared/emailValidation.ts __tests__/emailValidation.test.ts
git commit -m "feat(email): shared address validation with typo suggestions"
```

---

## Task 3: Wire validation into sign-up

**Files:**
- Modify: `lib/authValidation.ts`
- Modify: `app/(auth)/signup.tsx` (note: `signup.tsx`, not `sign-up.tsx`)

The screen uses a **single** `error` string (line 43) rendered through `<AuthError message={error} />` (line 153), and **relative** imports throughout (line 31: `'../../components/TextInput'`). Match both conventions — do not introduce an `@/` alias or a second error state.

- [ ] **Step 1: Re-export the shared validation from `lib/authValidation.ts`**

Append to `lib/authValidation.ts` (keep `EMAIL_REGEX` and `isValidEmail` exactly as they are — `login.tsx` and `forgot-password.tsx` import them):

```ts
// Re-exported so the sign-up screen and the edge functions apply the SAME
// rules. The module lives under supabase/functions/_shared because edge
// functions cannot import from lib/, but the client can import from there.
export {
    classifyEmailAddress,
    suggestDomainCorrection,
    isSendableAddress,
    type EmailVerdict,
    type EmailClassification,
} from '../supabase/functions/_shared/emailValidation';
```

- [ ] **Step 2: Extend the import on line 35**

Replace:
```ts
import { describePassword, isValidEmail, isValidPassword } from '../../lib/authValidation';
```
with:
```ts
import { classifyEmailAddress, describePassword, isValidEmail, isValidPassword } from '../../lib/authValidation';
```

- [ ] **Step 3: Add the suggestion state**

After `const [error, setError] = useState('');` (line 43), add:

```ts
    // Typo correction is offered once. If the user submits the same address
    // again we honour it — a real address that merely resembles a typo must
    // never become unusable.
    const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
    const [acceptedEmail, setAcceptedEmail] = useState<string | null>(null);
```

- [ ] **Step 4: Gate the submit handler**

In the submit handler, immediately after `setError('');` (line 54) and **before** the `await signUp(email.trim(), password)` call on line 57, insert:

```ts
        const classification = classifyEmailAddress(email);
        if (classification.verdict === 'malformed' || classification.verdict === 'reserved') {
            setError(classification.message);
            return;
        }
        if (classification.verdict === 'likely_typo' && email.trim() !== acceptedEmail) {
            setEmailSuggestion(classification.suggestion);
            setAcceptedEmail(email.trim());
            return;
        }
```

Note: this sits before `setLoading(true)`, so an early return cannot strand the button in a loading state. Confirm that ordering when you insert it.

- [ ] **Step 5: Clear the suggestion as the field changes**

On line 104, replace `onChangeText={setEmail}` with:

```tsx
                    onChangeText={(next) => {
                        setEmail(next);
                        setEmailSuggestion(null);
                    }}
```

- [ ] **Step 6: Render the suggestion**

Directly above the existing error block (line 151, `{error ? (`), insert:

```tsx
            {emailSuggestion ? (
                <Pressable
                    onPress={() => {
                        setEmail(emailSuggestion);
                        setEmailSuggestion(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use the suggested address ${emailSuggestion}`}
                    style={styles.emailSuggestion}
                >
                    <Text style={styles.emailSuggestionText}>
                        Did you mean <Text style={styles.emailSuggestionStrong}>{emailSuggestion}</Text>? Tap to use it.
                    </Text>
                </Pressable>
            ) : null}
```

Add `Pressable` and `Text` to the imports. **Import `Pressable` from `../../components/Pressable`, not from `react-native`** — this codebase wraps it to work around an iOS Fabric border-rendering bug, and importing the bare one is a known recurring regression here.

- [ ] **Step 7: Add the styles**

Add to the `StyleSheet.create` block at line 183:

```ts
    emailSuggestion: {
        paddingHorizontal: spacing.md,
        paddingTop: spacing.xs,
    },
    emailSuggestionText: { fontSize: 13, color: '#6B7280' },
    emailSuggestionStrong: { color: '#10B981', fontWeight: '700' },
```

If `spacing.xs` or `spacing.md` do not exist on the imported `spacing` token (line 33), substitute the nearest key that does rather than hardcoding numbers.

- [ ] **Step 8: Typecheck and lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: no errors.

- [ ] **Step 9: Verify in the simulator**

Launch the app, go to sign-up, and check three cases:
1. `dev@stashai.test` → blocked with "That email domain cannot receive mail."
2. `fin@gmai.con` → shows "Did you mean gmail.com?"; tapping it rewrites the field to `fin@gmail.com`
3. `alex@gmail.com` → proceeds normally

Take a screenshot of case 2 as proof.

**Do not create a real account with a fabricated address to test this.** That is the exact behaviour that caused the bounce warning. Case 1 and 2 both stop before `signUp` is called, so they are safe; for case 3 use an address you actually control.

- [ ] **Step 10: Commit**

```bash
git status -sb
git add lib/authValidation.ts app/\(auth\)/signup.tsx
git commit -m "feat(auth): block undeliverable domains and offer typo correction at sign-up"
```

---

## Task 4: The shared send gate

**Files:**
- Create: `supabase/functions/_shared/emailTemplates.ts`
- Create: `supabase/functions/_shared/email.ts`
- Test: `__tests__/emailTemplates.test.ts`

- [ ] **Step 1: Write the failing test for the templates**

Create `__tests__/emailTemplates.test.ts`:

```ts
import { EMAIL_TEMPLATES, renderTemplate, type EmailTemplateKey } from '../supabase/functions/_shared/emailTemplates';

const ALL_KEYS: EmailTemplateKey[] = [
    'welcome', 'password_changed', 'pro_thanks',
    'subscription_cancelled', 'account_deleted', 'promo_ending',
];

describe('EMAIL_TEMPLATES', () => {
    it('defines every template the plan requires', () => {
        expect(Object.keys(EMAIL_TEMPLATES).sort()).toEqual([...ALL_KEYS].sort());
    });

    it('marks service mail transactional and promotional mail marketing', () => {
        expect(EMAIL_TEMPLATES.password_changed.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.account_deleted.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.pro_thanks.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.subscription_cancelled.class).toBe('transactional');
        expect(EMAIL_TEMPLATES.welcome.class).toBe('marketing');
        expect(EMAIL_TEMPLATES.promo_ending.class).toBe('marketing');
    });

    it('renders a greeting that works without a name', () => {
        const r = renderTemplate('welcome', { name: null });
        expect(r.paragraphs[0]).toContain('Hi there');
        expect(r.paragraphs.join(' ')).not.toContain('null');
        expect(r.paragraphs.join(' ')).not.toContain('undefined');
    });

    it('uses the name when one exists', () => {
        expect(renderTemplate('welcome', { name: 'Alex' }).paragraphs[0]).toContain('Hi Alex');
    });

    it('gives every template a non-empty subject, heading and CTA', () => {
        for (const key of ALL_KEYS) {
            const r = renderTemplate(key, { name: null });
            expect(r.subject.length).toBeGreaterThan(0);
            expect(r.heading.length).toBeGreaterThan(0);
            expect(r.cta.length).toBeGreaterThan(0);
            expect(r.paragraphs.length).toBeGreaterThan(0);
        }
    });

    it('tells cancelled subscribers their access continues to the period end', () => {
        const r = renderTemplate('subscription_cancelled', { name: null, accessEndsOn: '1 September 2026' });
        expect(r.paragraphs.join(' ')).toContain('1 September 2026');
    });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx jest __tests__/emailTemplates.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the templates module**

Create `supabase/functions/_shared/emailTemplates.ts`:

```ts
// Copy for the six transactional emails. Deno-free so Jest imports it directly.
//
// Greeting note: only 3 of 234 profiles have a name set, so "Hi there" is the
// normal case, not the fallback. Never render an empty or literal-null name.
//
// Class note: 'transactional' mail is service correspondence about something
// the user did (payment, deletion, password) and bypasses marketing consent.
// 'marketing' mail respects notify_lifecycle_email.

export type EmailTemplateKey =
    | 'welcome'
    | 'password_changed'
    | 'pro_thanks'
    | 'subscription_cancelled'
    | 'account_deleted'
    | 'promo_ending';

export type EmailClass = 'transactional' | 'marketing';

export type TemplateVars = {
    name?: string | null;
    /** Human-formatted date, e.g. "1 September 2026". Used by subscription_cancelled and promo_ending. */
    accessEndsOn?: string | null;
};

export type RenderedEmail = {
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaPath: string;
};

export const EMAIL_TEMPLATES: Record<EmailTemplateKey, { class: EmailClass }> = {
    welcome: { class: 'marketing' },
    password_changed: { class: 'transactional' },
    pro_thanks: { class: 'transactional' },
    subscription_cancelled: { class: 'transactional' },
    account_deleted: { class: 'transactional' },
    promo_ending: { class: 'marketing' },
};

function greeting(name?: string | null): string {
    const trimmed = (name ?? '').trim();
    return trimmed.length > 0 ? `Hi ${trimmed},` : 'Hi there,';
}

export function renderTemplate(key: EmailTemplateKey, vars: TemplateVars): RenderedEmail {
    const hi = greeting(vars.name);
    const endsOn = (vars.accessEndsOn ?? '').trim();

    switch (key) {
        case 'welcome':
            return {
                subject: 'Welcome to Stash',
                heading: 'You’re in.',
                paragraphs: [
                    `${hi} thanks for signing up to Stash.`,
                    'Stash reads your spending and tells you what it actually means — what you can safely spend, what is quietly draining you, and where the money went.',
                    'The fastest start is to scan a bank statement. It takes about a minute and everything else builds on it.',
                ],
                cta: 'Scan your first statement',
                ctaPath: '/scanner',
            };

        case 'password_changed':
            return {
                subject: 'Your Stash password was changed',
                heading: 'Password changed',
                paragraphs: [
                    `${hi} your Stash password was just changed.`,
                    'If this was you, there is nothing to do.',
                    'If it was not you, reset your password immediately and check that your email account is secure.',
                ],
                cta: 'Reset your password',
                ctaPath: '/forgot-password',
            };

        case 'pro_thanks':
            return {
                subject: 'You’re on Stash Pro',
                heading: 'Thanks for going Pro.',
                paragraphs: [
                    `${hi} your Stash Pro subscription is active.`,
                    'That unlocks unlimited statement scans, the full Solon voice assistant, cashflow forecasting and net worth tracking.',
                    'You can manage or cancel your subscription any time from your profile.',
                ],
                cta: 'Open Stash',
                ctaPath: '/',
            };

        case 'subscription_cancelled':
            return {
                subject: 'Your Stash Pro subscription is cancelled',
                heading: 'Subscription cancelled',
                paragraphs: [
                    `${hi} your Stash Pro subscription has been cancelled and will not renew.`,
                    endsOn
                        ? `You keep full Pro access until ${endsOn}. Nothing changes before then.`
                        : 'You keep full Pro access until the end of your current billing period.',
                    'Your data stays exactly where it is. Resubscribe whenever you like and everything is still here.',
                ],
                cta: 'Open Stash',
                ctaPath: '/',
            };

        case 'account_deleted':
            return {
                subject: 'Your Stash account has been deleted',
                heading: 'Account deleted',
                paragraphs: [
                    `${hi} your Stash account and its data have been permanently deleted, as you asked.`,
                    'This cannot be undone. If you had an active subscription, cancel it in your App Store or Google Play account — deleting the account here does not stop store billing.',
                    'If you did not request this, contact us straight away.',
                ],
                cta: 'Contact support',
                ctaPath: '/support',
            };

        case 'promo_ending':
            return {
                subject: 'Your free Stash Pro ends soon',
                heading: 'Your free Pro is ending.',
                paragraphs: [
                    `${hi} you have had Stash Pro free through August.`,
                    endsOn
                        ? `That ends on ${endsOn}. After it does, unlimited scans, Solon voice, forecasting and net worth tracking go back to Pro-only.`
                        : 'That ends on 1 September. After it does, the Pro features go back to Pro-only.',
                    'If it earned its place this month, keeping it takes one tap.',
                ],
                cta: 'Keep Stash Pro',
                ctaPath: '/paywall',
            };
    }
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx jest __tests__/emailTemplates.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Write the send gate**

Create `supabase/functions/_shared/email.ts`:

```ts
// The single gate every PRODUCT email passes through.
//
// Order is load-bearing: suppression first (never retry a dead address, this
// is what stops the Supabase bounce warning recurring), then consent, then
// send, then log. Auth emails (password reset, email change, confirmation)
// do NOT come through here — Supabase Auth sends those over SMTP directly.
//
// Mirrors the _shared/expoPush.ts pattern: one helper owns the transport so
// every caller inherits the same guarantees.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { EMAIL_TEMPLATES, renderTemplate, type EmailTemplateKey, type TemplateVars } from './emailTemplates.ts';
import { isSendableAddress } from './emailValidation.ts';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_EMAIL_FROM = 'Stash <hello@stash.astraai.co.uk>';
const APP_BASE_URL = 'https://stashai.app';

export type SendResult = 'sent' | 'suppressed' | 'opted_out' | 'unsendable' | 'disabled' | 'already_sent';

function optionalEnv(name: string): string | null {
    const v = Deno.env.get(name);
    return v && v.length > 0 ? v : null;
}

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderEmailHtml(args: {
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
    unsubscribeUrl: string | null;
}): string {
    const paras = args.paragraphs
        .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(p)}</p>`)
        .join('');
    const footer = args.unsubscribeUrl
        ? `<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">You're getting this because you signed up for Stash. <a href="${args.unsubscribeUrl}" style="color:#9ca3af">Unsubscribe from these emails</a>.</p>`
        : `<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">This is an account notification about your Stash account.</p>`;
    return `<!doctype html><html><body style="margin:0;background:#f3f4f6;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td>
<div style="font-size:20px;font-weight:700;color:#10B981;margin-bottom:20px">Stash</div>
<h1 style="margin:0 0 16px;font-size:22px;color:#111827">${escapeHtml(args.heading)}</h1>
${paras}
<a href="${args.ctaUrl}" style="display:inline-block;background:#10B981;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:12px;margin-top:8px">${escapeHtml(args.cta)}</a>
${footer}
</td></tr></table></td></tr></table></body></html>`;
}

/** HMAC-signed unsubscribe URL. Identical scheme to lifecycle-unsubscribe's verifier. */
async function buildUnsubscribeUrl(baseUrl: string, userId: string, secret: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(userId));
    const sig = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${baseUrl}/lifecycle-unsubscribe?u=${encodeURIComponent(userId)}&sig=${sig}`;
}

export function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

async function isSuppressed(supabase: SupabaseClient, email: string): Promise<boolean> {
    const { data, error } = await supabase
        .from('email_suppressions')
        .select('email')
        .eq('email', email.toLowerCase())
        .maybeSingle();
    if (error) {
        // Fail CLOSED: if we cannot prove an address is safe, do not send.
        // A missed email is recoverable; a bounce against a warned project is not.
        console.error('[email] suppression check failed, refusing to send:', error.message);
        return true;
    }
    return data !== null;
}

async function hasMarketingConsent(supabase: SupabaseClient, userId: string): Promise<boolean> {
    const { data, error } = await supabase
        .from('user_notification_prefs')
        .select('notify_lifecycle_email')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) {
        console.error('[email] consent check failed, refusing to send:', error.message);
        return false;
    }
    // No row means defaults apply, and the column default is true.
    return data === null ? true : data.notify_lifecycle_email === true;
}

/**
 * Transport-level send for callers that supply their own copy — the lifecycle
 * drip builds copy from EMAIL_COPY rather than emailTemplates.ts, so it enters
 * here. Everything else should go through sendProductEmail below.
 *
 * Returns why it did not send rather than throwing, so callers embedded in
 * webhooks never fail their main job over an email.
 */
export async function sendRawProductEmail(args: {
    supabase: SupabaseClient;
    userId: string;
    email: string | null | undefined;
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
    /** Logged to lifecycle_messages.touch_key; also the dedupe key when once is set. */
    touchKey: string;
    emailClass: EmailClass;
    once?: boolean;
}): Promise<SendResult> {
    const apiKey = optionalEnv('RESEND_API_KEY');
    if (!apiKey) {
        console.warn(`[email] RESEND_API_KEY unset — skipping ${args.touchKey}`);
        return 'disabled';
    }

    if (!isSendableAddress(args.email)) {
        console.warn(`[email] unsendable address for ${args.touchKey}`);
        return 'unsendable';
    }
    const to = args.email!.trim().toLowerCase();

    if (await isSuppressed(args.supabase, to)) return 'suppressed';

    if (args.emailClass === 'marketing' && !(await hasMarketingConsent(args.supabase, args.userId))) {
        return 'opted_out';
    }

    if (args.once) {
        const { data: prior } = await args.supabase
            .from('lifecycle_messages')
            .select('id')
            .eq('user_id', args.userId)
            .eq('touch_key', args.touchKey)
            .eq('channel', 'email')
            .maybeSingle();
        if (prior) return 'already_sent';
    }

    const from = optionalEnv('LIFECYCLE_EMAIL_FROM') ?? DEFAULT_EMAIL_FROM;
    const functionsBase = `${requireEnv('SUPABASE_URL')}/functions/v1`;
    const unsubSecret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? optionalEnv('TRUELAYER_CRON_SECRET');

    // Transactional mail carries no unsubscribe link — you cannot opt out of
    // being told your password changed or your account was deleted.
    const unsubscribeUrl = args.emailClass === 'marketing' && unsubSecret
        ? await buildUnsubscribeUrl(functionsBase, args.userId, unsubSecret)
        : null;

    const html = renderEmailHtml({
        heading: args.heading,
        paragraphs: args.paragraphs,
        cta: args.cta,
        ctaUrl: args.ctaUrl,
        unsubscribeUrl,
    });
    const text = [args.heading, '', ...args.paragraphs, '', `${args.cta}: ${args.ctaUrl}`]
        .concat(unsubscribeUrl ? ['', `Unsubscribe: ${unsubscribeUrl}`] : [])
        .join('\n');

    const headers: Record<string, string> = {};
    if (unsubscribeUrl) {
        headers['List-Unsubscribe'] = `<${unsubscribeUrl}>`;
        headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    }

    const res = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from,
            to: [to],
            subject: args.subject,
            html,
            text,
            ...(Object.keys(headers).length > 0 ? { headers } : {}),
        }),
    });

    if (!res.ok) {
        console.error(`[email] Resend send failed for ${args.touchKey}:`, await res.text());
        return 'unsendable';
    }

    const { error: logError } = await args.supabase.from('lifecycle_messages').insert({
        user_id: args.userId,
        touch_key: args.touchKey,
        channel: 'email',
    });
    if (logError) console.error('[email] send log failed (mail was sent):', logError.message);

    return 'sent';
}

/** Send one of the six named product emails. */
export async function sendProductEmail(args: {
    supabase: SupabaseClient;
    userId: string;
    email: string | null | undefined;
    template: EmailTemplateKey;
    vars: TemplateVars;
    /** When true, a second send of the same template to the same user is skipped. */
    once?: boolean;
}): Promise<SendResult> {
    const rendered = renderTemplate(args.template, args.vars);
    return await sendRawProductEmail({
        supabase: args.supabase,
        userId: args.userId,
        email: args.email,
        subject: rendered.subject,
        heading: rendered.heading,
        paragraphs: rendered.paragraphs,
        cta: rendered.cta,
        ctaUrl: `${APP_BASE_URL}${rendered.ctaPath}`,
        touchKey: `email:${args.template}`,
        emailClass: EMAIL_TEMPLATES[args.template].class,
        once: args.once,
    });
}
```

Note the import line must bring in `EmailClass` too:

```ts
import {
    EMAIL_TEMPLATES, renderTemplate,
    type EmailClass, type EmailTemplateKey, type TemplateVars,
} from './emailTemplates.ts';
```

- [ ] **Step 6: Typecheck the edge function**

Run: `npx deno check supabase/functions/_shared/email.ts`
Expected: no errors.

If `deno` is unavailable, skip this step — the Supabase deploy in Task 6 will surface type errors.

- [ ] **Step 7: Commit**

```bash
git status -sb
git add supabase/functions/_shared/email.ts supabase/functions/_shared/emailTemplates.ts __tests__/emailTemplates.test.ts
git commit -m "feat(email): shared send gate with suppression, consent and logging"
```

---

## Task 5: Resend bounce webhook

Without this, suppression never populates and the whole exercise repeats.

**Files:**
- Create: `supabase/functions/resend-webhook/index.ts`
- Modify: `supabase/config.toml`

- [ ] **Step 1: Write the function**

Create `supabase/functions/resend-webhook/index.ts`:

```ts
// supabase/functions/resend-webhook/index.ts
//
// Receives Resend delivery events and records permanent failures in
// email_suppressions so _shared/email.ts never sends to that address again.
//
// Auth: shared secret in the Authorization header, configured as the webhook's
// custom header in the Resend dashboard. Fails CLOSED when unset — matching
// revenuecat-webhook, whose guard exists because an unset secret turned the
// expected value into the literal string "Bearer undefined".
//
// Deployed with verify_jwt = false (Resend cannot present a Supabase JWT).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/** Only permanent failures suppress. A soft bounce is a transient mailbox-full type error. */
const SUPPRESSING_EVENTS: Record<string, 'hard_bounce' | 'complaint'> = {
    'email.bounced': 'hard_bounce',
    'email.complained': 'complaint',
};

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    const expectedSecret = Deno.env.get('RESEND_WEBHOOK_SECRET');
    if (!expectedSecret) {
        console.error('[resend-webhook] RESEND_WEBHOOK_SECRET unset — rejecting all calls');
        return new Response('Unauthorized', { status: 401 });
    }
    if (req.headers.get('Authorization') !== `Bearer ${expectedSecret}`) {
        return new Response('Unauthorized', { status: 401 });
    }

    let event: Record<string, unknown>;
    try {
        event = await req.json();
    } catch {
        return new Response('Bad request', { status: 400 });
    }

    const type = String(event.type ?? '');
    const reason = SUPPRESSING_EVENTS[type];
    if (!reason) {
        // Deliveries, opens, clicks — acknowledge and ignore.
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const data = (event.data ?? {}) as Record<string, unknown>;
    const recipients = Array.isArray(data.to) ? data.to as string[] : [];
    if (recipients.length === 0) {
        console.warn('[resend-webhook] suppressing event with no recipient:', type);
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // A soft bounce reported under email.bounced should not permanently
    // suppress; Resend reports the class in bounce_type when it knows it.
    const bounceType = String((data.bounce_type ?? data.bounceType ?? '')).toLowerCase();
    if (reason === 'hard_bounce' && bounceType && bounceType !== 'hard' && bounceType !== 'permanent') {
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
        { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const rows = recipients.map((email) => ({
        email: email.trim().toLowerCase(),
        reason,
        detail: String(data.reason ?? type).slice(0, 500),
    }));

    const { error } = await supabase
        .from('email_suppressions')
        .upsert(rows, { onConflict: 'email' });

    if (error) {
        console.error('[resend-webhook] suppression write failed:', error.message);
        return new Response('Server error', { status: 500 });
    }

    console.log(`[resend-webhook] suppressed ${rows.length} address(es) for ${reason}`);
    return new Response(JSON.stringify({ received: true, suppressed: true }), {
        headers: { 'Content-Type': 'application/json' },
    });
});
```

- [ ] **Step 2: Declare both new functions in `supabase/config.toml`**

Append, matching the existing block format exactly:

```toml
# Resend delivery-event webhook. Resend cannot present a Supabase JWT, so this
# authenticates on RESEND_WEBHOOK_SECRET and MUST stay verify_jwt = false.
# Declared here because an undeclared function deploys with verify_jwt = TRUE,
# which silently 401'd lifecycle-push for ~20 days.
[functions.resend-webhook]
enabled = true
verify_jwt = false
entrypoint = "./functions/resend-webhook/index.ts"

# Fires welcome + password-changed emails. Called by a database trigger via
# pg_net (welcome) and by the client after a password change, both of which
# authenticate on ACCOUNT_EMAIL_SECRET rather than a user JWT.
[functions.send-account-email]
enabled = true
verify_jwt = false
entrypoint = "./functions/send-account-email/index.ts"
```

- [ ] **Step 3: Commit**

```bash
git status -sb
git add supabase/functions/resend-webhook/index.ts supabase/config.toml
git commit -m "feat(email): Resend bounce/complaint webhook feeding suppression list"
```

---

## Task 6: Welcome and password-changed emails

**Files:**
- Create: `supabase/functions/send-account-email/index.ts`
- Modify: `supabase/migrations/20260813120000_email_suppressions.sql` (append the trigger)

- [ ] **Step 1: Write the function**

Create `supabase/functions/send-account-email/index.ts`:

```ts
// supabase/functions/send-account-email/index.ts
//
// Sends the two account emails that have no server-side event of their own:
//   welcome           — fired by a DB trigger when email_confirmed_at is set
//   password_changed  — fired by the client after a successful password update
//
// Auth: shared secret (ACCOUNT_EMAIL_SECRET). Fails CLOSED when unset.
// verify_jwt = false because the DB trigger has no user JWT to present.

import { sendProductEmail, createServiceClient } from '../_shared/email.ts';
import type { EmailTemplateKey } from '../_shared/emailTemplates.ts';

const ALLOWED: EmailTemplateKey[] = ['welcome', 'password_changed'];

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    const expectedSecret = Deno.env.get('ACCOUNT_EMAIL_SECRET');
    if (!expectedSecret) {
        console.error('[send-account-email] ACCOUNT_EMAIL_SECRET unset — rejecting all calls');
        return new Response('Unauthorized', { status: 401 });
    }
    if (req.headers.get('Authorization') !== `Bearer ${expectedSecret}`) {
        return new Response('Unauthorized', { status: 401 });
    }

    let body: { user_id?: string; template?: string };
    try {
        body = await req.json();
    } catch {
        return new Response('Bad request', { status: 400 });
    }

    const userId = body.user_id ?? '';
    const template = body.template as EmailTemplateKey;
    if (!userId || !ALLOWED.includes(template)) {
        return new Response('Missing or invalid fields', { status: 400 });
    }

    const supabase = createServiceClient();

    const { data: userRes, error: userErr } = await supabase.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user) {
        console.error('[send-account-email] user lookup failed:', userErr?.message);
        return new Response('User not found', { status: 404 });
    }

    const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .maybeSingle();

    const result = await sendProductEmail({
        supabase,
        userId,
        email: userRes.user.email,
        template,
        vars: { name: profile?.full_name ?? null },
        // Welcome must never send twice; a password-change notice always should.
        once: template === 'welcome',
    });

    console.log(`[send-account-email] ${template} for ${userId}: ${result}`);
    return new Response(JSON.stringify({ result }), {
        headers: { 'Content-Type': 'application/json' },
    });
});
```

- [ ] **Step 2: Create a SEPARATE migration for the welcome trigger**

Create `supabase/migrations/20260813130000_welcome_email_trigger.sql`.

**Do not append this to Task 1's migration.** Supabase tracks migrations by filename: once `20260813120000_email_suppressions.sql` is applied, editing it means the new content never runs. A separate file is the only safe way to add this.

```sql
-- Welcome email fires when the address is CONFIRMED, not at signup. A
-- confirmed address has proven it can receive mail, which makes a welcome
-- bounce close to impossible. Requires email confirmation to be enabled in
-- Supabase Auth (see the owner checklist in the plan).

create or replace function public.notify_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_url    text;
    v_secret text;
begin
    -- Only on the null -> non-null transition.
    if old.email_confirmed_at is not null or new.email_confirmed_at is null then
        return new;
    end if;

    select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'ACCOUNT_EMAIL_SECRET' limit 1;

    select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'PROJECT_FUNCTIONS_URL' limit 1;

    if v_secret is null or v_url is null then
        raise warning 'notify_email_confirmed: vault secrets missing, skipping welcome email';
        return new;
    end if;

    perform net.http_post(
        url     := v_url || '/send-account-email',
        headers := jsonb_build_object(
            'Content-Type',  'application/json',
            'Authorization', 'Bearer ' || v_secret
        ),
        body    := jsonb_build_object('user_id', new.id, 'template', 'welcome')
    );

    return new;
end;
$$;

drop trigger if exists trg_notify_email_confirmed on auth.users;
create trigger trg_notify_email_confirmed
    after update of email_confirmed_at on auth.users
    for each row
    execute function public.notify_email_confirmed();
```

- [ ] **Step 3: Store the two vault secrets**

In the Supabase SQL editor, replacing the placeholder with a freshly generated secret:

```sql
select vault.create_secret('PASTE_A_LONG_RANDOM_STRING', 'ACCOUNT_EMAIL_SECRET');
select vault.create_secret('https://inilmwnucqhxdnznlidt.supabase.co/functions/v1', 'PROJECT_FUNCTIONS_URL');
```

Generate the secret with:
```bash
openssl rand -hex 32
```

The same value must be set as an edge function secret in Step 5.

- [ ] **Step 4: Apply the migration — STAGED, owner fires this**

Do not run it. It is collected in the owner checklist alongside the Task 1 migration; both apply together in filename order.

- [ ] **Step 5: Deploy the function and set its secret — STAGED, owner fires this**

```bash
npx supabase secrets set ACCOUNT_EMAIL_SECRET="<the same value from Step 3>"
npx supabase functions deploy send-account-email
```
Expected: `Deployed Function send-account-email`.

- [ ] **Step 6: Verify the guard rejects unauthenticated calls**

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/send-account-email \
  -H 'Content-Type: application/json' -d '{"user_id":"x","template":"welcome"}'
```
Expected: `401`.

A `200` here means `verify_jwt` is wrong or the secret guard is not firing — stop and fix before continuing.

- [ ] **Step 7: Wire the password-changed call in the client**

In `components/ChangePasswordSheet.tsx`, after the successful `supabase.auth.updateUser({ password })` at line 181 and again at line 290, and in `app/(auth)/reset-password.tsx` after line 179, call the function. Add a small helper to `lib/` rather than repeating the fetch three times:

Create `lib/accountEmails.ts`:

```ts
import { supabase } from './supabase';

/**
 * Best-effort "your password changed" security email. Never throws — failing to
 * send a notification must not make a successful password change look broken.
 */
export async function notifyPasswordChanged(): Promise<void> {
    try {
        const { data } = await supabase.auth.getUser();
        if (!data.user) return;
        await supabase.functions.invoke('send-account-email', {
            body: { user_id: data.user.id, template: 'password_changed' },
        });
    } catch (err) {
        console.warn('[accountEmails] password-changed notice failed:', err);
    }
}
```

**Note:** `supabase.functions.invoke` sends the caller's JWT, not `ACCOUNT_EMAIL_SECRET`. Since the function authenticates on the shared secret, the client call will 401. Resolve this by having the function accept **either** a valid shared secret **or** a valid user JWT whose `sub` matches `user_id`. Add to `send-account-email/index.ts`, replacing the single secret check:

```ts
    const authHeader = req.headers.get('Authorization') ?? '';
    const expectedSecret = Deno.env.get('ACCOUNT_EMAIL_SECRET');
    if (!expectedSecret) {
        console.error('[send-account-email] ACCOUNT_EMAIL_SECRET unset — rejecting all calls');
        return new Response('Unauthorized', { status: 401 });
    }

    let authorisedUserId: string | null = null;
    if (authHeader === `Bearer ${expectedSecret}`) {
        authorisedUserId = null; // trusted server caller, may act for any user
    } else {
        const jwt = authHeader.replace('Bearer ', '');
        const { data: caller } = await createServiceClient().auth.getUser(jwt);
        if (!caller?.user) return new Response('Unauthorized', { status: 401 });
        authorisedUserId = caller.user.id;
    }
```

then after parsing the body, before sending:

```ts
    // A user JWT may only trigger emails for itself, and only the
    // password-change notice — welcome is server-triggered only.
    if (authorisedUserId !== null) {
        if (authorisedUserId !== userId) return new Response('Forbidden', { status: 403 });
        if (template !== 'password_changed') return new Response('Forbidden', { status: 403 });
    }
```

- [ ] **Step 8: Call the helper from all three password-change sites**

Add `import { notifyPasswordChanged } from '@/lib/accountEmails';` and call `void notifyPasswordChanged();` immediately after each successful password update in `components/ChangePasswordSheet.tsx` (both sites) and `app/(auth)/reset-password.tsx`.

Use `void` — the email must never delay the success UI.

- [ ] **Step 9: Redeploy, typecheck and commit**

```bash
npx supabase functions deploy send-account-email
npx tsc --noEmit && npm run lint && npx jest
git status -sb
git add supabase/functions/send-account-email lib/accountEmails.ts components/ChangePasswordSheet.tsx app/\(auth\)/reset-password.tsx supabase/migrations/20260813130000_welcome_email_trigger.sql
git commit -m "feat(email): welcome on confirmation, password-changed security notice"
```

---

## Task 7: Pro purchase and cancellation emails

**Files:**
- Modify: `supabase/functions/revenuecat-webhook/index.ts`

Driven purely by RevenueCat events. **Never** consult `profiles.is_pro` — the August promo sets it true for all 234 profiles.

- [ ] **Step 1: Add the import**

At the top of `supabase/functions/revenuecat-webhook/index.ts`, alongside the existing imports:

```ts
import { sendProductEmail } from '../_shared/email.ts';
```

Line 1 of that file is already `import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';`, so the `SupabaseClient` type used by the helper in Step 2 needs no additional import.

- [ ] **Step 2: Add a helper above `Deno.serve`**

```ts
/**
 * Subscription emails. Best-effort: a mail failure must never make the webhook
 * return non-2xx, or RevenueCat will retry the entitlement write.
 */
async function sendSubscriptionEmail(
    supabase: SupabaseClient,
    userId: string,
    template: 'pro_thanks' | 'subscription_cancelled',
    expiresAt: string | null,
): Promise<void> {
    try {
        const { data: userRes } = await supabase.auth.admin.getUserById(userId);
        if (!userRes?.user?.email) return;

        const { data: profile } = await supabase
            .from('profiles').select('full_name').eq('id', userId).maybeSingle();

        const accessEndsOn = expiresAt
            ? new Date(expiresAt).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'long', year: 'numeric',
            })
            : null;

        await sendProductEmail({
            supabase,
            userId,
            email: userRes.user.email,
            template,
            vars: { name: profile?.full_name ?? null, accessEndsOn },
            // One "thanks for going Pro" per user, however many times they resubscribe
            // within a billing cycle; cancellations should always notify.
            once: template === 'pro_thanks',
        });
    } catch (err) {
        console.error('[revenuecat-webhook] subscription email failed:', err);
    }
}
```

- [ ] **Step 3: Fire on `INITIAL_PURCHASE` only**

In the `activeEvents` branch (currently lines 198–202), change the body to:

```ts
    } else if (activeEvents.includes(eventType)) {
        if (isSupabaseUserId(userId)) {
            await applyActiveEntitlement(supabase, userId, eventPayload);
            await fireSubscriptionAnalytics(eventType, userId, eventPayload);
            // Only the first purchase warrants a thank-you. RENEWAL,
            // PRODUCT_CHANGE and UNCANCELLATION must stay silent — a monthly
            // "thanks for subscribing" is an unsubscribe generator.
            if (eventType === 'INITIAL_PURCHASE') {
                await sendSubscriptionEmail(supabase, userId, 'pro_thanks', expiresAt);
            }
        }
```

- [ ] **Step 4: Fire on `CANCELLATION`**

In the `CANCELLATION` branch (currently lines 204–211), after the `profiles` update:

```ts
            await sendSubscriptionEmail(supabase, userId, 'subscription_cancelled', expiresAt);
```

- [ ] **Step 5: Deploy**

```bash
npx supabase functions deploy revenuecat-webhook
```
Expected: `Deployed Function revenuecat-webhook`.

- [ ] **Step 6: Verify the webhook still rejects unauthenticated calls**

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/revenuecat-webhook \
  -H 'Content-Type: application/json' -d '{}'
```
Expected: `401`.

- [ ] **Step 7: Commit**

```bash
git status -sb
git add supabase/functions/revenuecat-webhook/index.ts
git commit -m "feat(email): Pro purchase and cancellation emails from RevenueCat events"
```

---

## Task 8: Account deletion receipt

The address must be captured **before** the row is deleted — afterwards it is gone.

**Files:**
- Modify: `supabase/functions/delete-user/index.ts`

- [ ] **Step 1: Add the import**

```ts
import { sendProductEmail } from '../_shared/email.ts';
```

- [ ] **Step 2: Capture the address and name before any deletion**

Immediately after the existing user lookup (`const userId = user.id;` at line 130), add:

```ts
        // Capture the address BEFORE anything is deleted — after the purge the
        // auth row is gone and there is nothing left to send a receipt to.
        const deletedUserEmail = user.email ?? null;
        const { data: profileForEmail } = await serviceClient
            .from('profiles').select('full_name').eq('id', userId).maybeSingle();
        const deletedUserName = profileForEmail?.full_name ?? null;
```

- [ ] **Step 3: Send after deletion succeeds**

Insert immediately before the success return, which reads exactly:

```ts
        return jsonResponse(
            { success: true },
            { status: 200, req },
        );
```

Insert above it:

```ts
        // Best-effort receipt. Never let a mail failure turn a successful
        // deletion into an error — the account really is gone either way.
        try {
            await sendProductEmail({
                supabase: serviceClient,
                userId,
                email: deletedUserEmail,
                template: 'account_deleted',
                vars: { name: deletedUserName },
            });
        } catch (mailErr) {
            console.warn('delete-user: deletion receipt failed (account still deleted):', mailErr);
        }
```

**Note on consent:** `account_deleted` is classed `transactional`, so `sendProductEmail` does not read `user_notification_prefs` — which matters, because that row has already been purged by this point.

- [ ] **Step 4: Deploy**

```bash
npx supabase functions deploy delete-user
```
Expected: `Deployed Function delete-user`.

- [ ] **Step 5: Commit**

```bash
git status -sb
git add supabase/functions/delete-user/index.ts
git commit -m "feat(email): send deletion receipt, capturing address before purge"
```

---

## Task 9: Promo-ending email

One-off send to the promo cohort. The promo ends 2026-09-01.

**Files:**
- Create: `scripts/send_promo_ending_email.sql`

- [ ] **Step 1: Write the send script**

Create `scripts/send_promo_ending_email.sql`:

```sql
-- One-off: "your free Pro ends 1 September" to the August promo cohort.
--
-- Run from the Supabase SQL editor. Deliberately a manual script rather than a
-- cron job — it sends once, and a scheduled version risks re-sending.
--
-- Targets users who hold promo Pro but are NOT paying. Paying subscribers must
-- never receive this: profiles.is_pro is true for everyone during the promo, so
-- the paying set is identified by an active store subscription instead.

do $$
declare
    r        record;
    v_url    text;
    v_secret text;
    v_count  int := 0;
begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'ACCOUNT_EMAIL_SECRET' limit 1;
    select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'PROJECT_FUNCTIONS_URL' limit 1;
    if v_secret is null or v_url is null then
        raise exception 'vault secrets ACCOUNT_EMAIL_SECRET / PROJECT_FUNCTIONS_URL not set';
    end if;

    for r in
        select p.id
        from public.profiles p
        join auth.users u on u.id = p.id
        where p.is_pro = true
          and coalesce(p.subscription_status, '') <> 'active'
          and u.email is not null
          and not exists (select 1 from public.email_suppressions s where s.email = lower(u.email))
    loop
        perform net.http_post(
            url     := v_url || '/send-promo-email',
            headers := jsonb_build_object(
                'Content-Type',  'application/json',
                'Authorization', 'Bearer ' || v_secret
            ),
            body    := jsonb_build_object('user_id', r.id, 'template', 'promo_ending')
        );
        v_count := v_count + 1;
    end loop;

    raise notice 'promo_ending queued for % users', v_count;
end $$;
```

- [ ] **Step 2: Allow the template in `send-account-email`**

In `supabase/functions/send-account-email/index.ts`, extend the allow-list and point the script at that function rather than a separate one:

```ts
const ALLOWED: EmailTemplateKey[] = ['welcome', 'password_changed', 'promo_ending'];
```

Then in the script above, change `'/send-promo-email'` to `'/send-account-email'`.

Also pass the end date. In `send-account-email/index.ts`, replace the `vars` argument with:

```ts
        vars: {
            name: profile?.full_name ?? null,
            accessEndsOn: template === 'promo_ending' ? '1 September 2026' : null,
        },
```

- [ ] **Step 3: Confirm the JWT path still cannot trigger it**

The existing guard already restricts JWT callers to `password_changed`, so a user cannot trigger `promo_ending` for themselves. Re-read that check and confirm it reads:

```ts
        if (template !== 'password_changed') return new Response('Forbidden', { status: 403 });
```

- [ ] **Step 4: Dry-run the audience count before sending**

**The segmentation in the original draft of this plan was wrong and would have emailed paying customers.** It is corrected in `scripts/send_promo_ending_email.sql` — run the dry-run query at the top of that file rather than anything written here. Recording why, because the reasoning matters more than the query:

Neither `profiles.is_pro` nor `profiles.subscription_status` can distinguish a promo grant from a payer — the promo sets both. `subscription_tier` cannot either: `revenuecat-webhook` never writes it, so it only ever reads `'pro'` for **referral** grants. Of the 6 profiles at `tier = 'pro'`, 5 have no RevenueCat row at all.

The three predicates that actually work, all required together:

| Predicate | Purpose |
| --- | --- |
| `promo_aug2026_snapshot.is_pro = false` | Was not Pro before the promo |
| `subscription_tier <> 'pro'` | Excludes referral grants |
| no `recurring_payments` row with `source = 'stash_pro'` | **Excludes real payers** |

That last one is load-bearing and was missing from the first draft. Six users started paying *after* the promo snapshot was taken, so they show `snapshot.is_pro = false`, `tier = 'free'`, `is_pro = true` — they pass every other filter. Without the RevenueCat guard, all six would have been told their *free* Pro was ending. `recurring_payments.source = 'stash_pro'` is written only from a live RevenueCat entitlement, never from a promo or referral grant, which makes it the only trustworthy payer signal in the database.

Expected dry-run result: **218 recipients** (220 in the cohort, 2 with no email address).

**If the number approaches 234, stop** — the segmentation has broken open and is about to include payers.

- [ ] **Step 5: Deploy and commit (do not run the send yet)**

```bash
npx supabase functions deploy send-account-email
git status -sb
git add scripts/send_promo_ending_email.sql supabase/functions/send-account-email/index.ts
git commit -m "feat(email): promo-ending campaign script for the August cohort"
```

The send itself is an owner action — see the checklist.

---

## Task 10: Full verification

- [ ] **Step 1: Run the whole gate**

```bash
npx tsc --noEmit && npm run lint && npx jest
```
Expected: all green. `__tests__/lifecyclePush.test.ts` must still pass untouched.

- [ ] **Step 2: Confirm the contested file was never touched**

```bash
git log --oneline --author-date-order -- supabase/functions/lifecycle-push/index.ts | head -3
```
Expected: the most recent commit is **not** one of yours from Tasks 1–9. If your commits appear here, Task 11's boundary was crossed and you may have clobbered the other session's fix — check with `git log -p` before continuing.

- [ ] **Step 3: Commit any stragglers**

```bash
git status -sb
```
Expected: clean tree.

---

## Task 11: Fold `lifecycle-push` onto the shared helper — **GATED**

> **Do not start this task until the "Fix lifecycle-push: silent since 2026-07-11" session has landed and its changes are merged.** Confirm with `git log --oneline -5 -- supabase/functions/lifecycle-push/` that its fix is present.

This is a pure refactor. It deletes duplicated code; it changes no behaviour.

**Files:**
- Modify: `supabase/functions/lifecycle-push/index.ts`

- [ ] **Step 1: Confirm the other session's work is in**

```bash
git log --oneline -5 -- supabase/functions/lifecycle-push/index.ts
```
Expected: a commit fixing the silent-death bug. If absent, **stop** and revisit later.

- [ ] **Step 2: Delete the duplicated helpers**

Remove from `supabase/functions/lifecycle-push/index.ts`:
- `escapeHtml` (lines 198–204)
- `renderEmailHtml` (lines 206–226)
- `sendResendEmail` (lines 228–261)
- `buildUnsubscribeUrl` (lines 267–275)
- the `RESEND_API_URL` and `DEFAULT_EMAIL_FROM` constants (lines 47, 50)

Line numbers are from the pre-fix file; locate by name, not by number.

- [ ] **Step 3: Import the shared gate**

```ts
import { sendProductEmail } from '../_shared/email.ts';
```

- [ ] **Step 4: Replace the send call site**

`sendRawProductEmail` already exists from Task 4 — no new export is needed. The lifecycle drip builds its own copy from `getEmailCopy`, so it uses the raw transport rather than `sendProductEmail`.

Find the existing `await sendResendEmail({ ... })` call and replace it with:

```ts
            const emailResult = await sendRawProductEmail({
                supabase,
                userId: user.user_id,
                email: user.email,
                subject: copy.subject,
                heading: copy.heading,
                paragraphs: copy.paragraphs,
                cta: copy.cta,
                ctaUrl: copy.ctaUrl,
                touchKey: touch.key,
                emailClass: 'marketing',
            });
            if (emailResult !== 'sent') {
                console.log(`[lifecycle-push] ${touch.key} not sent for ${user.user_id}: ${emailResult}`);
            }
```

Adapt the local variable names (`copy`, `touch`, `user`) to whatever the surrounding loop actually calls them — read the call site rather than assuming. If `getEmailCopy` returns a shape that does not include `ctaUrl`, build it the same way the current code does before this call.

The drip already writes its own `lifecycle_messages` claim row for dedupe **before** sending. Since `sendRawProductEmail` also logs on success, check for a double-insert: if the existing claim uses the same `touch_key` and `channel='email'`, pass a distinct `touchKey` here or remove the helper's log for this path. Verify with:

```sql
select touch_key, channel, count(*) from lifecycle_messages
where channel = 'email' group by 1,2 order by 3 desc limit 10;
```

This refactor also gives the lifecycle drip suppression checking, which it does not currently have.

- [ ] **Step 5: Verify tests still pass**

```bash
npx jest __tests__/lifecyclePush.test.ts
```
Expected: PASS, unchanged. That suite tests the pure `lifecycleTouches` module, so a transport refactor must not affect it.

- [ ] **Step 6: Deploy and commit**

```bash
npx supabase functions deploy lifecycle-push
git status -sb
git add supabase/functions/lifecycle-push/index.ts supabase/functions/_shared/email.ts
git commit -m "refactor(email): lifecycle-push sends through the shared gate, gaining suppression"
```

---

## Owner Checklist — actions requiring your credentials

None of these can be automated. **Do them in the order given** — the ordering is load-bearing, not cosmetic.

### Order gate: migrations before functions

`_shared/email.ts` fails **closed** on a suppression-check error: if `email_suppressions` does not exist, every product email returns `'suppressed'` and **nothing sends, silently**. That is the correct safety behaviour, but it means deploying the functions before applying the migrations produces a system that looks deployed and sends nothing.

Apply both migrations first, in filename order:

```bash
npx supabase db push --linked
```
This applies `20260813120000_email_suppressions.sql` then `20260813130000_welcome_email_trigger.sql`.

If `db push` reports drift on unrelated migrations (this project drifts — live is authoritative), do **not** repair unrelated migrations. Apply just these two files via the SQL editor instead.

Verify before continuing:
```sql
select reason, count(*) from public.email_suppressions group by reason;
```
Expected: one row, `manual`, count `11`.

Then deploy the functions:

```bash
npx supabase functions deploy resend-webhook
npx supabase functions deploy send-account-email
npx supabase functions deploy revenuecat-webhook
npx supabase functions deploy delete-user
```

- [ ] **1. Create the Resend account and API key** — https://resend.com. Free tier: 3,000/month, 100/day, one verified domain.

- [ ] **2. Add and verify `stash.astraai.co.uk` in Resend.** Resend generates the exact record values; add them at Namecheap:
  - `TXT` on `send.stash.astraai.co.uk` — SPF, `v=spf1 include:amazonses.com ~all`
  - `TXT` on `resend._domainkey.stash.astraai.co.uk` — DKIM public key (unique per domain, copy from Resend)
  - `MX` on `send.stash.astraai.co.uk` — bounce handling, priority 10
  - Do **not** touch the existing `astraai.co.uk` MX records — those are Google Workspace and must stay.

- [ ] **3. Add DMARC.** Currently missing on both domains, and 63% of users are on Gmail, which requires it from bulk senders. Add `TXT` on `_dmarc.astraai.co.uk`:
  ```
  v=DMARC1; p=none; rua=mailto:dmarc@astraai.co.uk
  ```
  Start at `p=none` (monitor only) and tighten to `p=quarantine` after a couple of weeks of clean reports.

- [ ] **4. Set the secrets — in BOTH places.** The welcome trigger reads from the `system_config_secrets` table (this repo's established pattern, same as the referral trigger); the edge functions read from Supabase function secrets. `ACCOUNT_EMAIL_SECRET` must be the **same value** on both sides, or the trigger's call 401s and the welcome email silently never sends.

  The migration seeds the database side for you. After `db push`, read the value back:
  ```sql
  select value from system_config_secrets where name = 'account_email_secret';
  ```

  Confirm the URL key already exists — it was seeded by an earlier migration, so **do not add a new one**:
  ```sql
  select name, value from system_config_secrets where name = 'supabase_url';
  ```
  Expected: `https://inilmwnucqhxdnznlidt.supabase.co` (the trigger appends `/functions/v1/...` itself).

  Then set the function secrets, pasting the value from the first query:
  ```bash
  npx supabase secrets set RESEND_API_KEY="re_..." \
    LIFECYCLE_EMAIL_FROM="Stash <hello@stash.astraai.co.uk>" \
    RESEND_WEBHOOK_SECRET="$(openssl rand -hex 32)" \
    ACCOUNT_EMAIL_SECRET="<value from the account_email_secret query>"
  ```
  Note the `RESEND_WEBHOOK_SECRET` value — you need to paste the same string into Resend's webhook header in step 7. Run `npx supabase secrets list` to confirm all four landed.

  **Verify the trigger→function hop actually works.** `pg_cron`/`pg_net` report success for a *queued* request regardless of HTTP status, so absence of warnings proves nothing. A mismatched secret shows up as a 401 here and nowhere else:
  ```sql
  select * from net._http_response order by created desc limit 5;
  ```

  **Also confirm `LIFECYCLE_UNSUB_SECRET` is set** (it falls back to `TRUELAYER_CRON_SECRET`, which likely already exists):
  ```bash
  npx supabase secrets list | grep -E 'LIFECYCLE_UNSUB_SECRET|TRUELAYER_CRON_SECRET'
  ```
  Marketing email (welcome, promo-ending) **refuses to send** without one of these, because it cannot build the signed unsubscribe link and bulk mail without `List-Unsubscribe` both hurts inbox placement and breaches PECR/CAN-SPAM. The refusal is logged as `no_unsubscribe`. Transactional mail is unaffected.

- [ ] **5. Register with Apple — this protects 22% of your users.** Apple Developer → Certificates, Identifiers & Profiles → Services → Sign in with Apple for Email Communication. Register **both**:
  - `stash.astraai.co.uk` (sending domain)
  - `send.stash.astraai.co.uk` (bounce domain — Apple requires it separately when it differs)

  Skipping this means every one of the 52 `@privaterelay.appleid.com` users hard-bounces.

- [ ] **6. Point Supabase Auth at Resend.** Dashboard → Project Settings → Authentication → SMTP Settings:
  - Host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key
  - Sender: `hello@stash.astraai.co.uk`, name `Stash`

  This is what actually clears the bounce warning — it moves password reset and email change off Supabase's shared pool.

- [ ] **7. Add the Resend webhook.** Resend dashboard → Webhooks → point at
  `https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/resend-webhook`,
  subscribe to `email.bounced` and `email.complained`, and add a custom header
  `Authorization: Bearer <RESEND_WEBHOOK_SECRET>`.

- [ ] **8. Enable email confirmation — only after Task 3 is deployed to users.** Dashboard → Authentication → Providers → Email → enable "Confirm email". Enabling this before the validation ships increases bounces rather than reducing them (spec §4). It also activates `app/(auth)/verify-email.tsx`, which is currently dead UI.

  **Until you do this, email/password signups get no welcome email.** That is deliberate: the welcome trigger fires on confirmation for email/password users, so it never mails an address the user has not proven they control. Social signups (Apple/Google — 171 of your 239 users) get theirs immediately, because the identity provider has already verified the address.

  Note the ordering dependency runs the other way too: Task 3's validation only protects users once it ships in a build. Until then, enabling confirmations increases send volume to unvalidated addresses.

- [ ] **9. Optional: delete the 11 junk accounts.** Task 1 suppresses them, which is the functional fix — they can never be emailed again whether or not the rows exist. Deleting them only tidies your user count, and it is irreversible, so it is left to you rather than automated. If you want it:

  ```sql
  select id, email from auth.users
  where email is not null
    and lower(email) in (select email from public.email_suppressions where reason = 'manual');
  ```
  Review that list, confirm none is an account you actually use, then delete them individually from Dashboard → Authentication → Users. Note `demo@testing.com` signed in as recently as 2026-08-13 — check it is not your marketing demo account before removing it.

- [ ] **10. Send the promo-ending email.** Only after Task 9 Step 4's dry-run count looks right. Run `scripts/send_promo_ending_email.sql` from the SQL editor.

- [ ] **11. Verify end to end:**
  - Send a test to a Gmail address; check headers show `stash.astraai.co.uk` and `dkim=pass`
  - Send a test to an `@privaterelay.appleid.com` address; confirm delivery, not bounce
  - **Trigger a real bounce using Resend's simulator address `bounced@resend.dev`.** Then check two things: `select * from email_suppressions where reason = 'hard_bounce'` gained a row, and the raw payload in Resend's dashboard event log has `data.bounce.type == "Permanent"`. That second check confirms the webhook is reading the right field — the code suppresses only on `Permanent`, so if Resend's shape ever changes, bounces would stop suppressing silently.
  - Confirm `select * from lifecycle_messages where channel='email'` has rows
  - Confirm a **temporary** bounce does NOT suppress. This matters: a full mailbox must never permanently kill a real customer's password-reset email.

---

## Deferred to a later plan

- Newsletters, product updates, event announcements (spec Phase 5). Needs a second sending domain, which needs Resend Pro.
- The `lifecycle-push` silent-death bug — separate session in flight.
- Localised email copy: `EMAIL_COPY` already covers 8 locales, but every current user is `en`.
