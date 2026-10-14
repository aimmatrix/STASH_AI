# What-if simulator discovery: handoff (2026-10-14)

This change covers the app's **financial** "what if I buy this" simulator (`/simulator`), not the iOS Simulator.

| | |
|---|---|
| Branch | `codex/simulator-discovery` (local only, not pushed) |
| Worktree | `../STASH_AI-sim-discovery` |
| Base | `origin/main` @ `3a9cca39`, rechecked as current at handoff time |
| Release class | **JS-only, OTA-compatible.** `package.json`, the lockfile, `app.json`, `app.config.js`, `eas.json`, plugins and native code are unchanged. It uses `useReducedMotion` from the existing reanimated version. **Implemented and tested, not integrated, prepared or published.** |
| Backend | None. No migration and no edge function change. `gemini-proxy` is called exactly as before. |
| Team | Opus 5.5 orchestrated and reviewed. Sonnet built it: Builder A did the data layer and Builder B the screen and copy, followed by a separate Sonnet adversarial reviewer and a Sonnet repair round. |

## What changed for the user

1. **Discovery.**
   - A compact **Try a what-if** chip sits in the dashboard's existing shortcut strip, in both focused and classic home, after "Split with housemates".
   - The Chat-tab row is now **What-if simulator**, with the subtitle "See your balance after a purchase". It was previously "Time Travel Simulator" with "Try any spend, even before you have the money".
   - No new filled CTA was added, and the dashboard layout and Pro promo banner are untouched.
2. **First use.** An intro reads "Try a purchase before you make it". It contains:
   - one sentence on what the simulator shows;
   - an **EXAMPLE** card, "What if I spend £120 on concert tickets?", built in the user's own currency sign, with the note "The amount is made up. Your real balance is used";
   - one filled **Try this example** button, which disappears as soon as the user types.
3. **Result.**
   - The card is titled "Forecast for today" or "Forecast for Fri 16 Oct".
   - It shows a ledger: Spendable cash now → (+ money coming in you mentioned) → − This purchase → Cash after the purchase → − Bills due by {date} → Left after bills.
   - Negative values are red, with a plain line such as "You'd be £1,296.88 short on the day you buy it."
   - The deeper rules and the generated arithmetic prose sit behind **How the forecast works**.
4. **Actions.**
   - **Change this scenario** (filled) keeps the text and focuses the field.
   - **Save up for this** opens the existing goal sheet, with the note "Nothing is saved until you tap Create Goal".
   - **Start over** clears everything.
5. **Robustness.**
   - The newest request wins.
   - Loading has a Cancel button and a 45 s timeout.
   - There is a double-tap guard.
   - The draft is kept per user, in memory only.
   - A momentary null user during token refresh no longer wipes the result.
   - When offline, one amber line appears and Send is disabled.
6. **Honesty fixes.**
   - With no balance ever recorded, the simulator previously forecast from a made-up £0. It now says "Add your current balance first…" and offers **Add my balance**, which opens the existing balance check-in. That screen saves only if the user confirms there.
   - A null projection no longer renders as "This creates a shortfall."
   - `€12,50` (a comma decimal) is refused with "Use a full stop for decimals, like £12.50." The parser would have read it as 1,250.
7. **Accessibility.**
   - Each ledger row is read as "label, value".
   - The verdict is announced.
   - Cancel is reachable with VoiceOver.
   - Labels wrap at large text sizes. The header (1.3×) and the composer (1.6×) are capped so the back button and screen stay usable.
   - The loader shows a still frame under Reduce Motion.

## Root causes
- **Found by accident:** the only entry was one row under "TOOLS" in Chat, with a themed name.
- **Didn't know what to do:** the empty state was a blank screen plus "What if I…" (see `screens/before-01-empty.png`).
- **Explanation too short:**
  - The starting cash and bills appeared only inside one dense English paragraph (`screens/before-03-result.png`).
  - Labels were `numberOfLines={1}`.
- **Fabricated forecast:** `lib/simulator.ts` had `deriveLiquidCash(...) ?? 0`.

