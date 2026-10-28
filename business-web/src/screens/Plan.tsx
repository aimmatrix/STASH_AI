import { useEffect, useMemo, useState } from 'react';
import {
    buildBriefing,
    describeAttention,
    describeChange,
    describeNextAction,
    formatDayKey,
    forecastCash,
    formatPence,
    inputsFingerprint,
    relativeDays,
    reviewSnapshot,
    type ActionPlace,
    type DayRow,
    type ReviewOutcome,
} from '@business';
import { useApp, useWorkspace } from '../workspace';
import { DayTable } from '../components/DayTable';
import { Money } from '../components/Money';
import { ErrorView, Loading, MissingList } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { Link } from '../router';
import { isOutdated } from './Decisions';
import { NotFound } from './NotFound';

const PLACE_PATH: Record<ActionPlace, string> = { setup: 'setup', decisions: 'decisions', afford: 'afford' };

/** An overdue customer payment that has an invoice is chased from its invoice, where the reminder is. */
function actionPath(b: { nextAction: { kind: string; place: ActionPlace } }, overdueInvoiceId: string | null): string {
    if (b.nextAction.kind === 'chase_overdue' && overdueInvoiceId) return `invoices/${overdueInvoiceId}`;
    return PLACE_PATH[b.nextAction.place];
}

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

/**
 * The weekly briefing (plan §6.8): what changed since the last review, what needs
 * attention, one next step and the owner's response to it; then this week's money
 * day by day, and the rest of the 30 days on request.
 */
export function Plan({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const today = todayKey();
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });
    const result = useMemo(() => (ws.status === 'ready' ? forecastCash(ws.inputs, today) : null), [ws, today]);
    const briefing = useMemo(() => {
        if (ws.status !== 'ready' || !result) return null;
        const fp = inputsFingerprint(ws.inputs);
        const outdated = ws.decisions.filter((d) => isOutdated(d, fp)).length;
        return buildBriefing(result, today, outdated, ws.reviews[0] ?? null);
    }, [ws, result, today]);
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
    const b = briefing!;
    const step = describeNextAction(b);
    const last = b.lastReview;
    const week = result.days.slice(0, 7);
    const rest = result.days.slice(7);
    const shortDate = result.firstShortfall?.date;
    const busy = (days: DayRow[]) => days.filter((d) => d.items.length > 0 || d.date === shortDate);
    const weekOut = week.reduce((s, d) => s + d.paymentsPence, 0);
    const weekIn = week.reduce((s, d) => s + d.receiptsPence, 0);
    const stepIsCheck = b.nextAction.kind === 'check_purchase';
    const overdueIds = new Set(result.status === 'complete' ? result.overdueReceipts.map((i) => i.id) : []);
    const overdueInvoiceId = ws.inputs.obligations.find((o) => o.invoice && overdueIds.has(o.id))?.id ?? null;

    const record = async (outcome: ReviewOutcome) => {
        setSaveState({ status: 'saving' });
        try {
            await repo.saveReview({ businessId: ws.business.id, ...reviewSnapshot(b, result, step.title, outcome) });
            setSaveState({ status: 'idle' });
            ws.reload();
        } catch (e) {
            setSaveState({ status: 'error', message: e instanceof Error ? e.message : 'Could not save.' });
        }
    };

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

                {last && b.changes.length > 0 && (
                    <section className="card" aria-labelledby="changed-h">
                        <h2 id="changed-h">Since your last review</h2>
                        <p className="meta">{formatDayKey(last.reviewedOn)}</p>
                        <ul className="plain">
                            {b.changes.map((c, i) => (
                                <li key={i}>{describeChange(c)}</li>
                            ))}
                        </ul>
                    </section>
                )}

                {b.attention.length > 0 && (
                    <section className="card" aria-labelledby="attention-h">
                        <h2 id="attention-h">Needs attention</h2>
                        <ul className="plain">
                            {b.attention.map((a, i) => (
                                <li key={i}>{describeAttention(a)}</li>
                            ))}
                        </ul>
                    </section>
                )}

                <section className={`verdict ${stepIsCheck ? 'fits' : 'wait'}`} aria-labelledby="step-h">
                    <p className="meta">Your next step</p>
                    <h2 id="step-h">{step.title}</h2>
                    <p className="muted">{step.why}</p>
                    <Link className={`btn ${b.reviewDue ? 'btn-outline' : 'btn-primary'}`} style={{ marginTop: 12 }} to={`${base}/${actionPath(b, overdueInvoiceId)}`}>
                        {overdueInvoiceId && b.nextAction.kind === 'chase_overdue' ? 'Review payment reminder' : step.go}
                    </Link>
                </section>

                {saveState.status === 'error' && (
                    <p className="form-error" role="alert">
                        Couldn't save your review: {saveState.message} Try again.
                    </p>
                )}
                {b.reviewDue ? (
                    <div className="stack" style={{ gap: 4 }}>
                        <button className="btn btn-primary" disabled={saveState.status === 'saving'} onClick={() => void record('done')}>
                            {saveState.status === 'saving' ? 'Saving…' : stepIsCheck ? 'Mark this week reviewed' : "I've done this"}
                        </button>
                        {!stepIsCheck && (
                            <button className="textlink" disabled={saveState.status === 'saving'} onClick={() => void record('not_now')}>
                                Not this week
                            </button>
                        )}
                    </div>
                ) : (
                    last && (
                        <p className="notice" role="status">
                            Reviewed {relativeDays(today, last.reviewedOn)}
                            {last.outcome === 'done' ? `: "${last.actionTitle}" marked done.` : `: "${last.actionTitle}" left for now.`} Next review from{' '}
                            {formatDayKey(b.nextReviewOn!)}.
                        </p>
                    )
                )}

                <section className="card" aria-labelledby="week-h">
                    <h2 id="week-h">This week</h2>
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
                {!stepIsCheck && (
                    <Link className="btn btn-outline" to={`${base}/afford`}>
                        Check a purchase
                    </Link>
                )}
            </div>
        </div>
    );
}
