import { invokeAuthedFunction } from './functionAuth';
// lib/financialPersonality.ts
//
// Client access to the Financial Personality engine (Phase 1: understanding).
//
// - fetchFinancialPersonality()  → read the Pro-gated RPC (null = not entitled)
// - refreshFinancialPersonality() → ask the edge fn to (re)compute on demand
// - getAtlasPersonalityContext()  → cached, compact shape injected into the
//   Atlas/Solon system prompt so the assistant speaks like it knows the user.
//
// Types here are intentionally redeclared (not imported from the Deno
// _shared/personality module) so the RN typecheck stays decoupled from the edge
// runtime. They mirror the DB columns written by personality-engine.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { isProRequiredError } from './functionsErrorInfo';

export type Archetype =
    | 'steady_saver'
    | 'tight_planner'
    | 'free_spender'
    | 'impulse_prone'
    | 'feast_or_famine'
    | 'balanced_builder'
    | 'comeback_saver'
    | 'getting_started';

export type SavingsDiscipline = 'strong' | 'building' | 'at_risk' | 'unknown';
export type IncomeVolatility = 'steady' | 'variable' | 'irregular' | 'unknown';
export type TrendDirection = 'up' | 'down' | 'flat';

export interface OverspendTrigger {
    type: string;
    label: string;
    detail: string;
    score: number;
}

export interface SpendingBaseline {
    category: string;
    mean_monthly: number;
    stddev_monthly: number;
    last_month_amount: number;
    sample_count: number;
    trend: TrendDirection;
    trend_pct: number;
    forecast?: SpendingForecast;
}

export interface SpendingForecast {
    target_month: string;
    expected_amount: number;
    lower_amount: number;
    upper_amount: number;
    method: 'level' | 'trend' | 'seasonal';
    confidence: 'low' | 'medium' | 'high';
    sample_months: number;
    backtest_mae: number | null;
}

/** Reject corrupt forecast metadata; the historical baseline remains usable. */
export function coerceSpendingForecast(raw: unknown): SpendingForecast | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const value = raw as Record<string, unknown>;
    const amount = (candidate: unknown): candidate is number => typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0;
    if (typeof value.target_month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value.target_month)) return undefined;
    if (!amount(value.expected_amount) || !amount(value.lower_amount) || !amount(value.upper_amount)) return undefined;
    if (value.lower_amount > value.expected_amount || value.upper_amount < value.expected_amount) return undefined;
    if (!['level', 'trend', 'seasonal'].includes(String(value.method)) || !['low', 'medium', 'high'].includes(String(value.confidence))) return undefined;
    if (!amount(value.sample_months) || !Number.isInteger(value.sample_months) || value.sample_months < 1 || value.sample_months > 36) return undefined;
    if (value.backtest_mae !== null && !amount(value.backtest_mae)) return undefined;
    return {
        target_month: value.target_month,
        expected_amount: value.expected_amount,
        lower_amount: value.lower_amount,
        upper_amount: value.upper_amount,
        method: value.method as SpendingForecast['method'],
        confidence: value.confidence as SpendingForecast['confidence'],
        sample_months: value.sample_months,
        backtest_mae: value.backtest_mae,
    };
}

export interface MoneyFormComponents {
    savings: number | null;
    stability: number | null;
    control: number | null;
}

export type MoneyFormBand = 'peak' | 'solid' | 'building' | 'strained' | 'reset' | 'learning';

export const MONEY_FORM_BAND_META: Record<MoneyFormBand, { label: string; color: string }> = {
    peak: { label: 'Peak', color: '#10B981' },
    solid: { label: 'Solid', color: '#10B981' },
    building: { label: 'Building', color: '#F59E0B' },
    strained: { label: 'Strained', color: '#F97316' },
    reset: { label: 'Reset', color: '#EF4444' },
    learning: { label: 'Learning', color: '#64748B' },
};

export interface FinancialPersonality {
    user_id?: string;
    archetype: Archetype;
    archetype_confidence: number;
    money_form_score: number | null;
    money_form_components: MoneyFormComponents;
    summary: string | null;
    top_category: string | null;
    top_category_monthly: number;
    savings_rate: number;
    savings_discipline: SavingsDiscipline;
    income_volatility: IncomeVolatility;
    overspend_triggers: OverspendTrigger[];
    traits: Record<string, number>;
    data_points: number;
    months_observed: number;
    currency_symbol: string | null;
    computed_at: string;
}

