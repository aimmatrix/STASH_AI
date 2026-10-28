import type { BusinessInputs, MoneyRecord } from '@business';
import { newId } from '../ids';
import { todayKey } from '../dates';
import { DEMO_SEED_VERSION, demoStore, isDemoBusinessId } from './seed';
import { emptyInputs, type Business, type BusinessPatch, type BusinessRepository, type Decision, type EntityType, type WeeklyReview } from './types';

/**
 * Browser-storage adapter: the overnight default when no Supabase stack is
 * configured (brief, "Overnight run"). Everything is namespaced by user id so
 * two people on one browser never see each other's business.
 */
export interface Store {
    businesses: Business[];
    inputs: Record<string, BusinessInputs>;
    decisions: Record<string, Decision[]>;
    /** Added after the first slice; older stores in the browser have none. */
    reviews?: Record<string, WeeklyReview[]>;
    records?: Record<string, MoneyRecord[]>;
    /** Demo only: which seed built this store and on which day, so a newer seed or a new day replaces it. */
    seedVersion?: number;
    seededOn?: string;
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

    /**
     * The demo user always has the seeded businesses, dated from today. Changes
     * last for the day; a new day (or a newer seed) starts the demo again, so
     * its balance is never stale.
     */
    static demo(): LocalRepository {
        const repo = new LocalRepository('demo');
        const store = read('demo');
        const today = todayKey();
        const fresh = store.seedVersion === DEMO_SEED_VERSION && store.seededOn === today && store.businesses.some((b) => isDemoBusinessId(b.id));
        if (!fresh) write('demo', demoStore(today, new Date()));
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

    async updateBusiness(id: string, patch: BusinessPatch): Promise<Business> {
        const store = read(this.userId);
        const i = store.businesses.findIndex((b) => b.id === id);
        if (i < 0) throw new Error('Business not found');
        store.businesses[i] = { ...store.businesses[i], ...patch };
        write(this.userId, store);
        return store.businesses[i];
    }

    private records(store: Store, businessId: string): MoneyRecord[] {
        if (!store.businesses.some((b) => b.id === businessId)) throw new Error('Business not found');
        return store.records?.[businessId] ?? [];
    }

    async listRecords(businessId: string): Promise<MoneyRecord[]> {
        return [...this.records(read(this.userId), businessId)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    }

    async addRecords(businessId: string, records: MoneyRecord[]): Promise<void> {
        const store = read(this.userId);
        store.records = { ...store.records, [businessId]: [...this.records(store, businessId), ...records] };
        write(this.userId, store);
    }

    async updateRecord(businessId: string, record: MoneyRecord): Promise<void> {
        const store = read(this.userId);
        store.records = { ...store.records, [businessId]: this.records(store, businessId).map((r) => (r.id === record.id ? record : r)) };
        write(this.userId, store);
    }

    async deleteRecord(businessId: string, recordId: string): Promise<void> {
        const store = read(this.userId);
        store.records = { ...store.records, [businessId]: this.records(store, businessId).filter((r) => r.id !== recordId) };
        write(this.userId, store);
    }
}
