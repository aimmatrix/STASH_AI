import {
  COMPETITORS,
  STASH_STUDENT_LINE,
  STASH_TRUST_LINE,
  buildCompareRows,
} from '../lib/compareData';

describe('compareData', () => {
  it('COMPETITORS has exactly 5 rows', () => {
    expect(COMPETITORS).toHaveLength(5);
  });

  it('every COMPETITOR has the expected shape (name, price, oneLiner, three booleans)', () => {
    for (const c of COMPETITORS) {
      expect(typeof c.name).toBe('string');
      expect(typeof c.price).toBe('string');
      expect(typeof c.oneLiner).toBe('string');
      expect(typeof c.aiVoice).toBe('boolean');
      expect(typeof c.complaintHelp).toBe('boolean');
      expect(typeof c.affordability).toBe('boolean');
    }
  });

  it('buildCompareRows appends STASH as the last row', () => {
    const rows = buildCompareRows('£3.99/mo');
    expect(rows).toHaveLength(COMPETITORS.length + 1);
    const last = rows[rows.length - 1];
    expect(last.isStash).toBe(true);
    expect(last.name).toBe('STASH');
  });

  it('buildCompareRows uses the provided stashPrice', () => {
    const rows = buildCompareRows('£3.99/mo');
    const stash = rows.find(r => r.isStash)!;
    expect(stash.price).toBe('£3.99/mo');
  });

  it('buildCompareRows falls back to "Free + Pro" when price is null', () => {
    const rows = buildCompareRows(null);
    const stash = rows.find(r => r.isStash)!;
    expect(stash.price).toBe('Free + Pro');
  });

  it('STASH row has all three differentiators true', () => {
    const rows = buildCompareRows(null);
    const stash = rows.find(r => r.isStash)!;
    expect(stash.aiVoice).toBe(true);
    expect(stash.complaintHelp).toBe(true);
    expect(stash.affordability).toBe(true);
  });

  it('every COMPETITOR has all three differentiators false', () => {
    for (const c of COMPETITORS) {
      expect(c.aiVoice).toBe(false);
      expect(c.complaintHelp).toBe(false);
      expect(c.affordability).toBe(false);
    }
  });

  it('STASH_TRUST_LINE mentions "read-only" and "never move"', () => {
    expect(STASH_TRUST_LINE).toContain('read-only');
    expect(STASH_TRUST_LINE).toContain('never move');
  });

  it('STASH_STUDENT_LINE mentions students and Pro free', () => {
    expect(STASH_STUDENT_LINE).toMatch(/Student/i);
    expect(STASH_STUDENT_LINE).toMatch(/Pro free/i);
  });
});
