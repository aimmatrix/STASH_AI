import { useMemo, useState } from 'react';
import { formatDayKey, possibleDoubleCharges, recurringCosts } from '@business';
import { useApp, useWorkspace } from '../workspace';
import { Money } from '../components/Money';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { Link } from '../router';
import { NotFound } from './NotFound';

const dismissedKey = (userId: string, businessId: string) => `stash-business:double-ok:${userId}:${businessId}`;

function readDismissed(key: string): string[] {
    try {
        return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
    } catch {
        return [];
    }
}

/** Spending review (plan §3, "Control spending"): regular costs, price rises and possible double charges, for the owner to check. */
export function Costs({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo, session } = useApp();
    const key = dismissedKey(session.userId, businessId);
    const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(key));
    const [error, setError] = useState<string | null>(null);
    const records = ws.status === 'ready' ? ws.records : [];
    const regular = useMemo(() => recurringCosts(records), [records]);
    const doubles = useMemo(() => possibleDoubleCharges(records).filter((d) => !dismissed.includes(`${d.aId}:${d.bId}`)), [records, dismissed]);

    if (ws.status === 'loading') return <Loading what="your costs" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const rises = regular.filter((r) => r.change === 'up');
    const monthlyTotal = regular.reduce((s, r) => s + r.latestPence, 0);

    const bothReal = (id: string) => {
        const next = [...dismissed, id];
        setDismissed(next);
        try {
            localStorage.setItem(key, JSON.stringify(next));
        } catch {
            // Storage blocked: it stays dismissed for this visit.
        }
    };
    const removeSecond = async (recordId: string) => {
        setError(null);
        try {
            await repo.deleteRecord(ws.business.id, recordId);
            ws.reload();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not remove it.');
        }
    };

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: `${base}/records`, label: 'Money in and out' }} />
            <div className="narrow stack">
                <div className="screen-head">
                    <h1>Spending review</h1>
                    <p className="muted">From your money records. Stash points these out; you decide what to do. Nothing is cancelled or changed for you.</p>
                </div>
                {records.length === 0 ? (
                    <>
                        <p className="muted">Add a few months of records and Stash will show your regular costs here.</p>
                        <Link className="btn btn-primary" to={`${base}/records/add`}>
                            Add money records
                        </Link>
                    </>
                ) : (
                    <>
                        {error && (
                            <p className="form-error" role="alert">
                                {error}
                            </p>
                        )}
                        {rises.length > 0 && (
                            <section className="card" aria-labelledby="rise-h">
                                <h2 id="rise-h">Prices that went up</h2>
                                {rises.map((r) => {
                                    const diff = r.latestPence - r.previousPence;
                                    return (
                                        <div className="item" key={r.payee}>
                                            <div className="t">
                                                <div>{r.payee}</div>
                                                <small>
                                                    <Money pence={r.previousPence} /> → <Money pence={r.latestPence} /> on {formatDayKey(r.latestOn)}. About <Money pence={diff * 12} /> more a year if it stays.
                                                </small>
                                            </div>
                                            <span className="badge out">+<Money pence={diff} /></span>
                                        </div>
                                    );
                                })}
                            </section>
                        )}
                        {doubles.length > 0 && (
                            <section className="card" aria-labelledby="dbl-h">
                                <h2 id="dbl-h">Possibly charged twice</h2>
                                {doubles.map((d) => (
                                    <div className="verdict wait" key={`${d.aId}:${d.bId}`} style={{ marginTop: 8 }}>
                                        <p>
                                            <strong>{d.label}</strong>: <Money pence={d.amountPence} /> on {formatDayKey(d.dates[0])} and again on {formatDayKey(d.dates[1])}.
                                        </p>
                                        <p className="meta">If it's a mistake, ask them for a refund. If it was recorded twice by accident, remove the extra record.</p>
                                        <div className="btn-row" style={{ marginTop: 10 }}>
                                            <button type="button" className="btn btn-outline" onClick={() => bothReal(`${d.aId}:${d.bId}`)}>
                                                Both are real
                                            </button>
                                            <button type="button" className="btn btn-outline" onClick={() => void removeSecond(d.bId)}>
                                                Recorded twice, remove one
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </section>
                        )}
                        {rises.length === 0 && doubles.length === 0 && <p className="notice">Nothing stands out right now: no price rises or double charges in your records.</p>}
                        <section className="card" aria-labelledby="reg-h">
                            <h2 id="reg-h">Regular costs</h2>
                            <p className="meta">
                                Paid in at least two different months. Together about <Money pence={monthlyTotal} /> a month at their latest prices.
                            </p>
                            {regular.length === 0 ? (
                                <p className="muted" style={{ marginTop: 8 }}>None yet. They show up once a cost appears in two different months.</p>
                            ) : (
                                regular.map((r) => (
                                    <div className="item" key={r.payee}>
                                        <div className="t">
                                            <div>{r.payee}</div>
                                            <small>
                                                {r.category} · last paid {formatDayKey(r.latestOn)} · seen in {r.months} months
                                            </small>
                                        </div>
                                        <span className="money">
                                            <Money pence={r.latestPence} />
                                        </span>
                                    </div>
                                ))
                            )}
                        </section>
                    </>
                )}
            </div>
        </div>
    );
}