export interface PersonalityBundle {
    /** null = entitled (Pro) but not yet computed — caller should refresh. */
    personality: FinancialPersonality | null;
    baselines: SpendingBaseline[];
}

/** Display metadata for each archetype. `label` is a UI string (auto-translated
 *  by the <Text> wrapper when added to the supplemental dictionary). */
export const ARCHETYPE_META: Record<
    Archetype,
    { label: string; emoji: string; color: string; tagline: string }
> = {
    steady_saver: { label: 'Steady Saver', emoji: '🌱', color: '#10B981', tagline: 'Consistent, and you keep some back.' },
    tight_planner: { label: 'Tight Planner', emoji: '🎯', color: '#0EA5E9', tagline: 'Disciplined and focused.' },
    free_spender: { label: 'Free Spender', emoji: '🎈', color: '#F59E0B', tagline: 'You enjoy your money.' },
    impulse_prone: { label: 'Impulse Spender', emoji: '⚡', color: '#EF4444', tagline: 'Quick decisions cost you.' },
    feast_or_famine: { label: 'Feast or Famine', emoji: '🌊', color: '#8B5CF6', tagline: 'Your spending swings.' },
    balanced_builder: { label: 'Balanced Builder', emoji: '⚖️', color: '#14B8A6', tagline: 'A healthy mix.' },
    comeback_saver: { label: 'Comeback Saver', emoji: '📈', color: '#22C55E', tagline: 'Heading the right way.' },
    getting_started: { label: 'Getting Started', emoji: '🔍', color: '#64748B', tagline: 'Still learning your habits.' },
};

export function archetypeMeta(a: Archetype | string | null | undefined) {
    if (a && a in ARCHETYPE_META) return ARCHETYPE_META[a as Archetype];
    return ARCHETYPE_META.getting_started;
}

export function moneyFormBand(score: number | null | undefined): MoneyFormBand {
    if (score == null || !Number.isFinite(score)) return 'learning';
    if (score >= 85) return 'peak';
    if (score >= 70) return 'solid';
    if (score >= 50) return 'building';
    if (score >= 30) return 'strained';
    return 'reset';
}

export function moneyFormConfidenceLabel(
    personality: Pick<FinancialPersonality, 'archetype_confidence' | 'months_observed' | 'data_points'>,
): 'Early read' | 'Settling in' | 'Solid read' {
    if (
        personality.archetype_confidence >= 0.75
        && personality.months_observed >= 3
        && personality.data_points >= 20
    ) return 'Solid read';
    if (personality.archetype_confidence >= 0.55 && personality.months_observed >= 2) return 'Settling in';
    return 'Early read';
}

function coerceMoneyFormComponents(raw: unknown): MoneyFormComponents {
    const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    const scoreOrNull = (value: unknown): number | null => {
        const n = Number(value);
        return value != null && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
    };
    return {
        savings: scoreOrNull(r.savings),
        stability: scoreOrNull(r.stability),
        control: scoreOrNull(r.control),
    };
}

export function coerceFinancialPersonality(raw: unknown): FinancialPersonality | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (!r.archetype) return null;
    const rawScore = r.money_form_score;
    const parsedScore = Number(rawScore);
    return {
        user_id: typeof r.user_id === 'string' ? r.user_id : undefined,
        archetype: r.archetype as Archetype,
        archetype_confidence: Number(r.archetype_confidence ?? 0),
        money_form_score: rawScore != null && Number.isFinite(parsedScore)
            ? Math.round(Math.max(0, Math.min(100, parsedScore)))
            : null,
        money_form_components: coerceMoneyFormComponents(r.money_form_components),
        summary: typeof r.summary === 'string' ? r.summary : null,
        top_category: typeof r.top_category === 'string' ? r.top_category : null,
        top_category_monthly: Number(r.top_category_monthly ?? 0),
        savings_rate: Number(r.savings_rate ?? 0),
        savings_discipline: (r.savings_discipline as SavingsDiscipline) ?? 'unknown',
        income_volatility: (r.income_volatility as IncomeVolatility) ?? 'unknown',
        overspend_triggers: Array.isArray(r.overspend_triggers) ? (r.overspend_triggers as OverspendTrigger[]) : [],
        traits: (r.traits && typeof r.traits === 'object' ? (r.traits as Record<string, number>) : {}),
        data_points: Number(r.data_points ?? 0),
        months_observed: Number(r.months_observed ?? 0),
        currency_symbol: typeof r.currency_symbol === 'string' ? r.currency_symbol : null,
        computed_at: typeof r.computed_at === 'string' ? r.computed_at : '',
    };
}

