// Reads a bank statement exported as CSV (plan §6.2) into rows the owner
// reviews before anything is saved. UK banks disagree on columns, so the
// header is matched by name: one signed "Amount" column, or separate
// "Paid in" / "Paid out" columns, plus an optional running "Balance".
//
// Nothing here guesses silently: rows it cannot read are listed as problems
// with their line number, never dropped without saying so.
//
// Pure — no React, no supabase, no react-native, no clock.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import type { Pence } from './money';
import { suggestCategory, type RecordDirection, type RecordKind } from './records';
import type { DayKey } from './types';

export interface StatementRow {
    /** 1-based line in the file, for the owner to find it. */
    line: number;
    date: DayKey;
    label: string;
    amountPence: Pence;
    direction: RecordDirection;
    kind: RecordKind;
    category: string;
    /** The running balance after this row, when the file has one. */
    balancePence: Pence | null;
}

export interface StatementProblem {
    line: number;
    message: string;
}

export interface ParsedStatement {
    rows: StatementRow[];
    problems: StatementProblem[];
    /** The balance after the newest row, when the file has a balance column. */
    closingBalance: { amountPence: Pence; date: DayKey } | null;
    firstDate: DayKey | null;
    lastDate: DayKey | null;
}

/** RFC 4180-style: quoted cells, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    const src = text.replace(/^﻿/, '');
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (quoted) {
            if (c === '"' && src[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (c === '"') quoted = false;
            else cell += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            row.push(cell);
            cell = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && src[i + 1] === '\n') i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        } else cell += c;
    }
    if (cell !== '' || row.length) {
        row.push(cell);
        rows.push(row);
    }
    return rows;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

const pad = (n: number) => String(n).padStart(2, '0');

/** UK statement dates: 31/10/2026, 31/10/26, 31-10-2026, 2026-10-31, 31 Oct 2026. null if not a real date. */
export function parseStatementDate(raw: string): DayKey | null {
    const s = raw.trim();
    let y: number;
    let m: number;
    let d: number;
    let match: RegExpExecArray | null;
    if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) {
        [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
    } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s))) {
        // Day first: these are UK bank exports.
        [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
        if (y < 100) y += 2000;
    } else if ((match = /^(\d{1,2})[ -]([A-Za-z]{3,4})[a-z]*[ -](\d{2}|\d{4})$/.exec(s))) {
        d = Number(match[1]);
        m = MONTHS[match[2].toLowerCase()] ?? 0;
        y = Number(match[3]);
        if (y < 100) y += 2000;
    } else return null;
    const key = `${y}-${pad(m)}-${pad(d)}`;
    return dayNumberFromKey(key) === null ? null : key;
}

/** "£1,234.56", "-12.00", "(12.00)", "12.00 CR" as signed pence. '' is null. */
export function parseStatementAmount(raw: string): Pence | null {
    let s = raw.trim();
    if (!s) return null;
    let sign = 1;
    if (/^\(.*\)$/.test(s)) {
        sign = -1;
        s = s.slice(1, -1);
    }
    if (/\s*DR$/i.test(s)) {
        sign = -sign;
        s = s.replace(/\s*DR$/i, '');
    }
    s = s.replace(/\s*CR$/i, '');
    if (s.startsWith('-') || s.startsWith('−')) {
        sign = -sign;
        s = s.slice(1);
    } else if (s.startsWith('+')) s = s.slice(1);
    s = s.replace(/^£/, '').replace(/,/g, '').trim();
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!m) return null;
    return sign * (Number(m[1]) * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0));
}

type Column = 'date' | 'label' | 'amount' | 'in' | 'out' | 'balance' | 'type';

const HEADERS: [Column, RegExp][] = [
    ['date', /^(transaction )?date$|^posted( date)?$|^date posted$|^value date$/],
    ['in', /^(money in|paid in|credit|credits|in|deposit|deposits)( amount)?( \(?£\)?)?$/],
    ['out', /^(money out|paid out|debit|debits|out|withdrawal|withdrawals)( amount)?( \(?£\)?)?$/],
    ['amount', /^(amount|value|transaction amount)( \(?(gbp|£)\)?)?$/],
    ['balance', /^(running )?balance( \(?(gbp|£)\)?)?$/],
    ['type', /^(transaction )?type$/],
    ['label', /^(description|details|transaction description|narrative|payee|name|merchant|reference|memo|counter party|counterparty)$/],
];

