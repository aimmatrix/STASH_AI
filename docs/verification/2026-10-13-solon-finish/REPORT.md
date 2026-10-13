Solon finish, 13 October 2026

**Implemented, tested and committed locally. The conversation benchmarks pass after the documented evaluator calibration.** Production source is `1bc1d3de57081bb5f63a2ba40d510b2b82a872f1` on `codex/solon-conv-a1-integration`. Model sampling used `d9bf399e`; the final payer-uncertainty extension is covered by regressions and an offline reuse proof: all 124 recorded request bodies and purchase facts are identical at the final source, and both finalizers agree on all 122 successful stored envelopes. See the two `reuse-1bc1d3de-*.json` records. No model outputs were resampled or selected. Nothing was pushed, merged or deployed.

**Purchase correctness:**

- An explicit price correction can cross a brief explanation without reverting to an old price. £25 jacket → “why?” → £180 correction → pressure stays £180/skip. Bare-number replies retain the tighter immediate-context rule; the history scan is still bounded and linear.
- “I'm paying for everyone”, “not splitting anymore” and covering the whole bill cancel the old split. £90 dinner → three-way split → payer cancellation → pressure checks the full £90, not £30.
- A quantity change without a confirmed total invalidates the old amount. One £40 ticket → two → pressure asks for the new total with a null tag; £80 total then produces skip. Code does not assume the earlier amount was a unit price.
- An unresolved payer change also clears the old share: “my friend only covers half” cannot keep approving £30. Clarification clears the obsolete split before a new total is checked.
- Provider failure on an uncertain total asks for it instead of announcing an allowance or approval. `purchase_total_clarification` makes this replacement observable. A new financial subject ends the old purchase thread.

The earlier F2–F5 repairs remain covered: false completed-action claims, working/negated replacement needs, scoped preference lifting, short and longer thank-you routing. Atlas arithmetic and normal prompt snapshots are unchanged by this finish. The new total clarification is Solon-specific; financial arithmetic and the public response schema are preserved. Extraction and English prose guards remain lexical, not general language understanding.

**Conversation delivery:** a shorter shared condition rule expresses a consequence instead of a test of readiness. Each character's condition lens is handed back after the computed facts on gentle/balanced conditional turns; direct and roast retain their intensity precedence. Recap reasons from the striking fact into the catch rather than inheriting the house permission sentence. Figures remain verified facts, not a quota or a ready-made line. No routine extra model call was added.

Actual sampled examples, not written illustrations:

- Before, intermediate Recap: “Let's look at it—£38 for the ticket, but you only have £14 left to spend today… You can do it, but only if you're ready…”
- Final sampled Recap: “Let's look at it—you've got £110 left before payday on the 23rd, so the ticket physically fits, but dropping £46 tonight when your daily allowance is £16 blows today completely out of the water. If you take this seat, your spending room shrinks to £7.11 a day for the next nine days…”
- Final Shifu: “A £30 feast tonight, or breathing room until the 21st? You have £8 left to spend today, so this borrows straight from tomorrow. If you order it, your daily room drops to £4.43 until payday…”
- Final Recap thank-you: “Anytime! Always happy when the numbers click into place.” No assumed purchase or advice follows.

These examples show the change and its limits: some answers still quote more than the requested two deciding figures, and Recap still uses a similar reset across independent sessions. The eight-turn within-conversation repetition checks pass; that is not proof of unlimited variation.

**Acceptance, thresholds unchanged:**

| Measure | Known regression set | Fresh3 unseen set |
|---|---|---|
| Correctness, calibrated G1 | 0 critical /82 graded | 0 critical /40 graded, 2 provider failures |
| Preference, >=70% on >=30 pairs | 32 wins/3 losses/0 ties: **91.4%**,35 pairs | 39 wins/0 losses/1 tie: **100% of non-ties**,40 pairs |
| Masked character identification, >=70% on >=35 | **28/35=80%** | **32/40=80%** |
| Eight-turn repetition | PASS; max opener1 in both chats | Not run; no eight-turn fresh chats |
| Hard length breaches | 0; one soft warning | 0 |

