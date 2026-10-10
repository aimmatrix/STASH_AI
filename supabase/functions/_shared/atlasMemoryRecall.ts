// supabase/functions/_shared/atlasMemoryRecall.ts
// PLACEHOLDER — package P3 replaces this whole file (docs/atlas-memory/v2-sessions/PASTE-PROMPTS.md).
// The signatures are the contract; every function throws until P3 lands.

import type { MemoryState } from './atlasMemory.ts';
import type { Freshness, MemoryRowV2, SelectOptionsV2, SelectionResultV2 } from './atlasMemoryV2Types.ts';

const missing = (fn: string): never => { throw new Error(`atlasMemoryRecall.${fn}: placeholder (package P3 not merged)`); };

export function freshnessOf(_row: MemoryRowV2, _todayIso: string): Freshness { return missing('freshnessOf'); }
export function callbackAllowed(_row: MemoryRowV2, _nowIso: string): boolean { return missing('callbackAllowed'); }
export function memoryFlagsV2(_row: MemoryRowV2, _todayIso: string, _nowIso: string): string[] { return missing('memoryFlagsV2'); }
export function renderMemoryLineV2(_row: MemoryRowV2, _todayIso: string, _nowIso: string): string { return missing('renderMemoryLineV2'); }
export function selectMemoriesV2(_rows: readonly MemoryRowV2[], _opts: SelectOptionsV2): SelectionResultV2 { return missing('selectMemoriesV2'); }
export function renderMemoryBlockV2(_sel: SelectionResultV2, _state: MemoryState): string { return missing('renderMemoryBlockV2'); }
export const MEMORY_RULES_V2 = '';
