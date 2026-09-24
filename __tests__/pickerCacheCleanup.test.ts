/**
 * lib/pickerCache.ts and its callers: the scan screens promise the source
 * image is read and discarded. The picker and the camera write copies into the
 * app's cache; only those copies are ever deleted (never a Photos original),
 * and the bank-statement import deletes them on every path.
 */
const mockDelete = jest.fn(async (_uri: string, _opts?: unknown) => undefined);
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'file:///cache/',
    deleteAsync: (uri: string, opts?: unknown) => mockDelete(uri, opts),
}));

import { readFileSync } from 'fs';
import { join } from 'path';
import { deletePickerCacheCopies } from '../lib/pickerCache';

describe('deletePickerCacheCopies', () => {
    beforeEach(() => mockDelete.mockClear());

    it('deletes cache copies only, and never throws', async () => {
        mockDelete.mockRejectedValueOnce(new Error('gone'));
        await expect(deletePickerCacheCopies([
            'file:///cache/ImagePicker/a.jpg',
            'file:///cache/Camera/b.jpg',
            'ph://ORIGINAL-IN-PHOTOS',
            'file:///documents/statement.pdf',
            null,
            undefined,
        ])).resolves.toBeUndefined();
        expect(mockDelete.mock.calls.map((c) => c[0])).toEqual(['file:///cache/ImagePicker/a.jpg', 'file:///cache/Camera/b.jpg']);
    });
});

describe('BankImportScreen deletes its screenshot copies (static)', () => {
    const src = readFileSync(join(__dirname, '..', 'components', 'BankImportScreen.tsx'), 'utf8');

    it('when a screenshot is removed or not added', () => {
        expect(src).toMatch(/const removed = screenshots\[index\];\s*if \(removed\) void deletePickerCacheCopies\(\[removed\.uri\]\);/);
        expect(src).toContain('void deletePickerCacheCopies(fresh.slice(toAdd.length).map(s => s.uri));');
    });

    it('when the analysis lands and when the screen closes', () => {
        expect(src).toMatch(/void deletePickerCacheCopies\(screenshots\.map\(s => s\.uri\)\);\s*setScreenshots\(\[\]\);/);
        expect(src).toMatch(/useEffect\(\(\) => \(\) => \{\s*void deletePickerCacheCopies\(screenshotsRef\.current\.map\(s => s\.uri\)\);\s*\}, \[\]\);/);
    });
});
