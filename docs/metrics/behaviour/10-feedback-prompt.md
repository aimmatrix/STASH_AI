# 10 · The optional feedback prompt (shipped dark)

> **Status, 12 Oct 2026.** Built and tested locally only, in `feat/behaviour-intelligence-2026-10` (worktree
> `STASH_AI-behaviour-intel`, base f1dcad5b, uncommitted). TypeScript reports 0 errors and the full Jest suite passes.
> Nothing is committed, deployed, published, applied or sent. **The prompt is off.** It needs two things before anyone
> sees it: an OTA or store build that contains this code, and a database row that only you can create. No evidence
> file checks whether that row exists in the live database; the read-back query in section 10 confirms it.

Labels: **[OBS]** observed (a live number or a code fact), **[SELF]** what a person told us by tapping a fixed answer,
**[HYP]** our interpretation. Where the code and the design record differ, the code wins (section 12).

---

## In one minute

- **What:** one small card with one question and tap-only answers. It can appear 8 seconds after a Quick Expense save
  that the server has confirmed, if every rule in section 3 passes. It asks either "What were you doing just now?" or, once per account, "How did you
  first hear about Stash?".
- **Off by default:** the app reads one row, `feedback_prompt_v1` in `public.app_config`. No row, an unreadable row
  or a malformed row all mean off.
- **Rare by design:** at most one card per app session, never within 7 days of the last card, and no more than 3 in
  60 days. It never shows to accounts younger than 72 hours. It stops for good after the third
  "Not now". The row can only make the card rarer, never more frequent.
- **Reading it:** answers are [SELF], from established loggers only. Do not read the answers before there are 20 of
  them. At today's volume, 20 answers to either question will take months (section 9).
- **It cannot replace talking to people.** The users we most need to hear from logged once and never came back. The
  card never reaches them. Section 13 is a plan for 5–8 short interviews.

---

## 1. What the user would see

### When

The Quick Expense sheet closes as soon as Save is tapped. The save then finishes in the background, and the
"logged" event fires only once both the row and the balance change are committed (`lib/expenseLoggedEvents.ts:3-7`,
`components/QuickExpenseModal.tsx:864-869`). The timings below count from that moment.

| Time | What happens |
|---|---|
| 0 s | The "logged" toast with Undo appears at the top (`components/ExpenseLoggedToast.tsx:107-115`) |
| 6 s | The toast hides (`components/ExpenseLoggedToast.tsx:59`) |
| 6.5 s | Slot for the App Store review ask (`lib/reviewMoments.ts:26`) |
| **8 s** | The feedback check runs and, if every rule passes, the card appears (`lib/feedbackPrompt.ts:103-104`) |
| 11 s | Latest possible moment. If the check's reads are not back within 3 s, it gives up; a late card is never shown (`lib/feedbackPrompt.ts:105-110`, `components/FeedbackPromptCard.tsx:342-346`, `:378-382`) |
| card + 20 s | Sighted users: an unanswered card goes away. With a screen reader on, it stays (`lib/feedbackPrompt.ts:111-112`) |
| after a tap | "Thanks." for 1.5 s, then gone (`lib/feedbackPrompt.ts:113`) |

Only a **server-confirmed save from the Quick Expense sheet** starts this. The only emitter of the event is
`components/QuickExpenseModal.tsx:867`. What opened the sheet does not matter. Saves that the sheet pre-fills from a
receipt count (`hooks/useReceiptExpense.ts:3-6`; `04-baseline-2026-10-11.md:250-251`). So do saves in a sheet opened by
the Siri Shortcuts / widget "quick expense" link (`app/_layout.tsx:1327-1335`), by the scanner's hand-off to typing
when scanning is not available (`app/scan-expenses.tsx:312-321`), or by the AI Whisper's "log expense" button
(`components/AIWhisper.tsx:307-312`). These never start it:

- an offline save or a network-fallback save that is only queued (`components/QuickExpenseModal.tsx:594-655`,
  `:748-787`)
- saves that do not go through the sheet: the voice expense screen, Siri's own voice or text actions, Atlas chat cards,
  rows imported by the screenshot scanner, statement import
- "Split this with others": the split screen opens and the screen change cancels the check
  (`components/QuickExpenseModal.tsx:723-729`)

### Where

A card across the top of the screen, just under the status bar, 16 pt in from each side
(`components/FeedbackPromptCard.tsx:680`, `:742-748`). It sits in the slot the toast has just left. It is not a pop-up:
the container lets taps through to the screen around it (`pointerEvents="box-none"`), and it is never a `Modal` or
`ScreenOverlay` (`components/FeedbackPromptCard.tsx:19-22`, `:679-684`). It shows only on a tab's main screen (Home,
Goals, Chat, Profile), and only on the same screen where the save happened (`lib/feedbackPrompt.ts:473-478`,
`components/FeedbackPromptCard.tsx:401`).

### The two cards (English)

**Intent** (`expense_log.intent`, version 1, `lib/feedbackPrompt.ts:56-70`)

> **Quick question**
> What were you doing just now?
>
> [Logging something I just bought] [Catching up on earlier spending] [Seeing what I have left to spend]
> [Just trying the app] [Something else]
>
> Not now

**Discovery** (`account.discovery`, version 1, `lib/feedbackPrompt.ts:71-88`)

> **How did you first hear about Stash?**
>
> [A friend] [TikTok] [Instagram] [A creator I follow] [Searching online] [Browsing the app store] [School or uni]
> [Somewhere else]
>
> Not now

After a tap, the card changes to **"Thanks."** for 1.5 seconds (`components/FeedbackPromptCard.tsx:575-596`).

