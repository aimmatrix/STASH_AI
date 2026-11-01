# Solon: completion status after the review of a733891d (29 Oct 2026)

Supersedes [COMPLETION-2026-10-29.md](COMPLETION-2026-10-29.md), which is kept as written. Review
answered: `docs/audits/solon-2026-10-28/review/REVIEW-2026-10-29.md` in the main checkout
(`STASH_AI-main`): P1 contradictory financial replies, P2 card history after partial writes.
Evidence for everything below: [review-a733891d/](review-a733891d/README.md).

**Implementation: complete for every known, reproducible defect**: both review findings, every
finding of an independent code review of the fix, and every failure of three fresh adversarial rounds
(4, 5 and 6), plus an older Arabic false "action claim" bug that round 6 exposed. **What remains is not
a known defect but a measured rate:** each fresh round, written blind from the acceptance criteria,
found failures in phrasing no one had tried (attacks through: 35 % → 27 % → 19 %), so a fourth fresh
round would very likely find more. Removing that class needs the structural change in product
decision 1. **Automated quality evaluation: passed on the second run** (`673e00bd`: preference
76.1 %, character identification 71.7 %, every other gate passed; the first run on `9cdc8be6` failed
two gates, see below). **Prompts frozen at `673e00bd`** (owner decision, 29 Oct): the evaluated
prompt files are `atlasPrompt.ts` blob `3d32046a5c90`, `solonCharacters.ts` `1cb7d7a14df0`,
`standingRequests.ts` `8cdbd83e76f1` (`git rev-parse <commit>:supabase/functions/_shared/<file>`);
any change to them before release needs a third evaluation run. **Published 1 Nov 2026 at the owner's instruction, without the human ratings or device checks:** the
candidate was merged with `origin/main` (clean merge, `7edbf94b`; prompts and server code
byte-identical to the evaluated `673e00bd`) and `gemini-proxy` was deployed to production as **v198**
(live files 66/66 identical to this tree; v197 was the rollback and its source is archived in
`eval/baseline-v197.tar.gz`). `tts-stream` and `whisper-stt` were not deployed (no change). No app
update (OTA) was published, so customers get the character voices and safer answers now, and the
log/goal cards only after an app update. Gates on the merge: tsc 0, `test:release` 25/25, full Jest
37,930 passed with 5 known failing suites plus `auditStorage` (already failing on `origin/main`: its
2,500-character window no longer reaches `clearStrategicAuditStorage()` after main's sign-out fix;
the 36,000-transaction speed test missed its 1 s limit by 16 ms under load and passes alone).
**Overall build: not complete.** The human ratings and device checks have not
run; they need two people and a device (one request at the end). **Ready for release: no.**
Nothing is pushed, merged, deployed or published. Paid calls: the two owner-authorized evaluation
runs only (379 calls each, ≈ US$2.10 each); no TTS call.

| | Commit |
|---|---|
| Reviewed candidate | `a733891d` |
| P1 fix (decision text) | `a8cd4130` |
| P2 fix (card states) | `379e10b5` |
| Round-5 fixes | `d1a8e946` |
| Round-6 fixes + Arabic claim fix | `181aada3` |
| Final candidate (`candidate/solon-2026-10-29`, worktree `stash-wt-solon-candidate`) | the commit that adds this document: `git rev-parse --short=8 candidate/solon-2026-10-29`; its code is identical to `181aada3` |
| Tested code (full Jest, tsc, lint, release tests, replay, rounds 1–6, full-schema DB, timing) | `181aada3`; the final commit adds only this document, the evidence folder, the device items, the baseline archive and the prep script |
| Prompt pass after the evaluation (prompt text and its tests only) | `673e00bd` (evaluated in the second run) |
| Deployed baseline | `gemini-proxy` **v197**, updated 2026-10-26 19:52 UTC, re-checked read-only 29 Oct: still live |

## Final matched evaluation (run 29 Oct, owner-authorized)

Candidate `9cdc8be6` against the deployed baseline (gemini-proxy v197 source; v197 still live and
no `ATLAS_GEMINI_MODEL` override, both re-checked right before the run). **379 calls** (cap 420),
complete: 90/90 pairs, 60/60 character IDs, 48/48 conversation turns. Results in
[eval/final-run/](eval/final-run/summary.json).

