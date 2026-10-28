import { formatDayKey, formatPence, type DayRow } from '@business';

/** Every forecast day as an accessible table: the chart's figures in text. */
export function DayTable({ days }: { days: DayRow[] }) {
    return (
        <div className="table-wrap">
            <table>
                <caption className="visually-hidden">Cash and headroom on every day</caption>
                <thead>
                    <tr>
                        <th scope="col">Day</th>
                        <th scope="col">In</th>
                        <th scope="col">Out</th>
                        <th scope="col">Cash</th>
                        <th scope="col">Headroom</th>
                    </tr>
                </thead>
                <tbody>
                    {days.map((d) => (
                        <tr key={d.date}>
                            <th scope="row" style={{ fontWeight: 400, color: 'inherit' }}>{formatDayKey(d.date)}</th>
                            <td className="num">{d.receiptsPence ? formatPence(d.receiptsPence) : '–'}</td>
                            <td className="num">{d.paymentsPence ? formatPence(d.paymentsPence) : '–'}</td>
                            <td className="num">{formatPence(d.closingPence)}</td>
                            <td className={`num ${d.headroomPence < 0 ? 'neg' : ''}`}>{formatPence(d.headroomPence)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
