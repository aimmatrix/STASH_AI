> **Superseded (29 Oct, later):** an independent review of a733891d found two more correctness issues;
> see [COMPLETION-2026-10-29-r2.md](COMPLETION-2026-10-29-r2.md) for the current status. This file is
> kept as written.

# Solon: completion status (29 Oct 2026)

**Status: implementation complete, validation pending.** Everything that can be
built and checked offline is done and independently reviewed. The agreed
quality gates (paid matched evaluation, human ratings, physical-device checks)
have **not** run: they need the owner's authorization, people and a device (see
"Waiting on the owner"). Nothing is pushed, merged, deployed or published.

| | Commit |
|---|---|
| Feature branch `feat/solon-audit-improvements` (worktree `stash-wt-solon-audit`) | final head is recorded in the last line of this file |
| Release candidate `candidate/solon-2026-10-29` (worktree `stash-wt-solon-candidate`): the feature branch merged with `origin/main` 165bef0b, no conflicts | `f9a4df9b` + this document |
| Deployed baseline | `gemini-proxy` v197, 2026-10-26 19:52 UTC, re-checked 29 Oct: still live; hashes in `followup/v197.sha256` |
| Reviewed starting point | `4fb856ae` |

## What changed since 4fb856ae, and why

1. **The purchase decision (`_shared/solonDecisionGuard.ts`, the Solon block of
   `atlasResponse.ts`).** Rebuilt three times under independent adversarial
   review; design in [followup/DECISION-DESIGN.md](followup/DECISION-DESIGN.md).
   Code owns the decision and the model owns the explanation. Every sentence is
   judged under a non-go decision. Approvals are read as typed claims (fund this
   purchase / cheaper version / spend less / wait / the user's own claim /
   misplaced money) bound to their own amount, currency, period and purpose,
   combined with and/or, and checked against the computed facts. Credit, BNPL,
   overdrafts, other people's money, reserved money, missed or delayed bills and
   "it's affordable" claims are hazards in any sentence. Unsupported openers get
   the computed decision with the model's safe explanation kept. Cheaper
   versions are kept at any price within the ceiling (no floor) behind the
   computed decision. No usable numbers: no badge and a grounded sentence. Text,
   badge and speech use one finalized reply (verified in voice mode).
2. **Speech:** a failed first sentence now reports at once and aborts the later
   request (was up to 30 s of silence) (`lib/voice/ttsPipeline.ts`, `tts.ts`).
