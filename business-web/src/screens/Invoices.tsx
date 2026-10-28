import { useMemo, useState } from 'react';
import {
    daysOverdue,
    forecastCash,
    formatDayKey,
    formatPence,
    invoiceState,
    invoiceSummary,
    isInvoice,
    needsNewExpectedDate,
    nextInvoiceNumber,
    parsePoundsToPence,
    reminderDraft,
    type BusinessInputs,
    type CompleteForecast,
    type InvoiceState,
    type Obligation,
} from '@business';
import { dayNumberFromKey } from '../../../utils/calendarDays';
import { useApp, useWorkspace } from '../workspace';
import { Money } from '../components/Money';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { addDays, todayKey } from '../dates';
import { newId } from '../ids';
import { Link, navigate } from '../router';
import { NotFound } from './NotFound';

const STATE_BADGE: Record<InvoiceState, { text: string; cls: string }> = {
    overdue: { text: 'Overdue', cls: 'no' },
    due_soon: { text: 'Due soon', cls: 'out' },
    open: { text: 'Not due yet', cls: '' },
    paid: { text: 'Paid', cls: 'fit' },
    cancelled: { text: 'Cancelled', cls: '' },
};

function InvoiceRow({ o, today, base }: { o: Obligation & { invoice: NonNullable<Obligation['invoice']> }; today: string; base: string }) {
    const state = invoiceState(o, today);
    const late = daysOverdue(o, today);
    const sub =
        state === 'paid'
            ? `${o.invoice.number} · received ${formatDayKey(o.invoice.receivedOn ?? o.dueDate)}`
            : state === 'overdue'
              ? `${o.invoice.number} · ${late} day${late === 1 ? '' : 's'} late${o.invoice.remindersSent?.length ? ` · reminded ${formatDayKey(o.invoice.remindersSent[o.invoice.remindersSent.length - 1])}` : ''}`
              : `${o.invoice.number} · due ${formatDayKey(o.invoice.dueOn)}${o.confirmed ? '' : ' · not confirmed'}`;
    return (
        <Link className="navrow" to={`${base}/invoices/${o.id}`}>
            <span className="t">
                {o.invoice.customer}
                <small className={state === 'overdue' ? 'bad' : undefined}>{sub}</small>
            </span>
            <span className="money">{formatPence(o.amountPence)}</span>
            <span className="chev" aria-hidden="true">›</span>
        </Link>
    );
}