## Projection math is unchanged (evidence)
- `__tests__/simulatorProjectionGolden.test.ts` has 14 expected-value fixtures, and they pass **on base 3a9cca39 and on the branch**. The run output is in `golden-base-vs-branch.txt`.
- Native, same demo account and the same question on both builds:
  - Base (`before-03-result.png`): £1,103.12 cash, −£120 → £983.12, £913.35 bills → £69.77.
  - Branch (`05-result.png`): identical.
- **Changes to `lib/simulator.ts`:**
  - New fields: `baseline_cash`, `bills_through`, `scenario_date`, `wallet_known`.
  - A `SimulationNeedsBalanceError` guard.
  - The prose date now uses the same horizon as the ledger. The old `Date.now()+30d` could differ by a day across the 25 Oct DST change.
  - Arithmetic, verdict and prompt are untouched.

## Tests actually run (all on this worktree)

| Command | Result |
|---|---|
| `npx jest` on the 9 simulator suites plus every `*i18n*`/`*I18n*` suite (63 suites) | **8,795 passed, 0 failed** |
| `npx jest` (full suite, before the final repair round) | 27,008 passed, 2 failed, 41 skipped. Both failures are in `splitNotifyRow.test.tsx`, which **passes in isolation on base and on the branch**: a pre-existing load flake, not introduced here |
| `npm run test:release` | **25/25 passed** |
| `npx tsc --noEmit -p .` | Only 2 pre-existing errors, in `__tests__/groupChatLive.test.ts`, a file untouched by this branch |
| `npx eslint` on changed source files | 0 problems. Tests have 13 warnings, all jest-mock `require`/import-order |
| Mutation check | Re-adding `accessible` to the loading container makes the Cancel-reachability test fail, so the test isn't passing vacuously |

**Screen test coverage** (`simulationScreen.test.tsx`, 30 cases):
- intro, example, the Pro and non-Pro gate;
- exact ledger values with negatives in red;
- double tap → one call;
- stale ordering after Cancel plus a resend;
- Cancel restoring text;
- timeout with fake timers;
- needs-balance;
- Change and Start over;
- draft across unmount, mount-before-auth and account switch;
- offline;
- **30 rapid type→send→resolve→Change/Start over cycles**, with exactly 30 calls and no stuck loading;
- no supabase writes from the screen. The service is mocked, so this proves only that the screen itself doesn't write. `lib/simulator.ts` itself contains only `select` queries.

## Native verification (iOS Simulator)
- **Device:** iPhone 17 Pro (iOS 26.4), dev client build `com.ammadd04.stashai` (the installed dev build), JS from this worktree via Metro `--port 8093`.
- **Account and backend:** the existing **marketing demo account** (synthetic data, Pro), against the **production** Supabase and `gemini-proxy`. Only read-only forecast calls were made, roughly 12 in total, and no balance, goal or transaction was saved.
- **Screens** (in `screens/`):
  - Before (base build): `before-01..04`.
  - After: `01..14`, `17..19`, `ax-01..06` (largest accessibility text size), and `r1..r3` (repaired build).

| Flow | Result |
|---|---|
| Dashboard chip → intro → Try this example → result | Pass (`02`, `03`, `04`, `05`) |
| Disclosure, Change → edit to "next Friday" → recalculated with a new date title | Pass |
| Missing price → specific error, text kept, no call | Pass (`09`) |
| Shortfall (£2,400) shows negatives in red and the "short" line | Pass (`11`), arithmetic checked |
| Leave → Chat row → return → draft restored, no navigation reset | Pass (`12`, `13`) |
| Home button during calculation → foreground → result applied, not stuck | Pass (`14`) |
| Largest text: header, composer, wrapping ledger, reachable button | Pass after the cap fix (`ax-*`) |
| Comma decimal guard (repaired build) | Pass (`r3`) |
| Dutch (`nl`), set by a local-only AsyncStorage override, then removed (no `profiles.language` write) | Pass: Dutch intro, the translated example parsed to £120, identical figures, Dutch dates ("vr 13 nov"), "vaste lasten" (`nl-01`, `nl-02`) |
| Cancel on device | **Not proven.** The real response returned in about 1–2 s, before a tool tap could land (`17`–`19`). It is covered by Jest only. |

**Timing:** in about 10 native runs, each result appeared within the fixed 6–9 s capture wait, and one appeared in under about 3 s. That figure is network plus Gemini latency, not UI time. No precise per-run timing was measured.

