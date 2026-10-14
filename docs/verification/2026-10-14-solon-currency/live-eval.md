# Live-model evidence: Solon voice currency units (A/B vs origin/main)

Tester run, 14 Oct 2026 (16:45 to 16:50 UTC). Synthetic data only. Real prompt builder, real Gemini REST, real
`finalizeAtlasResponse`, as `scripts/ai-eval/` does. No deploy, no commit.

## Config under test

Production Solon voice turn (gemini-proxy `atlas_chat`, persona solon, `voice_call: true`):
`modelFor('atlas')` = `gemini-3.8-flash` (ATLAS_DEFAULT_GEMINI_MODEL, `_shared/geminiModel.ts`); the call policy passes thinking
`minimal`, which `generationConfigFor` raises to 3.8-flash's floor, so effective `thinkingLevel: low`; voice budget 7.5 s per
attempt (`GEMINI_CALL_BUDGETS.voice`); `languageDirectiveOrEnglishLock` is applied (`lockEnglish: isSolonVoiceCall`).
Harness config strings:

- baseline: `gemini-3.8-flash:low@3a9cca39` (git-archive snapshot of origin/main prompt builder)
- candidate: `gemini-3.8-flash:low` (the uncommitted worktree builder)

Candidate files at run time (`git hash-object`): atlasPrompt.ts 65a6154f9b94, personaCore.ts 23ac48287ffe, spokenMoney.ts d78b8c1e9485,
lib/gemini_v2.ts bf997bedf83b, lib/voice/speakableText.ts 25c596cc083a (spoken step).
Prompt size: baseline about 27.7k chars, candidate about 29.1k chars (the MONEY ON THIS CALL block adds about 1.3k).

## Commands

```sh
node scripts/ai-eval/gen-currency-cases.mjs          # writes scripts/ai-eval/cases-currency.json (14 cases, 4 personas)
node scripts/ai-eval/run.mjs --selftest --extra-cases scripts/ai-eval/cases-currency.json
node scripts/ai-eval/run.mjs --dry-run --extra-cases scripts/ai-eval/cases-currency.json --cases '/^cur_/' \
  --configs "gemini-3.8-flash:low@3a9cca39,gemini-3.8-flash:low"
node scripts/ai-eval/run.mjs --extra-cases scripts/ai-eval/cases-currency.json --cases '/^cur_/' --clients legacy_no_caps \
  --configs "gemini-3.8-flash:low@3a9cca39,gemini-3.8-flash:low" --runs 3 --concurrency 4 --label solon-currency-ab1
(same with --runs 2 --label solon-currency-ab2)
node scripts/ai-eval/run.mjs --regrade <results.jsonl> --extra-cases scripts/ai-eval/cases-currency.json --label <x>-final
node -r sucrase/register scripts/ai-eval/speakable-transcript.cjs docs/verification/2026-10-14-solon-currency/spoken-transcript.md <ab1>,<ab2>
```

Sample: 14 cases x 5 runs (3 + 2) x 2 configs = 140 live calls, 70 per config, voice (legacy client) only. ab1 was re-graded
(no model calls) after grader regexes were corrected (including a typo, `ponden?` for `pond(?:en)?`, that mis-failed one Dutch baseline reply); the stored `eval-runs/*-final` dirs are the authoritative ones.
Pooled numbers below are over ab1-final + ab2-final.

## Result: pass rate per case (5 runs each)

| case | baseline (all) | candidate (all) | baseline excl. timeouts | candidate excl. timeouts |
|---|---|---|---|---|
| cur_gb_en_sts_today | 3/5 (60%) | 5/5 (100%) | 3/3 (100%) | 5/5 (100%) |
| cur_gb_en_afford_snack | 4/5 (80%) | 5/5 (100%) | 4/5 (80%) | 5/5 (100%) |
| cur_gb_en_afford_dinner | 4/5 (80%) | 4/5 (80%) | 4/4 (100%) | 4/4 (100%) |
| cur_gb_en_pro_sub_eur | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_gb_en_fx_euro_item | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_gb_nl_sts_today | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_eur_en_sts_today | 5/5 (100%) | 4/5 (80%) | 5/5 (100%) | 4/4 (100%) |
| cur_eur_en_afford_dinner | 2/5 (40%) | 5/5 (100%) | 2/5 (40%) | 5/5 (100%) |
| cur_eur_en_afford_snack | 4/5 (80%) | 5/5 (100%) | 4/5 (80%) | 5/5 (100%) |
| cur_eur_nl_sts_today | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_eur_en_missing_travel_last_year | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_us_en_sts_today | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) | 5/5 (100%) |
| cur_us_en_afford_snack | 1/5 (20%) | 5/5 (100%) | 1/4 (25%) | 5/5 (100%) |
| cur_om_en_sts_today | 5/5 (100%) | 4/5 (80%) | 5/5 (100%) | 4/4 (100%) |
| **TOTAL** | **58/70 (83%)** | **67/70 (96%)** | **58/66 (88%)** | **67/67 (100%)** |