function coerceBaselines(raw: unknown): SpendingBaseline[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .map((b): SpendingBaseline | null => {
            if (!b || typeof b !== 'object') return null;
            const r = b as Record<string, unknown>;
            if (typeof r.category !== 'string') return null;
            return {
                category: r.category,
                mean_monthly: Number(r.mean_monthly ?? 0),
                stddev_monthly: Number(r.stddev_monthly ?? 0),
                last_month_amount: Number(r.last_month_amount ?? 0),
                sample_count: Number(r.sample_count ?? 0),
                trend: (r.trend as TrendDirection) ?? 'flat',
                trend_pct: Number(r.trend_pct ?? 0),
                forecast: coerceSpendingForecast(r.forecast),
            };
        })
        .filter((x): x is SpendingBaseline => x !== null);
}

function parseBundle(data: unknown): PersonalityBundle | null {
    // RPC returns NULL for non-Pro accounts.
    if (data == null) return null;
    const obj = typeof data === 'object' ? (data as Record<string, unknown>) : {};
    return {
        personality: coerceFinancialPersonality(obj.personality),
        baselines: coerceBaselines(obj.baselines),
    };
}

/**
 * Read the caller's personality via the Pro-gated RPC.
 * Returns null when the account is not entitled (free) — callers should treat
 * that as "show the locked teaser", NOT as an error.
 */
export async function fetchFinancialPersonality(): Promise<PersonalityBundle | null> {
    try {
        const { data, error } = await supabase.rpc('get_financial_personality');
        if (error) return null;
        return parseBundle(data);
    } catch {
        return null;
    }
}

/**
 * Ask the edge function to (re)compute the caller's personality now.
 * Returns the freshly-computed bundle, or null if the account is not Pro / the
 * call failed. Never throws.
 */
export async function refreshFinancialPersonality(): Promise<PersonalityBundle | null> {
    try {
        const { data, error } = await supabase.functions.invoke('personality-engine', { body: {} });
        if (error) {
            if (await isProRequiredError(error)) return null;
            return null;
        }
        return parseBundle(data);
    } catch {
        return null;
    }
}

/* ------------------------------------------------------------------ *
 * Habit drift (Phase 2) — "your spending habits changed". Read the
 * Pro-gated active-drift events + let the user mark them seen/dismissed.
 * ------------------------------------------------------------------ */

export type DriftDirection = 'up' | 'down';
export type DriftSeverity = 'info' | 'watch' | 'high';

export interface DriftEvent {
    id: string;
    category: string;
    period_key: string;
    direction: DriftDirection;
    severity: DriftSeverity;
    baseline_monthly: number;
    projected_monthly: number;
    current_to_date: number;
    pct_change: number;
    message: string | null;
    status: string;
    created_at: string;
}

function coerceDriftEvents(raw: unknown): DriftEvent[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .map((e): DriftEvent | null => {
            if (!e || typeof e !== 'object') return null;
            const r = e as Record<string, unknown>;
            if (typeof r.id !== 'string' || typeof r.category !== 'string') return null;
            return {
                id: r.id,
                category: r.category,
                period_key: typeof r.period_key === 'string' ? r.period_key : '',
                direction: (r.direction as DriftDirection) ?? 'up',
                severity: (r.severity as DriftSeverity) ?? 'info',
                baseline_monthly: Number(r.baseline_monthly ?? 0),
                projected_monthly: Number(r.projected_monthly ?? 0),
                current_to_date: Number(r.current_to_date ?? 0),
                pct_change: Number(r.pct_change ?? 0),
                message: typeof r.message === 'string' ? r.message : null,
                status: typeof r.status === 'string' ? r.status : 'new',
                created_at: typeof r.created_at === 'string' ? r.created_at : '',
            };
        })
        .filter((x): x is DriftEvent => x !== null);
}

/**
 * Active habit-drift events for the caller (Pro-gated). Returns null when the
 * account isn't entitled (treat as "no drift surface"), or [] when there's
 * nothing currently drifting. Never throws.
 */
