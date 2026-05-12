// lib/simulator.ts
// "What-If" Cash-Flow Simulator — Gemini 2.0 Flash × Supabase
//
// Two public exports:
//   fetchUserFinancialContext(userId)  — assembles a complete financial snapshot
//   simulatePurchase(userId, question) — runs the Gemini Time-Travel analysis

import { supabase } from './supabase';
import { invokeAuthedFunction } from './functionAuth';

// ── Types ──────────────────────────────────────────────────────────────────

export interface ObligationSnapshot {
    id: string;
    name: string;
    total_amount: number;
    frequency: string;
    next_due_date: string;         // ISO date e.g. '2026-03-15'
    associated_pot_id: string | null;
}

export interface PotSnapshot {
    id: string;
    name: string;
    amount_locked: number;
}

/** The assembled financial picture passed to Gemini */
export interface FinancialContext {
    wallet_balance: number;
    monthly_income: number;
    currency_symbol: string;
    currency_code: string;
    obligations: ObligationSnapshot[];
    pots: PotSnapshot[];
}

/** The structured verdict returned to the UI */
export interface SimulationResult {
    is_affordable: boolean;
    /** 1-2 sentence mathematical breakdown with named goal impacts */
    impact_summary: string;
    /** Single punchy sentence shown in the UI card */
    ai_whisper: string;
}

/** Returned when we can compute the math locally before Gemini responds */
export interface SimulationMeta {
    true_safe_to_spend: number;
    upcoming_obligations_total: number;
    upcoming_obligations: Pick<ObligationSnapshot, 'name' | 'total_amount' | 'next_due_date'>[];
}

// ── 1. Data Fetcher ────────────────────────────────────────────────────────

/**
 * Assembles a complete, normalised financial snapshot for `userId`
 * from three parallel Supabase queries.
 */
export async function fetchUserFinancialContext(userId: string): Promise<FinancialContext> {
    const [profileRes, obligationsRes, potsRes] = await Promise.all([

        // Profile: wallet balance + income + currency
        supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance, monthly_income, currency_symbol, currency_code')
            .eq('id', userId)
            .single(),

        // All active obligations, sorted soonest-first
        supabase
            .from('obligations')
            .select('id, name, total_amount, frequency, next_due_date, associated_pot_id')
            .eq('user_id', userId)
            .eq('is_active', true)
            .order('next_due_date', { ascending: true }),

        // Savings pots, richest-first. Debt pots are liabilities (amount_locked
        // is principal owed, not cash) and don't belong in a wealth simulator.
        supabase
            .from('pots')
            .select('id, name, amount_locked')
            .eq('user_id', userId)
            .neq('goal_type', 'debt_payoff')
            .order('amount_locked', { ascending: false }),
    ]);

    const profile = profileRes.data;

    // ── Wallet balance with legacy fallback ──────────────────────────────
    const walletBalance = (() => {
        const manual = Number(profile?.manual_wallet_balance);
        if (!isNaN(manual) && manual !== 0) return manual;
        return Number(profile?.wallet_balance) ?? 0;
    })();

    return {
        wallet_balance:  walletBalance,
        monthly_income:  Number(profile?.monthly_income)  ?? 0,
        currency_symbol: profile?.currency_symbol ?? '£',
        currency_code:   profile?.currency_code   ?? 'GBP',

        obligations: (obligationsRes.data ?? []).map(o => ({
            id:                o.id,
            name:              o.name,
            total_amount:      Number(o.total_amount),
            frequency:         o.frequency,
            next_due_date:     o.next_due_date,
            associated_pot_id: o.associated_pot_id,
        })),

        pots: (potsRes.data ?? []).map(p => ({
            id:            p.id,
            name:          p.name,
            amount_locked: Number(p.amount_locked),
        })),
    };
}

// ── 2. Simulate Purchase ───────────────────────────────────────────────────

/**
 * Pre-computes the deterministic math (True Safe-to-Spend, upcoming bills)
 * so Gemini can focus on reasoning and language — not arithmetic.
 */
function buildSimulationMeta(context: FinancialContext): SimulationMeta {
    const today    = new Date();
    today.setHours(0, 0, 0, 0);

    const horizon  = new Date(today);
    horizon.setDate(horizon.getDate() + 30);

    const upcoming = context.obligations.filter(o => {
        const due = new Date(o.next_due_date);
        return due >= today && due <= horizon;
    });

    const upcomingTotal = upcoming.reduce((sum, o) => sum + o.total_amount, 0);

    return {
        true_safe_to_spend:          context.wallet_balance - upcomingTotal,
        upcoming_obligations_total:  upcomingTotal,
        upcoming_obligations:        upcoming.map(o => ({
            name:          o.name,
            total_amount:  o.total_amount,
            next_due_date: o.next_due_date,
        })),
    };
}

