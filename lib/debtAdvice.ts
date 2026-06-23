/**
 * lib/debtAdvice.ts — PURE, deterministic debt-advice pointer.
 *
 * TRUST RULE: resources come from CODE, never invented by an LLM.
 * UK resources are the 4 named REAL free services only (verified 2026-06-23):
 *   - StepChange Debt Charity
 *   - National Debtline
 *   - MoneyHelper (government-backed)
 *   - Citizens Advice
 * Non-UK: empty resources + generic guidance only. No invented foreign orgs.
 *
 * Mirrors the UK-detection approach from lib/complaints.ts (copy of isUKRegion).
 *
 * No IO, no React, no side-effects. Added 2026-06-23 (Feature H-C).
 */

// ── Types ─────────────────────────────────────────────────────────────────────

/** A single free debt-advice service. */
export interface DebtResource {
  /** Display name of the service. */
  name: string;
  /** One-line description of what they offer. */
  what: string;
  /** Official website URL (open in in-app browser). */
  url?: string;
  /** Phone number in tel: URI format (open dialler). */
  tel?: string;
}

export interface DebtAdviceInfo {
  /** Gentle, non-judgmental opening line. */
  intro: string;
  /** Free services to recommend. Empty array for non-UK. */
  resources: DebtResource[];
  /** Normalised region string, or null for non-UK. */
  region: string | null;
}

// ── UK region detection (mirrors lib/complaints.ts) ───────────────────────────

const UK_REGION_PATTERNS = [
  'uk',
  'gb',
  'united kingdom',
  'england',
  'scotland',
  'wales',
  'northern ireland',
];

function isUKRegion(region: string): boolean {
  const normalised = region.trim().toLowerCase();
  return UK_REGION_PATTERNS.some((p) => normalised === p || normalised.includes(p));
}

// ── UK free debt services ─────────────────────────────────────────────────────

const UK_RESOURCES: DebtResource[] = [
  {
    name: 'StepChange Debt Charity',
    what: 'Free, confidential debt advice',
    url: 'https://www.stepchange.org',
    tel: 'tel:08001386666',
  },
  {
    name: 'National Debtline',
    what: 'Free debt advice over the phone and online',
    url: 'https://www.nationaldebtline.org',
    tel: 'tel:08088084000',
  },
  {
    name: 'MoneyHelper',
    what: 'Free government-backed money guidance',
    url: 'https://www.moneyhelper.org.uk',
    tel: 'tel:08001387777',
  },
  {
    name: 'Citizens Advice',
    what: 'Free local advice on debt and benefits',
    url: 'https://www.citizensadvice.org.uk',
  },
];

// ── Core functions ────────────────────────────────────────────────────────────

/**
 * Returns debt-advice info appropriate for the given region.
 *
 * @param region  The user's profile region string (e.g. "uk", "United Kingdom", "de").
 */
export function getDebtAdvice(region: string): DebtAdviceInfo {
  if (isUKRegion(region)) {
    return {
      intro:
        'If money feels tight right now, free and confidential help is available — there is no need to face it alone.',
      resources: UK_RESOURCES,
      region: 'uk',
    };
  }

  return {
    intro:
      'Free debt advice is available — look for a registered non-profit debt-advice service or your country\'s financial regulator/ombudsman. Avoid services that charge up-front fees.',
    resources: [],
    region: null,
  };
}

/**
 * Returns true when financial distress signals suggest the debt-advice card
 * should be shown. Threshold: safe-to-spend is zero or negative, OR wallet
 * balance is negative.
 *
 * @param p.safeToSpend  Derived safe-to-spend amount (from deriveSafeToSpend).
 * @param p.walletBalance  Current wallet/account balance.
 */
export function shouldShowDebtAdvice(p: {
  safeToSpend: number;
  walletBalance: number;
}): boolean {
  return p.safeToSpend <= 0 || p.walletBalance < 0;
}
