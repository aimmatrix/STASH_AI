# Stash Score v2: spec for the "Are you financially responsible?" videos

Status: DRAFT for the owner to approve (5 Oct 2026). Nothing is built yet.

## The promise we make on camera

> "Upload your statement. Whatever you score is what you get to spend."

So the score has to pass three tests:

1. **Consistent.** The same statement gives the same score every time, on any phone, on a retake.
2. **Honest.** It measures what they actually did with their money, not what they told the app.
3. **Justifiable.** When they ask "why 47?", the screen shows the reasons in pounds and transaction counts from their own statement.

## What's wrong with the score today (v1, `lib/statementScore.ts`)

| Problem | What happens on a shoot |
|---|---|
| PDFs and screenshots go to the AI, which **invents the categories, monthly totals and income** itself. Only CSVs are counted by code. | Most phones export a PDF, so the same statement can give 58 on one take and 64 on the next. |
| Income comes from what they **typed in the app** when it's set, and the statement is only the fallback. | Anyone can claim £5k a month and score higher. |
| Moving money to your own pots or savings counts as **"wants" spending**. | A disciplined Monzo pots user gets punished for saving. |
| Refunds aren't netted off, and transfers in from friends are ignored. | Spending is overstated. |
| The months are counted as **calendar months touched**. | A 16-day statement that crosses into a new month has all its averages halved, so the score inflates. |
| The bare word "pay" counts as salary. | "PayPal refund" can count as salary. |
| Overdraft, gambling, BNPL, payday loans and bank fees **are not scored at all**. Gambling counts as "Entertainment". | Someone living in their overdraft and betting weekly can still score "Solid". |
| The thresholds are documented as "deliberately generous". | That's the wrong default when the score decides what someone gets to spend. |
| There's **one free scan**, and no cache. | On a retake the free account gets refused ("Pro required"). |

## v2 design

### Rule 1: One counting engine for every file type
The AI only **reads rows** off a PDF or screenshot (date, description, amount, balance). It does no maths and assigns no categories. Every row then goes through the same rules-based engine CSVs already use. The same rows always give the same score.

### Rule 2: The statement is the only source of truth
- Income is **only what's on the statement**: recurring credits (salary, benefits, student finance). Profile income is ignored for the score.
- Transfers between the person's own accounts and pots are **neither income nor spending**.
- Money into savings, an ISA, investments or pots counts as **kept**.
- Refunds are netted against the category they came from.

### Rule 3: Need enough statement to judge
- Under **28 days** of history: no score. Show "Upload at least one full month", never a guess.
- Monthly figures use the real date span (days ÷ 30.4), not calendar months.

### The four pillars (100 points)

| Pillar | Weight | What it measures | Full marks | Zero |
|---|---|---|---|---|
| **1. Living within your means** | 35 | Share of income kept: unspent, or moved to savings, pots or investments | Keeps 20% or more | Spends 15% or more beyond what comes in |
| **2. Buffer & bills** | 25 | Days spent overdrawn, overdraft fees and interest, bounced or returned payments, lowest balance vs a month's spending | Never overdrawn, no fees, no bounced payments | Overdrawn most of the period, or repeated bounced payments |
| **3. Risky money** | 20 | Gambling, payday or high-cost loans, buy-now-pay-later repayments, as a share of income | None | Gambling ≥10% of income, any payday loan, or BNPL ≥10% of income |
| **4. Spending balance** | 20 | Wants (eating out, shopping, entertainment, subscriptions) as a share of income, plus duplicate subscriptions | Wants ≤30% of income, no duplicates | Wants ≥60% of income |

Each pillar is a straight line between "full marks" and "zero", so every point can be explained.

Pillar 1 sample points: 20% kept = 35/35, 10% = 25, 0% = 12, −15% = 0.

### Hard caps: a red flag stops you looking responsible

| If the statement shows… | Score can't go above | On-screen reason |
|---|---|---|
| Any payday or high-cost loan | 44 (Under pressure) | "You took a £300 payday loan from Lending Stream on 12 Sep" |
| Gambling ≥10% of income | 44 | "£420 to bet365 across 11 bets, 18% of your income" |
| Spending more than 10% above income | 54 (Needs attention) | "You spent £2,310 against £1,980 coming in" |
| Overdrawn more than half of the period | 54 | "Overdrawn on 19 of 31 days" |

The caps are what make the number defensible on camera. Without them, a high savings rate can mask a betting habit.

### Bands (unchanged, `lib/scoreBands.ts`)
- 80+ Excellent
- 65–79 Solid
- 45–64 Needs attention
- under 45 Under pressure

### Justification: what the screen shows
For each pillar: the points, plus one line of evidence in pounds and counts from their statement, for example "Kept £312 of £1,980 (16%), target 20%". Every hard cap that fired appears as the first line with its evidence. This sits in the free "What went into it" card, so nothing that explains the score is behind the paywall.