/**
 * Passes the user's full financial context and their "what-if" question
 * to Gemini and returns a structured verdict.
 *
 * @param userId       The authenticated Supabase user ID
 * @param userQuestion Natural-language purchase question, e.g. "Can I afford a £400 PS5 next month?"
 */
export async function simulatePurchase(
    userId: string,
    userQuestion: string,
): Promise<SimulationResult> {
    // ── 1. Fetch live data ────────────────────────────────────────────────
    const context = await fetchUserFinancialContext(userId);
    const meta    = buildSimulationMeta(context);
    const cs      = context.currency_symbol;

    // ── 2. Build the Gemini prompt ────────────────────────────────────────
    const contextBlock = JSON.stringify(
        {
            wallet_balance:             `${cs}${context.wallet_balance.toFixed(2)}`,
            monthly_income:             context.monthly_income > 0
                                            ? `${cs}${context.monthly_income.toFixed(2)}`
                                            : 'not provided',
            currency:                   context.currency_code,
            // Pre-computed so Gemini doesn't have to do arithmetic
            true_safe_to_spend:         `${cs}${meta.true_safe_to_spend.toFixed(2)}`,
            upcoming_obligations_30d:   meta.upcoming_obligations.map(o => ({
                name:   o.name,
                amount: `${cs}${o.total_amount.toFixed(2)}`,
                due:    o.next_due_date,
            })),
            upcoming_obligations_total: `${cs}${meta.upcoming_obligations_total.toFixed(2)}`,
            all_future_obligations:     context.obligations
                .filter(o => !meta.upcoming_obligations.some(u => u.name === o.name))
                .map(o => ({
                    name:      o.name,
                    amount:    `${cs}${o.total_amount.toFixed(2)}`,
                    frequency: o.frequency,
                    due:       o.next_due_date,
                })),
            savings_pots:               context.pots.map(p => ({
                name:  p.name,
                saved: `${cs}${p.amount_locked.toFixed(2)}`,
            })),
        },
        null,
        2,
    );

    const systemInstruction = `You are the Stash AI Whisper. Your job is to provide a single, highly contextual financial insight based on the user's current data.
CRITICAL RULE: Do NOT use introductory or concluding phrases. Never say "Here is your audit," "Here is your advice," or "Based on your spending."
Output: Return ONLY the raw insight text itself. Start immediately with the observation or the actionable advice (e.g., "You've spent £40 on coffee this week. Let's lock £10 in savings." or "Your car insurance is due next month, I've adjusted your safe-to-spend.").
ALSO CRITICAL: Respond with ONLY a valid JSON object. Zero markdown, zero code fences, zero extra text.`;

    const prompt = `USER FINANCIAL SNAPSHOT:
${contextBlock}

USER QUESTION:
"${userQuestion}"

ANALYSIS INSTRUCTIONS:
1. TRUE SAFE-TO-SPEND is already calculated above (wallet_balance minus all obligations due within 30 days). Use it directly.
2. Subtract the requested purchase amount from true_safe_to_spend to determine affordability. If the result is >= 0: technically affordable.
3. GOAL IMPACT: For each savings pot, calculate: "If this purchase delays contributions, how many extra months until the pot could reach a reasonable milestone?" Be specific — name the pot and the delay.
4. VERDICT: Choose exactly one: "Yes" (clearly fine), "Yes, but..." (affordable but with a meaningful trade-off), or "No" (not affordable or reckless given obligations).
5. ai_whisper must start with the verdict word ("Yes — ...", "Yes, but...", "No —").

OUTPUT (valid JSON only):
{
  "is_affordable": true or false,
  "impact_summary": "The maths verdict in 1-2 sentences, naming specific goals and amounts.",
  "ai_whisper": "A punchy single sentence for the UI. Start with Yes / Yes, but... / No."
}`;

    // ── 3. Call Gemini via proxy ─────────────────────────────────────────
    try {
        const { data, error } = await invokeAuthedFunction('gemini-proxy', {
            body: { action: 'simulate', payload: { systemInstruction, prompt } },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        const rawText = (data?.result ?? '').trim();
        const jsonStr = rawText.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const parsed  = JSON.parse(jsonStr);

        return {
            is_affordable:  Boolean(parsed.is_affordable),
            impact_summary: String(parsed.impact_summary ?? ''),
            ai_whisper:     String(parsed.ai_whisper     ?? ''),
        };

    } catch (error: any) {
        if (__DEV__) console.error('[Simulator] Gemini error:', error.message);

        if (error.message?.includes('429')) {
            return {
                is_affordable:  false,
                impact_summary: 'Rate limit reached \u2014 please try again in a moment.',
                ai_whisper:     'My circuits are a bit warm right now. Try again in a moment.',
            };
        }

        return {
            is_affordable:  false,
            impact_summary: 'Unable to run simulation at this time.',
            ai_whisper:     'Something went sideways. Your wallet is safe for now.',
        };
    }
}
