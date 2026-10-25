# Build spec — finish the 14-day free Pro + onboarding vNext journey (25 Oct 2026)

Owner request (25 Oct): fully build the 14-day plan, finish the onboarding, beautify it with the design skill,
and have the whole journey working end to end, so Stash can compete with and beat its competitors.

Inputs (read the parts you need, not everything):
- Gap audit: `docs/implementation/stash-experience/GAP-AUDIT-2026-10-25.md` (O-Gxx = onboarding/seam, P-Gxx = pilot)
- Research: `docs/strategy/2026-10-25-visual-design-benchmark.md` (pixel-level beautify spec, the source for
  every visual value below), `docs/strategy/2026-10-25-no-card-trial-mechanics.md`,
  `docs/strategy/2026-10-25-uk-onboarding-teardown.md`
- Design bar: `docs/design/PRINCIPLES.md`, `docs/design/interaction-principles.md`
- Owner decisions: `DECISIONS.md` D15–D17 (14 days, auto-start, no price until the last 3 days, strict lock after)

## Owner decisions that stay as they are

- 14 days, automatic start on the first Home visit, one notice with one "Let's go", no "Not now".
- No price until the last 3 days (ending_soon = 72 h). A "See the price now" route exists for early buyers.
- After expiry, new records, scans and AI need Pro; view, edit, delete, export, billing and account deletion stay free.
  (Research suggests a small free weekly manual allowance and a one-time 7-day extension. Those are owner options in
  the final report, NOT built here.)
- Nothing is pushed, deployed, migrated in production or published. Flags stay server-gated.

## New decisions taken in this build (record as D18–D23 in DECISIONS.md)

- **D18 — vNext is the default onboarding on this branch.** `featureFlags.onboardingVNext` defaults to true and is
  wired to `STASH_ONBOARDING_VNEXT` in `app.config.js` (`!== '0'`, so `STASH_ONBOARDING_VNEXT=0` rolls back at build
  time). Swipe and Questions stay in the code for one release; resumed drafts keep their recorded flow; the
  `__DEV__` Dev-flow picker stays. A test pins the default.
- **D19 — Welcome shows a labelled example number** ("An example", £33.28 a day, "until your next payday") instead of
  the unlabelled forming bar. This changes the approved canvas because the bar read as a loading indicator (O-G19).
- **D20 — The start notice asks for notification permission.** It shows a dated three-step timeline and one line
  "We'll remind you on {date}". Tapping "Let's go" asks the OS for permission when it is still undetermined, then
  schedules the reminders. If permission is denied, the notice never claims a reminder will be sent and the amber Home
  banner is the fallback (O-G03, P-G17).
- **D21 — Pre-sign-up promise uses the device region.** Before sign-up RevenueCat is not configured, so the Save and
  Welcome "14 days free" lines ask `access_offer_open` with a region hint from `expo-localization` (GB → storefront
  GBR, currency GBP). This only decides whether the promise line shows. The grant itself is still decided per account
  at Home from the store currency (O-G02, P-G03).
- **D22 — The recap opens with the price, 72 h before the end** (`ACCESS_RECAP_LEAD_MS` 24 h → 72 h), so the
  person's own results sit next to the first price they see.
- **D23 — Codes take precedence on the Save screen.** When a code is typed, the 14-day line hides (a creator or
  referral Pro window already excludes the account from the pilot server-side) (O-G08).

## Shared foundation (Wave 0, builder F)

All new UI reuses these; nothing else may hard-code the same values.

1. `constants/designTokens.ts`: add `surface.flow = '#0D1923'` (the value VFrame hard-codes) and
   `surface.flowCard = '#13222F'`. Keep every existing token unchanged.
