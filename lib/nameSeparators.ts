// lib/nameSeparators.ts
//
// What separates the words of a bill or payee name: spaces, ASCII punctuation,
// Latin-1 and general symbols, and emoji. Letters of every script are part of a
// name, so "الإيجار" and "Аренда" have keys and words too (stripping all but
// a-z0-9 made them the empty key). Plain ranges only, no Unicode property
// escapes, so every JS engine runs it. One definition, because bill keys
// (lib/commitmentInventory), payee keys (lib/spendingAudit) and the words a bill
// is matched on (lib/budgetInputs) must split names the same way. Kept free of
// imports: the website's money-score bundle includes it.

/** One separator character (or emoji surrogate pair), as a RegExp source. */
export const NAME_SEPARATOR = '(?:[\\s!-/:-@[-`{-~\\u00a0-\\u00bf\\u2000-\\u2bff\\ufe0f\\u200d]|[\\ud800-\\udbff][\\udc00-\\udfff])';