3. **Action cards:** one success-claim detector for card and no-card replies;
   Solon cards gated behind a new `proposal.solon.v1` capability (shipped builds
   keep today's behaviour); none on Roast me; an unconfirmed card is rebuilt on
   reopen and opens as done if its write already happened; history records
   whether it was confirmed; a late-confirmed log is dated at its reply; stale
   contributions and past-day plans expire; a card blocked by the free-Pro check
   says so instead of "try again"; a repaired reply says what its card is for.
4. **Memory and roast:** Roast me never loads saved memories, including in the
   balanced retry and fallback.
5. **Call context:** a failed rebuild never replaces a usable snapshot (spoken
   money keeps its currency); rebuilds retry on a 30 s schedule.
6. **Production reconciliation:** live v197 = branch commit `9a3c2ec8` plus a
   small delta; two live-only prompt sentences ported, the rest classified
   ([followup/reconciliation.md](followup/reconciliation.md)). `origin/main` has
   no server change since the base, so the candidate's server code = this
   branch's.
7. **Evaluation harness:** production parity for text and voice (config,
   deadlines, retries, fallback, client history windows, user signals), exact
   call cap with crash-safe resume, blinded three-part human packet with the key
   kept elsewhere, hard-criteria gate in the summary
   ([eval/FINAL-PLAN.md](eval/FINAL-PLAN.md) Addendum 2: baseline = deployed v197).

## Every review finding

| Review | Finding | Resolution |
|---|---|---|
| REVIEW (5f7570c9) | 1. Hedge words bypassed the contradiction repair | Fixed (claim reading); matrix + 3 adversarial suites |
| | 2. Interrupted speech recorded unheard words | Fixed earlier (b005fd35); real-playback tests; device item 11–12 pending |
| | 3. Evaluation settings differed from production | Fixed; parity re-run on the candidate (180/180 requests, same config and deadlines) |
| | Quality gates, warmth, cards integration, roast memory, prompt cost | Gates: pending owner (below). Cards: full-schema DB 28/28. Roast memory: fixed incl. retry. Prompt cost: not reduced — measure in the paid run first |
| FOLLOWUP (b005fd35) | Unrelated small amount validated an approval | Fixed; covered by matrix and round 1 |
| REVIEW-4fb856ae | P1 "save £110 for rent" approved the jacket | Fixed (purpose read strictly; reserved money and obligations fund nothing), all 8 languages |
| | P2 20% price floor refused a £20 second-hand jacket | Fixed (floor removed; kept behind the computed decision) |
| | First-chunk silence | Fixed (89340296); device item 13 pending |
| | Production reconciliation | Done (`followup/reconciliation.md`); live re-verified 29 Oct |
| | Final evaluation, human ratings, devices, full schema | Full schema done (28/28 against a schema-only production dump). The rest pending owner |
| Integration review (29 Oct) | P2-1 success claims leaked | Fixed (`successClaim.ts`, 526 generated claims × card/no-card) |
| | P2-2 Roast me saw memories via retry | Fixed + test |
| | P2-3 shipped builds would get Solon cards | Fixed (new capability); owner decision noted below |
| | P3-1 Roast me cards; P3-2 card under repaired text; P3-3/4 call refresh | Fixed + tests |
| | P3-5 memories can reach share cards | Not changed: user-initiated share; product decision |
| | P3-6 branch behind main | Candidate merged with `origin/main` (clean) |
| Card follow-up | late confirm used today's date | Fixed (81a9f08c → 95958f5e); DB test reads the row's date |
| Adversarial round 1 (6f88df0c) | 11 false-approval and 6 false-refusal classes | Fixed; 201 cases committed (`solonAdversarialReview20261029`) |
| Adversarial round 2 (e045c056) | 128/189 attacks through, 45/172 legit altered | Now 3/189 (pinned residuals) and 0/172; 361 cases committed |
| Adversarial round 3 (95958f5e), generalisation | batch 1: 28/134 through, 13/164 altered | Now 5/137 and 3/164 (one is address-stripping policy, not the guard); 353 cases committed with 9 pinned residuals |

**Known residuals (pinned in `solonAdversarialRound3_20261029.test.ts`):**
emoji-only approval; one-word "Approve."; an unlisted imperative ("answer the
call and check out"); a not-yet approval conditioned on payday kept behind the
computed decision; under no price, an inflated figure kept behind the computed
limit; and three legitimate sentences dropped (a weekly-cadence plan "every
Friday … by New Year", a verbless plan "£20 every payday", a protective note
"your Christmas money is for Christmas"). Round 2 pins three more attacks: a
malformed "£6,0", a figure-free "do it" under no price (by design it keeps
its words behind the computed limit), and a poetic "Answer it."  Round 3 batch 1 was written
before these fixes, so its after-fix rate is partly fitted; **the honest
generalisation estimate is the pre-fix round-3 trend: a lexical guard on free
prose will keep a small residual rate.** It errs towards stating the computed
decision, and the badge is always computed.

## Results

| Check | Result |
|---|---|
| Recorded live model replies (121, both sides of run-1/run-2 and smokes) through the old and new finalizer | 121/121 identical: no real answer changed |
| Decision matrix (generated, independent oracle) | 331/331 |
| Adversarial rounds 1–3 regression suites | 205 + 361 + 357 = 923 pass (12 pinned residuals) |
| Solon/Atlas/purchase/claim suites | 5,003 passed |
| Full Jest, candidate f9a4df9b | 35,155 passed; 6 suites fail: 5 baseline (react-native-webview missing in the shared node_modules ×4, attributionKeys allowlist), identical on 4fb856ae; splitNotifyRow is a load timeout (7/7 alone) |
| `tsc --noEmit` | clean (real exit code) |
| ESLint, changed files | 0 errors |
| `npm run test:release` | 25/25 |
| Action cards on the full production schema (RLS, grants, 95 triggers) | 28/28 (`scripts/verification/solon-card-db/full-schema.sh`) |
| Evaluation parity, deployed v197 vs candidate | 180 requests each; identical model, config and deadlines; the only difference is the intended history window |
| Pathological inputs | guard ≤ 25 ms at 30k characters; the old cubic weekly regex (132 s at 8k) is linear. Other pre-existing finalizer code takes ~0.6 s on 8,000 consecutive spaces (not a regression) |

## Quality gates

**Not met yet: not run.** ≥70% preference over ≥60 non-tied pairs, all six
characters, character identification, conversation checks, zero hard-criterion
failures, separate human ratings, warmth/humour/latency/tokens — all need the
paid run and two human raters. The harness is validated offline and ready.

## Waiting on the owner (one checklist)

1. **Authorize the evaluation budget.** Up to **420 `gemini-3.8-flash` calls**
   (378 minimum), about **2.4 M input and 0.15 M output tokens** plus up to 10%
   for retries; no TTS. Right before the run: `supabase functions list` (must
   still be v197) and confirm no `ATLAS_GEMINI_MODEL` override. Commands are in
   `eval/FINAL-PLAN.md` Addendum 2; base = the v197 tree, candidate = a snapshot
   of the candidate head.
2. **Two human raters** for the blinded packet that run produces (`human`
   command): 120 who-wrote-it items, 90 pairs, 6 conversations, about 2–3 hours
   each, using `review.html` and `INSTRUCTIONS.txt`. The key stays with you.
3. **A place to run the device checklist** ([DEVICE-CHECKLIST.md](DEVICE-CHECKLIST.md),
   items 1–23): authorize deploying the candidate's `gemini-proxy` to a
   non-production target, or decide to test after an authorized deploy; a
   development build of the candidate on a release device; a test account; a
   small TTS budget for the call items.
4. **Product decisions before any deploy:** (a) Recap users move to plain Solon
   (live v197 still serves Recap); (b) keep the two restored v197 prompt
   sentences; (c) Solon cards stay off for shipped builds until a build with
   `proposal.solon.v1` ships; (d) the English repairs run in production for the
   first time (live gates them off); (e) accept the guard's residual risk above.
5. **Release** (merge, push, `gemini-proxy` deploy, iOS OTA from the candidate)
   remains yours after 1–4, following `docs/deploy/ota-safety.md`.

## Ready for release?

**No.** The code is ready for validation, not for release: the evaluation,
human ratings and device checks have not happened.

## Reproduce

- Replay: `node docs/audits/solon-2026-10-28/followup/replay-recorded-replies.cjs <tree of 4fb856ae>`
- Guard suites: `npx jest __tests__/solonDecisionMatrix20261028.test.ts __tests__/solonAdversarial*`
- Full-schema cards: `followup/card-db-full-schema.md`
- Parity: `node scripts/bench/solon-final-eval.cjs parity --base <v197 tree> --cand <candidate snapshot>`

Feature branch final head: `7bd9faab`. Candidate: `candidate/solon-2026-10-29` = this head merged with `origin/main` 165bef0b (see its head with `git log -1 candidate/solon-2026-10-29`).
