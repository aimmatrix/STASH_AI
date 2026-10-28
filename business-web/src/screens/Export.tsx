import { useMemo } from 'react';
import { forecastCash, forecastToCsv, moneyRecordsToCsv, recordsToCsv } from '@business';
import { useWorkspace } from '../workspace';
import { ErrorView, Loading } from '../components/States';
import { TopBar } from '../components/TopBar';
import { todayKey } from '../dates';
import { Link } from '../router';
import { NotFound } from './NotFound';

/** Make the file in the browser and hand it to the viewer; nothing is sent anywhere. */
function download(name: string, text: string): void {
    // The byte-order mark lets Excel read the file as UTF-8.
    const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'business';
}

/** Export for an accountant (plan §6.9): the owner's records and the 30-day forecast as CSV. */
export function Export({ businessId }: { businessId: string }) {
    const ws = useWorkspace(businessId);
    const today = todayKey();
    const forecast = useMemo(() => (ws.status === 'ready' ? forecastCash(ws.inputs, today) : null), [ws, today]);
    if (ws.status === 'loading') return <Loading what="your records" />;
    if (ws.status === 'missing') return <NotFound />;
    if (ws.status === 'error') return <ErrorView message={ws.message} onRetry={ws.reload} />;
    const { business } = ws;
    const base = `/b/${business.id}`;
    const name = slug(business.tradingName);

    const records = () =>
        download(
            `${name}-records-${today}.csv`,
            recordsToCsv({ tradingName: business.tradingName, entityType: business.entityType, exportedOn: today, inputs: ws.inputs, decisions: ws.decisions, reviews: ws.reviews }),
        );
    const money = () => download(`${name}-money-in-and-out-${today}.csv`, moneyRecordsToCsv(ws.records));
    const days = () => forecast?.status === 'complete' && download(`${name}-30-day-forecast-${today}.csv`, forecastToCsv(forecast));

    return (
        <div className="page">
            <TopBar business={business} back={{ to: base, label: 'Overview' }} />
            <div className="narrow stack">
                <div className="screen-head">
                    <h1>Export for your accountant</h1>
                    <p className="muted">Spreadsheet files (CSV) that open in Excel, Numbers or Google Sheets.</p>
                </div>
                <section className="card stack" aria-labelledby="pack-h">
                    <h2 id="pack-h">Accountant pack</h2>
                    <p className="muted">One page with your business details, cash position, the last three months, costs by category, invoices and upcoming bills. Print it or save it as a PDF.</p>
                    <Link className="btn btn-primary" to={`${base}/pack`}>
                        Open the accountant pack
                    </Link>
                </section>
                <section className="card stack" aria-labelledby="money-h">
                    <h2 id="money-h">Money in and out</h2>
                    <p className="muted">Every money record: date, description, amount, category, and whether it was cash.</p>
                    {ws.records.length > 0 ? (
                        <button className="btn btn-outline" onClick={money}>
                            Download money in and out
                        </button>
                    ) : (
                        <p className="notice">No money records yet.</p>
                    )}
                </section>
                <section className="card stack" aria-labelledby="rec-h">
                    <h2 id="rec-h">Your records</h2>
                    <p className="muted">
                        Your balance, bills, money coming in, money set aside and buffer, including items marked paid, plus saved decisions and weekly reviews. Each row
                        says whether Stash counted it.
                    </p>
                    <button className="btn btn-outline" onClick={records}>
                        Download records
                    </button>
                </section>
                <section className="card stack" aria-labelledby="fc-h">
                    <h2 id="fc-h">30-day forecast</h2>
                    <p className="muted">Every day's opening cash, money in and out, closing cash and headroom, the same figures as the website.</p>
                    {forecast?.status === 'complete' ? (
                        <button className="btn btn-outline" onClick={days}>
                            Download forecast
                        </button>
                    ) : (
                        <p className="notice">Available once your records are complete.</p>
                    )}
                </section>
                <p className="meta">The files are made in your browser and saved to your device. Nothing is sent to anyone.</p>
            </div>
        </div>
    );
}
