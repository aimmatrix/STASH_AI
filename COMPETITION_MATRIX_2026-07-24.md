# STASH vs the field — competitive matrix

**Updated:** 2026-07-24
**Research base:** `MARKET_RESEARCH.md` (51 sources, captured 2026-06-22)
**Live version verified:** App Store v2.0.8 via `itunes.apple.com/lookup?id=6760971684` (checked 2026-07-24)
**Companion visual:** published as a Claude Artifact in this session (private link — ask to have it re-shared if the URL is lost; regenerate via the same file if needed)

## Legend

- ✅ **Live today** — shipped, in the current App Store build
- 🟡 **Soon** — built and merged to `main`, awaiting the next EAS build / App Store submission
- – **Not offered / not confirmed** in the June 2026 research pass (competitors may have unlisted features — this is not a claim they lack it entirely)

## Feature matrix

| Feature | YNAB | Monarch | Emma | Plum | Snoop | Monzo | Copilot | **STASH** |
|---|---|---|---|---|---|---|---|---|
| **AI coaching** | | | | | | | | |
| Conversational AI money assistant (chat) | – | – | – | – | – | – | ✅ | ✅ |
| AI voice coach — call in, talked out of a purchase | – | – | – | – | – | – | – | ✅ |
| AI-drafted, deadline-aware regulatory complaints | – | – | – | – | – | – | – | ✅ |
| Region-aware debt-advice signposting | – | – | – | – | – | – | – | ✅ |
| Behavioural "money personality" engine | – | – | – | – | – | – | – | ✅ |
| Agentic actions — AI sets up a pot/goal/budget for you | – | – | – | – | – | – | – | 🟡 Soon |
| **Automated saving** | | | | | | | | |
| Visual savings pots | – | – | – | – | – | ✅ | – | ✅ |
| Round-ups on everyday spending | – | – | – | – | – | ✅ | – | ✅ |
| Payday auto-save rule | – | – | – | ✅ | – | – | – | ✅ |
| Pot locking (self-imposed impulse friction) | – | – | – | – | – | ✅ | – | ✅ |
| **Budgeting** | | | | | | | | |
| Zero-based / category budgeting | ✅ | – | – | – | – | – | – | ✅ |
| Weekly pace tracking (days-left marker) | – | – | – | – | – | – | – | ✅ |
| **Bills & subscriptions** | | | | | | | | |
| Recurring-bill / subscription tracking | – | – | ✅ | – | – | – | – | ✅ |
| Duplicate-subscription detection + AI cancel assist | – | – | – | – | – | – | – | ✅ |
| BNPL / installment-plan tracking | – | – | – | – | – | – | – | ✅ |
| **Spending safety** | | | | | | | | |
| "Can I afford this?" pre-purchase check | – | – | – | – | – | – | – | ✅ |
| **Social money** | | | | | | | | |
| Split-bill w/ multi-rail settle-up (PayPal/Revolut/Wise/bank) | – | – | – | – | – | – | – | 🟡 Soon |
| Shared goals + group chat | – | – | – | – | – | – | – | ✅ |
| Referral — both sides get Pro free | – | – | – | – | – | – | – | ✅ |
| **Data entry** | | | | | | | | |
| Bank / open-banking aggregation | ✅ | ✅ | ✅ | ✅ | ✅ | – | ✅ | – *(deferred)* |
| Receipt / screenshot → auto transaction entry | – | – | – | – | – | – | – | ✅ |
| **Global** | | | | | | | | |
| Multi-jurisdiction tax & take-home calculator | – | – | – | – | – | – | – | ✅ |

## Positioning

| | YNAB | Monarch | Emma | Plum | Snoop | Monzo | Copilot | **STASH** |
|---|---|---|---|---|---|---|---|---|
| Entry price | £14.99/mo | £14.99/mo | up to £14.99/mo | up to £9.99/mo | up to £4.99/mo | £0–£17/mo | ~£10/mo | Free, Pro optional |
| Custody model | Read-only | Read-only | Read-only | Holds funds | Read-only | Holds funds (is a bank) | Read-only | Read-only — never touches your money |

## Gaps the research flagged — now closed

§7 of `MARKET_RESEARCH.md` named these as unsolved across the market:

- **Complaint friction (57% of UK adults):** no competitor in the research offers an AI-drafted, deadline-aware complaint — STASH shipped one, live.
- **Aggregation without action:** the research called out Snoop-style dashboards that show data but don't act on it — STASH's agentic actions (soon) and one-tap subscription cancel close that loop.
- **Hidden subscription pricing:** competitors climb to £14.99/mo behind paywalled basics — STASH stays free-first, with an in-app positioning screen (`/compare`) showing the comparison directly.
- **Retention gamification:** pots, round-ups, payday sweeps and pot-locking (previously Monzo/Plum-only mechanics) are now matched, plus AI coaching on top.

## Gaps still open — honest read

- **Bank-sync / multi-account aggregation:** the research's other named gap (industry's #1 support complaint). STASH has this *deliberately parked* — TrueLayer production approval is blocked (see `WALLET_CUSTODY_ALTERNATIVES_2026-07-06.md`), so STASH is manual-entry + scan-first while Monarch/Emma/Snoop/YNAB/Copilot all aggregate live accounts.
- **Credit-score tracking:** not built; Empower and several US apps in the wider research offer it.
- **Multi-rail split-bill settle-up** (PayPal/Revolut/Wise/bank handoff + screenshot proof): built and merged to `main` (`lib/settleRails.ts`, added 2026-06-30) but hasn't shipped in an App Store build yet.

## Methodology & caveats

- Competitor cells reflect the June 2026 research pass (`MARKET_RESEARCH.md`, §1–§9) plus well-established public pricing. Where a capability wasn't explicitly confirmed there, it's marked "–" — this means *unconfirmed*, not *definitely absent*. Re-verify before using this externally (investor deck, marketing).
- STASH status was cross-checked two ways, not just against memory: (1) `itunes.apple.com/lookup?id=6760971684` for the live App Store version (currently 2.0.8, released 2026-07-03), and (2) `git cat-file -e <shipped-build-commit>:<file>` to confirm which feature files are actual ancestors of the shipped build (86 / f718d9486) versus sitting only on `main` post-release.
- This supersedes the narrower comparison baked into `lib/compareData.ts` (3 dimensions: AI voice, complaint help, affordability) — that file only powers the in-app `/compare` screen and should stay minimal for UI reasons; this doc is the fuller reference.
- Next update trigger: whenever the next EAS build ships (moves 🟡 Soon rows to ✅) or a new competitor research pass is run.
