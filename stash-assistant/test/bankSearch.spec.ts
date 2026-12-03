import { describe, expect, it } from 'vitest';
import { BANK_SEARCH_MAX, matchBanks } from '../src/bank/bankSearch';

const BANKS = [
  { id: 'monzo', name: 'Monzo', popularity: 1000 },
  { id: 'natwest', name: 'NatWest', popularity: 1000 },
  { id: 'rbs', name: 'The Royal Bank of Scotland', popularity: 900 },
  { id: 'bos', name: 'Bank of Scotland', popularity: 800 },
  { id: 'ms', name: 'M&S Bank', popularity: 300 },
  { id: 'nationwide', name: 'Nationwide', popularity: 1000 },
  { id: 'coutts', name: 'Coutts', popularity: 400 },
];
const ids = (q: string) => matchBanks(BANKS, q).map((b) => b.id);

describe('matchBanks (the search box on the Pick your bank page)', () => {
  it('finds a bank by part of its name, whatever the case', () => {
    expect(ids('monzo')).toEqual(['monzo']);
    expect(ids('MON')).toEqual(['monzo']);
    expect(ids('utts')).toEqual(['coutts']);
  });

  it('ignores spaces and punctuation', () => {
    expect(ids('nat west')).toEqual(['natwest']);
    expect(ids('m&s')).toEqual(['ms']);
    expect(ids('M and S')).toEqual([]); // "and" is a word, not "&": no false match
  });

  it('finds a bank by its initials (3 letters or more)', () => {
    expect(ids('rbs')).toEqual(['rbs']);
    expect(ids('bos')).toEqual(['bos']);
  });

  it('puts names that start with the search first, then the popular ones', () => {
    expect(ids('nat')).toEqual(['nationwide', 'natwest']); // both start with it, same popularity: A to Z
    expect(ids('scotland')).toEqual(['rbs', 'bos']);
    expect(ids('bank')).toEqual(['bos', 'rbs', 'ms']); // "Bank of Scotland" starts with it
  });

  it('finds nothing for an empty or symbol-only search, and never throws on a long one', () => {
    expect(ids('')).toEqual([]);
    expect(ids('   ')).toEqual([]);
    expect(ids('&&')).toEqual([]);
    expect(ids('x'.repeat(BANK_SEARCH_MAX * 10))).toEqual([]);
  });

  it('only ever returns banks from the list it was given', () => {
    expect(ids('ob-evil')).toEqual([]);
  });
});
