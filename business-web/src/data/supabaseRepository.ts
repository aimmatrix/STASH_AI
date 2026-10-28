import type { SupabaseClient } from '@supabase/supabase-js';
import type { BusinessInputs, KnownState, NextActionKind, Obligation, ReviewOutcome } from '@business';
import type { Business, BusinessRepository, Decision, EntityType, WeeklyReview } from './types';

/* Row shapes as stored (supabase/migrations/20261028000000_business_workspace.sql). */
interface BusinessRow {
    id: string;
    trading_name: string;
    entity_type: EntityType;
    currency: 'GBP';
    bills_state: KnownState;
    reserves_state: KnownState;
    buffer_pence: number | null;
    created_at: string;
}

interface DecisionRow {
    id: string;
    business_id: string;
    created_at: string;
    label: string;
    amount_pence: number;
    decision_date: string;
    repeat: 'none' | 'monthly';
    fits: boolean;
    headroom_after_pence: number;
    first_shortfall_date: string | null;
    calculated_on: string;
    calc_version: string;
    inputs_fingerprint: string;
    explanation: string[];
}

interface ReviewRow {
    id: string;
    business_id: string;
    created_at: string;
    reviewed_on: string;
    uncommitted_pence: number | null;
    first_shortfall_date: string | null;
    action_kind: NextActionKind;
    action_title: string;
    outcome: ReviewOutcome;
    calc_version: string;
    inputs_fingerprint: string;
}

function toReview(r: ReviewRow): WeeklyReview {
    return {
        id: r.id,
        businessId: r.business_id,
        createdAt: r.created_at,
        reviewedOn: r.reviewed_on,
        uncommittedPence: r.uncommitted_pence,
        firstShortfallDate: r.first_shortfall_date,
        actionKind: r.action_kind,
        actionTitle: r.action_title,
        outcome: r.outcome,
        calcVersion: r.calc_version,
        inputsFingerprint: r.inputs_fingerprint,
    };
}

function toBusiness(r: BusinessRow): Business {
    return { id: r.id, tradingName: r.trading_name, entityType: r.entity_type, currency: 'GBP', createdAt: r.created_at };
}

function toDecision(r: DecisionRow): Decision {
    return {
        id: r.id,
        businessId: r.business_id,
        createdAt: r.created_at,
        label: r.label,
        amountPence: r.amount_pence,
        date: r.decision_date,
        repeat: r.repeat,
        fits: r.fits,
        headroomAfterPence: r.headroom_after_pence,
        firstShortfallDate: r.first_shortfall_date,
        calculatedOn: r.calculated_on,
        calcVersion: r.calc_version,
        inputsFingerprint: r.inputs_fingerprint,
        explanation: r.explanation,
    };
}

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
    if (res.error) throw new Error(res.error.message);
    return res.data as T;
}

/**
 * Supabase adapter. Every query runs as the signed-in user, so row-level
 * security (membership of the business) decides what is visible; a business id
 * from another account simply returns nothing.
 */
export class SupabaseRepository implements BusinessRepository {
    readonly mode = 'supabase' as const;
    constructor(private readonly db: SupabaseClient) {}

    async listBusinesses(): Promise<Business[]> {
        const rows = must(await this.db.from('businesses').select('*').eq('status', 'active').order('created_at'));
        return (rows as BusinessRow[]).map(toBusiness);
    }

    async createBusiness(input: { tradingName: string; entityType: EntityType }): Promise<Business> {
        const id = must(await this.db.rpc('create_business', { p_trading_name: input.tradingName, p_entity_type: input.entityType })) as string;
        const created = await this.getBusiness(id);
        if (!created) throw new Error('The business was created but could not be read back.');
        return created;
    }

    async getBusiness(id: string): Promise<Business | null> {
        if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
        const row = must(await this.db.from('businesses').select('*').eq('id', id).maybeSingle());
        return row ? toBusiness(row as BusinessRow) : null;
    }