export async function fetchPersonalityDrift(): Promise<DriftEvent[] | null> {
    try {
        const { data, error } = await supabase.rpc('get_personality_drift');
        if (error) return null;
        if (data == null) return null; // not entitled
        return coerceDriftEvents(data);
    } catch {
        return null;
    }
}

/** Mark a drift event seen/dismissed (own rows only). Returns success. */
export async function setDriftStatus(eventId: string, status: 'seen' | 'dismissed'): Promise<boolean> {
    try {
        const { data, error } = await supabase.rpc('set_drift_event_status', {
            p_event_id: eventId,
            p_status: status,
        });
        return !error && data === true;
    } catch {
        return false;
    }
}

/* ------------------------------------------------------------------ *
 * Warm AI summary for the card. The engine already stores a solid
 * templated summary; this upgrades it to a friendlier, localized one via
 * gemini-proxy, cached per computed_at so it's a one-off call. Best-effort:
 * returns null on any failure and the caller keeps the templated summary.
 * ------------------------------------------------------------------ */

export async function getPersonalitySummaryAI(
    personality: FinancialPersonality | null,
): Promise<string | null> {
    if (!personality || personality.archetype === 'getting_started') return null;
    const cacheKey = `@stashai:personality_ai_summary:${personality.computed_at}`;
    try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) return cached;
    } catch {
        // ignore cache read failures
    }

    const personality_context = {
        archetype_label: archetypeMeta(personality.archetype).label,
        biggest_expense: personality.top_category,
        biggest_expense_monthly: personality.top_category_monthly,
        savings_discipline: personality.savings_discipline,
        savings_rate: personality.savings_rate,
        income_volatility: personality.income_volatility,
        overspend_triggers: (personality.overspend_triggers ?? []).map((t) => ({ label: t.label, detail: t.detail })),
        currency_symbol: personality.currency_symbol ?? '$',
        months_observed: personality.months_observed,
    };

    try {
        const { data, error } = await invokeAuthedFunction('gemini-proxy', {
            body: { action: 'personality_summary', personality_context },
        });
        if (error || !data) return null;
        const raw = (data as { result?: unknown }).result;
        if (typeof raw !== 'string') return null;
        const parsed = JSON.parse(raw.replace(/```json?\s*/gi, '').replace(/```/g, '').trim());
        const summary = parsed && typeof parsed.summary === 'string' ? parsed.summary.trim() : null;
        if (summary) {
            try {
                await AsyncStorage.setItem(cacheKey, summary);
            } catch {
                // ignore cache write failures
            }
        }
        return summary || null;
    } catch {
        return null;
    }
}

/* ------------------------------------------------------------------ *
 * Atlas / Solon injection — a compact, cached personality snapshot the
 * AI personas can speak from. Cached at module level (one user per app
 * session) so a chat turn doesn't hit the DB every message.
 * ------------------------------------------------------------------ */

export interface AtlasPersonality {
    archetype: string;
    archetype_label: string;
    summary: string | null;
    top_category: string | null;
    savings_discipline: string;
    top_triggers: string[];
}

const ATLAS_PERSONALITY_TTL_MS = 5 * 60 * 1000;
let atlasPersonalityCache: { value: AtlasPersonality | null; ts: number } | null = null;

/** Compact personality for the Atlas/Solon prompt. Cached + fail-soft (null). */
export async function getAtlasPersonalityContext(): Promise<AtlasPersonality | null> {
    const now = Date.now();
    if (atlasPersonalityCache && now - atlasPersonalityCache.ts < ATLAS_PERSONALITY_TTL_MS) {
        return atlasPersonalityCache.value;
    }
    let value: AtlasPersonality | null = null;
    try {
        const bundle = await fetchFinancialPersonality();
        const p = bundle?.personality;
        if (p && p.archetype !== 'getting_started') {
            value = {
                archetype: p.archetype,
                archetype_label: archetypeMeta(p.archetype).label,
                summary: p.summary,
                top_category: p.top_category,
                savings_discipline: p.savings_discipline,
                top_triggers: (p.overspend_triggers ?? []).slice(0, 2).map((t) => t.label),
            };
        }
    } catch {
        value = null;
    }
    atlasPersonalityCache = { value, ts: now };
    return value;
}

/** Drop the cache (e.g. after a manual refresh) so the next read is fresh. */
export function clearAtlasPersonalityCache(): void {
    atlasPersonalityCache = null;
}
