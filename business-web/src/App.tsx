import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { createAuth, type AuthAdapter } from './auth';
import { LocalRepository } from './data/localRepository';
import { DEMO_BUSINESS_ID, DEMO_STUDIO_ID, isDemoBusinessId } from './data/seed';
import type { Business, Session } from './data/types';
import { matchPath, navigate, useLocation } from './router';
import { AddRecords } from './screens/AddRecords';
import { Afford } from './screens/Afford';
import { Costs } from './screens/Costs';
import { Details } from './screens/Details';
import { InvoiceDetail, Invoices } from './screens/Invoices';
import { Pack } from './screens/Pack';
import { Records } from './screens/Records';
import { DecisionDetail, Decisions } from './screens/Decisions';
import { Explanation } from './screens/Explanation';
import { Export } from './screens/Export';
import { NewBusiness } from './screens/NewBusiness';
import { NotFound } from './screens/NotFound';
import { Overview } from './screens/Overview';
import { Plan } from './screens/Plan';
import { Setup } from './screens/Setup';
import { ResetPassword, SignIn } from './screens/SignIn';
import { ErrorView, Loading } from './components/States';
import { AppContext, useApp, type AppContextValue } from './workspace';

/** Screens inside one business. Every path carries the business id, so links and refresh land in place. */
export function BusinessRoutes({ pathname }: { pathname: string }) {
    const routes: [string, (id: string) => ReactElement][] = [
        ['/b/:id', (id) => <Overview businessId={id} />],
        ['/b/:id/plan', (id) => <Plan businessId={id} />],
        ['/b/:id/afford', (id) => <Afford businessId={id} />],
        ['/b/:id/setup', (id) => <Setup businessId={id} />],
        ['/b/:id/explain', (id) => <Explanation businessId={id} />],
        ['/b/:id/decisions', (id) => <Decisions businessId={id} />],
        ['/b/:id/export', (id) => <Export businessId={id} />],
        ['/b/:id/pack', (id) => <Pack businessId={id} />],
        ['/b/:id/records', (id) => <Records businessId={id} />],
        ['/b/:id/records/add', (id) => <AddRecords businessId={id} />],
        ['/b/:id/costs', (id) => <Costs businessId={id} />],
        ['/b/:id/invoices', (id) => <Invoices businessId={id} />],
        ['/b/:id/details', (id) => <Details businessId={id} />],
    ];
    for (const [pattern, render] of routes) {
        const m = matchPath(pattern, pathname);
        if (m) return render(m.id);
    }
    const detail = matchPath('/b/:id/decisions/:decisionId', pathname);
    if (detail) return <DecisionDetail businessId={detail.id} decisionId={detail.decisionId} />;
    const invoice = matchPath('/b/:id/invoices/:invoiceId', pathname);
    if (invoice) return <InvoiceDetail businessId={invoice.id} invoiceId={invoice.invoiceId} />;
    return <NotFound />;
}

function Redirect({ to }: { to: string }) {
    useEffect(() => navigate(to, { replace: true }), [to]);
    return null;
}

/** The seeded demo businesses: no sign-in, browser storage only. */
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

/** '/' for a signed-in owner: their first business, or the new-business form. */
function Home() {
    const { repo } = useApp();
    const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; businesses: Business[] }>({ status: 'loading' });
    const [tick, setTick] = useState(0);
    useEffect(() => {
        let live = true;
        repo.listBusinesses().then(
            (businesses) => live && setState({ status: 'ready', businesses }),
            (e: unknown) => live && setState({ status: 'error', message: e instanceof Error ? e.message : 'Could not load your businesses.' }),
        );
        return () => {
            live = false;
        };
    }, [repo, tick]);
    if (state.status === 'loading') return <Loading what="your business" />;
    if (state.status === 'error') return <ErrorView message={state.message} onRetry={() => setTick((t) => t + 1)} />;
    if (state.businesses.length === 0) return <NewBusiness canGoBack={false} />;
    return <Redirect to={`/b/${state.businesses[0].id}`} />;
}

function SignedInApp({ auth, session, pathname }: { auth: AuthAdapter; session: Session; pathname: string }) {
    const value = useMemo<AppContextValue>(
        () => ({
            repo: auth.repoFor(session),
            session,
            signOut: async () => {
                await auth.signOut(session);
                navigate('/sign-in', { replace: true });
            },
        }),
        [auth, session],
    );
    let screen: ReactElement;
    if (pathname === '/') screen = <Home />;
    else if (pathname === '/new') screen = <NewBusiness canGoBack />;
    else if (pathname.startsWith('/b/')) screen = <BusinessRoutes pathname={pathname} />;
    else screen = <NotFound />;
    return <AppContext.Provider value={value}>{screen}</AppContext.Provider>;
}

function AccountApp({ pathname, search }: { pathname: string; search: string }) {
    const [auth] = useState(createAuth);
    const [session, setSession] = useState<Session | null | undefined>(undefined);
    const [recovering, setRecovering] = useState(false);
    useEffect(() => {
        let live = true;
        auth.getSession().then((s) => live && setSession(s));
        const off = auth.onChange((s, event) => {
            if (event === 'PASSWORD_RECOVERY') setRecovering(true);
            setSession(s);
        });
        return () => {
            live = false;
            off();
        };
    }, [auth]);

    if (session === undefined) return <Loading what="your account" />;
    if (pathname === '/reset-password' && (session || recovering)) return <ResetPassword auth={auth} />;
    if (pathname === '/sign-in') return session ? <Redirect to="/" /> : <SignIn auth={auth} />;
    if (!session) return <Redirect to={`/sign-in${pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`}`} />;
    return <SignedInApp auth={auth} session={session} pathname={pathname} />;
}

/**
 * After an in-app navigation, move focus to the new screen's heading so a screen
 * reader announces it. Not on first load. Waits out a loading screen (no h1) for up to a second.
 */
function useFocusHeadingOnNavigate(pathname: string) {
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        let tries = 0;
        let frame = 0;
        const focus = () => {
            const h = document.querySelector<HTMLElement>('h1');
            if (h) {
                if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
                h.focus({ preventScroll: true });
            } else if (++tries < 60) frame = requestAnimationFrame(focus);
        };
        frame = requestAnimationFrame(focus);
        return () => cancelAnimationFrame(frame);
    }, [pathname]);
}

export function App() {
    const { pathname, search } = useLocation();
    useFocusHeadingOnNavigate(pathname);
    if (pathname === '/demo') return <Redirect to={`/b/${DEMO_BUSINESS_ID}`} />;
    if (pathname === '/demo/studio') return <Redirect to={`/b/${DEMO_STUDIO_ID}`} />;
    if (isDemoBusinessId(pathname.split('/')[2] ?? '')) return <DemoShell pathname={pathname} />;
    const qs = search.toString();
    return <AccountApp pathname={pathname} search={qs ? `?${qs}` : ''} />;
}
