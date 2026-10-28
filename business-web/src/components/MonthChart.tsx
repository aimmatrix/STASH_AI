import { formatPence, type MonthSummary } from '@business';

const W = 600;
const H = 200;
const PAD = { top: 12, right: 8, bottom: 30, left: 8 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const monthName = (key: string, long = false) => {
    const m = Number(key.slice(5, 7)) - 1;
    return long ? new Date(Date.UTC(2000, m, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }) : MONTHS[m];
};

/**
 * Takings and costs side by side for each month. A picture of the table
 * below it, not more: the same figures are always shown as text too.
 */
export function MonthChart({ months, currentMonth }: { months: MonthSummary[]; currentMonth: string }) {
    const max = Math.max(1, ...months.flatMap((m) => [m.takingsPence, m.costsPence]));
    const slot = (W - PAD.left - PAD.right) / months.length;
    const barW = Math.min(46, slot / 3);
    const y = (v: number) => PAD.top + (1 - Math.max(0, v) / max) * (H - PAD.top - PAD.bottom);
    const summary = months
        .map((m) => `${monthName(m.month, true)}${m.month === currentMonth ? ' so far' : ''}: ${formatPence(m.takingsPence)} in, ${formatPence(m.costsPence)} costs`)
        .join('. ');
    return (
        <figure style={{ margin: 0 }}>
            <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
                <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="rgba(255,255,255,0.16)" />
                {months.map((m, i) => {
                    const cx = PAD.left + slot * i + slot / 2;
                    return (
                        <g key={m.month}>
                            <rect x={cx - barW - 3} y={y(m.takingsPence)} width={barW} height={H - PAD.bottom - y(m.takingsPence)} rx="4" fill="#43e5a0" opacity={m.month === currentMonth ? 0.55 : 1} />
                            <rect x={cx + 3} y={y(m.costsPence)} width={barW} height={H - PAD.bottom - y(m.costsPence)} rx="4" fill="#7d889a" opacity={m.month === currentMonth ? 0.55 : 1} />
                            <text x={cx} y={H - 9} textAnchor="middle" fill="#7d889a" fontSize="13">
                                {monthName(m.month)}
                                {m.month === currentMonth ? ' (so far)' : ''}
                            </text>
                        </g>
                    );
                })}
            </svg>
            <figcaption className="legend">
                <span><i className="sw in" aria-hidden="true" /> Money in from customers</span>
                <span><i className="sw out" aria-hidden="true" /> Business costs</span>
            </figcaption>
        </figure>
    );
}

/** Horizontal bars for a short ranked list, each with its figure written out. */
export function RankBars({ rows }: { rows: { label: string; pence: number; note?: string }[] }) {
    const max = Math.max(1, ...rows.map((r) => r.pence));
    return (
        <ul className="rank">
            {rows.map((r) => (
                <li key={r.label}>
                    <div className="rank-head">
                        <span>{r.label}</span>
                        <span className="money">{formatPence(r.pence)}</span>
                    </div>
                    <div className="rank-bar" aria-hidden="true">
                        <span style={{ width: `${Math.max(2, (r.pence / max) * 100)}%` }} />
                    </div>
                    {r.note && <small className="meta">{r.note}</small>}
                </li>
            ))}
        </ul>
    );
}
