// In-memory, per-user draft of the what-if question so leaving and returning
// to the simulator keeps what was typed. Memory only (no AsyncStorage): a draft
// can contain amounts, so it never touches disk and dies with the app process.
// Keyed by user id so switching accounts never shows another user's draft.

const MAX_DRAFT_LENGTH = 150;
const drafts = new Map<string, string>();

export function getSimulatorDraft(userId: string): string {
    return drafts.get(userId) ?? '';
}

export function setSimulatorDraft(userId: string, text: string): void {
    if (!text || text.trim().length === 0) {
        drafts.delete(userId);
        return;
    }
    drafts.set(userId, text.slice(0, MAX_DRAFT_LENGTH));
}

export function clearSimulatorDraft(userId?: string): void {
    if (userId === undefined) drafts.clear();
    else drafts.delete(userId);
}