    async loadInputs(businessId: string): Promise<BusinessInputs> {
        const [biz, balance, reserves, obligations] = await Promise.all([
            this.db.from('businesses').select('*').eq('id', businessId).single(),
            this.db.from('balance_snapshots').select('*').eq('business_id', businessId).eq('status', 'current').maybeSingle(),
            this.db.from('reserves').select('*').eq('business_id', businessId).eq('status', 'active').order('created_at'),
            this.db.from('obligations').select('*').eq('business_id', businessId).neq('status', 'removed').order('due_date'),
        ]);
        const b = must(biz) as BusinessRow;
        const bal = must(balance) as { id: string; amount_pence: number; currency: string; as_of: string } | null;
        return {
            currency: b.currency,
            balance: bal ? { id: bal.id, amountPence: bal.amount_pence, currency: bal.currency, asOf: bal.as_of } : null,
            billsState: b.bills_state,
            reservesState: b.reserves_state,
            bufferPence: b.buffer_pence,
            reserves: (must(reserves) as { id: string; label: string; amount_pence: number; currency: string }[]).map((r) => ({ id: r.id, label: r.label, amountPence: r.amount_pence, currency: r.currency })),
            obligations: (must(obligations) as Record<string, never>[]).map(
                (o): Obligation => ({
                    id: o.id,
                    direction: o.direction,
                    label: o.label,
                    amountPence: o.amount_pence,
                    currency: o.currency,
                    dueDate: o.due_date,
                    repeat: o.repeat,
                    nature: o.nature,
                    confirmed: o.confirmed,
                    status: o.status,
                    duplicateOf: o.duplicate_of,
                    distinctFrom: o.distinct_from,
                    reserveId: o.reserve_id,
                }),
            ),
        };
    }

    async saveInputs(businessId: string, inputs: BusinessInputs): Promise<void> {
        must(await this.db.rpc('save_business_inputs', { p_business_id: businessId, p_inputs: inputs }));
    }

    async listDecisions(businessId: string): Promise<Decision[]> {
        const rows = must(await this.db.from('decisions').select('*').eq('business_id', businessId).eq('status', 'saved').order('created_at', { ascending: false }));
        return (rows as DecisionRow[]).map(toDecision);
    }

    async saveDecision(d: Omit<Decision, 'id' | 'createdAt'>): Promise<Decision> {
        const row = must(
            await this.db
                .from('decisions')
                .insert({
                    business_id: d.businessId,
                    label: d.label,
                    amount_pence: d.amountPence,
                    decision_date: d.date,
                    repeat: d.repeat,
                    fits: d.fits,
                    headroom_after_pence: d.headroomAfterPence,
                    first_shortfall_date: d.firstShortfallDate,
                    calculated_on: d.calculatedOn,
                    calc_version: d.calcVersion,
                    inputs_fingerprint: d.inputsFingerprint,
                    explanation: d.explanation,
                })
                .select('*')
                .single(),
        );
        return toDecision(row as unknown as DecisionRow);
    }

    async listReviews(businessId: string): Promise<WeeklyReview[]> {
        const rows = must(await this.db.from('weekly_reviews').select('*').eq('business_id', businessId).eq('status', 'saved').order('created_at', { ascending: false }));
        return (rows as ReviewRow[]).map(toReview);
    }

    async saveReview(r: Omit<WeeklyReview, 'id' | 'createdAt'>): Promise<WeeklyReview> {
        const row = must(
            await this.db
                .from('weekly_reviews')
                .insert({
                    business_id: r.businessId,
                    reviewed_on: r.reviewedOn,
                    uncommitted_pence: r.uncommittedPence,
                    first_shortfall_date: r.firstShortfallDate,
                    action_kind: r.actionKind,
                    action_title: r.actionTitle,
                    outcome: r.outcome,
                    calc_version: r.calcVersion,
                    inputs_fingerprint: r.inputsFingerprint,
                })
                .select('*')
                .single(),
        );
        return toReview(row as unknown as ReviewRow);
    }
}
