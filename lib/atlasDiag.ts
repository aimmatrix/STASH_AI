// Privacy-safe diagnostics for async chat failures. Accepts ONLY ids, outcomes
// and numbers; never message text. Anything outside the allow-list is dropped,
// and string values must look like identifiers (no spaces), so a sentence
// passed by mistake is replaced with '[redacted]'.
import * as Sentry from '@sentry/react-native';

export interface AtlasDiagFields {
    route?: string;
    convId?: string | null;
    requestKey?: string;
    intentId?: string;
    outcome?: string;
    ms?: number;
    gen?: number;
}

export interface AtlasDiagEntry {
    event: string;
    at: number;
    fields: Record<string, string | number | null>;
}

export const ATLAS_DIAG_BUFFER_MAX = 200;
const STRING_FIELDS = ['route', 'convId', 'requestKey', 'intentId', 'outcome'] as const;
const NUMBER_FIELDS = ['ms', 'gen'] as const;
const IDENT = /^[A-Za-z0-9_:./@#?=&-]{1,64}$/;
const EVENT = /^[a-z0-9_.:-]{1,48}$/i;

const buffer: AtlasDiagEntry[] = [];

function sanitize(fields: unknown): AtlasDiagEntry['fields'] {
    const out: AtlasDiagEntry['fields'] = {};
    if (!fields || typeof fields !== 'object') return out;
    const f = fields as Record<string, unknown>;
    for (const k of STRING_FIELDS) {
        const v = f[k];
        if (v === null && k === 'convId') out[k] = null;
        else if (typeof v === 'string') out[k] = IDENT.test(v) ? v : '[redacted]';
    }
    for (const k of NUMBER_FIELDS) {
        const v = f[k];
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    return out;
}

export function atlasDiag(event: string, fields: AtlasDiagFields = {}): void {
    try {
        if (typeof event !== 'string' || !EVENT.test(event)) return;
        const entry: AtlasDiagEntry = { event, at: Date.now(), fields: sanitize(fields) };
        buffer.push(entry);
        if (buffer.length > ATLAS_DIAG_BUFFER_MAX) buffer.splice(0, buffer.length - ATLAS_DIAG_BUFFER_MAX);
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
            // eslint-disable-next-line no-console
            console.log('[atlas-diag]', JSON.stringify({ event, ...entry.fields }));
        }
        try {
            Sentry.addBreadcrumb({ category: 'atlas', message: event, level: 'info', data: entry.fields });
        } catch { /* diagnostics must never throw */ }
    } catch { /* diagnostics must never throw */ }
}

export function getAtlasDiag(): AtlasDiagEntry[] {
    return buffer.slice();
}

export function clearAtlasDiag(): void {
    buffer.length = 0;
}
