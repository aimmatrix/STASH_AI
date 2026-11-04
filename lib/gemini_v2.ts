import { completeSpendingBreakdown, selectSpendingReview, type SpendingReview } from './spendingReview';
// lib/gemini_v2.ts
// All Gemini calls routed through the Supabase Edge Function (gemini-proxy).
// The API key lives server-side — never exposed to the client.

import * as Sentry from '@sentry/react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { errorCode } from './analyticsPolicy';
import { Platform } from 'react-native';
import type { CurrencyCode } from '../constants/Currencies';
import { SUPPORTED_CURRENCIES, currencyFractionDigits, currencyMinorUnitFactor } from '../constants/Currencies';
import { formatBalance } from './banking/trueLayer';
import { STASH_PRO_NAME } from './proFeatures';
import type { AtlasPlanFacts } from './goalCoach/atlasFacts';
import { invokeAuthedFunction } from './functionAuth';
import { captureLanguageRequest, assertLanguageRequestCurrent } from './languageService';
import { throwIfRequestCancelled } from './requestCancellation';
import { monthlyAmountOf } from './subscriptionMath';
import { sanitizeNextStep, sanitizeSubscriptionAlternatives, type SubscriptionAlternative } from './subscriptionAuditParse';
import { overdraftMonthlyCostMinor } from './overdraftCost';
import { coerceGoalPriority, compareGoalsForDisplay } from './goalPriority';
import { computeEventPace } from './goalDeadlines';
import { isDatedGoal } from './goalEvents';
import { reserveLineForGoal } from './goalReserve';
import { getAtlasPersonalityContext, type AtlasPersonality } from './financialPersonality';
import type { CategorySpendingHistory } from './categorySpendingHistory';
import { normalizeNearbyPlacesData, type NearbyPlacesData } from './nearbyTypes';
import type { MerchantAverage } from './merchantAverages';
import type { RoastLevel } from './roastMode';
import { memoryPayloadFields, parseMemoryEnvelope, type MemoryEnvelope, type MemoryTurnOptions } from './atlasMemoryParse';
import type { ShoppingListSnapshot } from './shoppingAtlasContext';
import { isAtlasRequestId, isAtlasRequestIdRejected, newAtlasRequestId } from './atlasRequest';
import { parseSolonVerdict, type SolonVerdictSignal } from './solon/verdictSignal';
import { parseSolonSwearing } from './solonSwearing';
import {
    parseActionProposal,
    sanitizeReplyText,
    type ActionProposal,
} from './api/geminiWrapper';
import {
    normalizeUserFacingError,
    parseProxyErrorFields,
    resolveProxyErrorSentinel,
    USER_FACING_MESSAGES,
} from './userFacingError';
import type { AuditFactsV1, AuditWireTransaction } from './auditFacts';
import { weeklyPayload, type WeeklyAiFigures } from './weeklySafeToSpend';
import {
    buildVerifiedPurchaseVerdict,
    calculateHypotheticalProjection,
    extractHypotheticalAmount,
    isHypotheticalSpendQuestion,
} from './simulationProjection';
import type { GroupPlanFacts } from '../supabase/functions/_shared/groupPlanReply';

// ── Proxy helper ─────────────────────────────────────────────────────────────

// Envelope parsing/sanitising lives in ONE place: lib/api/geminiWrapper.ts.
// `sanitizeReplyText` there is the call-site variant (scrub + 4000-char bound +
// friendly fallback); `scrubAtlasReply` is the render-site clamp. This module
// used to carry a byte-for-byte duplicate that drifted from the wrapper's
// bug-191 fixes — never re-fork it.

function mapProxyHttpError(
    status: number,
    serverMsg: string,
    reason: string,
    fallbackMsg: string,
    extra?: { stale?: boolean },
): never {
    // ai_insights: a free account that already spent its ONE free Strategic
    // Audit gets 402 { error: 'free_audit_used' }. It is a 402 like any other
    // Pro gate, but the screen must tell the two apart (the try is gone for
    // good), so it gets its own sentinel instead of PRO_REQUIRED.
    if (status === 402 && serverMsg === 'free_audit_used') throw new Error('FREE_AUDIT_USED');
    // Another request is still writing this account's one free audit (a lost
    // response, or a double tap): "still working, try again shortly", not a failure.
    if (status === 409 && serverMsg === 'free_audit_in_progress') throw new Error('FREE_AUDIT_IN_PROGRESS');
    // replay_free_audit found a reservation that never finished (the request
    // died after the try was spent). `stale` = abandoned, so a use_free_audit
    // call will resume it; fresh = another request is still writing it.
    if (status === 409 && serverMsg === 'free_audit_pending') {
        throw new Error(extra?.stale === true ? 'FREE_AUDIT_PENDING_STALE' : 'FREE_AUDIT_PENDING');
    }
    // The free audit was refused BEFORE anything was spent (too many attempts at it in a
    // day): the try is intact. Its own sentinel, never the generic RATE_LIMIT, so the
    // screen can say "try again later" without marking the audit spent.
    if (status === 429 && serverMsg === 'free_audit_rate_limited') throw new Error('FREE_AUDIT_RATE_LIMITED');
    // The audit was written but could not be stored (twice): the server handed the
    // try back, saved nothing and marked nothing spent: a plain "try again".
    if (status === 503 && serverMsg === 'free_audit_not_saved') throw new Error('FREE_AUDIT_NOT_SAVED');
    // The free audit came back with nothing usable from the model: the server
    // handed the try back and saved nothing, so this is a plain "try again".
    if (status === 502 && serverMsg === 'audit_generation_failed') throw new Error('AUDIT_GENERATION_FAILED');
    const sentinel = resolveProxyErrorSentinel(status, serverMsg, reason);
    if (sentinel) {
        if (sentinel === 'SERVICE_UNAVAILABLE' && __DEV__) {
            console.warn('[gemini-proxy] SERVICE_UNAVAILABLE', { status, serverMsg, reason });
        }
        throw new Error(sentinel);
    }
    // Avoid leaking infra machine strings when status/body didn't map cleanly.
    if (status === 503 || /quota_check_unavailable|rate_limit_unavailable|unable to verify/i.test(
        `${serverMsg} ${reason} ${fallbackMsg}`,
    )) {
        if (__DEV__) {
            console.warn('[gemini-proxy] SERVICE_UNAVAILABLE (fallback)', {
                status,
                serverMsg,
                reason,
            });
        }
        throw new Error('SERVICE_UNAVAILABLE');
    }
    // Keep the status: the chat mapper below tells a server-side failure (the
    // proxy's generic 500, an upstream 502) from a connection problem by it.
    throw Object.assign(new Error(serverMsg || fallbackMsg), { status });
}

/**
 * Full-fidelity version of invokeGeminiProxy — returns the whole parsed
 * response body (not just `result`) so callers that need sibling fields
 * (e.g. atlas_chat's `places_data`) can read them without a second round
 * trip. Contains ALL of invokeGeminiProxy's error-mapping logic; kept as the
 * single source of truth so the two never drift. invokeGeminiProxy below is
 * a thin wrapper over this that stays byte-identical to its old behavior.
 */
export async function invokeGeminiProxyRaw(action: string, payload: object, signal?: AbortSignal): Promise<{ result: string; data: any }> {
    throwIfRequestCancelled(signal);
    const languageRequest = await captureLanguageRequest();
    throwIfRequestCancelled(signal);
    const { data, error } = await invokeAuthedFunction('gemini-proxy', {
        body: { action, payload: { ...payload, language: languageRequest.code } },
        ...(signal ? { signal } : {}),
    });
    throwIfRequestCancelled(signal);
    assertLanguageRequestCurrent(languageRequest);
    if (error) {
        if (error instanceof FunctionsHttpError) {
            const res = error.context as Response;
            const status = res?.status ?? 0;
            let serverMsg = '';
            let reason = '';
            let stale = false;
            try {
                const body = await res.clone().json();
                const fields = parseProxyErrorFields(body);
                serverMsg = fields.error;
                reason = fields.reason;
                stale = (body as { stale?: unknown } | null)?.stale === true;
            } catch {
                /* response may not be JSON */
            }
            mapProxyHttpError(status, serverMsg, reason, error.message, { stale });
        }
        const status = (error as { context?: { status?: number }; status?: number })?.context?.status
            ?? (error as { status?: number })?.status;
        const msg = error.message ?? '';
        const sentinel = resolveProxyErrorSentinel(status ?? 0, msg, '');
        if (sentinel) throw new Error(sentinel);
        if (status === 503 || /quota_check_unavailable|rate_limit_unavailable|unable to verify/i.test(msg)) {
            throw new Error('SERVICE_UNAVAILABLE');
        }
        throw error;
    }
    if (data?.error) {
        const fields = parseProxyErrorFields(data);
        const sentinel = resolveProxyErrorSentinel(0, fields.error, fields.reason);
        if (sentinel) throw new Error(sentinel);
        throw new Error(fields.error || String(data.error));
    }
    return { result: data?.result ?? '', data };
}

export async function invokeGeminiProxy(action: string, payload: object): Promise<string> {
    const { result } = await invokeGeminiProxyRaw(action, payload);
    return result;
}

// ── Simple Chat (used by AIWhisper) ──────────────────────────────────────────

export type AssistantPersona = 'atlas' | 'solon' | 'simulator';

// The exact user-facing strings mapGeminiClientError can return. Kept as named
// constants so the exported membership check below can never drift from the
// mapper — getFinancialAdvice never throws, it returns one of these instead.
const CLIENT_ERROR_TEXT = {
    rateLimit: "I've hit a temporary limit. Give me a minute, then try again.",
    auth: 'Session expired — please sign out and sign back in.',
    serverConfig: 'AI service is not configured on the server. Please contact support.',
    unavailable: "I'm temporarily unavailable. Please try again in a moment.",
    network: "I'm having trouble connecting right now. Please check your internet or try again later.",
} as const;

export const GEMINI_CLIENT_ERROR_TEXTS: ReadonlySet<string> = new Set(Object.values(CLIENT_ERROR_TEXT));

/**
 * True when `text` is one of the friendly error strings getFinancialAdvice (via
 * mapGeminiClientError) returns instead of throwing. Callers that cache model
 * replies (AIWhisper) MUST check this so an error never gets cached as content.
 */
export function isGeminiClientErrorText(text: string): boolean {
    return GEMINI_CLIENT_ERROR_TEXTS.has(text);
}

/**
 * Error sentinels that are EXPECTED product states, not defects: a user hit
 * their daily cap, a free user asked for a Pro feature, the phone lost signal.
 * Reporting these would bury the real failures in noise, so they are never
 * sent to Sentry.
 */
const NON_REPORTABLE_AI_ERRORS: ReadonlySet<string> = new Set([
    'RATE_LIMIT',
    'PRO_REQUIRED',
    'ATLAS_QUOTA',
    'NETWORK',
    'FREE_AUDIT_USED',
    'FREE_AUDIT_RATE_LIMITED',
]);

function isNonReportableAiError(msg: string): boolean {
    if (NON_REPORTABLE_AI_ERRORS.has(msg)) return true;
    // 429 is the raw-status form of RATE_LIMIT; the network branch below
    // mirrors the message sniffing the error mappers already do.
    if (msg.includes('429')) return true;
    return /network|fetch|Network/.test(msg);
}

/**
 * Report a genuine AI failure (SERVER_CONFIG / SERVICE_UNAVAILABLE / AUTH_ERROR /
 * timeout / anything unrecognised) to Sentry before the caller swaps it for a
 * friendly sentence. Without this, every AI outage is invisible in telemetry —
 * the user just sees "I'm temporarily unavailable" and we never hear about it.
 *
 * Best-effort and never throws: telemetry must not be able to break a reply.
 */
function reportAiError(
    error: unknown,
    ctx: { action: string; persona?: string },
): void {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (isNonReportableAiError(msg)) return;
    try {
        Sentry.captureException(error instanceof Error ? error : new Error(msg || 'UNKNOWN_AI_ERROR'), {
            tags: {
                ai_action: ctx.action,
                ...(ctx.persona ? { ai_persona: ctx.persona } : {}),
                // The closed code (lib/analyticsPolicy errorCode): tags are not
                // scrubbed by beforeSend, so the raw message never goes here.
                ai_error_code: errorCode(error).error_code,
            },
        });
    } catch {
        /* telemetry is never allowed to break a reply */
    }
}

function mapGeminiClientError(error: unknown, personaLabel = 'Atlas'): string {
    const msg = error instanceof Error ? error.message : '';
    if (__DEV__) console.log(`[${personaLabel}] Error: ${msg}`);
    // Telemetry first: everything below returns a friendly sentence, which is
    // exactly what makes these failures invisible without this call.
    reportAiError(error, { action: 'chat', persona: personaLabel });
    if (msg === 'RATE_LIMIT' || msg.includes('429')) {
        return CLIENT_ERROR_TEXT.rateLimit;
    }
    if (msg === 'AUTH_ERROR') {
        return CLIENT_ERROR_TEXT.auth;
    }
    if (msg === 'SERVER_CONFIG') {
        return CLIENT_ERROR_TEXT.serverConfig;
    }
    if (msg === 'SERVICE_UNAVAILABLE') {
        return CLIENT_ERROR_TEXT.unavailable;
    }
    // A 5xx that matched no contract is the service failing, not the person's
    // connection — "check your internet" sent them to fix the wrong thing.
    const status = (error as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 500) {
        return CLIENT_ERROR_TEXT.unavailable;
    }
    return CLIENT_ERROR_TEXT.network;
}

export const getFinancialAdvice = async (
    history: any[],
    userContext: string,
    userMessage: string,
    // The AI Whisper passes WHISPER_CLIENT_CAPS (it can read the v2 JSON reply).
    // Other callers (the payday line) send none and keep getting plain text.
    opts?: { clientCaps?: readonly string[] },
) => {
    try {
        return await invokeGeminiProxy('chat', {
            history,
            userContext,
            userMessage,
            ...(opts?.clientCaps?.length
                ? { client_caps: [...opts.clientCaps], client_build: currentClientBuild() }
                : {}),
        });
    } catch (error: unknown) {
        return mapGeminiClientError(error, 'Atlas');
    }
};

// ── Capabilities (client-contract.md §CAPABILITY GATING) ─────────────────────
//
// payload.client_caps tells the server what this build can render, so it only
// sends shapes the build understands. Old servers ignore the field. Never
// change what a name means: a changed shape gets a new name.

