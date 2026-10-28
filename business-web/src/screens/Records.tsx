import { useMemo, useState } from 'react';
import {
    COST_CATEGORIES,
    costsByCategory,
    formatDayKey,
    INCOME_CATEGORIES,
    KIND_CATEGORY,
    monthlySummaries,
    possibleDoubleCharges,
    recurringCosts,
    type MoneyRecord,
    type RecordKind,
} from '@business';
import { useApp, useWorkspace } from '../workspace';
import { MonthChart, monthName, RankBars } from '../components/MonthChart';
import { Money } from '../components/Money';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { addDays, todayKey } from '../dates';
import { Link } from '../router';
import { NotFound } from './NotFound';

const SOURCE: Record<MoneyRecord['source'], string> = { manual: 'added by hand', statement: 'from a statement', screenshot: 'from a screenshot', demo: '' };

export const KIND_LABEL: Record<RecordKind, string> = {
    sale: 'Sale or customer payment',
    expense: 'Business cost',
    owner: 'Owner pay',
    transfer: 'Between my accounts',
    tax: 'Tax payment',
    loan: 'Loan',
};

/** The category list for a record kind; non-trading kinds have exactly one. */
export function categoriesFor(kind: RecordKind, direction: 'in' | 'out'): string[] {
    if (kind === 'sale') return [...INCOME_CATEGORIES];
    if (kind === 'expense') return [...COST_CATEGORIES];
    void direction;
    return [KIND_CATEGORY[kind]];
}

