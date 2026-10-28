import { useEffect, useMemo, type ReactElement } from 'react';
import { AppContext, type AppContextValue } from './workspace';
import { LocalRepository } from './data/localRepository';
import { DEMO_BUSINESS_ID } from './data/seed';
import { matchPath, navigate, useLocation } from './router';
import { Afford } from './screens/Afford';
import { DecisionDetail, Decisions } from './screens/Decisions';
import { Explanation } from './screens/Explanation';
import { Setup } from './screens/Setup';
import { NotFound } from './screens/NotFound';
import { Overview } from './screens/Overview';
import { Plan } from './screens/Plan';

/** Screens inside one business. Every path carries the business id, so links and refresh land in place. */
export function BusinessRoutes({ pathname }: { pathname: string }) {
    const routes: [string, (id: string) => ReactElement][] = [
        ['/b/:id', (id) => <Overview businessId={id} />],
        ['/b/:id/plan', (id) => <Plan businessId={id} />],
        ['/b/:id/afford', (id) => <Afford businessId={id} />],
        ['/b/:id/setup', (id) => <Setup businessId={id} />],
        ['/b/:id/explain', (id) => <Explanation businessId={id} />],
        ['/b/:id/decisions', (id) => <Decisions businessId={id} />],
    ];
    for (const [pattern, render] of routes) {
        const m = matchPath(pattern, pathname);
        if (m) return render(m.id);
    }
    const detail = matchPath('/b/:id/decisions/:decisionId', pathname);
    if (detail) return <DecisionDetail businessId={detail.id} decisionId={detail.decisionId} />;
    return <NotFound />;
}

function Redirect({ to }: { to: string }) {
    useEffect(() => navigate(to, { replace: true }), [to]);
    return null;
}

/** The seeded barber: no sign-in, browser storage only. */
function DemoShell({ pathname }: { pathname: string }) {
    const value = useMemo<AppContextValue>(
        () => ({
            repo: LocalRepository.demo(),
            session: { userId: 'demo', email: 'demo@example.com' },
            signOut: async () => navigate('/'),
        }),
        [],
    );
    return (
        <AppContext.Provider value={value}>
            <BusinessRoutes pathname={pathname} />
        </AppContext.Provider>
    );
}

export function App() {
    const { pathname } = useLocation();
    if (pathname === '/demo') return <Redirect to={`/b/${DEMO_BUSINESS_ID}`} />;
    if (pathname.startsWith(`/b/${DEMO_BUSINESS_ID}`)) return <DemoShell pathname={pathname} />;
    return <Redirect to="/demo" />;
}