/** Sent on every atlas_chat TEXT turn (Atlas and Solon). Voice turns send none. */
const ATLAS_MEMORY_CAP = 'memory.v1';
/** Atlas memory V2 (2026-10-10): this build renders intentions, patterns and non-paid outcomes. Filtered exactly like memory.v1. */
const ATLAS_MEMORY_V2_CAP = 'memory.v2';
/** Solon text reads the user's saved memories; the server never writes on a Solon turn. */
export const SOLON_MEMORY_READ_CAP = 'memory.solon_read.v1';
/**
 * Solon text chat renders action cards and keeps an unconfirmed one across a
 * reopen (the proposal is saved with the message). Builds without it get no
 * Solon cards even though they send the Atlas proposal caps (review, 29 Oct).
 */
export const SOLON_PROPOSALS_CAP = 'proposal.solon.v1';
export const ATLAS_CLIENT_CAPS: readonly string[] = [
    'envelope.v1',
    'type.chat', 'type.simulation', 'type.cascade', 'type.affordability', 'type.complaint',
    'places.v1', 'verdict.v1',
    'proposal.log_transaction', 'proposal.create_pot', 'proposal.contribute_to_goal',
    'proposal.update_budget', 'proposal.create_goal', 'proposal.shopping_list',
    'proposal.log_transactions',
    'proposal.delete_transaction', 'proposal.edit_transaction',
    'proposal.set_category_budget',
    // Safe-to-spend plans (2026-10-01): the card writes through lib/spendPlanStore.
    'proposal.plan_day',
    // Atlas memory V1 (2026-10-08): a one-off planned bill, and the memory block
    // on the envelope. memory.v1 is only ever SENT on an Atlas text turn (see
    // clientCapsFor): never Solon, a voice call or a roast.
    'proposal.add_planned_bill',
    ATLAS_MEMORY_CAP,
    ATLAS_MEMORY_V2_CAP,
    'affordability_result.v1',
];

/**
 * The caps one turn declares. Everything but the memory caps rides on every text
 * turn; memory.v1 and memory.v2 are dropped for Solon and for a roast (voice
 * declares no caps at all), so a turn that must never read or write memory never
 * says it can.
 */
export function clientCapsFor(turn: { persona: AssistantPersona; roastMode?: boolean }): string[] {
    const memoryEligible = turn.persona === 'atlas' && turn.roastMode !== true;
    const caps = ATLAS_CLIENT_CAPS.filter((cap) => (cap !== ATLAS_MEMORY_CAP && cap !== ATLAS_MEMORY_V2_CAP) || memoryEligible);
    // Solon text READS saved memories (never writes them): owner decision, 28 Oct 2026.
    // Solon cards are declared on every Solon text turn; the server withholds them on Roast me.
    return turn.persona === 'solon' && turn.roastMode !== true ? [...caps, SOLON_MEMORY_READ_CAP, SOLON_PROPOSALS_CAP] : caps;
}

/** Sent by the AI Whisper on `chat`: it reads a {text, action} JSON reply. */
export const WHISPER_CLIENT_CAPS: readonly string[] = ['whisper.v2'];

export interface ClientBuild {
    app_version: string | null;
    build: string | null;
    platform: string;
}

/**
 * Which binary is asking, for server telemetry only (the server never gates
 * on it). expo-application is required lazily so a test or a runtime without
 * the native module still gets a payload instead of a crash.
 */
export function currentClientBuild(): ClientBuild {
    let appVersion: string | null = null;
    let build: string | null = null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as {
            nativeApplicationVersion?: string | null;
            nativeBuildVersion?: string | null;
        };
        appVersion = Application.nativeApplicationVersion?.trim() || null;
        build = Application.nativeBuildVersion?.trim() || null;
    } catch {
        /* native module unavailable — telemetry only, send what we have */
    }
    let platform = 'unknown';
    try {
        platform = Platform.OS;
    } catch {
        /* mocked react-native without Platform */
    }
    return { app_version: appVersion, build, platform };
}

export { buildGroupChatTranscript } from './groupChatTranscript';

export interface GroupChatReply {
    text: string;
    /**
     * Venue card payload — present ONLY when the nearby tool actually ran this
     * turn (member shared location, caller is Pro, the group asked about food).
     * Rendered verbatim by PlacesCard; the model's prose never carries prices.
     */
    places_data: NearbyPlacesData | null;
    /**
     * Set when the server withheld a reply that broke the shared-plan contract
     * (supabase/functions/_shared/groupPlanReply.ts). The caller then posts the
     * app's own deterministic plan summary instead.
     */
    plan_guard: string | null;
}

/** Atlas / Solon reply inside a shared goal group chat. Uses a single-shot prompt — no Gemini chat history. */
export const getGroupChatAdvice = async (
    persona: AssistantPersona,
    userContext: string,
    userMessage: string,
    transcript: string,
    opts?: {
        /**
         * Device coords of the member who has the location pin on. Sent only
         * when they're Pro and the toggle is live; the server re-checks
         * entitlement before spending a Places call.
         */
        nearby?: { lat: number; lng: number } | null;
        nearbyEnabled?: boolean;
        /** Chat member count — the default party size for a group venue search. */
        memberCount?: number | null;
        /** The asker's display currency symbol, used only for prompt examples. */
        currencySymbol?: string | null;
        /**
         * The asker's ISO 4217 code. Distinct from the symbol: a destination
         * venue search ("£15 each in Paris") needs a real currency to convert
         * FROM. Old servers ignore it, so sending it is always safe.
         */
        currencyCode?: string | null;
        /**
         * The ASKER's stored halal-only preference (profiles.dietary_halal).
         * The server prefixes "halal" onto the venue search itself — see
         * lib/halalPreference.ts. Old servers ignore it; safe to always send.
         */
        halalOnly?: boolean;
        /**
         * Figures and dates the persisted shared plan allows (lib/sharedGoalPlan/aiFacts).
         * Turns on the server's SHARED PLAN RULES and reply check. Old servers ignore it.
         */
        planFacts?: GroupPlanFacts | null;
    },
): Promise<GroupChatReply> => {
    try {
        // nearby_supported is sent on every turn so the server knows this client
        // CAN render a venue card; coords ride along only when shared.
        const { result, data } = await invokeGeminiProxyRaw('group_chat', {
            persona,
            userContext,
            userMessage,
            transcript,
            nearby_supported: true,
            nearby_enabled: opts?.nearbyEnabled === true,
            ...(opts?.nearby ? { nearby: opts.nearby } : {}),
            ...(opts?.memberCount ? { member_count: opts.memberCount } : {}),
            ...(opts?.currencySymbol ? { currency_symbol: opts.currencySymbol } : {}),
            ...(opts?.currencyCode ? { currency_code: opts.currencyCode } : {}),
            ...(opts?.halalOnly === true ? { halal_only: true } : {}),
            ...(opts?.planFacts ? { shared_plan_facts: opts.planFacts } : {}),
        });
        return {
            text: sanitizeReplyText(result),
            places_data: normalizeNearbyPlacesData(data?.places_data),
            plan_guard: typeof data?.plan_guard === 'string' ? data.plan_guard : null,
        };
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : '';
        // Fallback until gemini-proxy is redeployed with group_chat action.
        if (msg.includes('Unknown action')) {
            const ctx = transcript.trim()
                ? `${userContext}\n\nRECENT GROUP CHAT (oldest first):\n${transcript.trim()}`
                : userContext;
            const fallback = await getFinancialAdvice([], ctx, userMessage);
            return { text: sanitizeReplyText(fallback), places_data: null, plan_guard: null };
        }
        throw error;
    }
};

// ── Monthly Audit (slides JSON) ─────────────────────────────────────────────

export const generateMonthlyAudit = async (
    categorySpending: Record<string, number>,
    weeklySurplus: number,
    goals: any[],
    currencyCode: CurrencyCode,
    calendarEvents: any[] = [],
    monthlyIncome: number = 0,
    totalSpent: number = 0,
) => {
    const currencySymbol = SUPPORTED_CURRENCIES[currencyCode]?.symbol ?? '£';
    try {
        const raw = await invokeGeminiProxy('monthly_audit', {
            categorySpending,
            weeklySurplus,
            goals,
            currencyCode,
            currencySymbol,
            calendarEvents,
            monthlyIncome,
            totalSpent,
        });
        return raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Audit Error: ${error.message}`);
        const msg = error.message ?? '';
        if (msg === 'RATE_LIMIT' || msg.includes('429')) {
            return "Stash AI is currently overloaded. Please try again in a minute.";
        }
        if (msg === 'PRO_REQUIRED') return "Monthly audit requires a Pro subscription.";
        if (msg === 'AUTH_ERROR') return "Session expired — please sign out and sign back in.";
        if (msg === 'SERVER_CONFIG') return "AI service is not configured on the server.";
        return "Unable to generate audit at this time.";
    }
};

// ── Monthly Report ──────────────────────────────────────────────────────────

export const generateMonthlyReport = async (transactions: any[], calendarEvents: any[], currencySymbol: string) => {
    try {
        return await invokeGeminiProxy('monthly_report', { transactions, calendarEvents, currencySymbol });
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Report Error: ${error.message}`);
        const msg = error.message ?? '';
        if (msg === 'RATE_LIMIT' || msg.includes('429')) return "Audit limit reached. Please check back later.";
        if (msg === 'PRO_REQUIRED') return "Monthly report requires a Pro subscription.";
        if (msg === 'AUTH_ERROR') return "Session expired — please sign out and sign back in.";
        if (msg === 'SERVER_CONFIG') return "AI service is not configured on the server.";
        return "Unable to generate monthly report.";
    }
};

// ── Transaction Categorization (merchant strings → canonical category) ──────

const VALID_AI_CATEGORIES = new Set([
    'Food','Transport','Housing','Bills','Shopping','Entertainment','Health','Subscriptions','Savings','Other',
]);

/**
 * Asks Gemini to classify a batch of merchant strings into the canonical
 * spending categories. Returns a { merchant: category } map for any merchant
 * Gemini could classify; merchants not in the response (or with invalid
 * categories) are simply omitted so the caller can keep its existing emoji
 * fallback. Cheap to fail open — the rule-based path stays the default.
 */
export const categorizeMerchantsWithAI = async (
    merchants: string[],
): Promise<Record<string, string>> => {
    try {
        const unique = Array.from(new Set(merchants.filter(m => typeof m === 'string' && m.trim().length > 0)));
        if (unique.length === 0) return {};

        const raw = await invokeGeminiProxy('categorize_transactions', { merchants: unique });
        const jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const arr = JSON.parse(jsonStr) as { merchant?: string; category?: string }[];
        if (!Array.isArray(arr)) return {};

        const out: Record<string, string> = {};
        for (const row of arr) {
            const m = typeof row?.merchant === 'string' ? row.merchant : null;
            const c = typeof row?.category === 'string' ? row.category : null;
            if (!m || !c) continue;
            if (!VALID_AI_CATEGORIES.has(c)) continue;
            out[m] = c;
        }
        return out;
    } catch (error: any) {
        if (__DEV__) console.log(`[categorize] Error: ${error?.message ?? error}`);
        return {};
    }
};

// ── Strategic Audit (scored audit + insight cards) ──────────────────────────

export type InsightSeverity = 'good' | 'watch' | 'risk';

export interface AIInsight {
    id: string;
    icon: string;
    title: string;
    summary: string;
    /** New strategic-audit fields — optional so legacy cached payloads still render. */
    severity?: InsightSeverity;
    /** Headline figure for the card (e.g. "£420", "12%", "8 subs"). */
    metric?: string | null;
    /** One concrete next step. */
    action?: string | null;
}

export interface AIAudit {
    /** 0–100 financial-health score for the period, or null when unavailable. */
    score: number | null;
    /** Word grade (Excellent…At Risk) or null. */
    grade: string | null;
    /** One-line verdict. */
    headline: string | null;
    insights: AIInsight[];
}

const SEVERITY_SET = new Set<InsightSeverity>(['good', 'watch', 'risk']);

function coerceInsight(raw: any, idx: number): AIInsight | null {
    if (!raw || typeof raw !== 'object') return null;
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    const summary = typeof raw.summary === 'string' ? raw.summary.trim() : '';
    if (!title && !summary) return null;
    const severity: InsightSeverity | undefined = SEVERITY_SET.has(raw.severity) ? raw.severity : undefined;
    return {
        id: typeof raw.id === 'string' && raw.id ? raw.id : `insight_${idx}`,
        icon: typeof raw.icon === 'string' && raw.icon ? raw.icon : '\u{1f4ca}',
        title: title || 'Insight',
        summary,
        severity,
        metric: typeof raw.metric === 'string' && raw.metric.trim() ? raw.metric.trim() : null,
        action: typeof raw.action === 'string' && raw.action.trim() ? raw.action.trim() : null,
    };
}

/** The wire is a bare `score`; the app's own deterministic score always wins over it. */
export type AuditFailureKind = 'pro_required' | 'free_audit_used' | 'in_progress' | 'not_saved' | 'rate_limited' | 'failed';

export type AuditResult =
    | {
        ok: true;
        audit: AIAudit;
        /** ISO time a REPLAYED free audit was originally written (server: free_audit_saved_at).
         *  Absent for a fresh audit (it is written now) and for an older server. */
        savedAt?: string;
    }
    | {
        ok: false;
        error: AuditFailureKind;
        /** Safe to show: never a raw server slug. Translate at render. */
        message: string;
    };

export interface GenerateAuditInput {
    /** Everything the words are about, computed in code (lib/auditFacts.ts). */
    facts: AuditFactsV1;
    /**
     * Countable, home-currency, local-dated rows: kept for the server that is
     * still deployed without the facts prompt. Never raw rows.
     */
    transactions: AuditWireTransaction[];
    /** Liquid cash (deriveLiquidCash), not the manual wallet. */
    currentBalance: number;
    currencyCode: CurrencyCode;
    /** A free account spending its one lifetime audit. Omitted for Pro. */
    useFreeAudit?: boolean;
}

/** The audit call may take a while server-side (one model call); past this it is an error, not "thinking". */
const AUDIT_REQUEST_TIMEOUT_MS = 75_000;

/**
 * The original write time the server returns with a replayed free audit
 * (free_audit_saved_at), as a normalised ISO string; undefined when absent or
 * not a date. A time in the future (device clock behind the server) is clamped
 * to now, so "Your free audit from <date>" can never show tomorrow.
 */
function replayedSavedAt(body: unknown): string | undefined {
    const v = (body as { free_audit_saved_at?: unknown } | null)?.free_audit_saved_at;
    if (typeof v !== 'string') return undefined;
    const ms = Date.parse(v);
    if (!Number.isFinite(ms)) return undefined;
    return new Date(Math.min(ms, Date.now())).toISOString();
}

function withAuditTimeout<T>(promise: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), AUDIT_REQUEST_TIMEOUT_MS);
    });
    return Promise.race([promise, timeout]).finally(() => {
        if (timer) clearTimeout(timer);
    });
}

/**
 * The words of an audit from the server's reply string: tolerates the object
 * shape ({score, grade, headline, insights}) AND a bare insight array. Throws
 * BAD_AUDIT_REPLY when there is no usable insight, so a broken reply is never
 * cached or shown as an audit.
 */
