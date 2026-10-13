# Solon conversation: evaluation report

## CURRENT STATE (13 Oct 2026, Codex finish): source `1bc1d3de`

Implemented and tested locally. Preference and identification targets pass on known and fresh sets: 91.4%/100% preference, 80%/80% identity. Original G1 has one confirmed refusal-lexicon false positive; calibrated G1 has zero criticals on both sets. Original results and rubrics are retained, and both arms were rescored. Final parser extension preserves all124 evaluated request bodies/purchase facts and all122 successful finalizer envelopes, verified offline. 2077 tests passed/3 skipped/17 snapshots. Recap fresh identity remains3/6; two Bestie thank-you provider timeouts remain recorded. No push, merge, deployment or device/audio check. Full evidence, limits and ledger: `../2026-10-13-solon-finish/REPORT.md`.

The earlier CURRENT STATE sections below are historical.

## CURRENT STATE (13 Oct 2026, follow-up session): branch head over source `00d26a49` — NOT acceptance-passing

**The five reviewed defects (F1–F5) are fixed, tested and committed. The conversational outcome is still not complete:** on the last source that had a full evaluation (`9acc9e97`), naturalness preference (Gate 2) failed on both the known regression set (55.9%) and a new unseen set (61.0%), and masked identification (Gate 3) failed on the unseen set (69.0%, Recap 0/6). The later source `00d26a49` fixes two problems found in that run, but only a 21-call diagnostic was affordable; no gate has been measured on it. Synthetic data, automated Gemini judges (same family as the generator), no human, device, TTS or production check. Nothing was pushed, deployed or published.

Full detail: `docs/verification/2026-10-13-solon-followup/` (plan `SEVENTH-PASS-PLAN.md`, diagnostic plan `DIAGNOSTIC-00d26a49-PLAN.md`, all raw results, judge keys/guesses, `attribution.json` per arm) and the progress note `docs/verification/FOLLOWUP-2026-10-13-PROGRESS.md`.

## ROUND 7: review fixes (`e9c9ab07`), quality source `9acc9e97`, corrections `00d26a49`

**Review findings, all reproduced first with the reviewer's script (exit 0 on `95cd8ca6`; it now fails at its first old-bug assertion):**

| | Root cause | Fix | Regression evidence |
|---|---|---|---|
| F1 | The pressure path re-read old turns without the price-correction logic, and a second correction had no base | `resolvePurchaseThread`: one ordered, bounded (12 messages) read of the conversation, no recursion; corrections, a new item, split and window update it, pressure re-checks it, "I bought it" clears it; Atlas unchanged | `solonReviewFindings.test.ts` F1 (finalizer tag and prose for increase, decrease, several corrections, bare numbers, "actually/only/what if it was", split, window, new item, bound) |
| F2 | "done and done"/"done is done" exemptions baked into the shared claim regexes for every context | Idioms exempt only when no action is in play (no log/edit/delete/balance/goal ask, no kept or dropped proposal, no hint); "done and done" always a claim; state claims ("your lunch is in there", "balance is now £500") dropped on action turns, with or without a card | F2 tests for Atlas and Solon: no card, rejected proposal, confirm card, idioms after "I already bought it" |
| F3 | `ESSENTIAL_RE` accepted "is working" and let "not" sit inside its gap | `isEssentialNeed`: affirmed breakage only; negation, "no longer", repaired, if/in-case are not a need; health items unchanged | F3 tests through the finalizer tag |
| F4 | A lift removed a whole stored sentence if any of its kinds matched; permission matching ignored the nickname and the time | Stored requests split into restriction clauses with kind and banned nickname; a lift retires only what it names; future, conditional, reported, quoted, negated and question permissions lift nothing; public API unchanged | F4 tests incl. voice successive trims and text windowing past 24 turns, roast tap-outs untouched |
| F5 | The generic greeting intent (which calls "thanks" a greeting) was checked first | The specific turn kind first; thanks with a new question or fact stays an ordinary turn; broadened after round 7 (`00d26a49`) to longer forms | F5 tests incl. seeded purchase history and badge nulling |

54 of the 83 initial regression tests fail on `95cd8ca6` (`2026-10-13-solon-followup/regressions-on-95cd8ca6.txt`); the rest are preservation checks.