2. `components/onboarding/plan/ui/PlanAmount.tsx`: one hero-number component. Whole part in `moneyFont`, pence and
   decimal point at about 55 % size on the same baseline, optional unit text. Presets `hero` (64/70 + 36/44, unit
   20/26), `large` (44/50 + 26/32), `medium` (28/34 + 17/22). `maxFontSizeMultiplier` 1.6. Zero-decimal currencies
   render the whole part only. One accessible element whose label is the full formatted amount (reuse the existing
   money formatter). RTL safe (digits stay LTR). Unit test.
3. `components/onboarding/plan/ui/motion.ts`: `EASE = Easing.bezier(0.2, 0.8, 0.2, 1)`, `RISE_MS 240`,
   `STAGGER_MS 60`, `SETTLE_MS 320`, `BAR_MS 220`, `DRAW_MS 420`, `POP` spring `{ damping 14, stiffness 240, mass 0.7 }`,
   press in 80 / out 160. Reuse in Rise if that is a no-op refactor.
4. `components/ui/DrawnCheck.tsx`: a check drawn with `react-native-svg` (strokeDashoffset 1 → 0 over `DRAW_MS`,
   ring scales 0.9 → 1 with `POP`), sizes 20 / 72, static final state under Reduce Motion (use the existing
   `useReducedMotion`). Unit test for the static path.
5. `lib/haptics.ts` (or extend the existing helper if one exists): `hapticSuccess`, `hapticSelection`,
   `hapticWarning`, each `.catch(() => {})`. Fewer than ten call sites in the whole journey.

## Wave 1 — builder P (pilot), files it owns

`lib/access/*`, `context/AccessContext.tsx`, `context/accessValue.ts`, `hooks/useAccessOffer.ts`,
`hooks/useSignupAccessDays.ts`, `hooks/useScanAccess.ts`, `app/access/*`, `components/access/*`,
`app/scan-expenses.tsx`, `app/(tabs)/profile.tsx`, `components/pro/ProWelcomeHost.tsx`, `components/AddCashModal.tsx`,
goal-contribution write paths, `lib/userFacingError*` (or wherever `normalizeUserFacingError` lives),
`constants/i18n/accessPilotStrings.ts`, access tests. **Does not touch `app/(tabs)/index.tsx`.**

P1. **Pre-sign-up hint (D21).** `loadStorefrontHint` (or a sibling used only by `useSignupAccessDays` and the new
    Welcome line) falls back to the device region when RevenueCat is unconfigured. Real-hook test with Purchases
    unconfigured.
P2. **Reliable auto-start (P-G04, O-G06).** In `AccessProvider.refresh`, an empty hint, `storefront_unknown`,
    `profile_pending` or an error is *pending*, not `not_in_pilot`: retry with bounded backoff (3 s, 10 s, 30 s) and
    on reconnect; reuse the last good hint; never cache `storefront_unknown`. Expose `access.refresh()` for Home and a
    `startPending` / `autoStartArmed` signal Home can use to hide the green start banner (H wires it).
