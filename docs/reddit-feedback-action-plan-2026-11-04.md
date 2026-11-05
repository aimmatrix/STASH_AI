# Reddit feedback action plan — 4 November 2026

This checklist covers the six recent human replies reviewed on 3–4 November. Suggestions are candidates for research and prioritisation, not promises to build. The code references describe the current checkout; verify availability in the shipped app before making release claims.

## 1. Finish the conversations

- [ ] Resolve Reddit's reCAPTCHA connection/challenge. The reply to u/shaigexp was submitted when Reddit reported a connection error; check the thread for an existing reply before retrying to avoid a duplicate.
- [ ] Post the saved reply to u/shaigexp in [r/SideProject](https://www.reddit.com/r/SideProject/comments/1xmrwuu/comment/19s31oxsm2bsy/) if it is absent.
- [ ] Post the saved reply to u/investigatormaker in r/alphaandbetausers, including the qualification that early-payment behaviour still needs verification.
- [ ] Post the saved reply to u/Educational_Tone_250 in r/ShowYourApp, distinguishing the existing Pro simulator from the proposed quick income-change comparison.
- [ ] Confirm each new reply appears under the intended comment. Drafts are in [the feedback notes](reddit-feedback-2026-11-04.md).

Already posted and verified: u/investigatormaker in r/PublicValidation, u/dlamp888, and u/xiaoyao8888 in r/SideProject. No reply is needed to the automated removal notice unless the team chooses to contact moderators.

## 2. Verify early bill payments

- [ ] Trace how a user records an early payment, how its scheduled occurrence is marked paid or advanced, and how the runway and weekly/daily guide refresh.
- [ ] Exercise a bill paid early, on its due date, overdue, and an ordinary unlinked expense. Check that a paid bill is not both deducted as spending and still reserved, including after refresh and mid-week.
- [ ] Record observed behaviour and any defect; fix and test any confirmed defect separately. Answer the Reddit question with the verified result.
- Starting points: `lib/billReserves.ts`, `lib/runway.ts`, `lib/safeToSpend.ts`, `hooks/useDashboardData.ts`, and the bill payment flows. Existing reserve logic does not by itself establish that every early-payment path reconciles correctly.

## 3. Make stale or missing inputs clearer

- [ ] Research where a meaningful “last updated” time could come from: distinguish balance updates from expense entries, and avoid implying the balance is current when it is not.
- [ ] Explore a prompt for missing upcoming payments before the estimate and a contextual reminder near the guide when information may be stale. Test whether prompts are useful without becoming repetitive; don't infer an expense occurred merely because no entry was made.
- [ ] Review the existing optional daily logging reminder and unlogged-day runway status before proposing changes. Check offline, empty, error and large-text states.
- Starting points: `app/logging-reminder.tsx`, `components/RunwayWidget.tsx`, and `components/onboarding/plan/screens/PaymentsScreen.tsx`.

## 4. Test comprehension and uncertainty

- [ ] Ask usability participants what they think the weekly figure means **before** showing its breakdown; compare their answers with the calculation.
- [ ] Test whether a plain one-line calculation, included bill dates, end date and missing-expense caveat help people understand the guide. Keep the information needed for an informed decision visible.
- [ ] Explore a daily range instead of a single value. Define what drives both endpoints and test whether the range communicates uncertainty without implying unsupported precision. Do not implement an arbitrary range.
- [ ] Compare the proposals with existing onboarding: the estimate has an end date and payment context, and a before-bills label when payments are deferred. The runway shows a bills reserve and daily guide.
- Starting points: `components/onboarding/plan/screens/RevealScreen.tsx`, `components/onboarding/plan/PlanOnboardingFlow.tsx`, `app/runway.tsx`.

## 5. Explore income-change scenarios

- [ ] Test the existing Pro simulator with a fictional income decrease, such as £1,800 to £1,400 next month. Document what it can and cannot model and whether the result is a cash forecast or a weekly guide.
- [ ] Research a quick comparison that leaves the real plan unchanged and clearly shows assumptions, the remaining balance and, if supported, the change in weekly spending money. Decide whether it belongs in the simulator or another flow.
- Starting points: `components/SimulationScreen.tsx` and `lib/simulator.ts`. Hypothetical income support exists; the exact requested comparison has not been established.

## 6. Prioritise and validate any chosen changes

- [ ] Review the research and verified findings; decide which ideas to build, defer or decline and record the reasons.
- [ ] For any changed screen, sheet or modal, follow `docs/design/interaction-principles.md`, including one dominant action, visible costs and consequences, accessibility, large text, and default, empty, loading, error and expanded states.
- [ ] Add focused tests for any changed calculations and verify the relevant user flows on a compatible device. Do not claim a feature is live based solely on source in this checkout.
- [ ] If a production OTA is later requested, follow `docs/deploy/ota-safety.md` and the repository's release gates; this feedback review does not authorise publishing.
