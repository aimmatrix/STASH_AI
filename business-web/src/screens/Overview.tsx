import { useMemo } from 'react';
import { formatDayKey, formatPence, forecastCash, invoiceSummary, recentActivity, relativeDays } from '@business';
import { useApp, useWorkspace } from '../workspace';
import { HeadroomChart } from '../components/HeadroomChart';
import { Money } from '../components/Money';
import { ErrorView, Loading, MissingList } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { Link } from '../router';
import { NotFound } from './NotFound';

/** "Where do I stand?" — answered before anything else (plan §9). */
export function Overview({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { session, signOut, repo } = useApp();
    const today = todayKey();
    const result = useMemo(() => (ws.status === 'ready' ? forecastCash(ws.inputs, today) : null), [ws, today]);

    if (ws.status === 'loading') return <Loading what="your business" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const { business } = ws;
    const base = `/b/${business.id}`;
    const signOutLink =
        repo.mode === 'supabase' || session.userId !== 'demo' ? (
            <button className="textlink" onClick={() => void signOut()}>
                Sign out
            </button>
        ) : null;

    if (!result || result.status === 'incomplete') {
        const isNew = !ws.inputs.balance && ws.inputs.obligations.length === 0;
        return (
            <div className="page">
                <TopBar business={business} right={signOutLink} />
                <div className="narrow stack">
                    <div className="screen-head">
                        <h1>{isNew ? 'Add your business money' : "We can't show your position yet"}</h1>
                        <p className="muted">
                            {isNew
                                ? 'Stash needs your bank balance, the bills due in the next 30 days, any money set aside and the cushion you want to keep. It takes about five minutes.'
                                : 'An answer from missing or old figures could be wrong, so Stash waits until these are filled in:'}
                        </p>
                        {!isNew && result?.status === 'incomplete' && <MissingList missing={result.missing} />}
                    </div>
                    <Link className="btn btn-primary" to={`${base}/setup`}>
                        {isNew ? 'Add your business money' : 'Review missing records'}
                    </Link>
                    {ws.decisions.length > 0 && (
                        <nav className="navrows" aria-label="More">
                            <Link className="navrow" to={`${base}/decisions`}>
                                <span className="t">Saved decisions</span>
                                <span className="chev" aria-hidden="true">›</span>
                            </Link>
                        </nav>
                    )}
                </div>
            </div>
        );
    }

    const f = result;
    const short = f.firstShortfall;
    const unconfirmedTotal = f.unconfirmedReceipts.reduce((s, r) => s + r.amountPence, 0);
    const reserveLabel = ws.inputs.reserves.length === 1 ? ws.inputs.reserves[0].label : 'Reserves';
    const invoices = invoiceSummary(ws.inputs.obligations, today);
    const activity = recentActivity(ws.records, today);
    const outdated = ws.decisions.filter((d) => d.inputsFingerprint !== f.inputsFingerprint || d.calcVersion !== f.calcVersion).length;

    return (
        <div className="page">
            <TopBar business={business} right={signOutLink} />
            <h1 className="visually-hidden">{business.tradingName}: where you stand</h1>
            {business.isDemo && (
                <p className="notice demo" style={{ marginBottom: 16 }}>
                    Illustrative demo business with made-up figures. Changes stay in this browser.
                </p>
            )}
            <div className="grid-2">
                <div className="stack">
                    <p className="meta">
                        Balance checked {relativeDays(today, f.balanceAsOf) === 'today' ? 'today' : relativeDays(today, f.balanceAsOf)} ({formatDayKey(f.balanceAsOf)})
                    </p>
                    <section className={`card hero ${short ? 'is-short' : ''}`} aria-labelledby="hero-label">
                        {short ? (
                            <>
                                <p className="label" id="hero-label">Short in the next 30 days</p>
                                <p className="big bad"><Money pence={-f.largestGap!.gapPence} /></p>
                                <p className="means">
                                    You go below your protections on <strong>{formatDayKey(short.date)}</strong>. The lowest point is{' '}
                                    <Money pence={f.lowest.headroomPence} /> on {formatDayKey(f.lowest.date)}.
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="label" id="hero-label">Uncommitted cash</p>
                                <p className="big good"><Money pence={f.uncommittedPence} /></p>
                                <p className="means">
                                    Free after your bills, {reserveLabel.toLowerCase()} and buffer. Lowest point: <strong>{formatDayKey(f.lowest.date)}</strong>.
                                </p>
                            </>
                        )}
                    </section>

                    <section className="card" aria-labelledby="where-h">
                        <h2 id="where-h">Where the money goes</h2>
                        <div className="rows">
                            <div className="row"><span className="k">Cash in the bank</span><span className="v"><Money pence={f.cashPence} /></span></div>
                            {f.receiptsPence > 0 && (
                                <div className="row"><span className="k">Confirmed money coming in</span><span className="v"><Money pence={f.receiptsPence} /></span></div>
                            )}
                            <div className="row"><span className="k">{ws.inputs.obligations.some((o) => o.nature === 'owner_money' && o.direction === 'payment' && o.status === 'expected') ? 'Bills and owner pay, 30 days' : 'Bills due in 30 days'}</span><span className="v"><Money pence={-f.commitmentsFromCashPence} /></span></div>
                            <div className="row"><span className="k">{reserveLabel}</span><span className="v"><Money pence={-f.reservePence} /></span></div>
                            <div className="row"><span className="k">Buffer</span><span className="v"><Money pence={-f.bufferPence} /></span></div>
                            <div className="row total">
                                <span className="k">Uncommitted at the lowest point</span>
                                <span className="v"><Money pence={f.uncommittedPence} /></span>
                            </div>
                        </div>
                        {f.commitmentsFromCashPence !== f.commitmentsPence && (
                            <p className="meta" style={{ marginTop: 8 }}>
                                <Money pence={f.commitmentsPence - f.commitmentsFromCashPence} /> more in bills is paid from your reserve.
                            </p>
                        )}
                        {unconfirmedTotal > 0 && (
                            <p className="meta" style={{ marginTop: 8 }}>
                                Not counted: <Money pence={unconfirmedTotal} /> you might receive ({f.unconfirmedReceipts.map((r) => r.label).join(', ')}) isn't confirmed.
                            </p>
                        )}
                    </section>
                </div>

                <div className="stack">
                    <section className="card" aria-labelledby="chart-h">
                        <h2 id="chart-h">Headroom, next 30 days</h2>
                        <HeadroomChart days={f.days} title="Headroom over the next 30 days" />
                    </section>
                    <Link className="btn btn-primary" to={short ? `${base}/plan#short` : `${base}/plan`}>
                        {short ? 'Review the shortfall' : "Review this week's plan"}
                    </Link>
                    <nav className="navrows" aria-label="Decide">
                        <Link className="navrow" to={`${base}/afford`}>
                            <span className="t">
                                Can the business afford this?
                                <small>Check a purchase or withdrawal against every day</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                        <Link className="navrow" to={`${base}/decisions`}>
                            <span className="t">
                                Saved decisions
                                <small>
                                    {ws.decisions.length === 0 ? 'None yet' : `${ws.decisions.length} saved${outdated ? `, ${outdated} outdated` : ''}`}
                                </small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                    </nav>
                    <nav className="navrows" aria-label="Records">
                        <Link className="navrow" to={`${base}/invoices`}>
                            <span className="t">
                                Invoices
                                <small className={invoices.overdueCount ? 'bad' : undefined}>
                                    {invoices.openCount === 0
                                        ? 'Money customers owe you'
                                        : `${formatPence(invoices.owedPence)} owed${invoices.overdueCount ? `, ${formatPence(invoices.overduePence)} overdue` : ''}`}
                                </small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                        <Link className="navrow" to={`${base}/records`}>
                            <span className="t">
                                Money in and out
                                <small>
                                    {activity.count === 0
                                        ? 'Add a bank screenshot or statement'
                                        : `Last 30 days: ${formatPence(activity.inPence)} in, ${formatPence(activity.outPence)} out`}
                                </small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                        <Link className="navrow" to={`${base}/setup`}>
                            <span className="t">
                                Money setup
                                <small>Balance, bills, money coming in, reserve, buffer</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                        <Link className="navrow" to={`${base}/export`}>
                            <span className="t">
                                Export for your accountant
                                <small>A printable pack and spreadsheets</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                    </nav>
                    <p className="meta foot">
                        <Link to={`${base}/details`}>Business details</Link>
                        {business.access && <> · Founding access until {formatDayKey(business.access.includedUntil, { year: true })}</>}
                    </p>
                </div>
            </div>
        </div>
    );
}
