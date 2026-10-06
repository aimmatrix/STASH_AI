// lib/statementBatch.ts
//
// Pure rules for the unified "Add statement" batch on the Money Scan screen
// (components/BankImportScreen.tsx): files (PDF / CSV / text) and photos share
// one list and one primary button, so the screen needs one place that says
// which sources can still be added and how a staged file is described.
//
// The caps mirror analyze-bank-statement: 3 files (file_texts / file_pdfs are
// each sliced to 3 server-side) and 6 photos (MAX_IMAGES). They are passed in
// rather than imported so this module stays free of native dependencies.

export const MAX_STATEMENT_FILES = 3;

export type StatementFileKind = 'pdf' | 'csv' | 'text';

export function statementFileKind(name: string): StatementFileKind {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'csv') return 'csv';
    return 'text';
}

/** "1.2 MB" / "48 KB" / "512 B". Null when the picker did not report a size. */
export function formatFileSize(bytes: number | null | undefined): string | null {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}

export interface BatchCounts {
    files: number;
    photos: number;
}

export interface BatchLimits {
    files: number;
    photos: number;
}

export interface AddableSources {
    /** A PDF or CSV can still be added. */
    file: boolean;
    /** Photos can still be added from the library. */
    library: boolean;
    /** Photos can still be taken with the camera. */
    camera: boolean;
    /** At least one source is open — the "Add more" link shows. */
    any: boolean;
    /** How many more photos fit. */
    photoRoom: number;
}

/**
 * Which sources the picker sheet offers. A full source is left out rather than
 * shown disabled, so nobody taps something that answers with a limit message.
 */
export function addableSources(counts: BatchCounts, limits: BatchLimits): AddableSources {
    const photoRoom = Math.max(0, limits.photos - counts.photos);
    const file = counts.files < limits.files;
    const library = photoRoom > 0;
    return { file, library, camera: library, any: file || library, photoRoom };
}

/** True once the user has staged anything to read. */
export function hasStagedInput(counts: BatchCounts): boolean {
    return counts.files + counts.photos > 0;
}
