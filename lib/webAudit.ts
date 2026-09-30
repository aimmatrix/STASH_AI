// lib/webAudit.ts
//
// The website money check -> app handoff (docs/web-audit/SPEC.md).
//
// On stashai.co.uk someone uploads their statements, gets a score and is told to
// carry on in the app without uploading again. The site saves the parsed
// analysis under a one-off code (public.web_audits, kept 7 days, the file itself
// is never stored) and hands over a link:
//
//   stashai://web-audit/<CODE>              the button on the page
//   https://stashai.co.uk/audit/<CODE>      the QR / emailed link (also www.)
//
// Two claimers live here and they are kept apart on purpose:
//
//  * consumePendingWebAudit: the BOUND claim. A real (non-anonymous) account
//    claims the audit, the server binds it to them and it is handed to Money
//    Scan. The pending code is cleared only when Money Scan says it has loaded
//    the audit (acknowledgeWebAuditLoaded), or when retrying cannot help (the
//    server does not know the code, or the audit is in another currency).
//  * loadWebAuditForPrefill: the anonymous READ used by onboarding. It never
//    binds and never clears the pending code (the bound claim after sign-up
//    still needs it).
//
// Nothing in here logs or sends the code anywhere but the claim RPC.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { Analytics } from './analytics';
import type { StatementReconciliation } from './statementAnalysis';
import { supabase } from './supabase';
import { clearWebAuditHandoff, takeWebAuditHandoff } from './webAuditHandoff';

/* ---------------------------------------------------------------- the code */

/** No I, L, O, 0 or 1: the alphabet the server generates audit codes from. */
export const WEB_AUDIT_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const WEB_AUDIT_CODE_LENGTH = 10;

/**
 * RULE (load-bearing): a creator code must NEVER be issued as exactly 10
 * characters of WEB_AUDIT_ALPHABET.
 *
 * The sign-up screen's "Have a code?" field is one field for three kinds of
 * code, and this shape is checked FIRST (SavePlanScreen.captureCode). The
 * referral regex (lib/referral.ts, 6-16 chars of this same alphabet) would
 * swallow an audit code whole, and server-generated referral codes are always
 * exactly 8 characters, so length 10 is the only thing that tells the two
 * apart on the device. A creator code that happened to match would be taken as
 * an audit code and never reach the creator offer. Keep creator codes short, or
 * give them a character outside the alphabet (0, 1, I, L, O) or a length other
 * than 10. (Existing codes such as JSMCC and STAYWITHSTASH already comply.)
 */
export const WEB_AUDIT_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/;

/**
 * Uppercase and keep only A-Z and 0-9. ASCII only, on purpose: a Unicode
 * uppercase of 'ß' or a ligature must not turn stray characters into letters.
 */
