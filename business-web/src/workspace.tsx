import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { BusinessInputs, MoneyRecord } from '@business';
import type { Business, BusinessRepository, Decision, Session, WeeklyReview } from './data/types';

export interface AppContextValue {
    repo: BusinessRepository;
    session: Session;
    signOut: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useApp outside AppContext');
    return ctx;
}

export type WorkspaceState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'error'; message: string }
    | { status: 'ready'; business: Business; inputs: BusinessInputs; decisions: Decision[]; reviews: WeeklyReview[]; records: MoneyRecord[] };

/** One business's records, loaded through the signed-in user's repository. */
export function useWorkspace(businessId: string): WorkspaceState & { reload: () => void } {
    const { repo } = useApp();
    const [state, setState] = useState<WorkspaceState>({ status: 'loading' });
    const [tick, setTick] = useState(0);
    const reload = useCallback(() => setTick((t) => t + 1), []);
    useEffect(() => {
        let live = true;
        (async () => {
            try {
                const business = await repo.getBusiness(businessId);
                if (!business) {
                    if (live) setState({ status: 'missing' });
                    return;
                }
                const [inputs, decisions, reviews, records] = await Promise.all([
                    repo.loadInputs(businessId),
                    repo.listDecisions(businessId),
                    repo.listReviews(businessId),
                    repo.listRecords(businessId),
                ]);
                if (live) setState({ status: 'ready', business, inputs, decisions, reviews, records });
            } catch (e) {
                if (live) setState({ status: 'error', message: e instanceof Error ? e.message : 'Could not load this business.' });
            }
        })();
        return () => {
            live = false;
        };
    }, [repo, businessId, tick]);
    return { ...state, reload };
}
