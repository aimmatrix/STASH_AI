// supabase/functions/_shared/atlasMemoryExtract.ts
// PLACEHOLDER — package P2 replaces this whole file (docs/atlas-memory/v2-sessions/PASTE-PROMPTS.md).
// The signatures are the contract; every function throws until P2 lands, so a
// V2 turn cannot silently run without real extraction.

import type {
    ContextMessage, ExtractContextV2, SanitizedMemoryOpsV2, SaveOpV2, TimeMeaning,
} from './atlasMemoryV2Types.ts';

const missing = (fn: string): never => { throw new Error(`atlasMemoryExtract.${fn}: placeholder (package P2 not merged)`); };

export function memoryCaptureRulesV2(_o: { todayIso: string; timeZone: string | null; allowSave: boolean; v2Client: boolean; hasContext: boolean }): string { return missing('memoryCaptureRulesV2'); }
export function renderContextWindow(_recent: readonly ContextMessage[]): string { return missing('renderContextWindow'); }
export function extractRawMemoryV2(_rawModelText: string): { ops: unknown[]; noSave: boolean; callbackId: string | null } { return missing('extractRawMemoryV2'); }
export function sanitizeMemoryOpsV2(_rawOps: unknown, _top: { noSave: boolean; callbackId: string | null }, _ctx: ExtractContextV2): SanitizedMemoryOpsV2 { return missing('sanitizeMemoryOpsV2'); }
export function resolveTimeMeaning(_raw: unknown, _evidenceText: string, _anchorDate: string, _timeZone: string | null): TimeMeaning { return missing('resolveTimeMeaning'); }
export function computeReviewAfter(_op: Pick<SaveOpV2, 'kind' | 'intent_strength' | 'time' | 'condition_text'>, _todayIso: string): string | null { return missing('computeReviewAfter'); }
export function noSaveRequested(_userMessage: string): boolean { return missing('noSaveRequested'); }
