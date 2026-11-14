// Assign a spending category to a transaction: answer rules first, then the
// merchant table, then the ported app keyword rules, else Other (low confidence,
// eligible for an unknown_merchant question).
import type { AnswerRule, Category, Txn } from '../types';
import { inferMerchantCategory, lookupMerchant } from '../fixtures/merchants';
import type { MerchantInfo } from '../fixtures/merchants';
import { isPersonToPerson, normaliseKey, slugKey } from './normalise';

export interface Categorised { category: Category; confidence: number; merchant?: MerchantInfo }

/** The merchant for a txn: looks at the raw description and the bank's counterparty. */
export function merchantOf(t: Pick<Txn, 'description' | 'counterparty'>): MerchantInfo | undefined {
  return lookupMerchant(`${t.description ?? ''} ${t.counterparty ?? ''}`.trim());
}

function categoryRuleFor(key: string, rules: AnswerRule[]): AnswerRule | undefined {
  const slug = slugKey(key);
  let found: AnswerRule | undefined;
  for (const r of rules) if (r.meaning === 'category' && r.category && slugKey(r.key) === slug) found = r;
  return found;
}

export function categorise(t: Txn, rules: AnswerRule[] = []): Categorised {
  const key = normaliseKey(t);
  const merchant = merchantOf(t);

  const rule = categoryRuleFor(key, rules);
  if (rule?.category) return { category: rule.category, confidence: 1, merchant };

  if (t.type === 'atm') return { category: 'Other', confidence: 1, merchant };
  if (t.type === 'cash_manual') {
    if (t.category) return { category: t.category, confidence: 0.9, merchant };
  }

  if (merchant) return { category: merchant.category, confidence: 0.95, merchant };

  // Money in is not spending; there is nothing to categorise.
  if (t.amount > 0) return { category: 'Other', confidence: 0.9 };

  const text = `${t.description ?? ''} ${t.counterparty ?? ''}`;
  if (t.type === 'transfer_own') {
    return /savings?|\bsavers?\b|\bpots?\b|\bisa\b|vault/i.test(text)
      ? { category: 'Savings', confidence: 0.9 }
      : { category: 'Other', confidence: 0.9 };
  }

  const inferred = inferMerchantCategory(text);
  if (inferred) return { category: inferred, confidence: 0.7 };

  if (isPersonToPerson(t)) return { category: 'Other', confidence: 0.5 };
  return { category: 'Other', confidence: 0.3 };
}

/**
 * Copies with `.category` set. Order: an answer rule of meaning 'category' wins;
 * a category already on the txn is kept (manual cash logs); else categorise().
 */
export function categoriseAll(txns: Txn[], rules: AnswerRule[] = []): Txn[] {
  return txns.map((t) => {
    const rule = categoryRuleFor(normaliseKey(t), rules);
    if (rule?.category) return { ...t, category: rule.category };
    if (t.category) return { ...t };
    return { ...t, category: categorise(t, rules).category };
  });
}
