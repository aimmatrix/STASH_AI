import { detectDuplicateSubscriptions, normalizeService } from '../lib/duplicateSubscriptions';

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
