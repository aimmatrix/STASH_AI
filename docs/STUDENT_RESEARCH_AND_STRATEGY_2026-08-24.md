# Student Money Research & Product Strategy

**Date:** 2026-08-24
**Status:** Research complete. Recommendation pending build approval.
**Scope:** Five rounds of primary/secondary research into UK student money behaviour, an adversarial falsification pass, and a codebase reality check against STASH_AI.

---

## TL;DR

1. **Students already budget.** 93% say they do. The failure is not discipline — it's that the money doesn't reach. Any feature that tells a student "you overspent on groceries" is telling them something they already know and cannot fix.
2. **Three unrelated populations independently asked for the same missing feature:** a forward balance projection built from known recurring transactions. Nobody in the UK market currently ships it well.
3. **The international-student thesis was tested and falsified.** Their problem is institutional access, not forecasting. Do not build Arrival Mode.
4. **The forecaster is genuinely net-new, but it's a layer on an existing screen, not a new screen.** All inputs already exist in the codebase.
5. **The best thing for students is not a student product.** It's finishing the forecaster (which serves paying users too), giving the already-shipped Runway feature a student-shaped entry point, and fixing the tone rules that drive shame-avoidance churn.

---

## 1. Research corpus

| Batch | Focus | Method | Yield |
|---|---|---|---|
| 1 | Secondary — UK student finance landscape | Web search + fetch | Strong quant |
| 2 | Raw voice — r/UniUK, The Student Room | Chrome MCP scrape | Strong verbatim |
| 3 | Competitive — r/UKPersonalFinance app threads | Chrome MCP scrape | **Highest value** |
| 4 | International students | Web search + fetch | Strong, distinct segment |
| 5 | Adversarial falsification of the international thesis | Chrome MCP, falsification-first | **Killed a build** |

### Sources that worked
- r/UniUK, r/UKPersonalFinance (Chrome MCP)
- The Student Room (single thread, t=2390225)
- ONS "Student Voices: experiences of the rising cost of living"
- Blackbullion *Student Money & Wellbeing 2026* (2,020 students)
- Save the Student *National Student Money Survey 2025*
- Trustpilot: Wise (299k reviews), Housing Hand (1,707), UK Guarantor (59)

### Sources that were blocked (do not retry without a logged-in session)
- **TikTok** — canvas-rendered, comment panel does not expose text to scraping. Confirmed failure twice.
- **WhatsApp / Telegram pre-arrival cohort groups** — private, invite-only. Flagged as the single richest source for international students and structurally unreachable.
- **Facebook nationality-and-city groups** — login-walled.
- **savethestudent.org, thestudentroom.co.uk** (most URLs) — HTTP 403 to WebFetch; Chrome MCP worked for some.
- **r/UniversityUK** — zero results; likely inactive.
- The Student Room forum ID 187 is now "Mobile phones." Forum IDs have been reshuffled — use on-site search.

---

## 2. The numbers

### Domestic students (UK, 2025–26)

| Metric | Figure | Source |
|---|---|---|
| Avg monthly income students have | £505 | Blackbullion 2026 |
| Avg monthly income students need | £919 | Blackbullion 2026 |
| Avg monthly shortfall | £421 | Blackbullion 2026 |
| Avg monthly shortfall (alt. methodology) | £502 | Save the Student 2025 |
| Avg monthly maintenance loan | £640 | Save the Student 2025 |
| Avg monthly living costs | £1,142 | Save the Student 2025 |
| Worried about money | **88%** (6-year high) | Blackbullion 2026 |
| Money worries harming mental health | **63%** (up from 54%) | Blackbullion 2026 |
| Loan does not cover living costs | 58% | ONS |
| Loan *only just* covers living costs | 25% | ONS |
| Too hungry or cold to study | 57% | Blackbullion 2026 |
| Skipping meals to save money | ~60% | Save the Student 2025 |
| Cut back on food and essentials | 65% | ONS |
| Took on additional debt | 30% | ONS |
| Reported worsened mental health | 46% | ONS |
| Considered pausing studies | 21% | ONS |
| Work 30+ hrs/wk alongside full-time study | 10% | Blackbullion 2026 |
| Work 10+ hrs/wk | 38% | Blackbullion 2026 |
| Wished for better financial education pre-uni | 71% | Save the Student 2025 |
| Don't know when overdraft must be repaid | 41% | Blackbullion |
| Have hit their overdraft limit | 23% | Blackbullion |
| Use BNPL | 29% | Blackbullion |
| Have been late on a BNPL payment | 20% | Blackbullion |
| Not made aware of bursaries/grants | 38% | Blackbullion |
| Received a hardship payout | 13% (avg £1,271) | Blackbullion |

