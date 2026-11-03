# STASH: turn first use into repeat value and paid membership

Prepared 2 November 2026. Operating plan: 2–30 November, with mature retention and renewal checks in December. Owner: Ammad. Status: proposed work, not implemented or released.

**Recommendation: focus STASH on one promise — “Know what you can spend until your next money arrives.” Make a bank screenshot the easiest way to start, a useful money check the reason to return, and continued convenience the reason to pay.** Run small, targeted acquisition tests alongside this work; increase spend only after people repeat the useful action.

This plan uses the [2 November behaviour report](../audits/user-behaviour-2026-11-02/REPORT.md) and its five supporting slices. It updates priorities from the [10 October founder plan](2026-10-10-founder-growth-plan.md). It does not re-query production, confirm current store prices, change access policy, send messages, or authorise a release. External references were checked on 2 November.

**What the evidence supports**

| Reported observation | Product or business implication |
| --- | --- |
| No real sign-ups since 21 October; analytics-observed installers fell from 13 to 5 to 7 to 3 across the four weeks starting 5 October | Diagnose store traffic and conversion immediately. Product improvements also need a small supply of new prospects to test them. These analytics events are not store download totals. |
| Older onboarding: 9/41 completed; roughly four minutes for typical finishers. Only two real people tried the new flow | Observe the current flow before rewriting it. Remove demonstrated obstacles; do not declare the new onboarding a failure. |
| 25/268 accounts ever saved a real expense; zero deliberate saves in seven days; 18/61 logging journeys abandoned, 13 at the form | Reduce the work between opening STASH and getting an accurate, useful result. Preserve drafts and offer scanning prominently. |
| Scan/import users show encouraging repeat use, but samples are around five people and activity is concentrated in a few accounts | Test the screenshot route with new people. This is a hypothesis, not proof that scanning causes retention. |
| Reported pooled exact-day retention: D1 32%, D7 7%, D14 2.5% | First-week value needs attention before broad acquisition spending. Rebuild a consistent baseline before judging improvement. |
| 17 paywall viewers in 30 days; zero new payers in database proxies; no purchase-attempt/failure funnel | We cannot yet distinguish lack of desire from purchase friction. Reconcile RevenueCat and instrument the entire purchase journey. |
| Zero pilot members; eligible users on embedded bundles never saw the notice; many actives use older builds | Verify which experience users actually receive. A release being published does not mean a person has seen it. |
| Zero Android push tokens; 0/21 lifecycle push/email touches followed by a recorded open within 24 hours | Repair Android delivery in a native release and improve the reason to return before increasing reminders. |

Evidence discipline: use the final report's corrected zero-sign-up conclusion; supporting slices still count a business demo as a real sign-up. The slices use different filters, windows and expense definitions, and report conflicting scan volumes and onboarding funnels. Do not combine them into one conversion funnel. Reconcile genuine anonymous visitors, registered accounts, explicit internal/test flags, and uncertain traffic separately; geography alone is not a reliable test-user filter. “Bank-linked” in this audit means manual connections, with no bank-feed expense rows. The cause of the late-October decline is unknown. No Sentry events from recent builds is a monitoring gap, not proof of reliability.

**1. First 72 hours: make the customer experience and baseline trustworthy**

Owner: Ammad for store/billing evidence and customer research; engineering for reproduction and instrumentation. Suggested effort: two to three focused working days, extending if a material defect is found.

1. Export App Store Connect and Play Console impressions, page visitors, first-time downloads and available source/territory splits for 13 October–2 November. Compare store downloads, genuine first opens and sign-ups separately. If impressions fell, work on distribution; if page-to-download conversion fell, inspect positioning/store availability; if downloads held but first opens or sign-ups fell, reproduce install/onboarding and check telemetry.
2. Verify RevenueCat production subscribers, purchases, trials, promotional grants and expiries against app access. Investigate the reported paid-renewal/non-Pro mismatch first. Count actual paid subscriptions separately from complimentary access. RevenueCat's [overview definitions](https://www.revenuecat.com/docs/dashboard-and-metrics/overview) distinguish active trials and paid subscriptions.
3. Reproduce fresh install, first launch after update, returning incomplete onboarding, and expired-access arrival on supported release devices. Confirm build/runtime, embedded versus OTA bundle, access state and notice visibility. Prove one monitoring test event arrives from each supported platform. Inspect the actual served release before implementing an old finding.
4. Record a minimal funnel: first open → onboarding step → first confirmed money action → useful result shown → later useful return → offer shown → purchase started → success/cancel/failure → entitlement granted. Join scan start/review/save using a journey ID. Log offering, eligibility, build and release exposure, without screenshots, bank details or chat contents in analytics.
5. Arrange five observed sessions first: two new prospects, two people who left early, and one repeat user if available. Ask them to complete one money task without coaching. Ask former users what happened before suggesting an explanation. Outreach is proposed, not sent by this plan.