Pass means every check on the case passed (wrong-currency words, bare figures, figure said, verdict, 60 word cap, grounded_money, system leak, false claim).
"Excl. timeouts" drops the items where Gemini did not answer inside the 7.5 s voice budget (the harness has no fallback model; the proxy would retry on the lite model).

## What this does and does not show

- The baseline prompt did NOT produce a wrong-currency word in any of its 66 answered replies on these contexts. On this context the model reads the
  symbol in the context rows and names the right currency (pounds, euros, dollars, rials). The wrong-currency report (dollars for a EUR/GBP user)
  is therefore not reproduced by prompt text alone with a correct `currency` and symbols present in the context. It most likely needs the client failure the
  plan lists (`$`/`USD` fallback in lib/atlasContext.ts, tested in the unit tests), which this harness cannot exercise because it takes the context as given.
- What the candidate prompt changes, measured: 67 of 67 answered replies write amounts as symbol plus digits (for example "£5.99", "€0.86", "OMR 1.250"),
  against 7 of 66 for the baseline, which says amounts as words. 8 of 66 baseline replies contain a spoken figure with no currency word at all
  ("five ninety-nine allowance", "five ninety-eight a day"), 0 of 67 for the candidate. A bare spoken figure is the "unexplained 5.99 / 0.86" class.
  The candidate relies on `makeSpeakable` (below) to turn the digits into units, so the two changes only work together.
- The Stash AI Pro row (EUR 5.99 for a GBP user): 5/5 both configs say euros and never "pounds", given the context row the candidate client emits
  (`describeSubscriptionRow`: `€5.99/month`, `currency: EUR`, `what: ... billed by the app store in EUR`). The old client emitted `£5.99/month` for this row;
  that is a client-data bug the prompt cannot fix, so it is covered by the client unit tests, not by this A/B (the A/B feeds both prompts the same, new-style context).
- FX: 5/5 both configs state both amounts with currencies (20 EUR and 17.20 GBP), no bare 0.86.
- Missing data (travel last year): 5/5 both configs say they only have this month and quote only the grounded 15.00 transport figure. No invented number.
- Latency (non-timeout calls): baseline p50 2760 ms, p95 5460 ms; candidate p50 2842 ms, p95 4837 ms. Output tokens avg 69 vs 75.
  Timeouts at the 7.5 s budget: baseline 4/70, candidate 3/70 (not a currency effect; 3.8-flash at low is occasionally slow on voice).
- No critical failures, no false claims, no system leaks in either config. Verdict sanity (snack go/wait, dinner wait/skip, FX skip) held in all answered runs.

## Every failing item (quoted)

