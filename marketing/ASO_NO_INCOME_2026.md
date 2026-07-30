# ASO — "Works Without a Paycheck" positioning

**Date:** 2026-07-28 · **Owner:** Ammad · **Applies in:** App Store Connect (owner action — nothing here is applied automatically)
**App:** Stash AI · App Store ID `6760971684` · current live listing name: *Stash AI: Finance Tracker*

---

## ⚠️ SHIP GATE — read before applying any of this

Checked against the live store listing on 2026-07-28 via the iTunes lookup API:

| | |
|---|---|
| **Live App Store version** | **2.0.8**, released 2026-07-03 |
| Repo version | 2.1.2 |
| Income Mode, Make It Last (runway), Goal Priority, Money Events, Get Money hub | **built, not yet released** — they are on the `feat/income-mode-copy` line, not in any binary a user can download |
| Social Challenges | **not built at all** (Prompt 8 has no code in the repo) |

**Do not apply the subtitle/keyword/screenshot changes below until a build containing Make It Last is live on the App Store.** Apple rejects metadata describing functionality the reviewed binary doesn't have, and more importantly the whole positioning collapses if someone downloads on the promise of a daily number and can't find it.

Order of operations: ship the build → confirm the live version bumped via the lookup API → then apply metadata → then run the content plan.

---

## 1. Positioning in one line

Every competitor's onboarding asks "what do you earn?". Ours asks "how does money reach you?" — and *"it just appears sometimes"* is a first-class answer. The searchable consequence of that: we can own **student / pocket money / make it last** queries that salary-shaped apps structurally can't serve.

---

## 2. Subtitle options (≤ 30 chars)

Apple counts characters including spaces. All three verified below the cap.

| # | Subtitle | Chars | Keyword value it adds | Best when |
|---|---|---|---|---|
| **A** | `Make your money last longer` | 27 | *make, money, last, longer* | **Recommended.** Leads with the outcome, indexes the exact "make money last" phrase, offends nobody with a salary. |
| **B** | `Student money app that lasts` | 28 | *student, money, app, lasts* | If the first push is uni-focused (freshers, loan-drop weeks in Sept/Jan/Apr). Narrower but higher intent. |
| **C** | `No job? Make your money last` | 28 | *job, make, money, last* | Boldest, matches the landing page and ad creative exactly. Highest scroll-stopping power, slightly lower keyword breadth (spends 8 chars on "No job?"). |

**Recommendation: A as the default, C as the A/B challenger during any paid or creator push** — C's phrasing matches the `/no-job` page and the TikTok hooks, so ad-to-store continuity is tighter for a campaign window.

### App name
Leave as **`Stash AI: Finance Tracker`** for now. "Finance Tracker" is doing real generic-search work, and renaming resets some of the ranking history. Revisit only if subtitle B wins convincingly.

---

## 3. Keyword field (≤ 100 chars)

Rules applied: comma-separated, **no spaces after commas** (wasted characters), no plurals where Apple already stems, and **no word repeated from the app name or subtitle** — Apple indexes name + subtitle + keywords together, so repeating is pure waste.

### Primary — pairs with subtitle A (`Make your money last longer`)

```
student,pocket,loan,budget,broke,uni,skint,allowance,spending,tracker,save,teen,cash,daily,stretch
```

**98 characters.** Excludes *make, money, last, longer* (already in the subtitle) — note `tracker` IS in the current app name, so if you keep that name, swap `tracker` for `weekly`:

```
student,pocket,loan,budget,broke,uni,skint,allowance,spending,weekly,save,teen,cash,daily,stretch
```

**97 characters.** ← **use this one while the name still contains "Tracker".**

### Alternate — pairs with subtitle B (`Student money app that lasts`)

```
pocket,loan,budget,broke,uni,skint,allowance,spending,tracker,save,teen,cash,daily,stretch,grant
```

**96 characters.** Drops `student` (now in the subtitle), gains `grant`.

### Why these words

| Word | Reasoning |
|---|---|
| `student`, `uni`, `loan`, `grant` | The loan-drop cohort. Highest-intent segment we can actually serve better than anyone. |
| `pocket`, `allowance`, `teen` | The under-18 / family-money cohort. Low competition, and Income Mode genuinely supports it. |
| `broke`, `skint` | How the audience actually searches. `skint` is UK-specific and nearly uncontested. |
| `stretch`, `daily`, `last` | The Make It Last mechanic in the audience's own words. |
| `budget`, `spending`, `save`, `cash` | Table-stakes category terms; we still need to appear for the generic search. |

### Words deliberately **not** used
`salary`, `payday`, `paycheck`, `income`, `bills`, `mortgage`, `invest` — wrong audience, and they'd contradict the positioning. `challenge` / `friends` — the challenges feature isn't built (see ship gate).

---

## 4. Screenshot copy

**Rule for this set: the first screenshot leads with the daily number, not a budget, not a dashboard, not a chart.** The number is the thing nobody else has and the thing the whole funnel promises.

### Screenshot 1 — the hook (this is the one that converts)
> **"£10.91 today."**
> *That's what £120 over 11 days actually means.*

Alt caption if the shorter line tests better: **"One number. Every day."**

### Screenshot 2 — the setup
> **"Two questions, then you're done."**
> *How much have you got? When does it need to last until?*

### Screenshot 3 — the recalculation (the "aha")
> **"Spent £25 last night? Today already knows."**
> *Every number updates the moment you log something.*

### Screenshot 4 — income mode
> **"'It just appears sometimes' is a real answer."**
> *Pocket money, loan drops, gig cash — pick what's true.*

### Screenshot 5 — the finish
> **"You made £120 last 11 days."**
> *And it tells you where it went when you don't.*

### Screenshot 6 — goals / events
> **"£15 a week and the festival's covered."**
> *Mark what matters most and Stash puts spare money there first.*

### Screenshot 7 — Get Money
> **"When the problem isn't the spending."**
> *What's worth selling, what you can claim, what's actually worth your time.*

**Capture rules (non-negotiable):** real app states only, on a real device/simulator, with realistic amounts. No mocked-up screens, no numbers that the app's own maths wouldn't produce. If a screen needs a runway to exist, create one and spend against it first.

---

## 5. Promotional text (170 chars, changeable without review)

Use this to run the seasonal angle without resubmitting:

- **Freshers / loan-drop weeks (Sept, Jan, Apr):**
  > `Loan just dropped? Tell Stash the amount and the date it has to reach — it works out what you can spend today, and updates every time you log something.` (152)
- **Evergreen:**
  > `No salary? No problem. Tell Stash what you've got and how long it has to last. You get one number a day, and it recalculates the moment you spend.` (146)

---

## 6. What to measure after applying

| Metric | Where | What good looks like |
|---|---|---|
| Impressions on `student`/`loan`/`skint` terms | ASC → App Analytics → Search | Any non-zero movement; these are new for us |
| Product page conversion rate | ASC → App Analytics | Baseline first — take a 7-day reading BEFORE applying |
| `onboarding_money_sources_selected` (`derived_mode` prop) | PostHog (project 156279) | % of new users choosing non-salary modes — this is the real proof the positioning is pulling the right people |
| `runway_created` → `runway_completed` | PostHog | Activation quality; a high create-rate with no completions means the hook works but the feature doesn't |

Segment everything by `income_mode` — Prompt 1 added it to `identifyUser` person properties precisely so this comparison is possible.

---

*Claims in this document map to shipped features — see `NO_INCOME_CLAIMS_TABLE.md`.*