### Distribution signal
Students get money advice from: **parents 57%**, money-advice sites 51%, at least one social platform 42%, **TikTok 18% — now outranking their own university's money advisers at 16%.**

### International students

| Metric | Figure |
|---|---|
| UKVI proof-of-funds requirement (2026) | £1,171/mo outside London, £1,529/mo London |
| Term-time work cap (visa condition) | 20 hrs/week |
| Cut or skipped meals in past 30 days | 75% (20-person interview study, 2025) |
| Went a full day without eating | 20% (same study) |
| Destitute or at risk of destitution | 56% (survey of international students) |
| Public funds access | **None** — "no recourse to public funds" visa condition |

---

## 3. Verbatim voice

> *"Some days I really don't eat at all."* — Ryan, 18 (ONS)

> *"When it was really cold, instead of putting the heating on I just went to the library."* — Ryan, 18 (ONS)

> *"I didn't have the money to pay for that anymore. So I got myself deeper into debt."* — Ella, 26 (ONS)

> *"Last year it wasn't that much of an issue. This year we are counting every penny."* — David, 34 (ONS)

> *"I have no one to rely on when it comes to expenses."* — Imran, 21 (ONS)

> *"It's bold to assume that your parents would help. Not everyone's parents are nice."* — Ellie, Durham

> *"The student finance system has let me down."* — Ellie, Durham

> *"I think and worry about money and budgeting every day."* — Blackbullion respondent

> *"I know support exists, but the process feels overwhelming when you're already stressed."* — Blackbullion respondent

> *"Despite my best approach to budgeting... I found myself facing hunger and anxiety."* — international grad student, 2025 interview study

> *"Paying for six months upfront because there was no guarantor was just too expensive."* — student who left Iran for Leicester

> *"Existing tools treat me like a real adult, when I'm only pretending."* — CS student writing a budgeting-app spec

---

## 4. Findings by segment

### 4.1 Domestic students — a timing problem wearing a shortfall costume

The single most-upvoted current r/UniUK post was not from someone short for the year. She had the money; it just wasn't there when rent was due. Maintenance loan lands in **three lumps**; rent — especially private city accommodation — is due in two or three uneven, front-loaded chunks that don't line up.

> *"I will have £17 to my name until October 27th."*

That reads as poverty. The actual gap was a ~5-week mismatch.

**Key observations:**

1. **The emotional spike outpaces the maths.** *"I genuinely want to cry," "so scared," "thinking of dropping out"* — for a problem that resolves into a spreadsheet exercise once someone breaks it down. The OP edited her own post hours later: *"now realise I was panicking while writing this."* The panic is downstream of nobody showing her the numbers, not downstream of the numbers.

2. **Nobody had a tool.** In a 100+ comment thread, every single helpful reply was a human doing the calculation by hand. Not one person said "put it in [app]."

3. **The highest-leverage advice found anywhere in this research:** *ask the accommodation office to re-time the payment schedule.* Free, often granted, and it essentially never occurs to students as an option.

4. **The overdraft is the de facto safety net and is treated as normal.** Dozens of independent commenters volunteered *"I lived in mine the whole three years"* as reassurance, not confession. Live disagreement about whether it's smart (0% interest, treat as a £2–3k float) or a trap (people still paying off 5+ years post-grad) — but nobody disputes it's universal.