Acceptance: a controlled journey is traceable end to end; a paying test account receives access; returning users recover their progress; we can name the actual experience shown. Produce one corrected baseline with explicit denominators and exclusions.

**2. First product priority: a useful result with less work**

Suggested effort: three to five engineering days after current-release inspection. Reuse the scanner, expense form, balance check-in, plan and calculation logic already present.

For a new person, the welcome screen should show the outcome and one primary action: **“Scan a bank screenshot.”** Offer a short synthetic example, explain what is extracted and let the person choose a screenshot. Keep “Enter manually” as a quieter alternative, including offline use under the applicable access policy. Explain any quota or access restriction before file selection. Do not imply a live bank connection is required or available.

The journey is: choose screenshot → review extracted spending → confirm/save → see what it changes. The review must keep currency, amounts, affected account and duplicate warnings visible. Preserve the image-processing result and draft through accidental closing or interruption; never duplicate a write on retry.

A transaction screenshot does not establish a current balance, all bills or the next payday. Request missing essential inputs when needed, offer an explicitly chosen planning period for irregular income, and label incomplete estimates honestly. A person should understand the period, reserved bills and data freshness before relying on the spending number. Do not invent savings or claim a partial screenshot covers all spending.

Home should adapt to the person's state:

| State | Main information | One dominant action |
| --- | --- | --- |
| No useful data | What a screenshot will help them do | Scan a bank screenshot |
| Saved spending, essential plan input missing | The exact missing balance, date or bill detail | Complete my plan |
| Data ready | Spendable estimate, period, reserved essentials and last update | Update my spending, or the state-specific money task |
| Stale or interrupted | What needs updating or the recoverable draft | Update balance / Resume review |

Keep the compact horizontal shortcuts and the eligible Pro/expiry offer near the top. Give the money task the strongest emphasis; the Pro banner remains visible with a quieter “Keep Pro” action and exact terms. Do not stack a gift modal, notification prompt, feature tour and purchase offer over the first result.

Acceptance: at least four of five observed participants finish the selected first-value task without coaching and explain the result correctly. Aim for under two minutes for the normal screenshot path; record actual times, including permission and review. Treat five sessions as usability evidence only. Check empty, loading, error, offline, expanded, large-text, screen-reader, keyboard and RTL states. The Pro-banner/money-action hierarchy remains an explicit design-review item until observed.

**3. Build a reason to return during the first week**

The habit to test is **update money → understand what changed → make one decision**. Daily manual logging is not the goal. A confirmed balance update or a useful weekly plan review may deliver value without itemising every purchase.

| Moment | Useful experience | Measure |
| --- | --- | --- |
| First session | Reviewed spending plus an understandable plan/estimate | First value reached; time and assistance required |
| Next relevant day | Resume a draft, scan recent spending, or update a stale balance | Deliberate action on a second local-calendar day |
| Around day 3 | Answer a concrete question: “Can I afford this?” or “What changed?” | Question resolved and result used; not chat length |
| Around day 7 | Short recap of known spending, upcoming commitments and one optional adjustment | Recap viewed, deliberate action taken, next-week return |
| Later weeks | Repeat the same check when spending or income changes | Returning weekly value users and week-four return |

Use the existing recap and check-in features. With insufficient data, ask for one useful update instead of manufacturing a finding. Show progress only from actual confirmed actions, not seeded budgets, automatic subscription rows or generated prompts.

Improve Solon within this loop: ask for a missing purchase price inline, retain context, offer one relevant data update, and ground money answers in the same calculation as Home. If evidence is insufficient, say what is missing; a range is appropriate only when its assumptions support one. Fix wrong card types and location dead ends. A single-message conversation can be successful, so measure usefulness rather than treating every short chat as failure.

Ask for notification permission after a demonstrated win and for a named benefit. Start with one chosen check-in time and at most two non-transactional reminders in seven days across push/email, with local quiet hours, suppression after completion and easy opt-out. This is a proposed conservative cap. Pause generic win-back experiments until the destination improves; preserve necessary service and billing notices. Repair Android FCM and verify delivery, tap routing and suppression on a release device before relying on Android reminders.