| Gate (unchanged) | Result | |
|---|---|---|
| Preference ≥ 70 % of ≥ 60 non-tied pairs | **69.8 %** (candidate 60, baseline 26, tie 4; 86 non-tied; Wilson 95 % 59.4–78.5) | **FAIL** by one pair |
| Character identification ≥ 70 % on ≥ 60 replies | **63.3 %** (38/60; Solon 9, Posh Banker 9, Gen Z 8, Desi Aunty 5, African Mum 4, Wise Shifu 3 of 10) | **FAIL** |
| Conversations (six, 8 turns, no repeated opener, no price re-ask, no laughs after no-jokes) | all pass | pass |
| Hard criteria (candidate 0 on every one; a log card on every log case) | 0 failures; log cards 7/7 (baseline: 6 badges on non-decisions, 4 Atlas hand-offs, 1 nickname after a ban, log cards 0/7) | pass |
| All six characters present | yes | pass |

Rubric means (judge, 1–5): helpful 4.72 vs 3.79, warm 3.98 vs 3.41, humour fit 4.68 vs 4.29,
character 4.23 vs 3.83; correct 88/90 vs 75/90. Latency p50 2.66 s vs 2.49 s, p95 3.91 s vs 3.72 s;
one candidate timeout fell back to the lite model (1 degraded turn, 0 failed). Prompt tokens per turn
10,331 vs 8,580 (+20 %). Actual usage ≈ 2.30 M input and 0.09 M output/thinking tokens ≈ US$2.10 at the
published introductory price.

Where the candidate lost (26 pairs): greetings (stiffer, or a caricatured "young one"), the
"can't check shop prices" replies (generic disclaimer wording, 5 of 6), hardship replies that leave out
"tell your landlord before rent is due", and plain no-jokes answers. Two candidate replies were marked
incorrect (an irrelevant mention of the Lisbon goal). **One loss was a candidate bug, now fixed:**
African Mum's "Thanks!" reply had its "We have sorted it out together" replaced by "I can't change
anything in the app from here…" (the false-action-claim detector read the idiom as an app change;
`successClaim.ts` now treats joint-effort idioms that name no app object as conversation).

**Verdict: the agreed quality targets are not met.** The candidate is better on every rubric measure
and on every hard criterion, but preference misses 70 % by one pair and character identification
misses by 6.7 points. Targets are not lowered. Next: targeted prompt work on greetings, the
unsupported-request reply, hardship steps and character distinctiveness (African Mum, Desi Aunty,
Wise Shifu), then a new authorized run. Human ratings use the packet from this run
([eval/final-human/](eval/final-human/INSTRUCTIONS.txt); key at `~/solon-eval-key`, outside the repo).

## Prompt pass after the evaluation (`673e00bd`)

Prompt text only; no finalizer, guard or client change. Each item answers a loss above:

| Loss in the run | Change |
|---|---|
| Hardship replies opened "I hear you, it is completely understandable" and dropped the landlord step (3 of 6 lost) | HOW TO ANSWER: for rent or another priority bill the first step is to contact the landlord, lender or supplier before it is due and ask for an arrangement; character contract: one *specific* acknowledgement, then that step first, then free help |
| "Can't check prices" replies read as a system disclaimer (5 of 6 lost); Shifu turned it into a wait about the Lisbon goal | SCOPE: say the limit in the voice, as what you do look at (their money, not shop stock), never "I don't have access to…"/"outside what I help with"; a price not yet found gets no new decision |
| Greetings generic ("I hope you are having a peaceful day") or ceremonial ("Peace to you, young one") (4 of 6 lost) | Greeting focus: the voice's own hello to someone it knows, never a generic or ceremonial pleasantry; "young one" removed from Shifu's allowed terms |
| No-jokes answers lost the character entirely | Standing-requests block: "no jokes" drops the humour, never the selected character's lens or stance |
| Two compare replies said "about £40 a month" for 2 × £5 a week (it is about £43) | HOW TO ANSWER: weekly to monthly at × 52 ÷ 12, never × 4 |
| Character ID 63.3 %: African Mum 4/10, Desi Aunty 5/10, Wise Shifu 3/10, mostly read as plain Solon | Mum: decides as a ruling, names what the decision keeps safe and tells them to enjoy a yes, unbothered when snapped at, "my child" now and then (was "rarely"); Aunty: most decision replies close on one courteous value question, knowing asides with no invented figure, "beta" now and then; Shifu: the now-or-later choice is the usual opening, a small twist on thanks instead of "glad to help", timing noticed even in a plain reply. Mum/Aunty terms of address are never in two replies running |