export function normalizeWebAuditCode(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function isWebAuditCode(raw: unknown): boolean {
    return WEB_AUDIT_CODE_RE.test(normalizeWebAuditCode(raw));
}

/** 'XXXXX-XXXXX'. Anything that is not a whole code is returned normalised, unsplit. */
export function formatWebAuditCode(raw: unknown): string {
    const code = normalizeWebAuditCode(raw);
    return WEB_AUDIT_CODE_RE.test(code) ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}

/* ------------------------------------------------------------------- links */

// One path segment after the prefix, up to the next '/', '?' or '#'. The host
// must be followed directly by '/', so 'stashai.co.uk@evil.com' never matches.
const SCHEME_LINK_RE = /^stashai:\/\/web-audit\/([^/?#]+)/i;
const HTTPS_LINK_RE = /^https:\/\/(?:www\.)?stashai\.co\.uk\/audit\/([^/?#]+)/i;

/**
 * The audit code in a link we recognise, normalised, else null. Query and
 * fragment are ignored. Bare https://stashai.co.uk/audit is the web page, not a
 * handoff, so it never parses.
 */
export function parseWebAuditUrl(rawUrl: string | null | undefined): string | null {
    if (typeof rawUrl !== 'string') return null;
    const url = rawUrl.trim();
    const match = url.match(SCHEME_LINK_RE) ?? url.match(HTTPS_LINK_RE);
    if (!match) return null;
    let segment = match[1];
    try { segment = decodeURIComponent(segment); } catch { /* keep the raw segment */ }
    const code = normalizeWebAuditCode(segment);
    return WEB_AUDIT_CODE_RE.test(code) ? code : null;
}

/* ------------------------------------------------------------ pending code */

/**
 * The code waiting for a real account. Signed-out deep links are dropped by
 * routing, so this key is the only thing that survives a sign-up, like the goal
 * and challenge invite keys. Newest wins: one live audit per browser session on
 * the server, so a later link is the valid one.
 */
export const PENDING_WEB_AUDIT_KEY = 'pending:web_audit_code';

export async function getPendingWebAuditCode(): Promise<string | null> {
    try {
        const stored = await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY);
        const code = normalizeWebAuditCode(stored);
        return WEB_AUDIT_CODE_RE.test(code) ? code : null;
    } catch {
        return null;
    }
}

/**
 * Every write to the pending key, and every conditional clear of it, runs
 * through this one in-process queue, one operation at a time, in the order they
 * were asked for. Without it a conditional clear is a separate read and remove:
 * a newer link written between the two is removed along with the old one.
 *
 * The tail of the queue can never reject (an operation's own failure goes to its
 * caller, the queue moves on), so a failed storage call cannot block the next
 * one. Callers must be the helpers below: nothing may call them from inside a
 * queued operation (it would wait for itself), and nothing else in the app may
 * write the key directly (pinned in __tests__/webAuditWiring.test.ts).
 */
let pendingKeyTail: Promise<unknown> = Promise.resolve();

function withPendingKeyLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = pendingKeyTail.then(operation);
    pendingKeyTail = run.then(() => undefined, () => undefined);
    return run;
}

/** Stores a valid code (any spelling of it). False when it is not a whole code. */
export async function setPendingWebAuditCode(raw: unknown): Promise<boolean> {
    const code = normalizeWebAuditCode(raw);
    if (!WEB_AUDIT_CODE_RE.test(code)) return false;
    return withPendingKeyLock(async () => {
        try {
            await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, code);
            return true;
        } catch {
            return false;
        }
    });
}

/**
 * Clear the pending code. With `only`, clears it just when it still holds that
 * code: a newer link can land while a claim for the older one is in flight and
 * must not be lost with it. The check and the removal are one queued operation,
 * so no other write can land between them.
 */
export async function clearPendingWebAuditCode(only?: string): Promise<void> {
    await withPendingKeyLock(async () => {
        try {
            if (only !== undefined) {
                const stored = normalizeWebAuditCode(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY));
                if (stored !== normalizeWebAuditCode(only)) return;
            }
            await AsyncStorage.removeItem(PENDING_WEB_AUDIT_KEY);
        } catch {
            // best-effort: a leftover code is re-claimed and cleared next time
        }
    });
}

/* ------------------------------------------------------------------- claim */

export interface WebAuditPayload {
    v: 1;
    /** Exactly the `analysis` object analyze-bank-statement returned. */
    analysis: Record<string, unknown>;
    closing_balance: { amount: number; date: string | null } | null;
    /**
     * The balance-check verdict analyze-bank-statement returned next to the
     * analysis, saved with it so the same banner can show on Money Scan. Absent
     * on a row saved without one.
     */
    reconciliation?: StatementReconciliation;
    currency_code: string | null;
}

export interface ClaimedWebAudit {
    code: string;
    payload: WebAuditPayload;
    expiresAt: string | null;
}

/**
 * An audit claimed by a real account: `claimantId` is the account that was
 * signed in when the server bound it. It rides with the audit into the in-memory
 * handoff, and Money Scan refuses an audit whose claimant is not the account it
 * is showing (takeWebAuditForAccount).
 */
export type BoundWebAudit = ClaimedWebAudit & { claimantId: string };

export type ClaimResult =
    | ({ status: 'ok' } & ClaimedWebAudit)
    | { status: 'not_found' }
    | { status: 'rate_limited' }
    /**
     * The server answered ok, but the saved payload is a version-1 audit this
     * build cannot safely read (wrong shape). Retrying cannot change that, so it
     * is terminal like not_found.
     */
    | { status: 'invalid' }
    | { status: 'error' };

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isObjectArray(value: unknown): boolean {
    return Array.isArray(value) && value.every(isPlainObject);
}

function isStringArray(value: unknown): boolean {
    return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/**
 * Can Money Scan and the onboarding review walk this analysis without throwing?
 * The server built it, but it sat in a JSON column for up to a week and is read
 * by code that maps over these lists and renders their entries, so a list that
 * is not a list (or holds a non-object row) is a crash, not a missing figure.
 * Absent or null is fine: every reader defaults it.
 */
function analysisIsReadable(analysis: Record<string, unknown>): boolean {
    for (const key of ['subscriptions', 'itemized_transactions', 'observed_spending']) {
        const value = analysis[key];
        if (value != null && !isObjectArray(value)) return false;
    }
    for (const key of ['insights', 'warnings']) {
        const value = analysis[key];
        if (value != null && !isStringArray(value)) return false;
    }
    for (const key of ['suggested_budget', 'date_range']) {
        const value = analysis[key];
        if (value != null && !isPlainObject(value)) return false;
    }
    return true;
}

function finiteOrNull(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The saved balance-check verdict, or undefined when absent or not an object. */
function readReconciliation(raw: unknown): StatementReconciliation | undefined {
    if (!isPlainObject(raw)) return undefined;
    return {
        ok: typeof raw.ok === 'boolean' ? raw.ok : null,
        net: finiteOrNull(raw.net) ?? 0,
        expectedNet: finiteOrNull(raw.expectedNet),
        delta: finiteOrNull(raw.delta),
        deltaPct: finiteOrNull(raw.deltaPct),
    };
}

/**
 * `unsupported`: not a version-1 audit (a future version, or not an audit at
 * all). Retriable: a newer build may read it. `invalid`: version 1 but the
 * shape is wrong. Terminal: nothing a retry can change.
 */
type PayloadReading =
    | { kind: 'ok'; payload: WebAuditPayload }
    | { kind: 'unsupported' }
    | { kind: 'invalid' };

function readWebAuditPayload(raw: unknown): PayloadReading {
    if (!isPlainObject(raw) || raw.v !== 1) return { kind: 'unsupported' };
    if (!isPlainObject(raw.analysis) || !analysisIsReadable(raw.analysis)) return { kind: 'invalid' };
    let closing: WebAuditPayload['closing_balance'] = null;
    if (isPlainObject(raw.closing_balance)) {
        const amount = typeof raw.closing_balance.amount === 'number'
            ? raw.closing_balance.amount
            : parseFloat(String(raw.closing_balance.amount));
        if (Number.isFinite(amount)) {
            const date = raw.closing_balance.date;
            closing = {
                amount,
                date: typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
            };
        }
    }
    const payload: WebAuditPayload = {
        v: 1,
        analysis: raw.analysis,
        closing_balance: closing,
        currency_code: typeof raw.currency_code === 'string' && raw.currency_code ? raw.currency_code : null,
    };
    const reconciliation = readReconciliation(raw.reconciliation);
    if (reconciliation) payload.reconciliation = reconciliation;
    return { kind: 'ok', payload };
}

/** A payload this build can read, else null. Unknown versions are not guessed at. */
export function parseWebAuditPayload(raw: unknown): WebAuditPayload | null {
    const reading = readWebAuditPayload(raw);
    return reading.kind === 'ok' ? reading.payload : null;
}

/**
 * The response shape analyze-bank-statement gives back, rebuilt from a claimed
 * payload, so the same code that reads a fresh scan reads a web audit.
 */
export function responseFromWebAuditPayload(payload: WebAuditPayload): {
    success: true;
    analysis: Record<string, unknown>;
    closing_balance: { amount: number; date: string | null } | null;
    reconciliation?: StatementReconciliation;
} {
    return {
        success: true,
        analysis: payload.analysis,
        closing_balance: payload.closing_balance,
        // Top-level, where a fresh scan carries it, so the balance-check banner
        // reads the same on an audit as on an upload.
        ...(payload.reconciliation ? { reconciliation: payload.reconciliation } : {}),
    };
}

/* ---------------------------------------------------------------- currency */

/**
 * The website only analyses statements as GBP and always saves
 * `currency_code = 'GBP'`, so a payload that names no currency is GBP.
 */
export const WEB_AUDIT_DEFAULT_CURRENCY = 'GBP';

function normalizeCurrencyCode(raw: unknown): string {
    return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

/** The currency the audit's amounts are in. */
export function webAuditCurrency(payload: Pick<WebAuditPayload, 'currency_code'>): string {
    return normalizeCurrencyCode(payload.currency_code) || WEB_AUDIT_DEFAULT_CURRENCY;
}

/**
 * Null when the audit's amounts can be shown under the account's currency,
 * else both codes. The amounts are plain numbers: read under another currency
 * they would be scored, budgeted and saved as if they were in it. An account
 * with no currency is GBP, like everywhere else in the app (CurrencyContext).
 */
export function webAuditCurrencyMismatch(
    payload: Pick<WebAuditPayload, 'currency_code'>,
    accountCurrency: string | null | undefined,
): { audit: string; account: string } | null {
    const audit = webAuditCurrency(payload);
    const account = normalizeCurrencyCode(accountCurrency) || WEB_AUDIT_DEFAULT_CURRENCY;
    return audit === account ? null : { audit, account };
}

/** '£ (GBP)' for a currency the app knows, else the bare code. */
export function webAuditCurrencyLabel(code: string): string {
    const known = (SUPPORTED_CURRENCIES as Record<string, { symbol: string } | undefined>)[code];
    return known ? `${known.symbol} (${code})` : code;
}

/**
 * Fill {0} (the audit's currency) and {1} (the account's) in the already
 * translated "money check was in {0}, but your Stash uses {1}" line. Each label
 * is one atomic bidi run (FSI...PDI), so '£ (GBP)' cannot reorder inside Arabic
 * text. Split/join rather than replace, so a '$' in a symbol is never read as a
 * replacement pattern.
 */
export function fillWebAuditCurrencyLine(
    template: string,
    mismatch: { audit: string; account: string },
): string {
    const isolated = (code: string) => `\u2068${webAuditCurrencyLabel(code)}\u2069`;
    return template
        .split('{0}').join(isolated(mismatch.audit))
        .split('{1}').join(isolated(mismatch.account));
}

/**
 * Ask the server for an audit. Called by a real account it BINDS the audit to
 * them (and a second tap keeps working until expiry); called by the anonymous
 * onboarding session it only reads. Never throws.
 */
export async function claimWebAudit(rawCode: string): Promise<ClaimResult> {
    const code = normalizeWebAuditCode(rawCode);
    // Not even the right shape: don't spend a call (or a miss on the global breaker).
    if (!WEB_AUDIT_CODE_RE.test(code)) return { status: 'not_found' };
    try {
        const { data, error } = await supabase.rpc('claim_web_audit', { p_code: code });
        if (error) return { status: 'error' };
        const row = isPlainObject(data) ? data : null;
        const status = typeof row?.status === 'string' ? row.status : null;
        if (status === 'not_found') return { status: 'not_found' };
        if (status === 'rate_limited') return { status: 'rate_limited' };
        if (status === 'ok') {
            const reading = readWebAuditPayload(row?.payload);
            if (reading.kind === 'invalid') return { status: 'invalid' };
            if (reading.kind !== 'ok') return { status: 'error' };
            return {
                status: 'ok',
                code,
                payload: reading.payload,
                expiresAt: typeof row?.expires_at === 'string' ? row.expires_at : null,
            };
        }
        return { status: 'error' };
    } catch {
        return { status: 'error' };
    }
}

/* ------------------------------------------------------- bound claim (app) */

export type ConsumeOutcome =
    /** Nothing was pending: the normal case on every launch. */
    | { kind: 'none' }
    /** Another consume is already running; it owns the navigation. */
    | { kind: 'busy' }
    /** A pending code but no real account yet. The code is kept. */
    | { kind: 'signed_out' }
    /**
     * Claimed and handed to Money Scan. The pending code is KEPT until Money
     * Scan confirms it loaded the audit (acknowledgeWebAuditLoaded).
     */
    | { kind: 'opened'; code: string }
    /**
     * This code was already handed to Money Scan in this session and has not
     * been confirmed yet (it is still loading, or it failed). Nothing is done:
     * a failed load is retried on the next launch, never in a loop.
     */
    | { kind: 'already_opened'; code: string }
    /**
     * Expired, mistyped, or saved in a shape this build cannot read. None of
     * these can change on a retry, so the code is cleared.
     */
    | { kind: 'not_found' }
    /**
     * The signed-in account changed (or signed out) while the claim was on the
     * wire, so its answer belongs to an account that is no longer here. Nothing
     * was opened and nothing was latched; the code is kept for whoever is (or
     * next is) signed in.
     */
    | { kind: 'account_changed' }
    /** Kept, to try again on a later launch. */
    | { kind: 'rate_limited' }
    | { kind: 'error' };

// One bound claim at a time. The dashboard, the /web-audit/<code> route and any
// later caller can all ask; only the first one claims and navigates.
let consumeInFlight = false;

// Codes handed to Money Scan this session that Money Scan has not yet settled
// (acknowledged, or discarded as unusable). The pending key outlives the
// hand-over, so without this every re-run of a consumer (the dashboard's effect
// re-fires whenever its onboarding flag blips) would claim and navigate again.
// Memory only, on purpose: a new launch is the retry.
const handedToMoneyScan = new Set<string>();

/**
 * Money Scan took a handoff it must not use (another account's): free the code
 * for this session without touching the pending key. Not discardWebAudit, which
 * clears it: nothing is wrong with the audit, it is just not this account's.
 */
export function releaseWebAuditHandoff(code: string): void {
    handedToMoneyScan.delete(normalizeWebAuditCode(code));
}

/**
 * The signed-in account changed or signed out (context/AuthContext.tsx calls
 * this when the user id changes): whatever audit is waiting in memory belongs to
 * the account that claimed it, and no code is "handed over" any more. The
 * pending key is untouched, and so is a claim already in flight: that one
 * checks the account itself when its answer arrives.
 */
export function resetWebAuditSessionState(): void {
    clearWebAuditHandoff();
    handedToMoneyScan.clear();
}

/**
 * What Money Scan takes from the handoff: the audit, only if `userId` is the
 * account that claimed it. Take-once and time-limited like takeWebAuditHandoff.
 * Another account's audit (or one taken with no account at all) is dropped and
 * its code freed, and the pending key stays: the claimant, or the next claim
 * for this account, still has it.
 */
export function takeWebAuditForAccount(
    userId: string | null | undefined,
    now: number = Date.now(),
): BoundWebAudit | null {
    const audit = takeWebAuditHandoff(now);
    if (!audit) return null;
    if (!userId || audit.claimantId !== userId) {
        releaseWebAuditHandoff(audit.code);
        return null;
    }
    return audit;
}

/** Test hook. */
export function __resetWebAuditState(): void {
    pendingKeyTail = Promise.resolve();
    consumeInFlight = false;
    handedToMoneyScan.clear();
    prefillInFlight = null;
    prefillCache.clear();
    prefillMissed.clear();
}

/** The id of the real (non-anonymous) account signed in right now, else null. */
async function readRealUserId(): Promise<string | null> {
    // getSession reads the stored session; getUser is a network call that
    // answers "no user" on any fetch failure.
    try {
        const { data } = await supabase.auth.getSession();
        const user = data.session?.user;
        return user && user.is_anonymous !== true && typeof user.id === 'string' && user.id ? user.id : null;
    } catch {
        return null;
    }
}

/**
 * Claim the pending audit for the signed-in account and hand it to `open`.
 *
 * Cheap on every launch: with nothing pending this reads one storage key and
 * stops (no session lookup, no network). `open` returning is NOT success: it
 * only means navigation was requested. The pending code is kept, and cleared
 * by whoever actually loads the audit (acknowledgeWebAuditLoaded) or finds it
 * unusable (discardWebAudit); the server saying the code does not exist clears
 * it here. A busy server, a failed call, a failed navigation, a handoff Money
 * Scan never took (it expires after two minutes) or a load that failed all keep
 * the code, so the next cold start tries again.
 *
 * The claim is pinned to the account that started it. The server binds the
 * audit to whoever is signed in when the call arrives, and the answer can come
 * back after the device signed out and in as someone else, so the session is
 * read again once the answer is here: if the account is not the one that asked,
 * the answer is dropped (account_changed), the code is kept and nothing opens.
 * The claimant's id travels with the audit into the handoff, and Money Scan
 * checks it again (takeWebAuditForAccount).
 *
 * `open` should put the audit where Money Scan will read it and navigate. It is
 * called at most once per claim, and a code already handed over this session is
 * never handed over again until Money Scan settles it.
 */
export async function consumePendingWebAudit(deps: {
    open: (audit: BoundWebAudit) => void | Promise<void>;
}): Promise<ConsumeOutcome> {
    if (consumeInFlight) return { kind: 'busy' };
    consumeInFlight = true;
    try {
        const code = await getPendingWebAuditCode();
        if (!code) return { kind: 'none' };
        if (handedToMoneyScan.has(code)) return { kind: 'already_opened', code };

        const claimantId = await readRealUserId();
        if (!claimantId) return { kind: 'signed_out' };

        const claim = await claimWebAudit(code);

        // Before anything is done with the answer, whatever it says: is the
        // account that asked still the one signed in? (A not_found or an error
        // for the old account says nothing about the new one, so even those
        // leave the code alone.)
        if ((await readRealUserId()) !== claimantId) return { kind: 'account_changed' };

        // Terminal answers: the server does not know the code, or it knows it
        // but the saved payload cannot be read here. Either way trying again
        // cannot help, and the person sees the same "run it again" message.
        if (claim.status === 'not_found' || claim.status === 'invalid') {
            await clearPendingWebAuditCode(code);
            try { Analytics.webAudit({ stage: 'not_found' }); } catch { /* best-effort */ }
            return { kind: 'not_found' };
        }
        if (claim.status === 'rate_limited') return { kind: 'rate_limited' };
        if (claim.status === 'error') return { kind: 'error' };

        try {
            await deps.open({
                code: claim.code,
                payload: claim.payload,
                expiresAt: claim.expiresAt,
                claimantId,
            });
        } catch {
            return { kind: 'error' };
        }
        handedToMoneyScan.add(code);
        return { kind: 'opened', code };
    } finally {
        consumeInFlight = false;
    }
}

/**
 * Money Scan has loaded the audit: the account has its result, so the code is
 * spent. Clears the pending code only while it still holds this one (a newer
 * link that landed meanwhile must survive) and lets the same code open again if
 * the person taps its link a second time. `opened` is counted here, once Money
 * Scan really opened with it, not when navigation was merely asked for.
 */
export async function acknowledgeWebAuditLoaded(code: string): Promise<void> {
    const normalized = normalizeWebAuditCode(code);
    handedToMoneyScan.delete(normalized);
    await clearPendingWebAuditCode(normalized);
    try { Analytics.webAudit({ stage: 'opened' }); } catch { /* best-effort */ }
}

/**
 * Money Scan cannot use this audit and trying again will not change that (it is
 * in another currency than the account's): stop offering it. Same clearing rule
 * as an acknowledgement, no `opened` event.
 */
export async function discardWebAudit(code: string): Promise<void> {
    const normalized = normalizeWebAuditCode(code);
    handedToMoneyScan.delete(normalized);
    await clearPendingWebAuditCode(normalized);
}

/* --------------------------------------------------- Money Scan analysis runs */

/**
 * Money Scan puts a result on screen two ways: an upload (a scan the person
 * started) and a website audit (handed over by a link). Both fill the same
 * state (bills, budget, score, review) across several awaits, so they must never
 * overlap. Each run takes an id the moment it starts, and a run that is no
 * longer the latest drops everything it still has to say: no state, no alert and,
 * above all, no acknowledgement (the pending code is spent only by the run whose
 * result is the one showing; a superseded audit leaves the key for the next cold
 * start).
 *
 * The policy (components/BankImportScreen.tsx):
 *  - an upload is reserved from the tap on Analyse until it has fully ended, and
 *    a website audit does not start while one is reserved: the handoff stays in
 *    the store (it is not taken) and Money Scan looks again when the upload ends;
 *  - a run that starts while another is still loading supersedes it: a newer link
 *    over an older one, or an upload over an audit that has not landed yet.
 */
export interface AnalysisRunTracker {
    /** Start a run: it is now the only active one, and every earlier run is stale. */
    begin(): number;
    /** Is `runId` still the latest run, i.e. the one whose result may be shown? */
    isActive(runId: number): boolean;
    /** An upload is starting. False when one is already reserved (one at a time). */
    reserveUpload(): boolean;
    releaseUpload(): void;
    /** May a website audit start loading right now? Not while an upload is reserved. */
    canStartWebAudit(): boolean;
}

export function createAnalysisRunTracker(): AnalysisRunTracker {
    let latest = 0;
    let uploadReserved = false;
    return {
        begin: () => { latest += 1; return latest; },
        isActive: (runId) => runId === latest,
        reserveUpload: () => {
            if (uploadReserved) return false;
            uploadReserved = true;
            return true;
        },
        releaseUpload: () => { uploadReserved = false; },
        canStartWebAudit: () => !uploadReserved,
    };
}

/* ------------------------------------------------ anonymous read (onboarding) */

const prefillCache = new Map<string, ClaimedWebAudit>();
const prefillMissed = new Set<string>();
let prefillInFlight: Promise<ClaimedWebAudit | null> | null = null;

/**
 * Read the pending audit for the onboarding pre-fill. Runs on the throwaway
 * anonymous session the statement scan already uses (`ensureSession` makes one
 * only when there is no session; nobody is signed out). The server lets an
 * anonymous caller read an unbound audit but never bind it, and this never
 * clears the pending code: after sign-up the bound claim still needs it.
 *
 * A code that is not found is remembered for the process, and a found one is
 * cached, so the flow remounting (the Face ID vault remounts it) never spends
 * a second call. A real signed-in session skips the pre-fill altogether: that
 * account takes the bound path instead.
 */
export function loadWebAuditForPrefill(deps: {
    ensureSession: () => Promise<void>;
}): Promise<ClaimedWebAudit | null> {
    if (prefillInFlight) return prefillInFlight;
    prefillInFlight = (async () => {
        try {
            const code = await getPendingWebAuditCode();
            if (!code || prefillMissed.has(code)) return null;
            const cached = prefillCache.get(code);
            if (cached) return cached;

            try {
                const { data } = await supabase.auth.getSession();
                if (data.session && data.session.user.is_anonymous !== true) return null;
                await deps.ensureSession();
            } catch {
                return null;
            }

            const claim = await claimWebAudit(code);
            if (claim.status === 'ok') {
                prefillCache.set(code, claim);
                return claim;
            }
            // Not found, or saved in a shape that cannot be read: asking again
            // (the flow remounts) would get the same answer.
            if (claim.status === 'not_found' || claim.status === 'invalid') prefillMissed.add(code);
            return null;
        } finally {
            prefillInFlight = null;
        }
    })();
    return prefillInFlight;
}