### Consistency guarantees
- **Content hash cache:** the same file returns the stored result instantly, so a retake doesn't use up the free scan or re-run the AI.
- **Extraction check:** running the same PDF 5 times must give identical rows. The test compares rows, not just the final score.

## Calibration: the test statements the score must pass

Synthetic UK statements (no real data), each with the expected band:

| Persona | Expected |
|---|---|
| Salaried, saves 20% into an ISA, no overdraft | Excellent (80+) |
| Monzo user moving lots between pots, saves 15% | Solid or better. Pot moves must NOT count as spending |
| Paycheck to paycheck, breaks even, never overdrawn | Needs attention |
| Lives in the overdraft, pays monthly fees | Under pressure |
| Decent saver but £400/mo on betting apps | Capped at Under pressure |
| Heavy Klarna and Clearpay, wants at 55% of income | Needs attention or lower |
| Student: loan lands termly, part-time job | Scored on loan spread over the term plus wages |
| 16-day statement | "Not enough history", no score |

The weights above are a starting point. They get tuned until all eight personas land in their band, and those tests then lock it.

## What ships how
- **Server** (extraction, counting engine, cache): edge function deploy. No app update needed.
- **Formula and the evidence lines** (`lib/statementScore.ts`, pillar card): needs an OTA on 2.3.1 via `npm run ota:prepare` / `ota:publish`, with the owner publishing.

## Open questions for the owner
1. Approve the four pillars, the weights and the hard caps?
2. Statement-only income (recommended), or keep profile income?
3. Minimum 28 days of history (recommended), or score anything with a "provisional" tag?

---

## Owner decisions (5 Oct 2026)
Approved as written: four pillars + hard caps; **statement-only income**; **no score under 28 days**.

## Implementation contract (server → app)

The score is computed **on the server** (`supabase/functions/analyze-bank-statement/stashScore.ts`, pure and jest-importable like `rowMath.ts`) so it can be tuned with an edge deploy, no OTA. The response gains one field, `score_v2`. Old app builds ignore it and keep showing v1.

```ts
interface ScoreV2 {
  version: 'stash-score-v2';
  eligible: boolean;                 // false → no number shown
  ineligibleReason?: 'short_history' | 'no_rows' | 'no_income';
  daysCovered: number;               // first→last row date, inclusive
  score: number | null;              // 0–100 integer after caps, null when !eligible
  uncappedScore: number | null;
  band: 'excellent' | 'solid' | 'mixed' | 'rebuild' | null;   // lib/scoreBands.ts thresholds
  pillars: Array<{
    key: 'means' | 'buffer' | 'risk' | 'balance';
    points: number;                  // rounded, 0..max
    max: number;                     // 35 / 25 / 20 / 20
    evidence: Evidence[];            // most important first, ≤3
  }>;
  // Every cap that fires is listed, lowest cap first (caps[0] decides the score).
  caps: Array<{ kind: CapKind; cap: number; evidence: Evidence }>;
  figures: {                         // monthly = total ÷ (daysCovered / 30.4)
    incomeMonthly: number; spendMonthly: number; keptMonthly: number; keptPct: number | null;
    savedToPotsMonthly: number;      // own-account/savings transfers out (informational)
    cardRepaymentsTotal: number;     // credit card repayments over the period (informational; counted as spend)
    wantsMonthly: number; wantsPct: number | null;
    gamblingTotal: number; bnplTotal: number; highCostLoanTotal: number; cashTotal: number;
    feesTotal: number; returnedPayments: number;
    overdrawnDays: number | null;    // null when balances unknown
    lowestBalance: number | null;
    balanceKnown: boolean;
  };
}
// Evidence = a template key + numbers, never prose, so the app translates it.
interface Evidence {
  kind: string;                      // e.g. 'kept_of_income', 'overdrawn_days', 'gambling_spend', 'payday_loan', 'fees', 'returned_payments', 'bnpl_spend', 'wants_share', 'duplicate_subs', 'balance_unknown', 'no_red_flags', 'spent_vs_income', 'lowest_balance'
  amount?: number; amount2?: number; pct?: number; count?: number; days?: number; totalDays?: number;
  merchant?: string; date?: string;  // YYYY-MM-DD
}
```

### Cap kinds (server contract, revised 5 Oct after calibration and review)

