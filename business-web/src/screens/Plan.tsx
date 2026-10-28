import { useEffect, useMemo } from 'react';
import { formatDayKey, forecastCash, formatPence, type DayRow } from '@business';
import { useWorkspace } from '../workspace';
import { DayTable } from '../components/DayTable';
import { Money } from '../components/Money';
import { ErrorView, Loading, MissingList } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { Link } from '../router';
import { NotFound } from './NotFound';

function DayBlock({ d, id }: { d: DayRow; id?: string }) {
    return (
        <div className={`day ${d.headroomPence < 0 ? 'is-short' : ''}`} id={id}>
            <div className="day-head">
                <span>{formatDayKey(d.date)}</span>
                <span className="v num" title="Headroom after this day">
                    {formatPence(d.headroomPence)} headroom
                </span>
            </div>
            {d.items.map((i, k) => (
                <div className="day-item" key={k}>
                    <span>
                        {i.label}
                        {i.fromReservePence > 0 && ' (from reserve)'}
                    </span>
                    <span className="num">{i.direction === 'receipt' ? '+' : '−'}{formatPence(i.amountPence)}</span>
                </div>
            ))}
        </div>
    );
}

/** This week's money, day by day, then the rest of the 30 days on request. */
export function Plan({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const today = todayKey();
    const result = useMemo(() => (ws.status === 'ready' ? forecastCash(ws.inputs, today) : null), [ws, today]);
    useEffect(() => {
        if (location.hash === '#short') document.getElementById('short')?.scrollIntoView();
    }, [result]);

    if (ws.status === 'loading') return <Loading what="your plan" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;

    if (!result || result.status === 'incomplete') {
        return (
            <div className="page">
                <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
                <div className="narrow stack">
                    <h1>We can't build your plan yet</h1>
                    {result?.status === 'incomplete' && <MissingList missing={result.missing} />}
                    <Link className="btn btn-primary" to={`${base}/setup`}>Review missing records</Link>
                </div>
            </div>
        );
    }
    const week = result.days.slice(0, 7);
    const rest = result.days.slice(7);
    const shortDate = result.firstShortfall?.date;
    const busy = (days: DayRow[]) => days.filter((d) => d.items.length > 0 || d.date === shortDate);
    const weekOut = week.reduce((s, d) => s + d.paymentsPence, 0);
    const weekIn = week.reduce((s, d) => s + d.receiptsPence, 0);

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
            <div className="narrow stack">
                <div className="screen-head">
                    <h1>This week's plan</h1>
                    <p className="muted">
                        {formatDayKey(week[0].date)} to {formatDayKey(week[week.length - 1].date)}: <Money pence={weekOut} /> going out
                        {weekIn > 0 && <>, <Money pence={weekIn} /> coming in</>}.
                        {result.firstShortfall ? (
                            <> You go short on <strong>{formatDayKey(result.firstShortfall.date)}</strong>.</>
                        ) : (
                            <> You stay within your protections all month.</>
                        )}
                    </p>
                </div>
                <section className="card">
                    <h2>This week</h2>
                    {busy(week).length === 0 ? (
                        <p className="muted">Nothing due this week.</p>
                    ) : (
                        busy(week).map((d) => <DayBlock key={d.date} d={d} id={d.date === shortDate ? 'short' : undefined} />)
                    )}
                </section>
                <details className="disclosure" open={!!shortDate && !week.some((d) => d.date === shortDate)}>
                    <summary>The rest of the 30 days</summary>
                    <div className="body">
                        {busy(rest).length === 0 ? (
                            <p className="muted">Nothing else due.</p>
                        ) : (
                            busy(rest).map((d) => <DayBlock key={d.date} d={d} id={d.date === shortDate ? 'short' : undefined} />)
                        )}
                    </div>
                </details>
                <details className="disclosure">
                    <summary>Every day as a table</summary>
                    <div className="body">
                        <DayTable days={result.days} />
                    </div>
                </details>
                <Link className="btn btn-primary" to={`${base}/afford`}>Check a purchase</Link>
            </div>
        </div>
    );
}
