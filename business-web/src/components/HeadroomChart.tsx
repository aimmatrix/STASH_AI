import { formatDayKey, formatPence, type DayRow } from '@business';

const W = 600;
const H = 180;
const PAD = { top: 14, right: 10, bottom: 40, left: 10 };

/**
 * Headroom on every forecast day as a step line, with the zero line (where a
 * protection would be broken) and the lowest point marked. The same figures
 * are available as a table next to it; this is a picture of them, not more.
 */
export function HeadroomChart({ days, title }: { days: DayRow[]; title: string }) {
    if (days.length === 0) return null;
    const values = days.map((d) => d.headroomPence);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const span = max - min || 1;
    const x = (i: number) => PAD.left + (i / Math.max(1, days.length - 1)) * (W - PAD.left - PAD.right);
    const y = (v: number) => PAD.top + ((max - v) / span) * (H - PAD.top - PAD.bottom);
    let path = `M ${x(0)} ${y(values[0])}`;
    for (let i = 1; i < values.length; i++) path += ` H ${x(i)} V ${y(values[i])}`;
    const lowestIndex = values.indexOf(Math.min(...values));
    const lowest = days[lowestIndex];
    const anyShort = min < 0;
    const zeroY = y(0);
    const summary = `${title}. Lowest point ${formatPence(lowest.headroomPence)} on ${formatDayKey(lowest.date)}.${anyShort ? ' Goes below zero.' : ' Stays above zero.'}`;
    return (
        <figure style={{ margin: 0 }}>
            <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
                {anyShort && <rect x={PAD.left} y={zeroY} width={W - PAD.left - PAD.right} height={H - PAD.bottom - zeroY} fill="rgba(248,113,113,0.08)" />}
                <line x1={PAD.left} x2={W - PAD.right} y1={zeroY} y2={zeroY} stroke="rgba(255,255,255,0.28)" strokeDasharray="4 5" />
                {/* Label the zero line on whichever side the line is further from, so they never overlap. */}
                <text
                    x={Math.abs(y(values[0]) - zeroY) > Math.abs(y(values[values.length - 1]) - zeroY) ? PAD.left : W - PAD.right}
                    y={zeroY + (min < 0 ? -6 : 14)}
                    textAnchor={Math.abs(y(values[0]) - zeroY) > Math.abs(y(values[values.length - 1]) - zeroY) ? 'start' : 'end'}
                    fill="#7d889a"
                    fontSize="12"
                >
                    £0 headroom
                </text>
                <path d={path} fill="none" stroke={anyShort ? '#f87171' : '#43e5a0'} strokeWidth="2.5" strokeLinejoin="round" />
                <circle cx={x(lowestIndex)} cy={y(lowest.headroomPence)} r="5" fill={lowest.headroomPence < 0 ? '#f87171' : '#43e5a0'} />
                <text x={PAD.left} y={H - 6} fill="#7d889a" fontSize="12">{formatDayKey(days[0].date)}</text>
                <text x={W - PAD.right} y={H - 6} fill="#7d889a" fontSize="12" textAnchor="end">{formatDayKey(days[days.length - 1].date)}</text>
            </svg>
            <figcaption className="chart-caption">{summary}</figcaption>
        </figure>
    );
}
