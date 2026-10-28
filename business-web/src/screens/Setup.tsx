import { useEffect, useMemo, useState } from 'react';
import {
    addMonthsToKey,
    findPossibleDuplicates,
    formatDayKey,
    formatPence,
    parsePoundsToPence,
    resolveAsDistinct,
    resolveAsDuplicate,
    STALE_AFTER_DAYS,
    type BusinessInputs,
    type Obligation,
    type ObligationNature,
} from '@business';
import { dayNumberFromKey } from '../../../utils/calendarDays';
import { useApp, useWorkspace } from '../workspace';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { newId } from '../ids';
import { navigate } from '../router';
import { NotFound } from './NotFound';

interface Draft {
    inputs: BusinessInputs;
    balance: string;
    balanceDate: string;
    buffer: string;
}

const draftKey = (userId: string, businessId: string) => `stash-business:draft:${userId}:${businessId}`;

function loadDraft(key: string): Draft | null {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as Draft) : null;
    } catch {
        return null;
    }
}

function penceToField(p: number | null | undefined): string {
    if (p === null || p === undefined) return '';
    return p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2);
}

function MoneyField({ id, label, hint, value, onChange, error }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void; error?: string | null }) {
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
            <div className="money-input">
                <span aria-hidden="true">£</span>
                <input
                    id={id}
                    className="input"
                    inputMode="decimal"
                    value={value}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={[hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined}
                    onChange={(e) => onChange(e.target.value)}
                />
            </div>
            {error && <p className="error" id={`${id}-err`}>{error}</p>}
        </div>
    );
}

const AMOUNT_ERROR = 'Enter the amount as a number, like 1200 or 1200.50.';

interface ItemFormProps {
    direction: 'payment' | 'receipt';
    reserves: BusinessInputs['reserves'];
    today: string;
    /** Set when changing an existing row: the form starts from it and keeps its id. */
    initial?: Obligation;
    onAdd: (o: Obligation) => void;
    onCancel: () => void;
    onMarkPaid?: () => void;
    onRemove?: () => void;
}

