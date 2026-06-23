/**
 * Compare data for the "Why STASH" positioning screen (Feature G).
 *
 * Research citations:
 *  - Competitor prices / one-liners: §4 app-landscape research (approximate, Jun 2026).
 *  - YNAB free year for students / Empower free budgeting note: §9 insights.
 *
 * PURE module — no imports, no side-effects, no React/native dependencies.
 */

export interface CompareRow {
  name: string;
  price: string;
  oneLiner: string;
  aiVoice: boolean;
  complaintHelp: boolean;
  affordability: boolean;
  isStash?: boolean;
}

/** Five competitor rows (§4 approximate figures, labelled as such). */
export const COMPETITORS: CompareRow[] = [
  {
    name: 'YNAB',
    price: '£14.99/mo',
    oneLiner: 'Zero-based budgeting',
    aiVoice: false,
    complaintHelp: false,
    affordability: false,
  },
  {
    name: 'Monarch',
    price: '£14.99/mo',
    oneLiner: 'Multi-account aggregation',
    aiVoice: false,
    complaintHelp: false,
    affordability: false,
  },
  {
    name: 'Emma',
    price: 'Up to £14.99/mo',
    oneLiner: 'Aggregation & subscriptions',
    aiVoice: false,
    complaintHelp: false,
    affordability: false,
  },
  {
    name: 'Plum',
    price: 'Up to £9.99/mo',
    oneLiner: 'Automated savings',
    aiVoice: false,
    complaintHelp: false,
    affordability: false,
  },
  {
    name: 'Snoop',
    price: 'Up to £4.99/mo',
    oneLiner: 'Money-saving tips',
    aiVoice: false,
    complaintHelp: false,
    affordability: false,
  },
];

/** Trust statement surfaced below the comparison table. */
export const STASH_TRUST_LINE =
  'STASH is read-only. We never move, hold, or have access to your money — we only help you understand it.';

/** Student / Gen-Z acquisition framing shown above the invite CTA (§9). */
export const STASH_STUDENT_LINE =
  'Student? Invite friends and you each get STASH Pro free — built for getting money-smart early.';

/**
 * Build the full comparison rows: competitors first, STASH last.
 *
 * @param stashPrice - Live RevenueCat priceString for the selected package, or
 *                     null when unavailable (e.g. Expo Go / offerings not loaded).
 *                     Falls back to "Free + Pro".
 */
export function buildCompareRows(stashPrice: string | null): CompareRow[] {
  const stashRow: CompareRow = {
    name: 'STASH',
    price: stashPrice ?? 'Free + Pro',
    oneLiner: 'Your AI money team — text + voice',
    aiVoice: true,
    complaintHelp: true,
    affordability: true,
    isStash: true,
  };
  return [...COMPETITORS, stashRow];
}
