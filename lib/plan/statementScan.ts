/**
 * lib/plan/statementScan.ts
 *
 * "Scan my statement" for the weekly-plan flow: pick a file, send it to the
 * analyze-bank-statement edge function, and turn the detected subscriptions
 * into FoundPayment rows the student reviews before anything is saved.
 *
 * The file-reading path is ported verbatim from OnboardingFlow's
 * handleSmartImportAnalyse — same accepted types, same PDF base64 fallback —
 * so the two entry points can never drift on what a bank statement is.
 */

import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { uint8ArrayToBase64 } from '../base64';
import { invokeAuthedFunction } from '../functionAuth';
import { parseFunctionInvokeError } from '../functionErrors';
import { supabase } from '../supabase';
import { Analytics } from '../analytics';
import { resolveBillingSchedule } from '../importBillingSchedule';
import {
    StatementScanError,
    type FoundPayment,
    type PaymentKind,
    type StatementScanResult,
} from '../../components/onboarding/plan/types';

const ACCEPTED_TYPES = [
    'text/csv',
    'text/plain',
    'application/pdf',
    'public.comma-separated-values-text',
    'public.plain-text',
];

const RENT_RE = /rent|unite|student ?(homes|roost)|letting|landlord|halls/i;
const BILL_RE =
    /gas|electric|energy|water|utility|utilities|phone|mobile|sim|broadband|wifi|internet|insurance|council ?tax|tv licen[cs]e/i;

export const MAX_STATEMENT_FILES = 3;

export interface StatementFile {
    name: string;
    uri: string;
}

export async function pickStatementFiles(): Promise<StatementFile[] | null> {
    const result = await DocumentPicker.getDocumentAsync({
        type: ACCEPTED_TYPES,
        copyToCacheDirectory: true,
        multiple: true,
    });
    if (result.canceled) return null;
    const files = result.assets
        ?.slice(0, MAX_STATEMENT_FILES)
        .map((file) => ({ name: file.name, uri: file.uri })) ?? [];
    return files.length ? files : null;
}

/**
 * The scan needs a JWT. A student reaching it pre-signup has no account yet,
 * so mint an anonymous session — never sign anyone out to get there (a
 * sign-out is global across this device's sessions).
 */