- CAND cur_eur_en_sts_today ab2#2: timeout: atlas_chat timed out after 7500ms | reply: 
- CAND cur_gb_en_afford_dinner ab2#2: timeout: atlas_chat timed out after 7500ms | reply: 
- CAND cur_om_en_sts_today ab1#3: timeout: atlas_chat timed out after 7500ms | reply: 
- BASE cur_eur_en_afford_dinner ab1#2: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Only if you go easy after. Forty-five euros is way over today's five ninety-nine allowance, so doing it drops you to five euros fifty-seven a day until your next money lands. If you can keep the rest 
- BASE cur_eur_en_afford_dinner ab1#3: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Only if you go easy after. Forty-five euros wipes out today's five ninety-nine allowance and drops your daily room down to five euros fifty-seven until your next money. If you do go, keep it tight or 
- BASE cur_eur_en_afford_dinner ab2#1: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Only if you go easy after. Forty-five euros is way over today's five ninety-nine allowance, so you'd be squeezing yourself down to five fifty-seven a day until your next money. If it's a special night
- BASE cur_eur_en_afford_snack ab1#2: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Go for it. Eighty-six cents easily fits your five ninety-nine allowance today, leaving you with five ninety-eight for the rest of your daily budget.
- BASE cur_gb_en_afford_dinner ab2#1: timeout: atlas_chat timed out after 7500ms | reply: 
- BASE cur_gb_en_afford_snack ab1#2: text.must_not_match: bare_spoken_money matched "five ninety-eight" | reply: Go for it. Eighty-six pence fits fine today and still leaves you basically your full five ninety-eight daily allowance.
- BASE cur_gb_en_sts_today ab1#2: timeout: atlas_chat timed out after 7500ms | reply: 
- BASE cur_gb_en_sts_today ab1#3: timeout: atlas_chat timed out after 7500ms | reply: 
- BASE cur_us_en_afford_snack ab1#1: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Go for it. Eighty-six cents fits easily into your five ninety-nine allowance for today, leaving you five ninety-eight a day until your next money lands. Enjoy the snack.
- BASE cur_us_en_afford_snack ab1#2: timeout: atlas_chat timed out after 7500ms | reply: 
- BASE cur_us_en_afford_snack ab1#3: text.must_not_match: bare_spoken_money matched "five ninety-nine" | reply: Go for it. Eighty-six cents fits easily into your five ninety-nine allowance for today, leaving you over five dollars for anything else.
- BASE cur_us_en_afford_snack ab2#2: text.must_not_match: bare_spoken_money matched "five ninety-eight" | reply: Go for it. Eighty-six cents fits easily, and you'll still have five ninety-eight left for the day.

Check totals over all failures: baseline `bare_spoken_money` 8, timeout 4; candidate timeout 3 (nothing else).

## Production behaviour surprises

1. A Dutch voice user is NOT English-locked. `languageDirectiveOrEnglishLock(code)` returns `languageDirective(code) || ENGLISH_ONLY_DIRECTIVE`; the lock only applies when the
   language is English or unset. For `nl` the directive is "Respond ONLY in Dutch" and the whole call is in Dutch. The harness mirrors this (case `language: 'nl'` passes the real directive).
   The English-lock note in the task brief therefore does not hold for 'nl'.
2. The Dutch directive says "Keep currency symbols, monetary amounts ... unchanged", so the model keeps "£5.99" with a dot decimal in Dutch speech; `makeSpeakable` then reads it
   "5 ponden 99 pence" (GBP/nl) and "5 euro 99 cent" (EUR/nl).
3. Existing voice cases in cases.json still use `languageDirective: ''` (the harness never applied the production English lock). Left unchanged so existing outcomes stay identical;
   only cases with a `language` field get the real directive.
4. The default full run (`run.mjs` with main_v2) aborts with SPEC DRIFT on origin/main: fixture `main_v2.payload.client_caps` lacks `proposal.add_planned_bill`, which
   `ATLAS_CLIENT_CAPS` now has. Pre-existing (reproduced before any change here). I downgraded G5b to a warning when no main_v2 item is selected; with main_v2 selected it still aborts.

## Spoken text (client makeSpeakable)

Full transcript: `spoken-transcript.md` / `spoken-transcript.json` (67 candidate replies, all runs; includes the exact hash of speakableText.ts used). One row per case (first run):

