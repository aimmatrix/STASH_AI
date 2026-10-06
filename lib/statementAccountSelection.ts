/** UI-only identity for the existing wallet. Never persist this as a UUID. */
export const MAIN_ACCOUNT_ID = 'main-account';

export function statementSourceBankAccountId(
    selectedId: string | null | undefined,
    fallbackId: string | null = null,
): string | null {
    const id = selectedId ?? fallbackId;
    return !id || id === MAIN_ACCOUNT_ID ? null : id;
}

/** Only assign a shared source when every file has the same explicit choice. */
export function uniformImportAccountId(
    uploadedFiles: { name: string }[],
    fileAccountMap: Record<string, string>,
): string | null {
    if (uploadedFiles.length === 0) return null;
    const ids = uploadedFiles.map((f) => fileAccountMap[f.name]);
    if (ids.some((id) => !id)) return null;
    return new Set(ids).size === 1 ? ids[0] : null;
}

/**
 * The account to give rows that carry no account of their own. Only a result
 * that came from the staged uploads may use their account: a website check or a
 * restored scan did not, so staged files must never label it.
 */
export function importFallbackAccountId(
    resultFromUploads: boolean,
    uploadedFiles: { name: string }[],
    fileAccountMap: Record<string, string>,
): string | null {
    if (!resultFromUploads) return null;
    return uniformImportAccountId(uploadedFiles, fileAccountMap);
}

/** Each file shows its own explicit pick, else the batch's most recent pick; files with neither are omitted. */
export function effectiveFileAccounts(
    uploadedFiles: { name: string }[],
    explicitAccountMap: Record<string, string>,
    lastPickedAccountId: string | null,
): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of uploadedFiles) {
        const id = explicitAccountMap[f.name] ?? lastPickedAccountId;
        if (id) out[f.name] = id;
    }
    return out;
}

/** A late pick (e.g. after an async account create) must be ignored once its file was removed. */
export function canPickAccountForFile(uploadedFiles: { name: string }[], fileName: string): boolean {
    return uploadedFiles.some((f) => f.name === fileName);
}

/** The batch default only outlives a removal while files remain; an empty list starts a fresh batch. */
export function nextLastPickedAfterRemoval(remainingCount: number, lastPickedAccountId: string | null): string | null {
    return remainingCount === 0 ? null : lastPickedAccountId;
}

/** A delayed account creation is stale for its file once that file was re-picked, and for the batch once anything was. */
export function createdPickDecision(
    fileSeqAtStart: number,
    fileSeqNow: number,
    globalSeqAtStart: number,
    globalSeqNow: number,
): { applyToFile: boolean; setAsBatchDefault: boolean } {
    const applyToFile = fileSeqNow === fileSeqAtStart;
    return { applyToFile, setAsBatchDefault: applyToFile && globalSeqNow === globalSeqAtStart };
}

/** Unassigned imports preserve existing attribution; main explicitly clears it. */
export function statementAccountSourcePatch(
    selectedId: string | null | undefined,
    fallbackId: string | null = null,
): { source_bank_account_id?: string | null } {
    if (!(selectedId ?? fallbackId)) return {};
    return { source_bank_account_id: statementSourceBankAccountId(selectedId, fallbackId) };
}

/**
 * The unified batch asks ONE account question for everything staged (files and
 * photos alike), so a pick lands on every staged file at once. Files added
 * later inherit it through the batch default (effectiveFileAccounts).
 */
export function batchPickMap(
    uploadedFiles: { name: string }[],
    accountId: string,
): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of uploadedFiles) out[f.name] = accountId;
    return out;
}

/**
 * The account for rows that carry none of their own, for a batch that may be
 * photos only. With files staged it is the files' shared account (the existing
 * rule); with none — a photos-only batch has no file names to key a pick on —
 * it is the batch's own pick. A website check or restored scan never uses it.
 */
export function batchImportAccountId(
    resultFromUploads: boolean,
    uploadedFiles: { name: string }[],
    fileAccountMap: Record<string, string>,
    lastPickedAccountId: string | null,
): string | null {
    if (!resultFromUploads) return null;
    if (uploadedFiles.length === 0) return lastPickedAccountId;
    return uniformImportAccountId(uploadedFiles, fileAccountMap);
}