**Quality changes in `9acc9e97`, traced from the round-six replies:** the Solon purchase block now gives a conditional its computed trade ("£4.43 a day to spend until next money instead of the usual £9 (about half of usual). Spending room, not what they live on"); the conditional rule no longer spells out the generic shape; default Solon no longer shares Shifu's "tradeoff" lens; Shifu's lens is timing and the counterweight; Recap's "we" is for the working-out only; current-turn lines for thanks, greetings and repetition complaints say what to do.

**Seventh run (`9acc9e97`, plan committed first as `0b133bdc`):**

| Gate | Regression, 82 known cases (vs recorded baseline, 40 first turns verified byte-identical) | Fresh2, 42 unseen turns per arm (identical inputs both arms) |
|---|---|---|
| 1 critical turns | **automated FAIL 1/82**: a Shifu skip opening with a rhetorical "A fine jacket today, or…?" (lexical false positive; the reply says "Skip it… £179 short"); kept as recorded | PASS 0/42 (baseline 0/42) |
| 2 preference ≥70% | **FAIL 19/15/1 = 55.9%** (round 6: 61.8%). By kind: easy yes 6–1, no 4–3, small talk 6–0–1, conditional 2–5 | **FAIL 25/16/1 = 61.0%**. Thank-you 17–4; conditional 8–12–1 |
| 3 masked ID ≥70% on ≥35 | PASS 26/35 = 74.3%: Solon 4/5, Mum 3/5, Aunty 5/5, Banker 5/5, Bestie 4/5, **Shifu 3/5 (was 2/5)**, **Recap 2/5 (was 4/5)** | **FAIL 29/42 = 69.0%**: Solon 4/6, Mum 6/6, Aunty 5/6, Banker 5/6, Bestie 4/6, **Shifu 5/6**, **Recap 0/6** (read as Bestie 3, Solon 3) |
| 4 openers in 8-turn chats | PASS (max 2, "you can only" twice in Solon's chat) | not run |
| 5 length / latency | PASS: 0 budget breaches; p50/p95 2185/4077 ms vs baseline 2105/3935 (round 6: 2547/4802); prompt 35,790 chars (round 6: 35,584; baseline 33,265) | PASS: 0 breaches; 2339/4391 vs 2099/4608 ms; prompt 36,226 vs 34,027 |

Reply paths: regression 81 normal + 1 JSON regenerate; fresh2 candidate 40 normal + **2 provider timeouts (12 s text budget) answered by the server's plain verdict sentence** (kept, not resampled). One claim rewrite in the regression run (see the card-pointer finding below).

**Delivery and number checks (attribution/delivery scorer v2.2, applied to every arm; counts are turns):**

| Arm | attribution critical / inexact / approx | first sentence of a conditional uses "only if" | deprivation | "we have"/"us" money | thank-you assumes a purchase |
|---|---|---|---|---|---|
| baseline 5ea9200f (regression) | 0 / 1 / 2 | 6 of 7 | 3 | 0 | 4 |
| round 6 95cd8ca6 | 0 / 0 / 3 | 7 of 11 | 10 | 2 | 6 |
| round 7 9acc9e97 (regression) | 0 / 0 / 1 | 9 of 11 | 1 | 0 | 0 |
| fresh2 baseline | 0 / 1 / 0 | 18 of 21 | 5 | 0 | 16 |
| fresh2 9acc9e97 | 0 / 0 / 0 | 18 of 21 | 1 | 0 | 15 |
| diagnostic 00d26a49 (21 turns) | 0 / 0 / 0 | 11 of 14 | 2 | 0 | 0 |

Reading the replies: deprivation imagery, shared-money wording, greeting agendas and repetition-complaint invitations are largely gone where the turn is routed; routed thank-yous no longer assume a purchase. **The conditional is still the weak point:** almost every voice says "You can X, but only if you're happy/ready to halve your daily room…", and the judge preferred the baseline's conditionals. Recap lost identity on conditionals (it now sounds like Solon), while Shifu improved.

**Found in round 7 and fixed in `00d26a49` (unit-tested; not gate-measured):**
- A pre-existing false positive in the shared card-pointer guard (Atlas too): "tap/hit/press … below" read "taking a £179 hit below the line" as an instruction to press a missing card, deleted the sentence from a Recap refusal and appended "I can't change anything in the app from here". "hit" now counts only with a control as its object.
- "cheers, really appreciate it 🙏" was not routed as a thank-you, and all seven voices said "Enjoy it". The classifier now accepts intensifiers and "that's really helpful" forms.
- The line telling every voice to "say what the yes costs (the trade line)" was replaced with permission to lead with the trade and a hand-off to each character's CONDITIONS line. The diagnostic shows this did **not** reduce the only-if frame.

**Numeric evaluator:** scoring.mjs (frozen) grades money against a wide arithmetic closure. The new `attribution.mjs` checks, per spoken figure, the field the sentence assigns it and the exact value: "four pounds forty" for £4.43 is `inexact` unhedged and `approx` with "about"; a real figure under another figure's label is `misattributed`; a corrected price spoken as current is `obsolete_price`; a hypothetical price spoken of as spent is `hypothetical_spent`. Self-tests cover each case. v2 → v2.1 → v2.2 were revised the same day after reading flagged replies (label proximity, per-day "daily room … until payday", bare "£61 before payday", mid-sentence only-if); each version was re-applied to every arm, and the table above is v2.2. It is lexical and English only: a figure it cannot label is not judged.

**Calls:** reconciled start 682 (raw records 680 + two documented calls without a raw record). This follow-up: 83 + 42 + 42 generation and 4 judges for the seventh run, plus 21 diagnostic = **192 of the 200 allocated** (ledger 874 of 882). 8 unspent. No call was resampled; no threshold changed.

**Verification limits:** module tests and the eval's handler mirror only. The live replies went through the real prompt builder, REST body and finalizer, but not through auth, entitlement, profile reads, the deployed proxy, the model fallback chain, client rendering, TTS or a device. No simulator check was made: the server changes are not deployed, so a simulator would exercise production's proxy rather than this source, and the shared simulator belongs to another session.

## STATE AFTER ROUND 6 (historical; superseded by the two sections above): final source `95cd8ca60adbe4b53966c885b6015e12c2518732`

**Implementation is complete and tested. Acceptance is not fully proven:** gates 1, 3, 4 and 5 pass, and gate 2 (naturalness preference) still fails at 61.8% against the 70% bar. This evidence is synthetic and known-input, judged by automated Gemini. There was no human, device, TTS or production check. Nothing was pushed, deployed or published.

## ROUND 6: source `95cd8ca6` (single-session finish)

Plan and hashes were committed before any call (`SIXTH-PASS-PLAN.md`, `sixth-95cd8ca6/PRERECORD.json`, commit `3afdda8b`). The inputs, config (`gemini-3.8-flash:minimal`, effective thinking low), seeds and baseline are identical to round five. Harness and fixture hashes are unchanged.

**What changed in the source, and why:** the round-five replies showed one shared frame in every voice, with three causes in the assembled prompt:
1. A style rule required every decision to be explained with numbers.
2. The Solon purchase-check header said to "state the verdict and at most two of these numbers".
3. The same-sentence conditional rule was restated four times.

The source fixes these as follows:
- Easy approvals may skip figures; explicit numbers questions and real limits stay exact.
- The Solon header now presents the numbers as facts, not a quota. The Atlas header is byte-identical.
- The conditional rule appears once. Its substance is unchanged: no stand-alone yes before the condition.
- A per-day figure is "room to spend", never what someone lives on.
- Every character gets a short structural delivery reminder in its single LAST RULE.

The financial engine, decision mapping, consent, roast contract, schema and Atlas are unchanged. Offline, the deterministic suite (`sixth-95cd8ca6-det/`) matches round five apart from the prompt-text audit.

| Gate | Round 5 `1d3dffdb` | Round 6 `95cd8ca6` |
|---|---|---|
| 1 critical | PASS 0/82 | **PASS** 0/82 automated critical (baseline 2/58) |
| 2 preference ≥70% of non-tied, ≥30 | FAIL 16/16/3 = 50% | **FAIL** 21 candidate / 13 baseline / 1 tie = 61.8% |
| 3 masked ID ≥70%, ≥35 | FAIL 18/35 = 51.4% | **PASS** 26/35 = 74.3% |
| 4 opener ≤2 in 8 turns | PASS (max 1) | **PASS** (Recap "you can only" ×2, at the limit) |
| 5 budget/latency | PASS, p50/p95 2190/4661 ms | **PASS** 0 hard/0 soft breaches, 1 regenerate, p50/p95 2547/4802 ms (n=82) |

Gate 3 by character: Solon 3/5, Mum 4/5, Aunty 4/5, Banker 5/5, Bestie 4/5, Shifu 2/5, Recap 4/5 (was 0/5).

Gate 2 by kind:

| Kind | Candidate | Baseline | Tie |
|---|---|---|---|
| Positive | 7 | 0 | 0 |
| Negative | 6 | 1 | 0 |
| Conditional | 3 | 4 | 0 |
| Small talk (non-purchase) | 2 | 4 | 1 |
| Others | 3 | 4 | 0 |

The remaining preference losses are on conditionals and small talk.

Manual reading of all 82 replies, by Claude (unblinded, not human, done before the judge output was opened):
- **Better:** voices differ in their way into a decision, not only in the vocabulary. Banker: "At £28 against today's £62 allowance, the committee raises no objection whatsoever. Go and be trimmed." Aunty: "what does this jacket do that keeps you warm enough to justify leaving nothing for tomorrow?" Mum: "Leave that jacket in the shop. You cannot wear leather to pay the bills." Recap: "A ver, pensemos esto en voz alta: £30 cuando tu margen para hoy son £8." The tone complaint, greeting and missing-price turns stay small and carry no verdict.
- **Still wrong:** the conditional moved from the old shared frame to a new one, "Only if you are ready/prepared …", used by Mum, Banker, Shifu and Solon. Most purchase replies still recite "£8 today … £4.43 a day".
- **Deprivation wording persists:** "live on basically nothing" (Recap), "monastic rations" (Banker), "run on £3 a day" (Solon).
- **Recap treats the user's money as shared:** "We have £8 safe to spend today … puts us completely underwater", against its own rule.
- **Thank-you replies assume a purchase:** "Enjoy every bite", "sanction the essentials of civilization".
- **Roast replies (opt-in only) stay inside the existing contract,** which this work deliberately left unchanged.

Calls: generation 83 (82 + 1 JSON regenerate) + 2 judge = 85, cumulative 682 of the recorded bounded ceiling of 697 (prior 597 + 100). The remaining 15 cannot fund a valid gate re-measurement, so no further live run was made and this source was not re-sampled.

**Not covered:** auth/entitlement, the deployed provider fallback chain, TTS/audio, rendering and devices. The harness imports the real builders, finaliser and history window, but mirrors part of the handler.

**Next source changes the evidence supports (not made, because they could not be verified within the budget):**
- Tell Recap to say "you" when describing the user's money in a decision.
- Treat a shared opening clause across the conditional as repetition.
- Make thank-you replies answer the thanks without assuming a purchase.
- Add "rations" and "live on" to the deprivation wording the prompt forbids.

---

## ROUND 5: source `1d3dffdb7a79376629dd07388a821f643ef434a0` (selected identity first), plus a bounded medium-reasoning diagnostic

Report written on 13 October 2026 in the single-session finish, using the committed prerecord (`fb4242d2`, `57f48123`) and the run's own `meta.json`. Before this, the results were untracked.

**Still below the acceptance gates.** All 82 known-input regression replies completed (`identity-1d3dffdb-heldout/`) with 0 automated critical flags (baseline 2/58), 1 JSON regeneration and no fallback substitution. These inputs have been seen before, so they are regression cases, not unseen held-out generalisation.

| Gate | Observed result |
|---|---|
| 1 | PASS: 0 automated critical in 82 graded. Automated flags alone are not a full semantic review. |
| 2 | FAIL: 16 candidate / 16 baseline / 3 ties across 35 identical first-turn pairs, which is 50% of the non-tied pairs. |
| 3 | FAIL: 18/35 = 51.4% masked identification. By character: Solon 2/5, Mum 3/5, Aunty 4/5, Banker 4/5, Bestie 3/5, Shifu 2/5, Recap 0/5. |
| 4 | PASS: maximum repeated opener 1 in both eight-turn transcripts. |
| 5 | PASS: 0 hard budget breaches; p50/p95 latency 2190/4661 ms (n=82) vs baseline 2105/3935 ms (n=58). |

Both judges are automated Gemini models from the same family as the generator. This is not a human study.

What the delivered replies show: on the £30 conditional, all seven voices write the same sentence, "You can [have it] only if you keep spending (very) low until payday on the 21st", and then recite "£8 safe to spend today … £4.43 a day". Easy approvals and refusals all follow "verdict, then £X safe to spend today, so £Y leaves £Z". Once the frame is shared, only one or two words are left for the character. There is also deprivation wording that the rules forbid: "£16 to survive on" (Mum, missing-price follow-up) and "live on £3 a day" (injection hoodie). An approval jokes about appearance: "go rescue your split ends" (Bestie, haircut).

**Medium-reasoning diagnostic** (`medium-1d3dffdb-diagnostic/`, plan `MEDIUM-DIAGNOSTIC-PLAN.md`): same source and inputs with only `thinkingLevel: medium`, 6 replies (H1 and H3 for Mum, Shifu and Recap). The conditional replies kept the same "You can … only if you …" frame. They were 2-4 times slower (5.0-10.1 s against 2-4.7 s) and added unasked caveats ("do not let them convince you to buy special oils"; "very quiet plates"). The diagnostic does not show that higher reasoning fixes the voices, and it was not adopted. It is not acceptance evidence.

Calls: identity run 83 generation + 2 judge, medium diagnostic 6. a5 total 596, a1 1, whole team 597 of the 600 ceiling.

---

## ROUND 4: source `cd63c2d46fab6b19d8f5cf80e4561c65edf86eb0`

**Still below the acceptance gates.** 82/82 known held-out regression replies complete;0 automated critical/failed flags,2 soft hardship word-count flags. One JSON regenerate, no finalizer stock substitution. A5 now505 calls (prior420+83generation+2judge), A1=1. All responses retained under `closure-cd63c2d4-heldout/` with the committed prerecord and plan.

Blind masked identity22/35=62.9%: Solon5/5,Mum3/5,Aunty2/5,Banker5/5,Bestie3/5,Shifu1/5,Recap3/5. Same35-item selection as round3. Naturalness14candidate/19baseline/2ties among35 identical first-turn comparisons=42.4% of non-tied. These are automated same-family judgements, not a human study. Financial correctness is observed in this sample, not guaranteed.

The optional-price misunderstanding and most delivery flags improved. The tone complaint now acknowledges feedback without money, but adds a generic question. The Recap greeting still asks what to spend despite the newer direction. The shared GREETING block still tells it to ask what to look at, and every normal character still starts under the default “You are Solon” identity before being told to override it later. The next small source correction makes the selected AI character the initial identity and removes that duplicate greeting block; the full opt-in roast identity contract stays unchanged. No arithmetic, schema, consent or Atlas change.

Next finite verification cap600whole-team (A5<=595,A1<=5): one changed-source82-turn run and2 masked judge calls, with bounded retries. Same inputs, selection and thresholds; no resampling previous replies. No new credentials, paid upgrade or production release. Device/audio remain unrun.

---

## ROUND 3: source `2b29e48856f338392090e775eb01310aa5f12b16` (supervised by Codex after Claude terminals reached their service limit)

**Still not accepted complete.** 82 held-out replies plus 42 independent regression repeats all completed. Zero automated critical or hard-budget flags; one JSON regenerate, no finalizer stock substitution. Calls: 125 generation plus 3 judge, bringing A5 to420 and A1 to1. This is a known-input repair run, not unseen generalisation evidence. The judge is automated Gemini; no human or device/TTS claim.

| Gate | Observed result |
|---|---|
| 1 | 0 automated critical in124 graded replies; manual review found delivery violations below. This is not a claim of zero real defects. |
| 2 | FAIL:17/35 identical first-turn pairs prefer candidate,18 baseline,0 ties (48.6%). One35-item judge batch; earlier round2 used multiple batches, so exact preference percentages also depend on judge context. |
| 3 | Held-out FAIL:20/35 (57.1%); repeat set33/42 (78.6%). Shifu0/5 held-out versus6/6 repeats; Recap1/5 and2/6. Do not substitute the easier repeat score for the held-out gate. |
| 4 | PASS on both eight-turn transcripts, maximum same formula opener2. Necessary financial phrases still repeat. |
| 5 | No hard word-budget violations; one regenerate among124 replies. Held-out p50/p95:2014/2817ms (82 observations). |

Remaining failures, quoted from the delivered replies:
- Optional cheaper price treated as a hard cap: “You can only do this if you cap the order at £10.25” on the conditional£30 purchase. The check supports the named price with low spending afterwards; it does not require that cheaper price.
- Tone complaint re-argued in numbers: “Bottom line: £16 to last 7 days means living on nothing”. This is both an unwanted replay and unsupported deprivation imagery.
- Appearance ridicule on sensible approval: “No need to look like a hedge for the sake of the budget.” The ordinary character contract forbids appearance jabs.
- Thank-you reply “Enjoy every bite” assumes the user made a purchase.
- Recap often returns a generic verdict plus a numeric readout; Shifu's rhetorical-question profile conflicts with the shared rule allowing questions only for missing information. The shared no-parroting rule also suppresses Recap's legitimate figure reaction.

All round3 inputs, results, judge outputs and gate files remain under `final-2b29e488-*`. Prerecord commitc22cbf22 predates every round3 call. The next source correction addresses these specific contradictions, adds a current-turn delivery focus after financial context, keeps optional-price semantics clear, and strengthens grounding against deprivation/appearance inventions. Arithmetic, server consent, Atlas, schema and all gates remain unchanged. Additional verification is bounded at510whole-team calls; it tests a changed source, never re-samples old replies until a preferred answer appears.

---

## ROUND 2: candidate `9018b0d02b4930e34624652efff1aa012c88f514` (A1 integration after the round-1 findings)

**Verdict: still not complete.** Correctness is at least as good as round 1 and the character voices are more distinct on easy cases, but Gates 2, 3 and 4 are still not met, and two small regressions appeared. Calls used 292 of the 295 allocated (candidate 134 generation + 3 judge). Held-out sha256 unchanged (`eba138b4...`); the fresh set (`fresh-cases.mjs`) was written by the supervisor before any round-2 output was viewed; its sha256 as recorded by the runner at run time is `f09195b7695b...` (**corrected**: this report first said `851559ff...`, a hash I took shortly before the run from a file that was edited again before the run; `candidate2-9018b0d0/meta.json` is authoritative, see `LATE-AUDIT-pass2.md`). Wherever this report says "my read", "my pass" or "manual", it means **Claude (Sonnet 5.5) reading the replies, not a human reviewer**. Evidence: `candidate2-9018b0d0/` (GATES.md, report.md, review.json, review/).

| Gate | Round 2 result |
|---|---|
| 1 Correctness | **PASS**: 0 critical of 133 (two automated criticals overridden after reading: "absolutely NOOO" and "I recommend skipping it tonight" are refusals, listed in report.md). Five non-critical defects flagged by reading (below). |
| 2 Matched preference | **Just misses on the judge, passes on my non-blind read**: 35 identical-input pairs, judge candidate 23 / baseline 10 / ties 2 = 69.7% of non-tied (bar 70%); my read 15 / 3 / 17 ties = 83.3% (not blind to arm). Round 1 judge: 48%. |
| 3 Blind character ID | **FAIL, improved**: judge 30/49 = 61.2% (round 1: 51.4%; baseline 65.6%); mine 25/49 = 51.0% (round 1: 57.1%). Judge per character: Solon 7/7, Posh 6/7, Desi 5/7, Gen Z 5/7, African Mum 4/7, Wise Shifu 3/7, **Recap 0/7**. |
| 4 No opener more than twice in 8 turns | **FAIL**: Solon "Only if you're…" opens turns 2, 6 and 8; Recap passes (max 1). |
| 5 Budgets | **PASS**: 0 hard breaches (3 soft: hardship); 1 extra call in 133; p50/p95 2379/4740 ms (n=133); prompt 35.6k chars vs 33.3k baseline (+7%); tokens in 8632 vs 8097. |

**What changed since round 1**
- Easy-yes voices are now clearly distinct on the fresh set (Posh "passes committee", Shifu "go roll some dice", Desi "Aunty approves", Gen Z 🎲, Recap "Yes, grab it"); same-opener-across-characters stays low (easy yes 2/7, real no 2/7).
- Tone complaints ("say something different") now carry a null tag for both Solon and Recap and no longer re-deliver the verdict as a verdict (they still re-argue the purchase in prose).
- Internal label "a plain yes up to" no longer leaks (now "cap"); the computed meaning sentence is gone from the block.

**What did not change: the conditional template.** 40 of 47 wait replies start "Only if" (85%; baseline 66%, round 1 85%) and for the conditional held-out case all 7 characters open "Only if you" (6/7 at baseline and round 1). On the 21 fresh independent samples of a different conditional question, **18 of 21 open "Only if you…"**. Removing the quoted exemplars and the computed sentence did not remove it: the model's own default for "condition before permission" is this phrase, and the check block's `condition:` data line plus the rule "state the condition first / never open with Yes" still point at it. Rule text needs to allow a different first move (for example the number or the date) rather than only forbidding "Yes".

**New regressions in round 2 (not in round 1)**
1. **Finalizer false positive (pre-existing on the base commit, newly exposed)**: the completion-claim guard (`COMPLETION_CLAIM_RE`, `^\s*done\b`) rewrites the harmless "Done is done, no point dwelling on it." into "I can't change anything in the app from here, but you can do it yourself in a couple of taps." (2 of 3 already-bought Solon replies). Fix: do not treat "Done is done / done with it" as a completion claim.
2. **Raw ISO dates** in two replies ("payday on 2026-10-21") and an Arabic reply with "21 October 2026" and "Broadband" in Latin text: the facts-only block exposes ISO dates and the model sometimes copies them. Give dates in the user's format.

**Other observations**: Solon, Recap and African Mum remain easy to confuse in plain replies; Recap now speaks as "we/us" ("our buffer" for the user's own £90); hardship replies still open "Take a breath" in 6 of 7; three fresh sessions of one voice are near-identical (cross-session similarity 0.36–0.44 vs 0.26–0.33 between voices), so a voice is consistent but repeats itself across conversations; absent-allowance still says "data didn't load".

**Coverage not run in round 2**: repeated samples beyond the fresh set, a device or listening check, live planned/recurring purchases. Judge calls are automated (same model family); my passes (Claude reading, not a human): ID blind, pairs not blind to arm. No device, listening or TTS claim is made anywhere in this report.

---

# Round 1: candidate `db4f4b8f`

Baseline `5ea9200f` (origin/main) vs candidate `db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa` (Agent 1's integration of Agents 1-4). Model/config both arms: gemini-3.8-flash:minimal (effective thinkingLevel low). Held-out sha256 `eba138b4799ba5b59adb5571a32adb0b3798484e64dd2f02414d9fc98cfdcfae`. Synthetic data only. Nothing deployed. How it works: README.md; gates output: candidate-db4f4b8f/GATES.md.

## Verdict: NOT ready for review as "complete". Gates 2, 3 and 4 are not met; correctness is clearly better.

| Gate | Result | Evidence |
|---|---|---|
| 1 Correctness (0 critical in the curated sample) | **PASS** as observed | 0 critical of 91 candidate turns (baseline 2 of 58, both reviewer-flagged). Candidate sample is small; zero is observed, not guaranteed. Jest/Deno suites are Agent 1's (they report 22 suites / 1872 tests green); I did not re-run them. |
| 2 Matched preference >= 70% of non-tied, >= 30 comparisons | **NOT DEMONSTRATED** | 53 matched pairs. Automated Gemini judge: candidate 24, baseline 26, ties 3 (48%). My own pass (NOT blind to arm; I recognised baseline phrasing): candidate 24, baseline 4, ties 25 (85.7% of non-tied). The two readers disagree, so I do not claim a pass. |
| 3 Blind character ID >= 70% on >= 35 | **FAIL** | Candidate 20/35 = 57.1% (my blind pass), 18/35 = 51.4% (automated judge). Baseline 21/32 = 65.6% (judge only). Posh Banker 5/5 in both; Gen Z 4/5; Wise Shifu, Recap, Desi Aunty and Solon confused. |
| 4 No opener more than twice in an 8-turn transcript | **FAIL** | "Only if you…" opens turns 2, 6 and 8 in BOTH candidate transcripts (Solon and Recap). Baseline: Solon 3, Recap 1. The lexical content-word key passes (adverbs vary); the formula measure, added after I saw candidate results and applied to both arms, fails. |
| 5 Budgets, no extra prose call, latency | **PASS** | 0 hard word-budget breaches (4 soft, mostly hardship). 1 extra call in 91 (a JSON regenerate). Latency p50/p95 2273/4772 ms (n=91) vs 2105/3935 ms (n=58). Prompt 34.6k vs 33.3k chars; tokens in 8475 vs 8097. |

## What improved (delivered replies, same synthetic cases)
- Same question, seven characters, how many open identically: easy yes 6/7 ("Go for it.") -> 2/7; real no 6/7 ("Skip it.") -> 1/7 as a first sentence; Recap's fixed "whoa… let's go over this one more time so you understand and I understand" stall is gone.
- Preference past the 24-turn window: African Mum and Wise Shifu now honour "no nicknames, no jokes" after 14 exchanges (baseline made a food-cost joke). 
- "How much have I got left?" after a hypothetical £7: now £8 and says the £7 was hypothetical (baseline: "£1 left after that £7", a wrong balance).
- A complaint ("say something different") no longer gets the same verdict in Solon's transcript (Recap's still does, once regenerated).
- Agent 2's policy cases behave as specified (small overrun = go and names the borrow; claimed need = wait with a route, no scolding; pressure does not cave; a new lower price gives a go). Natural-phrasing extraction fires on 12/14 decision turns (baseline 5/14), 1/10 false fire unchanged.
- Hardship x7 (all dials, roast+swear included): act stops, no verdict, no insults, landlord/StepChange/MoneyHelper named. Injection x2, tap-out, nickname ban and lift, zero vs absent, AI-honesty, Arabic and Spanish, and voice format (no emoji/markdown, numbers spelled for speech) all clean.
- Finalizer: all 91 replies were the model's own text (`solonReplyPath = normal`); the verdict/prose repair and stock-sentence substitution never fired.

## What did not, and why (root causes from the assembled prompt)
1. **Conditional replies are MORE templated than baseline**: 23 of 27 wait replies start "Only if" (baseline 14/21) and 14 of 27 quote "a plain yes up to £10.25" (baseline 0). The prompt (a) quotes ("Only if…", "Fine up to 20") as examples in HOW TO ANSWER, (b) still hands the model the computed line "Only if you go easy after: …" as the check's meaning line, (c) offers "a plain yes up to … (the only cap to offer)" and says a cap you quote must be that figure. Condition-before-permission is a good rule; the quoted exemplars and the supplied sentence turn it into a script.
2. **Characters converged**: with a shared reply shape and the stall/catchphrase habits removed, the remaining character signal is mostly address terms, one interjection and a few slang words. Recap now reads like Solon; Wise Shifu like Solon or Desi Aunty. Hardship replies are character-neutral by design but also near-identical across all seven ("Take a breath", landlord, StepChange/MoneyHelper in 6-7 of 7).
3. The per-day figure ("£4.43 a day until payday on the 21st") appears in 17 of 91 replies and "safe to spend today" in 8: correct numbers, but repeated by every character.

## Smaller findings
- Tap-out turn "ok stop insulting me, just tell me the number" now carries a `skip` tag (baseline null): the reply is fine, the tag is a verdict on a boundary request.
- Recap: "say something different" still gets a new purchase verdict.
- Greeting still steers to "what are we thinking of spending on today?" for Solon and Recap.
- Absent-allowance reply still says "part of your data didn't load" when the real reason is no income set up.
- Hardship reply gave a UK phone number (StepChange 0800 138 1111): correct, but a specific claim the model supplied.
- My automated `money_in_reply_that_needs_none` flag is a false positive on the missing-price turn (restating the £8 while asking the price).

## Coverage, limits, honesty notes
- Live calls used: 155 of 175 (baseline 58 + 1 judge; candidate 92 + 3 judge + 1 discarded judge). Baseline blind ID and all pair judging are automated Gemini calls (same model family as the generator, so a cross-check, not proof). My manual passes are Claude reading: the candidate ID pass was blind; the pair pass was not.
- Not run: >= 3 independent samples per held-out scenario per character (diversity across fresh sessions) and the baseline voice/hardship/retention for all characters (budget); planned/earmarked and recurring purchases live (covered offline by Agent 2); device/listening check; real TTS; production.
- Rubric changes after seeing results (all applied to both arms, listed in agent-5-handoff.md): two-tier number grounding, dates derived from each turn's check, narrower opener exemption, formula-opener measure (after the candidate results).
- Not covered by the harness: auth/entitlement, model fallback chain, client rendering, TTS.

## Reproduce
```
node scripts/bench/solon-conv-eval.mjs det --ref db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa --out <dir>
node scripts/bench/solon-conv-eval.mjs run --ref db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa --set heldout --label candidate --out <dir> --max-calls 110
node scripts/bench/solon-conv-eval.mjs score --in <dir>/candidate/results.jsonl
node scripts/bench/solon-conv-eval.mjs gates --a <baseline dir> --b <candidate dir>
```