### How it looks

- **Equal chips.** Every answer is the same outlined chip, at least 44 pt tall. They wrap in a row, or stack one per
  row at large text sizes (`components/FeedbackPromptCard.tsx:765-779`). Answer order is fixed; nothing is shuffled.
- **No filled button.** The screen's own main action stays the only one (`components/FeedbackPromptCard.tsx:23-25`).
- **"Not now"** is quiet secondary text, also a 44 pt target (`components/FeedbackPromptCard.tsx:723-732`, `:779-780`).
  The design rules out labelling it "Done" (`final_design.md:500`).
- **No free text.** No typing, no amounts, no merchants. The answer leaves the phone only as a fixed code (section 8).

---

## 2. Why it is off, and how it stays off

**One row decides.** The app reads `public.app_config` where `key = 'feedback_prompt_v1'`
(`lib/feedbackPrompt.ts:266-274`). Clients can read that table but never write to it
(`supabase/migrations/20260921120000_app_config_min_supported_build.sql:23-38`). Only you, with the service role, can
create or change the row.

**It fails closed.** `readFeedbackConfig` (`lib/feedbackPrompt.ts:281-295`) returns "off" when:

- there is no row
- the read errors, or takes longer than 3 seconds (`lib/feedbackPrompt.ts:216`, `:289`)
- the row has the wrong shape: `enabled` is not exactly `true`, the audience is not `internal` or `all`, `questions` is
  missing or malformed, or a number is not a finite number (`lib/feedbackPrompt.ts:167-212`)

So a typo in the row turns the prompt **off**, not on. A missing number takes its default, and a question left out of
`questions` is simply off (`lib/feedbackPrompt.ts:178-181`). Every number is clamped so the row can only make asks
rarer (section 4).

**Caching.** A successful read is cached on the device for 1 hour, including "no row"
(`lib/feedbackPrompt.ts:214-263`, `:290`). A failed or timed-out read is not cached, so the next check tries again.

### What still runs while it is dark

| Piece | Runs while dark? | What it costs |
|---|---|---|
| The host is mounted once at the root (`app/_layout.tsx:1118`) and listens for saves, app state, sent analytics events, the two root sheets and screen-reader changes (`components/FeedbackPromptCard.tsx:538-548`) | Yes | In-memory listeners only |
| After each online Quick Expense save: an 8 s timer, and a screen check every 500 ms until then (`components/FeedbackPromptCard.tsx:93`, `:447-451`) | Yes | Timers only. A screen change, Undo, a new expense or leaving the app cancels it before anything is read |
| At 8 s: the config read | Yes | The device cache first. If that is missing or older than 1 hour, one small `SELECT` of one row, with a 3 s limit, and the answer ("no row" included) is written to the device cache (`lib/feedbackPrompt.ts:256-263`, `:288-291`). So about one read per device per hour, and only after a save. A failed read is not cached, so it is retried at the next save |
| Reading the session, the nudge rows or `profiles.is_internal`; writing the per-person dismissal memory; sending any event | **No.** When the config says off, the check stops there (`components/FeedbackPromptCard.tsx:348-355`) | Nothing. A test checks that only `app_config` is touched, no dismissal memory is written and nothing is sent (`__tests__/feedbackPromptCard.test.tsx:243-256`) |
| Busy-surface flags (Pro banner, overlays, logged toast) and the "last ask / last error" times | Yes | In memory, no network, no events (`lib/analyticsBus.ts:82-147`) |

In short: while dark, the prompt costs a timer per save and about one tiny database read per device per hour.
Nothing is shown or sent, and nothing about the person is stored. The only thing written is the 1-hour config cache
on the device (`@stashai:feedback_prompt_cfg_v1`, `lib/feedbackPrompt.ts:214`).

---

## 3. Who can be asked (eligibility)

`decideFeedbackPrompt` (`lib/feedbackPrompt.ts:570-626`) is a pure function. It checks the rules in this order and
stops at the first one that fails. Each failure has a **skip code**. These codes are never sent anywhere (section 8).

| # | Rule | Skip code | Code |
|---|---|---|---|
| 1 | The row is present, valid and `enabled: true` | `disabled` | `lib/feedbackPrompt.ts:576` |
| 2 | At least one question is switched on (discovery first, if not yet done) | `no_question` | `:556-560`, `:577-578` |
| 3 | Signed in, and the session belongs to the account that saved | `signed_out` | `:582`; `components/FeedbackPromptCard.tsx:357-361` |
| 4 | Not an anonymous (scan-first) session | `anonymous` | `:583` |
| 5 | Stage 1 only: `profiles.is_internal = true`. A failed or odd read counts as "not internal" | `audience` | `:584`, `:306-323` |
| 6 | The account is at least 72 hours old. An unknown age counts as too new | `too_new` | `:585-591` |
| 7 | Not stopped for good (server row, or 3 lifetime "Not now" on this device). If the stop row cannot be read, it counts as stopped | `stopped` | `:592`; `lib/featureNudges.ts:114-128` |
| 8 | The device's memory of past cards can be read | `state_unavailable` | `:593` |
| 9–18 | The hard floors and cooldowns in section 4 | see section 4 | `:595-609` |
| 19 | The app has been in the foreground for at least 1 s | `app_inactive` | `:612-614` |
| 20 | The keyboard is hidden. If the app cannot tell, it assumes the keyboard is up | `keyboard` | `:615`; `components/FeedbackPromptCard.tsx:168-175` |
| 21 | The app's biometric lock (vault) is unlocked | `vault_locked` | `:616`; `components/FeedbackPromptCard.tsx:400` |
| 22 | On a tab's main screen, and the same screen as the save | `not_tab_root` | `:617` |
| 23 | No busy surface is up (below) | `busy_surface` | `:618` |
| 24 | The expense was not undone | `undone` | `:619` |
| 25 | No new expense task has started since the save | `new_journey` | `:620` |
| — | Anything throws | `error` | `:623-625` |