5. **A peer-taught shadow economy of tactics:** Olio (free surplus supermarket food), food banks via a **GP social prescriber** (notably *not* means-tested — most students don't know this), Vinted resale, zero-hours catering/agency work, bank-account switching bonuses (£100–200), "beermoneyuk" side-income forums, university hardship funds, laptop-loan schemes. Dense, specific, practised knowledge nobody official is teaching.

6. **Resentment is aimed at institutions, not at self.** "Criminally high rent," maintenance loans not tied to local rent, a repeated *"it's not very accessible"* refrain even from people managing fine on paper.

7. **Graduate debt dread is a completely separate register.** £80k–120k+ balances, dark humour rather than panic (*"😬😬😬"*), resignation that interest outruns repayment and it'll never clear before write-off. **This is dread, not crisis, and a budgeting tool cannot touch it.**

**The pattern held identically across a 13-year-old TSR thread and a 7-day-old Reddit post.** This is a structural constant, not a cost-of-living moment.

### 4.2 The shame → avoidance → churn loop

Blackbullion's stated barriers to seeking help: shame and self-blame, minimising own need (*"others need it more than me"*), fear of looking irresponsible, admin burden, exhaustion.

This is the **ostrich effect**, and it is the primary documented reason people abandon budgeting apps inside 30 days. Red "over budget" alerts actively trigger it.

Blackbullion's own design guidance: **"design for exhausted users."**

Supporting design research:
- **Weekly check-in beats daily tracking** — daily checking increases anxiety.
- Every purchase carries social weight for a student (skipping a round = social exclusion), so pure-discipline framing fails.
- **Cleo went viral on TikTok in 2024** on personality-driven, non-judgemental tone and became one of the most-downloaded finance apps among 18–25s. That's the tonal benchmark.

### 4.3 International students — a different product entirely

**The reframe:** domestic students have a shortfall. International students **arrive with the money** (visa rules force them to prove it) and still end up hungry. Their problem is **access, timing, and the total absence of a safety net.**

- **Fixed costs eat everything before food.** One student: $900 rent + $600 health insurance leaves almost nothing. When funds run short, food is sacrificed first — rent and course fees come first.
- **The first 6–8 weeks are the crisis.** No UK bank account → no wages, no direct debits, some landlords refuse you. Proof of UK address is the hardest hurdle. Money exists; it's in the wrong country.
- **Income is capped by law** at 20 hrs/week term-time. They cannot work their way out of a shortfall.
- **No recourse to public funds.** Claiming most benefits **breaches immigration conditions.** University hardship funds are often gated to year 2+, and require proving you made "reasonable provision" — with many rejected precisely because they'd already proven sufficient funds for the visa.
- **Two currencies, one budget.** Families plan for tuition, underestimate hidden costs, and don't model FX volatility across a multi-year programme. Nigerian students face specific delays via the Form A process, sometimes landing in university debt recovery through no fault of their own.
- **Tone matters more here.** Family sacrificed for this; admitting hardship reads as failing them, not just failing at budgeting.

#### The guarantor wall — live, current, and worsening

The **Renters' Rights Act capped advance rent at one month from 1 May 2026**, closing the "pay 6 months upfront instead of having a UK guarantor" workaround international students relied on.

> *"The old trick of demanding 6 months or a full term upfront (which screwed over international students especially) is now unenforceable."* — r/UniUK, ~30 Jul 2026

> *"As a student it's become a bigger nightmare to rent now. Referencing companies are stricter and ask more invasive questions to us and guarantors. All agencies want physical viewings (so very difficult if you're abroad)."* — organic top comment, same window

**Housing Hand Trustpilot, 19 Aug 2026** — postgraduate international student rejected as guarantor client **the day before move-in**, after 4 weeks of apparent approval:

> *"They pulled out at the last minute on a technicality… left us homeless."*

Housing Hand's own reply confirms it as **policy, not a fluke**: tenancies must have ≥3 months remaining on the course, and a student visa restricting work to part-time disqualifies the professional route. **Short-course postgrads structurally qualify as neither student nor working professional.** That is a category of applicant the guarantor model does not fit.

The failure mode is not "can't find a guarantor" — it's **"found one, got strung along for weeks, rejected at the worst possible moment on a technicality."**

---

## 5. Competitive landscape

### 5.1 The convergent finding — forecast / calendar view

**Three separate people, unprompted, in an r/UKPersonalFinance thread titled "Alternatives to Emma Budgeting app?" (95 comments, general population, nothing student-specific):**

- *"Was a MoneyHub user before and have switched over to LifeStage Money… The only thing I have missed from Money Dashboard… is the calendar view…"* — Mirish87
- *"Aren't you talking about the forecast tool?"* — Creative-Job7462
- *"On Money Dashboard it would take into consideration all your regular transactions"* — Mirish87, confirming the exact mechanic: **project balance forward using known recurring transactions, not just show history**

Nobody was asked "what feature do you want." They volunteered it while answering "what should I switch to." **That is revealed preference in a switching decision — a stronger signal than a feature request.**

This is the same gap the r/UniUK panic thread exposed from the opposite direction: 100 people doing forward balance maths by hand because no tool did it.

### 5.2 Switching blockers named unprompted by an actively-evaluating user

The thread OP listed what stopped them adopting LifeStage Money:
1. Can't **exclude a transaction while keeping it visible**
2. Can't **split one transaction across two categories**
3. Can't **change a transaction's date** — *"Once my Barclaycard transaction clears, it sets the date as the date it cleared (not when I tapped)"*

These are not nice-to-haves. They are stated reasons a purchase didn't happen.

### 5.3 Open banking is a category-wide weak point

GoCardless changed policy and broke free integrations; TrueLayer costs money; an open-source dev abandoned adding UK bank sync entirely: *"the EU have but us in the UK are screwed."* **Reliable sync is a differentiator, not a given.**

### 5.4 Other competitive intel

- **Emma is named unprompted for manipulative marketing** — someone quoted its ad hook back mockingly (*"you're paying for 12 subscriptions here…"*) as ragebait. Useful anti-pattern.
- **Manual vs. automatic entry is a live philosophical split.** Some power users insist manual entry builds awareness; others refuse anything requiring it. Good default + easy manual override satisfies both.
- **Price tolerance is real but justification-sensitive.** YNAB ~£80/yr, LifeStage ~£15/mo, Emma ~£22/yr promo to £40+/yr list. The recurring question is *"can I justify this as ROI"* — **not** "is this too expensive."
- **Brand confusion is a positioning opening.** Money Dashboard → MoneyHub → LifeStage Money is one lineage and users can't track it (*"Ah I thought MoneyHub died!"*). There is a displaced cohort with an established workflow, actively looking, who don't know where their tool went.

### 5.5 Direct student competitor: Shortfall (iOS, UK)

Free, student-only, no account required, local-only storage. Features: monthly shortfall calculation, bursary matching, subscription audit, student discount finder, hardship/food-bank routing, application tracker.

**Weakness:** no bank linking, no AI, no personality, one review, no community. It's a spreadsheet with a UI, not a financial companion.

### 5.6 Institutional endpoint

**StepChange** (UK debt charity) is the named last-resort step people take once they stop *"burying my head in the sand."* Worth an in-app handoff rather than pretending Stash solves a debt spiral.

---

## 6. What was falsified

**The thesis:** international students hit a 6–8 week access crisis on arrival and would pay for a forecaster + pre-arrival "Arrival Mode."

**Verdict: dead on mechanism.** A falsification-first research pass killed it.

1. **A free playbook already exists and surfaces on the first ask.** HSBC international account (openable before landing), or Monzo+Wise, sometimes Revolut. Answered confidently within hours on r/UKPersonalFinance.
2. **Wise's aggregate numbers don't support "broken."** 299k reviews, 4.3/5, 80% five-star. Most recent student-tagged review (16 Aug 2026) is an unprompted parent testimonial about supporting three sons through university.
3. **Guarantor services aren't broken as a category** on paper — Housing Hand 3.7/5 over 1,707 reviews, 70% five-star.
4. **The real failure mode doesn't match the mechanism.** Every acute story was *"the money was there, I knew exactly when I needed it, and a third party held it up."* Nobody said *"I didn't realise I'd run low."* A forecast chart does nothing for a frozen Wise transfer or a guarantor rejecting you the day before move-in.

**There is a real minority failure mode** — compliance/AML holds, account restriction, transfer delays — that lands specifically on people funded by a parent abroad, i.e. definitionally every international student. Dated Wise student-tagged reviews: *"Delayed refund left me homeless in the UK"* (20 Jul 2026), *"Account closed unexpectedly"* (10 Jan 2026). **But Stash cannot unstick an AML hold.** Not our problem to solve.

### Process note
The forecaster had three supporting legs. Only two were ever evidence (domestic students, UKPF power users). **The international leg was inference** — batch 4's student voice was about hunger, fixed costs, guarantor walls and work-hour caps, and the forecaster was extended onto it to fit a pattern already committed to. The falsification removed an inference, not a finding, which is why the other two legs are undamaged.

It also killed a three-week ship deadline driven by a legal change we can't act on. Good outcome.

---

## 7. Open question that research cannot answer

**Would students pay?** Unresolved, and deliberately not inferred.

There is evidence they pay for adjacent things *under duress* — Housing Hand fees (£20–£1,329), £54/month subscriptions, Wise transfer fees. But **paying to remove a hard blocker and paying for a dashboard are different purchase decisions.** No one was found being asked or answering the question.

**Notice where willingness-to-pay evidence *does* exist:** YNAB £80/yr, LifeStage £15/mo, Emma £22–40/yr, plus people articulating "can I justify this as ROI" — from the exact population that asked for the forecaster by name. **The segment with proven WTP and the segment requesting the feature are the same segment.** The segments with the most acute pain have unproven or structurally unlikely WTP.

**This cannot be resolved by more scraping.** Nobody posts "here's what I'd pay for a hypothetical app." It resolves by shipping the forecaster to the existing paying base and watching RevenueCat conversion — a real-money answer instead of a hypothetical one.

> **Note on Blackbullion:** the research the industry reads is published on `business.blackbullion.com` as a gated download aimed at institutions. It's a **B2B sales asset**. Their customer is the university, not the student. Someone with more data than us assessed the domestic student B2C subscription market and routed around it.

---

## 8. Codebase reality check

### 8.1 What already exists

| Capability | Location | Notes |
|---|---|---|
| Safe-to-spend | `lib/safeToSpend.ts`, `utils/payCycle.ts` | **Backward-looking.** Reconciles cycle spend vs budget ÷ days remaining |
| One-day lookahead | `projectedTomorrowAllowance` | Only forward math that exists |
| Charge-day smoothing | `lib/safeToSpend.ts` | Reclassifies subscription charges off "today" so they don't crater the daily figure |
| **Runway (lump-sum countdown)** | `lib/runway.ts`, `20260728140000_runways.sql` | *"I have £120, make it last until the 15th."* **Already shipped, late July 2026** |
| Calendar view | `app/(tabs)/calendar.tsx` | Already projects subscription billing dates forward (`MAX_BILLING_PROJECTIONS = 400`). **Has the dates, missing the balance line** |
| Recurring detection | `supabase/functions/_shared/subscriptionDetection.ts` | Keyword + cadence matching, BNPL-aware |
| `subscriptions` table | — | `amount`, `cycle`, `billing_day`, `next_billing_date`, `is_bnpl`, `bnpl_installment_count` |
| `obligations` table | `create_obligations_engine.sql` | `next_due_date`, `frequency`, `associated_pot_id`, `reminder_lead_days` |
| **Live open banking** | `supabase/functions/truelayer-cron-sync/index.ts` | **TrueLayer, hourly sync.** Real accounts, balances, transactions |
| Balance source of truth | `manual_wallet_balance` | `current_account_balance` **confirmed dead** |
| Liquid cash derivation | `deriveLiquidCash` in `lib/safeToSpend.ts` | Home-currency transaction accounts only |

### 8.2 Notable

- **Runway already exists.** "Runway Mode" was proposed during this research as a new idea; it shipped in late July. A reminder to check the codebase before reasoning from research.
- **TrueLayer is live** — this is the exact thing UKPF said the category can't do. It is an unadvertised moat and appears nowhere in current positioning.
- **Two overlapping recurring tables.** `subscriptions` (primary, live) and `recurring_payments` (AI-detected from statement scans, sidelined). The forecast must pick one — probably `subscriptions`. Consider deleting the other if genuinely dead.

### 8.3 The three switching blockers — all missing

| Blocker | Exists? | Effort | File |
|---|---|---|---|
| Edit a transaction's date | **No** — only amount, merchant, category editable | ~30 min | `components/EditTransactionSheet.tsx`, `lib/transactionEdit.ts` |
| Exclude from budget, keep visible | **No** — no flag on `transactions` at all | 4–6 hrs | schema + all budget queries + UI toggle |
| Split one transaction across categories | **No** — Split Bill splits between *people*, unrelated | 3–5 days | new `transaction_splits` table + budget recalc |

The date-edit gap is a genuine data-fidelity bug, not just competitor parity: **it will hit every TrueLayer-synced user** whose card stamps clearing date rather than tap date.

---

## 9. Recommendation

### 9.1 Build: the forecaster, for the users you already have

Not a student product. Not a student mode. Not a seasonal deadline.

**Slice one:**
1. `lib/balanceForecast.ts` — pure, testable, no I/O. Iterate day-by-day from today to N weeks out, applying `subscriptions.next_billing_date`, `obligations.next_due_date`, and remaining daily budget.
2. **Balance line overlaid on the existing calendar** (`app/(tabs)/calendar.tsx`) — the screen and the projected dates already exist.
3. **Zero-date detection** — the exact day the line crosses zero.
4. **Date-edit fix** (~30 min) and **exclude flag** (4–6 hrs) — together under a day, and they're the difference between "I evaluated it and switched" and "I evaluated it and didn't."

**Skip:** split-across-categories. Highest cost, lowest frequency, touches budget recalc everywhere.

**Two design constraints:**
- **Pick one recurring table.** Resolve `subscriptions` vs `recurring_payments` before building on either.
- **Confirmed zero-date vs. a ±N day zone.** Manual wallet is predictable; linked-account income isn't. Given everything documented about shame and avoidance, **a confidently wrong "you run out Tuesday" is worse than an honest range.**

**Why this and not a student build:** the forecaster is requested by name by the only segment with proven willingness to pay, serves the acute student case as a side effect, and answers the open WTP question with real RevenueCat data instead of inference.

### 9.2 The best thing for students specifically

> The most inclusive thing is not a segregated student mode — it's making the default product work for the student case, because a student who opens a "student version" has already been told they're a special case.

Four moves, in order of leverage-per-hour:

**1. Give Runway a student-shaped entry point. (Near-zero build.)**
`lib/runway.ts` already does lump-sum countdown budgeting — *"I have £120, make it last until the 15th."* That is precisely the maintenance-loan cadence problem, already solved, already shipped. Students don't know it exists and don't know it's for them. **This is a discovery and positioning problem, not a build problem.** Detect a large termly deposit → offer Runway.

**2. Make the forecaster loan-cadence aware. (Small delta on slice one.)**
Money arrives 3× a year; costs are weekly. The documented #1 failure is a **timing mismatch misread as a shortfall.** *"You have £109/week, here's the week you hit zero, here's the overdraft cushion you'd need"* — that's the exact calculation 100 people did by hand in a comment thread. Show it on day one.

**3. Ship the accommodation re-timing nudge. (Tiny.)**
The single highest-leverage piece of advice found in all five research batches: **ask the accommodation office to re-time the payment schedule.** Free, frequently granted, essentially never occurs to students. Trigger it when a large rent payment is due *before* the next expected loan instalment — **proactively, before the panic, not after.**

**4. Fix the tone rules. (Content, not engineering.)**
- **Never red "over budget" alerts for this cohort.** That triggers the ostrich effect, which is the documented #1 cause of 30-day abandonment.
- **Model the overdraft as a cushion, not a warning.** Students already treat it as a 0% float. Include it in the runway figure rather than acting shocked. The intervention moment is years later, not now.
- **Never merge the two emotional registers.** Day-to-day cash stress (*"£17 until the 27th"*) is solvable → calm, practical, numeric. Graduate debt dread (£80–120k, resignation) is structurally unsolvable → never raise total loan balance while someone's asking about grocery money.
- **Weekly check-in cadence, not daily.** Daily checking increases anxiety.
- **Cleo is the tonal benchmark; Emma's ragebait is the anti-pattern.**

**Optional, cheap, high-goodwill:** a peer-framed tactics list — Olio, **GP social-prescriber food banks (not means-tested — most students don't know this)**, Vinted, bank-switch bonuses, hardship funds, laptop-loan schemes. Framed as *"students in your situation do this"*, borrowing the peer credibility that makes the Reddit threads work. This is content, not product.

### 9.3 Do not build

| Item | Why |
|---|---|
| **Arrival Mode / international forecaster** | Falsified. Mechanism doesn't match. |
| **Multi-currency net position as a student play** | Wise handles it — 80% five-star. Not a validated pain point. |
| **Guarantor product** | Real market gap (short-course postgrads fit neither category), but it's not a money app. |
| **"Will my transfer clear" tool** | Correctly identified, genuinely not ours. We cannot unstick an AML hold. |
| **Bursary / hardship-fund database** | Heavy per-university data build, domestic-gated, and international students are *rejected precisely because they proved visa funds*. Previously pitched here as "highest £-per-tap" — **retracted.** |
| **Family Monitoring aimed at students** | Doubly contraindicated. Domestic: fear of parents finding out drives the shame loop. International: admitting hardship = failing the family who sacrificed. |
| **Split one transaction across categories** | 3–5 days, lowest frequency of the three blockers. |
| **Any debt-spiral coaching** | Hand off to StepChange on a defined trigger (maxed overdraft + multiple late BNPL). Don't let Solon attempt an unsolvable problem. |

---

## 10. Hard compliance guardrails

**These are not tone preferences. Getting them wrong causes real harm.**

1. **Never route an international student toward benefits or public funds.** Student visas carry "no recourse to public funds." For a domestic student this is a helpful feature; for an international student it is advice that **breaches a visa condition.**
2. **Never suggest "pick up more shifts" to an international student.** Term-time work is legally capped at 20 hrs/week. Plan around a hard income ceiling, not an open-ended nudge.

Both must be **gated at the source**, not handled in Solon's tone layer.

---

## 11. Follow-ups not chased

- Revolut Trustpilot (448k reviews, 4.7) — named in the falsified thesis, never checked. Low value now.
- One genuine YouTube comment-DOM attempt — may render differently from TikTok; never tested.
- r/Indians_StudyAbroad, r/studyAbroad, r/IndianStudentsAbroad — existence/activity unconfirmed.
- Flywire, Convera, Western Union Business on Trustpilot.
- **Flatmate / split-bill money conflict** — maps directly onto the shipped Split Bills feature. *Worth doing — it's a live-product audit, not hypothetical.*
- **r/UKPersonalFinance family-money-control threads** — maps onto Family Monitoring. *Worth doing, same reason.*
- BNPL/Klarna-specific threads — skip; solid quant already exists (29% use, 20% late).

---

## 12. Next step

Write and execute the plan for slice one: `lib/balanceForecast.ts` + balance line on the existing calendar + zero-date detection + the two cheap transaction-edit fixes.

Gate: `tsc` + lint + jest green, then simulator verification.
