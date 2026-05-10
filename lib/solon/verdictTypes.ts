/**
 * Solon verdict shape used by SolonVerdictCard (decoupled from gemini_v2).
 */
export type SolonVerdict = 'allow' | 'reconsider' | 'reject';

export interface SolonVerdictData {
    verdict: SolonVerdict;
    reasoning: string[];
    alternatives: string[];
    impact_summary?: string;
}
