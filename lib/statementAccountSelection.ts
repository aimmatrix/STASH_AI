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

/** Unassigned imports preserve existing attribution; main explicitly clears it. */
export function statementAccountSourcePatch(
    selectedId: string | null | undefined,
    fallbackId: string | null = null,
): { source_bank_account_id?: string | null } {
    if (!(selectedId ?? fallbackId)) return {};
    return { source_bank_account_id: statementSourceBankAccountId(selectedId, fallbackId) };
}
