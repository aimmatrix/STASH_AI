# What-if simulator: discovery and guidance (2026-10-14)

This is the app's financial "what if I buy this" simulator (`/simulator`), not
the iOS Simulator used for testing.

- Worktree: `../STASH_AI-sim-discovery`, branch `codex/simulator-discovery`
- Base: `origin/main` @ `3a9cca39` (fetched 2026-10-14)
- `node_modules`: symlink to `../STASH_AI-ota233-scan/node_modules` (identical `package-lock.json`)
- Orchestrator: Opus 5.5 (`claude-opus-5-5`). Builders/testers: Sonnet subagents (`model: sonnet`)

## Facts verified in code before writing copy

| Fact | Where |
|---|---|
| Only entry: Chat tab → TOOLS → "Time Travel Simulator" row. Not on the dashboard, not in Profile | `app/(tabs)/chat.tsx` ToolsSection |
| Whole feature is Pro-only. Non-Pro users see `ProGate featureKey="simulator"` | `components/SimulationScreen.tsx` |
| Input is free text, max 150 characters. An amount is required, otherwise nothing runs | `extractHypotheticalAmount` |
| Words such as spend, buy, today, next Friday, "in 2 weeks" and "get paid 500" are parsed in **English only**. In any language, an amount written with the user's currency sign (for example €120) is read | `lib/simulationProjection.ts` |
| Starting balance is spendable cash: the manual wallet plus linked current accounts in the home currency. Savings pots, savings accounts and credit cards are excluded | `fetchUserFinancialContext` → `deriveLiquidCash` |
| Bills are reserved up to the later of the scenario date and today + 30 days | `buildSimulationMeta` |
| Future salary is never assumed. Income counts only when it is written in the question | `resolveSimulationScenario` |
| **Bug:** with no balance recorded, `deriveLiquidCash` returns `null` and the simulator used `?? 0`, which produced a confident forecast from a made-up £0 | `lib/simulator.ts:123` |
| The only "apply" action is "Create a Sinking Fund for this". It opens `GoalBottomSheet` (pre-filled), and nothing is saved until **Create Goal** is tapped | SimulationScreen |
| Scenarios are not saved. The typed question was lost after leaving the screen | SimulationScreen local state |
| The loading animation loops forever and ignores Reduce Motion | `components/animations/SimulatorForecast.tsx` |
| Results did not show the starting balance or the bills figure as rows. Labels used `numberOfLines={1}`, so large text truncated them | SimulationScreen |
| `SimulationCard.tsx` is Atlas's inline card in the assistant thread. It is not part of this screen and is unchanged | `app/assistant/[id].tsx` |

## Issue → evidence matrix

Status key: **impl** = implemented, **test** = unit or component tests pass, **native** = checked in the iOS Simulator, **int** = integrated into a release branch, **prep** = OTA prepared, **live** = published. Only impl, test and native can be reached in this session.

| # | Report / criterion | Reproduction | Code path | Cause | Owner | Acceptance | Deps | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | Tester found the simulator by accident | Fresh account: the dashboard has no route to it, and Chat shows "Time Travel Simulator" under TOOLS | chat.tsx, `(tabs)/index.tsx` chips | Hidden under a Chat-tab heading with a themed name | Opus (index.tsx), Builder B (chat.tsx copy) | Plain-language name and outcome on the Chat row, plus one compact dashboard chip at the end of the existing strip. No new filled CTA | none | impl+test+native (chip and Chat row) |
| 2 | Didn't know what to do once inside | Open `/simulator` and you see an empty screen with "What if I…" | SimulationScreen empty state | No intro, example or start action | Builder B | Intro plus one example with explicit hypothetical values and one **Try this example** primary. A Dutch or English user can tell what to type | A: example builder || impl+test+native |
| 3 | Explanation too short | Result shows a verdict and three rows, with prose in a single paragraph | SimulationScreen result | Baseline and bills are not shown as rows | A + B | Ledger: cash now → (+income) → − purchase → cash after → − bills by date → left after bills. Details sit behind **How the forecast works** | A: `baseline_cash`, `bills_through`, `scenario_date` || impl+test+native |
| 4 | Edit, reset, no stale or lost values | "Ask another question" cleared the text. A double tap could start two requests. Nothing could be cancelled and there was no timeout | handleSimulate | No request token, no guard, no timeout | B | **Change this scenario** keeps the text. **Start over** clears it. Latest request wins. Cancel works. 45 s timeout. Draft kept across leave and return for the same user. No writes | A: draft store || impl+test; native except Cancel (response too fast) |
| 5 | No fabricated forecast | A user with no balance got a forecast from £0 | simulator.ts:123 | `?? 0` | A | A missing balance throws `SimulationNeedsBalanceError`. The screen shows **Add my balance** and opens the existing balance check-in | none || impl+test (native: demo has a balance) |
| 6 | Edge states | Zero, negative, over-max, offline, error, gate | screen + lib | Mixed handling | A + B | Specific messages. Offline: one amber line and send disabled, with the draft kept | || impl+test; native for missing price, shortfall, comma decimal |
| 7 | i18n, accessibility, motion | Results used `numberOfLines={1}`. The loader ignored Reduce Motion. New copy not in tables | screen, loader | | B | All new copy in `constants/i18n/simulatorStrings.ts` for 7 languages, with informal Dutch and German. Each row read by the screen reader as "label, value". Verdict announced. Static loader under Reduce Motion | || impl+test; native AX text; nl not viewed natively |
| M | Projection math unchanged | n/a | `calculateHypotheticalProjection`, `simulatePurchase` | n/a | A | Golden fixtures pass on the base commit **and** on the branch | || test (base vs branch) + native identical figures |

## Shared contract (Builder A defines it, Builder B consumes it)

```ts
// lib/simulator.ts (additive only)
export class SimulationNeedsBalanceError extends Error { code: 'needs_balance' }
// FinancialContext gains: wallet_known: boolean   (deriveLiquidCash(...) !== null)
// HypotheticalProjection (lib/simulationProjection.ts) gains optional:
//   baseline_cash?: number      // context.wallet_balance before income/purchase
//   bills_through?: string      // 'YYYY-MM-DD' local date, end of the bill-reserve horizon
//   scenario_date?: string      // 'YYYY-MM-DD' local date the purchase is assumed on
// lib/simulatorDraft.ts
export function getSimulatorDraft(userId: string): string
export function setSimulatorDraft(userId: string, text: string): void
export function clearSimulatorDraft(userId?: string): void
// lib/simulatorExample.ts
export const SIMULATOR_EXAMPLE_AMOUNT = 120;
export const SIMULATOR_EXAMPLE_TEMPLATE = 'What if I spend {amount} on concert tickets?';
export function buildSimulatorExample(translatedTemplate: string, currencySymbol: string, currencyCode: string): string
export function exceedsMaxSimulationAmount(question: string): boolean
```
