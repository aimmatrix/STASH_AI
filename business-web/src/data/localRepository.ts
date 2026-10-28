import type { BusinessInputs } from '@business';
import { newId } from '../ids';
import { todayKey } from '../dates';
import { DEMO_BUSINESS_ID, demoBusiness, demoInputs } from './seed';
import { emptyInputs, type Business, type BusinessRepository, type Decision, type EntityType, type WeeklyReview } from './types';

/**
 * Browser-storage adapter: the overnight default when no Supabase stack is
 * configured (brief, "Overnight run"). Everything is namespaced by user id so
 * two people on one browser never see each other's business.
 */
interface Store {
    businesses: Business[];
    inputs: Record<string, BusinessInputs>;
    decisions: Record<string, Decision[]>;
    /** Added after the first slice; older stores in the browser have none. */
    reviews?: Record<string, WeeklyReview[]>;
}

const PREFIX = 'stash-business:v1:';

function read(userId: string): Store {
    try {
        const raw = localStorage.getItem(PREFIX + userId);
        if (raw) return JSON.parse(raw) as Store;
    } catch {
        // Private mode or blocked storage: fall through to an empty store.
    }
    return { businesses: [], inputs: {}, decisions: {} };
}

function write(userId: string, store: Store): void {
    try {
        localStorage.setItem(PREFIX + userId, JSON.stringify(store));
    } catch {
        // Storage full or blocked: the page keeps working for this visit.
    }
}

export function clearBrowserStore(userId: string): void {
    try {
        localStorage.removeItem(PREFIX + userId);
    } catch {
        // ignore
    }
}

export class LocalRepository implements BusinessRepository {
    readonly mode = 'browser' as const;
    constructor(private readonly userId: string) {}

    /** The demo user always has the seeded barber, re-dated to today. */
    static demo(): LocalRepository {
        const repo = new LocalRepository('demo');
        const store = read('demo');
        if (!store.businesses.some((b) => b.id === DEMO_BUSINESS_ID)) {
            store.businesses = [demoBusiness(new Date().toISOString())];
            store.inputs[DEMO_BUSINESS_ID] = demoInputs(todayKey());
            store.decisions[DEMO_BUSINESS_ID] = [];
            write('demo', store);
        }
        return repo;
    }

    static resetDemo(): void {
        clearBrowserStore('demo');
    }

    async listBusinesses(): Promise<Business[]> {
        return read(this.userId).businesses;
    }

    async createBusiness(input: { tradingName: string; entityType: EntityType }): Promise<Business> {
        const store = read(this.userId);
        const business: Business = { id: newId(), tradingName: input.tradingName, entityType: input.entityType, currency: 'GBP', createdAt: new Date().toISOString() };
        store.businesses.push(business);
        store.inputs[business.id] = emptyInputs();
        store.decisions[business.id] = [];
        write(this.userId, store);
        return business;
    }

    async getBusiness(id: string): Promise<Business | null> {
        return read(this.userId).businesses.find((b) => b.id === id) ?? null;
    }

    async loadInputs(businessId: string): Promise<BusinessInputs> {
        const store = read(this.userId);
        if (!store.businesses.some((b) => b.id === businessId)) throw new Error('Business not found');
        return store.inputs[businessId] ?? emptyInputs();
    }

    async saveInputs(businessId: string, inputs: BusinessInputs): Promise<void> {
        const store = read(this.userId);
        if (!store.businesses.some((b) => b.id === businessId)) throw new Error('Business not found');
        store.inputs[businessId] = inputs;
        write(this.userId, store);
    }

    async listDecisions(businessId: string): Promise<Decision[]> {
        return [...(read(this.userId).decisions[businessId] ?? [])].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    }

    async saveDecision(decision: Omit<Decision, 'id' | 'createdAt'>): Promise<Decision> {
        const store = read(this.userId);
        if (!store.businesses.some((b) => b.id === decision.businessId)) throw new Error('Business not found');
        const saved: Decision = { ...decision, id: newId(), createdAt: new Date().toISOString() };
        store.decisions[decision.businessId] = [...(store.decisions[decision.businessId] ?? []), saved];
        write(this.userId, store);
        return saved;
    }

    async listReviews(businessId: string): Promise<WeeklyReview[]> {
        return [...(read(this.userId).reviews?.[businessId] ?? [])].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    }

    async saveReview(review: Omit<WeeklyReview, 'id' | 'createdAt'>): Promise<WeeklyReview> {
        const store = read(this.userId);
        if (!store.businesses.some((b) => b.id === review.businessId)) throw new Error('Business not found');
        const saved: WeeklyReview = { ...review, id: newId(), createdAt: new Date().toISOString() };
        store.reviews = { ...store.reviews, [review.businessId]: [...(store.reviews?.[review.businessId] ?? []), saved] };
        write(this.userId, store);
        return saved;
    }
}