function RecordEditor({ record, onSave, onDelete, onCancel }: { record: MoneyRecord; onSave: (r: MoneyRecord) => void; onDelete: () => void; onCancel: () => void }) {
    const [kind, setKind] = useState<RecordKind>(record.kind);
    const [category, setCategory] = useState(record.category);
    const options = categoriesFor(kind, record.direction);
    const cat = options.includes(category) ? category : options[0];
    return (
        <div className="subform" role="group" aria-label={`Change ${record.label}`}>
            <div className="two">
                <div className="field">
                    <label htmlFor={`k-${record.id}`}>What it was</label>
                    <select id={`k-${record.id}`} className="input" value={kind} onChange={(e) => setKind(e.target.value as RecordKind)}>
                        {(Object.keys(KIND_LABEL) as RecordKind[]).map((k) => (
                            <option key={k} value={k}>
                                {KIND_LABEL[k]}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="field">
                    <label htmlFor={`c-${record.id}`}>Category</label>
                    <select id={`c-${record.id}`} className="input" value={cat} onChange={(e) => setCategory(e.target.value)} disabled={options.length === 1}>
                        {options.map((c) => (
                            <option key={c}>{c}</option>
                        ))}
                    </select>
                </div>
            </div>
            <div className="btn-row">
                <button type="button" className="btn btn-outline" onClick={() => onSave({ ...record, kind, category: cat })}>
                    Keep these changes
                </button>
                <button type="button" className="textlink" onClick={onCancel}>
                    Cancel
                </button>
                <span className="spacer" />
                <button type="button" className="textlink" onClick={onDelete}>
                    Remove record
                </button>
            </div>
        </div>
    );
}

/** Money already in and out (plan §6.2): monthly picture, where costs went, and every record. */
export function Records({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const today = todayKey();
    const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all');
    const [shown, setShown] = useState(25);
    const [editing, setEditing] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const records = ws.status === 'ready' ? ws.records : [];
    const months = useMemo(() => monthlySummaries(records, today, 3), [records, today]);
    const lastMonth = months[months.length - 2];
    const thirtyDaysAgo = addDays(today, -29);
    const costs = useMemo(() => costsByCategory(records, thirtyDaysAgo, today), [records, thirtyDaysAgo, today]);
    const worthALook = useMemo(() => recurringCosts(records).filter((r) => r.change === 'up').length + possibleDoubleCharges(records).length, [records]);

    if (ws.status === 'loading') return <Loading what="your money records" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const list = records.filter((r) => filter === 'all' || r.direction === filter);
    const visible = list.slice(0, shown);

    const act = async (fn: () => Promise<void>) => {
        setError(null);
        try {
            await fn();
            setEditing(null);
            ws.reload();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not save.');
        }
    };

    if (records.length === 0) {
        return (
            <div className="page">
                <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
                <div className="narrow stack">
                    <div className="screen-head">
                        <h1>Money in and out</h1>
                        <p className="muted">
                            Add what has already gone in and out of your business accounts: a bank screenshot, a statement file or cash sales by hand. Stash uses it to show
                            your month and spot costs worth a look.
                        </p>
                    </div>
                    <Link className="btn btn-primary" to={`${base}/records/add`}>
                        Add money records
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="page">
            <TopBar business={ws.business} back={{ to: base, label: 'Overview' }} />
            <div className="screen-head">
                <h1>Money in and out</h1>
                <p className="muted">
                    {records.length} records, the newest from {formatDayKey(records[0].date)}. Owner pay, tax and moving money between your own accounts are kept apart, so
                    this is not a profit figure.
                </p>
            </div>
            <div className="grid-2">
                <div className="stack">
                    <section className="card" aria-labelledby="months-h">
                        <h2 id="months-h">The last three months</h2>
                        <MonthChart months={months} currentMonth={today.slice(0, 7)} />
                        <div className="table-wrap" style={{ marginTop: 10 }}>
                            <table>
                                <thead>
                                    <tr>
                                        <th scope="col">Month</th>
                                        <th scope="col">In</th>
                                        <th scope="col">Costs</th>
                                        <th scope="col">Left</th>
                                        <th scope="col">Owner pay</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {months.map((m) => (
                                        <tr key={m.month}>
                                            <td>
                                                {monthName(m.month)}
                                                {m.month === today.slice(0, 7) ? ' (so far)' : ''}
                                            </td>
                                            <td><Money pence={m.takingsPence} /></td>
                                            <td><Money pence={m.costsPence} /></td>
                                            <td className={m.leftPence < 0 ? 'neg' : ''}><Money pence={m.leftPence} /></td>
                                            <td><Money pence={m.ownerPayPence} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {lastMonth && lastMonth.count > 0 && (
                            <p className="meta" style={{ marginTop: 8 }}>
                                In {monthName(lastMonth.month, true)}, <Money pence={lastMonth.leftPence} /> was left after costs, before owner pay and tax.
                            </p>
                        )}
                    </section>
                    <section className="card" aria-labelledby="cats-h">
                        <h2 id="cats-h">Where the costs went, last 30 days</h2>
                        {costs.length === 0 ? <p className="muted">No business costs in the last 30 days.</p> : <RankBars rows={costs.slice(0, 7).map((c) => ({ label: c.category, pence: c.totalPence }))} />}
                    </section>
                </div>
                <div className="stack">
                    <Link className="btn btn-primary" to={`${base}/records/add`}>
                        Add money records
                    </Link>
                    <nav className="navrows" aria-label="More">
                        <Link className="navrow" to={`${base}/costs`}>
                            <span className="t">
                                Spending review
                                <small>{worthALook ? `${worthALook} thing${worthALook === 1 ? '' : 's'} worth a look` : 'Regular costs, price rises, double charges'}</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </Link>
                    </nav>
                    <section className="card" aria-labelledby="list-h">
                        <div className="card-head">
                            <h2 id="list-h">Records</h2>
                            <div className="segmented small" role="radiogroup" aria-label="Show">
                                {(['all', 'in', 'out'] as const).map((f) => (
                                    <label key={f}>
                                        <input type="radio" name="filter" checked={filter === f} onChange={() => (setFilter(f), setShown(25))} />
                                        <span>{f === 'all' ? 'All' : f === 'in' ? 'In' : 'Out'}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                        {error && (
                            <p className="form-error" role="alert">
                                Couldn't save: {error}
                            </p>
                        )}
                        {visible.map((r, i) =>
                            editing === r.id ? (
                                <RecordEditor
                                    key={r.id}
                                    record={r}
                                    onCancel={() => setEditing(null)}
                                    onSave={(next) => void act(() => repo.updateRecord(ws.business.id, next))}
                                    onDelete={() => void act(() => repo.deleteRecord(ws.business.id, r.id))}
                                />
                            ) : (
                                <div key={r.id}>
                                    {(i === 0 || visible[i - 1].date.slice(0, 7) !== r.date.slice(0, 7)) && <p className="month-label">{monthName(r.date.slice(0, 7), true)}</p>}
                                    <button type="button" className="item item-btn" onClick={() => setEditing(r.id)} aria-label={`${r.label}, ${r.direction === 'in' ? 'in' : 'out'} ${(r.amountPence / 100).toFixed(2)} pounds. Change`}>
                                        <span className="t">
                                            <span className="l">{r.label}</span>
                                            <small>
                                                {[formatDayKey(r.date), r.category, r.cash ? 'cash' : '', SOURCE[r.source]].filter(Boolean).join(' · ')}
                                            </small>
                                        </span>
                                        <span className={`amt ${r.direction === 'in' ? 'in' : ''}`}>
                                            {r.direction === 'in' ? '+' : '−'}
                                            <Money pence={r.amountPence} />
                                        </span>
                                    </button>
                                </div>
                            ),
                        )}
                        {list.length > shown && (
                            <button type="button" className="btn btn-outline" style={{ marginTop: 12, width: '100%' }} onClick={() => setShown((n) => n + 60)}>
                                Show more ({list.length - shown} left)
                            </button>
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
}