**Busy surfaces** (the flag is app-wide, not per screen, `lib/analyticsBus.ts:139-147`):

- the Pro banner in its countdown, expired or offer phase (`components/PromoBanner.tsx:117-124`). The promo ended on
  1 Oct and the expired phase lasts 15 days, so it ends on 16 Oct (`lib/promo.ts:17`, `:55`, `:65-73`)
- any open `ScreenOverlay` sheet (`components/ScreenOverlay.tsx:155-172`)
- the logged toast while it is visible or its Undo is running (`components/ExpenseLoggedToast.tsx:193-207`)

Those three are the only places that set the flag. **Not detected:** a sheet built on React Native's own `Modal` or on
`@gorhom/bottom-sheet` that opens without a screen change, for example Home's bank-import sheet
(`app/(tabs)/index.tsx:4037-4041`) or the debt sheet (`components/DebtBottomSheet.tsx:10`). If one is open at 8 s, no
rule stops the card, and a card already up stays. [HYP] The card may then sit hidden behind the sheet, or show on top
of it, and `feedback_prompt_shown` could fire for a card nobody saw. Device QA must check this (section 11).

**Cancelled before 8 s by:** a screen change, Undo, a new expense task, the comeback sheet or "Plan a bigger day"
opening, or the app leaving the foreground (`components/FeedbackPromptCard.tsx:315-327`, `:457-521`). Another save
restarts the 8 s wait (`components/FeedbackPromptCard.tsx:428-455`).

---

## 4. Hard floors, caps and cooldowns

The floors live in code (`lib/feedbackPrompt.ts:119-135`, `:149-155`). The row can make them stricter, never looser
(`lib/feedbackPrompt.ts:197-208`).

| Floor | Value in code | Can the row change it? | Skip code |
|---|---|---|---|
| Cards per foreground session | 1 | No | `session_cap` |
| A session that already showed another ask | none allowed | No | `session_ask` |
| Another ask in the last 30 minutes | none allowed | No | `recent_ask` |
| An error in the last 5 minutes | none allowed | No | `recent_error` |
| Gap since the last card | 3 days | No | `min_gap` |
| Two non-answers in a row | 90 days from the last card | No | `non_answer_cooldown` |
| After "Not now" | 30 days | No | `not_now_cooldown` |
| Global cooldown after any card | 7 days | Only longer | `global_cooldown` |
| Same question again | 14 days | Only longer | `journey_cooldown` |
| Cards in 60 days | 3 | Only fewer (0 means none) | `cap_60d` |
| Account age | 72 hours | Only older | `too_new` |
| Lifetime "Not now" | 3, then never again | No | `stopped` |

What counts as **another ask**: any of 18 events in `ASK_EXPOSURE_EVENTS` (`lib/analyticsBus.ts:48-67`). These
include the review ask, the PMF survey, the notification pre-prompt, the paywall, the Pro welcome, the feature tour,
"What's new" and the promo offer. If the App Store review ask appears after the same save, the card does not.

What counts as **an error**: any sent event whose name ends in `_failed` or `_error`, or that carries an `error_code`
(`lib/analyticsBus.ts:71-75`).

**Two limits to know:**

- The "last ask" and "last error" times live in memory (`lib/analyticsBus.ts:25-26`). If the app is killed and
  reopened, it forgets them, so the 30-minute and 5-minute rules restart.
- A session starts at launch or on return from the background. A brief "inactive" moment, such as a permission
  sheet, does not start a new one (`components/FeedbackPromptCard.tsx:230-235`, `:457-466`).

---

## 5. Dismissal memory

Every showing is recorded **when the card appears**, whatever happens next. It updates the last-shown time, the
per-question time and the 60-day list (`lib/feedbackPrompt.ts:431-439`, called at
`components/FeedbackPromptCard.tsx:561`). The cooldowns therefore run from the showing.
How the card ended then adds to that (`lib/feedbackPrompt.ts:450-469`,
`components/FeedbackPromptCard.tsx:281-293`):

| How it ended | On this device | In the database (`user_nudge_state`) |
|---|---|---|
| Answered | Non-answer streak back to 0 | Discovery only: `feedback_discovery_done_v1`, reason `acted` |
| "Not now" | Streak +1, lifetime "Not now" +1, 30-day cooldown | Discovery: `feedback_discovery_done_v1`, `dismissed`. Third lifetime "Not now": `feedback_prompt_stop_v1`, `dismissed` |
| Ignored for 20 s, moved on, app left | Streak +1 | Nothing |
| Undo | Nothing | Nothing |

**Where it lives:**

- Device: AsyncStorage key `@stashai:feedback_prompt_v1:<userId>` (`lib/feedbackPrompt.ts:327-350`). If the stored
  value cannot be read, the app does not ask (`lib/feedbackPrompt.ts:355-387`).
- Server: the two rows above. They are **outside** "Reset tips" in Profile, so resetting tips never re-enables a
  prompt someone stopped, or re-asks the discovery question (`lib/featureNudges.ts:87-95`, `:162-178`; test
  `__tests__/featureNudges.test.ts:139`).

**Limit:** cooldowns and the 60-day cap are per device. A reinstall or a new phone resets them. Only the permanent
stop and "discovery done" follow the account. A few people may therefore be asked more often than the caps suggest.

---

## 6. The once-per-account discovery question

