import type { SupabaseClient } from '@supabase/supabase-js';
import type { BusinessInputs, InvoiceInfo, KnownState, MoneyRecord, NextActionKind, Obligation, RecordDirection, RecordKind, RecordSource, ReviewOutcome } from '@business';
import type { Business, BusinessDetails, BusinessPatch, BusinessRepository, Decision, EntityType, VatStatus, WeeklyReview } from './types';

/* Row shapes as stored (supabase/migrations/20261028000000_business_workspace.sql,
   20261028020000_records_invoices_details.sql). */
interface BusinessRow {
    id: string;
    trading_name: string;
    entity_type: EntityType;
    currency: 'GBP';
    bills_state: KnownState;
    reserves_state: KnownState;
    buffer_pence: number | null;
    created_at: string;
    legal_name: string | null;
    year_end: string | null;
    vat_status: VatStatus | null;
    vat_number: string | null;
    accountant_name: string | null;
    accountant_email: string | null;
}

interface ObligationRow {
    id: string;
    direction: Obligation['direction'];
    label: string;
    amount_pence: number;
    currency: string;
    due_date: string;
    repeat: Obligation['repeat'];
    nature: Obligation['nature'];
    confirmed: boolean;
    status: Obligation['status'];
    duplicate_of: string | null;
    distinct_from: string[];
    reserve_id: string | null;
    invoice_customer: string | null;
    invoice_number: string | null;
    invoice_issued_on: string | null;
    invoice_due_on: string | null;
    invoice_reminders_sent: string[] | null;
    invoice_received_on: string | null;
}

interface MoneyRecordRow {
    id: string;
    business_id: string;
    record_date: string;
    label: string;
    amount_pence: number;
    currency: string;
    direction: RecordDirection;
    kind: RecordKind;
    category: string;
    source: RecordSource;
    is_cash: boolean;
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

function toDetails(r: BusinessRow): BusinessDetails {
    const d: BusinessDetails = {};
    if (r.legal_name !== null) d.legalName = r.legal_name;
    if (r.year_end !== null) d.yearEnd = r.year_end;
    if (r.vat_status !== null) d.vatStatus = r.vat_status;
    if (r.vat_number !== null) d.vatNumber = r.vat_number;
    if (r.accountant_name !== null) d.accountantName = r.accountant_name;
    if (r.accountant_email !== null) d.accountantEmail = r.accountant_email;
    return d;
}

/** Blank text is unknown, stored as null (the columns refuse empty strings). */
const textOrNull = (v: string | null | undefined) => (v === undefined || v === null || v.trim() === '' ? null : v.trim());

/** The whole details object replaces what was stored; a missing field is cleared. */
function fromDetails(d: BusinessDetails): Partial<BusinessRow> {
    return {
        legal_name: textOrNull(d.legalName),
        year_end: textOrNull(d.yearEnd),
        vat_status: d.vatStatus ?? null,
        vat_number: textOrNull(d.vatNumber),
        accountant_name: textOrNull(d.accountantName),
        accountant_email: textOrNull(d.accountantEmail),
    };
}

/* Supabase never stores founding access (plan §6.10): only the demo carries one. */
function toBusiness(r: BusinessRow): Business {
    return { id: r.id, tradingName: r.trading_name, entityType: r.entity_type, currency: 'GBP', createdAt: r.created_at, details: toDetails(r) };
}

/* Customer, number and both dates are stored together or not at all (obligations_invoice_complete). */
function toInvoice(o: ObligationRow): InvoiceInfo | null {
    if (o.invoice_customer === null || o.invoice_number === null || o.invoice_issued_on === null || o.invoice_due_on === null) return null;
    return {
        customer: o.invoice_customer,
        number: o.invoice_number,
        issuedOn: o.invoice_issued_on,
        dueOn: o.invoice_due_on,
        remindersSent: o.invoice_reminders_sent ?? [],
        receivedOn: o.invoice_received_on,
    };
}

function toObligation(o: ObligationRow): Obligation {
    return {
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
        invoice: toInvoice(o),
    };
}

function toRecord(r: MoneyRecordRow): MoneyRecord {
    return {
        id: r.id,
        date: r.record_date,
        label: r.label,
        amountPence: r.amount_pence,
        currency: r.currency,
        direction: r.direction,
        kind: r.kind,
        category: r.category,
        source: r.source,
        cash: r.is_cash,
    };
}

/** The editable columns of a money record (business, creator and status are set elsewhere). */
function fromRecord(r: MoneyRecord) {
    return {
        record_date: r.date,
        label: r.label.trim(),
        amount_pence: r.amountPence,
        currency: r.currency,
        direction: r.direction,
        kind: r.kind,
        category: r.category.trim(),
        source: r.source,
        is_cash: r.cash ?? false,
    };
}

const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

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
            obligations: (must(obligations) as ObligationRow[]).map(toObligation),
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

    async updateBusiness(id: string, patch: BusinessPatch): Promise<Business> {
        const row: Partial<BusinessRow> & { updated_at?: string } = {};
        if (patch.tradingName !== undefined) row.trading_name = patch.tradingName.trim();
        if (patch.entityType !== undefined) row.entity_type = patch.entityType;
        if (patch.details !== undefined) Object.assign(row, fromDetails(patch.details));
        if (Object.keys(row).length === 0) {
            const current = await this.getBusiness(id);
            if (!current) throw new Error('Business not found');
            return current;
        }
        row.updated_at = new Date().toISOString();
        // RLS: a business you are not a member of matches no row, so nothing changes.
        const updated = must(await this.db.from('businesses').update(row).eq('id', id).select('*').maybeSingle());
        if (!updated) throw new Error('Business not found');
        return toBusiness(updated as BusinessRow);
    }

    async listRecords(businessId: string): Promise<MoneyRecord[]> {
        const rows = must(
            await this.db
                .from('money_records')
                .select('*')
                .eq('business_id', businessId)
                .eq('status', 'active')
                .order('record_date', { ascending: false })
                .order('created_at', { ascending: false }),
        );
        return (rows as MoneyRecordRow[]).map(toRecord);
    }

    async addRecords(businessId: string, records: MoneyRecord[]): Promise<void> {
        if (records.length === 0) return;
        // One multi-row insert is one statement, so it is all or none. Every row
        // carries the same keys: PostgREST nulls a key that only some rows have.
        const rows = records.map((r) => ({ id: isUuid(r.id) ? r.id : crypto.randomUUID(), business_id: businessId, ...fromRecord(r) }));
        must(await this.db.from('money_records').insert(rows));
    }

    async updateRecord(businessId: string, record: MoneyRecord): Promise<void> {
        const rows = must(
            await this.db
                .from('money_records')
                .update({ ...fromRecord(record), updated_at: new Date().toISOString() })
                .eq('business_id', businessId)
                .eq('id', record.id)
                .eq('status', 'active')
                .select('id'),
        );
        if ((rows as unknown[]).length === 0) throw new Error('Record not found');
    }

    /** Kept as a removed row for the audit trail (like bills); never listed or counted again. */
    async deleteRecord(businessId: string, recordId: string): Promise<void> {
        if (!isUuid(recordId)) return;
        must(
            await this.db
                .from('money_records')
                .update({ status: 'removed', updated_at: new Date().toISOString() })
                .eq('business_id', businessId)
                .eq('id', recordId),
        );
    }
}
