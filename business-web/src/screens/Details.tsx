import { useEffect, useState } from 'react';
import { formatDayKey } from '@business';
import { useApp, useWorkspace } from '../workspace';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { navigate } from '../router';
import type { BusinessDetails, EntityType, VatStatus } from '../data/types';
import { NotFound } from './NotFound';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** '04-05' → '5 April'. */
export function describeYearEnd(yearEnd: string | null | undefined): string | null {
    const m = yearEnd ? /^(\d{2})-(\d{2})$/.exec(yearEnd) : null;
    return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Business details (plan §6.1): names, legal form, accounting year, VAT and accountant. All optional except the trading name. */
export function Details({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const [form, setForm] = useState<{ tradingName: string; entityType: EntityType; details: BusinessDetails } | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });

    useEffect(() => {
        if (ws.status === 'ready' && !form) setForm({ tradingName: ws.business.tradingName, entityType: ws.business.entityType, details: { vatStatus: 'unknown', ...ws.business.details } });
    }, [ws, form]);

    if (ws.status === 'loading' || (ws.status === 'ready' && !form)) return <Loading what="your business details" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const f = form!;
    const d = f.details;
    const base = `/b/${ws.business.id}`;
    const set = (patch: Partial<BusinessDetails>) => setForm({ ...f, details: { ...d, ...patch } });
    const [ym, yd] = d.yearEnd ? d.yearEnd.split('-').map(Number) : [0, 0];
    const setYearEnd = (month: number, day: number) => {
        if (!month) return set({ yearEnd: null });
        const dd = Math.min(day || DAYS_IN[month - 1], DAYS_IN[month - 1]);
        set({ yearEnd: `${String(month).padStart(2, '0')}-${String(dd).padStart(2, '0')}` });
    };
    const access = ws.business.access;
    const today = todayKey();

    const save = async () => {
        const e: Record<string, string> = {};
        if (!f.tradingName.trim()) e.tradingName = 'Your business needs a name.';
        if (d.accountantEmail?.trim() && !EMAIL.test(d.accountantEmail.trim())) e.accountantEmail = 'That email address looks incomplete.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const clean: BusinessDetails = Object.fromEntries(
            Object.entries({ ...d, vatNumber: d.vatStatus === 'registered' ? d.vatNumber : undefined }).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || undefined : v]),
        );
        setSaveState({ status: 'saving' });
        try {
            await repo.updateBusiness(ws.business.id, { tradingName: f.tradingName.trim(), entityType: f.entityType, details: clean });
            navigate(base);
        } catch (err) {
            setSaveState({ status: 'error', message: err instanceof Error ? err.message : 'Could not save.' });
        }
    };

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
            <form
                className="narrow stack"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                }}
            >
                <div className="screen-head">
                    <h1>Business details</h1>
                    <p className="muted">Used on your accountant pack and exports. Leave anything you're not sure of; Stash won't guess it.</p>
                </div>

                {access && (
                    <section className="card" aria-labelledby="access-h">
                        <h2 id="access-h">Your access</h2>
                        <div className="rows">
                            <div className="row"><span className="k">Plan</span><span className="v">Founding member</span></div>
                            <div className="row"><span className="k">Started</span><span className="v">{formatDayKey(access.startedOn, { year: true })}</span></div>
                            <div className="row">
                                <span className="k">Included until</span>
                                <span className="v">{formatDayKey(access.includedUntil, { year: true })}</span>
                            </div>
                        </div>
                        {ws.business.isDemo && <p className="meta" style={{ marginTop: 8 }}>Demo dates. How founding access works is still to be decided.</p>}
                        {!ws.business.isDemo && access.includedUntil < today && <p className="error">Your included access has ended.</p>}
                    </section>
                )}

                <section className="card stack" aria-labelledby="names-h">
                    <h2 id="names-h">Names</h2>
                    <div className="field">
                        <label htmlFor="d-trading">Trading name</label>
                        <input id="d-trading" className="input" value={f.tradingName} onChange={(e) => setForm({ ...f, tradingName: e.target.value })} aria-invalid={errors.tradingName ? 'true' : undefined} />
                        {errors.tradingName && <p className="error">{errors.tradingName}</p>}
                    </div>
                    <div className="field">
                        <label htmlFor="d-legal">{f.entityType === 'limited_company' ? 'Registered company name' : 'Your legal name'}</label>
                        <p className="hint" id="d-legal-hint">
                            {f.entityType === 'limited_company' ? 'As it appears at Companies House.' : 'If it differs from the trading name.'}
                        </p>
                        <input id="d-legal" className="input" aria-describedby="d-legal-hint" value={d.legalName ?? ''} onChange={(e) => set({ legalName: e.target.value })} />
                    </div>
                    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                        <legend className="lbl" style={{ marginBottom: 6 }}>Business type</legend>
                        <div className="segmented">
                            <label>
                                <input type="radio" name="entity" checked={f.entityType === 'sole_trader'} onChange={() => setForm({ ...f, entityType: 'sole_trader' })} />
                                <span>Sole trader</span>
                            </label>
                            <label>
                                <input type="radio" name="entity" checked={f.entityType === 'limited_company'} onChange={() => setForm({ ...f, entityType: 'limited_company' })} />
                                <span>Limited company</span>
                            </label>
                        </div>
                    </fieldset>
                </section>

                <section className="card stack" aria-labelledby="tax-h">
                    <h2 id="tax-h">Accounting year and VAT</h2>
                    <div className="field">
                        <span className="lbl" id="ye-label">Accounting year ends on</span>
                        <p className="hint">{f.entityType === 'sole_trader' ? 'Most sole traders use 5 April (or 31 March).' : 'Your company\'s accounting reference date.'}</p>
                        <div className="two">
                            <select className="input" aria-labelledby="ye-label" aria-label="Day" value={yd || ''} disabled={!ym} onChange={(e) => setYearEnd(ym, Number(e.target.value))}>
                                {!ym && <option value="">Day</option>}
                                {Array.from({ length: ym ? DAYS_IN[ym - 1] : 31 }, (_, i) => (
                                    <option key={i + 1} value={i + 1}>
                                        {i + 1}
                                    </option>
                                ))}
                            </select>
                            <select className="input" aria-label="Month" value={ym || ''} onChange={(e) => setYearEnd(Number(e.target.value), yd)}>
                                <option value="">Not sure</option>
                                {MONTHS.map((m, i) => (
                                    <option key={m} value={i + 1}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                        <legend className="lbl" style={{ marginBottom: 6 }}>VAT registered?</legend>
                        <div className="segmented three">
                            {(
                                [
                                    ['registered', 'Yes'],
                                    ['not_registered', 'No'],
                                    ['unknown', 'Not sure'],
                                ] as [VatStatus, string][]
                            ).map(([v, t]) => (
                                <label key={v}>
                                    <input type="radio" name="vat" checked={(d.vatStatus ?? 'unknown') === v} onChange={() => set({ vatStatus: v })} />
                                    <span>{t}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    {d.vatStatus === 'registered' && (
                        <div className="field">
                            <label htmlFor="d-vat">VAT number</label>
                            <input id="d-vat" className="input" value={d.vatNumber ?? ''} onChange={(e) => set({ vatNumber: e.target.value })} />
                        </div>
                    )}
                    <p className="meta">Stash doesn't work out tax. This is for your accountant pack, and so reminders can be added later.</p>
                </section>

                <section className="card stack" aria-labelledby="acc-h">
                    <h2 id="acc-h">Your accountant</h2>
                    <div className="field">
                        <label htmlFor="d-acc-name">Name</label>
                        <input id="d-acc-name" className="input" value={d.accountantName ?? ''} onChange={(e) => set({ accountantName: e.target.value })} />
                    </div>
                    <div className="field">
                        <label htmlFor="d-acc-email">Email</label>
                        <input id="d-acc-email" type="email" className="input" value={d.accountantEmail ?? ''} onChange={(e) => set({ accountantEmail: e.target.value })} aria-invalid={errors.accountantEmail ? 'true' : undefined} />
                        {errors.accountantEmail && <p className="error">{errors.accountantEmail}</p>}
                    </div>
                    <p className="meta">Stash never contacts your accountant. You send the pack yourself.</p>
                </section>

                {saveState.status === 'error' && (
                    <p className="form-error" role="alert">
                        Couldn't save: {saveState.message} Your changes are kept; try again.
                    </p>
                )}
                <button type="submit" className="btn btn-primary" disabled={saveState.status === 'saving'}>
                    {saveState.status === 'saving' ? 'Saving…' : 'Save details'}
                </button>
            </form>
        </div>
    );
}
