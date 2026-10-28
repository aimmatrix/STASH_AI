import { useMemo } from 'react';
import { assessAffordability, forecastCash, parsePoundsToPence, templateExplainer, type Explanation as ExplanationText } from '@business';
import { useWorkspace } from '../workspace';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { useLocation } from '../router';
import { draftFromSearch } from './Afford';
import { NotFound } from './NotFound';

export function ExplanationBody({ e }: { e: ExplanationText }) {
    return (
        <>
            <div className="screen-head">
                <h1>{e.headline}</h1>
            </div>
            <section className="card stack">
                {e.paragraphs.map((p, i) => (
                    <p key={i} className={i === e.paragraphs.length - 1 ? 'meta' : undefined}>
                        {p}
                    </p>
                ))}
            </section>
            {e.figures.length > 0 && (
                <section className="card" aria-labelledby="fig-h">
                    <h2 id="fig-h">Figures used</h2>
                    <div className="rows">
                        {e.figures.map((f) => (
                            <div className="row" key={f.label}>
                                <span className="k">{f.label}</span>
                                <span className="v num">{f.value}</span>
                            </div>
                        ))}
                    </div>
                </section>
            )}
            <p className="notice">
                <strong>Next:</strong> {e.nextAction}
            </p>
        </>
    );
}

/**
 * Atlas's explanation, built by the template explainer from the same engine
 * output the Overview and "Can I afford this?" screens show. No LLM call.
 * With purchase details in the address it explains that check; without, the overview.
 */
export function Explanation({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { search } = useLocation();
    const today = todayKey();
    const explanation = useMemo(() => {
        if (ws.status !== 'ready') return null;
        if (search.has('amount')) {
            const draft = draftFromSearch(search, today);
            const amountPence = parsePoundsToPence(draft.amount);
            if (amountPence === null || amountPence <= 0) return null;
            const check = assessAffordability(ws.inputs, today, { label: draft.label.trim() || 'This purchase', amountPence, date: draft.date, repeat: draft.repeat });
            return check.status === 'complete' ? templateExplainer.explainAffordability(check) : templateExplainer.explainIncomplete(check);
        }
        const f = forecastCash(ws.inputs, today);
        return f.status === 'complete' ? templateExplainer.explainForecast(f) : templateExplainer.explainIncomplete(f);
    }, [ws, search, today]);

    if (ws.status === 'loading') return <Loading what="the explanation" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const back = search.has('amount') ? { to: `${base}/afford?${search.toString()}`, label: 'Back to the check' } : { to: base, label: 'Overview' };
    return (
        <div className="page">
            <TopBar business={ws.business} back={back} />
            <div className="narrow stack">
                {explanation ? <ExplanationBody e={explanation} /> : <p className="muted">Enter an amount on the check first.</p>}
                <p className="meta">Written by Stash from your figures, calculation {explanation?.calcVersion ?? ''}.</p>
            </div>
        </div>
    );
}
