import {
  collectImportDuplicates,
  detectDuplicateSubscriptions,
  normalizeService,
} from '../lib/duplicateSubscriptions';

describe('detectDuplicateSubscriptions', () => {
  it('flags the same service charged twice (different merchant spellings)', () => {
    const dups = detectDuplicateSubscriptions([
      { name: 'Netflix', amount: 15.99, frequency: 'monthly' },
      { merchant: 'NETFLIX.COM', amount: 15.99, frequency: 'monthly' },
      { name: 'Spotify', amount: 9.99, frequency: 'monthly' },
    ]);
    expect(dups.length).toBe(1);
    expect(normalizeService('NETFLIX.COM')).toBe(normalizeService('Netflix'));
    expect(dups[0].count).toBe(2);
    expect(dups[0].monthlyWaste).toBe(16); // one redundant copy ~£15.99
    expect(dups[0].message).toMatch(/Netflix/);
  });

  it('does NOT flag a single subscription or different-amount charges', () => {
    expect(detectDuplicateSubscriptions([{ name: 'Netflix', amount: 15.99 }])).toHaveLength(0);
    // same merchant but very different amounts = not the same plan (e.g. a one-off)
    expect(
      detectDuplicateSubscriptions([
        { name: 'Amazon', amount: 8.99, frequency: 'monthly' },
        { name: 'Amazon', amount: 120, frequency: 'monthly' },
      ]),
    ).toHaveLength(0);
  });

  it('normalizes weekly/yearly cadence into a monthly waste figure', () => {
    const dups = detectDuplicateSubscriptions([
      { name: 'Gym', amount: 120, frequency: 'yearly' },
      { name: 'Gym', amount: 120, frequency: 'yearly' },
    ]);
    expect(dups[0].monthlyWaste).toBe(10); // 120/yr -> 10/mo for the redundant one
  });
});

describe('collectImportDuplicates', () => {
  it('flags two distinct rows of the same brand inside one statement', () => {
    const groups = collectImportDuplicates([
      { name: 'Netflix', amount: 15.99, frequency: 'monthly' },
      { name: 'Netflix.com', amount: 15.99, frequency: 'monthly' },
      { name: 'Spotify', amount: 9.99, frequency: 'monthly' },
    ]);
    expect(groups).toHaveLength(1);
    expect(normalizeService(groups[0].service)).toBe(normalizeService('Netflix'));
    expect(groups[0].count).toBe(2);
  });

  it('folds in the server duplicate_count even when the row was merged into one', () => {
    // The server collapses two same-merchant charges into ONE row and sets
    // duplicate_count: 2 — the list-only detector cannot see it.
    const groups = collectImportDuplicates([
      { name: 'Audible', amount: 7.99, frequency: 'monthly', duplicateCount: 2 },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].count).toBe(2);
    expect(groups[0].monthlyWaste).toBe(8); // one redundant ~£7.99
  });

  it('combines a server-merged double with a separate same-brand row (2 + 1 = 3×)', () => {
    // Netflix row carries duplicate_count 2 (two charges merged into it) AND a
    // distinct Netflix.com row exists → the user actually pays 3×, not 2×.
    const groups = collectImportDuplicates([
      { name: 'Netflix', amount: 15.99, frequency: 'monthly', duplicateCount: 2 },
      { name: 'Netflix.com', amount: 15.99, frequency: 'monthly' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].count).toBe(3);
    expect(groups[0].monthlyWaste).toBe(32); // two redundant copies ~£15.99 each
  });

  it('flags an imported service the user already tracks under a different spelling', () => {
    const groups = collectImportDuplicates(
      [{ name: 'Netflix', amount: 15.99, frequency: 'monthly' }],
      [{ merchant: 'NETFLIX.COM', amount: 15.99, frequency: 'monthly' }],
    );
    expect(groups).toHaveLength(1);
    expect(normalizeService(groups[0].service)).toBe(normalizeService('Netflix'));
  });

  it('does NOT flag a re-import of the exact same subscription (merges on apply)', () => {
    // Same exact merchant/name → the subscriptions write updates the existing
    // row instead of creating a second copy, so this is not a real duplicate.
    const groups = collectImportDuplicates(
      [{ name: 'Netflix', amount: 15.99, frequency: 'monthly' }],
      [{ merchant: 'Netflix', amount: 15.99, frequency: 'monthly' }],
    );
    expect(groups).toHaveLength(0);
  });

  it('returns nothing when there are no duplicates', () => {
    const groups = collectImportDuplicates([
      { name: 'Netflix', amount: 15.99, frequency: 'monthly' },
      { name: 'Spotify', amount: 9.99, frequency: 'monthly' },
    ]);
    expect(groups).toHaveLength(0);
  });
});