function parseAuditWords(raw: string): { headline: string | null; insights: AIInsight[] } {
    let parsed: any;
    let insights: AIInsight[];
    try {
        const jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        parsed = JSON.parse(jsonStr);
        const rawInsights: any[] = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.insights)
                ? parsed.insights
                : [];
        insights = rawInsights
            .map((r, i) => coerceInsight(r, i + 1))
            .filter((x): x is AIInsight => x !== null);
    } catch {
        throw new Error('BAD_AUDIT_REPLY');
    }
    if (insights.length === 0) throw new Error('BAD_AUDIT_REPLY');
    const headline = !Array.isArray(parsed) && typeof parsed?.headline === 'string' && parsed.headline.trim()
        ? parsed.headline.trim()
        : null;
    return { headline, insights };
}

/**
 * What an audit failure says. The audit's server slugs ('invalid_audit_facts', a
 * 500's 'Internal server error') read as "already human" to the shared normaliser,
 * which would put them on screen; anything it can only call generic gets the
 * generic string instead. A known kind (offline, unavailable, rate limit) keeps its own copy.
 */
function auditErrorMessage(error: unknown): string {
    const n = normalizeUserFacingError(error);
    return n.kind === 'generic' ? USER_FACING_MESSAGES.generic : n.message;
}

/**
 * Strategic audit words for the audit screen. Tolerates the object shape
 * ({score, grade, headline, insights}) AND a bare insight array.
 *
 * The score and grade in the result are ALWAYS the facts' own (computed in
 * code), whatever the server returned: the currently deployed server still
 * invents a score with the model, and the new one echoes the client's. Failures
 * come back as `{ ok: false }` with a user-safe message. They are never a fake
 * insight card, so nothing caches or displays an error as if it were an audit.
 */
export const generateAIInsights = async (input: GenerateAuditInput): Promise<AuditResult> => {
    const { facts } = input;
    try {
        const { result: raw, data: body } = await withAuditTimeout(invokeGeminiProxyRaw('ai_insights', {
            transactions: input.transactions,
            currentBalance: input.currentBalance,
            currencyCode: input.currencyCode,
            facts,
            ...(input.useFreeAudit ? { use_free_audit: true } : {}),
        }));
        const words = parseAuditWords(raw);
        // A replay (the one free audit, already written) carries when it was written.
        const savedAt = body?.free_audit_replayed === true ? replayedSavedAt(body) : undefined;

        return {
            ok: true,
            audit: { score: facts.score.total, grade: facts.score.grade, headline: words.headline, insights: words.insights },
            ...(savedAt ? { savedAt } : {}),
        };
    } catch (error: any) {
        const msg = error?.message ?? '';
        if (msg === 'PRO_REQUIRED' || msg === 'FREE_AUDIT_USED') {
            // Expected product states (a free account, or its one try spent), not defects.
            if (__DEV__) console.log(`[Atlas] Strategic audit refused: ${msg}`);
            return {
                ok: false,
                error: msg === 'FREE_AUDIT_USED' ? 'free_audit_used' : 'pro_required',
                message: normalizeUserFacingError(new Error('PRO_REQUIRED')).message,
            };
        }
        if (msg === 'FREE_AUDIT_IN_PROGRESS') {
            // Expected, transient: the audit is being written. Nothing spent, nothing saved.
            if (__DEV__) console.log('[Atlas] Strategic audit still being written');
            // Source string: audit.tsx renders (and constants/i18n/auditStrings.ts translates) it.
            return { ok: false, error: 'in_progress', message: 'Your audit is still being written. Try again in a moment.' };
        }
        if (msg === 'FREE_AUDIT_RATE_LIMITED') {
            // Refused before anything was spent: the try is intact and must NOT be marked spent.
            // Source string: audit.tsx renders (and constants/i18n/auditStrings.ts translates) it.
            if (__DEV__) console.log('[Atlas] Strategic audit rate limited');
            return { ok: false, error: 'rate_limited', message: 'Too many attempts. Try again later.' };
        }
        if (msg === 'FREE_AUDIT_NOT_SAVED') {
            // The audit was written but never stored, so the server handed the try back
            // and saved nothing. Nothing spent, nothing saved: "Try again". A real
            // failure worth seeing in Sentry (the store failed twice), so it IS reported.
            reportAiError(error, { action: 'ai_insights' });
            return { ok: false, error: 'not_saved', message: "We couldn't save your audit. Try again." };
        }
        if (__DEV__) console.error('[Atlas] Failed to generate/parse strategic audit:', msg);
        reportAiError(error, { action: 'ai_insights' });
        return { ok: false, error: 'failed', message: auditErrorMessage(error) };
    }
};

/** What the server holds for this account's one free audit (replay_free_audit). */
export type StoredFreeAudit =
    /** Written and stored: the words. */
    | {
        status: 'done';
        audit: { headline: string | null; insights: AIInsight[] };
        /** ISO time the audit was originally written (server: free_audit_saved_at); absent from an older server. */
        savedAt?: string;
    }
    /** The try is spent but the audit never finished (the request died). `stale` =
     *  abandoned, so "Finish my free audit" resumes it; fresh = still being written. */
    | { status: 'pending'; stale: boolean }
    /** Nothing stored (a legacy spend, or never started): the upgrade path. */
    | { status: 'none' }
    /** Could not ask (offline, timeout, server trouble): keep a retry, do not assume "none". */
    | { status: 'error' };

/**
 * A free account's stored audit, from the server's durable copy: for the phone
 * that lost its local copy (reinstall, new device) or never received the reply
 * (the response was lost after the server finished). Read-only on the server:
 * it never spends the try and never calls the model. Reports each outcome
 * distinctly (done / pending / none / error) so the screen can offer the right
 * next step. Never throws.
 */
export const fetchStoredFreeAudit = async (): Promise<StoredFreeAudit> => {
    try {
        const { result: raw, data: body } = await withAuditTimeout(invokeGeminiProxyRaw('ai_insights', { replay_free_audit: true }));
        // Only a stored audit the server SAYS it replayed is one. Any other 200 (a server that
        // fell through to generating one, which this client would then keep for good as the
        // account's audit) is not: nothing to restore.
        if (body?.free_audit_replayed !== true) return { status: 'none' };
        const savedAt = replayedSavedAt(body);
        return { status: 'done', audit: parseAuditWords(raw), ...(savedAt ? { savedAt } : {}) };
    } catch (error: any) {
        const msg = error?.message ?? '';
        if (msg === 'FREE_AUDIT_PENDING' || msg === 'FREE_AUDIT_PENDING_STALE') {
            return { status: 'pending', stale: msg === 'FREE_AUDIT_PENDING_STALE' };
        }
        // A 404 (nothing stored, or an older server that reads a pending row as 404) and
        // a stored reply that cannot be read (retrying would never change it): the
        // upgrade path, not an endless retry.
        // A server that predates the free audit answers a replay with its plain Pro gate (402):
        // the normal state for a free account, not a failed check.
        if (msg === 'free_audit_not_found' || msg === 'BAD_AUDIT_REPLY' || msg === 'PRO_REQUIRED' || msg === 'FREE_AUDIT_USED') {
            return { status: 'none' };
        }
        return { status: 'error' };
    }
};

// ── Currency Exchange Helpers ────────────────────────────────────────────────

// Maps symbols and common words → ISO 4217 codes
const SYMBOL_TO_CODE: Record<string, string> = {
    '£': 'GBP', '$': 'USD', '€': 'EUR', '¥': 'JPY', '₦': 'NGN', '₹': 'INR', '₨': 'PKR',
    'dollar': 'USD', 'dollars': 'USD', 'usd': 'USD',
    'pound': 'GBP', 'pounds': 'GBP', 'sterling': 'GBP', 'gbp': 'GBP',
    'euro': 'EUR', 'euros': 'EUR', 'eur': 'EUR',
    'yen': 'JPY', 'jpy': 'JPY',
    'rupee': 'INR', 'rupees': 'INR', 'inr': 'INR',
    'yuan': 'CNY', 'renminbi': 'CNY', 'cny': 'CNY',
    'franc': 'CHF', 'francs': 'CHF', 'chf': 'CHF',
    'rand': 'ZAR', 'zar': 'ZAR',
    'naira': 'NGN', 'ngn': 'NGN',
    'dirham': 'AED', 'dirhams': 'AED', 'aed': 'AED',
    'riyal': 'SAR', 'riyals': 'SAR', 'sar': 'SAR',
    // No lowercase 'try' ("can I try…"); the code TRY still matches.
    'lira': 'TRY',
    'cedi': 'GHS', 'cedis': 'GHS', 'ghs': 'GHS',
    'shilling': 'KES', 'shillings': 'KES', 'kes': 'KES',
    'peso': 'MXN', 'pesos': 'MXN',
    'real': 'BRL', 'reais': 'BRL', 'brl': 'BRL',
    'ringgit': 'MYR', 'myr': 'MYR',
    'baht': 'THB', 'thb': 'THB',
    'won': 'KRW', 'krw': 'KRW',
    'pkr': 'PKR',
    'cad': 'CAD', 'aud': 'AUD', 'nzd': 'NZD', 'sgd': 'SGD', 'hkd': 'HKD',
};

// Currency words that are also everyday English ("I won", "is that real",
// "won't"). They count only with their country in front; the ISO code
// (KRW / BRL) still matches on its own.
const QUALIFIED_CURRENCY_WORDS: Record<string, RegExp> = {
    won: /\b(?:south\s+)?korean\s+won\b/,
    real: /\bbrazilian\s+real\b/,
};

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CurrencyMention { code: string; index: number }

/** Whole-word currency names in a lowercased message ("brand" is not "rand"). */
function currencyWordMentions(lower: string): CurrencyMention[] {
    const mentions: CurrencyMention[] = [];
    for (const [word, code] of Object.entries(SYMBOL_TO_CODE)) {
        if (word.length <= 2) continue;
        const pattern = QUALIFIED_CURRENCY_WORDS[word] ?? new RegExp(`\\b${escapeRegExp(word)}\\b`);
        const hit = pattern.exec(lower);
        if (hit) mentions.push({ code, index: hit.index });
    }
    return mentions;
}

// First amount in the message. Starts on a digit, so a stray comma is never an
// amount; a comma only counts as a thousands separator ("1,500"). A k suffix
// means thousands ("5k naira").
const AMOUNT_PATTERN = /(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?k\b)?/i;

// Three-letter ISO codes we explicitly support
const KNOWN_CODES = new Set([
    'USD','GBP','EUR','JPY','CAD','AUD','CHF','CNY','INR','PKR','NGN',
    'ZAR','BRL','MXN','SGD','HKD','NOK','SEK','DKK','NZD','AED','SAR',
    'KWD','QAR','BHD','TRY','KES','GHS','EGP','MAD','PLN','HUF','CZK',
    'RON','THB','IDR','MYR','PHP','VND','TWD','ILS','CLP','COP','PEN',
]);

/**
 * Detects whether a message is asking about currency exchange: exchange intent
 * AND two different currencies named. Returns { from, to, amount } or null.
 * A message naming one currency is never a rate question here, so "what's my
 * savings rate?" or "how much is this £40 jacket?" never fetch an FX rate.
 * Exported for tests.
 */
export function detectCurrencyQuery(msg: string): { from: string; to: string; amount: number } | null {
    // Must contain exchange/convert intent
    const hasIntent = /(exchange|convert|how much is|worth in|equal|equivalent|in [a-z]+\?|to [a-z]+\?|what.{0,15}rate|what.{0,15}worth|how many|change .{0,20}to|swap .{0,20}to)/i.test(msg);
    if (!hasIntent) return null;

    const mentions: CurrencyMention[] = [];

    // ISO code tokens
    for (const m of msg.matchAll(/\b([A-Z]{3})\b/g)) {
        if (KNOWN_CODES.has(m[1])) mentions.push({ code: m[1], index: m.index ?? 0 });
    }

    // Symbol tokens
    for (const [sym, code] of Object.entries(SYMBOL_TO_CODE)) {
        const at = sym.length <= 2 ? msg.indexOf(sym) : -1;
        if (at !== -1) mentions.push({ code, index: at });
    }

    // Word currencies (e.g. "dollars to euros")
    mentions.push(...currencyWordMentions(msg.toLowerCase()));

    // One entry per currency at its first mention, in message order.
    const firstMention = new Map<string, number>();
    for (const { code, index } of mentions) {
        const seen = firstMention.get(code);
        if (seen === undefined || index < seen) firstMention.set(code, index);
    }
    const ordered = [...firstMention.entries()]
        .map(([code, index]) => ({ code, index }))
        .sort((a, b) => a.index - b.index);
    if (ordered.length < 2) return null;

    const amtMatch = AMOUNT_PATTERN.exec(msg);
    let amount = 1;
    // "from" is the currency the amount is written in: the mention nearest the
    // amount ("how many naira is £20" converts FROM pounds). No amount → the
    // first mention.
    let from = ordered[0];
    if (amtMatch) {
        amount = parseFloat(`${amtMatch[1].replace(/,/g, '')}${amtMatch[2] ?? ''}`);
        if (amtMatch[3]) amount *= 1000;
        const at = amtMatch.index;
        from = ordered.reduce((best, m) => (Math.abs(m.index - at) < Math.abs(best.index - at) ? m : best));
    }
    const to = ordered.find(m => m.code !== from.code)!;

    return { from: from.code, to: to.code, amount: isNaN(amount) || amount <= 0 ? 1 : amount };
}

/**
 * Fetches a live exchange rate via the gemini-proxy edge function.
 * Returns a formatted string to inject into Atlas context, or null on failure.
 */
async function fetchLiveExchangeRate(
    from: string, to: string, amount: number, signal?: AbortSignal,
): Promise<string | null> {
    try {
        const { data, error } = await invokeAuthedFunction('gemini-proxy', {
            body: { action: 'fetch_exchange_rate', payload: { from, to, amount } },
            ...(signal ? { signal } : {}),
        });
        // A stopped wait is not a failed lookup: surface it instead of
        // reporting the rate as missing.
        throwIfRequestCancelled(signal);
        if (error || data?.error) return null;
        const r = JSON.parse(data.result as string);
        return `LIVE_EXCHANGE_RATE: ${r.amount} ${r.from} = ${r.converted} ${r.to} (rate: 1 ${r.from} = ${r.rate} ${r.to}, as of ${r.date})`;
    } catch (error) {
        if ((error as { name?: string } | null)?.name === 'AbortError') throw error;
        return null;
    }
}

// ── Atlas Unified Chat (structured JSON response) ───────────────────────────