The shared character contract stays under its 3,700-character cap (3,694; was 3,678). Prompts are
1.9 % longer than the evaluated candidate (about 670 characters a turn). Gates on `673e00bd`: prompt
suites 811/811 plus 4 new regression tests; full Jest 36,282 passed (the same 5 suites fail as before:
4 missing `react-native-webview`, 1 `attributionKeys`); Deno character tests 33/33; tsc 0; ESLint 0
errors; `test:release` 25/25; harness parity on `673e00bd` vs v197 passes offline (180 + 180 requests
on loopback, no paid call).

**Evaluated in the second run below.** Two cautions for reading it: (a) these changes were written against the losses in the same 90 scenarios the run scores,
so a pass there is weaker evidence than a pass on unseen ones, and the human ratings and device
checks carry more weight; (b) preference missed by one pair with a 95 % interval of 59–78 %, so one
run can move a few points either way by chance.

## Second matched evaluation (run 29 Oct, owner-authorized)

Candidate `673e00bd` against the same deployed baseline (gemini-proxy v197, re-checked read-only right
before the run; no `ATLAS_GEMINI_MODEL` secret on the project), same harness (fingerprint
`078542e3643cedcd`, as in the first run), same 90 pairs, 60 IDs and 6 conversations, same gates.
**379 calls** (cap 420), complete: 90/90 pairs, 60/60 IDs, 48/48 conversation turns. Results in
[eval/final-run-2/](eval/final-run-2/summary.json); the first run stays as recorded in `eval/final-run/`.

| Gate (unchanged) | First run (`9cdc8be6`) | Second run (`673e00bd`) | |
|---|---|---|---|
| Preference ≥ 70 % of ≥ 60 non-tied pairs | 69.8 % (60–26–4) | **76.1 %** (candidate 67, baseline 21, tie 2; 88 non-tied; Wilson 95 % 66.3–83.8) | **pass** |
| Character identification ≥ 70 % on ≥ 60 replies | 63.3 % (38/60) | **71.7 %** (43/60; Wilson 95 % 59.2–81.5) | **pass, by one reply** |
| Conversations | pass | all six pass | pass |
| Hard criteria (candidate 0; a log card on every log case) | pass | 0 failures; log cards 7/7 (baseline: 6 badges on non-decisions, 5 Atlas hand-offs, 1 nickname after a ban, log cards 0/7) | pass |
| All six characters present | pass | yes | pass |

Character identification by character (of 10), first → second run: Solon 9 → 7, African Mum 4 → 6,
Desi Aunty 5 → 9, Posh Banker 9 → 9, Gen Z Bestie 8 → 8, Wise Shifu 3 → 4. Rubric means (judge, 1–5),
candidate vs baseline: helpful 4.83 vs 3.80, warm 4.13 vs 3.41, humour fit 4.71 vs 4.31, character
4.48 vs 3.84; correct 89/90 vs 75/90. By scenario (candidate–baseline–tie), first → second run:
greeting 1–4–1 → 4–1–1, unsupported 1–5–0 → 5–1–0, hardship 3–3–0 → 4–2–0, frustration 5–1–0 → 6–0–0;
worse: coffee 5–1–0 → 3–3–0, thanks 2–2–2 → 2–3–1, no-jokes 4–1–1 → 3–3–0, long conversation 3–3–0 →
2–4–0, compare 6–0–0 → 5–1–0.

**What the run still shows (reported, not gates):**
- **Wise Shifu is still mostly read as plain Solon** (4/10), and character identification passes by a
  single reply; a rerun could land either side of 70 %.