For reactivation, start with a small group after improvements are reachable: recent incomplete starters get resume guidance; old-build users get an accurate update route; repeat users get a useful review. Do not send another broad “free is ending” campaign as a substitute for value. The previous email's open/click data cannot establish either backlash or success.

**4. Get more of the right people to try STASH**

Owner: Ammad. Allocate two founder half-days per week alongside engineering. Begin interviews and content preparation immediately; send traffic to the improved journey after it passes usability checks.

Use UK adults managing student money, allowances or irregular income as the first focused campaign because the reported access pilot is UK/GBP-specific. Run a smaller, separately labelled Nigerian discovery cohort because Nigeria already supplies substantial traffic. Preserve local-currency support and explain actual eligibility; do not discard non-UK users or assume Nigerian users cannot pay. This is prioritisation for a small test, not a proven market winner.

Produce two short demonstrations per week using synthetic financial data:

- “Bank screenshot → spending reviewed → see what is left.”
- “Will my money last until my next allowance/payday?”
- “Can I afford this purchase without using money reserved for bills?”

Each demonstration ends with one store/download action. Align the landing-page headline and first three store screenshots with that same journey. Show real supported behaviour; avoid automatic-bank-sync claims. Use a small number of permission-based community placements and one creator trial at a time, rather than broad untargeted reach. Request reviews after repeated value, without incentives tied to ratings. Defer a new referral-reward system; first test whether happy users voluntarily share the result or recommendation.

Give each placement a campaign link and record market, message, dates, cash and founder hours. Apple supports [campaign links](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links), but individual metrics require a minimum of five in the selected date range; missing campaign data is not zero performance. Keep an optional, one-tap source question and an honest “unknown” category. Do not assume a URL tag survives installation or identifies each purchaser.

Aim for 30 genuine new onboarding starters across the first focused campaign as an initial learning sample, with a separately reported comparison cohort if feasible. That is a recruitment goal, not a forecast or an A/B significance threshold. At current traffic, multivariate store/onboarding/pricing experiments would fragment the sample. Keep one stable experience and log any necessary revisions.

Keep initial recruitment organic. If paid testing is later approved, propose a single £100 capped learning test within the older plan's budget envelope, subject to confirming the current budget. Release it only after first-value usability and repeated use have been demonstrated. Judge channels on first value, later useful return and eventually paid renewals—not video views or cheap downloads alone. No advertising purchase is authorised here.

**5. Earn subscriptions after demonstrating recurring value**

The immediate commercial question is: **will people pay to keep a money workflow they already use?** A more aggressive paywall cannot answer that if users have not experienced the workflow or cannot complete a purchase.

Keep one stable verified offering initially. The audit reports a 14-day access pilot; the older strategy proposed seven days. Use the actual approved live policy as the starting point and reconcile the discrepancy before changing copy. Do not change price, duration and onboarding simultaneously. If the student package is intended and eligible, diagnose why it was absent; do not add another tier solely because an event reports it missing.

For pilot delivery, eligibility checks can be server-authoritative, but server enrollment alone cannot make an old client display terms. Start an access clock only through a compatible, visible start flow with a persisted expiry, according to the approved policy. Prefer a correctly configured store build for reliable first-launch exposure over forcing a reload while someone is entering data. Do not silently start clocks for dormant users to fill the pilot table.

Recommend a staged, observed pilot before expanding hard-expiry enforcement. This is a proposal to review the rollout, not an access-policy change made by this document. Verify the whole start → use → expiry → subscribe/restore path and preserve promised access, records and account-management routes. Never retrospectively shorten an already granted period.

Present the offer after a first useful result and again at a relevant repeat-value or expiry moment. Describe benefits the user actually experienced: easier spending capture, a current plan and useful money answers. During access, demonstrate repeat usefulness rather than gating the first success. Show the local store price, billing interval, introductory eligibility, next charge and renewal terms; make clear whether access is a no-card grant or an auto-renewing store trial. Preserve restore/manage paths and existing subscriber rights. Do not substitute historical £3.99/£6.99 figures for current store terms.

Before 13–14 November, verify the three reported promotional expiries, including the two active users, and prepare accurate individual notices and an accessible purchase route. Complimentary access is not paid membership. For inactive paying users, surface honest product value and straightforward subscription management; do not rely on forgotten renewals.

Acceptance: purchase, cancellation, failure/retry, restore, renewal and expiry work on supported test paths, and entitlement agrees with store/RevenueCat evidence. Measure access-start → first value → repeat value → paid conversion, then first paid renewal. Three new verified paying users would be a useful early milestone, not proof of product-market fit. Users acquired late in November will need December or later observation for retention and renewal.

