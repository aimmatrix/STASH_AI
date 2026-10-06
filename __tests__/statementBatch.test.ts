import { MAX_STATEMENT_FILES, addableSources, formatFileSize, hasStagedInput, statementFileKind } from '../lib/statementBatch';

const limits = { files: MAX_STATEMENT_FILES, photos: 6 };

describe('statementFileKind', () => {
    it('names the kind from the extension, case-insensitively', () => {
        expect(statementFileKind('Statement_Sept.PDF')).toBe('pdf');
        expect(statementFileKind('march.csv')).toBe('csv');
        expect(statementFileKind('export.txt')).toBe('text');
        expect(statementFileKind('no-extension')).toBe('text');
    });
});

describe('formatFileSize', () => {
    it('is honest about what the picker reported', () => {
        expect(formatFileSize(undefined)).toBeNull();
        expect(formatFileSize(null)).toBeNull();
        expect(formatFileSize(0)).toBeNull();
        expect(formatFileSize(512)).toBe('512 B');
        expect(formatFileSize(48 * 1024)).toBe('48 KB');
        expect(formatFileSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
        expect(formatFileSize(14 * 1024 * 1024)).toBe('14 MB');
    });
});

describe('addableSources', () => {
    it('offers everything on an empty batch', () => {
        expect(addableSources({ files: 0, photos: 0 }, limits)).toEqual({
            file: true, library: true, camera: true, any: true, photoRoom: 6,
        });
    });

    it('drops files, not photos, once three files are staged', () => {
        const s = addableSources({ files: 3, photos: 2 }, limits);
        expect(s.file).toBe(false);
        expect(s.library).toBe(true);
        expect(s.camera).toBe(true);
        expect(s.photoRoom).toBe(4);
        expect(s.any).toBe(true);
    });

    it('drops photos, not files, once six photos are staged', () => {
        const s = addableSources({ files: 1, photos: 6 }, limits);
        expect(s.file).toBe(true);
        expect(s.library).toBe(false);
        expect(s.camera).toBe(false);
        expect(s.photoRoom).toBe(0);
        expect(s.any).toBe(true);
    });

    it('hides "add more" when both are full, and never goes negative', () => {
        const s = addableSources({ files: 3, photos: 9 }, limits);
        expect(s.any).toBe(false);
        expect(s.photoRoom).toBe(0);
    });
});

describe('hasStagedInput', () => {
    it('counts files and photos alike', () => {
        expect(hasStagedInput({ files: 0, photos: 0 })).toBe(false);
        expect(hasStagedInput({ files: 0, photos: 1 })).toBe(true);
        expect(hasStagedInput({ files: 2, photos: 0 })).toBe(true);
    });
});