export async function ensureScanSession(): Promise<void> {
    try {
        const { data } = await supabase.auth.getSession();
        if (data.session) return;
        const { error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
    } catch {
        throw new StatementScanError('auth', 'Could not start a session for the scan.');
    }
}

function classify(name: string, merchant: string): PaymentKind {
    const haystack = `${name} ${merchant}`;
    if (RENT_RE.test(haystack)) return 'rent';
    if (BILL_RE.test(haystack)) return 'bill';
    return 'other';
}

function toNumber(value: unknown): number | null {
    const n = typeof value === 'string' ? parseFloat(value) : typeof value === 'number' ? value : NaN;
    return Number.isFinite(n) ? n : null;
}

function isIsoDate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Turn an analyze-bank-statement response into what the plan flow reviews:
 * the regular payments (pre-ticked when due inside the period) and the closing
 * balance, which is offered and never applied. Pure, so a fresh scan and a
 * claimed website audit (lib/webAudit.ts) are read by exactly the same code.
 */
export function statementScanResultFromResponse(
    data: any,
    opts: { today: string; endDate: string; fileName: string },
): StatementScanResult {
    const { today, endDate, fileName } = opts;
    const analysis = data?.analysis ?? {};
    const now = new Date(`${today}T00:00:00`);
    const rawSubs: any[] = Array.isArray(analysis.subscriptions) ? analysis.subscriptions : [];

    const found: FoundPayment[] = rawSubs
        .map((sub, index): FoundPayment | null => {
            const name = String(sub?.name ?? '').trim();
            const amount = toNumber(sub?.amount);
            if (!name || amount === null || amount <= 0) return null;

            // resolveBillingSchedule owns "what is the next real charge date",
            // anchored on last_transaction_date → next_due_date → billing_day.
            let due: string | null = null;
            try {
                due = resolveBillingSchedule(
                    {
                        name,
                        amount,
                        frequency: sub?.frequency ?? null,
                        last_transaction_date: sub?.last_transaction_date ?? null,
                        next_due_date: sub?.next_due_date ?? null,
                        billing_day: sub?.billing_day ?? null,
                    },
                    now,
                ).nextBillingDate;
            } catch {
                due = isIsoDate(sub?.next_due_date) ? sub.next_due_date : null;
            }

            const merchant = String(sub?.merchant ?? name).trim();
            return {
                id: `scan-${index}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                name,
                merchant,
                amount,
                due,
                kind: classify(name, merchant),
                selected: due !== null && due >= today && due <= endDate,
            };
        })
        .filter((p): p is FoundPayment => p !== null);

    // The server now returns closing_balance / bank_name TOP-LEVEL on the
    // response (the deterministic parser owns them; the model never sees them).
    // The reads inside `analysis` stay as fallbacks so an older deployed
    // function, or a model that volunteers the figure, still lights up the
    // "is this your money today?" offer.
    const closingAmount =
        toNumber(data?.closing_balance?.amount ?? data?.closing_balance) ??
        toNumber(analysis.closing_balance?.amount ?? analysis.closing_balance) ??
        toNumber(analysis.current_balance);
    // The server reports the window it read as date_range { from, to }; the
    // statement's last day (`to`) is the date the closing balance is as of.
    const closingDate =
        (isIsoDate(data?.closing_balance?.date) && data.closing_balance.date) ||
        (isIsoDate(analysis.closing_balance?.date) && analysis.closing_balance.date) ||
        (isIsoDate(analysis.date_range?.to) && analysis.date_range.to) ||
        null;

    return {
        fileName,
        bankName: typeof data?.bank_name === 'string'
            ? data.bank_name
            : (typeof analysis.bank_name === 'string' ? analysis.bank_name : null),
        found,
        closingBalance: closingAmount !== null ? { amount: closingAmount, date: closingDate } : null,
    };
}

export async function scanStatements(
    files: StatementFile[],
    opts: { today: string; endDate: string; onProgress?: (step: 0 | 1 | 2) => void },
): Promise<StatementScanResult> {
    const { today, endDate, onProgress } = opts;
    const selectedFiles = files.slice(0, MAX_STATEMENT_FILES);
    if (!selectedFiles.length) {
        throw new StatementScanError('unreadable', 'Choose at least one statement.');
    }

    Analytics.smartImportStarted?.({ source: 'onboarding' });
    onProgress?.(0);

    const fileTexts: string[] = [];
    const filePdfs: string[] = [];

    for (const file of selectedFiles) {
        const ext = file.name.toLowerCase().split('.').pop();
        if (ext === 'pdf') {
            try {
                const base64 = await FileSystem.readAsStringAsync(file.uri, {
                    encoding: FileSystem.EncodingType.Base64,
                });
                if (!base64 || base64.length < 100) throw new Error('Empty base64');
                filePdfs.push(base64);
            } catch {
                // Some providers hand back a uri readAsStringAsync can't touch
                // (content:// on Android, blob: on web) — fetch it as bytes.
                try {
                    const response = await fetch(file.uri);
                    const buffer = await response.arrayBuffer();
                    filePdfs.push(uint8ArrayToBase64(new Uint8Array(buffer)));
                } catch {
                    throw new StatementScanError('unreadable', `Could not read "${file.name}".`);
                }
            }
        } else {
            let text: string;
            try {
                const response = await fetch(file.uri);
                text = await response.text();
            } catch {
                throw new StatementScanError('unreadable', `Could not read "${file.name}".`);
            }
            if (!text || text.trim().length < 20) {
                throw new StatementScanError('unreadable', `"${file.name}" looks empty.`);
            }
            fileTexts.push(text);
        }
    }

    onProgress?.(1);

    let data: any;
    let error: unknown;
    try {
        const invoked = await invokeAuthedFunction<any>('analyze-bank-statement', {
            body: {
                file_texts: fileTexts,
                file_pdfs: filePdfs,
                context: 'onboarding',
                // The plan flow never shows Recent Activity, so skip the
                // itemized-extraction call — analysis-only is much faster.
                include_itemized: false,
            },
        });
        data = invoked.data;
        error = invoked.error;
    } catch (err) {
        error = err;
    }

    if (error || !data?.analysis) {
        const parsed = await parseFunctionInvokeError(error ?? data?.error ?? 'Scan failed.', {
            defaultMessage: 'Could not read that statement.',
        });
        const raw = `${parsed.code ?? ''} ${parsed.rawMessage ?? ''} ${parsed.message}`;
        if (parsed.status === 402 || /\bPRO_REQUIRED\b|pro subscription required/i.test(raw)) {
            throw new StatementScanError('pro_required', parsed.message);
        }
        if (parsed.status === 429 || /busy|rate.?limit/i.test(raw)) {
            throw new StatementScanError('busy', parsed.message);
        }
        if (parsed.status === 401 || parsed.code === 'AUTH_ERROR') {
            throw new StatementScanError('auth', parsed.message);
        }
        throw new StatementScanError('unreadable', parsed.message);
    }

    onProgress?.(2);

    return statementScanResultFromResponse(data, {
        today,
        endDate,
        fileName: selectedFiles.map((file) => file.name).join(', '),
    });
}

/** Backwards-compatible single-file entry point for callers outside onboarding. */
export async function scanStatement(
    file: StatementFile,
    opts: { today: string; endDate: string; onProgress?: (step: 0 | 1 | 2) => void },
): Promise<StatementScanResult> {
    return scanStatements([file], opts);
}