- **First, if switched on.** Whenever discovery is enabled and the account has no "done" row, discovery is asked
  instead of intent (`lib/feedbackPrompt.ts:555-560`). So a person's first card is discovery. Their first intent card
  comes at least 7 days later (global cooldown), or 30 days later if they tapped "Not now".
- **"Once" means until answered or "Not now".** Both write the "done" row. If the card is ignored, the person moves
  on, or the app is left, nothing is written, so discovery is asked again at the next eligible card
  (`components/FeedbackPromptCard.tsx:289-292`).
- **Read failures.** If the "done" row cannot be read, the app treats it as done and asks intent instead. If the stop
  row cannot be read, it shows nothing (`lib/featureNudges.ts:114-128`, `components/FeedbackPromptCard.tsx:364-370`).
- **Writes are best effort.** If writing the row fails, the person may be asked once more (`lib/featureNudges.ts:139-160`).
- **Who answers it.** Only people who stayed at least 72 hours and still log. Channels whose users leave in the first
  three days will be under-counted. It complements install attribution, which is almost all "unknown" today
  (`01-audit-2026-10-11.md:108`). It does not replace it.

---

## 7. Accessibility

| Need | What the code does | Code |
|---|---|---|
| Screen reader | One announcement: title, question, then "Answer options follow." It is sent with the `queue` option where the platform offers it, otherwise as a plain announcement. Focus is not moved. The title is a header. Each chip is a button with its label and the hint "Sends this answer". "Not now" is a button. "Thanks." is announced, and its text is also a polite live region | `components/FeedbackPromptCard.tsx:185-196`, `:562-569`, `:687-731`, `:591` |
| Time to answer | No auto-hide while a screen reader is on, including if it is switched on while the card is up. If it is switched off, the 20 s timer starts | `components/FeedbackPromptCard.tsx:307-313`, `:523-536` |
| Large text | At a font scale of 1.35 or more, chips stack one per row, full width. Every target is at least 44 pt tall | `lib/feedbackPrompt.ts:114-115`; `components/FeedbackPromptCard.tsx:675`, `:765-780` |
| Right-to-left (Arabic) | The card is written to mirror: start/end padding, `textAlign: 'auto'` and equal side insets. But the app does not switch the layout to right-to-left when Arabic is chosen (`forceRTL` is not applied, and neither `app.json` nor `app.config.js` sets RTL support). [HYP] So the layout will not mirror, and Arabic text should still align by its own direction | `components/FeedbackPromptCard.tsx:741-781`; `context/LanguageContext.tsx:121-125` |
| Reduce motion | Appears without animation; otherwise a 200 ms fade | `components/FeedbackPromptCard.tsx:660-670` |
| Language | All copy goes through `translateUiString`. Arabic, German, French, Spanish, Italian, Dutch and Turkish are added, all informal. "Not now", "Something else" and "A friend" reuse their existing translations. TikTok, Instagram and Stash are not translated | `constants/i18n/feedbackPromptStrings.ts:1-152`; `constants/i18n/autoStrings.ts:94`, `:369` |
| Never in the way | Not a modal. It goes when the screen changes, or a `ScreenOverlay` sheet, the comeback or "Plan a bigger day" sheet, the Pro banner or another ask comes up. Other sheets are not detected (section 3) | `components/FeedbackPromptCard.tsx:315-327`, `:479-521` |

**Not yet seen on a device** (add to QA, section 11):

- The card has no scroll. At the largest text size, the discovery card's 8 stacked chips may not fit on a small phone.
- The queued announcement is set up in code. Whether TalkBack on Android queues it the same way as VoiceOver needs a
  check, and whether TalkBack reads "Thanks." twice (announcement plus live region).
- Arabic: what the card actually looks like without an app-wide right-to-left layout.

---

## 8. Events and reason codes

Three canonical events, analytics schema 2 (`lib/analyticsCatalogue.ts:637-686`; design `final_design.md:201-208`).

| Event | Fires when | Properties |
|---|---|---|
| `feedback_prompt_shown` | The card's first render with the vault unlocked, which the code treats as its first visible frame (`components/FeedbackPromptCard.tsx:551-561`, `:660-663`). It cannot tell whether an undetected sheet covers the card (section 3) | `journey`, `question`, `question_v` (1), `placement` (`post_expense_save`), `prompt_id`; `journey_id` if the save had one |
| `feedback_prompt_answered` | A chip is tapped. Once per card (`components/FeedbackPromptCard.tsx:575-590`) | The same five, plus `answer`; `journey_id` optional |
| `feedback_prompt_dismissed` | The card goes without an answer (`components/FeedbackPromptCard.tsx:296-304`) | The same five, plus `how`. No `journey_id` |

- `journey`: `expense_log` (intent) or `account` (discovery). `question`: `intent` or `discovery`.
- `prompt_id`: a random id for one showing. It links shown to answered or dismissed. `journey_id`: the expense task
  that triggered it, never the amount or merchant.
- Answer codes, intent: `just_bought`, `catching_up`, `checking_left`, `trying_app`, `other`. Discovery: `friend`,
  `tiktok`, `instagram`, `creator`, `search`, `app_store_browse`, `school_uni`, `other`
  (`lib/analyticsCatalogue.ts:309-322`).
- The card is marked `ph-no-capture` (`components/FeedbackPromptCard.tsx:682`). The explicit events carry the answer,
  and autocapture would only duplicate it.

**Labelling.** The catalogue tags `answered` and `dismissed` as `self_reported`, and `shown` as `exposure`
(`lib/analyticsCatalogue.ts:640-673`). Report all of it under **[SELF]**, with `shown` as the denominator. Never add
these answers to observed counts.