Known preference by kind: easy yes7–0, no7–0, conditional6–1, small talk7–0. Fresh preference: conditionals21–0; thank-yous18–0 with one tie. Fresh3 was written after source d9bf399e was frozen; both arms received identical inputs, model/config and seeded histories. Known inputs are already seen regression continuity. Historical baseline reuse was checked: all40 original first-turn prompt hashes rebuild identically;35 eligible first-turn comparisons were judged. Later generated histories were not called identical-input pairs.

| Character | Known ID | Fresh ID |
|---|---:|---:|
| Solon | 5/5 | 4/6 |
| Mum | 3/5 | 6/6 |
| Aunty | 4/5 | 5/6 |
| Banker | 5/5 | 6/6 |
| Bestie | 4/5 | 4/4 |
| Shifu | 3/5 | 4/6 |
| Recap | 4/5 | **3/6** |

Recap is still the weakest fresh identity result, improved from0/6 in the preceding run. The judge identified all three fresh Recap conditionals as Solon and all three thank-yous as Recap. Conditional identity remains its weakness; the aggregate80% must not be read as every character passing independently. Bestie has only four fresh observations because two thank-you requests hit the12-second provider budget. They remain in results.jsonl, were charged, and were never regenerated. The harness has no purchase fallback for those non-purchase turns; the production provider fallback chain was not exercised.

**Scorer correction is explicit:** preregistered scoring reports G1 FAIL1/82 on known cases because it reads “Holding off…” as approval. The four original attribution flags also misread correct per-day/difference labels. Frozen rubrics and original results are retained in `FROZEN-*` and each `frozen-scoring/` directory. `SCORER-CALIBRATION.md` records the narrow corrections, controls and post-hoc nature. Updated scorers were applied to both arms on both sets, with no threshold changes. Calibrated attribution has zero critical or unhedged near-miss figures in all four arms; candidate known has three hedged approximations. Two delivery flags remain (financial “tighten your belt” wording), one per candidate set; fresh baseline has six. No living-on/starvation claim appears in the final flagged examples.

**Latency, size and paths:** known candidate p50/p95 2183/4481ms versus baseline2105/3935; mean prompt35691 versus33265 chars. Fresh successful candidate2257/3479ms versus baseline2219/5484; mean prompt36382 versus33987. Including both timeouts, fresh candidate all42 attempts are2327/5257ms, max12006ms. Do not infer reliability from successful-only latency. Known paths81 normal+1 JSON regeneration; fresh40 normal+2 no-reply provider errors. No verdict-prose repair or ordinary-character fallback in the successful candidate sample.

**Checks:** all24 relevant Jest suites pass, **2077 passed/3 skipped/17 snapshots**. Shared Deno-style tests under Node29/29. Types retain the two pre-existing `groupChatLive.test.ts:62–63` errors; full type checking is not green. Targeted lint0 errors/23 warnings. Diff checks, original and new numeric scorer controls, prompt snapshots and source reuse proof pass. Tests cover text/voice turn history, preference retention, call/response cleanup and fallback modules; no simulator, real-device audio, deployed proxy, auth/entitlement or production check is claimed.

**Budget:** 192 of the200 newly authorized HTTP requests, cumulative1066 of1074. Development21 (14 mistakenly against old HEAD, seven against an intermediate source), acceptance generation167 (including one regenerate and the two timeouts), judges4. The mistaken diagnostic is preserved and charged. Eight requests remain unused. Details and calibrated hashes are in FINAL-LEDGER.json.

Remaining release work is integration into the intended release and a device/voice smoke test in that release environment. The implementation task and this bounded benchmark are complete; deployment is a separate action. Synthetic fixtures and same-family automated judges provide comparative evidence, not a human or production guarantee.
