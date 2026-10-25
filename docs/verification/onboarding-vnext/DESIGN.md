# Onboarding vNext — DESIGN

Candidate flow: **Welcome → Money → Date → Bills → Your plan → Save → Home → first useful action.**
Selected only in development/test (see DECISIONS D1). Existing swipe v3, Questions and legacy drafts are unchanged.

## Visual language: "the plan takes shape"

One motif runs through every step: a **money bar** (what you have, split into *kept outside*, *bills* and *left to spend*) above the existing **Timeline** (today → the date money arrives, amber ticks for dated bills). It is built from Views with existing tokens:

| Segment | Colour token | Always paired with a text label |
|---|---|---|
| Left to spend | `accent.base` green | "Left to spend {amount}" once bills are answered; "Before bills {amount}" until then (D12) |
| Bills | amber (`AMBER.line`) | "Bills {amount}" only when an amount counts or "Nothing due" makes zero true (D12) |
| Kept outside | slate `rgba(148,163,184,0.45)` | "Kept outside {amount}" |
| Short | amber outline, hatched-free | "Short by {amount}" |

Evolution: Welcome shows an amount-free version forming once; Money fills the bar and labels it (no bar until an amount is entered); Date draws the timeline (under the calendar, so picking the day comes first on a small screen); Bills carves the amber segment; Reveal settles the final composition under the number; Home keeps the number, unit, date and status line (no shared-element transition — a reliable crossfade/Rise instead).

Typography and surfaces reuse the swipe v3 frame the owner liked (navy `#0D1923`, soft green ambient, 30/37 heavy titles, Inter, money font for amounts). No new design system, no space theme, no mascot.

Motion budget: press feedback is the shared `Pressable`; screen content uses `Rise` (240 ms, opacity/translate only); bar segments ease in 220 ms when values settle; the reveal plays one ≤ 420 ms composition (segments + number rise) **once per draft session**, never on Back or edits. Reduce Motion: static. No count-up frames are read by screen readers; the final value is announced once.

## Screens, states and primary action

| Screen | State | Heading / key copy | Primary | Secondary |
|---|---|---|---|---|
| S0 Welcome | new draft | "Know what you can spend." / "A simple plan for your pay, loan or allowance." / "No bank connection needed." (25 Oct: labelled example number "£33.28 a day, until your next payday" above the heading; second tick "New accounts: {days} days of Pro free, no card." only when the offer is open) | Build my plan | Log in; language & currency chip |
| S1 Money | empty | "How much do you have available now?" / "The money this plan covers. Leave out unused overdraft or credit." | Choose my date (off until valid; tap explains) | Add up my accounts; Keep money outside this plan (disclosure); My account is overdrawn (switch) |
|  | invalid after attempt | "Enter how much you have. 0 is fine." / "Enter the amount as a number, like 250.50" / "Enter an amount up to 10,000,000." | — | — |
|  | reserve set | collapsed summary "{reserve} kept outside · {planned} in your plan"; "This changes your plan; it doesn't move money." | — | — |
| S2 Date | none chosen | "When do you next get money?" / "Your pay, loan or allowance." accessible calendar (44 pt+ day buttons with full date labels) | Add upcoming bills (off until chosen) | I don't know yet; Show later dates |
|  | chosen | "{date} · in {days} days" (+ year when not this year); "Before bills: about {amount} a day" once balance is valid | Add upcoming bills | — |
|  | planning period | "A 4-week plan, until {date}" / "A period you chose, not a payday." | Add upcoming bills | Pick a date instead |
|  | expired (resumed) | "That date has passed. Choose when you next get money." | — | — |
| S3 Bills | unanswered | "What needs paying before {date}?" / "Only what's still to pay. Anything already gone out is in your balance." Kind tiles: Rent, Bills, Subscriptions, Other payment | See my plan (off: "Add a bill, or choose Nothing due before {date}.") | Nothing due before {date}; I'll add bills later; Find bills from a statement |
|  | bill expanded | Amount (currency), Due date row, Repeats every month (only when a second payment fits), typical **Estimate** (GBP only), Remove this bill | See my plan | Add another payment |
|  | rows collapsed | "{amount} · due {date}" / "{count} payments · {total}" / "Estimate" / "No amount yet" / "Date not set · counted to be safe"; origin: Entered by you · Estimate · From your statement | See my plan | — |
| S4 Plan | positive, confirmed / none | "Your daily spending plan" {daily} a day, until {date} · {days} days | Save my plan | How it's worked out; Edit balance / date / bills |
|  | positive, estimated | "Estimated daily spending" + "Includes estimated bills: {names}" | Save my plan | same |
|  | partial / unknown | "Before remaining bills" + what is included and what is missing | Save my estimate | Add bills |
|  | thin | "Very little left after bills" {left} until {date} | Save my plan | — |
|  | zero | "Nothing left after the bills included" | Review my plan | Save current picture |
|  | shortfall | "{amount} short for the bills included" (or for the bills and money kept aside / after the money you're keeping aside / your account is overdrawn) | Review bills (or Change money kept aside / Review my plan) | Save current picture |
|  | missing | "Add your balance to see your plan" etc. No number, no animation | Fix the named input | — |
| S5 Save | signed out | "Keep your plan." + summary (amount/state, unit, date, qualifier, "Not saved yet") + provider buttons (Apple/Google branding untouched) + email | (provider/email) | Have a code?; Log in |
|  | signed in | same summary | Save my plan | — |
|  | saving / failed / auth failed / awaiting email / offline / under 13 | existing states; failure says "Your plan is still on this device." only when the draft write was confirmed | Try saving again | — |
| S6 Home | first visit after save | Same number/unit/date + qualifier line ("Includes estimated bills" / "Before bills without an amount" / "Short by…"); first-use card: "Plan saved." | Scan bank screenshot (online, scans available) | Enter an expense |
|  | offline / no scans / checking | "Scanning needs internet…" / "No free scans left…" / "Checking your scans…" | Enter an expense (offline/no scans) | See scan access (no scans) |
|  | after first action | "{count} expenses saved." + "Want a reminder to check your money?" | Set a reminder | Not now |
| S7 Scan (first-use mode) | review | anchor question for rows on the setup day: "Already in the balance you entered?" | Save {count} expenses (off until answered) | Enter an expense |
|  | done | "{count} expenses saved." + balance consequence | Back to my plan | — |
| S8 Reminder | sheet | time visible, Change time, single action | Set reminder | Not now |

Full copy lives in `constants/i18n/onboardingVNextStrings.ts` (all eight languages; non-English strings are first-pass translations for native review).

## Hierarchy conflicts (deliberate)

- **Save screen:** Apple/Google/email are three equal provider buttons by platform rules; the footer's one primary action appears only in states that have one (signed-in save, retry). Unchanged from the existing screen.
- **Home:** the Plan Pro card ("Keep your plan current with Pro") stays above the hero; the first-use card sits in the next-step slot below the hero with the only filled button in that card. The Pro card's own button is outlined/secondary, so the money task stays dominant without hiding Pro.

## Calmer pass (D16, 23 Oct)

The tables above describe the first candidate. After D16, the visible differences are as follows. There's no ambient glow. Money shows one underlined amount plus a "More options" row, and has no bar. Date has no "Before bills" preview, and the chosen date sits above the button. Bills is one list of bill rows and "Add" rows, with "{amount} set aside for bills" underneath. The plan screen shows the number, date, estimate note and bar, with the sum and edits in How it's worked out. Save has no name field in vNext. The Home card's title is "Add what you've spent". Approved canvas: https://claude.ai/artifact/QitfbkPWGQHPLjGJg5Kshk.
