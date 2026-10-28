import { useMemo } from 'react';
import { CALC_VERSION, formatDayKey, formatPence, inputsFingerprint } from '@business';
import { useWorkspace } from '../workspace';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { Link } from '../router';
import type { Decision } from '../data/types';
import { NotFound } from './NotFound';

export function isOutdated(d: Decision, currentFingerprint: string): boolean {
    return d.inputsFingerprint !== currentFingerprint || d.calcVersion !== CALC_VERSION;
}

function savedOn(iso: string): string {
    return formatDayKey(iso.slice(0, 10));
}

/** Saved decisions, newest first, marked outdated when the figures behind them changed. */
export function Decisions({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const current = useMemo(() => (ws.status === 'ready' ? inputsFingerprint(ws.inputs) : ''), [ws]);
    if (ws.status === 'loading') return <Loading what="saved decisions" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
            <div className="narrow stack">
                <div className="screen-head">
                    <h1>Saved decisions</h1>
                    <p className="muted">Each one keeps the answer as it was. If your figures change, it's marked outdated so you can check again.</p>
                </div>
                {ws.decisions.length === 0 ? (
                    <p className="notice">
                        No saved decisions yet. Use <Link to={`${base}/afford`}>Can the business afford this?</Link> and tap Save decision.
                    </p>
                ) : (
                    <nav className="navrows" aria-label="Saved decisions">
                        {ws.decisions.map((d) => {
                            const out = isOutdated(d, current);
                            return (
                                <Link className="navrow" key={d.id} to={`${base}/decisions/${d.id}`}>
                                    <span className="t">
                                        <span>
                                            {d.label} · <span className="num">{formatPence(d.amountPence)}</span>
                                            {d.repeat === 'monthly' ? ' a month' : ''}
                                        </span>
                                        <small>
                                            For {formatDayKey(d.date)} · saved {savedOn(d.createdAt)} · calculation {d.calcVersion}
                                        </small>
                                        <span className="btn-row" style={{ marginTop: 4 }}>
                                            <span className={`badge ${d.fits ? 'fit' : 'no'}`}>{d.fits ? 'Fitted' : 'Did not fit'}</span>
                                            {out && <span className="badge out">Outdated: figures changed</span>}
                                        </span>
                                    </span>
                                    <span className="chev" aria-hidden="true">›</span>
                                </Link>
                            );
                        })}
                    </nav>
                )}
            </div>
        </div>
    );
}

export function DecisionDetail({ businessId, decisionId }: { businessId: string; decisionId: string }) {
    const ws = useWorkspace(businessId);
    const current = useMemo(() => (ws.status === 'ready' ? inputsFingerprint(ws.inputs) : ''), [ws]);
    if (ws.status === 'loading') return <Loading what="this decision" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const d = ws.decisions.find((x) => x.id === decisionId);
    if (!d) return <NotFound />;
    const base = `/b/${ws.business.id}`;
    const out = isOutdated(d, current);
    const recheck = new URLSearchParams({ label: d.label, amount: (d.amountPence / 100).toString(), date: d.date, ...(d.repeat === 'monthly' ? { repeat: 'monthly' } : {}) });
    const [headline, ...paragraphs] = d.explanation;
    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: `${base}/decisions`, label: 'Saved decisions' }} />
            <div className="narrow stack">
                <p className="meta">
                    Saved {savedOn(d.createdAt)} · calculated on {formatDayKey(d.calculatedOn)} · calculation {d.calcVersion}
                </p>
                {out && (
                    <p className="verdict wait">
                        Your figures have changed since this was saved, so this answer may no longer hold.{' '}
                        <Link to={`${base}/afford?${recheck.toString()}`}>Check it again with today's figures</Link>.
                    </p>
                )}
                <div className="screen-head">
                    <h1>{headline}</h1>
                </div>
                <section className="card stack">
                    {paragraphs.map((p, i) => (
                        <p key={i} className={i === paragraphs.length - 1 ? 'meta' : undefined}>
                            {p}
                        </p>
                    ))}
                </section>
            </div>
        </div>
    );
}