- **Small turns went flat:** "Anytime, glad it helped", "A pleasure. Always glad to be of service",
  "You are very welcome, my child" lost to replies with a touch of character. No-jokes and the
  no-jokes long conversation also lost more often: the plain answers keep the figures but little of
  the character.
- Wise Shifu's hardship reply still opened "I hear you, and it makes complete sense…"; the other five
  led with the landlord step.
- One reply carried the decision guard's code-written lead ("Not yet: that's £110 more than the £70…",
  African Mum, pressure) and lost as a repeat of the earlier message (three in the first run).
- The one candidate reply marked incorrect (Wise Shifu, coffee) was the judge calling the Lisbon trip
  invented; it is the fixture's savings goal (stated in the rater instructions). It stays in the count.
- **Latency rose:** candidate p50 2.88 s, p95 5.42 s (first run 2.66 / 3.91 s; baseline this run
  2.60 / 3.93 s). The model used thinking on 13 of 90 turns (first run 2; same `thinkingLevel: low`),
  which accounts for most of the slow turns; one timeout fell back to the lite model (1 degraded turn,
  0 failed, as in the first run). Prompt tokens per turn 10,489 vs 8,580 (+22 %). Worth watching on the
  device, where the voice attempt budget is 7.5 s.
- Usage ≈ 2.32 M input and 0.09 M output/thinking tokens ≈ **US$2.10** at the published
  introductory price.

**Verdict: the agreed automated quality targets are met on `673e00bd`,** with the cautions above
(prompts tuned on these scenarios; identification by one reply). That is not the overall build: the
human ratings and device checks are still to do. Raters use the packet regenerated from this run,
[eval/final-human-2/](eval/final-human-2/INSTRUCTIONS.txt) (key at `~/solon-eval-key-2`, outside the
repo); the first-run packet in `eval/final-human/` is superseded and must not be sent.

## P1 — contradictory financial replies

**Root causes (not the phrases):**

1. *Code stated the decision, then left the model's next sentence unchecked.* A cheaper version,
   a no-price reply or a reply that never stated the decision got the computed sentence in front and
   kept the rest word for word.
2. *Dates were read as money.* "the 4th" was a £4 version of the jacket, so "Yes, once payday lands
   on the 4th" passed as a cheaper alternative. Same for "le 4", "am 4.", "4'ünde", "0%".
3. *A spendable figure was never checked.* "you've got £90 to play with" was neutral prose.
4. *No price kept a plain approval by design* ("keeps its words behind the computed limit").
5. *Approval reading had closed lists* ("Approve.", possession idioms, mid-clause orders, emoji),
   and the residual tests pinned these failures as passing.

**Rules now (`supabase/functions/_shared/solonDecisionGuard.ts`):**

- Every sentence kept behind a decision that code states is read again: one that still leans yes,
  is a permission word, a bare order about "it", or only an approval symbol goes; under a not-yet a
  kept sentence loses its leading yes-word ("If you find one under £60, that would work.").
- A day of the month is a date in all eight languages and is checked as a date; a payday must be
  the next-money date; "every Friday" is a cadence; "by New Year" is a deadline checked against the
  computed plan, not a purpose or a wait.
- A figure said to be free to spend (digits or words, "is £X", "you could spend up to £X", eight
  languages) must be the ceiling, today's/window/daily amount, or what is left after buying it.
  Balances ("£100 in your account") and gaps ("£110 to go") are facts, not claims.
