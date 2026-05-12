export const WITHDRAWAL_REASONS = [
  'Emergency',
  'Bill due',
  'Planned purchase',
  'Changed my mind',
  'Other',
] as const;

export type WithdrawalReason = (typeof WITHDRAWAL_REASONS)[number];
