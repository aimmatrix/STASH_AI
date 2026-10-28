import type { BusinessInputs, DayKey, Pence, Repeat, ReviewSnapshot } from '@business';

export type EntityType = 'sole_trader' | 'limited_company';

export interface Business {
    id: string;
    tradingName: string;
    entityType: EntityType;
    currency: 'GBP';
    createdAt: string;
    /** Seeded illustrative data, not a real business. */
    isDemo?: boolean;
}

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
