// Merge round M7 (18 Nov 2026), T3 at the undo item: see test/support/m7Readers.ts.
import { describe, expect, it } from 'vitest';
import { readerTable } from './support/m7Readers';

describe('T3: yes / no decisions only from the one reader (Merge M7)', () => {
  it('undo', async () => { expect(await readerTable('undo')).toEqual([]); }, 900_000);
});