**`how` codes, and what they really mean** (`components/FeedbackPromptCard.tsx:296-327`, `:428-521`):

| `how` | Caused by |
|---|---|
| `not_now` | The "Not now" tap |
| `ignored_timeout` | 20 s without a tap, sighted users only |
| `navigated_away` | A screen change, a `ScreenOverlay` sheet or the logged toast coming up, the Pro banner appearing, another ask, the comeback or "Plan a bigger day" sheet, a new expense task starting, or another save |
| `backgrounded` | The app stopped being active. On iOS this includes brief "inactive" moments such as pulling down Control Centre, not only true backgrounding (`components/FeedbackPromptCard.tsx:457-477`) |
| `undo` | An Undo event while the card is up. Expected to be rare [HYP]: Undo lives on the toast, which hides at 6 s, before the card can appear |

**Skip codes are not sent.** The 26 codes in `FeedbackSkipReason` (`lib/feedbackPrompt.ts:482-508`) exist for the code
and its tests. The host throws the decision away after use (`components/FeedbackPromptCard.tsx:406-407`). There is no
`feedback_prompt_excluded` event in v1 (`final_design.md:207-208`). **You cannot see why a person was not asked.**

---

## 9. How to report it, with response bias visible

### The report (measurement plan F1, `02-measurement-plan.md:569-581`)

Count **people**, not taps. Non-internal persons, production builds on real devices, one row per question and version.

| Question (v) | Shown | Answered | Dismissed | Response rate | Read the answers? |
|---|---|---|---|---|---|
| intent (1) | people | people | people, split by `how` | answered ÷ shown, with both numbers | Only at 20 or more answers |
| discovery (1) | people | people | people, split by `how` | answered ÷ shown, with both numbers | Only at 20 or more answers |

Then, per question, a count per answer code. Below 20 answers, show counts only, no percentages, and say the sample
is too small to read (`final_design.md:506-508`; small-sample rule `02-measurement-plan.md:878`). Every table carries
the label: **[SELF] · established users only (72 h or older) · online Quick Expense savers only**.

**"Excluded" people.** No event records them (section 8). The closest you can get is a mixed group: people with a
Quick Expense `transaction_logged` (`surface = quick_expense`, `persistence = server_confirmed`) in the window and no
`feedback_prompt_shown`. That group mixes accounts under 72 hours, cooldowns, busy screens, people who moved on
within 8 seconds and, at stage 1, everyone who is not internal. Report the count, never a reason split.

### Queries (not run)

These have not been run. The PostHog personal API key was rejected with a 403 on 12 Oct, so no HogQL ran live
(`evidence/2026-10-12-v2-query-validation.md:16-30`). The events do not exist until the update ships. These queries
are not part of `setup.mjs`. The internal filter is the project's standard one (`scripts/posthog/lib.cjs:175-177`), and
the production filter matches the v2 tiles' "production build on a real device" rule (`scripts/posthog/lib.cjs:467-470`).

```sql
SELECT
  toString(properties.question) AS question,
  toString(properties.question_v) AS question_v,
  uniqIf(person_id, event = 'feedback_prompt_shown') AS shown_people,
  uniqIf(person_id, event = 'feedback_prompt_answered') AS answered_people,
  uniqIf(person_id, event = 'feedback_prompt_dismissed') AS dismissed_people,
  uniqIf(toString(properties.prompt_id), event = 'feedback_prompt_answered') AS answers
FROM events
WHERE event IN ('feedback_prompt_shown', 'feedback_prompt_answered', 'feedback_prompt_dismissed')
  AND timestamp > now() - INTERVAL 28 DAY
  AND toString(properties.app_environment) = 'production'
  AND coalesce(toString(properties.$is_emulator), 'false') != 'true'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY question, question_v
ORDER BY question, question_v
LIMIT 20
```

```sql
SELECT
  toString(properties.question) AS question,
  toString(properties.answer) AS answer,
  uniq(person_id) AS people,
  count() AS answers
FROM events
WHERE event = 'feedback_prompt_answered'
  AND timestamp > now() - INTERVAL 28 DAY
  AND toString(properties.app_environment) = 'production'
  AND coalesce(toString(properties.$is_emulator), 'false') != 'true'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY question, answer
ORDER BY question, people DESC
LIMIT 50
```

For the dismissal split, run the second query on `feedback_prompt_dismissed` and group by `properties.how` instead of
`answer`. While the numbers are small, a cumulative window since stage 2 is more useful than 28 days. If you use one,
say so on the report.

### Bias to keep visible

1. **Who can be asked.** Only accounts at least 72 hours old that log with Quick Expense online: the engaged few. The
   answers say nothing about new users (their intent comes from `onboarding_swipe_answered`, `final_design.md:507-508`)
   or about people who left.
2. **Who answers.** People who tap may differ from people who wave it away. Always print the response rate next to the
   answers. Never scale answers up to non-responders.
3. **Fixed order.** Answers always appear in the same order, and the order is not recorded (`final_design.md:207`).
   The first chips may be over-picked. "Something else" and "Somewhere else" catch everything the list misses.
4. **The moment frames the answer.** Asked 8 seconds after a save, "Logging something I just bought" may be
   over-picked.
5. **Repeat answers.** One person can give up to three intent answers in any 60 days (two in their first 60 days,
   when discovery takes one of the three slots). Lead with people, not answers.
6. **Per-device memory.** A reinstall resets the caps (section 5), so a few people may be asked more.
7. **Stage 1 is QA, not data.** Internal persons are filtered out of every report, so stage-1 dashboards read 0 by
   design. Use PostHog Live events on your own device instead.