export interface CascadeStep {
    envelope: 'income' | 'bills' | 'subscriptions' | 'goals' | 'pots' | 'savings' | 'safe-to-spend';
    label: string;
    amount: number;
    delta?: number;
}

export interface CascadeData {
    total_income: number;
    steps: CascadeStep[];
    remaining: number;
    scenario_label?: string;
    is_sustainable: boolean;
}

export type AtlasErrorCode =
    | 'RATE_LIMIT'
    | 'PRO_REQUIRED'
    | 'AUTH_ERROR'
    | 'SERVER_CONFIG'
    | 'SERVICE_UNAVAILABLE'
    | 'NETWORK'
    | 'UNKNOWN';

export interface AtlasErrorReply {
    kind: 'error';
    code: AtlasErrorCode;
    text: string;
}

export type AtlasReply = AtlasResponse | AtlasErrorReply;

export function isAtlasErrorReply(reply: AtlasReply): reply is AtlasErrorReply {
    return 'kind' in reply && reply.kind === 'error';
}

/**
 * The friendly sentence a failed chat turn renders as a bubble.
 *
 * Persona-aware: a Solon thread used to say "Can't reach Atlas right now" and
 * "You've used your 5 free Atlas messages", which reads as a bug when the
 * header says Solon. The free cap is one pool shared by both personas, so the
 * quota line says so instead of naming either. Exported (pure) so the copy can
 * be tested, and because lib/voiceTurnLogic.ts mirrors these sentences for its
 * legacy exact-match sentinel — keep BRAIN_FALLBACKS there in sync.
 */
export function buildAtlasErrorReply(msg: string, persona: AssistantPersona = 'atlas', status?: number): AtlasErrorReply {
    const who = persona === 'solon' ? 'Solon' : 'Atlas';
    if (msg === 'RATE_LIMIT' || msg.includes('429')) {
        return { kind: 'error', code: 'RATE_LIMIT', text: "I've hit a temporary limit. Give me a minute, then try again." };
    }
    if (msg === 'PRO_REQUIRED') {
        return {
            kind: 'error',
            code: 'PRO_REQUIRED',
            text: persona === 'solon'
                ? "You've used your 5 free messages for today (Atlas and Solon share them). They come back 24 hours after your first one \u2014 or upgrade to Pro for unlimited chat."
                : "You've used your 5 free Atlas messages. Your count resets 24 hours after your first message \u2014 or upgrade to Pro for unlimited chat.",
        };
    }
    if (msg === 'AUTH_ERROR') {
        return { kind: 'error', code: 'AUTH_ERROR', text: 'Your session has expired. Please sign out and sign back in.' };
    }
    if (msg === 'SERVER_CONFIG') {
        return { kind: 'error', code: 'SERVER_CONFIG', text: 'AI service is not configured on the server. Please contact support.' };
    }
    if (msg === 'SERVICE_UNAVAILABLE') {
        return { kind: 'error', code: 'SERVICE_UNAVAILABLE', text: "I'm temporarily unavailable. Please try again in a moment." };
    }
    if (/network|fetch|Network/.test(msg)) {
        return { kind: 'error', code: 'NETWORK', text: `Can't reach ${who} right now \u2014 check your connection and try again.` };
    }
    // A 5xx that matched no contract (e.g. the proxy's generic "Internal server
    // error") is the service failing, not a client defect \u2014 mirrors
    // mapGeminiClientError's fallback so atlas_chat gives the same reassurance
    // as the plain chat path instead of the generic UNKNOWN sentence.
    if (typeof status === 'number' && status >= 500) {
        return { kind: 'error', code: 'SERVICE_UNAVAILABLE', text: "I'm temporarily unavailable. Please try again in a moment." };
    }
    return { kind: 'error', code: 'UNKNOWN', text: 'Something went wrong on my end. Try asking again!' };
}

/**
 * How a voice turn's brain call failed.
 *
 * TEXT chat swaps a failure for a friendly sentence and renders it as a bubble.
 * A VOICE call cannot: speaking "I'm temporarily unavailable" as if it were an
 * answer is worse than saying nothing, and lib/voiceTurnLogic.ts previously had
 * to string-match those sentences to tell an error from a reply. So a voice
 * turn THROWS this instead — a typed failure the call loop can branch on.
 */
export type AtlasBrainErrorKind =
    | 'rate_limit'
    | 'pro_required'
    | 'auth'
    | 'server_config'
    | 'service_unavailable'
    | 'network'
    | 'timeout'
    | 'unknown';

export class AtlasBrainError extends Error {
    readonly kind: AtlasBrainErrorKind;

    constructor(kind: AtlasBrainErrorKind, message: string) {
        super(message);
        this.name = 'AtlasBrainError';
        this.kind = kind;
        // Restores the prototype chain under the ES5 target RN transpiles to,
        // so `err instanceof AtlasBrainError` holds at the call site.
        Object.setPrototypeOf(this, AtlasBrainError.prototype);
    }
}

export function isAtlasBrainError(e: unknown): e is AtlasBrainError {
    return e instanceof AtlasBrainError
        || (typeof e === 'object' && e !== null && (e as { name?: string }).name === 'AtlasBrainError');
}

/** Maps an AtlasErrorReply code onto the voice-side kind. Single source of truth. */
const BRAIN_ERROR_KIND_BY_CODE: Record<AtlasErrorCode, AtlasBrainErrorKind> = {
    RATE_LIMIT: 'rate_limit',
    PRO_REQUIRED: 'pro_required',
    AUTH_ERROR: 'auth',
    SERVER_CONFIG: 'server_config',
    SERVICE_UNAVAILABLE: 'service_unavailable',
    NETWORK: 'network',
    UNKNOWN: 'unknown',
};

export interface AtlasResponse {
    reply_language?: string;
    type: 'chat' | 'simulation' | 'cascade' | 'affordability' | 'complaint';
    text_reply: string;
    simulation_data: {
        is_affordable: boolean;
        impact_summary: string;
        impact_amount: number;
        monthly_requirement: number;
        fund_name: string;
        suggested_action: 'Create Sinking Fund' | 'Adjust Budget';
    } | null;
    cascade_data?: CascadeData | null;
    /**
     * Present when type === 'affordability'.
     * price: numeric price if the user stated one, else null (open-ended / browse).
     * item_query: short product search query (e.g. 'watch'), or null.
     * item_label: human label (e.g. 'a watch'), or null.
     */
    affordability_data?: {
        price: number | null;
        item_query: string | null;
        item_label: string | null;
    } | null;
    /**
     * Present when type === 'complaint'.
     * issue_type: one of the ComplaintIssueType values.
     * merchant: the firm being complained about, or null.
     * amount: the disputed amount, or null.
     * suggested_description: a one-sentence neutral summary of the problem, or null.
     */
    complaint_data?: {
        issue_type: string;
        merchant: string | null;
        amount: number | null;
        suggested_description: string | null;
    } | null;
    /**
     * Present only when the server actually ran a Google Places search for
     * this turn (atlas persona, Pro, nearby toggle on, coords sent). The
     * PlacesCard renders EXCLUSIVELY from this — never from text_reply.
     */
    places_data?: NearbyPlacesData | null;
    /**
     * 'spent' when this turn used the free user's one free Nearby try (a
     * sibling field of the response body, like places_data). The screen turns
     * Nearby off so the pin locks again. Null on every other turn.
     */
    nearby_free_try?: 'spent' | null;
    /**
     * A concrete money action the model is proposing (log this expense, create
     * this pot, put this into that goal). Validated by
     * lib/api/geminiWrapper.ts::parseActionProposal — null whenever the server
     * proposed nothing OR the payload was malformed. Rendered by
     * components/chat/ActionProposalCard.tsx; NOTHING executes without an
     * explicit user tap.
     */
    action_proposal?: ActionProposal | null;
    /**
     * Atlas memory block for this turn (lib/atlasMemoryParse.ts), validated.
     * Client-only metadata like action_proposal: NEVER persisted (see
     * chatHistoryContentFor). Present only on a turn that sent memory fields.
     */
    memory?: MemoryEnvelope | null;
    /** The memory_turn_ref this turn sent, so the opt-in card can save against it. */
    memory_turn_ref?: string;
    /**
     * Solon only. The machine-readable decision on a spend ("go" | "wait" |
     * "skip"), rendered as a coloured tag on the reply. null on Atlas turns and
     * on every Solon turn that isn't a verdict (missing info, general question,
     * already bought). Validated by lib/solon/verdictSignal.ts.
     */
    verdict?: SolonVerdictSignal | null;
    /**
     * The server's purchase-check verdict (DECISIONS `affordability_result`,
     * version 1), exactly as it arrived in the envelope. Opaque here: it is
     * untrusted until lib/affordabilityResult.ts parses it. null when absent.
     */
    affordability_result?: unknown;
    /**
     * Solon only: the server's word on whether this call is swearing (stored
     * Roast me + the 18+ switch or the owner's test allowlist). The call's
     * middle finger keys off it. null when the server did not say (Atlas, an
     * older server, an error reply): the caller falls back to its own reading.
     */
    solon_swearing?: boolean | null;
}