function NewInvoice({ inputs, today, onSave, onCancel, saving }: { inputs: BusinessInputs; today: string; onSave: (o: Obligation) => void; onCancel: () => void; saving: boolean }) {
    const [customer, setCustomer] = useState('');
    const [number, setNumber] = useState(() => nextInvoiceNumber(inputs.obligations));
    const [amount, setAmount] = useState('');
    const [issued, setIssued] = useState(today);
    const [due, setDue] = useState(addDays(today, 30));
    const [confirmed, setConfirmed] = useState(true);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const submit = () => {
        const e: Record<string, string> = {};
        const pence = parsePoundsToPence(amount);
        if (!customer.trim()) e.customer = 'Who is the invoice for?';
        if (!number.trim()) e.number = 'Give it a number, like INV-001.';
        if (pence === null || pence <= 0) e.amount = 'Enter the amount as a number, like 1200 or 1200.50.';
        if (dayNumberFromKey(issued) === null) e.issued = 'Choose a date.';
        if (dayNumberFromKey(due) === null) e.due = 'Choose a date.';
        else if (due < issued) e.due = 'The due date is before the invoice date.';
        setErrors(e);
        if (Object.keys(e).length) return;
        onSave({
            id: newId(),
            direction: 'receipt',
            label: `${customer.trim()} – ${number.trim()}`,
            amountPence: pence!,
            currency: 'GBP',
            dueDate: due,
            repeat: 'none',
            nature: 'trading',
            confirmed,
            status: 'expected',
            reserveId: null,
            invoice: { customer: customer.trim(), number: number.trim(), issuedOn: issued, dueOn: due, remindersSent: [], receivedOn: null },
        });
    };
    return (
        <div className="subform" role="group" aria-label="New invoice">
            <div className="two">
                <div className="field">
                    <label htmlFor="inv-customer">Customer</label>
                    <input id="inv-customer" className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} aria-invalid={errors.customer ? 'true' : undefined} />
                    {errors.customer && <p className="error">{errors.customer}</p>}
                </div>
                <div className="field">
                    <label htmlFor="inv-number">Invoice number</label>
                    <input id="inv-number" className="input" value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={errors.number ? 'true' : undefined} />
                    {errors.number && <p className="error">{errors.number}</p>}
                </div>
            </div>
            <div className="field">
                <label htmlFor="inv-amount">Amount</label>
                <div className="money-input">
                    <span aria-hidden="true">£</span>
                    <input id="inv-amount" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={errors.amount ? 'true' : undefined} />
                </div>
                {errors.amount && <p className="error">{errors.amount}</p>}
            </div>
            <div className="two">
                <div className="field">
                    <label htmlFor="inv-issued">Invoice date</label>
                    <input id="inv-issued" type="date" className="input" value={issued} onChange={(e) => setIssued(e.target.value)} />
                    {errors.issued && <p className="error">{errors.issued}</p>}
                </div>
                <div className="field">
                    <label htmlFor="inv-due">Payment due</label>
                    <input id="inv-due" type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} aria-invalid={errors.due ? 'true' : undefined} />
                    {errors.due && <p className="error">{errors.due}</p>}
                </div>
            </div>
            <label className="check">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>
                    Count it in my forecast on the due date
                    <br />
                    <small className="meta">Untick if you're not sure they'll pay on time. It's still shown, just not counted.</small>
                </span>
            </label>
            <div className="btn-row">
                <button type="button" className="btn btn-outline" onClick={submit} disabled={saving}>
                    {saving ? 'Saving…' : 'Add this invoice'}
                </button>
                <button type="button" className="textlink" onClick={onCancel}>
                    Cancel
                </button>
            </div>
        </div>
    );
}

