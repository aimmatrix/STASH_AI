// lib/access/exportRecords.ts
//
// Basic CSV export of the person's own transactions — free in every access
// state, including after the free week (P04, A20, B14). Read-only: the
// export_my_transactions RPC returns the caller's rows only; where that RPC is
// not deployed yet, the same columns are read through RLS directly.
// The file is written to the cache directory and handed to the OS share sheet;
// nothing is uploaded anywhere by the app.

import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '../supabase';

export interface ExportRow {
    created_at: string;
    type: string | null;
    amount: number | string | null;
    currency_code: string | null;
    category: string | null;
    merchant: string | null;
    description: string | null;
    source: string | null;
}

const COLUMNS: (keyof ExportRow)[] = ['created_at', 'type', 'amount', 'currency_code', 'category', 'merchant', 'description', 'source'];
const HEADER = ['Date', 'Type', 'Amount', 'Currency', 'Category', 'Merchant', 'Description', 'Source'];

/** RFC 4180 field; also neutralises spreadsheet formula injection from imported text. */
export function csvField(value: unknown): string {
    if (value === null || value === undefined) return '';
    let s = String(value);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: ExportRow[]): string {
    const lines = [HEADER.join(',')];
    for (const r of rows) lines.push(COLUMNS.map(c => csvField(r[c])).join(','));
    return `${lines.join('\r\n')}\r\n`;
}

export async function fetchExportRows(userId: string): Promise<ExportRow[]> {
    const rpc = await supabase.rpc('export_my_transactions', { p_from: null, p_to: null });
    if (!rpc.error && Array.isArray(rpc.data)) return rpc.data as ExportRow[];
    const code = (rpc.error as { code?: string } | null)?.code;
    if (code !== '42883' && code !== 'PGRST202') throw rpc.error;
    const { data, error } = await supabase
        .from('transactions')
        .select(COLUMNS.join(', '))
        .eq('user_id', userId)
        .eq('is_sample', false)
        .order('created_at', { ascending: false })
        .limit(20000);
    if (error) throw error;
    return (data ?? []) as unknown as ExportRow[];
}

export type ExportOutcome = 'shared' | 'empty' | 'unavailable' | 'error';

export async function exportTransactionsCsv(userId: string, now: Date = new Date()): Promise<ExportOutcome> {
    try {
        const rows = await fetchExportRows(userId);
        if (rows.length === 0) return 'empty';
        const dir = FileSystem.cacheDirectory;
        if (!dir) return 'unavailable';
        const uri = `${dir}stash-transactions-${now.toISOString().slice(0, 10)}.csv`;
        await FileSystem.writeAsStringAsync(uri, toCsv(rows), { encoding: FileSystem.EncodingType.UTF8 });
        if (!(await Sharing.isAvailableAsync())) return 'unavailable';
        await Sharing.shareAsync(uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Stash transactions' });
        return 'shared';
    } catch {
        return 'error';
    }
}