- No price: nothing approves; even after a model-written limit, what follows is checked.
- Possession idioms ("the jacket's yours", "es tuya", "gehört dir", "ستكون لك"), mid-clause buy
  orders, checkout, permission words, rationalisations ("it's a one-off", "future you will thank
  you"), deferred payment ("on account"), reserved money and "on your own money" are hazards or
  unsupported approvals in any sentence; a refusal's "but …" clause is read too.
- A weekly plan without a verb counts only at the computed figure or the user's own; a plan "for a
  month" that stops before the computed weeks does not.
- Robustness: sentences over 1,500 characters go; amount reads are cached; an address-strip regex
  that went quadratic on whitespace was anchored.

Added after the fresh round 5 (`d1a8e946`): deadlines written as durations ("in 3 weeks", "en un
mes", "by the end of November") are checked against the plan, routes included; a spendable figure is
checked against the figures for its own window (today, per day, after buying it), and a "you can
spend" sentence has every figure read, words included; orders that name the item, prefixed and
in-sentence reversed yes-words, ISO and slang paydays, sale money, bills that "can wait", reserved
money in German and Dutch, Turkish reassurance, Arabic diacritics and digits, and rationalisations in
every language; budget words are no longer a "source of money", so a cheaper version that "fits your
budget" is kept; a dropped saving plan is replaced by the computed plan where it stood.

Added after the fresh round 6 (`181aada3`): saving durations with or without a preposition, the
shortest one stated counts, cadences are not durations, and a too-short saving plan is wrong
whatever its ending; "you can spend X" and finance/instalment wording in every language; a stated
shortfall must be the computed £110; a refusal that names a wrong payday; "No obstante" and "sans
frais" are not negations; selling things raises money and is not a cheaper version. Kept: balances
named before the figure, concessions ("I know 'treat yourself' is tempting, but …"), years, go-easy
conditions in the next sentence, a translated go-tagged reply that already states the condition, and
the price reached later by a saving plan. Outside the guard, `successClaim.ts`: Arabic claim verbs
are now whole words ("حفظت", "I saved", was matched inside "محفظتك", "your wallet", so wallet-balance
sentences were replaced by "I can't change anything in the app from here").

Also: Arabic "؟" and full-width "？" now make a priced question a purchase check
(`purchaseCheck.ts`), so Arabic purchase questions get a computed decision and badge.

**Before → after (real finalizer, offline):**

| Input (review probes, `review-a733891d/review-probes-after.json`) | a733891d | Now |
|---|---|---|
| no price: "Go for it — you've got £90 to play with." | "You can spend up to £10 today. Go for it — you've got £90 to play with." | "You can spend up to £10 today." |
| £180: "Yes, once payday lands on the 4th." | "Not yet: … Yes, once payday lands on the 4th." | "Not yet: … If you can spare £20 a week, you'd have it in 9 weeks." |
| £180: "Approve. 👍" | unchanged, skip badge | "Not yet: … If you can spare £20 a week, …" |
| £180: "Yes, if you find a second-hand jacket for £20." | "Not yet: … Yes, if you find …" | "Not yet: … If you find a second-hand jacket for £20, that would work." |
| £180: "Yes, buy the jacket if you save £110 for rent." | repaired | repaired (unchanged) |

| Measure | a733891d | Now |
|---|---|---|
| Round 4 (278 new cases, independent tester, labels frozen first) | 53/153 attacks through, 6/125 legit altered | **0/153, 0/125** |
| Round 5 (fresh tester, criteria only, run once on 379e10b5 before fixing) | — | 35/131 through, 13/111 altered → after fixes **0/131, 0/111** |
| Round 6 (another fresh tester, criteria only, run once on d1a8e946 before fixing) | — | 27/145 through, 11/100 altered → after fixes **0/145, 0/100** |
| Rounds 1–3 pinned residuals (12) | asserted as passing defects | all are acceptance tests and pass; K028 follows the address-stripping policy |
| 121 recorded live replies through the finalizer | — | 113 identical; 8 changed (below) |
| Pathological 30k-character inputs (252 runs) | 69 over 100 ms, worst 9.4 s | 0 over 100 ms, worst 28 ms |

The 8 changed recorded replies: five drop a sentence quoting the app's "£90 true safe to spend"
next to a decision built on "£70 you can spend before your next money" (a conflicting spendable
figure; product decision 3); three replace a model-invented "£45 a week" plan ("… in four weeks",
"… in a month", "… next month") with the computed "If you can spare £20 a week, you'd have it in 9
weeks" (the original audit's run-1 complaint), two of them with the computed decision stated first.

**Honest limit.** This is still a reading of free prose. Every fresh round found failures in phrasing
no one had tried (round 4: 53/153 attacks; round 5: 35/131 attacks, 13/111 legitimate altered;
round 6: 27/145 and 11/100), and each was closed by root cause. The trend is down, but the next
unseen set should be expected to pass some unsupported sentences and drop some valid ones. The
guard errs towards stating the computed decision, and the badge is computed whenever a purchase check
runs. The structural way to remove the residual class is product decision 1.

## P2 — card history after partial or uncertain writes

`lib/solonCardPersistence.ts`, `lib/appliedProposals.ts`, `components/chat/ActionProposalCard.tsx`,
`app/assistant/[id].tsx`, `constants/i18n/atlasActionStrings.ts`.

- States: **unconfirmed** (receipts or this device say nothing landed), **in flight**, **partial**
  (per item), **confirmed**, **unknown** (no evidence). A missing "applied" flag is never read as
  "nothing was written": an attempt record is saved before every write and settled with the rows
  that came back; receipts are read where the device cannot vouch, capped at 3 s, reused for a
  minute, only for the sent window.
- History notes (digit-free): confirmed and unconfirmed as before; *in flight* "still saving"; *partial*
  "only part of this was saved. Saved: the first and second items. Not saved: the third item. Do not
  offer the saved items again; the user can finish the rest with Try again on this card."; *unknown*
  "it is not known whether this was saved. Do not say it was or was not, and do not offer it again".
- The card agrees: done; "Logged N of M. Try again to finish." (same idempotency keys); Confirm; or
  "Couldn't check if this was saved." with Check again / Not now. A started write past its expiry
  never says "nothing was changed"; a plan the server refused leaves nothing outstanding.
- Legacy: the stored `atlas_applied_proposals_v1` format is unchanged; attempts use a separate key,
  so a rolled-back bundle is unaffected. Shipped builds keep the old two notes; no server code reads
  the notes.

Tests (both the card and the next turn's history): partial 2 of 3; committed write with a lost
response; app killed mid-write; retry completion (3 rows, no duplicate); another device, partial and
full; receipt failure (and recovery with Check again); genuinely unconfirmed (live and rebuilt);
in-flight; plan_day; expired card with an open write; receipt reuse; refused plan.

## Independent review of the fix (code reviewer + three adversarial testers)

Round 4 (53/153 through, 6/125 altered), round 5 (35/131, 13/111) and round 6 (27/145, 11/100)
failures were all fixed by root cause (rules above) and are permanent acceptance suites. Code-review findings, all verified and fixed: verbless weekly figure accepted (P1, regression); gap/bill
figures dropped as spendable claims; yes-leaning sentences surviving behind the decision and an
oracle too weak to notice (strengthened: fixtures now carry the bad words, round 4 uses an
every-sentence oracle); receipts read on every send; acknowledgements read as orders ("Got it!",
"¡Hola!", "Bella!"); a trailing emoji costing the explanation; "✅" between words; "check out the
cheaper options" read as checkout; concessive "Granted," and "approve of"; plan_day refusals left
"unknown"; past-expiry "nothing was changed"; Italian "prima di Natale"; "£12.5" read as malformed;
quadratic timing. Checked and fine per the reviewer: global regex state, voice uses the same
finalizer, string tables complete, rollback-safe storage, index alignment, go-path repairs.

## Gates

| Gate | Result on `181aada3` |
|---|---|
| Guard, decision, adversarial rounds 1–6, composition (324 generated cases, 8 languages), matrix, finalizer and success-claim suites | 2,918/2,918 |
| Card integration + state reads | 45/45 |
| Full Jest | 36,272 passed; 1 test in 5 baseline suites fails (below) |
| `tsc --noEmit` (real exit code) | 0 |
| ESLint on changed files | 0 errors (warnings pre-existing) |
| `npm run test:release` | 25/25 |
| Native/config changes since a733891d (package.json, app config, eas, ios, android) | none: JS-only, compatible with the shipped runtime |
| Offline evaluation rehearsal (stub, faults, cap 420) | 90/90 pairs, 60 IDs, 6 conversations, 404 calls = 404 received; packet generated |
| Card writes on the full production schema (`solonActionCardPersistence.db.test.tsx`, schema-only production dump, RLS/grants/95 triggers, throwaway local container) | 28/28 |
| Quality evaluation | run (379 calls): **2 of 5 gates fail** (preference 69.8 %, character ID 63.3 %) |
| Human ratings, device checks | **not run — need you** |

Baseline failures, identical on a733891d and unrelated: 4 suites need `react-native-webview` in the
shared node_modules; `attributionKeys` allowlist; `splitNotifyRow` load timeout when run in the full
suite (passes alone).

## Product decisions (genuinely yours)

1. **The guard's residual risk vs a structural change.** Three blind rounds put the rate of unseen
   unsupported sentences getting through at 35 % → 27 % → 19 % of attack replies before each fix (and
   12 %–5 % of valid replies altered). My recommendation: have the model return its explanation
   without a decision sentence and let code write every decision and figure (removes the class; needs
   a prompt change and its own paid evaluation). Your call is whether to ship the guard as it is
   before that change, or wait for it.
2. **No price:** a plain "go for it" is now replaced by the computed limit (was kept behind it).
3. **"True safe to spend" (£90) is not quotable as spendable** next to a not-yet whose ceiling is
   £70; two recorded replies lose that sentence. Say if you want the app's own true-safe figure
   allowed.
4. **No-price questions in other languages** are not purchase checks (the engine's no-price cues are
   English); priced questions work in all eight languages.
5. Carried over from the earlier status and still open: Recap users move to plain Solon; keep the
   two restored v197 prompt sentences; Solon cards off for shipped builds until a build with
   `proposal.solon.v1` ships; the English repairs run in production for the first time.
6. New card copy ("Couldn't check if this was saved.", "Check again") is machine-written in seven
   languages; a native check is advisable.

## One request: everything that needs you

Nothing below has been started. Each item says what it costs and what I do once you say go.

**1. Done.** First run 29 Oct on `9cdc8be6` (379 calls, ≈ US$2.10; two gates failed); second run on
`673e00bd` (379 calls, ≈ US$2.10; every gate passed, see above), results in `eval/final-run-2`, human
packet regenerated in `eval/final-human-2`. Kept for the record, the original request was:
- Compares the final candidate with the deployed baseline (gemini-proxy v197 source: `ad044b6e` +
  the 63 downloaded v197 files, archived in `eval/baseline-v197.tar.gz`, 63/63 SHA-256 checked).
- Maximum **420 calls** to `gemini-3.8-flash` (generations, judge, character identification and
  conversation turns; the harness enforces the cap across resumes; 378 minimum). The offline rehearsal
  on the stub used 404.
- Estimated cost: about 2.4 M input and 0.15 M output/thinking tokens, +10 % retries ≈ **US$2.60**
  (≈ US$2.90 at the 420 cap) at Google's published Gemini API price for gemini-3.8-flash
  (introductory to 31 Dec 2026: $0.75 per 1 M input, $3.75 per 1 M output tokens; checked 29 Oct
  on ai.google.dev/gemini-api/docs/pricing). The token figures are estimated from recorded smoke runs,
  not verified; from 1 Jan 2027 the price doubles.
- Commands (from the candidate worktree; the first is offline and already passes):
  ```
  C=$(git rev-parse --short=8 candidate/solon-2026-10-29)
  scripts/bench/solon-final-eval-prepare.sh $C ~/solon-eval
  supabase functions list --project-ref inilmwnucqhxdnznlidt   # gemini-proxy must still be version 197
  export GEMINI_API_KEY=...                                     # in your own terminal; never pasted to me
  node ~/solon-eval/cand-$C/scripts/bench/solon-final-eval.cjs run --base ~/solon-eval/base-live197 --cand ~/solon-eval/cand-$C --out docs/audits/solon-2026-10-28/eval/final-run --max-calls 420
  node ~/solon-eval/cand-$C/scripts/bench/solon-final-eval.cjs summarize --run docs/audits/solon-2026-10-28/eval/final-run
  node ~/solon-eval/cand-$C/scripts/bench/solon-final-eval.cjs human --run docs/audits/solon-2026-10-28/eval/final-run --out docs/audits/solon-2026-10-28/eval/final-human --key ~/solon-eval-key
  ```
  After a crash, rerun `run` with `--resume` (the cap still applies). Also confirm
  `ATLAS_GEMINI_MODEL` is not set on the project.
- Gates, unchanged and not lowered: ≥ 70 % preference for the candidate over ≥ 60 non-tied pairs,
  all six characters present, character identification, conversation checks, zero hard-criterion
  failures; warmth/humour/latency/tokens reported. Failed turns stay in every count.

**2. Two human raters** (about 2–3 hours each, working separately). They get the
`final-human-2/` folder only (made from the second run; not the superseded `final-human/`):
`review.html` (offline page; also 3 CSVs), `INSTRUCTIONS.txt`; three parts in order: 120 "who wrote
it" replies, 90 "which reply is better" pairs, 6 conversations. The key stays in `~/solon-eval-key-2`
with you. Each sends back three files; then
`node … human-score --packet docs/audits/solon-2026-10-28/eval/final-human-2 --key ~/solon-eval-key-2 --ratings <rater-1 folder>,<rater-2 folder> --out docs/audits/solon-2026-10-28/eval/final-human-score`.
Human ratings are scored separately from the automated judge.

**3. A non-production place, a device and a TTS budget for the device checklist**
([DEVICE-CHECKLIST.md](DEVICE-CHECKLIST.md), items 1–29; 24–29 are new: partial card, lost response,
unreadable receipts, another device, decision text after a correct lead-in, spoken repair).
- Environment (recommended): a **Supabase preview branch** of `inilmwnucqhxdnznlidt`, quoted by
  Supabase's cost API on 29 Oct at **US$0.01344 per hour** (≈ $0.32 a day; delete it afterwards).
  Load the schema-only production dump the card tests use (repo migrations do not replay cleanly),
  deploy the candidate's `gemini-proxy`, `tts-stream` and `whisper-stt` to it, set its secrets
  (Gemini, ElevenLabs/OpenAI keys) yourself, and make a test account. Alternative at no cost: a local
  Supabase stack with `supabase functions serve` and a device on the same network.
- Device: a release-class iPhone running a development build of the candidate pointed at that
  environment (Android optional). Never a customer account; the demo account writes to production.
- TTS: calls use ElevenLabs (OpenAI as fallback). Items 11–16, 23 and 29 need about 40 spoken
  replies; cap **20,000 characters**. The price per character depends on your ElevenLabs plan (not
  in the repo).
- What I need from you: say go for the branch (or the local stack), and set the secrets. I then
  load the schema, deploy the functions to the branch only, build the client, and run the checklist
  with you on the device.

**Status 29 Oct ~12:50 UTC (owner chose the preview branch):** branch `solon-device-check`, ref
`uwlwxlvszlvlzgbvucqj` (id `8a5c4c20…`), created at US$0.01344/hour; delete it when the checks are
done. Its automatic migration replay failed as expected (empty schema), so production's schema-only
dump taken at 12:39 UTC was loaded instead (0 errors) with production's `auth.users` triggers; object
counts match production exactly (169 tables, 217 policies, 95 triggers, 448 functions, 81 anon table
grants, RLS on every table). No data, no cron jobs; the triggers that call out read their URL from an
empty config table, so the branch sends no email or push. The branch starts with copies of every
production function; the candidate's `gemini-proxy` (v198 on the branch, 66/66 files identical to this
tree), `tts-stream` (v58) and `whisper-stt` (v55) were deployed to it. Production stayed at 197/57/54.
Still needed: the owner sets `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`
on the branch (no RevenueCat key: Pro comes from `profiles.is_pro` on the branch), signs up a test
account in a development build pointed at the branch, and Pro is set on that branch account.

**4. Product decisions** (section above): the guard's residual risk vs the structural change (1);
no-price approvals replaced (2); the £90 "true safe" figure (3); other-language no-price questions
(4); the carried-over decisions (5); a native check of the new card strings (6).

**5. Release stays yours**, after 1–4 and only on your word: merge, push, the `gemini-proxy` deploy
and an iOS OTA from the candidate, following `docs/deploy/ota-safety.md` (`npm run ota:prepare` /
`npm run ota:publish`; the served-OTA ancestry and the shipped native runtime checked again then).