/** Add, or change, one bill or one expected receipt. The draft stays in the parent while this is closed. */
function AddItem({ direction, reserves, today, initial, onAdd, onCancel, onMarkPaid, onRemove }: ItemFormProps) {
    const [label, setLabel] = useState(initial?.label ?? '');
    const [amount, setAmount] = useState(penceToField(initial?.amountPence));
    const [date, setDate] = useState(initial?.dueDate ?? today);
    const [monthly, setMonthly] = useState(initial?.repeat === 'monthly');
    const [confirmed, setConfirmed] = useState(initial?.confirmed ?? true);
    const [reserveId, setReserveId] = useState(initial?.reserveId ?? '');
    const [nature, setNature] = useState<ObligationNature>(initial?.nature ?? 'trading');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const bill = direction === 'payment';
    const prefix = bill ? 'bill' : 'in';

    const add = () => {
        const e: Record<string, string> = {};
        const pence = parsePoundsToPence(amount);
        if (!label.trim()) e.label = bill ? 'Name the bill, like Rent.' : 'Name it, like Invoice 1042.';
        if (pence === null || pence <= 0) e.amount = AMOUNT_ERROR;
        if (dayNumberFromKey(date) === null) e.date = 'Choose a date.';
        setErrors(e);
        if (Object.keys(e).length) return;
        onAdd({
            ...initial,
            id: initial?.id ?? newId(),
            direction,
            label: label.trim(),
            amountPence: pence!,
            currency: 'GBP',
            dueDate: date,
            repeat: monthly ? 'monthly' : 'none',
            nature,
            confirmed: bill ? true : confirmed,
            status: initial?.status ?? 'expected',
            reserveId: bill && reserveId ? reserveId : null,
        });
    };

    return (
        <div className="subform" role="group" aria-label={initial ? `Change ${initial.label}` : bill ? 'New bill' : 'New money coming in'}>
            <div className="field">
                <label htmlFor={`${prefix}-label`}>{bill ? 'What is the bill?' : 'What is it?'}</label>
                <input id={`${prefix}-label`} className="input" value={label} placeholder={bill ? 'Rent' : 'Invoice 1042'} onChange={(e) => setLabel(e.target.value)} aria-invalid={errors.label ? 'true' : undefined} />
                {errors.label && <p className="error">{errors.label}</p>}
            </div>
            <div className="two">
                <MoneyField id={`${prefix}-amount`} label="Amount" value={amount} onChange={setAmount} error={errors.amount} />
                <div className="field">
                    <label htmlFor={`${prefix}-date`}>{bill ? 'Due on' : 'Expected on'}</label>
                    <input id={`${prefix}-date`} type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
                    {errors.date && <p className="error">{errors.date}</p>}
                </div>
            </div>
            <label className="check">
                <input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} />
                <span>Every month</span>
            </label>
            {bill && reserves.length > 0 && (
                <div className="field">
                    <label htmlFor="bill-from">Paid from</label>
                    <select id="bill-from" className="input" value={reserveId} onChange={(e) => setReserveId(e.target.value)}>
                        <option value="">Everyday cash</option>
                        {reserves.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.label}
                            </option>
                        ))}
                    </select>
                </div>
            )}
            {bill && (
                <label className="check">
                    <input type="checkbox" checked={nature === 'owner_money'} onChange={(e) => setNature(e.target.checked ? 'owner_money' : 'trading')} />
                    <span>
                        This is paying myself
                        <br />
                        <small className="meta">Owner pay, drawings or a dividend. Counted like a bill, shown as owner pay.</small>
                    </span>
                </label>
            )}
            {!bill && (
                <>
                    <label className="check">
                        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                        <span>
                            Confirmed
                            <br />
                            <small className="meta">Unconfirmed money is shown but not counted.</small>
                        </span>
                    </label>
                    <details className="disclosure">
                        <summary>Where is this money from?</summary>
                        <div className="body field">
                            <select id="in-nature" className="input" aria-label="Where is this money from?" value={nature} onChange={(e) => setNature(e.target.value as ObligationNature)}>
                                <option value="trading">A customer</option>
                                <option value="internal_transfer">Another of my business accounts</option>
                                <option value="owner_money">Me, the owner</option>
                                <option value="loan">A loan</option>
                            </select>
                            <p className="hint">Moving money between your own accounts doesn't change your cash, so it isn't counted.</p>
                        </div>
                    </details>
                </>
            )}
            <div className="btn-row">
                <button type="button" className="btn btn-outline" onClick={add}>
                    {initial ? 'Keep these changes' : bill ? 'Add this bill' : 'Add this money'}
                </button>
                <button type="button" className="textlink" onClick={onCancel}>
                    Cancel
                </button>
            </div>
            {initial && (
                <div className="btn-row" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                    {onMarkPaid && (
                        <button type="button" className="textlink" onClick={onMarkPaid}>
                            {bill ? 'Mark as paid' : 'Mark as received'}
                            {initial.repeat === 'monthly' ? ' (this month)' : ''}
                        </button>
                    )}
                    {onRemove && (
                        <button type="button" className="textlink" onClick={onRemove}>
                            Remove
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function describeItem(o: Obligation, reserves: BusinessInputs['reserves']): string {
    const parts = [formatPence(o.amountPence), formatDayKey(o.dueDate)];
    if (o.repeat === 'monthly') parts.push('every month');
    if (o.reserveId) parts.push(`from ${reserves.find((r) => r.id === o.reserveId)?.label ?? 'reserve'}`);
    if (o.direction === 'payment' && o.nature === 'owner_money') parts.push('owner pay');
    if (o.invoice) parts.push(`invoice ${o.invoice.number}`);
    if (o.direction === 'receipt') {
        if (o.nature === 'internal_transfer') parts.push('between your accounts, not counted');
        else if (o.nature === 'owner_money') parts.push('owner money');
        else if (o.nature === 'loan') parts.push('loan');
        if (!o.confirmed) parts.push('not confirmed');
    }
    return parts.join(' · ');
}

/** Money setup: balance, bills, money coming in, reserves and buffer, saved together. */
export function Setup({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo, session } = useApp();
    const today = todayKey();
    const key = draftKey(session.userId, businessId);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [adding, setAdding] = useState<'payment' | 'receipt' | null>(null);
    const [editing, setEditing] = useState<string | null>(null);
    /** Something was marked paid or received here, so the balance may need updating. */
    const [markedPaid, setMarkedPaid] = useState(false);
    const [newReserve, setNewReserve] = useState<{ label: string; amount: string; error?: string } | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });

    useEffect(() => {
        if (ws.status !== 'ready' || draft) return;
        const kept = loadDraft(key);
        setDraft(
            kept ?? {
                inputs: ws.inputs,
                balance: penceToField(ws.inputs.balance?.amountPence),
                balanceDate: ws.inputs.balance?.asOf ?? today,
                buffer: penceToField(ws.inputs.bufferPence),
            },
        );
    }, [ws, draft, key, today]);

    // Keep the unsaved draft through a refresh or a failed save.
    useEffect(() => {
        if (!draft) return;
        try {
            localStorage.setItem(key, JSON.stringify(draft));
        } catch {
            // Storage blocked: the draft still lives in this tab.
        }
    }, [draft, key]);

    const duplicates = useMemo(() => (draft ? findPossibleDuplicates(draft.inputs.obligations) : []), [draft]);

    if (ws.status === 'loading' || (ws.status === 'ready' && !draft)) return <Loading what="your money setup" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const d = draft!;
    const inputs = d.inputs;
    const base = `/b/${ws.business.id}`;
    const setInputs = (patch: Partial<BusinessInputs>) => setDraft({ ...d, inputs: { ...inputs, ...patch } });
    const live = (dir: 'payment' | 'receipt') => inputs.obligations.filter((o) => o.direction === dir && o.status === 'expected');
    const bills = live('payment');
    const incoming = live('receipt');
    const settled = inputs.obligations.filter((o) => o.status === 'paid');
    const busy = adding !== null || editing !== null || newReserve !== null;
    const byId = (id: string) => inputs.obligations.find((o) => o.id === id)!;
    const balanceDays = dayNumberFromKey(today)! - (dayNumberFromKey(d.balanceDate) ?? dayNumberFromKey(today)!);

    const addObligation = (o: Obligation) => {
        const obligations = [...inputs.obligations, o];
        setDraft({ ...d, inputs: { ...inputs, obligations, billsState: o.direction === 'payment' ? 'entered' : inputs.billsState } });
        setAdding(null);
    };
    const replaceObligation = (o: Obligation) => {
        setInputs({ obligations: inputs.obligations.map((x) => (x.id === o.id ? o : x)) });
        setEditing(null);
    };
    const removeObligation = (id: string) => {
        const obligations = inputs.obligations.filter((o) => o.id !== id);
        const anyBills = obligations.some((o) => o.direction === 'payment' && o.status === 'expected');
        // Removing the last bill makes bills unknown again, never "none due".
        setInputs({ obligations, billsState: anyBills ? 'entered' : inputs.billsState === 'confirmed_none' ? 'confirmed_none' : 'unknown' });
        setEditing(null);
    };
    // A one-off is settled; a monthly one moves on to next month's date.
    const markPaid = (id: string) => {
        const obligations = inputs.obligations.map((o) => {
            if (o.id !== id) return o;
            if (o.repeat === 'monthly') return { ...o, dueDate: addMonthsToKey(o.dueDate, 1) ?? o.dueDate };
            return { ...o, status: 'paid' as const };
        });
        setInputs({ obligations });
        setEditing(null);
        setMarkedPaid(true);
    };
    const undoPaid = (id: string) => {
        const obligations = inputs.obligations.map((o) => (o.id === id ? { ...o, status: 'expected' as const } : o));
        setInputs({ obligations, billsState: obligations.some((o) => o.direction === 'payment' && o.status === 'expected') ? 'entered' : inputs.billsState });
    };
    const row = (o: Obligation) =>
        editing === o.id ? (
            <AddItem
                key={o.id}
                direction={o.direction}
                reserves={inputs.reserves}
                today={today}
                initial={o}
                onAdd={replaceObligation}
                onCancel={() => setEditing(null)}
                onMarkPaid={() => markPaid(o.id)}
                onRemove={() => removeObligation(o.id)}
            />
        ) : (
            <div className="item" key={o.id}>
                <div className="t">
                    <div>{o.label}</div>
                    <small>{describeItem(o, inputs.reserves)}</small>
                </div>
                <button type="button" className="icon-btn" aria-label={`Change ${o.label}`} disabled={busy} onClick={() => setEditing(o.id)}>
                    Change
                </button>
            </div>
        );
    const addReserve = () => {
        if (!newReserve) return;
        const pence = parsePoundsToPence(newReserve.amount);
        if (!newReserve.label.trim() || pence === null) {
            setNewReserve({ ...newReserve, error: !newReserve.label.trim() ? 'Name it, like Tax reserve.' : AMOUNT_ERROR });
            return;
        }
        setInputs({ reserves: [...inputs.reserves, { id: newId(), label: newReserve.label.trim(), amountPence: pence, currency: 'GBP' }], reservesState: 'entered' });
        setNewReserve(null);
    };
    const removeReserve = (id: string) => {
        const reserves = inputs.reserves.filter((r) => r.id !== id);
        const obligations = inputs.obligations.map((o) => (o.reserveId === id ? { ...o, reserveId: null } : o));
        setInputs({ reserves, obligations, reservesState: reserves.length ? 'entered' : 'unknown' });
    };

    const save = async () => {
        const e: Record<string, string> = {};
        const balance = d.balance.trim() ? parsePoundsToPence(d.balance.trim().replace(/^-/, '')) : null;
        const negative = d.balance.trim().startsWith('-');
        if (d.balance.trim() && balance === null) e.balance = AMOUNT_ERROR;
        if (dayNumberFromKey(d.balanceDate) === null) e.balanceDate = 'Choose the date you checked your balance.';
        else if (balanceDays < 0) e.balanceDate = "That date hasn't happened yet.";
        const buffer = d.buffer.trim() ? parsePoundsToPence(d.buffer) : null;
        if (d.buffer.trim() && buffer === null) e.buffer = AMOUNT_ERROR;
        setErrors(e);
        if (Object.keys(e).length) {
            document.getElementById(Object.keys(e)[0] === 'balanceDate' ? 'balance-date' : Object.keys(e)[0])?.focus();
            return;
        }
        const next: BusinessInputs = {
            ...inputs,
            balance: balance === null ? null : { id: inputs.balance?.id ?? newId(), amountPence: negative ? -balance : balance, currency: 'GBP', asOf: d.balanceDate },
            bufferPence: buffer,
        };
        setSaveState({ status: 'saving' });
        try {
            await repo.saveInputs(ws.business.id, next);
            try {
                localStorage.removeItem(key);
            } catch {
                // ignore
            }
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
                onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                }}
                noValidate
            >
                <div className="screen-head">
                    <h1>Money setup</h1>
                    <p className="muted">What Stash needs to answer "Can the business afford this?". Nothing is shared or sent to your bank.</p>
                </div>

                <section className="card stack" aria-labelledby="bal-h">
                    <h2 id="bal-h">Bank balance</h2>
                    <MoneyField id="balance" label="Cash in your business accounts" hint="Add up every business account. Put a minus sign in front if you're overdrawn." value={d.balance} onChange={(v) => setDraft({ ...d, balance: v })} error={errors.balance} />
                    <div className="field">
                        <label htmlFor="balance-date">Checked on</label>
                        <input id="balance-date" type="date" className="input" value={d.balanceDate} max={today} onChange={(e) => setDraft({ ...d, balanceDate: e.target.value })} aria-invalid={errors.balanceDate ? 'true' : undefined} />
                        {errors.balanceDate && <p className="error">{errors.balanceDate}</p>}
                        {!errors.balanceDate && balanceDays > STALE_AFTER_DAYS && <p className="error">This is {balanceDays} days old. Check your bank and update it, or answers will wait.</p>}
                    </div>
                    {markedPaid && (
                        <p className="notice" role="status">
                            You marked something paid or received. Check that your balance includes it, and update the date you checked.
                        </p>
                    )}
                </section>

                <section className="card" aria-labelledby="bills-h">
                    <h2 id="bills-h">Bills due in the next 30 days</h2>
                    {duplicates.map((p) => {
                        const a = byId(p.aId);
                        const b = byId(p.bId);
                        return (
                            <div className="verdict wait" key={`${p.aId}-${p.bId}`} style={{ marginBottom: 12 }}>
                                <h2>Entered twice?</h2>
                                <p className="muted">
                                    "{a.label}" {formatPence(a.amountPence)} on {formatDayKey(a.dueDate)} and "{b.label}" {formatPence(b.amountPence)} on {formatDayKey(b.dueDate)} look like the same {a.direction === 'payment' ? 'bill' : 'payment'}.
                                </p>
                                <div className="btn-row" style={{ marginTop: 10 }}>
                                    <button type="button" className="btn btn-outline" onClick={() => setInputs({ obligations: resolveAsDuplicate(inputs.obligations, a.id, b.id) })}>
                                        Same one, count it once
                                    </button>
                                    <button type="button" className="btn btn-outline" onClick={() => setInputs({ obligations: resolveAsDistinct(inputs.obligations, a.id, b.id) })}>
                                        Both are real
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                    {bills.length === 0 && adding !== 'payment' && (
                        <label className="check" style={{ padding: '6px 0 10px' }}>
                            <input type="checkbox" checked={inputs.billsState === 'confirmed_none'} onChange={(e) => setInputs({ billsState: e.target.checked ? 'confirmed_none' : 'unknown' })} />
                            <span>No bills are due in the next 30 days</span>
                        </label>
                    )}
                    {bills.map(row)}
                    {adding === 'payment' ? (
                        <AddItem direction="payment" reserves={inputs.reserves} today={today} onAdd={addObligation} onCancel={() => setAdding(null)} />
                    ) : (
                        <button type="button" className="btn btn-outline" style={{ marginTop: 10 }} onClick={() => setAdding('payment')} disabled={inputs.billsState === 'confirmed_none' || busy}>
                            Add a bill
                        </button>
                    )}
                </section>

                <section className="card" aria-labelledby="in-h">
                    <h2 id="in-h">Money coming in</h2>
                    <p className="meta">Customer payments you expect in the next 30 days. Optional.</p>
                    {incoming.map(row)}
                    {adding === 'receipt' ? (
                        <AddItem direction="receipt" reserves={inputs.reserves} today={today} onAdd={addObligation} onCancel={() => setAdding(null)} />
                    ) : (
                        <button type="button" className="btn btn-outline" style={{ marginTop: 10 }} onClick={() => setAdding('receipt')} disabled={busy}>
                            Add money coming in
                        </button>
                    )}
                </section>

                {settled.length > 0 && (
                    <details className="disclosure">
                        <summary>Paid or received ({settled.length})</summary>
                        <div className="body">
                            <p className="meta">Already in your balance, so not counted again.</p>
                            {settled.map((o) => (
                                <div className="item" key={o.id}>
                                    <div className="t">
                                        <div>{o.label}</div>
                                        <small>{describeItem(o, inputs.reserves)}</small>
                                    </div>
                                    <button type="button" className="icon-btn" aria-label={`Undo ${o.label}`} disabled={busy} onClick={() => undoPaid(o.id)}>
                                        Undo
                                    </button>
                                </div>
                            ))}
                        </div>
                    </details>
                )}

                <section className="card" aria-labelledby="res-h">
                    <h2 id="res-h">Money set aside</h2>
                    <p className="meta">A tax reserve or anything else you don't want to spend.</p>
                    {inputs.reserves.length === 0 && !newReserve && (
                        <label className="check" style={{ padding: '6px 0 10px' }}>
                            <input type="checkbox" checked={inputs.reservesState === 'confirmed_none'} onChange={(e) => setInputs({ reservesState: e.target.checked ? 'confirmed_none' : 'unknown' })} />
                            <span>I don't keep money aside</span>
                        </label>
                    )}
                    {inputs.reserves.map((r) => (
                        <div className="item" key={r.id}>
                            <div className="t">
                                <div>{r.label}</div>
                                <small>{formatPence(r.amountPence)}</small>
                            </div>
                            <button type="button" className="icon-btn" aria-label={`Remove ${r.label}`} onClick={() => removeReserve(r.id)}>
                                Remove
                            </button>
                        </div>
                    ))}
                    {newReserve ? (
                        <div className="subform" role="group" aria-label="New reserve">
                            <div className="field">
                                <label htmlFor="res-label">Name</label>
                                <input id="res-label" className="input" value={newReserve.label} placeholder="Tax reserve" onChange={(e) => setNewReserve({ ...newReserve, label: e.target.value })} />
                            </div>
                            <MoneyField id="res-amount" label="Amount" value={newReserve.amount} onChange={(v) => setNewReserve({ ...newReserve, amount: v })} />
                            {newReserve.error && <p className="error">{newReserve.error}</p>}
                            <div className="btn-row">
                                <button type="button" className="btn btn-outline" onClick={addReserve}>Add this reserve</button>
                                <button type="button" className="textlink" onClick={() => setNewReserve(null)}>Cancel</button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" className="btn btn-outline" style={{ marginTop: 10 }} onClick={() => setNewReserve({ label: '', amount: '' })} disabled={inputs.reservesState === 'confirmed_none'}>
                            Add money set aside
                        </button>
                    )}
                </section>

                <section className="card stack" aria-labelledby="buf-h">
                    <h2 id="buf-h">Buffer</h2>
                    <MoneyField id="buffer" label="The cushion you always want left" hint="Stash never counts this as money you can spend." value={d.buffer} onChange={(v) => setDraft({ ...d, buffer: v })} error={errors.buffer} />
                </section>

                {saveState.status === 'error' && (
                    <p className="form-error" role="alert">
                        Couldn't save: {saveState.message} Your entries are kept; try again.
                    </p>
                )}
                <button type="submit" className="btn btn-primary" disabled={saveState.status === 'saving' || busy}>
                    {saveState.status === 'saving' ? 'Saving…' : editing ? 'Finish changing first' : busy ? 'Finish adding first' : 'Save money setup'}
                </button>
            </form>
        </div>
    );
}
