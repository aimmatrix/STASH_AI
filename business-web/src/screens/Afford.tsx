import { useEffect, useMemo, useState } from 'react';
import { assessAffordability, comparePurchaseDates, describeAssumption, formatDayKey, parsePoundsToPence, shortlistDates, templateExplainer, type Repeat } from '@business';
import { useApp, useWorkspace } from '../workspace';
import { DayTable } from '../components/DayTable';
import { HeadroomChart } from '../components/HeadroomChart';
import { Money } from '../components/Money';
import { ErrorView, Loading, MissingList } from '../components/States';
import { TopBar } from '../components/TopBar';
import { addDays, todayKey } from '../dates';
import { Link, navigate, useLocation } from '../router';
import { NotFound } from './NotFound';

export interface ProposalDraft {
    label: string;
    amount: string;
    date: string;
    repeat: Repeat;
}

export function draftFromSearch(search: URLSearchParams, today: string): ProposalDraft {
    return {
        label: search.get('label') ?? '',
        amount: search.get('amount') ?? '',
        date: search.get('date') ?? today,
        repeat: search.get('repeat') === 'monthly' ? 'monthly' : 'none',
    };
}

export function draftToSearch(d: ProposalDraft): string {
    const p = new URLSearchParams();
    if (d.label) p.set('label', d.label);
    if (d.amount) p.set('amount', d.amount);
    p.set('date', d.date);
    if (d.repeat === 'monthly') p.set('repeat', 'monthly');
    return p.toString();
}