function mapHeader(cells: string[]): Partial<Record<Column, number>> | null {
    const map: Partial<Record<Column, number>> = {};
    cells.forEach((raw, i) => {
        const h = raw.trim().toLowerCase().replace(/\s+/g, ' ');
        for (const [col, re] of HEADERS) {
            if (map[col] === undefined && re.test(h)) {
                map[col] = i;
                break;
            }
        }
    });
    const hasMoney = map.amount !== undefined || map.in !== undefined || map.out !== undefined;
    return map.date !== undefined && map.label !== undefined && hasMoney ? map : null;
}

/** Read a statement CSV. A file with no recognisable header gives one problem and no rows. */
export function parseStatement(text: string): ParsedStatement {
    const table = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ''));
    const problems: StatementProblem[] = [];
    const empty: ParsedStatement = { rows: [], problems, closingBalance: null, firstDate: null, lastDate: null };
    // Some banks put an account summary above the header: look at the first ten lines.
    let headerAt = -1;
    let map: Partial<Record<Column, number>> | null = null;
    for (let i = 0; i < Math.min(10, table.length) && !map; i++) {
        map = mapHeader(table[i]);
        if (map) headerAt = i;
    }
    if (!map) {
        problems.push({ line: 1, message: "Couldn't find the column names. Stash needs a date, a description and an amount (or paid in / paid out) column." });
        return empty;
    }
    const rows: StatementRow[] = [];
    for (let i = headerAt + 1; i < table.length; i++) {
        const cells = table[i];
        const line = i + 1;
        const cell = (c: Column) => (map![c] === undefined ? '' : (cells[map![c]!] ?? '').trim());
        const date = parseStatementDate(cell('date'));
        if (!date) {
            problems.push({ line, message: `The date "${cell('date')}" isn't one Stash can read.` });
            continue;
        }
        let signed: Pence | null = null;
        if (map.amount !== undefined) {
            signed = parseStatementAmount(cell('amount'));
            // A separate "type" column (DEBIT/CREDIT) with unsigned amounts.
            if (signed !== null && signed > 0 && /^(debit|dr|out|payment)/i.test(cell('type'))) signed = -signed;
        } else {
            const inP = parseStatementAmount(cell('in'));
            const outP = parseStatementAmount(cell('out'));
            if (inP !== null && inP !== 0) signed = Math.abs(inP);
            else if (outP !== null && outP !== 0) signed = -Math.abs(outP);
            else if (inP === 0 || outP === 0) signed = 0;
        }
        if (signed === null) {
            problems.push({ line, message: "There's no amount Stash can read on this line." });
            continue;
        }
        if (signed === 0) continue; // a zero line (e.g. a pending marker) is not money
        const label = cell('label') || 'No description';
        const direction: RecordDirection = signed > 0 ? 'in' : 'out';
        const { kind, category } = suggestCategory(label, direction);
        const balance = map.balance === undefined ? null : parseStatementAmount(cell('balance'));
        rows.push({ line, date, label, amountPence: Math.abs(signed), direction, kind, category, balancePence: balance });
    }
    if (rows.length === 0) return { ...empty, problems };

    const nums = rows.map((r) => dayNumberFromKey(r.date)!);
    const first = Math.min(...nums);
    const last = Math.max(...nums);
    // The newest day's closing balance. Statements list newest-first or oldest-first:
    // the last row of that day in reading order is the closing one.
    let closingBalance: ParsedStatement['closingBalance'] = null;
    const newest = rows.filter((r) => r.date === dayKeyFromNumber(last) && r.balancePence !== null);
    if (newest.length) {
        const newestFirst = nums[0] >= nums[nums.length - 1];
        const pick = newestFirst ? newest[0] : newest[newest.length - 1];
        closingBalance = { amountPence: pick.balancePence!, date: pick.date };
    }
    return { rows, problems, closingBalance, firstDate: dayKeyFromNumber(first), lastDate: dayKeyFromNumber(last) };
}