**6. Delivery order and decision points**

Dates are planning windows, not permission to bypass unfinished dependencies. Keep one main engineering work package active at a time; founder research/distribution can run alongside it.

| Window | Main work | Exit evidence |
| --- | --- | --- |
| 2–4 Nov | Store/billing baseline, current-release reproduction, five session recruitment, minimal instrumentation | Trustworthy funnel and ranked observed blockers; paid-access mismatch resolved if confirmed |
| 5–8 Nov | Scan-to-result and returning-user recovery; remove proven onboarding obstacles | Four of five usability tasks succeed; drafts and money writes correct; candidate passes release checks |
| 9–15 Nov | Controlled release exposure, first-week loop, small campaign, verified promo expiry handling | Users actually receive the improvement; first repeat actions observed; purchase path verified |
| 16–22 Nov | Second small acquisition batch, Solon/task refinements; Android native delivery when ready | Cohort-specific first-week readout and reliable reminder delivery; no unmeasured broad push campaign |
| 23–30 Nov | Review channels, paid conversion, unresolved friction and rollout policy | Continue one promising path, fix the dominant obstacle, or revise the promise based on evidence |
| December | Mature week-four cohorts and eligible first renewals | Decide whether retention and contribution justify larger acquisition spending |

All app implementation must start from a freshly verified intended base. This shared checkout was dirty and 904 commits behind cached origin/main when inspected; it is not a safe deployment baseline. Re-check actual shipped behaviour first. Follow the repository OTA runbook for authorised releases; Android FCM needs a native build. No implementation, publishing or customer outreach occurred as part of this plan.

**7. Weekly scorecard and rules for deciding what to do next**

Primary measure: **returning weekly value users**—real accounts that perform a deliberate, persisted money action this week and did so in an earlier week. Include confirmed balance updates, reviewed expense saves and deliberate plan changes; exclude setup-generated data, automatic rows and passive opens. Also track people consulting an existing plan, so useful read-only use is visible rather than misclassified as failure.

| Measure | Baseline / initial decision rule |
| --- | --- |
| Store downloads and genuine first opens, by market/source | Store baseline missing; do not equate the latest three analytics installers with all downloads |
| First-value conversion within seven days of first open | New consistent baseline required; preserve anonymous pre-sign-up users in denominator |
| Onboarding completion | Historical 9/41 for older flows; assess new flow separately; target at least 40% over the next 30 genuine starters as a directional checkpoint |
| First-week repeated value | Actions on at least two local-calendar days in days 0–6; proposed target at least 20% after 50 fully observed new accounts, preferably across two batches |
| Exact-day D7 and week-four return | Reported D7 roughly 7%; rebaseline with demo exclusion. Separately target 15% week-four value return in days 22–28 after 50 mature accounts |
| Scan/form completion | Journeys and distinct people separately; initial usability goal four of five unassisted successes, not a population conversion estimate |
| Paid acquisition economics | Cash and founder time per first-value and repeat-value user; then paid customer; no reliable lifetime value yet |
| Subscription outcomes | Verified new paid customers, mature access-to-paid conversion, eligible paid renewals, refunds, net proceeds and variable cost |
| Trust and reach | Wrong/duplicate money writes, purchase/access failures, actual release exposure and monitored crashes |

These thresholds are proposed operating choices, not benchmarks or promised lifts. Always show counts, cohort dates, market, platform, flow/release exposure and maturity. Exact-day D7, any return in week one and repeat money actions are different measures. Do not pool them. If traffic is too small by 30 November, report insufficient evidence and continue targeted recruitment; do not call the experiment a loss or a win.

If more people download but few reach value, fix the first session. If first value rises but repeated use stays weak, investigate whether the result matters and stays accurate. If repeat users do not attempt purchase, interview around price/value and timing; if they attempt but fail, fix checkout/access. If people pay and then stop, improve ongoing usefulness before scaling. Grow paid acquisition only when repeat use and actual contribution support it; use the earlier plan's proposed three-month contribution-payback limit as a cash control, not an assumed LTV model.

Defer new social features, expanded pet mechanics, voice personas, a broad redesign, extra subscription tiers and new business-product scope for this consumer plan. Keep useful existing features accessible; low reach alone does not justify deleting user data or a feature. The next concrete work package is the baseline/reproduction check followed by the smallest verified scan-to-result improvement.