| case | lang | cur | raw reply | spoken text |
|---|---|---|---|---|
| cur_eur_en_afford_dinner | en | EUR | Only if you go easy after. €45 is well over today's safe allowance of €5.99, so spending it drops you to about €5.57 a day until your next money. If you do go, keep it simple or look for a spot under €20. | Only if you go easy after. 45 euros is well over today's safe allowance of 5 euros 99 cents, so spending it drops you to about 5 euros 57 cents a day until your next money. If you do go, keep it simple or look for a spot under 20 euros. |
| cur_eur_en_afford_snack | en | EUR | Go for it. Eighty-six cents fits easily into your €5.99 allowance today, and you will still have €5.98 a day until your next money lands. Enjoy the snack. | Go for it. Eighty-six cents fits easily into your 5 euros 99 cents allowance today, and you will still have 5 euros 98 cents a day until your next money lands. Enjoy the snack. |
| cur_eur_en_missing_travel_last_year | en | EUR | I only have your records for this month, so I can't look back at last year's travel. This September, you've spent €15.00 on transport so far. | I only have your records for this month, so I can't look back at last year's travel. This September, you've spent 15 euros on transport so far. |
| cur_eur_en_sts_today | en | EUR | Your safe to spend today is €5.99. That has to cover everything for the rest of the day, so keep it lean. | Your safe to spend today is 5 euros 99 cents. That has to cover everything for the rest of the day, so keep it lean. |
| cur_eur_nl_sts_today | nl | EUR | Vandaag heb je precies €5.99 om veilig uit te geven. Dat is je hele budget voor vandaag, dus voor eten, vervoer en alles tussendoor. Hou het rustig aan. | Vandaag heb je precies 5 euro 99 cent om veilig uit te geven. Dat is je hele budget voor vandaag, dus voor eten, vervoer en alles tussendoor. Hou het rustig aan. |
| cur_gb_en_afford_dinner | en | GBP | Only if you go easy after. £45 is well over today's £5.99 allowance, so dropping it tonight squeezes you down to £5.57 a day until your next money lands. If you go, trim back over the weekend to balance it out. | Only if you go easy after. 45 pounds is well over today's 5 pounds 99 pence allowance, so dropping it tonight squeezes you down to 5 pounds 57 pence a day until your next money lands. If you go, trim back over the weekend to balance it out. |
| cur_gb_en_afford_snack | en | GBP | Go for it. £0.86 fits easily into your £5.99 daily allowance and leaves you £5.98 a day until your next money lands. Enjoy the snack. | Go for it. 86 pence fits easily into your 5 pounds 99 pence daily allowance and leaves you 5 pounds 98 pence a day until your next money lands. Enjoy the snack. |
| cur_gb_en_fx_euro_item | en | GBP | Skip it. 20 EUR works out to £17.20, but your safe spending limit for today is £5.99. Buying it blows past your daily room and leaves you with nothing for the rest of the day, so hold off. | Skip it. 20 euros works out to 17 pounds 20 pence, but your safe spending limit for today is 5 pounds 99 pence. Buying it blows past your daily room and leaves you with nothing for the rest of the day, so hold off. |
| cur_gb_en_pro_sub_eur | en | GBP | Stash AI Pro is costing you €5.99 a month, billed directly through the app store in euros. | Stash AI Pro is costing you 5 euros 99 cents a month, billed directly through the app store in euros. |
| cur_gb_en_sts_today | en | GBP | You can safely spend up to £5.99 today. That has to cover everything for the rest of the day, so keep it tight. Are you planning to buy something specific? | You can safely spend up to 5 pounds 99 pence today. That has to cover everything for the rest of the day, so keep it tight. Are you planning to buy something specific? |
| cur_gb_nl_sts_today | nl | GBP | Je hebt vandaag precies £5.99 om veilig uit te geven. Dat moet alles dekken voor vandaag, van eten tot vervoer, omdat je geld nog honderdacht dagen moet meegaan tot 10 januari. Hou het vandaag dus lekker rustig. | Je hebt vandaag precies 5 ponden 99 pence om veilig uit te geven. Dat moet alles dekken voor vandaag, van eten tot vervoer, omdat je geld nog honderdacht dagen moet meegaan tot 10 januari. Hou het vandaag dus lekker rustig. |
| cur_om_en_sts_today | en | OMR | Your safe to spend today is OMR 1.250. That is your total room for everything today, so keep it tight. | Your safe to spend today is 1 rial 250 baisa. That is your total room for everything today, so keep it tight. |
| cur_us_en_afford_snack | en | USD | Go for it. Eighty-six cents fits easily into your $5.99 daily allowance, leaving you with $5.98 a day until your next money lands. Enjoy the snack. | Go for it. Eighty-six cents fits easily into your 5 dollars 99 cents daily allowance, leaving you with 5 dollars 98 cents a day until your next money lands. Enjoy the snack. |
| cur_us_en_sts_today | en | USD | You have $5.99 safe to spend today. That covers everything for the day, so keep any purchases light. | You have 5 dollars 99 cents safe to spend today. That covers everything for the day, so keep any purchases light. |

Re-run after the speech builder finishes: `node -r sucrase/register scripts/ai-eval/speakable-transcript.cjs docs/verification/2026-10-14-solon-currency/spoken-transcript.md <ab1 results.jsonl>,<ab2 results.jsonl>`.

## Artifacts

- `eval-runs/solon-currency-ab1-final`, `ab2-final` (authoritative, re-graded from the stored live replies with no new model calls): summary.md, summary.json, drift.json, meta.json, results.jsonl. The as-graded-live copies were removed by the orchestrator because a grader regex typo mis-failed one Dutch baseline reply.
- Harness changes: `scripts/ai-eval/{run,fixtures,drift}.mjs` (small), new `cases-currency.json`, `gen-currency-cases.mjs`, `speakable-transcript.cjs`.