8. **No holdout.** v1 has no sampling and no holdout (`final_design.md:484`). It cannot tell you whether the card itself
   changes logging.

### How long until 20 answers [HYP, rough ceiling]

Today's volume, from the evidence:

- Quick Expense saves that carried a `surface` came from at most 6 non-internal people in 30 days (PostHog,
  `04-baseline-2026-10-11.md:241`)
- 8 real accounts logged any spend in 30 days (`04-baseline-2026-10-11.md:203`)
- 0–4 accounts a week logged a typed expense (`evidence/2026-10-12-v2-query-validation.md:131-140`)

With both questions on, the floors allow each person at most 3 cards in any 60 days. In their first 60 days that is one
discovery card and at most two intent cards; after that, up to three intent cards (sections 4 and 6). Assume 6–8
eligible people a month, every one of them asked, and every one of them answering:

- **Discovery:** one answer per person, ever. Even if 6–8 *new* people qualified every month, 20 answers would take
  about 3 months. In practice it is largely the same few people logging month after month: one account holds 48% of
  manual expense rows (`04-baseline-2026-10-11.md:207`). So expect much longer than 3 months.
- **Intent:** at most about 12–16 answers in the first 60 days (6–8 people × 2), so more than 2 months.

Real numbers will be lower, because not everyone answers and many saves fail a display rule. Plan on the prompt giving
little readable evidence this quarter. That is why section 13 matters.

---

## 10. Rollout stages

All switches are in `supabase/manual/feedback_prompt_v1.sql`. It is **not a migration**: never move it under
`supabase/migrations`, and never run it through `supabase db push` (`supabase/manual/feedback_prompt_v1.sql:3-9`).
Every statement in it is commented out. You uncomment one block, run it in the SQL editor with the service role, then
run the read-back.

| Stage | The row | Who can see the card | File lines |
|---|---|---|---|
| 0 (shipped default) | No row | Nobody | — |
| 1 | `enabled: true`, `audience: "internal"`, both questions on, default numbers | Internal accounts (`profiles.is_internal`) that are at least 72 h old | `:30-52` (an upsert, so re-running it after the kill switch restores internal-only) |
| 2 | `audience: "all"` | Every eligible account | `:55-60` |
| Kill switch | `enabled: false` | Nobody, within about 1 hour | `:63-70` |

**Before stage 1:**

1. The update containing this code has reached your devices: published per runtime through `npm run ota:prepare` and
   `npm run ota:publish` after `npm run test:release`, never bare `eas update` (`CLAUDE.md`; see
   [11-rollout-and-owner-actions.md](11-rollout-and-owner-actions.md)).
2. On that update, with no row, the card never appears (`final_design.md:657`).
3. The device QA in section 11 is planned. Most of it can only run at stage 1.

**Between stages 1 and 2** (a suggestion; neither the code nor the design sets a length): keep stage 1 for at least a
week on at least one iPhone and one Android phone. Move on only if no card got stuck, none appeared over a sheet, and
the events in Live events carry the right properties.

**Confirm what the app will see** (read-only, safe to run any time in the SQL editor):

```sql
SELECT key, value, updated_at FROM public.app_config WHERE key = 'feedback_prompt_v1';
```

**Kill switch.** If anything looks wrong at stage 1 or 2, run the kill-switch block in the SQL file (lines 67–70). It
is an `UPDATE` that sets `enabled` to `false` and keeps the rest of the row. Devices stop within the 1-hour config
cache. A card already on screen finishes normally. On a missing row, the stage-2 and kill-switch updates change 0 rows,
and stage 0 stays dark (`supabase/manual/feedback_prompt_v1.sql:25-27`).

**Tuning without code.** Only in the "rarer" direction: raise `min_account_age_hours`, `global_cooldown_days` or
`journey_cooldown_days`; lower `max_asks_per_60d`; or set `questions."<key>".enabled` to `false` for one question.
A malformed value switches the whole prompt off (section 2).

**Timing note.** After you enable a stage, a device that cached "no row" within the last hour keeps the card off until
its cache expires. So the first save after enabling may not show the card.

---

## 11. Device QA before enabling for everyone

The design asks for iOS and Android, VoiceOver and TalkBack, Arabic and large text (`final_design.md:633-634`).

**Practical limits for testing:**

- Use an internal account that is **at least 72 hours old**. The floor cannot be lowered (`lib/feedbackPrompt.ts:150-155`).
- One account on one device gets one card, then waits at least 7 days. Reinstalling the app clears the device memory
  and the config cache. It does not clear the server rows.
- After you answer discovery, that account only ever gets intent. To see discovery again, use a different internal
  account. Deleting a `user_nudge_state` row is a production write: do it only for your own test account, and only if
  you choose to.