export interface AtlasFinancialContext {
    spending_review?: SpendingReview;
    spending_review_three_months?: SpendingReview;
    /**
     * True when at least one per-field lookup that builds this context failed
     * and was swallowed. The server reads this (plus the field list) and tells
     * the model to say what it cannot see rather than answer from a zero it
     * mistook for a fact. See lib/atlasContext.ts.
     */
    data_incomplete?: boolean;
    /** Names of the lookups that failed. Empty/absent when everything loaded. */
    data_incomplete_fields?: string[];
    /**
     * Resolved Pro entitlement (RevenueCat + promo profile grants) — advisory
     * only: it colours the prompt's Pro-mention phrasing, never enforcement
     * (the server gates Pro actions itself). Omit when unknown; the field is
     * then left out of contextJSON entirely so old behaviour is unchanged.
     */
    is_pro?: boolean;
    wallet_balance: number;
    monthly_income: number;
    currency_symbol: string;
    currency_code: string;
    region: string;
    /** What is LEFT today. null = unknown (loader/runway read failed): the key is
     *  then OMITTED from the model payload — never sent as a fake £0 (audit B8 #8). */
    safe_to_spend_today: number | null;
    /** The week's figure — what the home hero headlines (lib/weeklySafeToSpend.ts). Omitted
     *  (null / absent) with an active runway (a per-day hero) or when the inputs failed to
     *  load: the key is then left out of the model payload, never sent as a fake £0. */
    safe_to_spend_week?: WeeklyAiFigures | null;
    true_safe_to_spend: number;
    /** Calendar-month spend. null = unknown (the spend inputs failed to load): the key is
     *  then OMITTED from the model payload and named in data_incomplete_fields — never
     *  sent as a fake "£0.00 spent". */
    spent_this_month: number | null;
    total_locked_in_pots: number;
    upcoming_obligations_total: number;
    pots: { name: string; amount_locked: number }[];
    /**
     * false = the user opted out of reserving for targets (sts_reserve_basis), so
     * nothing is held back for any goal and no reservation pace may be quoted.
     * Omitted / true = reserve (the default).
     */
    reserve_for_targets?: boolean;
    // `priority` is the user's own high/medium/low ranking, already resolved for
    // this viewer (shared goals read their goal_member_prefs row). Atlas leads
    // with HIGH goals and must not nag about LOW ones.
    goals: { id?: string; name: string; target_amount: number; current_amount: number; target_date?: string | null; is_shared?: boolean | null; priority?: string | null; kind?: string | null; currency_code?: string | null }[];
    /**
     * goal id -> the viewer's planning facts for that goal (lib/goalCoach/atlasFacts.ts):
     * required (date arithmetic), affordable (checked against this cycle, null =
     * unknown), agreed (accepted plan), recorded (saved). Rendered as `plan_facts`;
     * the SAVING PLANS prompt rules make these the only source of saving amounts.
     */
    goal_plan_facts?: Record<string, AtlasPlanFacts>;
    /**
     * goal id -> the per-day pace the safe-to-spend ENGINE actually holds for
     * that goal (lib/goalReserve.ts goalHoldPerDayForAtlas: holdTotal / cycleDays
     * in budget mode, the legacy per-day line in stretch mode, scaled by the cap
     * and limited to what the headline really loses). 0 = nothing is held.
     * Atlas quotes days_to_goal_at_current_pace from THIS so it
     * matches the dashboard. Absent (a builder without the engine result) falls
     * back to the legacy per-day line.
     */
    goal_hold_per_day?: Record<string, number>;
    /**
     * Safe-to-spend plans (2026-10-01), derived ONCE for text and voice by
     * lib/atlasPlansContext.ts from the same engine result the hero shows. Every
     * field is optional and OMITTED when unknown, never sent as 0 / false: the
     * server reads a missing field as "not sent" and a 0 as a real zero.
     *   planned_days     the days they have planned from today on (major units).
     *   plan_room_today  the most they can plan for today, in total.
     *   usual_daily      their daily number with no plan in it.
     *   comeback         the comeback they started: day `day` of `of`, `kept` held.
     *   plans_supported  false for stretch mode / an active runway (no plan entry).
     */
    planned_days?: { date: string; label: string | null; amount: number }[];
    plan_room_today?: number | null;
    usual_daily?: number | null;
    comeback?: { day: number; of: number; kept: number; daily_amount?: number | null } | null;
    plans_supported?: boolean;
    upcoming_obligations: { name: string; total_amount: number; next_due_date: string }[];
    all_obligations: { name: string; total_amount: number; next_due_date: string; frequency: string }[];
    subscriptions?: { merchant: string; amount: number; cycle: string; currency_code?: string | null }[];
    user_name?: string;
    // The day's whole allowance before today's spending (lib/safeToSpend.ts or
    // runway dailyAllowance). safe_to_spend_today is what is LEFT today, so the
    // server needs this to count the days ahead. Omitted when unknown.
    daily_allowance?: number | null;
    // What was spent today against that allowance: the engine's DISCRETIONARY
    // todaySpending (tracked subscription charges excluded, as the allowance
    // excludes them) or the runway's everydaySpentToday. The server's own read
    // of today's spend includes bills, so the purchase check pairs THIS with
    // daily_allowance when carrying an overspent day. Omitted when unknown.
    spent_today_discretionary?: number | null;
    // Irregular-income flags so Atlas adjusts framing
    is_irregular_income?: boolean;
    has_income_estimate?: boolean;
    stretch_horizon_days?: number;
    // How money reaches the user (profiles.income_mode). `income_mode_note` is a
    // ready-made instruction line — null for salaried users, so the prompt is unchanged.
    income_mode?: string;
    income_mode_note?: string | null;
    // Active lump-sum runway ("day 6/11 of making £120 last"). A ready-made
    // instruction line, null when the user has no runway — so the prompt is
    // byte-identical for everyone who isn't running one.
    runway_note?: string | null;
    // Credit-card summary (cards live in bank_accounts with account_type='CREDIT_CARD').
    // balance_minor on a credit-card row is DEBT (positive = owed), NOT cash.
    total_credit_limit_minor?: number;
    total_credit_used_minor?: number;
    cards_with_payment_due_soon?: number;
    next_card_payment_date?: string | null;
    next_card_payment_minor?: number | null;
    // Per-card spending aggregates (last 30 days) so Atlas can ground answers
    // about "where my money goes on the card" / "[card name] spending" in
    // real numbers instead of guessing. Source: sum of abs(amount) of
    // negative-amount transactions where bank_account_id belongs to a
    // non-hidden CREDIT_CARD account. top_card_category_30d is the category
    // with the highest such sum (canonical names from constants/Categories.ts).
    card_spend_30d_minor?: number;
    top_card_category_30d?: string | null;
    // Full per-card breakdown so Atlas can answer "what's on my Amex?", "which
    // card should I pay first?", "what's my Visa due date?" — the aggregate
    // fields above can't address single-card questions. Sourced from
    // bank_accounts where account_type='CREDIT_CARD' and is_hidden=false.
    // balance_minor on a credit-card row is DEBT (positive = owed).
    // spend_30d_minor / top_category_30d are this single card's slice of the
    // 30-day card-spend window. last4 is the printed last-4 (may be null for
    // manual cards). utilization_pct is balance / limit × 100 when limit > 0.
    cards?: {
        id: string;
        name: string;
        network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
        is_manual: boolean;
        last4: string | null;
        balance_minor: number | null;
        credit_limit_minor: number | null;
        available_credit_minor: number | null;
        utilization_pct: number | null;
        apr: number | null;
        last_statement_balance_minor: number | null;
        last_statement_date: string | null;
        minimum_payment_minor: number | null;
        payment_due_date: string | null;
        spend_30d_minor: number;
        top_category_30d: string | null;
        // Each card carries its OWN currency. Atlas must format per-card
        // amounts in this currency (not the user's primary) — otherwise a
        // user with a US card while living in the UK gets their Amex
        // balance labelled in £ when it's actually in $.
        currency: string;
    }[];
    // Full per-cash-account breakdown so Atlas can answer "how much is in my
    // Monzo current account?", "what's in my Chase savings?", etc. Sourced
    // from bank_accounts where account_type != 'CREDIT_CARD' and is_hidden=false.
    // balance_minor here is CASH (positive = available). Hidden accounts and
    // credit cards are excluded.
    cash_accounts?: {
        id: string;
        name: string;
        account_type: string | null;     // 'TRANSACTION', 'SAVINGS', etc.
        institution: string | null;       // bank_connections.institution_name
        is_manual: boolean;
        last4: string | null;
        balance_minor: number | null;
        currency: string;
        // Agreed overdraft limit in MINOR units (null = no overdraft facility)
        // and the account's overdraft EAR as a percentage. Optional so callers
        // built before overdraft awareness still satisfy the type; they simply
        // produce an empty `overdrafts` section.
        overdraft_minor?: number | null;
        apr?: number | null;
    }[];
    // Per-debit-card breakdown. Sourced from bank_accounts where
    // account_type='DEBIT_CARD'. Debit cards are cash (positive balance =
    // money you can spend, NOT debt) but live in their own bucket so Atlas
    // can distinguish "what's on my Halifax debit?" from
    // "what's in my Halifax current account?" when both exist.
    // spend_30d_minor / top_category_30d come from the same transactions
    // query that powers the credit-card per-card slice.
    debit_cards?: {
        id: string;
        name: string;
        network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
        institution: string | null;
        is_manual: boolean;
        last4: string | null;
        balance_minor: number | null;
        available_balance_minor: number | null;
        currency: string;
        spend_30d_minor: number;
        top_category_30d: string | null;
    }[];
    // Debt pots — `pots` rows with goal_type='debt_payoff'. Kept out of `pots`
    // (savings) on purpose: amount_locked on a debt row is remaining principal
    // the user OWES, not money set aside. MAJOR units, in the user's display
    // currency — the same scale as `pots[].amount_locked` and NOT the minor
    // units used by every bank_accounts-sourced field above.
    // `interest_rate` is the annual rate as a percentage (23.49 = 23.49%);
    // `strategy` is the user's chosen payoff order for that debt.
    debts?: {
        name: string;
        amount_locked: number;
        interest_rate: number | null;
        minimum_payment: number | null;
        strategy: 'avalanche' | 'snowball' | null;
    }[];
    // Smart card alerts (proactive) — populated from the `card_alerts` table
    // by `useChatContext` / `chat.tsx::fetchContext`. Only undismissed rows
    // from the last 14 days are forwarded. Atlas opens with the most-critical
    // one when severity === 'critical'.
    active_card_alerts?: {
        alert_type: 'utilization' | 'sub_price_increase' | 'overdue_payment';
        severity: 'info' | 'warning' | 'critical';
        title: string;
        body: string;
    }[];
    // Pay-cycle Cashflow Hub rollup — sourced from the `cashflow-summary`
    // edge function and cached for 60s in the chat-context build path so
    // re-opening the chat doesn't hammer it. All amounts are minor units
    // (pence/cents). These exist so Atlas grounds "where is my money going"
    // and "how can I save more" answers in the user's actual pay cycle,
    // never in calendar-month or guessed numbers.
    cycle_expenses_minor?: number;
    cycle_income_minor?: number;
    cycle_days_remaining?: number;
    top_growing_category?: string | null;
    top_growing_category_delta_pct?: number | null;
    // Net Worth Hub rollup — sourced from the `net-worth` edge function and
    // cached for 60s in the chat-context build path. All amounts are minor
    // units (pence/cents). Atlas uses these to ground "how am I doing
    // financially" / "how rich am I" / "what's my net worth" answers in
    // real numbers, and to react to direction-of-travel (positive change =
    // reinforce, negative change = surface drivers from the credit-cards
    // context).
    net_worth_minor?: number;
    net_worth_liquid_minor?: number;
    net_worth_debt_minor?: number;
    net_worth_change_30d_minor?: number | null;
    net_worth_change_30d_pct?: number | null;
    // Trailing multi-month per-category spend history (default last 3 calendar
    // months). Built by lib/categorySpendingHistory.ts from the `transactions`
    // table using the SAME countable-spend filter as the dashboard, so it
    // reconciles with every other total. This is what lets Atlas/Solon honour
    // the Aggregation-to-Action insight seeds ("analyse my food spending over
    // the last 3 months", "where am I overspending") with real numbers instead
    // of refusing with "I only have this month's data". null = not computed.
    category_spending_history?: CategorySpendingHistory | null;
    // Learned financial personality (Phase 1) — archetype + summary + overspend
    // triggers so Atlas/Solon speak like they actually know the user. Optional:
    // callers that don't set it have it lazily fetched (and cached) inside
    // getAtlasResponse. null = free user / not yet computed.
    financial_personality?: AtlasPersonality | null;
    // Atlas Nearby — per-merchant visit/spend rollup (lib/merchantAverages.ts),
    // built from the SAME 3-month transaction fetch used for
    // category_spending_history. Lets Atlas ground "where do I usually get
    // lunch" / repeat-merchant framing in real numbers instead of guessing.
    // Empty/undefined = not computed (older clients or no repeat merchants).
    merchant_averages?: MerchantAverage[];
}

// Lives in lib/nearbyTypes.ts so the goal-chat hook can validate persisted
// places_data rows without importing this module's Gemini surface.

/**
 * The safe-to-spend plan fields of the atlas_chat context: ONLY what the caller
 * knew, money as plain numbers in the currency's own decimals (the server's
 * readPlansContext reads them with parseMoneyValue). A field that is unknown is
 * left out, never 0 / false / [], because the server reads a missing field as
 * "not sent" and a zero as a real zero (supabase/functions/_shared/purchaseCheck.ts).
 * Text turns and voice calls both go through here, so their payloads match.
 */
function plansPayload(context: AtlasFinancialContext, moneyDp: number): Record<string, unknown> {
    const round = (n: number) => Number(n.toFixed(moneyDp));
    const money = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? round(v) : null);
    const out: Record<string, unknown> = {};
    if (Array.isArray(context.planned_days)) {
        out.planned_days = context.planned_days.flatMap(d => (
            d && typeof d.date === 'string' && typeof d.amount === 'number' && Number.isFinite(d.amount) && d.amount > 0
                ? [{ date: d.date, label: d.label ?? null, amount: round(d.amount) }]
                : []
        ));
    }
    const room = money(context.plan_room_today);
    if (room !== null) out.plan_room_today = room;
    const usual = money(context.usual_daily);
    if (usual !== null) out.usual_daily = usual;
    const cb = context.comeback;
    if (cb && Number.isInteger(cb.day) && Number.isInteger(cb.of) && Number.isInteger(cb.kept)
        && cb.day >= 1 && cb.day <= cb.of && cb.kept >= 0 && cb.kept <= cb.day) {
        const daily = money(cb.daily_amount);
        out.comeback = { day: cb.day, of: cb.of, kept: cb.kept, ...(daily !== null ? { daily_amount: daily } : {}) };
    }
    if (typeof context.plans_supported === 'boolean') out.plans_supported = context.plans_supported;
    return out;
}

/**
 * Minor-unit amount in the row's own currency. formatBalance falls back to
 * GBP for an empty code, which would relabel an unknown-currency amount as
 * pounds; with no currency we send the bare number instead.
 */
function fmtMinor(minor: number | null, currency: string): string {
    if (!currency) return minor == null ? '—' : (minor / 100).toFixed(2);
    return formatBalance(minor, currency);
}

/**
 * One `active_subscriptions` row labelled with ITS currency's symbol and
 * precision (not the home symbol). A foreign row also carries `currency`;
 * the Stash AI Pro row says it is the app-store subscription. Never summed.
 */
export function describeSubscriptionRow(
    s: { merchant: string; amount: number; cycle: string; currency_code?: string | null },
    homeCode: string,
    homeSymbol: string,
): Record<string, unknown> {
    const rowCode = (s.currency_code || '').trim().toUpperCase();
    const known = rowCode && Object.prototype.hasOwnProperty.call(SUPPORTED_CURRENCIES, rowCode)
        ? SUPPORTED_CURRENCIES[rowCode as CurrencyCode]
        : null;
    const code = rowCode || (homeCode || '').toUpperCase();
    const dp = currencyFractionDigits(code);
    // Known row currency -> its symbol; null/legacy -> home symbol; an
    // unsupported ISO code is shown as the code itself, never a wrong symbol.
    const isPro = (s.merchant || '').trim().toLowerCase() === STASH_PRO_NAME.toLowerCase();
    // A Pro row with no currency holds a placeholder store price, not a charge
    // in the budgeting currency: it gets no symbol rather than the home one.
    const marker = known ? known.symbol : (rowCode ? `${rowCode} ` : (isPro ? '' : homeSymbol));
    const foreign = !!rowCode && rowCode !== (homeCode || '').toUpperCase();
    return {
        merchant: s.merchant,
        amount: `${marker}${Number(s.amount).toFixed(dp)}/${s.cycle}`,
        ...(foreign ? { currency: rowCode } : {}),
        ...(isPro
            ? { what: rowCode
                ? `${STASH_PRO_NAME} subscription, billed by the app store in ${rowCode}`
                : `${STASH_PRO_NAME} subscription, billed by the app store; its currency was not recorded` }
            : {}),
    };
}

// Atlas request id helpers live in ./atlasRequest (pure); re-exported so a screen
// that already imports gemini_v2 mints the id from the same place.
export { newAtlasRequestId } from './atlasRequest';