/** "Can the business afford this?" — the answer updates as the owner types; the one action saves it. */
export function Afford({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const { search } = useLocation();
    const today = todayKey();
    const [draft, setDraft] = useState<ProposalDraft>(() => draftFromSearch(search, today));
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'saved' | 'error'; message?: string }>({ status: 'idle' });

    // Keep the draft in the address so refresh, back and a shared link land on the same question.
    useEffect(() => {
        history.replaceState(null, '', `${location.pathname}?${draftToSearch(draft)}`);
    }, [draft]);

    const amountPence = draft.amount.trim() ? parsePoundsToPence(draft.amount) : null;
    const amountError = draft.amount.trim() && amountPence === null ? 'Enter the amount as a number, like 1800 or 1800.50.' : null;

    const check = useMemo(() => {
        if (ws.status !== 'ready' || amountPence === null || amountPence <= 0) return null;
        return assessAffordability(ws.inputs, today, { label: draft.label.trim() || 'This purchase', amountPence, date: draft.date, repeat: draft.repeat });
    }, [ws, today, draft, amountPence]);
    const comparison = useMemo(() => {
        if (ws.status !== 'ready' || check?.status !== 'complete') return null;
        const c = comparePurchaseDates(ws.inputs, today, check.proposal);
        return c.status === 'complete' ? c : null;
    }, [ws, today, check]);

    if (ws.status === 'loading') return <Loading what="your figures" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const lastDay = addDays(today, 29);

    const update = (patch: Partial<ProposalDraft>) => {
        setDraft((d) => ({ ...d, ...patch }));
        setSaveState({ status: 'idle' });
    };

    const save = async () => {
        if (!check || check.status !== 'complete') return;
        setSaveState({ status: 'saving' });
        try {
            const explanation = templateExplainer.explainAffordability(check);
            await repo.saveDecision({
                businessId: ws.business.id,
                label: check.proposal.label,
                amountPence: check.proposal.amountPence,
                date: check.proposal.date,
                repeat: check.proposal.repeat,
                fits: check.fits,
                headroomAfterPence: check.after.uncommittedPence,
                firstShortfallDate: check.after.firstShortfall?.date ?? null,
                calculatedOn: today,
                calcVersion: check.calcVersion,
                inputsFingerprint: check.inputsFingerprint,
                explanation: [explanation.headline, ...explanation.paragraphs],
            });
            setSaveState({ status: 'saved' });
        } catch (e) {
            setSaveState({ status: 'error', message: e instanceof Error ? e.message : 'Could not save.' });
        }
    };

    const complete = check?.status === 'complete' ? check : null;
    const incomplete = check?.status === 'incomplete' ? check : null;
    const baseIncomplete = incomplete && !incomplete.missing.some((m) => m.kind === 'date_outside_forecast' || m.kind === 'invalid_proposal');

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
            <div className="grid-2">
                <div className="stack">
                    <div className="screen-head">
                        <h1>Can the business afford this?</h1>
                        <p className="muted">Checked against every day of the next 30, after bills, reserves and your buffer.</p>
                    </div>
                    <form className="card stack" onSubmit={(e) => e.preventDefault()} aria-label="Purchase details">
                        <div className="field">
                            <label htmlFor="label">What is it?</label>
                            <input id="label" className="input" value={draft.label} placeholder="New chair" autoComplete="off" onChange={(e) => update({ label: e.target.value })} />
                        </div>
                        <div className="field">
                            <label htmlFor="amount">How much?</label>
                            <div className="money-input">
                                <span aria-hidden="true">£</span>
                                <input
                                    id="amount"
                                    className="input"
                                    inputMode="decimal"
                                    value={draft.amount}
                                    placeholder="1,800"
                                    aria-invalid={amountError ? 'true' : undefined}
                                    aria-describedby={amountError ? 'amount-err' : undefined}
                                    onChange={(e) => update({ amount: e.target.value })}
                                />
                            </div>
                            {amountError && <p className="error" id="amount-err">{amountError}</p>}
                        </div>
                        <div className="two">
                            <div className="field">
                                <label htmlFor="date">When?</label>
                                <input id="date" type="date" className="input" value={draft.date} min={today} max={lastDay} onChange={(e) => update({ date: e.target.value })} />
                            </div>
                            <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                                <legend className="lbl" style={{ marginBottom: 6 }}>How often?</legend>
                                <div className="segmented">
                                    <label>
                                        <input type="radio" name="repeat" checked={draft.repeat === 'none'} onChange={() => update({ repeat: 'none' })} />
                                        <span>Once</span>
                                    </label>
                                    <label>
                                        <input type="radio" name="repeat" checked={draft.repeat === 'monthly'} onChange={() => update({ repeat: 'monthly' })} />
                                        <span>Monthly</span>
                                    </label>
                                </div>
                            </fieldset>
                        </div>
                    </form>
                </div>

                <div className="stack" aria-live="polite">
                    {!check && !amountError && <p className="notice">Enter an amount to see the answer.</p>}

                    {incomplete && (
                        <section className="verdict wait">
                            <h2>{baseIncomplete ? "We can't answer yet" : 'Check the details'}</h2>
                            <MissingList missing={incomplete.missing} />
                        </section>
                    )}

                    {complete && (
                        <>
                            <section className={`verdict ${complete.fits ? 'fits' : 'short'}`}>
                                {complete.fits ? (
                                    <>
                                        <h2>Yes, within your protections</h2>
                                        <p>
                                            It leaves <strong><Money pence={complete.after.uncommittedPence} /></strong> to spare at the lowest point, on{' '}
                                            {formatDayKey(complete.after.lowest.date)}.
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <h2>Not yet: <Money pence={complete.after.largestGap!.gapPence} /> short</h2>
                                        <p>
                                            First short day: <strong>{formatDayKey(complete.after.firstShortfall!.date)}</strong>.{' '}
                                            {complete.roomOnDatePence > 0 ? (
                                                <>The most you could spend on {formatDayKey(draft.date)} is <Money pence={complete.roomOnDatePence} />.</>
                                            ) : (
                                                <>There is no room on {formatDayKey(draft.date)}.</>
                                            )}
                                        </p>
                                    </>
                                )}
                                {complete.afterIfPaidLate.lowest.headroomPence !== complete.after.lowest.headroomPence && (
                                    <p className="meta" style={{ marginTop: 8 }}>
                                        If customers pay two weeks late:{' '}
                                        {complete.afterIfPaidLate.firstShortfall ? (
                                            <><Money pence={complete.afterIfPaidLate.largestGap!.gapPence} /> short by {formatDayKey(complete.afterIfPaidLate.largestGap!.date)}.</>
                                        ) : (
                                            <><Money pence={complete.afterIfPaidLate.lowest.headroomPence} /> to spare.</>
                                        )}
                                    </p>
                                )}
                            </section>

                            {comparison && (
                                <details className="disclosure" open={!complete.fits}>
                                    <summary>Compare purchase dates</summary>
                                    <div className="body stack">
                                        {comparison.earliestFit ? (
                                            comparison.earliestFit.date !== draft.date && (
                                                <p>
                                                    The earliest it fits is <strong>{formatDayKey(comparison.earliestFit.date)}</strong>.
                                                </p>
                                            )
                                        ) : (
                                            <p>It doesn't fit on any date up to {formatDayKey(comparison.horizonEnd)}.</p>
                                        )}
                                        <div>
                                            {shortlistDates(comparison, draft.date).map((o) => (
                                                <div className="item" key={o.date}>
                                                    <div className="t">
                                                        <div>
                                                            {formatDayKey(o.date)}
                                                            {o.date === draft.date && <span className="meta"> (your date)</span>}
                                                        </div>
                                                        <small className={o.fits ? undefined : 'bad'}>
                                                            {o.fits ? (
                                                                <>Fits, <Money pence={o.lowestHeadroomPence} /> to spare</>
                                                            ) : (
                                                                <><Money pence={-o.lowestHeadroomPence} /> short</>
                                                            )}
                                                        </small>
                                                    </div>
                                                    {o.date !== draft.date && (
                                                        <button type="button" className="icon-btn" aria-label={`Use ${formatDayKey(o.date)}`} onClick={() => update({ date: o.date })}>
                                                            Use this date
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                        <p className="meta">
                                            Stash can see up to {formatDayKey(comparison.horizonEnd)}. Bills after that aren't counted yet, so a later date can look better than it is.
                                        </p>
                                    </div>
                                </details>
                            )}

                            <section className="card">
                                <h2>Headroom with this</h2>
                                <HeadroomChart days={complete.after.days} title="Headroom with this purchase" />
                                <details className="disclosure" style={{ marginTop: 12 }}>
                                    <summary>Headroom on every day</summary>
                                    <div className="body">
                                        <DayTable days={complete.after.days} />
                                    </div>
                                </details>
                            </section>

                            <section className="card">
                                <h2>Based on</h2>
                                <ul className="plain">
                                    {complete.after.assumptions.map((a, i) => (
                                        <li key={i}>{describeAssumption(a)}</li>
                                    ))}
                                </ul>
                            </section>
                        </>
                    )}

                    {saveState.status === 'error' && <p className="form-error" role="alert">Couldn't save: {saveState.message} Your answer is still here; try again.</p>}

                    {baseIncomplete ? (
                        <Link className="btn btn-primary" to={`${base}/setup`}>Review missing records</Link>
                    ) : saveState.status === 'saved' ? (
                        <>
                            <p className="notice" role="status">Saved. It will be marked outdated if your figures change.</p>
                            <button className="btn btn-primary" onClick={() => navigate(`${base}/decisions`)}>See saved decisions</button>
                        </>
                    ) : (
                        <button className="btn btn-primary" disabled={!complete || saveState.status === 'saving'} onClick={() => void save()}>
                            {saveState.status === 'saving' ? 'Saving…' : 'Save decision'}
                        </button>
                    )}
                    {complete && saveState.status !== 'saving' && (
                        <div className="actions">
                            <Link className="textlink" to={`${base}/explain?${draftToSearch(draft)}`}>Read the explanation</Link>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
