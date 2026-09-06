# UK student product audit — 5 September 2026

Stash has a useful foundation for UK students. The highest-value next step is making its existing funding, rent and spending calculations agree. The product promise should be: **“Know what you can spend this week after rent, until your next money arrives.”**

This is an audit of the current checkout, including its feature flags, onboarding, forecasting, Runway, scoring, split bills and support content. It includes focused automated tests and direct execution of the calculation functions. It is not a device usability study, production database inspection or verification of the currently distributed App Store build. Existing uncommitted work was left untouched; no app behaviour was changed.

The recommendations primarily cover university and college living-cost budgeting. Students without maintenance loans, including international, self-funded, postgraduate and working students, must remain supported. School pupils and apprentices require separate validation rather than being assigned a maintenance-loan workflow.

## What is already present

| Capability | Current checkout | Assessment |
| --- | --- | --- |
| Student funding questions | Onboarding offers monthly, termly, yearly and variable funding | Keep; preserve the answers throughout the app |
| Runway | Fixed home-screen card, custom end date, actual spending and accepted top-ups | Strong starting point; future bills are not reserved in its calculation |
| Calendar forecast | Balance line, expected-income uncertainty, student weekly allowance, rent-timing nudge | Useful, but student dates and income handling need correction |
| Split bills | Manual splits, partial settlement and payment confirmation | Exists; discovery is hidden for new users by current navigation flags |
| Get Money | UK hardship, transport, discounts and practical support content | Exists; navigation is hidden, and much of the action is left to the user |
| Overdrafts | Tracks limit, borrowing and known EAR; distinguishes 0% from unknown rates | Keep; add changing interest-free limits and expiry dates |
| Coaching | Gentle, balanced and direct choices; shared hardship and visa guidance | Keep user choice; do not make a score the only measure of progress |
| Bank linking | Provider implementations exist, but production-facing provider flags are false in app.config.js | Do not assume automatic bank updates are available to a new student |

The older August research document is useful background, but is not a reliable inventory of current availability. For example, it describes live bank linking and proposes features now implemented. This audit follows executable code and configuration instead.

## Fix these first

### 1. Reserve upcoming essentials in the flagship Runway number — highest priority

**Confirmed calculation gap.** Runway computes available money minus recorded spending, then divides by remaining days. Its input does not contain scheduled rent, subscriptions or obligations. The setup asks how much the user has, without an explicit bill-reservation step. See [runway.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/runway.ts:462), [useRunway.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/hooks/useRunway.ts:119) and [RunwaySetupSheet.tsx](/Users/ammad/Downloads/Projects/STASH_AI-main/components/RunwaySetupSheet.tsx:160).

Direct execution with £3,000 and 100 days remaining returned **£30/day**. If £2,000 must cover rent during that period, the illustrative allowance after reserving rent is **£10/day**. Runway has no input through which that future rent can affect today's number. A user who manually subtracts rent first can compensate, but then later rent transactions need consistent treatment to avoid subtracting it twice.

**Change:** distinguish total cash, scheduled essential payments, protected money and money available for everyday spending. Use the same underlying schedule for Runway, the home allowance, calendar and AI context. Reconcile a bill when it is paid so its reserve is released as the payment is deducted. Distinguish “100 days until your target” from a forecast of how long money lasts at actual spending pace.

**Acceptance:** a £2,000 rent bill reduces the illustrated £3,000/100-day allowance to £10/day before rent is paid; recording the scheduled payment does not deduct it a second time. Cancelled, changed and overdue bills produce understandable updates.

### 2. Carry actual funding dates and multiple income sources into the forecast

**Confirmed defects.** [loanCadence.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/loanCadence.ts:31) supplies fixed 9 January, 24 April and 25 September anchors. [forecastCard.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/forecastCard.ts:220) uses these for any loan-funded student. The monthly/termly detector exists but has no application caller. The same forecast suppresses all payday income whenever a student-loan source is present.

Direct execution on 5 September 2026 produced:

| Profile | Calendar result |
| --- | --- |
| £600 monthly wages; next payment 7 September | £600 on 7 September and 7 October |
| Identical profile plus student-loan source | No future income events; student target becomes 25 September |
| Monthly student funding; next payment 7 September | No future income events; student target becomes 25 September |

Onboarding already captures lump cadence, but saves non-monthly loan-only users as irregular, clears next_payday and converts the chosen date to a stretch-day count. It does not persist a separate funding schedule for the calendar. See [OnboardingFlow.tsx](/Users/ammad/Downloads/Projects/STASH_AI-main/components/onboarding/OnboardingFlow.tsx:1503).

**Change:** persist dated income events by source: maintenance support, bursary, wages and family support. Keep expected versus received states. Use a student's own award/payment schedule; suggested dates should require confirmation. Selecting student finance must never delete their wage forecast. Let students amend a late instalment and see the resulting gap immediately.

