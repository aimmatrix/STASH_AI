import type { BusinessInputs, DayKey, MoneyRecord, Pence, Repeat, ReviewSnapshot } from '@business';

export type EntityType = 'sole_trader' | 'limited_company';

export type VatStatus = 'registered' | 'not_registered' | 'unknown';

/** Business details (plan §6.1). Every field is optional: unknown stays unknown. */
export interface BusinessDetails {
    /** Registered or legal name, when different from the trading name. */
    legalName?: string;
    /** The last day of the accounting year as 'MM-DD', e.g. '04-05' for 5 April. */
    yearEnd?: string | null;
    vatStatus?: VatStatus;
    vatNumber?: string;
    accountantName?: string;
    accountantEmail?: string;
}

/**
 * Founding access (plan §6.10). Shown, never edited, in the website. Only the
 * demo carries one: how a paid founder gets access is still a founder decision.
 */
export interface BusinessAccess {
    kind: 'founding';
    startedOn: DayKey;
    includedUntil: DayKey;
}

export interface Business {
    id: string;
    tradingName: string;
    entityType: EntityType;
    currency: 'GBP';
    createdAt: string;
    details?: BusinessDetails;
    access?: BusinessAccess | null;
    /** Seeded illustrative data, not a real business. */
    isDemo?: boolean;
}

export type BusinessPatch = Partial<Pick<Business, 'tradingName' | 'entityType' | 'details'>>;

export interface Decision {
    id: string;
    businessId: string;
    createdAt: string;
    label: string;
    amountPence: Pence;
    date: DayKey;
    repeat: Repeat;
    fits: boolean;
    /** Lowest headroom with the purchase included. Negative = the gap. */
    headroomAfterPence: Pence;
    firstShortfallDate: DayKey | null;
    /** The day the calculation ran ("today" for the engine). */
    calculatedOn: DayKey;
    calcVersion: string;
    inputsFingerprint: string;
    /** The explanation text exactly as shown when saved. */
    explanation: string[];
}

/** The owner's response to one weekly briefing (plan §6.8). */
export interface WeeklyReview extends ReviewSnapshot {
    id: string;
    businessId: string;
    createdAt: string;
}

export interface Session {
    userId: string;
    email: string;
}

/**
 * Where the website keeps a business's records. Two adapters sit behind it:
 * browser storage (local demo mode) and Supabase (local stack or a new,
 * non-production project). Every call is scoped to the signed-in user.
 */
export interface BusinessRepository {
    readonly mode: 'browser' | 'supabase';
    listBusinesses(): Promise<Business[]>;
    createBusiness(input: { tradingName: string; entityType: EntityType }): Promise<Business>;
    getBusiness(id: string): Promise<Business | null>;
    loadInputs(businessId: string): Promise<BusinessInputs>;
    saveInputs(businessId: string, inputs: BusinessInputs): Promise<void>;
    listDecisions(businessId: string): Promise<Decision[]>;
    saveDecision(decision: Omit<Decision, 'id' | 'createdAt'>): Promise<Decision>;
    /** Newest first. */
    listReviews(businessId: string): Promise<WeeklyReview[]>;
    saveReview(review: Omit<WeeklyReview, 'id' | 'createdAt'>): Promise<WeeklyReview>;
    updateBusiness(id: string, patch: BusinessPatch): Promise<Business>;
    /** Money records (history), newest first. */
    listRecords(businessId: string): Promise<MoneyRecord[]>;
    /** Saves reviewed records in one go; all or none. Ids are kept when given. */
    addRecords(businessId: string, records: MoneyRecord[]): Promise<void>;
    updateRecord(businessId: string, record: MoneyRecord): Promise<void>;
    deleteRecord(businessId: string, recordId: string): Promise<void>;
}

export function emptyInputs(): BusinessInputs {
    return {
        currency: 'GBP',
        balance: null,
        billsState: 'unknown',
        obligations: [],
        reservesState: 'unknown',
        reserves: [],
        bufferPence: null,
    };
}