| # | Do | Expect |
|---|---|---|
| 1 | Before stage 1, on the new build: save a Quick Expense on Home and wait 15 s | No card. No `feedback_prompt_*` in Live events |
| 2 | Stage 1, internal account: save on Home and stay | Toast, then the card at about 8 s. `feedback_prompt_shown` with `journey`, `question`, `question_v` 1, `placement`, `prompt_id`, `journey_id` |
| 3 | Tap a chip | "Thanks." for 1.5 s. `feedback_prompt_answered` with the right code. For discovery, a `feedback_discovery_done_v1` row with reason `acted` |
| 4 | Tap "Not now" (on another account, or after a reinstall) | Gone at once. `feedback_prompt_dismissed` with `how: not_now` |
| 5 | Leave it for 20 s | Gone. `how: ignored_timeout` |
| 6 | Switch tab while it is up. Then, on another showing, background the app. On iOS, also pull down Control Centre | `navigated_away`, then `backgrounded` (Control Centre also gives `backgrounded`) |
| 7 | Tap Undo on the toast within 6 s | No card |
| 8 | Keyboard up at 8 s; a `ScreenOverlay` sheet open at 8 s; split after save | No card in each case |
| 9 | Open a `ScreenOverlay` sheet while the card is up | The card goes (`navigated_away`). It is never drawn over the sheet |
| 9b | On Home, open the bank-import sheet or the debt sheet within 8 s of a save, and again while a card is up | The code does not detect these sheets (section 3). Note whether the card shows behind or on top of the sheet, and whether `feedback_prompt_shown` fires for a card you could not see. If it does, these sheets need the busy flag before stage 2 |
| 10 | Lock the vault at 8 s | No card |
| 11 | VoiceOver (iPhone) and TalkBack (Android) | One announcement that does not cut off the "logged" announcement. Focus stays where it was. Each chip reads its label, then "Sends this answer". No auto-hide. "Thanks." is read |
| 12 | Largest text size, small phone, discovery card | Chips stacked full width. Check that all 8 chips and "Not now" fit on screen, because the card does not scroll |
| 13 | Arabic | Natural Arabic, nothing clipped, text readable right to left. Do not expect a mirrored layout: the app does not switch to right-to-left (section 7). Note whether the left-to-right card is acceptable |
| 14 | Reduce Motion on | Appears without a fade |
| 15 | Android generally | The card sits above Home content and the tab bar does not cover it. The Back button while it is up gives `navigated_away` if it changes the screen, or `backgrounded` if it leaves the app |
| 16 | Kill switch (inline in section 10), then reinstall to clear the cache | No card |

You can rerun the local tests at any time:

```bash
npx jest __tests__/feedbackPrompt.test.ts __tests__/feedbackPromptCard.test.tsx __tests__/screenOverlayBusySurface.test.tsx __tests__/featureNudges.test.ts
```

---

## 12. Where the code differs from the design record (the code wins)

| Topic | Design record | Code |
|---|---|---|
| Busy surfaces | Only the Pro banner (`final_design.md:490`) | Also any open `ScreenOverlay` and the logged toast. A busy surface appearing also removes a card already up (`components/ScreenOverlay.tsx:155-172`, `components/ExpenseLoggedToast.tsx:193-207`, `components/FeedbackPromptCard.tsx:320-322`) |
| Screen rule | "Current route is a tab root" (`final_design.md:489`) | Also the same screen as the save. Any screen change before 8 s cancels the check (`components/FeedbackPromptCard.tsx:318`, `:401`) |
| Root sheets | Not mentioned | The comeback sheet and "Plan a bigger day" cancel the check or remove the card (`components/FeedbackPromptCard.tsx:505-521`) |
| Time budget | Not mentioned | Reads must finish within 3 s; no card later than 11 s after the save (`lib/feedbackPrompt.ts:105-110`) |
| Cooldown start | "Answered → journey and global cooldown" (`final_design.md:495`) | Every showing starts the global and per-question cooldowns, whatever the outcome (`lib/feedbackPrompt.ts:431-439`, `:607-608`) |
| `backgrounded` | "Backgrounded" | Any non-active app state, including iOS "inactive" moments (`components/FeedbackPromptCard.tsx:457-477`) |
| Discovery read failure | Not specified | Treated as done; intent is asked instead (`components/FeedbackPromptCard.tsx:367-369`, `lib/featureNudges.ts:114-128`) |
| Which saves count | "Offline/voice/Siri/Atlas/scan are not eligible" (`final_design.md:471-472`) | Any online save in the Quick Expense sheet counts, whatever opened the sheet: including the Siri Shortcuts / widget link, the scanner's hand-off to typing and the AI Whisper's "log expense" button (section 1). Saves that skip the sheet never count |
| Right-to-left | "RTL-safe" (`final_design.md:500`) | The card uses start/end and `textAlign: 'auto'`, but the app never switches its layout to right-to-left (`context/LanguageContext.tsx:121-125`), so [HYP] the card will not mirror in Arabic |
| Busy surfaces outside the list | Not mentioned | Sheets built on React Native's `Modal` or `@gorhom/bottom-sheet` do not set the busy flag (section 3) |
| Earlier design (`design/platform.md:29`, `:297`, `:755-758`) | A `feedback_prompt_excluded` event, an `ease` question, `sr` / `font_scale_band` / `answer_ms_band` / `first_option` properties, a 10% stage and a 20% holdout | None of these exist. The final design dropped them (`final_design.md:207-208`, `:484`), and the code follows the final design |
| `design/metrics.md:434` | `feedback_reason_given` | Superseded by `feedback_prompt_answered` |

---

## 13. The research the prompt cannot replace

### Why

The card only reaches people who come back and log again, on accounts at least 72 hours old. The people we most need
to understand **logged once and never returned**. By definition, they will never see it. In the last 30 days, 5 real
accounts had exactly one manual expense row (`04-baseline-2026-10-11.md:207`). Only 1 of 226 accounts in the closed April–August
sign-up cohorts did a money task in their fourth week (`evidence/2026-10-12-v2-query-validation.md:89-99`). A tap
answer also cannot say *why*. It can only pick from our list, and our list may be wrong.

**Goal:** 5–8 short conversations, each 20–30 minutes, with people who logged once and stopped. They tell you what
they were trying to do, what happened next, and where Stash lost them. They also check whether the card's two answer
lists are the right ones before stage 2. Backlog item H3 ("itemised logging is a habit for very few") is the
decision they feed (`06-improvement-backlog.md:309-321`).

