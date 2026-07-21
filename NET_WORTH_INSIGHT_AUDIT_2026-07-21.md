# Net Worth Insight Audit — 2026-07-21

Scope: linked-account Net Worth hub, dashboard tile, edge function, shared hook,
snapshot history, and Atlas context. This audit is code-backed; the Expo web
route did not render usable authenticated data for a visual baseline.

## Health score

- Accessibility: 1/4
- Performance: 2/4
- Theming: 2/4
- Responsive design: 2/4
- Anti-patterns: 1/4
- Total: 8/20 — Poor
- Findings: 3 P0, 6 P1, 7 P2, 5 P3

The hub has solid financial plumbing but presents a thin balance roll-up. It
shows the outcome without explaining its drivers or giving the user a useful
next action.

## Anti-pattern verdict

The current hub looks template-generated. It combines a repeated hero metric,
decorative 7/30/90-day chips, a generic card stack, and an emoji empty state.
The chart and utilization bars look analytical but do not communicate enough
information to support a decision.

## P0 — trust and correctness

### Loan accounts can be classified as cash

`supabase/functions/net-worth/index.ts` treats every non-credit-card account as
liquid. Enable Banking maps loan accounts to `LOAN`, while the dashboard helper
only recognizes transaction, savings, and debit-card accounts as liquid. A loan
can therefore inflate the hub or be mislabeled as cash.

Recommendation: classify account types explicitly, treat supported loans as
liabilities using their balance magnitude, and exclude unknown types with a
coverage disclosure.

### No linked accounts can become a factual zero

The edge function returns a successful zero-valued response when no eligible
accounts exist. The dashboard hides it, but Atlas can quote it as the user's net
worth.

Recommendation: return explicit account coverage and make zero-account responses
unavailable for display and AI grounding.

### “Total wealth” overstates the scope

The hub includes linked cash accounts and card debt. It excludes the manual
wallet, pots, tracked debts, investments, pensions, property, and mortgages.
Product copy currently says “total wealth across every account” and “real time.”

Recommendation: call the figure “Linked net worth,” explain the included
formula, and show synchronization freshness.

## P1 — major experience gaps

1. The hub bypasses the tested `useNetWorth` hook, duplicating its fetch and
   discarding last-good data on some failures.
2. Chart datasets use minor units, so an amount such as £15,000 can be exposed
   to the chart as 1,500,000.
3. Utilization bars communicate thresholds by color without a percentage,
   credit limit, pay-down amount, or accessible value.
4. The back button, range controls, chart, values, and dashboard tile have
   incomplete assistive-technology descriptions.
5. Window changes retain old data without indicating that a different range is
   loading.
6. The selected range does not control the fixed 7/30/90-day chip set, creating
   an unclear relationship between the controls and content.

## P2 — systemic quality gaps

- Hard-coded colors and styles drift from `constants/designTokens.ts`.
- Chart width is captured once from `Dimensions` and does not adapt cleanly to
  rotation or tablet widths.
- History omits every day until all current accounts have at least one snapshot.
- A dashed text glyph is positioned as a synthetic zero baseline.
- Freshness (`asOfDate` and connection sync time) is not shown.
- New FX-warning and insight copy is not consistently localized.
- High utilization and unexplained movement have no route to card detail, debt
  planning, or Atlas.

## Positive findings to preserve

- Server-side Pro enforcement is authoritative.
- ISO currency minor units, including three-decimal currencies, have regression
  coverage.
- `fx_converted` makes unavailable conversion explicit, and text Atlas already
  withholds unreliable cross-currency totals.
- The canonical hook has a five-minute persistent cache, stale-request guard,
  and last-good-data behavior.
- Dashboard hydration, retry UI, and pull-to-refresh reduce blank states.
- Existing snapshots contain net, liquid, and debt history needed to explain
  change without adding a new data source.

## Target experience

The first screenful should answer four questions in order:

1. What is my linked net worth?
2. What data and time does that number cover?
3. Why did it change in the selected period?
4. What is the single most useful thing I can do next?

The implementation should derive factual insights from existing data:

- net-worth change split into liquid change and debt change;
- largest account-level contributors;
- card utilization and the amount needed to move below a threshold;
- cash concentration when one account dominates the linked total;
- history-building, incomplete-coverage, stale-sync, and FX disclosures.

## Post-implementation re-audit

Health score after the overhaul:

- Accessibility: 3/4
- Performance: 3/4
- Theming: 3/4
- Responsive design: 3/4
- Anti-patterns: 4/4
- Total: 16/20 — Good

The blocking trust issues are addressed in code: loans are liabilities, unknown
types are excluded and disclosed, empty coverage is unavailable rather than
£0, and every user-facing claim now says linked net worth. The hub uses its
canonical cached hook, explains selected-period movement, exposes a single
prioritized action, renders currency-correct SVG history, and supplies explicit
assistive-technology labels and values.

Remaining risks:

1. The edge-function revision must be deployed before the new coverage and
   comparison fields appear in production. The client remains compatible with
   the older response while deployment is pending.
2. Historical multi-currency values still use the current FX table. The UI does
   not describe them as exact historical exchange-rate valuations.
3. The dashboard retains its specialized tile-fetch cache while the hub uses the
   canonical hook; the response type and empty-state rules are now shared, but
   the two cache lifecycles remain separate.
4. Full-project TypeScript validation is blocked by existing
   `PressableStateCallbackType.hovered` errors in unrelated shared components.
5. The Expo web export passes, but an authenticated native-device pass with
   VoiceOver and TalkBack is still required for experiential verification.