## Not done or blocked (exact next step)
- **Small-phone and Pro Max sizes:** only the iPhone 17 Pro is signed in to the demo account. The agent may not type passwords into the other simulators (prod backend). **Next step:** the owner signs in on iPhone 17e (smallest available; no SE-size runtime is installed for this purpose) and on 17 Pro Max. Then repeat the flows in the table above.
- **Hardware keyboard:** the simulator had one attached, so only the keyboard accessory bar showed, not the full software keyboard.
- **Android:** not run, because this Mac has no Android SDK, emulator or `adb`. The change is shared JS and uses no platform APIs beyond `KeyboardAvoidingView`, whose behaviour is unchanged. **Next step:** check on an Android 2.3.1 device or emulator before any Android OTA.
- **Offline and needs-balance on a device:** covered by Jest only. The demo account has a balance, and the simulator can't be taken offline per app without affecting the host.
- **Participant study:** none. These were agent reviews only. Usability is a design claim, not user-tested.

## Known, out of scope (flag for other sessions)
- **Paywall session:** the gate copy in `lib/proFeatures.ts` still says "Time-Travel Simulator". Truthful capability summary for the gate:
  - Pro-only.
  - Forecasts one purchase against spendable cash (wallet plus linked current accounts) and bills due by the date mentioned, or within 30 days.
  - Excludes savings pots, goal money and credit.
  - Never assumes salary.
  - English date and income words; amounts with a currency sign work in any language.
  - Never moves money.
- **Existing parser quirks (unchanged):**
  - "spend £75 today and then get paid £30" is read as a £30 purchase.
  - "next Friday" means the coming Friday.
  - Natural-language dates and income are English-only.
- **"Spendable cash now" differs from the dashboard's single-account figure:** £1,103.12 versus Revolut £1,148.32 on the demo account. This is the existing `deriveLiquidCash` baseline, shared with the dashboard's safe-to-spend math, and was not changed here.
- **Advice line in other languages:** it begins with English ("Yes, but…") because the `gemini-proxy` simulate prompt requires an English verdict word. The verdict line and ledger above it are fully translated.
- **Stale comments:** in `app/simulator.tsx` and `app/(tabs)/chat.tsx`, the comments still say "Time Travel Simulator".

## Integration and release (session 09)
1. Merge `codex/simulator-discovery` after other branches that touch `app/(tabs)/index.tsx` (the chip arrays), `app/(tabs)/chat.tsx` (ToolsSection), or `constants/i18n/autoStrings.ts` (the import plus one `Object.assign` line, the last step). These are small, conflict-prone hunks; take both sides. PR #117 (Pro-gate explanations) also appends to `constants/i18n/autoStrings.ts` and changes `components/ProGate.tsx`, which this screen renders unchanged for non-Pro users. After merging both, open `/simulator` as a non-Pro user and check the intro sits above #117's "The simulator is part of Pro." gate, with the gate's button as the only filled CTA.
2. **Shared contracts:**
   - `SimulationNeedsBalanceError` / `wallet_known` (no other callers).
   - New source strings live only in `constants/i18n/simulatorStrings.ts`. The `i18nFeatureModuleGenericKeys` guard passes.
3. Run `npm run test:release` and the 63 suites above on the integrated tree.
4. `npm run ota:prepare -- --platform ios` against the **live** iOS runtime. Confirm the served manifest commit is an ancestor of the integrated HEAD (as of 14 Oct about 19:00, the Pro-gate session announced iOS 2.3.3 from `ota/233-pro-gate` @`ce0278de`, on top of live `9a0bc181`, and Android 2.3.1 from `ota/231-android-pro-gate` @`fcdadfbc`, on top of `a1a092bd`. Any later OTA to those runtimes must descend from them. Re-verify the served manifest; this is a lead, not ground truth). Then test **the exact prepared bytes** on a compatible release device: cold launch, background/foreground, dashboard chip → example → result → edit → Start over, plus large text.
5. Publish only with explicit authorization, using the `npm run ota:publish` command printed by preparation.
6. **Rollback:** if this build misbehaves, re-publish the previously served update group for that runtime through the authorized rollback path in `docs/deploy/ota-safety.md`. There is no data migration to undo; drafts are memory-only.
