# Student onboarding — Claude Design brief

Proposed redesign, 6 September 2026. This is a design handoff, not an implemented flow.

## Direction

Make the first session deliver one useful answer: **“What can I spend each week until my next money arrives?”**

The current step builder contains 13 stages, including two Money Score promotional screens, personalisation, a statement request and post-signup identity setup. Replace that sequence with a welcome, three practical questions, a useful estimate, and account creation. Then land directly on a focused home screen.

**Flow:** Welcome → Money available → Date to reach → Upcoming essentials → Weekly estimate → Save plan → Home.

Defer coaching style, username, goals, statement import, notifications and feature discovery until they are useful. Preserve account eligibility and consent requirements in the save step. The three-question path is a design target, not a claim about completion time.

## Copy everything below into Claude Design

---

Design a complete mobile onboarding experience for **Stash AI**, a personal finance app now focused mainly on students. Create polished, high-fidelity screens and a clickable prototype. We are designing the experience before implementation.

### The experience we want

Help a student understand what they can spend each week after upcoming rent and bills, until their next money arrives. The emotional journey is: “This understands my situation” → “I can answer this” → “That is useful” → “I want to keep it.”

Make it calm, warm, simple and grown-up. Students may have termly funding, monthly support, irregular shifts, savings, or no confirmed income. Do not assume everyone has a maintenance loan, a job, or parents supporting them. Use UK English and £ for the example, but make currency and language editable.

Avoid financial judgement, money scores, guilt, forced enthusiasm, childish university illustrations, graduation caps, leaderboards and promotional carousels. The useful result is the reward.

### Visual direction

Use the app’s newer design tokens:

- Deep navy background #0b1220; card #121b2c; panel #101b2a.
- Emerald #10b981 and light emerald #34d399. Primary buttons use #04140e text on emerald.
- Warm white text #f2f0ea; secondary #8493a8. Ensure readable contrast, especially small text.
- Subtle borders using rgba(148,163,184,0.10). Amber for attention; reserve red for errors.
- Inter for headings and body; JetBrains Mono bold for money.
- 20px card radii, 14px control radii, 52px input/button height, 24px horizontal margins.
- Headings approximately 30–32px, body 16px, hero money 48–56px.

Use generous space, a strong typographic hierarchy, restrained line icons and a small recurring visual: a horizontal timeline from “Today” to the chosen date. Let it develop as the student enters information. No decorative dashboard clutter or heavy glass effects.

Design for a 390×844 iPhone and show that the layout also handles a small screen, large text and the keyboard. Keep the primary action above the safe area. No bottom navigation during onboarding.

### Screen 1 — Welcome

Headline: **“Make your money last.”**

Supporting copy: “See what you can spend each week, after rent and bills.”

Show one beautiful preview card with a simple timeline and a weekly amount. Clearly label it “Example” so it cannot look like a personalised calculation.

Primary button: **“Work out my week”**

Helper: “Three quick questions. No account needed yet.”

Secondary: “Already have an account? Log in”. Put a quiet language/currency control near the top, initially following device settings. Do not make language selection its own screen.

### Screen 2 — Money available · Question 1 of 3

Headline: **“How much do you have today?”**

Supporting copy: “Add the money you want this plan to cover.”

One large, clearly labelled currency input. Example entered value: **£1,200**.

Helper: “Include money you can use now. Leave out savings you want to keep and any unused overdraft.”

Optional “Help me add it up” opens a small sheet for multiple balances; the main screen stays simple. Allow zero and negative balances. Do not ask for account numbers or require bank linking.

Primary: **“Continue”**. Visible back button.

### Screen 3 — Date to reach · Question 2 of 3

Headline: **“How long should it last?”**

Supporting copy: “Choose when your next money arrives, or a date to aim for.”

A large date control is the main interaction. Under it, optional chips provide context: “Student funding”, “Pay from work”, “Family or other support”, “Using savings”. Chips do not open a mandatory income questionnaire.

An **“I’m not sure”** action offers a clearly labelled planning period such as “Plan for the next 4 weeks”. This is a chosen target, never an invented funding date. Let the user change it.

Helper: “For now, we’ll work with the money you already have.”

Primary: **“Continue”**.

For the example prototype, Today is 7 September 2026 and the selected date is 5 October 2026: exactly 28 days. Do not assume national student funding dates. Expected future income is not added to today’s balance.

### Screen 4 — Upcoming essentials · Question 3 of 3

Headline: **“What needs paying before then?”**

Supporting copy: “Include rent, bills and anything you need to set aside before 5 October.”

Show a compact editable list, not a budgeting spreadsheet. Example:

- Rent · 15 September · £600.
- Phone · 20 September · £20.
- Travel pass · 21 September · £60.