export const getAtlasResponse = async (
    history: { role: string; parts: { text: string }[] }[],
    context: AtlasFinancialContext,
    userMessage: string,
    persona: AssistantPersona = 'atlas',
    // Growth plan #7 — set by the Solon VOICE call (lib/solonCall.ts) only. Text
    // chat (Atlas or Solon) leaves it false. The server uses this to route a
    // Solon voice turn through the free-call gate (consume_solon_call) instead of
    // the Atlas daily cap, so a multi-turn call doesn't burn the 5/day quota.
    opts?: {
        // Lets the caller stop waiting. Checked before every network hop; a
        // stopped request throws AbortError, is never reported as a failure,
        // and a reply that lands after the abort is discarded.
        signal?: AbortSignal;
        voiceCall?: boolean;
        shoppingListId?: string;
        shoppingListSnapshot?: ShoppingListSnapshot;
        // Atlas Nearby — device coords for this turn. Only ever sent to the
        // server when persona === 'atlas' and !voiceCall (see below); a
        // caller passing this for solon/voice is a no-op by design, not an
        // error, so call sites don't need their own persona guard.
        nearby?: { lat: number; lng: number } | null;
        nearbyEnabled?: boolean;
        /**
         * The user's stored halal-only preference (profiles.dietary_halal).
         * Rides along on atlas text turns; the server prefixes "halal" onto
         * any venue search it runs. Old servers ignore it.
         */
        halalOnly?: boolean;
        /**
         * "Roast Me" — this ONE turn is a roast. Appends a ROAST MODE block to
         * the Atlas system prompt server-side (brutally funny, grounded in the
         * user's real category spend, ending with a budget / cheaper-swaps
         * offer). Atlas TEXT turns only: never sent for solon or a voice call.
         * Old servers ignore the field; old clients never send it, so the
         * no-flag prompt is byte-identical to today's.
         */
        roastMode?: boolean;
        /**
         * How hard the user asked to be roasted (RoastHeatSheet slider, 1-4).
         * Only meaningful alongside `roastMode: true`; omitted entirely on every
         * other turn. The server clamps to 1-4 and treats a missing/invalid
         * value as 3 (the pre-slider tone), so an old client and a caller that
         * skips this field behave identically.
         */
        roastLevel?: RoastLevel;
        /**
         * Atlas memory V1 (docs/atlas-memory/DESIGN.md). The turn ref (minted
         * once per user message, reused on a retry), the conversation, and the
         * memory the user chose to discuss. Honoured ONLY for an Atlas text turn
         * that is not a roast: for Solon, a voice call or a roast it is a no-op,
         * so call sites need no persona guard of their own.
         */
        memory?: MemoryTurnOptions;
        /**
         * One uuid v4 per logical user message (newAtlasRequestId()), reused for
         * every tap-to-retry of that same message. Sent as `atlas_request_id` so
         * the server charges a free message at most once for it, even when this
         * call timed out after the server had already counted it. Ignored for a
         * voice call; absent = today's behaviour (every call charges). An old
         * server ignores the field.
         */
        requestId?: string;
        /**
         * false = this turn must not be answered with an affordability card
         * (e.g. a purchase the user already made). Default: allowed, as before.
         */
        affordability?: boolean;
    },
): Promise<AtlasReply> => {
    throwIfRequestCancelled(opts?.signal);
    const turnLanguage = await captureLanguageRequest();
    const cs = context.currency_symbol;
    // Money in contextJSON keeps the currency's own decimals (OMR has 3), so
    // the server never quotes a rounded baisa figure back (review MM-10).
    const moneyDp = currencyFractionDigits(context.currency_code);
    const verifiedPurchaseProjection = (() => {
        if (!isHypotheticalSpendQuestion(userMessage)) return null;
        const amount = extractHypotheticalAmount(userMessage, context.currency_symbol, context.currency_code);
        if (amount === null) return null;
        return calculateHypotheticalProjection(context.wallet_balance, context.true_safe_to_spend, amount);
    })();
    const now = new Date();
    const currentDate = now.toLocaleDateString('en-GB', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
    const currentMonth = now.toLocaleString('en-GB', { month: 'long', year: 'numeric' });

    // Every lookup that fails and gets swallowed is NAMED here, so the model is
    // told what it cannot see instead of reading a swallowed failure as a real
    // zero. Seeded from the context builder (lib/atlasContext.ts) and topped up
    // by this function's own fetches below.
    const missingFields: string[] = [...(context.data_incomplete_fields ?? [])];
    const noteMissing = (field: string) => {
        if (!missingFields.includes(field)) missingFields.push(field);
    };
    // Unknown spend is omitted from the payload below; say so here rather than
    // let the model read the absent key as "nothing spent".
    const spentThisMonthKnown = typeof context.spent_this_month === 'number' && Number.isFinite(context.spent_this_month);
    if (!spentThisMonthKnown) noteMissing('spent_this_month');

    // Learned financial personality — use what the caller passed, else lazily
    // fetch (cached) so both the text chat and voice paths get it without each
    // call site having to wire it. Fail-soft: null when free / not computed.
    let personality: AtlasPersonality | null = context.financial_personality ?? null;
    if (personality == null && context.financial_personality === undefined) {
        try {
            personality = await getAtlasPersonalityContext();
        } catch {
            personality = null;
            noteMissing('financial_personality');
        }
    }

    // If the user is asking about currency exchange, fetch a live rate and inject it.
    // Resolved BEFORE contextJSON so a failed rate lookup can be declared in
    // data_incomplete_fields rather than silently answered around.
    const exchangeQuery = detectCurrencyQuery(userMessage);
    let exchangeRateNote: string | null = null;
    throwIfRequestCancelled(opts?.signal);
    if (exchangeQuery) {
        exchangeRateNote = await fetchLiveExchangeRate(
            exchangeQuery.from, exchangeQuery.to, exchangeQuery.amount,
            opts?.signal,
        );
        if (!exchangeRateNote) noteMissing('exchange_rate');
    }

    // Build the context JSON string that the edge function will inject into the system prompt
    const contextJSON = JSON.stringify({
        // Honesty contract: when true, one or more reads below failed and the
        // numbers they would have carried are placeholders, NOT facts. The
        // server prompt turns this into "say what you can't see" rather than
        // letting the model confidently quote a swallowed zero.
        data_incomplete: missingFields.length > 0,
        data_incomplete_fields: missingFields,
        user_name: (context.user_name ?? '').trim() || null,
        // The Atlas prompt's Pro-mention rule reads this ("context shows
        // is_pro: false"); omitted when the caller doesn't know.
        ...(typeof context.is_pro === 'boolean' ? { is_pro: context.is_pro } : {}),
        // Who this user IS with money — Atlas/Solon should let this colour their
        // tone and reference it naturally ("for a steady saver like you…").
        financial_personality: personality
            ? {
                type: personality.archetype_label,
                summary: personality.summary,
                biggest_expense: personality.top_category,
                savings_discipline: personality.savings_discipline,
                overspend_triggers: personality.top_triggers,
            }
            : null,
        current_date: currentDate,
        current_month: currentMonth,
        wallet_balance: `${cs}${context.wallet_balance.toFixed(moneyDp)}`,
        monthly_income: context.monthly_income > 0
            ? `${cs}${context.monthly_income.toFixed(moneyDp)}`
            : 'not provided',
        // How money reaches this user. Omitted entirely for salaried users so the
        // existing prompt is byte-identical for them.
        ...(context.income_mode_note
            ? { income_mode: context.income_mode, income_mode_instruction: context.income_mode_note }
            : {}),
        ...(context.runway_note ? { runway_instruction: context.runway_note } : {}),
        // Irregular pay has no payday: the server must not state the cashflow
        // cycle end as one, and stretch mode spreads cash over its horizon.
        ...(context.is_irregular_income
            ? {
                pay_frequency: 'irregular',
                ...(context.has_income_estimate ? {} : { stretch_horizon_days: context.stretch_horizon_days ?? 30 }),
            }
            : {}),
        ...(typeof context.daily_allowance === 'number' && Number.isFinite(context.daily_allowance)
            ? { daily_allowance: `${cs}${Math.max(0, context.daily_allowance).toFixed(moneyDp)}` }
            : {}),
        ...(typeof context.spent_today_discretionary === 'number' && Number.isFinite(context.spent_today_discretionary)
            ? { spent_today_discretionary: `${cs}${Math.max(0, context.spent_today_discretionary).toFixed(moneyDp)}` }
            : {}),
        // Safe-to-spend plans (see AtlasFinancialContext). Plain numbers in the
        // currency's own decimals; an unknown field is left OUT, never 0 / false.
        ...plansPayload(context, moneyDp),
        currency: context.currency_code,
        region: context.region,
        ...(typeof context.safe_to_spend_today === 'number' && Number.isFinite(context.safe_to_spend_today)
            ? { safe_to_spend_today: `${cs}${context.safe_to_spend_today.toFixed(moneyDp)}` }
            : {}),
        ...weeklyPayload(context.safe_to_spend_week, cs, moneyDp),
        true_safe_to_spend: `${cs}${context.true_safe_to_spend.toFixed(moneyDp)}`,
        ...(spentThisMonthKnown
            ? { spent_this_month: `${cs}${(context.spent_this_month as number).toFixed(moneyDp)}` }
            : {}),
        total_locked_in_pots: `${cs}${context.total_locked_in_pots.toFixed(moneyDp)}`,
        upcoming_obligations_30d: context.upcoming_obligations.map(o => ({
            name: o.name,
            amount: `${cs}${o.total_amount.toFixed(moneyDp)}`,
            due: o.next_due_date,
        })),
        upcoming_obligations_total: `${cs}${context.upcoming_obligations_total.toFixed(moneyDp)}`,
        future_obligations: context.all_obligations
            .filter(o => !context.upcoming_obligations.some(u => u.name === o.name))
            .map(o => ({
                name: o.name,
                amount: `${cs}${o.total_amount.toFixed(moneyDp)}`,
                frequency: o.frequency,
                due: o.next_due_date,
            })),
        savings_pots: context.pots.map(p => ({
            name: p.name,
            saved: `${cs}${p.amount_locked.toFixed(moneyDp)}`,
        })),
        // Sorted in the app's one display order (priority band, then nearest
        // date) so the model reads the goals that matter first; `priority` is
        // stated explicitly so it can say "your HIGH-priority concert fund" and
        // leave LOW goals alone. Priority is already resolved for this viewer.
        goals: [...context.goals]
            .sort((a, b) => compareGoalsForDisplay(a, b))
            .map(g => {
                // A goal in another currency keeps ITS code: never relabel its
                // amounts with the home currency symbol.
                const foreign = !!g.currency_code && !!context.currency_code
                    && g.currency_code.toUpperCase() !== context.currency_code.toUpperCase();
                const gm = (n: number) => (foreign ? `${n.toFixed(moneyDp)} ${g.currency_code!.toUpperCase()}` : `${cs}${n.toFixed(moneyDp)}`);
                const facts = g.id ? context.goal_plan_facts?.[g.id] : undefined;
                return {
                name: g.name,
                priority: coerceGoalPriority(g.priority),
                ...(g.is_shared ? { type: 'shared' } : {}),
                target: gm(g.target_amount),
                saved: gm(g.current_amount),
                remaining: gm(Math.max(0, g.target_amount - g.current_amount)),
                ...(facts ? {
                    plan_facts: {
                        required: facts.required != null ? `${gm(facts.required)} ${facts.cadence}` : null,
                        affordable: facts.affordable != null ? `${gm(facts.affordable)} ${facts.cadence}` : null,
                        capacity: facts.capacity,
                        agreed: facts.agreed != null ? `${gm(facts.agreed)} ${facts.agreed_cadence}` : null,
                        next_contribution: facts.next_contribution,
                        projected_finish: facts.projected_finish,
                        checkpoint: facts.checkpoint != null ? gm(facts.checkpoint) : null,
                        recorded: gm(facts.recorded),
                        ...(facts.looking_forward_to ? { looking_forward_to: facts.looking_forward_to } : {}),
                    },
                } : {}),
                ...(g.target_date ? {
                    deadline: new Date(g.target_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
                    months_remaining: Math.max(1, Math.ceil((new Date(g.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30))),
                } : {}),
                // A dated goal carries the two numbers the user is actually
                // holding in their head — how many sleeps, and what it costs per
                // week from here. Months-remaining is useless for something 24
                // days away. Keyed on the date rather than `kind` so Atlas gets
                // the same countdown the card shows, including for goals created
                // before the date toggle existed.
                ...(isDatedGoal(g) ? (() => {
                    const pace = computeEventPace({
                        target_amount: g.target_amount,
                        current_amount: g.current_amount,
                        target_date: g.target_date,
                        currency_code: context.currency_code,
                    });
                    // weekly_save_needed: exact remaining ÷ (daysLeft / 7), always
                    // present for dated goals with daysLeft > 0 (unlike needs_per_week
                    // which is null when daysLeft < 7). Uses the raw daysLeft, not
                    // Math.ceil(weeks), so it reflects the true requirement.
                    const weeklySaveNeeded = pace.daysLeft > 0
                        ? `${cs}${(Math.max(0, g.target_amount - g.current_amount) / (pace.daysLeft / 7)).toFixed(moneyDp)}`
                        : null;
                    // days_to_goal_at_current_pace: how many days until the goal is
                    // fully funded at the pace the engine actually holds for it
                    // (goal_hold_per_day: the per-CYCLE hold spread over the cycle
                    // in budget mode), so the number Atlas quotes matches what
                    // safe-to-spend holds. Without the engine's figure (a context
                    // built elsewhere) it falls back to the legacy per-day line.
                    const reservedPerDay = (() => {
                        // Opted out of reserving: no pace is held back for any goal.
                        if (context.reserve_for_targets === false) return 0;
                        if (context.goal_hold_per_day) {
                            const held = g.id ? context.goal_hold_per_day[g.id] : undefined;
                            return Number.isFinite(held) ? (held as number) : 0;
                        }
                        const line = reserveLineForGoal(g as Parameters<typeof reserveLineForGoal>[0], {
                            priority: coerceGoalPriority(g.priority),
                            homeCurrency: context.currency_code,
                        });
                        return line?.reservedPerDay ?? 0;
                    })();
                    const remaining = Math.max(0, g.target_amount - g.current_amount);
                    const daysToGoalAtCurrentPace = (reservedPerDay > 0 && remaining > 0)
                        ? Math.min(365, Math.ceil(remaining / reservedPerDay))
                        : null;
                    return {
                        type: 'event',
                        days_away: pace.daysLeft,
                        needs_per_week: pace.showWeekly ? `${cs}${pace.perWeek.toFixed(moneyDp)}` : null,
                        behind_pace: pace.behind,
                        weekly_save_needed: weeklySaveNeeded,
                        days_to_goal_at_current_pace: daysToGoalAtCurrentPace,
                    };
                })() : {}),
                };
            }),
        active_subscriptions: (context.subscriptions ?? []).map(s => describeSubscriptionRow(s, context.currency_code, cs)),
        // Credit cards (account_type='CREDIT_CARD' in bank_accounts).
        // balance_minor for cards is DEBT, not cash. All *_minor values are minor units (pence).
        // Rules Atlas should follow:
        //   - Utilization above 30% should be flagged; above 70% is concerning.
        //   - A card with payment_due_date within 7 days should be surfaced proactively.
        //   - Never describe credit-card balance as "money you have" — it is money you owe.
        credit_cards: {
            total_credit_limit: context.total_credit_limit_minor != null
                ? `${cs}${(context.total_credit_limit_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : 'unknown',
            total_credit_used: context.total_credit_used_minor != null
                ? `${cs}${(context.total_credit_used_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : 'unknown',
            utilization_pct: (context.total_credit_limit_minor != null && context.total_credit_limit_minor > 0 && context.total_credit_used_minor != null)
                ? Math.round((context.total_credit_used_minor / context.total_credit_limit_minor) * 100)
                : null,
            cards_with_payment_due_soon: context.cards_with_payment_due_soon ?? 0,
            next_card_payment_date: context.next_card_payment_date ?? null,
            next_card_payment_amount: context.next_card_payment_minor != null
                ? `${cs}${(context.next_card_payment_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            // Last-30-day spend across all the user's credit cards. Atlas
            // should ground "where does my card money go?" answers in these
            // numbers rather than guessing. Server-side bucketing rolls
            // unknowns into "Other".
            card_spend_30d: context.card_spend_30d_minor != null
                ? `${cs}${(context.card_spend_30d_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            top_card_category_30d: context.top_card_category_30d ?? null,
            // Per-card list — Atlas grounds single-card questions ("what's on
            // my Amex?", "which card to pay off first?", "is my Visa overdue?")
            // here. Empty array means the user has no non-hidden cards; never
            // invent a card that isn't in this list. Cards are ordered by
            // utilization_pct (highest first) so the most-stressed card sits
            // at index 0 and is easy to surface proactively.
            // Per-card list — each card's amounts are formatted in THAT
            // card's own currency, not the user's primary symbol. This lets
            // Atlas honestly say "$1,200 on your Amex" even when the user's
            // wallet is in £. The `currency` field is also surfaced so the
            // model can reason about currency mismatches explicitly.
            cards: (context.cards ?? []).map(c => {
                const cardCs = c.currency || context.currency_code;
                return {
                    name: c.name,
                    network: c.network ?? 'other',
                    is_manual: c.is_manual,
                    // last4 is deliberately NOT sent to the model. Card/account
                    // last-four digits are a payment identifier and add nothing
                    // the prompt actually needs — Atlas is instructed to match
                    // cards by name/network/institution, never by last4. Keeping
                    // it out of the outbound payload is what lets the privacy
                    // policy say no card identifiers reach the AI provider.
                    currency: cardCs,
                    balance: c.balance_minor != null ? fmtMinor(c.balance_minor, cardCs) : null,
                    credit_limit: c.credit_limit_minor != null ? fmtMinor(c.credit_limit_minor, cardCs) : null,
                    available_credit: c.available_credit_minor != null ? fmtMinor(c.available_credit_minor, cardCs) : null,
                    utilization_pct: c.utilization_pct,
                    apr_pct: c.apr,
                    statement_balance: c.last_statement_balance_minor != null ? fmtMinor(c.last_statement_balance_minor, cardCs) : null,
                    statement_date: c.last_statement_date,
                    minimum_payment: c.minimum_payment_minor != null ? fmtMinor(c.minimum_payment_minor, cardCs) : null,
                    payment_due_date: c.payment_due_date,
                    spend_30d: fmtMinor(c.spend_30d_minor, cardCs),
                    top_category_30d: c.top_category_30d,
                };
            }),
        },
        // Per-cash-account list — Atlas grounds questions like "how much is
        // in my Monzo current account?", "what's my Chase savings balance?",
        // "split between my accounts" here. Each balance is formatted in
        // the account's OWN currency. Cards are intentionally NOT in this
        // list — they live in credit_cards.cards or debit_cards.
        cash_accounts: (context.cash_accounts ?? []).map(a => ({
            name: a.name,
            account_type: a.account_type ?? 'OTHER',
            institution: a.institution,
            is_manual: a.is_manual,
            // last4 intentionally omitted — see the credit-card map above.
            currency: a.currency,
            balance: a.balance_minor != null ? fmtMinor(a.balance_minor, a.currency) : null,
        })),
        // Per-debit-card list. Each amount in the card's own currency.
        // balance is CASH (positive = money available, NOT debt).
        debit_cards: (context.debit_cards ?? []).map(d => {
            const cardCs = d.currency || context.currency_code;
            return {
                name: d.name,
                network: d.network ?? 'other',
                institution: d.institution,
                is_manual: d.is_manual,
                // last4 intentionally omitted — see the credit-card map above.
                currency: cardCs,
                balance: d.balance_minor != null ? fmtMinor(d.balance_minor, cardCs) : null,
                available_balance: d.available_balance_minor != null ? fmtMinor(d.available_balance_minor, cardCs) : null,
                spend_30d: fmtMinor(d.spend_30d_minor, cardCs),
                top_category_30d: d.top_category_30d,
            };
        }),
        // Debts the user is paying off (`pots` rows with
        // goal_type='debt_payoff'). These amounts are MAJOR units in the user's
        // display currency — formatted with `cs` exactly like savings_pots, and
        // deliberately NOT through formatBalance (which expects minor units).
        // Rules Atlas should follow:
        //   - A debt balance is money OWED; never add it to savings or wallet.
        //   - The list is sorted highest APR first (unknown APRs last), so
        //     debts[0] is the avalanche target.
        //   - Empty array / count 0 means the user tracks no debts — never
        //     invent one.
        debts: (() => {
            const rows = context.debts ?? [];
            const totalDebt = rows.reduce((sum, d) => sum + (Number(d.amount_locked) || 0), 0);
            const totalMinimums = rows.reduce((sum, d) => sum + (Number(d.minimum_payment) || 0), 0);
            // Balance-weighted average APR. Debts with no rate are excluded
            // from BOTH sides of the ratio so they can't drag it toward zero;
            // null when nothing carries a rate (there is no honest number).
            const rated = rows.filter(d => d.interest_rate != null && (Number(d.amount_locked) || 0) > 0);
            const ratedBalance = rated.reduce((sum, d) => sum + Number(d.amount_locked), 0);
            const weightedAvgApr = ratedBalance > 0
                ? Math.round(
                    (rated.reduce((sum, d) => sum + Number(d.amount_locked) * Number(d.interest_rate), 0) / ratedBalance) * 100,
                ) / 100
                : null;
            // Only claim a strategy when every debt that has one agrees.
            const strategies = Array.from(
                new Set(rows.map(d => d.strategy).filter((v): v is 'avalanche' | 'snowball' => v != null)),
            );
            return {
                total_debt: `${cs}${totalDebt.toFixed(moneyDp)}`,
                total_minimum_payments: `${cs}${totalMinimums.toFixed(moneyDp)}`,
                weighted_avg_apr: weightedAvgApr,
                strategy: strategies.length === 1 ? strategies[0] : null,
                count: rows.length,
                debts: [...rows]
                    .sort((a, b) => {
                        // Highest APR first, unknown APRs last.
                        if (a.interest_rate == null && b.interest_rate == null) return 0;
                        if (a.interest_rate == null) return 1;
                        if (b.interest_rate == null) return -1;
                        return b.interest_rate - a.interest_rate;
                    })
                    .map(d => ({
                        name: d.name,
                        balance: `${cs}${(Number(d.amount_locked) || 0).toFixed(moneyDp)}`,
                        apr_pct: d.interest_rate ?? null,
                        minimum_payment: d.minimum_payment != null
                            ? `${cs}${Number(d.minimum_payment).toFixed(moneyDp)}`
                            : null,
                        // Precomputed so Atlas QUOTES interest instead of doing
                        // arithmetic. Simple APR/12 on purpose — it must match
                        // the number DebtPayoffPlan/debtProjection show in-app,
                        // even though overdrafts below use compound EAR.
                        est_monthly_interest: d.interest_rate != null && (Number(d.amount_locked) || 0) > 0
                            ? `${cs}${((Number(d.amount_locked) * Number(d.interest_rate)) / 100 / 12).toFixed(moneyDp)}`
                            : null,
                    })),
            };
        })(),
        // Overdrafts on the user's cash accounts. Sourced from the SAME
        // bank_accounts rows as cash_accounts above, so every amount here is
        // MINOR units and is formatted in the account's own currency via
        // formatBalance — never the major-unit `cs` path used by debts.
        // Only accounts with an arranged overdraft OR a negative balance are
        // listed; an empty array means neither applies (the common case).
        // Rules Atlas should follow:
        //   - A negative balance is borrowed money, not spending power.
        //   - overdraft_remaining is headroom left on the ARRANGED limit; a
        //     negative value means the user is past it (unarranged, expensive).
        //   - overdraft_used is null when the account is in credit.
        overdrafts: (() => {
            // Current accounts only — a negative SAVINGS balance is a data
            // quirk, not an overdraft facility (mirrors useDashboardData's
            // TRANSACTION filter so tile and Atlas agree on scope).
            const rows = (context.cash_accounts ?? []).filter(
                a => a.account_type === 'TRANSACTION' &&
                    (a.overdraft_minor != null || (a.balance_minor != null && a.balance_minor < 0)),
            );
            const overdrawnMinor = (balanceMinor: number | null | undefined) =>
                balanceMinor != null && balanceMinor < 0 ? Math.abs(balanceMinor) : 0;
            // Aggregated in the user's display currency, mirroring the
            // credit_cards totals above (which sum per-card minor units the
            // same way); per-account figures below stay in their own currency.
            // Only display-currency rows can be summed honestly — minor units
            // across currencies don't share a scale (10000 GBP-minor + 5000
            // JPY-minor is not a number). Foreign rows still appear per-account
            // below in their own currency; the flag tells Atlas the total is
            // partial (mirrors lib/overdraftCost.ts::summarizeOverdrafts).
            const displayCode = (context.currency_code || 'GBP').toUpperCase();
            const displayRows = rows.filter(a => (a.currency || displayCode).toUpperCase() === displayCode);
            const totalOverdrawnMinor = displayRows.reduce((sum, a) => sum + overdrawnMinor(a.balance_minor), 0);
            const skippedForeign = rows.some(
                a => (a.currency || displayCode).toUpperCase() !== displayCode && overdrawnMinor(a.balance_minor) > 0,
            );
            return {
                total_overdrawn: `${cs}${(totalOverdrawnMinor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`,
                // True when a foreign-currency overdrawn account exists that the
                // total above could not include.
                total_excludes_foreign_currency_accounts: skippedForeign,
                accounts: rows.map(a => {
                    const accCs = a.currency || context.currency_code;
                    const usedMinor = overdrawnMinor(a.balance_minor);
                    return {
                        name: a.name,
                        // last4 intentionally omitted — see the credit-card map above.
                        balance: a.balance_minor != null ? fmtMinor(a.balance_minor, accCs) : null,
                        overdraft_limit: a.overdraft_minor != null ? fmtMinor(a.overdraft_minor, accCs) : null,
                        overdraft_used: usedMinor > 0 ? fmtMinor(usedMinor, accCs) : null,
                        overdraft_remaining: a.overdraft_minor != null
                            ? fmtMinor(a.overdraft_minor - usedMinor, accCs)
                            : null,
                        ear_pct: a.apr ?? null,
                        // Compound EAR → monthly, precomputed with the SAME lib as
                        // the debt tile's "Overdraft cost" row so Atlas and the UI
                        // can never quote two different numbers. Null when in
                        // credit or the rate is unknown/zero.
                        est_monthly_cost: (() => {
                            const costMinor = overdraftMonthlyCostMinor(a.balance_minor ?? 0, a.apr ?? null);
                            return costMinor != null && costMinor > 0 ? fmtMinor(costMinor, accCs) : null;
                        })(),
                    };
                }),
            };
        })(),
        // Smart card alerts (proactive) — written by the `notify-card-alerts`
        // edge function. Atlas must lead with the most-critical one and must
        // NEVER invent an alert that is not present in this array.
        active_card_alerts: (context.active_card_alerts ?? []).map(a => ({
            alert_type: a.alert_type,
            severity: a.severity,
            title: a.title,
            body: a.body,
        })),
        // Top-level flag so the prompt can detect "should I open with the card-due
        // surfacing" without traversing the credit_cards sub-object. Mirrors how
        // other discrete urgency signals are emitted (irregular-income flags etc.).
        // Priority order (highest → lowest):
        //   1. card_alert_critical    — any smart card alert with severity 'critical'
        //   2. card_payment_due_soon  — any card with payment_due_date within 14d
        //   3. net_worth_declining    — net_worth_change_30d_pct < -10 (dropped >10% in 30d)
        // A critical smart-alert outranks an upcoming payment which outranks a
        // declining net worth. Only one urgency surfaces per turn.
        urgent_action_needed: (context.active_card_alerts ?? []).some(a => a.severity === 'critical')
            ? 'card_alert_critical'
            : (context.cards_with_payment_due_soon ?? 0) > 0
                ? 'card_payment_due_soon'
                : (context.net_worth_change_30d_pct != null && context.net_worth_change_30d_pct < -10)
                    ? 'net_worth_declining'
                    : null,
        // Pay-cycle Cashflow Hub rollup. Sourced from the `cashflow-summary`
        // edge function. Atlas should ALWAYS anchor "this month" to the
        // user's actual pay cycle (cycle_days_remaining) — never the
        // calendar month. top_growing_category is the category whose
        // spend has grown the most vs the previous cycle.
        cashflow: {
            cycle_expenses: context.cycle_expenses_minor != null
                ? `${cs}${(context.cycle_expenses_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            cycle_income: context.cycle_income_minor != null
                ? `${cs}${(context.cycle_income_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            cycle_days_remaining: context.cycle_days_remaining ?? null,
            top_growing_category: context.top_growing_category ?? null,
            top_growing_category_delta_pct: context.top_growing_category_delta_pct ?? null,
        },
        // Net Worth Hub rollup. Sourced from the `net-worth` edge function.
        // Atlas should ground "how am I doing financially" / "how rich am I"
        // / "what's my net worth" answers in net_worth. When change_30d is
        // positive, reinforce progress. When negative, surface drivers by
        // pairing with the credit_cards block (e.g. card debt grew). If
        // net_worth is null, the data is not yet available — say so honestly
        // and never invent a number.
        net_worth: {
            net_worth: context.net_worth_minor != null
                ? `${cs}${(context.net_worth_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            liquid: context.net_worth_liquid_minor != null
                ? `${cs}${(context.net_worth_liquid_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            debt: context.net_worth_debt_minor != null
                ? `${cs}${(context.net_worth_debt_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            change_30d: context.net_worth_change_30d_minor != null
                ? `${cs}${(context.net_worth_change_30d_minor / currencyMinorUnitFactor(context.currency_code)).toFixed(currencyFractionDigits(context.currency_code))}`
                : null,
            change_30d_pct: context.net_worth_change_30d_pct ?? null,
        },
        // Trailing multi-month per-category spend history (default last 3
        // calendar months). THE source of truth for any "over the last N
        // months", "where am I overspending", "what's my trend", or "give me
        // concrete cuts" question — Atlas/Solon must answer from these REAL
        // numbers, never refuse for lack of history. by_category is the
        // 3-month rollup (total / monthly_average / % share), by_month is the
        // month-by-month breakdown of the top categories. null = not computed
        // (older clients) — the system prompt treats null as "fall back to the
        // single-month figures" and is unaffected.
        spending_review: selectSpendingReview(userMessage, context.spending_review, context.spending_review_three_months) ?? null,
        spending_history: context.category_spending_history
            ? {
                window: `last ${context.category_spending_history.months} calendar months`,
                months_covered: context.category_spending_history.months_covered,
                latest_month_partial: context.category_spending_history.latest_month_partial,
                total_spend: `${cs}${context.category_spending_history.total.toFixed(moneyDp)}`,
                by_category: context.category_spending_history.by_category
                    .slice(0, 12)
                    .map(c => ({
                        category: c.category,
                        total: `${cs}${c.total.toFixed(moneyDp)}`,
                        monthly_average: `${cs}${c.monthly_average.toFixed(moneyDp)}`,
                        share_pct: c.share_pct,
                    })),
                by_month: context.category_spending_history.by_month.map(m => ({
                    month: m.label,
                    total: `${cs}${m.total.toFixed(moneyDp)}`,
                    by_category: Object.fromEntries(
                        Object.entries(m.by_category).map(([k, v]) => [k, `${cs}${v.toFixed(moneyDp)}`]),
                    ),
                })),
            }
            : null,
        // Atlas Nearby — repeat-merchant grounding. See lib/merchantAverages.ts.
        merchant_averages: (context.merchant_averages ?? []).map(m => ({
            merchant: m.merchant,
            visits: m.visits,
            avg_amount: `${cs}${m.avg_amount.toFixed(moneyDp)}`,
            total: `${cs}${m.total.toFixed(moneyDp)}`,
        })),
    }, null, 2);


    // Atlas Nearby — only ever surfaced for atlas text chat, never solon/voice.
    // nearby_supported is sent on every atlas turn so the server always knows
    // this client CAN render places_data; nearby (coords) is sent only when
    // the caller actually has them for this turn (toggle on + permission +
    // fresh fix). Both are false/omitted for solon or a voice call.
    const isAtlasTextTurn = persona === 'atlas' && opts?.voiceCall !== true;
    // Solon text sends the same turn ref so the server can READ memory for it.
    const memoryTurn = (isAtlasTextTurn || (persona === 'solon' && opts?.voiceCall !== true)) && opts?.roastMode !== true && opts?.memory?.turnRef ? opts.memory : null;

    try {
        assertLanguageRequestCurrent(turnLanguage);
        const sendAtlasTurn = (atlasRequestId: string | null) => invokeGeminiProxyRaw('atlas_chat', {
            history,
            contextJSON,
            ...(isAtlasTextTurn && opts?.shoppingListId ? { shopping_list_id: opts.shoppingListId } : {}),
            ...(isAtlasTextTurn && opts?.shoppingListSnapshot ? { shopping_list_snapshot: opts.shoppingListSnapshot } : {}),
            userMessage,
            currencySymbol: cs,
            exchangeRateNote, // null when not a currency query
            persona, // 'atlas' (default) | 'solon' — proxy swaps system prompt
            // True only for a live Solon voice call (growth plan #7) — routes the
            // server gate to consume_solon_call instead of the Atlas daily cap.
            voice_call: opts?.voiceCall === true,
            // Feature A: opt this client into the gated 'affordability' response
            // type (server keeps old clients on chat/simulation/cascade). Off for
            // voice calls — affordability cards can't be spoken.
            affordability: opts?.voiceCall !== true && opts?.affordability !== false,
            // The ISO code alongside the symbol — a destination venue search
            // ("sushi for £20 in Paris") converts FROM it, and "£" isn't a
            // currency. Old servers ignore the extra field.
            ...(context.currency_code ? { currency_code: context.currency_code } : {}),
            ...(isAtlasTextTurn ? { nearby_supported: true, nearby_enabled: opts?.nearbyEnabled === true } : {}),
            ...(isAtlasTextTurn && opts?.nearby ? { nearby: opts.nearby } : {}),
            ...(isAtlasTextTurn && opts?.halalOnly === true ? { halal_only: true } : {}),
            // Roast Me — additive and strictly opt-in. Omitted (not `false`) on
            // every other turn so the server's payload, and therefore the
            // system prompt it builds, is unchanged for normal chat.
            ...(isAtlasTextTurn && opts?.roastMode === true ? { roast_mode: true } : {}),
            // Heat slider. Rides ONLY on a roast turn — never sent on its own,
            // so a non-roast payload is byte-identical to before.
            ...(isAtlasTextTurn && opts?.roastMode === true && opts?.roastLevel !== undefined
                ? { roast_level: opts.roastLevel }
                : {}),
            // What this build renders, on every TEXT turn (Atlas and Solon).
            // A voice call only speaks text_reply, so it declares nothing and
            // the server keeps it on plain text.
            ...(opts?.voiceCall !== true
                ? { client_caps: clientCapsFor({ persona, roastMode: opts?.roastMode === true }) }
                : {}),
            // Atlas memory: the turn ref, conversation and focus memory. Absent
            // on Solon, voice and roast turns (memoryTurn is null there).
            ...(memoryTurn ? memoryPayloadFields(memoryTurn) : {}),
            // Telemetry only; the server never gates on it.
            client_build: currentClientBuild(),
            // Free-message idempotency (see lib/atlasRequest.ts). Omitted, not
            // null, when there is no id, so the payload is byte-identical to
            // before for old call sites and voice calls.
            ...(atlasRequestId ? { atlas_request_id: atlasRequestId } : {}),
        }, opts?.signal);
        const suppliedRequestId = opts?.requestId;
        const requestId = opts?.voiceCall !== true && isAtlasRequestId(suppliedRequestId) ? suppliedRequestId.trim() : null;
        let atlasChatCall;
        try {
            atlasChatCall = await sendAtlasTurn(requestId);
        } catch (sendError) {
            // The server already counted this message under this id but will not
            // answer it again (replay window/budget spent), or the id was reused
            // with different text. Neither charged anything. A fresh id is a
            // genuinely new attempt, so send once more with it.
            if (!requestId || !isAtlasRequestIdRejected(sendError)) throw sendError;
            throwIfRequestCancelled(opts?.signal);
            atlasChatCall = await sendAtlasTurn(newAtlasRequestId());
        }
        const { result: raw, data: atlasChatData } = atlasChatCall;

        // Robustly extract JSON — handles code fences, leading/trailing text, and nested braces
        let jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();

        // If Gemini wraps the JSON in surrounding text, extract just the JSON object
        const firstBrace = jsonStr.indexOf('{');
        const lastBrace = jsonStr.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
        }

        let parsed: any;
        try {
            parsed = JSON.parse(jsonStr);
        } catch {
            // If JSON parse still fails, return what Gemini actually said as a plain chat
            if (__DEV__) console.warn('[Atlas] JSON parse failed, raw:', raw.substring(0, 300));
            return {
                type: 'chat',
                text_reply: completeSpendingBreakdown(sanitizeReplyText(raw), userMessage, persona === 'atlas' ? selectSpendingReview(userMessage, context.spending_review, context.spending_review_three_months) : undefined),
                simulation_data: null,
                action_proposal: null,
                places_data: normalizeNearbyPlacesData(atlasChatData?.places_data),
                nearby_free_try: atlasChatData?.nearby_free_try === 'spent' ? 'spent' : null,
                solon_swearing: persona === 'solon' ? parseSolonSwearing(atlasChatData?.solon_swearing) : null,
                reply_language: turnLanguage.code,
            };
        }

        // Guard against the AI nesting JSON inside text_reply itself
        const cleanReply = completeSpendingBreakdown(
            sanitizeReplyText(String(parsed.text_reply ?? '')), userMessage,
            persona === 'atlas' && (!parsed.type || parsed.type === 'chat') ? selectSpendingReview(userMessage, context.spending_review, context.spending_review_three_months) : undefined,
        );

        const responseType: AtlasResponse['type'] =
            parsed.type === 'simulation' ? 'simulation'
            : parsed.type === 'cascade' ? 'cascade'
            : parsed.type === 'affordability' ? 'affordability'
            : parsed.type === 'complaint' ? 'complaint'
            : 'chat';

        const parsedSimulation = parsed.simulation_data
            ? {
                is_affordable: Boolean(parsed.simulation_data.is_affordable),
                impact_summary: String(parsed.simulation_data.impact_summary ?? ''),
                impact_amount: Number(parsed.simulation_data.impact_amount ?? 0),
                monthly_requirement: Number(parsed.simulation_data.monthly_requirement ?? 0),
                fund_name: String(parsed.simulation_data.fund_name ?? ''),
                suggested_action: parsed.simulation_data.suggested_action === 'Adjust Budget'
                    ? 'Adjust Budget' as const
                    : 'Create Sinking Fund' as const,
            }
            : null;
        const verifiedPurchase = responseType === 'simulation' && parsedSimulation && verifiedPurchaseProjection
            ? buildVerifiedPurchaseVerdict(
                verifiedPurchaseProjection,
                context.wallet_balance,
                context.monthly_income,
                context.currency_code,
            )
            : null;

        return {
            type: responseType,
            text_reply: cleanReply,
            simulation_data: parsedSimulation
                ? {
                    ...parsedSimulation,
                    ...(verifiedPurchase ?? {}),
                }
                : null,
            cascade_data: responseType === 'cascade' && parsed.cascade_data
                ? {
                    total_income: Number(parsed.cascade_data.total_income ?? 0),
                    steps: Array.isArray(parsed.cascade_data.steps)
                        ? parsed.cascade_data.steps.map((s: any) => ({
                            envelope: s?.envelope ?? 'safe-to-spend',
                            label: String(s?.label ?? ''),
                            amount: Number(s?.amount ?? 0),
                            delta: s?.delta != null ? Number(s.delta) : undefined,
                        }))
                        : [],
                    remaining: Number(parsed.cascade_data.remaining ?? 0),
                    scenario_label: parsed.cascade_data.scenario_label
                        ? String(parsed.cascade_data.scenario_label)
                        : undefined,
                    is_sustainable: Boolean(parsed.cascade_data.is_sustainable ?? true),
                }
                : null,
            affordability_data: responseType === 'affordability' && parsed.affordability_data
                ? {
                    price: parsed.affordability_data.price != null
                        ? Number(parsed.affordability_data.price)
                        : null,
                    item_query: parsed.affordability_data.item_query != null
                        ? String(parsed.affordability_data.item_query)
                        : null,
                    item_label: parsed.affordability_data.item_label != null
                        ? String(parsed.affordability_data.item_label)
                        : null,
                }
                : null,
            complaint_data: responseType === 'complaint' && parsed.complaint_data
                ? {
                    issue_type: String(parsed.complaint_data.issue_type ?? 'other'),
                    merchant: parsed.complaint_data.merchant != null ? String(parsed.complaint_data.merchant) : null,
                    amount: parsed.complaint_data.amount != null ? Number(parsed.complaint_data.amount) : null,
                    suggested_description: parsed.complaint_data.suggested_description != null ? String(parsed.complaint_data.suggested_description) : null,
                  }
                : null,
            // Atlas Nearby — sourced from the response body's sibling field
            // (not the text envelope), present only when the server actually
            // ran a Places search this turn. Normalized/validated so a
            // malformed venue never reaches PlacesCard.
            places_data: normalizeNearbyPlacesData(atlasChatData?.places_data),
            nearby_free_try: atlasChatData?.nearby_free_try === 'spent' ? 'spent' : null,
            // Atlas memory: validated, client-only (never stored in chat_history).
            // Read from the envelope, or the response body's sibling field; only
            // for a turn that asked for memory, so no other path can surface it. Solon
            // only READS memory: a memory receipt on a Solon reply is never shown.
            ...(memoryTurn && persona === 'atlas'
                ? (() => {
                    const memory = parseMemoryEnvelope(parsed.memory ?? atlasChatData?.memory);
                    return memory ? { memory, memory_turn_ref: memoryTurn.turnRef } : {};
                })()
                : {}),
            // Re-validated from the raw envelope — a malformed proposal becomes
            // null (no card) rather than a half-formed write. The wallet
            // currency sets the amount cap (NGN allows up to 100,000,000).
            action_proposal: parseActionProposal(parsed.action_proposal, context.currency_code),
            // Solon's decision tag. Atlas never carries one (the server strips
            // it), and a malformed value renders no tag rather than a wrong one.
            verdict: persona === 'solon' ? parseSolonVerdict(parsed.verdict) : null,
            // Passed through raw: lib/affordabilityResult.ts validates it at
            // the render site. Only a client declaring affordability_result.v1
            // is ever sent one.
            affordability_result: parsed.affordability_result ?? null,
            // A sibling of the envelope, set by the server (never the model).
            solon_swearing: persona === 'solon' ? parseSolonSwearing(atlasChatData?.solon_swearing) : null,
            // The server answers in the profile language (English lock for
            // English users) and ignores "reply in X" requests, so the voice
            // must speak the language the reply is actually written in.
            reply_language: turnLanguage.code,
        };
    } catch (error: any) {
        // A stopped wait is the caller's decision, not a failure: no friendly
        // error reply, no Sentry report.
        throwIfRequestCancelled(opts?.signal);
        if (error?.name === 'AbortError') throw error;
        if (__DEV__) console.warn(`[${persona === 'solon' ? 'Solon' : 'Atlas'}] Error: ${error.message}`);
        const msg = error.message ?? '';
        // Quota is a control-flow signal the caller unwinds on, not a failure.
        if (msg === 'ATLAS_QUOTA') throw error;

        const errorReply = buildAtlasErrorReply(msg, persona, error?.status);

        // Report the UNDERLYING error before it is swapped for friendly copy —
        // expected states (rate limit / Pro gate / offline) are filtered inside.
        reportAiError(error, { action: 'atlas_chat', persona });

        // Voice has no bubble to put a friendly sentence in, and the call loop
        // must not have to string-match one to know the turn failed. Throw a
        // typed error instead; text chat behaviour is unchanged.
        if (opts?.voiceCall === true) {
            const kind: AtlasBrainErrorKind = /timeout|timed out|ATLAS_TIMEOUT|aborted/i.test(msg)
                ? 'timeout'
                : BRAIN_ERROR_KIND_BY_CODE[errorReply.code];
            throw new AtlasBrainError(kind, msg || errorReply.text);
        }

        return errorReply;
    }
};

// ── Subscription Audit ──────────────────────────────────────────────────────

export interface SubscriptionAuditItem {
    merchant: string;
    amount: number;
    category: string;
    verdict: 'keep' | 'cut' | 'renegotiate';
    reason: string;
    alternatives: SubscriptionAlternative[];
    nextStep: string;
}

export interface SubscriptionAuditResult {
    items: SubscriptionAuditItem[];
    goalAccelerator: string;
    totalMonthlyCost: number;
    potentialSavings: number;
}

export const generateSubscriptionAudit = async (
    subscriptions: { merchant: string; amount: number; category: string; cycle: string }[],
    goals: { name: string; target_amount: number; current_amount: number; target_date?: string | null }[],
    currencySymbol: string,
    monthlyIncome: number = 0,
): Promise<SubscriptionAuditResult> => {
    // Cycle-normalized: a yearly sub contributes 1/12th of its billed amount.
    const totalMonthlyCost = subscriptions.reduce((sum, s) => sum + monthlyAmountOf(s), 0);

    try {
        const raw = await invokeGeminiProxy('subscription_audit', {
            subscriptions,
            goals,
            currencySymbol,
            monthlyIncome,
        });

        const jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(jsonStr);

        return {
            items: (Array.isArray(parsed.items) ? parsed.items : []).map((it: any) => ({
                merchant: typeof it?.merchant === 'string' ? it.merchant : '',
                amount: Number(it?.amount) || 0,
                category: typeof it?.category === 'string' ? it.category : '',
                verdict: it?.verdict === 'cut' || it?.verdict === 'renegotiate' ? it.verdict : 'keep',
                reason: typeof it?.reason === 'string' ? it.reason : '',
                alternatives: sanitizeSubscriptionAlternatives(it?.alternatives),
                nextStep: sanitizeNextStep(it?.nextStep),
            })),
            goalAccelerator: parsed.goalAccelerator || '',
            totalMonthlyCost,
            potentialSavings: parsed.potentialSavings || 0,
        };
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Sub Audit Error: ${error.message}`);
        const msg = error.message ?? '';
        let reason = 'Unable to generate audit at this time.';
        if (msg === 'RATE_LIMIT' || msg.includes('429')) reason = 'Rate limit reached. Try again later.';
        else if (msg === 'PRO_REQUIRED') reason = 'Subscription audit requires a Pro subscription.';
        else if (msg === 'AUTH_ERROR') reason = 'Session expired — please sign out and sign back in.';
        else if (msg === 'SERVER_CONFIG') reason = 'AI service is not configured on the server.';
        return {
            items: [],
            goalAccelerator: reason,
            totalMonthlyCost,
            potentialSavings: 0,
        };
    }
};