/** The thin invoice register (plan §6): who owes what, what's late, and what's been paid. */
export function Invoices({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const today = todayKey();
    const [adding, setAdding] = useState(false);
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });

    if (ws.status === 'loading') return <Loading what="your invoices" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const invoices = ws.inputs.obligations.filter(isInvoice);
    const s = invoiceSummary(ws.inputs.obligations, today);
    const by = (states: InvoiceState[]) => invoices.filter((o) => states.includes(invoiceState(o, today))).sort((a, b) => (a.invoice.dueOn < b.invoice.dueOn ? -1 : 1));
    const overdue = by(['overdue']);
    const open = by(['due_soon', 'open']);
    const paid = by(['paid']).reverse();

    const add = async (o: Obligation) => {
        setSaveState({ status: 'saving' });
        try {
            await repo.saveInputs(ws.business.id, { ...ws.inputs, obligations: [...ws.inputs.obligations, o] });
            setSaveState({ status: 'idle' });
            setAdding(false);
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
                    <h1>Invoices</h1>
                    <p className="muted">Money customers owe you. Unpaid invoices are counted on the date you expect the money, unless they're late.</p>
                </div>
                {invoices.length > 0 && (
                    <section className="card stat-row" aria-label="Summary">
                        <div>
                            <p className="meta">Owed to you</p>
                            <p className="stat"><Money pence={s.owedPence} /></p>
                            <p className="meta">{s.openCount} unpaid</p>
                        </div>
                        <div>
                            <p className="meta">Overdue</p>
                            <p className={`stat ${s.overdueCount ? 'bad' : ''}`}><Money pence={s.overduePence} /></p>
                            <p className="meta">{s.overdueCount === 0 ? 'None' : `${s.overdueCount} late`}</p>
                        </div>
                        <div>
                            <p className="meta">Paid, last 30 days</p>
                            <p className="stat"><Money pence={s.receivedRecentlyPence} /></p>
                        </div>
                    </section>
                )}
                {saveState.status === 'error' && (
                    <p className="form-error" role="alert">
                        Couldn't save: {saveState.message} Try again.
                    </p>
                )}
                {adding ? (
                    <NewInvoice inputs={ws.inputs} today={today} saving={saveState.status === 'saving'} onSave={(o) => void add(o)} onCancel={() => setAdding(false)} />
                ) : overdue.length === 0 ? (
                    <button className="btn btn-primary" onClick={() => setAdding(true)}>
                        Add an invoice
                    </button>
                ) : null}
                {overdue.length > 0 && (
                    <section aria-labelledby="late-h" className="stack" style={{ gap: 8 }}>
                        <h2 id="late-h">Overdue</h2>
                        <nav className="navrows">{overdue.map((o) => <InvoiceRow key={o.id} o={o} today={today} base={base} />)}</nav>
                        <Link className="btn btn-primary" to={`${base}/invoices/${overdue[0].id}`}>
                            Review payment reminder
                        </Link>
                    </section>
                )}
                {open.length > 0 && (
                    <section aria-labelledby="open-h" className="stack" style={{ gap: 8 }}>
                        <h2 id="open-h">Waiting to be paid</h2>
                        <nav className="navrows">{open.map((o) => <InvoiceRow key={o.id} o={o} today={today} base={base} />)}</nav>
                    </section>
                )}
                {invoices.length === 0 && !adding && <p className="muted">No invoices yet. Add the ones you've sent and Stash will count them on the date you expect the money.</p>}
                {overdue.length > 0 && !adding && (
                    <button className="btn btn-outline" onClick={() => setAdding(true)}>
                        Add an invoice
                    </button>
                )}
                {paid.length > 0 && (
                    <details className="disclosure">
                        <summary>Paid ({paid.length})</summary>
                        <div className="body">
                            <nav className="navrows">{paid.map((o) => <InvoiceRow key={o.id} o={o} today={today} base={base} />)}</nav>
                        </div>
                    </details>
                )}
            </div>
        </div>
    );
}

/** "£560 to spare" or "£640 short": the lowest point of a forecast in words. */
function Outcome({ f }: { f: CompleteForecast }) {
    return f.firstShortfall ? (
        <span className="v neg">
            <Money pence={f.largestGap!.gapPence} /> short
        </span>
    ) : (
        <span className="v">
            <Money pence={f.uncommittedPence} /> to spare
        </span>
    );
}

/** One invoice: its effect on the forecast, a reminder to review, and marking it paid. */
export function InvoiceDetail({ businessId, invoiceId }: { businessId: string; invoiceId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const today = todayKey();
    const [newDate, setNewDate] = useState(addDays(today, 7));
    const [receivedOn, setReceivedOn] = useState(today);
    const [addRecord, setAddRecord] = useState(true);
    const [showReminder, setShowReminder] = useState(false);
    const [reminderText, setReminderText] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });
    const o = ws.status === 'ready' ? ws.inputs.obligations.find((x) => x.id === invoiceId && isInvoice(x)) : undefined;

    const impact = useMemo(() => {
        if (ws.status !== 'ready' || !o || o.status !== 'expected') return null;
        const others = ws.inputs.obligations.filter((x) => x.id !== o.id);
        const arrives = needsNewExpectedDate(o, ws.inputs.balance?.asOf ?? null, today) ? newDate : o.dueDate;
        const withIt = forecastCash({ ...ws.inputs, obligations: [...others, { ...o, dueDate: arrives, confirmed: true }] }, today);
        const without = forecastCash({ ...ws.inputs, obligations: others }, today);
        if (withIt.status !== 'complete' || without.status !== 'complete') return null;
        return { arrives, withIt, without };
    }, [ws, o, today, newDate]);

    if (ws.status === 'loading') return <Loading what="this invoice" />;
    if (ws.status === 'missing' || (ws.status === 'ready' && !o)) return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const inv = o!.invoice!;
    const base = `/b/${ws.business.id}`;
    const state = invoiceState(o!, today);
    const late = daysOverdue(o!, today);
    const stale = needsNewExpectedDate(o!, ws.inputs.balance?.asOf ?? null, today);
    const draft = reminderDraft(o!, ws.business.tradingName, today);
    const body = reminderText ?? draft.body;

    const update = async (patch: Partial<Obligation>, extra?: () => Promise<void>, done?: () => void) => {
        setSaveState({ status: 'saving' });
        try {
            await repo.saveInputs(ws.business.id, { ...ws.inputs, obligations: ws.inputs.obligations.map((x) => (x.id === o!.id ? { ...x, ...patch } : x)) });
            await extra?.();
            setSaveState({ status: 'idle' });
            done?.();
            ws.reload();
        } catch (e) {
            setSaveState({ status: 'error', message: e instanceof Error ? e.message : 'Could not save.' });
        }
    };
    const markReceived = () =>
        update(
            { status: 'paid', invoice: { ...inv, receivedOn } },
            addRecord
                ? () =>
                      repo.addRecords(ws.business.id, [
                          { id: newId(), date: receivedOn, label: `${inv.customer} – ${inv.number}`, amountPence: o!.amountPence, currency: 'GBP', direction: 'in', kind: 'sale', category: 'Sales', source: 'manual' },
                      ])
                : undefined,
        );
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(`${draft.subject}\n\n${body}`);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: `${base}/invoices`, label: 'Invoices' }} />
            <div className="narrow stack">
                <div className="screen-head">
                    <p className="meta">
                        {inv.number} · <span className={`badge ${STATE_BADGE[state].cls}`}>{state === 'overdue' ? `${late} day${late === 1 ? '' : 's'} overdue` : STATE_BADGE[state].text}</span>
                    </p>
                    <h1>
                        {inv.customer}: {formatPence(o!.amountPence)}
                    </h1>
                </div>
                <section className="card">
                    <div className="rows">
                        <div className="row"><span className="k">Invoice date</span><span className="v">{formatDayKey(inv.issuedOn, { year: true })}</span></div>
                        <div className="row"><span className="k">Payment due</span><span className="v">{formatDayKey(inv.dueOn, { year: true })}</span></div>
                        {state === 'paid' ? (
                            <div className="row"><span className="k">Received</span><span className="v">{formatDayKey(inv.receivedOn ?? o!.dueDate, { year: true })}</span></div>
                        ) : (
                            <div className="row">
                                <span className="k">In your forecast</span>
                                <span className="v">{stale ? 'Not counted (late)' : o!.confirmed ? formatDayKey(o!.dueDate) : 'Not counted (not confirmed)'}</span>
                            </div>
                        )}
                        <div className="row">
                            <span className="k">Reminders sent</span>
                            <span className="v">{inv.remindersSent?.length ? inv.remindersSent.map((d) => formatDayKey(d)).join(', ') : 'None'}</span>
                        </div>
                    </div>
                </section>

                {saveState.status === 'error' && (
                    <p className="form-error" role="alert">
                        Couldn't save: {saveState.message} Try again.
                    </p>
                )}

                {state === 'overdue' && (
                    <section className="verdict short" aria-labelledby="chase-h">
                        <h2 id="chase-h">
                            {late} day{late === 1 ? '' : 's'} late and not paid yet
                        </h2>
                        <p className="muted">
                            {stale
                                ? "Stash isn't counting this money until you say when you now expect it."
                                : `Stash is counting it on ${formatDayKey(o!.dueDate)}, the date you now expect it.`}
                        </p>
                        {!showReminder ? (
                            <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setShowReminder(true)}>
                                Review payment reminder
                            </button>
                        ) : null}
                    </section>
                )}

                {showReminder && (
                    <section className="card stack" aria-labelledby="rem-h">
                        <h2 id="rem-h">{draft.reminderNumber === 1 ? 'Payment reminder' : `Reminder ${draft.reminderNumber}`}</h2>
                        <p className="meta">Check the wording and the invoice, then send it from your own email. Stash doesn't send anything.</p>
                        <div className="field">
                            <span className="lbl">Subject</span>
                            <p>{draft.subject}</p>
                        </div>
                        <div className="field">
                            <label htmlFor="rem-body">Message</label>
                            <textarea id="rem-body" className="input textarea" rows={11} value={body} onChange={(e) => setReminderText(e.target.value)} />
                        </div>
                        <div className="btn-row">
                            <button type="button" className="btn btn-outline" onClick={() => void copy()}>
                                {copied ? 'Copied' : 'Copy reminder'}
                            </button>
                            <a className="btn btn-outline" href={`mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(body)}`}>
                                Open in my email
                            </a>
                        </div>
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={saveState.status === 'saving'}
                            onClick={() => void update({ invoice: { ...inv, remindersSent: [...(inv.remindersSent ?? []), today] } }, undefined, () => setShowReminder(false))}
                        >
                            I've sent it
                        </button>
                    </section>
                )}

                {state !== 'paid' && state !== 'cancelled' && impact && (
                    <section className="card" aria-labelledby="impact-h">
                        <h2 id="impact-h">What it means for your cash</h2>
                        {stale && (
                            <div className="field" style={{ marginBottom: 10 }}>
                                <label htmlFor="new-date">When do you now expect it?</label>
                                <input id="new-date" type="date" className="input" min={today} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                            </div>
                        )}
                        <div className="rows">
                            <div className="row">
                                <span className="k">If it arrives {formatDayKey(impact.arrives)}</span>
                                <Outcome f={impact.withIt} />
                            </div>
                            <div className="row">
                                <span className="k">If it doesn't arrive this month</span>
                                <Outcome f={impact.without} />
                            </div>
                        </div>
                        <p className="meta" style={{ marginTop: 8 }}>
                            {impact.without.firstShortfall
                                ? `Without it you go below your protections on ${formatDayKey(impact.without.firstShortfall.date)}.`
                                : 'You stay within your protections either way.'}
                        </p>
                        {stale && (
                            <button
                                type="button"
                                className="btn btn-outline"
                                style={{ marginTop: 12 }}
                                disabled={saveState.status === 'saving' || dayNumberFromKey(newDate) === null || newDate < today}
                                onClick={() => void update({ dueDate: newDate, confirmed: true })}
                            >
                                Count it on {formatDayKey(newDate)}
                            </button>
                        )}
                    </section>
                )}

                {state !== 'paid' && state !== 'cancelled' && (
                    <details className="disclosure">
                        <summary>It's been paid</summary>
                        <div className="body stack" style={{ gap: 12 }}>
                            <div className="field">
                                <label htmlFor="recv">Received on</label>
                                <input id="recv" type="date" className="input" max={today} value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
                            </div>
                            <label className="check">
                                <input type="checkbox" checked={addRecord} onChange={(e) => setAddRecord(e.target.checked)} />
                                <span>Add it to my money records</span>
                            </label>
                            <button type="button" className="btn btn-outline" disabled={saveState.status === 'saving'} onClick={() => void markReceived()}>
                                Mark as paid
                            </button>
                            <p className="meta">Then update your bank balance so the forecast starts from money you can see.</p>
                        </div>
                    </details>
                )}
                {state === 'paid' && (
                    <button className="textlink" onClick={() => void update({ status: 'expected', invoice: { ...inv, receivedOn: null } })}>
                        Not paid after all? Mark as unpaid
                    </button>
                )}
                <button
                    className="textlink"
                    onClick={() =>
                        void (async () => {
                            setSaveState({ status: 'saving' });
                            try {
                                await repo.saveInputs(ws.business.id, { ...ws.inputs, obligations: ws.inputs.obligations.filter((x) => x.id !== o!.id) });
                                navigate(`${base}/invoices`);
                            } catch (e) {
                                setSaveState({ status: 'error', message: e instanceof Error ? e.message : 'Could not remove it.' });
                            }
                        })()
                    }
                >
                    Remove this invoice
                </button>
            </div>
        </div>
    );
}
