import { useRef, useState } from 'react';
import {
    formatDayKey,
    formatPence,
    isAlreadyRecorded,
    parsePoundsToPence,
    parseStatement,
    suggestCategory,
    type MoneyRecord,
    type ParsedStatement,
    type RecordKind,
    type RecordSource,
    type StatementRow,
} from '@business';
import { dayNumberFromKey } from '../../../utils/calendarDays';
import { useApp, useWorkspace } from '../workspace';
import { ReaderUnavailable, sampleReader, sampleStatementCsv, unavailableReader } from '../data/screenshotReader';
import { Money } from '../components/Money';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { newId } from '../ids';
import { navigate } from '../router';
import { categoriesFor, KIND_LABEL } from './Records';
import { NotFound } from './NotFound';

type Mode = 'choose' | 'screenshot' | 'statement' | 'manual';

interface ReviewRow extends StatementRow {
    include: boolean;
    already: boolean;
}

interface Review {
    source: RecordSource;
    rows: ReviewRow[];
    problems: ParsedStatement['problems'];
    closingBalance: ParsedStatement['closingBalance'];
    /** Sample rows (demo): said plainly on screen. */
    sample: boolean;
    fileName: string;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Add money that already went in or out: bank screenshot, statement file, or by hand. Everything is reviewed before it is saved. */
export function AddRecords({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const { repo } = useApp();
    const today = todayKey();
    const [mode, setMode] = useState<Mode>('choose');
    const [review, setReview] = useState<Review | null>(null);
    const [reading, setReading] = useState(false);
    const [fileError, setFileError] = useState<string | null>(null);
    const [useBalance, setUseBalance] = useState(false);
    const [saveState, setSaveState] = useState<{ status: 'idle' | 'saving' | 'error'; message?: string }>({ status: 'idle' });
    const [savedCount, setSavedCount] = useState<number | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);

    if (ws.status === 'loading') return <Loading what="your records" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const base = `/b/${ws.business.id}`;
    const isDemo = !!ws.business.isDemo;
    const reader = isDemo ? sampleReader : unavailableReader;

    const startReview = (source: RecordSource, parsed: ParsedStatement, fileName: string, sample = false) => {
        const rows = parsed.rows.map((r) => {
            const already = isAlreadyRecorded(ws.records, r);
            return { ...r, already, include: !already };
        });
        const cb = parsed.closingBalance;
        const newerBalance = !!cb && (!ws.inputs.balance || cb.date > ws.inputs.balance.asOf);
        setUseBalance(newerBalance);
        setReview({ source, rows, problems: parsed.problems, closingBalance: cb, sample, fileName });
    };

    const readStatement = async (file: File) => {
        setFileError(null);
        if (file.size > MAX_FILE_BYTES) return setFileError('That file is over 5 MB. Export a shorter date range and try again.');
        const text = await file.text();
        const parsed = parseStatement(text);
        if (parsed.rows.length === 0) {
            setFileError(parsed.problems[0]?.message ?? 'There were no transactions in that file.');
            return;
        }
        startReview('statement', parsed, file.name);
    };

    const readScreenshot = async (file: File) => {
        setFileError(null);
        if (!file.type.startsWith('image/')) return setFileError('Choose a picture: a screenshot from your banking app.');
        setReading(true);
        try {
            const rows = await reader.read(file, today);
            startReview('screenshot', { rows, problems: [], closingBalance: null, firstDate: null, lastDate: null }, file.name, reader.kind === 'sample');
        } catch (e) {
            setFileError(e instanceof ReaderUnavailable ? e.message : 'Stash couldn\'t read that picture. Try a clearer screenshot, or add the records by hand.');
        } finally {
            setReading(false);
        }
    };

    const saveRows = async (records: MoneyRecord[], balance?: { amountPence: number; date: string } | null) => {
        setSaveState({ status: 'saving' });
        try {
            await repo.addRecords(ws.business.id, records);
            if (balance) {
                await repo.saveInputs(ws.business.id, { ...ws.inputs, balance: { id: ws.inputs.balance?.id ?? newId(), amountPence: balance.amountPence, currency: 'GBP', asOf: balance.date } });
            }
            setSaveState({ status: 'idle' });
            return true;
        } catch (e) {
            setSaveState({ status: 'error', message: e instanceof Error ? e.message : 'Could not save.' });
            return false;
        }
    };

    const saveReview = async () => {
        if (!review) return;
        const chosen = review.rows.filter((r) => r.include);
        const ok = await saveRows(
            chosen.map((r) => ({ id: newId(), date: r.date, label: r.label, amountPence: r.amountPence, currency: 'GBP', direction: r.direction, kind: r.kind, category: r.category, source: review.source })),
            useBalance ? review.closingBalance : null,
        );
        if (ok) navigate(`${base}/records`);
    };

    const head = (title: string, sub: string) => (
        <div className="screen-head">
            <h1>{title}</h1>
            <p className="muted">{sub}</p>
        </div>
    );
    const back = mode === 'choose' && !review ? { to: `${base}/records`, label: 'Money in and out' } : { to: `${base}/records/add`, label: 'Add money records' };
    const resetTo = (m: Mode) => {
        setMode(m);
        setReview(null);
        setFileError(null);
        setSavedCount(null);
    };

    // ---------------------------------------------------------------- Review step
    if (review) {
        const chosen = review.rows.filter((r) => r.include);
        const inTotal = chosen.filter((r) => r.direction === 'in').reduce((s, r) => s + r.amountPence, 0);
        const outTotal = chosen.filter((r) => r.direction === 'out').reduce((s, r) => s + r.amountPence, 0);
        const already = review.rows.filter((r) => r.already).length;
        const setRow = (i: number, patch: Partial<ReviewRow>) => setReview({ ...review, rows: review.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
        return (
            <div className="page">
                <TopBar business={ws.business} back={{ to: `${base}/records/add`, label: 'Start again' }} />
                <div className="narrow stack">
                    {head('Check before saving', `${review.rows.length} found in ${review.fileName}. Untick anything that isn't business money, and fix any category.`)}
                    {review.sample && (
                        <p className="notice demo" role="note">
                            Demo: these are sample rows, not a reading of your picture. In the real product the Stash scanning service reads the screenshot.
                        </p>
                    )}
                    {already > 0 && (
                        <p className="notice" role="note">
                            {already} {already === 1 ? 'row is' : 'rows are'} already in your records, so {already === 1 ? "it's" : "they're"} unticked and won't be added twice.
                        </p>
                    )}
                    {review.problems.length > 0 && (
                        <details className="disclosure" open>
                            <summary>
                                {review.problems.length} {review.problems.length === 1 ? 'line' : 'lines'} Stash couldn't read
                            </summary>
                            <div className="body">
                                <ul className="plain">
                                    {review.problems.map((p) => (
                                        <li key={p.line}>
                                            Line {p.line}: {p.message}
                                        </li>
                                    ))}
                                </ul>
                                <p className="meta">Nothing from these lines is added. Add them by hand if they matter.</p>
                            </div>
                        </details>
                    )}
                    <section className="card" aria-label="Rows to add">
                        {review.rows.map((r, i) => {
                            const options = categoriesFor(r.kind, r.direction);
                            return (
                                <div className={`review-row ${r.include ? '' : 'off'}`} key={`${r.line}-${i}`}>
                                    <label className="check">
                                        <input type="checkbox" checked={r.include} onChange={(e) => setRow(i, { include: e.target.checked })} />
                                        <span className="t">
                                            <span className="l">{r.label}</span>
                                            <small className="meta">
                                                {formatDayKey(r.date)}
                                                {r.already ? ' · already in your records' : ''}
                                            </small>
                                        </span>
                                        <span className={`amt ${r.direction === 'in' ? 'in' : ''}`}>
                                            {r.direction === 'in' ? '+' : '−'}
                                            {formatPence(r.amountPence, { always2dp: true })}
                                        </span>
                                    </label>
                                    {r.include && (
                                        <div className="two compact">
                                            <select className="input" aria-label={`What ${r.label} was`} value={r.kind} onChange={(e) => {
                                                const kind = e.target.value as RecordKind;
                                                setRow(i, { kind, category: categoriesFor(kind, r.direction)[0] });
                                            }}>
                                                {(Object.keys(KIND_LABEL) as RecordKind[]).map((k) => (
                                                    <option key={k} value={k}>
                                                        {KIND_LABEL[k]}
                                                    </option>
                                                ))}
                                            </select>
                                            <select className="input" aria-label={`Category for ${r.label}`} value={r.category} disabled={options.length === 1} onChange={(e) => setRow(i, { category: e.target.value })}>
                                                {options.map((c) => (
                                                    <option key={c}>{c}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </section>
                    {review.closingBalance && (
                        <label className="check card">
                            <input type="checkbox" checked={useBalance} onChange={(e) => setUseBalance(e.target.checked)} />
                            <span>
                                Also update my bank balance to <strong>{formatPence(review.closingBalance.amountPence)}</strong>, checked on {formatDayKey(review.closingBalance.date)}
                                <br />
                                <small className="meta">
                                    The balance at the end of this statement. Only right if this is your only business account
                                    {ws.inputs.balance ? `; your balance now is ${formatPence(ws.inputs.balance.amountPence)} from ${formatDayKey(ws.inputs.balance.asOf)}` : ''}.
                                </small>
                            </span>
                        </label>
                    )}
                    <p className="meta" aria-live="polite">
                        Adding {chosen.length}: <Money pence={inTotal} /> in, <Money pence={outTotal} /> out.
                    </p>
                    {saveState.status === 'error' && (
                        <p className="form-error" role="alert">
                            Couldn't save: {saveState.message} Nothing was added; try again.
                        </p>
                    )}
                    <button className="btn btn-primary" disabled={chosen.length === 0 || saveState.status === 'saving'} onClick={() => void saveReview()}>
                        {saveState.status === 'saving' ? 'Saving…' : `Save ${chosen.length} record${chosen.length === 1 ? '' : 's'}`}
                    </button>
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------------- Choose
    if (mode === 'choose') {
        return (
            <div className="page">
                <TopBar business={ws.business} back={back} />
                <div className="narrow stack">
                    {head('Add money records', 'Money that has already gone in or out. You check every row before anything is saved.')}
                    <nav className="navrows" aria-label="Ways to add">
                        <button type="button" className="navrow" onClick={() => resetTo('screenshot')}>
                            <span className="t">
                                Upload a bank screenshot
                                <small>A picture from your banking app, from your phone or computer</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </button>
                        <button type="button" className="navrow" onClick={() => resetTo('statement')}>
                            <span className="t">
                                Import a statement file
                                <small>The CSV file your bank lets you download</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </button>
                        <button type="button" className="navrow" onClick={() => resetTo('manual')}>
                            <span className="t">
                                Add by hand
                                <small>Cash sales, cash costs, or anything not in a statement</small>
                            </span>
                            <span className="chev" aria-hidden="true">›</span>
                        </button>
                    </nav>
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------------- Screenshot / statement
    if (mode === 'screenshot' || mode === 'statement') {
        const shot = mode === 'screenshot';
        return (
            <div className="page">
                <TopBar business={ws.business} back={back} />
                <div className="narrow stack">
                    {shot
                        ? head('Upload a bank screenshot', 'Take a screenshot of your transactions in your banking app, then choose it here.')
                        : head('Import a statement file', 'In your online banking, download your business account statement as a CSV file, then choose it here.')}
                    {shot && !isDemo && (
                        <p className="notice" role="note">
                            Screenshot reading isn't connected in this preview. Import a statement file or add records by hand instead.
                        </p>
                    )}
                    <input
                        ref={fileInput}
                        type="file"
                        className="visually-hidden"
                        accept={shot ? 'image/*' : '.csv,text/csv'}
                        aria-label={shot ? 'Choose a screenshot' : 'Choose a statement file'}
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void (shot ? readScreenshot(f) : readStatement(f));
                        }}
                    />
                    {fileError && (
                        <p className="form-error" role="alert">
                            {fileError}
                        </p>
                    )}
                    <button className="btn btn-primary" disabled={reading} onClick={() => fileInput.current?.click()}>
                        {reading ? 'Reading your screenshot…' : shot ? 'Choose a screenshot' : 'Choose a CSV file'}
                    </button>
                    {!shot && (
                        <details className="disclosure">
                            <summary>What file works?</summary>
                            <div className="body stack" style={{ gap: 8 }}>
                                <p className="muted">
                                    A CSV with a date, a description, and either one amount column or separate paid in / paid out columns. Most UK banks offer this under
                                    "Download statement" or "Export transactions". A balance column lets Stash offer to update your balance too.
                                </p>
                                <p className="meta">The file is read in your browser. Nothing is saved until you check the rows and press Save.</p>
                            </div>
                        </details>
                    )}
                    {!shot && isDemo && (
                        <button type="button" className="textlink" onClick={() => startReview('statement', parseStatement(sampleStatementCsv(today)), 'sample-statement.csv')}>
                            No file to hand? Try a sample statement
                        </button>
                    )}
                    {shot && !isDemo && (
                        <button type="button" className="textlink" onClick={() => resetTo('statement')}>
                            Import a statement file instead
                        </button>
                    )}
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------------- Manual
    return (
        <div className="page">
            <TopBar business={ws.business} back={back} />
            <ManualRecord
                today={today}
                saving={saveState.status === 'saving'}
                error={saveState.status === 'error' ? saveState.message ?? null : null}
                savedCount={savedCount}
                onSave={async (r) => {
                    const ok = await saveRows([r]);
                    if (ok) {
                        setSavedCount((n) => (n ?? 0) + 1);
                        ws.reload();
                    }
                    return ok;
                }}
                onDone={() => navigate(`${base}/records`)}
            />
        </div>
    );
}

function ManualRecord({
    today,
    saving,
    error,
    savedCount,
    onSave,
    onDone,
}: {
    today: string;
    saving: boolean;
    error: string | null;
    savedCount: number | null;
    onSave: (r: MoneyRecord) => Promise<boolean>;
    onDone: () => void;
}) {
    const [direction, setDirection] = useState<'in' | 'out'>('in');
    const [label, setLabel] = useState('');
    const [amount, setAmount] = useState('');
    const [date, setDate] = useState(today);
    const [cash, setCash] = useState(true);
    const [kind, setKind] = useState<RecordKind | null>(null);
    const [category, setCategory] = useState<string | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const guess = suggestCategory(label, direction);
    const k = kind ?? guess.kind;
    const options = categoriesFor(k, direction);
    const cat = category && options.includes(category) ? category : kind ? options[0] : guess.category;

    const submit = async () => {
        const e: Record<string, string> = {};
        const pence = parsePoundsToPence(amount);
        if (!label.trim()) e.label = direction === 'in' ? 'Say what it was, like Cash takings.' : 'Say what it was, like Milk and coffee.';
        if (pence === null || pence <= 0) e.amount = 'Enter the amount as a number, like 45 or 45.50.';
        const n = dayNumberFromKey(date);
        if (n === null) e.date = 'Choose a date.';
        else if (n > dayNumberFromKey(today)!) e.date = "That date hasn't happened yet. Future money goes in Money setup.";
        setErrors(e);
        if (Object.keys(e).length) return;
        const ok = await onSave({ id: newId(), date, label: label.trim(), amountPence: pence!, currency: 'GBP', direction, kind: k, category: cat, source: 'manual', ...(cash ? { cash: true } : {}) });
        if (ok) {
            setLabel('');
            setAmount('');
            setKind(null);
            setCategory(null);
        }
    };

    return (
        <form
            className="narrow stack"
            noValidate
            onSubmit={(e) => {
                e.preventDefault();
                void submit();
            }}
        >
            <div className="screen-head">
                <h1>Add by hand</h1>
                <p className="muted">For cash sales and costs, or anything your statement doesn't show.</p>
            </div>
            {savedCount !== null && (
                <p className="notice" role="status">
                    Saved {savedCount} record{savedCount === 1 ? '' : 's'}. Add another, or{' '}
                    <button type="button" className="textlink inline" onClick={onDone}>
                        see your records
                    </button>
                    .
                </p>
            )}
            <div className="segmented" role="radiogroup" aria-label="Which way">
                <label>
                    <input type="radio" name="dir" checked={direction === 'in'} onChange={() => (setDirection('in'), setKind(null))} />
                    <span>Money in</span>
                </label>
                <label>
                    <input type="radio" name="dir" checked={direction === 'out'} onChange={() => (setDirection('out'), setKind(null))} />
                    <span>Money out</span>
                </label>
            </div>
            <div className="field">
                <label htmlFor="m-label">What was it?</label>
                <input id="m-label" className="input" value={label} placeholder={direction === 'in' ? 'Cash takings' : 'Milk and coffee'} onChange={(e) => setLabel(e.target.value)} aria-invalid={errors.label ? 'true' : undefined} />
                {errors.label && <p className="error">{errors.label}</p>}
            </div>
            <div className="two">
                <div className="field">
                    <label htmlFor="m-amount">Amount</label>
                    <div className="money-input">
                        <span aria-hidden="true">£</span>
                        <input id="m-amount" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={errors.amount ? 'true' : undefined} />
                    </div>
                    {errors.amount && <p className="error">{errors.amount}</p>}
                </div>
                <div className="field">
                    <label htmlFor="m-date">On</label>
                    <input id="m-date" type="date" className="input" value={date} max={today} onChange={(e) => setDate(e.target.value)} aria-invalid={errors.date ? 'true' : undefined} />
                    {errors.date && <p className="error">{errors.date}</p>}
                </div>
            </div>
            <label className="check">
                <input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} />
                <span>Paid in cash</span>
            </label>
            <details className="disclosure">
                <summary>
                    Filed as: {KIND_LABEL[k]}, {cat}
                </summary>
                <div className="body two">
                    <div className="field">
                        <label htmlFor="m-kind">What it was</label>
                        <select id="m-kind" className="input" value={k} onChange={(e) => (setKind(e.target.value as RecordKind), setCategory(null))}>
                            {(Object.keys(KIND_LABEL) as RecordKind[]).map((x) => (
                                <option key={x} value={x}>
                                    {KIND_LABEL[x]}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="field">
                        <label htmlFor="m-cat">Category</label>
                        <select id="m-cat" className="input" value={cat} disabled={options.length === 1} onChange={(e) => (setKind(k), setCategory(e.target.value))}>
                            {options.map((c) => (
                                <option key={c}>{c}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </details>
            {error && (
                <p className="form-error" role="alert">
                    Couldn't save: {error} Your entry is kept; try again.
                </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save record'}
            </button>
        </form>
    );
}