For England, official guidance says maintenance payments normally arrive at the start of each term, rather than on universal national dates. SAAS offers eligible students a choice of term-time or 12-month payments. A single UK schedule is therefore inappropriate. Ask funding body and actual payment pattern when useful; do not infer funding entitlement from where the university is located. [GOV.UK student finance](https://www.gov.uk/student-finance), [SAAS funding facts](https://www.saas.gov.uk/files/447/saas-student-funding-key-facts.pdf).

**Acceptance:** cover SFE/SFW/SFNI schedules supplied by the user, SAAS payment choices, January starts, wages plus loans, bursaries, summer gaps and a late payment. An uncertain receipt never becomes cash already available.

### 3. Make rent entered during onboarding reach the live forecast

**Confirmed write/read mismatch in this checkout.** Onboarding maps termly rent to `yearly` and saves rent and manually entered bills into `recurring_payments`. The calendar reads `subscriptions` and `obligations`. No bridge from those onboarding rows to the calendar's sources was found in repository SQL. See [rent persistence](/Users/ammad/Downloads/Projects/STASH_AI-main/components/onboarding/OnboardingFlow.tsx:1744) and [calendar reads](/Users/ammad/Downloads/Projects/STASH_AI-main/app/(tabs)/calendar.tsx:170).

This means entering rent during setup does not reliably establish the dated rent liability used by the forecast and rent-retiming nudge. Production-only database changes could alter the behaviour, but they were not inspected.

**Change:** save to one supported bill schedule; represent actual accommodation instalments, including unequal amounts, with dates. “Termly” must not become an annual recurrence. Ask for a full due date when the payment is not monthly. Surface save failures rather than finishing setup with a missing liability.

**Acceptance:** enter three unequal accommodation instalments during setup, finish onboarding and see each in the forecast with the same amount and date. Importing a statement containing a paid rent instalment must not create a duplicate future charge.

### 4. Preserve uncertainty when financial data fails to load

**Confirmed implementation risk.** The calendar turns missing obligation data into an empty array without checking the query error. Missing account results similarly become an empty collection. See [calendar.tsx](/Users/ammad/Downloads/Projects/STASH_AI-main/app/(tabs)/calendar.tsx:202). An empty bill list can be mistaken for a complete list with nothing due.

**Change:** retain the last successful values with their timestamp; mark incomplete forecasts and explain which inputs are unavailable. A failed bills request must never increase the amount presented as reliably available to spend. For manual users, show when the balance was last reconciled and offer a quick update.

## UK student improvements after the calculation fixes

### 5. Finish the existing setup journey instead of asking twice

The calendar's “Loan landed?” action only opens `/runway`; Runway setup resets to an empty amount and a one-week horizon. It does not carry through the detected deposit, existing bills or the user's selected funding date. See [calendar CTA](/Users/ammad/Downloads/Projects/STASH_AI-main/app/(tabs)/calendar.tsx:467) and [setup reset](/Users/ammad/Downloads/Projects/STASH_AI-main/components/RunwaySetupSheet.tsx:80).

Offer a prefilled review: “£3,000 received; £2,000 committed; £1,000 for everyday spending until 13 December.” Reuse known information, ask the user to confirm it and allow edits. A detected large deposit is a suggestion, not proof it is a loan. Loan detection currently also matches unnamed deposits of at least £800.

Student status should be separate from income mode. A student paid by family or an employer still needs student journeys even if they never select “student loan”. Ask optional study circumstances only where they change the plan; avoid collecting unnecessary sensitive details.

### 6. Make shared-house bills discoverable

The current `unprovenNav: false` flag hides Split Bills and Get Money alongside several unrelated features. The split-bill home card is absent when a user has no existing bills. See [featureGates.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/featureGates.ts:31), [app.config.js](/Users/ammad/Downloads/Projects/STASH_AI-main/app.config.js:89) and [SplitBillCard.tsx](/Users/ammad/Downloads/Projects/STASH_AI-main/components/SplitBillCard.tsx:145).

This is a discovery problem before it is a reason to build another splitting system. Test a contextual “Split this with housemates” action on groceries, broadband and utility transactions. Keep personal finances private while sharing only the bill. Preserve partial payments and distinguish a claimed payment from confirmed receipt, which the current system already supports.

Next, validate reusable house groups, repeating expenses, unequal shares and moving-out settlement. These are proposed extensions, not verified demand. Test invite acceptance with someone who has never installed Stash. Give these features individual navigation gates so a student experiment does not require exposing the entire hidden feature set.

### 7. Turn support content into a completed next step

Get Money already includes hardship funds, food support, discounts and transport ideas. A hardship entry currently tells the student to search for their university themselves. See [getMoney.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/constants/getMoney.ts:234).

Offer a small support card when essentials exceed available funds: open the institution's official money-advice page, prepare a short message for the accommodation office, or save a support-application checklist. Students should review and send messages themselves. Start with a limited set of maintained official links or a user-selected institution; a national bursary database is not required for the first release. Every support page should have a source and review date.

Keep guidance sensitive to jurisdiction and circumstances. Full-time-student Council Tax exemptions depend on household composition; Northern Ireland uses domestic rates. Student visa work permission varies, so avoid treating 20 hours as universal or assuming all students may take gig work. Current visa caveats are useful and should remain. [GOV.UK Council Tax](https://www.gov.uk/council-tax/discounts-for-full-time-students), [NI Assembly comparison](https://www.niassembly.gov.uk/globalassets/documents/raise/publications/2022-2027/2025/finance/1125.pdf), [GOV.UK Student visa](https://www.gov.uk/student-visa).

Review the claim that food-bank access is “not means-tested”. It can imply universal access: Trussell describes referral and voucher requirements. Use provider-specific access instructions instead of an absolute assurance. [Trussell emergency food](https://www.trussell.org.uk/emergency-food).

### 8. Make overdrafts useful through graduation

Current overdraft calculations correctly distinguish unknown rates from a known 0% rate. Extend the account model to show the interest-free amount, amount used, next limit reduction and a reminder before terms change. Keep borrowing separate from cash available for ordinary spending.

Graduate accounts can reduce their interest-free overdraft over time; support dated, bank-specific changes supplied or confirmed by the user rather than assuming one national deadline. [MoneyHelper student and graduate accounts](https://www.moneyhelper.org.uk/en/family-and-care/student-and-graduate-money/student-and-graduate-bank-accounts).

### 9. Measure progress without treating low income as poor behaviour

The statement score assigns savings 40% of its weight and targets a 20% savings rate. Its breakdown leaves all next-step rows behind the paid boundary. See [statementScore.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/statementScore.ts:107) and [scoreBreakdown.ts](/Users/ammad/Downloads/Projects/STASH_AI-main/lib/scoreBreakdown.ts:106).

These are confirmed mechanics; their effect on student retention needs testing. A loan-funded student spending down money as planned can look like a poor saver, especially when the analysed window misses the funding deposit. Show whether essentials are covered, dates are confirmed and spending is within the student's own plan. Avoid making a universal savings target the main judgement of success. Keep at least one useful next action free.

Blackbullion's 2026 survey reports 88% worried about money and 61% undertaking paid work during term time. This supports prioritising usable mixed-income planning and considerate feedback; it does not establish willingness to pay or prove that any particular tone will improve retention. [Blackbullion research release](https://business.blackbullion.com/press_release/nearly-nine-in-ten-uk-students-are-now-worried-about-money-as-financial-anxiety-reshapes-university-life-a-major-new-report-finds/).

Keep coaching intensity selectable. Test a weekly review with opt-in actionable reminders around bills and confirmed funding dates. The Runway daily-push function is dormant by default; this audit does not claim students currently receive daily Runway pushes.

## Suggested delivery order

| Order | Deliverable | Relative effort | Evidence of success |
| --- | --- | --- | --- |
| 1 | Shared bill reservations and funding schedule; correct rent persistence and mixed-income forecast | Largest, cross-cutting | Onboarding, home, Runway, calendar and AI agree on supplied scenarios |
| 2 | Prefilled Runway review; honest incomplete-data state; clear weekly spending figure | Medium after the shared model | Students can explain what is reserved and what they can spend without help |
| 3 | Contextual Split Bills and support entry points; clear free/paid copy | Small to medium | Students discover and complete the relevant action |
| 4 | Graduate overdraft dates, reusable house groups and student-appropriate progress measures | Medium; validate separately | Repeated use solves a demonstrated problem |

Effort labels indicate scope, not delivery commitments. Avoid a broad UI redesign or additional AI personas before the first two deliverables are correct. Bank sync can reduce upkeep, but the manual/import journey must provide dependable value under the current configuration. Do not advertise disabled integrations as available.

There is a quick commercial-copy fix: `PRO_FEATURES` lists Split Bills as a Pro benefit, while `FREE_VS_PRO` and gate copy correctly describe creating and settling splits as free. Align these descriptions. Test student pricing after demonstrating the core outcome; neither the repository nor this audit establishes a suitable price or proves demand for another subscription.

## Verification and next research

Six existing suites passed: loan cadence, forecast card, onboarding preview, Runway, overdraft cost and split maths — **165 tests total**. A separate Node/TypeScript calculation probe reproduced the wage suppression and £30/day Runway example above. No test or production source files were modified for that probe.

Passing unit tests do not validate the connections between setup persistence, query results and displayed figures. Add scenario coverage when implementing the fixes: actual termly funding, monthly SAAS funding, job plus loan, unequal rent instalments, summer funding gaps, a delayed payment, an already-paid reserved bill and failed data refreshes.

Run observed sessions with 8–12 UK students spanning those circumstances, including a commuter, a self-funded/international student and a mature or postgraduate student. This is a proposal, not research performed. Ask each to set up real or realistic figures, explain the available weekly amount, change a funding date and handle a shared bill. Measure time to a correct plan, interpretation errors, week-two return and completed support/split actions. Measure confidence and usefulness directly; app-open frequency alone is not evidence of student benefit.