```ts
type CapKind =
  | 'payday_loan'                  // 44  any high-cost lender row              evidence 'payday_loan'
  | 'gambling'                     // 44  gambling >= 10% of income             evidence 'gambling_spend'
  | 'overdrawn'                    // 44  overdrawn on > 50% of days            evidence 'overdrawn_days'
  | 'overdrawn_often'              // 54  overdrawn on > 25% and <= 50%         evidence 'overdrawn_days'
  | 'overspend'                    // 54  spend > 110% of income                evidence 'spent_vs_income'
  | 'overdraft_charges'            // 54  balance unknown, but the rows show    evidence 'fees' (count = overdraft
                                   //     overdraft interest / fees                          charges, amount = their total)
  | 'low_savings'                  // 64  kept < 5% of income                   evidence 'kept_of_income'
  | 'no_excellent_without_saving'  // 79  kept < 10% of income                  evidence 'kept_of_income'
  | 'balance_unknown';             // 79  no verified balance on the statement  evidence 'balance_unknown'
```

- `overdrawn` and `overdrawn_often` are mutually exclusive; `low_savings` and `no_excellent_without_saving` both fire below 5%.
- Overdrawn days are counted over the days a VERIFIED balance covers (`totalDays` in the evidence): each verified file of a multi-file upload is walked from its own printed opening balance and the overdrawn days are unioned. A file whose balance does not verify is unknown, not clean.
- Unknown balance is neutral, never full marks: the buffer pillar scores 0.6 of its maximum (0.3 if overdraft charges appear), less 0.15 per fee and 0.25 per bounced payment. Excellent needs a statement that shows your balance (`balance_unknown`, 79).

### Income rules (server)
A credit is income only if it is not a transfer, a refund, a high-cost lender's loan proceeds or a student-finance credit (those are handled separately) AND it meets one of:
(a) an income keyword (salary, wages, payroll, HMRC, DWP, Universal Credit, benefits, pension, bursary);
(b) a recurring payer: two or more credits from the same normalised payer, amounts within +/-25% of their median, every gap weekly (5-9 days), fortnightly (12-16) or 4-weekly/monthly (26-35);
(c) a company marker (ltd, limited, plc, llp, payroll, BGC / bank giro credit) in the description or type column on a credit of at least GBP 200.
The extraction model's own "Income" label is not evidence on its own. A one-off unexplained credit (a friend paying back) is neither income nor a refund.

### Ambiguous brand names
Brand words that are also ordinary words (coral, mecca, gala, grosvenor, star sports, sunny, satsuma, peachy, provident, lotto) are never gambling / lender evidence alone: they need a betting or loan token, or the brand's own domain. Prefer missing a red flag to a false accusation.

### Card repayments, partial balance coverage
- A credit card repayment (Amex, American Express, Barclaycard, MBNA, Capital One, Vanquis, "<brand> card", "credit card", "card repayment", "cc payment", partnership card) is SPEND on every path: whether a bank, the extraction model ("to") or neither calls it a transfer. It counts in `spendMonthly`, never in wants, never in `savedToPotsMonthly`, and is reported in `figures.cardRepaymentsTotal` (period total). Money coming back from a card is not spend. CSV and PDF therefore agree.
- Balance coverage = verified days / `daysCovered`. Overdraft interest or fees on days no verified balance covers (an unverified file, or no balance at all) still fire `overdraft_charges` (54). If verified days cover under 80% of the statement, `balance_unknown` (79) still fires, and the buffer pillar blends the known part with the neutral 0.6 for the unknown share.

### Transfers, refunds and cross-file dedupe (server)
- Words that are also merchant names (vault, space, saver, pot, jar) mark an own-account move only with transfer context: "to/from [name] <word>" ending the description, "pot transfer", "vault transfer", "revolut vault", "starling space", "monzo pot", a TRANSFER/TFR word or type column, or the extraction's own "to"/"ti" direction. A card-purchase marker on the line always means a purchase ("The Vault Bar", "Space NK", "Pot Noodle", "Saver Store" stay spend).
- A credit nets against spend only with refund evidence: refund / reversal / returns / chargeback / cashback wording, or an earlier debit to the same normalised merchant, at least as large, within 90 days (it then refunds that debit's category). A category label alone is not a refund; an unmatched non-income credit is neutral.
- Overlap between exports is detected on all rows including transfers, and transfers are dropped after the dedupe, so the budget and the score dedupe identically.

### Eligibility span (server, revised)
- The extraction JSON gains optional `period_start` / `period_end` (YYYY-MM-DD, the period the statement says it covers). When every extraction call read a valid period, earliest start to latest end, at most 400 days and containing every row date, it is used as `daysCovered` (and for the monthly maths); otherwise it is ignored. The 28-day gate applies to it.
- Without a printed period, `daysCovered` is the first-to-last row span. A span of 28+ days is eligible; a span of 25-27 days is also eligible when the rows touch whole calendar months: two consecutive calendar months, or one month with the first row on or before the 7th and the last on or after the 24th. Under 25 days is `short_history`. The monthly maths always divide by `daysCovered`.
