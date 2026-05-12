export const WITHDRAWAL_REASONS = [
  'Emergency',
  'Bill due',
  'Planned purchase',
  'Changed my mind',
  'Other',
] as const;

export type WithdrawalReason = (typeof WITHDRAWAL_REASONS)[number];

export interface MathChallenge {
  question: string;
  answer: number;
}

/** Operands 1..9, operator + or − (subtraction never negative). */
export function generateMathChallenge(): MathChallenge {
  const a = 1 + Math.floor(Math.random() * 9);
  const b = 1 + Math.floor(Math.random() * 9);
  if (Math.random() < 0.5) {
    const left = Math.max(a, b);
    const right = Math.min(a, b);
    return { question: `What is ${left} − ${right}?`, answer: left - right };
  }
  return { question: `What is ${a} + ${b}?`, answer: a + b };
}