### Who

- Real accounts (not internal, not anonymous) with one logged expense and no money task since. Thirty days gives too
  few people once you allow for no-replies, so use the last 90 days.
- Adults only. The app allows 13–17-year-olds with a parent's consent (`PRIVACY_POLICY.md:201`). Do not interview
  under-18s.
- Skip anyone who turned off lifecycle email (`notify_lifecycle_email`,
  `supabase/migrations/20260615000000_lifecycle_push.sql:26`, `:78-81`) or has deleted their account.
- Optional: one or two people who did come back, for contrast.
- You pull the list yourself, read-only, in Supabase. Names and emails stay there. They never go into this repo, the
  evidence folder, PostHog or any AI session.

### Recruit without spamming

- **One** personal, plain-text email from you, from the support address. Not the lifecycle drip, not a push, not an
  in-app banner, and not the feedback card (it collects no contact details).
- Never mention what they logged or how much.
- Invite in small batches and stop once 5–8 are booked. Send at most one gentle follow-up after about a week, then
  never contact that person about it again.
- Offer a small thank-you, the same for everyone and given whatever they say. A gift voucher is simpler than Pro time.
- Let them choose: video, phone, or a text chat for anyone who prefers not to talk.

**Email shape** (keep it this short): who you are; "you tried Stash once and I'd love to understand what didn't work";
20–30 minutes; the thank-you; "no prep, nothing to sell, you can say no"; one booking link.

### Consent

- Before the call, in writing: the purpose; what is recorded (audio or screen only if they agree); who sees it (only
  you); how long you keep it (choose a period, for example deleting recordings once notes are written, and stick to
  it); that they can stop at any time; and that saying no changes nothing about their account.
- At the start of the call: ask again, and only then start recording.
- Ask them **not** to show real balances or bank details. For the task, use made-up amounts. If something real
  appears anyway, do not write it down.
- Notes use P1–P8, never names. Keep the name-to-P list separately and delete it when the round ends.
- Check that the privacy policy covers emailing users for research. If it does not, update it or get legal advice
  first (`LEGAL_REVIEW.md`).

### The session (about 25 minutes)

1. **2 min, set-up.** Consent. "There are no wrong answers. We're testing the app, not you."
2. **10 min, their story.** Past behaviour only. Never "would you…".
   - "Take me back to the day you installed Stash. What was going on with money then?"
   - "What were you hoping it would do for you?"
   - "Walk me through the first expense you logged. What happened right after?"
   - "The next time you spent money, what did you do?" (Notes app, banking app, nothing?)
   - "What got in the way of opening it again?" Do not offer reasons; let the silence work.
   - "How do you keep track of money now?"
   - "How did you first hear about Stash?"
3. **10 min, a task on their own phone, thinking aloud.** "Log a coffee you bought this morning, say £3.50." Then:
   "Find how much you have left to spend this week." Watch, do not help, and note every pause and wrong tap.
4. **3 min, check our lists.** Show the two cards from section 1 as screenshots. "Which answer fits you best? What's
   missing?"
5. **1 min, close.** Thank them, send the voucher, and ask whether you may contact them once more if a follow-up
   question comes up.

**Avoid:** leading questions ("Was it too hard?"), pitching or explaining the app, defending a design, and asking
about future intentions.

### Afterwards

- Write a one-page note within 24 hours. Tag each line: what you watched happen [OBS], what they said [SELF], and
  your reading [HYP].
- After 5 sessions, synthesise. Name the top three reasons people stopped, as counts ("3 of 5"), never percentages.
- If several people picked "Something else" or named a missing answer, change the answer list before stage 2. That
  is a code change plus a `question_v` bump (`lib/feedbackPrompt.ts:39`), and it ships in an update.
- Feed the findings into the weekly review (`05-weekly-review.md`) and the backlog (`06-improvement-backlog.md`).

---

## Sources

- Code: `lib/feedbackPrompt.ts`, `components/FeedbackPromptCard.tsx`, `constants/i18n/feedbackPromptStrings.ts`,
  `supabase/manual/feedback_prompt_v1.sql`, `lib/featureNudges.ts`, `lib/analyticsBus.ts`,
  `lib/analyticsCatalogue.ts:303-339`, `:637-686`, `components/PromoBanner.tsx:117-124`,
  `components/ScreenOverlay.tsx:155-172`, `components/ExpenseLoggedToast.tsx:59`, `:193-207`,
  `components/QuickExpenseModal.tsx:594-655`, `:723-729`, `:748-787`, `:864-869`, `app/_layout.tsx:1117-1118`,
  `:1327-1335`, `app/scan-expenses.tsx:312-321`, `components/AIWhisper.tsx:307-312`,
  `hooks/useReceiptExpense.ts:3-6`, `context/LanguageContext.tsx:121-125`, `scripts/posthog/lib.cjs:175-177`,
  `:467-470`.
- Tests: `__tests__/feedbackPrompt.test.ts`, `__tests__/feedbackPromptCard.test.tsx`,
  `__tests__/screenOverlayBusySurface.test.tsx`, `__tests__/featureNudges.test.ts:136-180`.
- Design: `design/final_design.md` §A.3 (`:194-208`), §E (`:466-508`), §G (`:633-634`, `:657`); superseded parts of
  `design/platform.md` and `design/metrics.md` (section 12).
- Evidence: `04-baseline-2026-10-11.md:203-207`, `:241-251`; `evidence/2026-10-12-v2-query-validation.md` §1, §5, §8;
  `01-audit-2026-10-11.md:108`; `02-measurement-plan.md:569-581`, `:878`; `06-improvement-backlog.md:309-321`.
