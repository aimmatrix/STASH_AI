import { useMemo } from 'react';
import { costsByCategory, describeAssumption, forecastCash, formatDayKey, invoiceState, invoiceSummary, isInvoice, monthlySummaries } from '@business';
import { useWorkspace } from '../workspace';
import { monthName } from '../components/MonthChart';
import { Money } from '../components/Money';
import { ErrorView, Loading, MissingList } from '../components/States';
import { TopBar } from '../components/TopBar';
import { addDays, todayKey } from '../dates';
import { describeYearEnd } from './Details';
import { NotFound } from './NotFound';

/**
 * The accountant pack (plan §6.9): one printable page, saved as PDF from the
 * browser's print dialog. Built from the same figures as every other screen.
 */
export function Pack({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const today = todayKey();
    const forecast = useMemo(() => (ws.status === 'ready' ? forecastCash(ws.inputs, today) : null), [ws, today]);
    if (ws.status === 'loading') return <Loading what="your accountant pack" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const { business, inputs, records, decisions } = ws;
    const d = business.details ?? {};
    const base = `/b/${business.id}`;
    const months = monthlySummaries(records, today, 3);
    const from = `${months[0].month}-01`;
    const costs = costsByCategory(records, from, today);
    const invoices = inputs.obligations.filter(isInvoice);
    const owed = invoices.filter((o) => ['overdue', 'due_soon', 'open'].includes(invoiceState(o, today)));
    const inv = invoiceSummary(inputs.obligations, today);
    const bills = inputs.obligations.filter((o) => o.direction === 'payment' && o.status === 'expected').sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
    const reserveName = (id: string | null | undefined) => inputs.reserves.find((r) => r.id === id)?.label;

    return (
        <div className="page pack">
            <div className="no-print">
                <TopBar business={business} back={{ to: `${base}/export`, label: 'Export' }} />
                <div className="pack-actions">
                    <button className="btn btn-primary" onClick={() => window.print()}>
                        Print or save as PDF
                    </button>
                    <p className="meta">In the print window, choose "Save as PDF" to get a file you can email to your accountant.</p>
                </div>
            </div>
            <article className="pack-sheet">
                <header className="pack-head">
                    <div>
                        <p className="meta">Accountant pack · prepared {formatDayKey(today, { year: true })}</p>
                        <h1>{business.tradingName}</h1>
                        <p className="muted">
                            {[d.legalName && d.legalName !== business.tradingName ? d.legalName : null, business.entityType === 'limited_company' ? 'Limited company' : 'Sole trader']
                                .filter(Boolean)
                                .join(' · ')}
                        </p>
                    </div>
                    <dl className="pack-facts">
                        <dt>Year end</dt>
                        <dd>{describeYearEnd(d.yearEnd) ?? 'Not given'}</dd>
                        <dt>VAT</dt>
                        <dd>{d.vatStatus === 'registered' ? `Registered${d.vatNumber ? ` (${d.vatNumber})` : ''}` : d.vatStatus === 'not_registered' ? 'Not registered' : 'Not given'}</dd>
                        <dt>Accountant</dt>
                        <dd>{d.accountantName ? `${d.accountantName}${d.accountantEmail ? `, ${d.accountantEmail}` : ''}` : 'Not given'}</dd>
                        <dt>Currency</dt>
                        <dd>GBP</dd>
                    </dl>
                </header>

                <section>
                    <h2>Cash position</h2>
                    {forecast?.status === 'complete' ? (
                        <table>
                            <tbody>
                                <tr><td>Cash in the bank (checked {formatDayKey(forecast.balanceAsOf, { year: true })})</td><td><Money pence={forecast.cashPence} /></td></tr>
                                <tr><td>Confirmed money coming in, next 30 days</td><td><Money pence={forecast.receiptsPence} /></td></tr>
                                <tr><td>Bills and owner pay, next 30 days</td><td><Money pence={-forecast.commitmentsPence} /></td></tr>
                                {inputs.reserves.map((r) => (
                                    <tr key={r.id}><td>{r.label}</td><td><Money pence={-r.amountPence} /></td></tr>
                                ))}
                                <tr><td>Operating buffer</td><td><Money pence={-forecast.bufferPence} /></td></tr>
                                <tr className="total">
                                    <td>{forecast.firstShortfall ? `Short from ${formatDayKey(forecast.firstShortfall.date)}` : `Uncommitted at the lowest point (${formatDayKey(forecast.lowest.date)})`}</td>
                                    <td><Money pence={forecast.firstShortfall ? -forecast.largestGap!.gapPence : forecast.uncommittedPence} /></td>
                                </tr>
                            </tbody>
                        </table>
                    ) : (
                        <>
                            <p>Not complete. Missing:</p>
                            {forecast?.status === 'incomplete' && <MissingList missing={forecast.missing} />}
                        </>
                    )}
                    {forecast?.status === 'complete' && forecast.assumptions.length > 0 && (
                        <ul className="pack-notes">
                            {forecast.assumptions.map((a, i) => (
                                <li key={i}>{describeAssumption(a)}</li>
                            ))}
                        </ul>
                    )}
                </section>

                <section>
                    <h2>Money in and out, last three months</h2>
                    {records.length === 0 ? (
                        <p className="muted">No money records yet.</p>
                    ) : (
                        <table>
                            <thead>
                                <tr><th>Month</th><th>In from customers</th><th>Business costs</th><th>Left</th><th>Owner pay</th><th>Tax paid</th></tr>
                            </thead>
                            <tbody>
                                {months.map((m) => (
                                    <tr key={m.month}>
                                        <td>{monthName(m.month, true)}{m.month === today.slice(0, 7) ? ' (to date)' : ''}</td>
                                        <td><Money pence={m.takingsPence} /></td>
                                        <td><Money pence={m.costsPence} /></td>
                                        <td><Money pence={m.leftPence} /></td>
                                        <td><Money pence={m.ownerPayPence} /></td>
                                        <td><Money pence={m.taxPence} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <p className="pack-note">Cash records, not accounts: no accruals, depreciation or VAT split. Transfers between the business's own accounts are left out.</p>
                </section>

                {costs.length > 0 && (
                    <section>
                        <h2>Costs by category, {monthName(months[0].month)} to date</h2>
                        <table>
                            <tbody>
                                {costs.map((c) => (
                                    <tr key={c.category}><td>{c.category} ({c.count})</td><td><Money pence={c.totalPence} /></td></tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                <section>
                    <h2>Invoices</h2>
                    <p>
                        Owed: <Money pence={inv.owedPence} /> across {inv.openCount} invoice{inv.openCount === 1 ? '' : 's'}; overdue <Money pence={inv.overduePence} />. Paid in the last 30 days:{' '}
                        <Money pence={inv.receivedRecentlyPence} />.
                    </p>
                    {owed.length > 0 && (
                        <table>
                            <thead>
                                <tr><th>Invoice</th><th>Customer</th><th>Issued</th><th>Due</th><th>Amount</th></tr>
                            </thead>
                            <tbody>
                                {owed.map((o) => (
                                    <tr key={o.id}>
                                        <td>{o.invoice.number}</td>
                                        <td>{o.invoice.customer}</td>
                                        <td>{formatDayKey(o.invoice.issuedOn)}</td>
                                        <td>{formatDayKey(o.invoice.dueOn)}{invoiceState(o, today) === 'overdue' ? ' (late)' : ''}</td>
                                        <td><Money pence={o.amountPence} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>

                <section>
                    <h2>Bills due to {formatDayKey(addDays(today, 29))}</h2>
                    {bills.length === 0 ? (
                        <p className="muted">{inputs.billsState === 'confirmed_none' ? 'None due (confirmed by the owner).' : 'None entered.'}</p>
                    ) : (
                        <table>
                            <tbody>
                                {bills.map((o) => (
                                    <tr key={o.id}>
                                        <td>
                                            {o.label}
                                            {o.repeat === 'monthly' ? ' (monthly)' : ''}
                                            {o.nature === 'owner_money' ? ' (owner pay)' : ''}
                                            {o.reserveId ? ` (from ${reserveName(o.reserveId)})` : ''}
                                        </td>
                                        <td>{formatDayKey(o.dueDate)}</td>
                                        <td><Money pence={o.amountPence} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>

                {decisions.length > 0 && (
                    <section>
                        <h2>Saved decisions</h2>
                        <table>
                            <tbody>
                                {decisions.map((x) => (
                                    <tr key={x.id}>
                                        <td>{x.label}</td>
                                        <td>{formatDayKey(x.date)}</td>
                                        <td><Money pence={x.amountPence} /></td>
                                        <td>{x.fits ? 'Fitted' : 'Did not fit'} (checked {formatDayKey(x.calculatedOn)})</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}
                <footer className="pack-note">
                    Prepared by the owner with Stash for Business from records they entered or imported. A cash-planning summary, not a tax calculation or a set of
                    accounts. Calculation {forecast?.calcVersion}.
                </footer>
            </article>
        </div>
    );
}
