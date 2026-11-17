// Which bank a saved person to pay banks with, for telling two accounts under one name apart ("Which Muhammad Usman? 1. Chase account
// ending 1234 2. Monzo account ending 5678"). SEND_MONEY_ENABLED=1 only (brain/sendMoneyTurn.ts).
//
// FAIL-SAFE (a wrong bank on a money question is worse than none): only a sort code Stash is sure of, or a bank the person typed beside
// the details, gives a name. Shared sort-code ranges (Lloyds/TSB, NatWest/RBS, HSBC/first direct…) give none, and the line then shows
// "account ending 1234" alone. The last four digits are always shown, so two accounts can be told apart either way.

/** Sort codes that belong to one bank only. */
const EXACT: Record<string, string> = {
  '040004': 'Monzo',
  '040075': 'Revolut',
  '042909': 'Revolut',
  '608371': 'Starling',
  '608407': 'Chase',
  '231470': 'Wise',
};

/** The first two digits, for banks whose whole range is their own. */
const RANGE: Record<string, string> = {
  '09': 'Santander',
  '20': 'Barclays',
  '11': 'Halifax',
  '07': 'Nationwide',
};

/** Words a person may type beside the details, and how the bank is shown. Longest first, so "first direct" wins over "first". */
const TYPED: [RegExp, string][] = ([
  ['first direct', 'first direct'], ['bank of scotland', 'Bank of Scotland'], ['virgin money', 'Virgin Money'], ['metro bank', 'Metro Bank'],
  ['co-op bank', 'Co-op Bank'], ['co-op', 'Co-op Bank'], ['coop', 'Co-op Bank'], ['monzo', 'Monzo'], ['starling', 'Starling'],
  ['barclays', 'Barclays'], ['hsbc', 'HSBC'], ['lloyds', 'Lloyds'], ['natwest', 'NatWest'], ['santander', 'Santander'],
  ['nationwide', 'Nationwide'], ['halifax', 'Halifax'], ['revolut', 'Revolut'], ['tsb', 'TSB'], ['chase', 'Chase'], ['rbs', 'RBS'],
  ['tide', 'Tide'], ['kroo', 'Kroo'], ['wise', 'Wise'],
] as [string, string][]).map(([w, shown]) => [new RegExp(`(?<![\\p{L}])${w.replace(/ /g, '\\s+')}(?![\\p{L}])`, 'iu'), shown]);

/** The one bank named in a message ("… Muhammad Usman, Chase"), or undefined when none or more than one is named. */
export function bankNamedIn(raw: string): string | undefined {
  const found = new Set<string>();
  let rest = String(raw ?? '');
  for (const [re, shown] of TYPED) {
    if (re.test(rest)) { found.add(shown); rest = rest.replace(re, ' '); }
  }
  return found.size === 1 ? [...found][0] : undefined;
}

/**
 * The bank shown for a saved account: an exact sort code first (a fact), then the bank the person typed, then a whole-range sort code.
 * Undefined when none is sure.
 */
export function payeeBank(p: { sortCode: string; bankName?: string }): string | undefined {
  const s = String(p.sortCode ?? '').replace(/\D/g, '');
  return EXACT[s] ?? (p.bankName?.trim() || undefined) ?? RANGE[s.slice(0, 2)];
}