“Add a payment” opens a sheet with name, amount and due date. Offer rent, bills and other as shortcuts. Let students enter a termly rent instalment as one dated payment. Only count unpaid payments in the selected period; never subtract rent already paid from the current balance again.

Helper: “Your weekly money will cover anything you don’t add here, such as food.”

Primary: **“Show my weekly estimate”**.

Provide separate choices for **“Nothing due”** and **“I’ll add these later”**. Unknown costs must not silently become confirmed zero costs. If skipped, the result prominently says “Before rent and bills” and offers an edit action.

### Screen 5 — The useful reveal

Headline: **“Here’s your week.”**

Hero card:

**£130 / week**

“Estimated weekly spending money”

“Until 5 October · 4 weeks”

Supporting line: “After the £680 in payments you added.”

Below the hero, a simple breakdown:

- Money today: £1,200.
- Upcoming payments: −£680.
- Left for 4 weeks: £520.

Then: “For food, everyday spending and anything else you haven’t set aside.”

Small, readable qualification: “Based on what you entered. Update your plan when things change.”

Use £130 consistently across the prototype: (£1,200 − £680) ÷ 4 weeks. Do not call it guaranteed safe spending. A “How this is worked out” sheet explains the calculation and lets users edit their answers.

Primary: **“Save my plan”**.

Secondary: **“Edit my answers”**.

Use a quick, gentle reveal of the card and timeline. No fake AI analysis, artificial waiting, blurred score, confetti or paywall. The result is fully visible before signup.

### Screen 6 — Save the plan

Headline: **“Keep your week in view.”**

Supporting copy: “Create an account to save your plan and update it as you go.”

Keep a small £130/week summary card visible for continuity. Offer existing Apple, Google and email signup methods with clear hierarchy. Reveal email fields only when selected.

Keep existing age eligibility and Terms/Privacy consent requirements explicit; do not silently remove them because the earlier nickname/age screen has gone. Show an appropriate eligibility control and a graceful ineligible state. Do not request a university email, course, full profile or username.

Include email confirmation, resend, correction and retry states. Preserve the plan if authentication fails or the user leaves to verify their email. Do not imply the plan is saved until saving succeeds. Existing signed-in users skip signup and save directly.

### Screen 7 — First home screen

Headline: **“Your week, at a glance.”**

Carry the same £130/week card and 5 October date onto home. Show the next payment underneath: “Rent · £600 · 15 September”.

Offer one clear next action: **“Add a spend”**. A quieter “Improve your plan” entry can later reveal statement import, money dates and income details.

This is a proposed focused first-session home state. Keep the existing app navigation; do not invent a new information architecture or populate it with fictional transactions.

No immediate modal tour, notification request, subscription offer, rating prompt or social invitation. Introduce optional features in context after the student starts using the plan. Ask coaching style when they first use Solon, the app’s assistant; ask for a username when they first use social features.

### Required alternate states

Design these alongside the main path:

1. Unknown income date: clearly labelled target period; no promised payday.
2. Skipped bills: “Before rent and bills”; obvious “Add upcoming payments” action; no “after bills” claim.
3. Shortfall: £400 available and £680 due produces **“£280 short of upcoming payments”**, not a negative weekly allowance or celebratory state. Actions: “Review payments” and access to student support. Avoid pretending the app has solved the shortfall.
4. Missing balance: do not invent a number; explain what is needed to calculate one.
5. Signup or save failure: retain answers and provide retry; distinguish account creation from successful plan saving.
6. Keyboard, validation, large text and reduced motion states.

### Interaction principles

Only the three question screens display “1 of 3”, “2 of 3”, “3 of 3”. Welcome, reveal and signup must not pretend to be completed questions. Back navigation preserves inputs. Date and payment sheets have explicit Save/Cancel actions. No automatic progression immediately after selection. All amounts and dates remain editable.

Use short 180–250ms transitions, subtle selection feedback and optional haptics. Honour reduced motion. Use accessible touch targets and text labels as well as colour. Keep the visual treatment implementable with standard React Native views, text, borders and simple animations.

Bank linking is not a prerequisite. Do not promise automatic bank updates, moving money, physically reserving funds, or earning money. “Set aside” in this flow means included in a plan. Statement analysis happens later after authentication, with review before changes are applied.

### Deliverables

Produce one coherent, fully designed direction rather than several partial concepts:

1. A complete flow map with conditional branches.
2. All seven main screens with final copy and consistent example data.
3. A clickable happy path including date/payment sheets and edit/back behaviour.
4. The alternate states above, plus selected/unselected controls.
5. A compact component/style sheet and concise implementation annotations.

Prioritise making the full journey feel cohesive, calm and useful. The student should leave knowing their weekly estimate, what it includes, and how to update it.
