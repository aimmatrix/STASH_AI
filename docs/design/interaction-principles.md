# One clear next step

Stash should make the next step obvious on first opening. This is the product's
Hick's Law rule: reduce the decisions needed to finish the current task.

## Required interaction hierarchy

1. Name the screen's task in plain language. Put its essential information first.
2. Choose one primary action for the current state. Give it the strongest contrast,
   a generous touch target, and a specific label such as **Add expense**, **Save
   expense**, or **Create goal**. A plus icon alone does not explain the outcome.
3. Style alternative actions as neutral rows, outlined controls, or text links.
   Navigation, Cancel, Edit, Share, and Delete must not compete with the main task.
   Repeated cards should use navigation rows instead of repeating filled CTAs.
4. Reveal optional fields and tools on request. Use a specific label such as
   **More goal options**, with a short explanation of what is inside. Avoid an
   unexplained overflow icon or an undifferentiated list of every feature.
5. Show options only when the user's state makes them useful. Do not offer an
   account picker when there is only one account or promote student-only tools
   to users whose circumstances are known to be different.
6. Show the chosen setting even when its alternatives are collapsed. Never hide
   financial consequences, charges, the affected account, required inputs,
   validation errors, or destructive-action explanations to make a form shorter.
7. Keep the user's draft when options are closed and reopened. Disclosures must
   announce their expanded state, exclude collapsed children from accessibility
   navigation, and remain usable with large text and a keyboard.

A screen's primary task can change with its state: setup for a new user, the
everyday task after setup, or recovery when the task is blocked. Read-only detail
and navigation screens do not need a fabricated submit button. A modal has its
own action hierarchy while the underlying screen is inaccessible.

Preserve the dashboard's compact horizontal shortcuts. Two of them take
screenshots, so each is named for its outcome: **Scan transactions** logs rows
from bank-app screenshots (`/scan-expenses`), **Analyse statement** reviews
spending, builds a budget and finds bills (the statement sheet). The how and the
Pro rule live on the screen each opens, which links quietly to the other. Do not replace them with
a long expanded "More money tools" menu: the user prefers the previous compact
layout, which keeps the money overview in view. Use disclosures for optional form
fields where they shorten the task, rather than collecting every destination in
one tall list.

## Expense logging and Pro conversion

Both logging surfaces render one form, `components/ExpenseEntry.tsx` (design:
"Add Expense Redesign", option A, 2026-09-19). The amount is the hero and the
decimal pad is up as soon as the sheet opens, because most logs are one coffee,
not a batch. Two small cards above it, **Scan transactions** and **Scan receipt**,
keep the fast path one tap away without competing with **Save expense**, the
only filled button, at the bottom. The receipt card renders only once a receipt
scan handler exists. Category and Pay from are rows that show the chosen value
and open their choices inline under the row; picking one closes them. Pay from
is hidden while the wallet is the only option. Offline, one amber line explains
the delay, the scan cards go inert with "Scanning needs internet.", and the
button says **Save offline**.

The Pro promotion and expiry banner is a purposeful conversion surface. Keep it
visible near the top of the dashboard for eligible users, including its **Keep
Pro** subscription CTA near expiry and after the offer ends. Preserve subscriber
eligibility, dismissals, and pricing behavior. Do not bury it among optional tools.

## Review questions

- Can a person explain what this screen means and what to do without exploring?
- Is there one obvious primary action in the current state?
- Is any other filled button, promotion, duplicate shortcut, or nudge competing?
- Can a secondary choice be delayed until it is needed, with a discoverable label?
- Are the selected values and consequences clear before saving?
- Can the primary action still be reached with the keyboard and large text?
- Do empty, offline, loading, error, and expanded states preserve that hierarchy?

Use `components/ui/Disclosure.tsx` for optional sections. Keep draft values in the
parent. Use its controlled state when a persistent sheet must reset disclosure
visibility between openings.

## Initial implementation and remaining review

The initial pass preserves compact dashboard shortcuts, labels its
expense action, removes the duplicate inline action for weekly-plan users,
puts the amount first with scan cards above it and inline category choices, and groups goal appearance, priority, and sharing.

This is a rule for the entire app, not a claim that every existing screen has
been migrated. The next screen reviews should cover dashboard widget CTAs and
setup nudges, Profile and its settings groups, goal detail actions, chat and
friends entry points, bank connection, and purchase flows. Preserve user-selected
dashboard layouts and financial behavior while changing their presentation.