P3. **Start notice (O-G07, D20; visual spec "14-day start notice" in the design benchmark).** 8 s deadline on
    prepare/start with the failed view as the outcome. Starting state: 72 px ring with rotating arc and "Starting
    your free Pro". Started state: DrawnCheck 72 + success haptic once; heading "{days} days of Stash Pro, free";
    lead "Every Pro feature is yours. No card, nothing to pay."; a date card (surface.flowCard) with "Stash Pro until"
    and the date; a three-row dated timeline: *Today — every Pro feature is on* / *{end − 3 d} — we remind you and
    show the price* / *{end} — Pro ends. Nothing is charged. Your records stay.*; the three included rows; one line
    "We'll remind you on {end − 3 d}" (only when permission is granted or undetermined; otherwise "We'll show a
    banner on Home on {date}"); one PlanButton "Let's go" that requests permission if undetermined and schedules
    reminders. Remove the close X on the started view (swipe-down still dismisses), remove the fair-use line (moves
    to the membership screen under Details), remove the boxed "When it ends" panel. Ineligible view: "Try again" for
    `storefront_unknown`, `enrollment_closed`, `full` (P-G07). Days come from the grant (3–30 days config); hide the
    middle step when the grant is 3 days or shorter.
P4. **Home "Pro until" line.** "Free Pro until {date} · {n} days left" ("Last day" on the final day), a 20 px
    progress ring instead of the dot, chevron only (delete the "Details" word). Fallback green start card only when
    the automatic start failed; 48 px / radius 14 CTA.
P5. **Ending-soon banner (D16, D22).** Title "Your free Pro ends {date}"; one personal line from the recap facts
    ("You've logged 23 expenses and set up 4 bills.", fallback "Your plan and bills are set up."); price block with
    PlanAmount medium and **both prices at equal weight** ("£3.99 first month, then £6.99 a month. Cancel any time in
    your store settings."); never a blank price ("Nothing is charged unless you choose to subscribe." when terms are
    unavailable); "Keep Pro" outlined until the last 24 h, then filled amber; "See my recap" as a text link.
    `ACCESS_RECAP_LEAD_MS` → 72 h.
P6. **Membership / expiry screen (`app/access/index.tsx`).** Compliance first: functional Terms of Use and Privacy
    links (`LEGAL_URLS`), terms line above the button with both prices at equal weight, neutral button label ("Keep
    Pro" / "Subscribe"), "Manage billing" only when a store subscription exists (P-G10). Expired state per the design
    benchmark: state heading, "No payment was taken. Your records are still here.", up to three "What you built" stat
    tiles from the recap counts, one card with *Always free* (see, export, account and billing) and *Needs Stash Pro*
    (add expenses and scans, Atlas and Solon, new plans, bills and goals), one green PlanButton, quiet 48 px rows below.
    Fair-use text lives under a "Details" disclosure here.
P7. **Reminders (D20, P-G17).** Re-run `scheduleAccessReminders` when notification permission changes (and after the
    notice's permission request). Copy with dates: end − 3 d "Your free Stash Pro ends {weekday}" / "Your records stay
    either way. See what it costs." (no amount on the lock screen); end − 24 h "Last day of free Stash Pro" / "Ends
    tomorrow. Your records stay free to view and export."; end "Your free Stash Pro has ended" / "Nothing was charged.
    Your records are still here." Each deep-links to `/access`. Add an optional day-7 "Your first week" notification
    deep-linking to the recap only if it fits cleanly (recap open from day 7 in a "first week" mode); otherwise skip and
    say so.
P8. **Post-expiry honesty (P-G05, P-G09).** `useScanAccess` is pilot-aware: expired / not-started members under
    enforcement get `canScan=false`, no free-scan count, no label; during an active grant no free-scan count either.
    Gate the scan screen with `requireAccess('premium')` before the picker. Suppress the scan-gift announcement for any
    pilot member. Map PostgREST `PT402` / `access_required` in the shared user-facing error mapper and route it to the
    access handler; add `requireAccess('coreWrite')` before AddCashModal and goal contributions open.
P9. **Profile (P-G10).** During active / ending_soon replace the Pro card with "Free Pro until {date}" → `/access`;
    an always-free "Export my records" row.
P10. **Small fixes.** Widget freeze respects `enforcementEnabled` (P-G11); starts-paused answers skip the auto-open
    (P-G15); Pro Welcome backfill skipped during active / ending_soon (P-G16); scan admission only within 24 h of the end
    (P-G18); the server hint copy "Start your free week…" in `20261023120100_seven_day_access_enforcement.sql` reads
    "Subscribe to Stash Pro to add new records." (local migration file only; nothing applied); expired CTA "Add new
    things with Pro" instead of "Subscribe to keep using Stash".
P11. **R7 (P-G12).** `noteMeaningfulAction` for `scan_saved` (after scanned rows are saved), `bill_reviewed`
     (obligation confirm / mark paid), `plan_updated` (plan persistence on update), `action_approved` (Atlas approval
     if the hook point exists). `first_value_reached` also fires on the first saved expense or scan after a vNext plan.
P12. **Hide the referral trial modal while a pilot phase is active** (O-G08), if that modal exists.

## Wave 1 — builder O (onboarding), files it owns

`components/onboarding/plan/**` (except the Wave 0 files, which it may use but not restyle), `lib/plan/**` except
`firstUse*`, `lib/featureFlags.ts`, `app.config.js` (flag wiring only), `app/(auth)/onboarding.tsx`,
`constants/i18n/onboardingVNextStrings.ts`, onboarding tests. **Does not touch `app/(tabs)/index.tsx`,
`components/plan/FirstMoneyActionCard.tsx` or `lib/plan/firstUse*`.**

O1. **D18** default + env wiring + default-pin test + Android `BackHandler` in `PlanOnboardingFlow` that runs the same
    step-back as the header (Welcome exits normally) (O-G04, O-G09).
O2. **One surface family.** VFrame and the Save screen root use `surface.flow`; cards `surface.flowCard` with a
    hairline border and a top-edge light; colour ledger from the design benchmark (green fills only the primary
    button, the selected day and the positive bar segment; green text only for tappable text and success; amber means
    bills / estimates / ending-soon).
O3. **Welcome (D19).** Example block with caption "An example", PlanAmount hero £33.28 "a day", "until your next
    payday"; under the button the tick line becomes "No bank connection needed" and, only when
    `access_offer_open` (D21 region hint) says open, a second tick "No card. 14 days of Pro free." (days from the
    server). No price.
O4. **Money.** Helper "A rough number is fine. Leave out any overdraft." (one line); visible 2 px underline
    (idle `#66748c`, focus accent, error danger); placeholder `text.muted`; amount 56/62; thousands separators on blur;
    selection haptic on currency pick.
O5. **Date.** Selected day pop (POP spring) + selection haptic (pop skipped under Reduce Motion); two-tone pinned
    summary ("Fri 6 Nov" 600 primary + " · in 12 days" 400 secondary).
O6. **Bills (O-G15, O-G11).** "See my plan" always live (no bills → the "before bills" plan, which is today's "I'll add
    bills later"; delete that duplicate link); fold "Nothing due before {date}" into the list as a choice row; one row
    anatomy (36 px icon tile, name + quiet subtitle "Due 6 Nov" / "Date not set", amount right-aligned in moneyFont,
    "Add" on empty kinds); delete "Entered by you"; "Set aside for bills" total row; "Find my bills from a screenshot"
    as a fifth row in the card with a chevron, not a loose link; estimate note says "typical UK cost" unless the draft
    says student. Undated typed bills are no longer called "estimated": Reveal says "Counts Rent once, before {date}
    (no date set)" and "Includes estimated amounts: Bills" only for typical-amount estimates.
O7. **Your plan.** Centred hero cluster; neutral eyebrow (15/22, 500, text.secondary); PlanAmount hero; two-tone
    until-line; one supporting sentence in the person's terms ("About £33 a day for 12 days, with £734 set aside for
    bills."); bar 12–14 px with legend; the amount settles 320 ms (no count-up), bar segments 220 ms staggered, whole
    reveal ≤ 420 ms, once per draft session; success haptic only for a positive plan.
O8. **Save (O-G12, O-G13, O-G14, D23).** Background `surface.flow`; summary card with PlanAmount large; title "Keep
    your plan."; delete the repeated sub-line; when open, one perk panel (Sparkles in an accent wash, 15/22 600)
    "14 days of Stash Pro, free. No card needed." with one quiet line under it "After that, everything you added stays
    yours to see and export."; providers (Apple, Google, email) with all three visible on an iPhone SE; "Have a code?"
    as a quiet text link under the providers that reveals the existing field; typing a code hides the perk (D23); "Log
    in" a 44 pt Pressable; under-13 copy correct for vNext; success haptic once on save. When an existing finished
    account signs in on Save, record a one-shot marker so Home can say "You already have a Stash account, so we kept
    your existing plan." (H renders it).
O9. **Measurement.** `time_to_plan_seconds` (Welcome viewed → Plan viewed) on the plan-viewed event, and catalogue rows
    for the vNext properties (`outcome`, `plan_result`, `bills_state`, `has_reserve`, `extra`, `flow_version`), keeping
    `analyticsCatalogue.test.ts` green (update its pinned lists deliberately).
O10. **Legibility.** Lead text gets `maxFontSizeMultiplier`; minimum text 12/16 in these flows; Arabic mirrors where
     the stage header already does; every new string in all eight languages (first-pass translations, flagged for
     native review).

## Wave 2 — builder H (Home integration), after P and O

Owns `app/(tabs)/index.tsx`, `components/plan/FirstMoneyActionCard.tsx`, `components/plan/ReminderChoiceSheet.tsx`,
`hooks/useFirstUse.ts`, `lib/plan/firstUse*`, `components/plan/PlanHomeSection.tsx`, `components/plan/PlanProCard.tsx`.

H1. **Arrival sequencing (O-G05, P-G06, P-G07).** Hide the green start banner while the automatic start is armed,
    pending or showing; open `/access/start` only when Home is focused and the app is active; stamp
    `access:offer-autoshown` only after the notice reaches a terminal state; include `eligible` in the once-per-session
    retry; re-read access once on the first Home arrival after onboarding (P2's `refresh`). Integration test: Home with
    first-use eligible and phase eligible → exactly one filled button, the notice opens once, gift popup and pre-prompt
    stay held.
H2. **No transient upsell (P-G14).** Hold `PlanHomeSection` / `PlanProCard` while `access.phase === 'loading'` and the
    pilot is enabled.
H3. **First-use card (O-G16; design benchmark "Home first-use card").** Title "Keep your number true" with the detail
    "Add today's spending: screenshot your bank app's list, or type it in." (or tighter, one line); quiet links lose
    underlines; free-scan label hidden while the pilot is active (P8 makes `useScanAccess` return no count); "Plan
    saved." with DrawnCheck 20 + one success haptic the first time.
H4. **Day-1 aha.** After the first saved scan or expense, the card's done state shows the daily number before and
    after ("£33.28 → £30.10 a day · 3 expenses saved") and the hero pulses once on return to Home (Reduce Motion: no
    pulse).
H5. **Return trigger.** If the first-use card is dismissed or 24 h pass with no first action, the next single card is
    the morning-number reminder ("Tell me my number each morning", time visible, Set reminder / Not now). One card at a
    time.
H6. **Existing-account line** from O8's marker, shown once on Home.

## Definition of done for every builder

- `npx tsc --noEmit` clean; lint the changed files with `git diff --name-only | grep -E '\.(ts|tsx)$' | tr '\n' '\0' |
  xargs -0 npx eslint` (macOS bash has no mapfile; never pipe a gate through `tail` and read its exit code); targeted
  jest for every suite you touched plus `npx jest __tests__/access* __tests__/onboarding* __tests__/plan*`
  (pre-existing failure: `storeBilledI18n`).
- `git diff package.json package-lock.json` is empty (no dependency changes, ever).
- No `<Modal transparent>` for anything auto-presented (use `components/ScreenOverlay.tsx`); no shadow / scale /
  focus styling on any ancestor of a TextInput; no `flex: 1` on a ScrollView contentContainer; no template-literal
  strings passed to translation; never label a confirm button "Done"; day counts via `utils/calendarDays.ts`.
- Every user-visible string goes through `translateUiString` and exists in all eight languages.
- No commits, pushes, deploys or production calls. Leave the work uncommitted; the orchestrator reviews and commits.
