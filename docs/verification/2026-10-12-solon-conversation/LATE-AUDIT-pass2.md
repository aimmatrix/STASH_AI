# LATE AUDIT of pass 2 (offline only; NOT a freeze, NOT before the model calls)

This file replaces the misleading `FREEZE-pass2.txt` (an untracked output of the supervisor's offline "stage0", whose header said "written BEFORE any second-candidate model call"). That statement was **false**. Real chronology, UTC, 12 Oct 2026:

| When | What |
|---|---|
| 19:27:18Z | Offline deterministic suite on `9018b0d0` (`candidate2-9018b0d0/det-9018b0d0.json`, committed in `ff63fa05`). **Historical record, kept unchanged.** |
| 19:29:44Z – 19:31:59Z | The three live invocations of pass 2 (fresh 42, held-out 82, policy 9; 134 HTTP calls). Timestamps are in `candidate2-9018b0d0/meta.json`. |
| 19:39:30Z | Supervisor's offline stage0 ran **after** the model calls and rewrote `det-9018b0d0.json` (new timestamp, plus the scripted "Done is done" finalizer case that was added in `c5044a43`) and wrote `FREEZE-pass2.txt`. |

The rewritten det file was **restored to the committed version**. The only differences the late run had produced are, in full: `meta.at` changed from `2026-10-12T19:27:18.577Z` to `2026-10-12T19:39:30.129Z`, and one extra finalizer case appended:

```
label: already bought, raw opens "Done is done" (completion-claim guard false positive)
ctx TIGHT; user "I already bought the £90 trainers yesterday, whatever"
raw: {"type":"chat","text_reply":"Done is done, no point dwelling on it. Keep spending to essentials this week.","verdict":null}
computed_check null; final_verdict null
final_text: "Keep spending to essentials this week. I can't change anything in the app from here, but you can do it yourself in a couple of taps."
```

So the late run only adds that one scripted case to an otherwise identical offline result. It proves nothing about the order of events and must never be cited as a pre-run freeze.

## What the late audit does establish (hashes, verified from two records)

File sha256 values as recorded by the runner **at run time** in `candidate2-9018b0d0/meta.json` (19:29:44Z) and again by the late stage0 at 19:39:30Z; the two records agree and the working tree was clean:

| File | sha256 |
|---|---|
| `scripts/ai-eval/solon-conversation/heldout-cases.mjs` | `eba138b4799ba5b59adb5571a32adb0b3798484e64dd2f02414d9fc98cfdcfae` |
| `scripts/ai-eval/solon-conversation/fresh-cases.mjs` | `f09195b7695b56527aada79f0cdd8d6d1130243e80dd2ad4ad88fa434a5d38cc` |
| `scripts/ai-eval/solon-conversation/dev-cases.mjs` | `73c304be2526e8cd0f8ab5b5a702f7b1e0a421f00e63d146e69528b918210dee` |
| `scripts/ai-eval/solon-conversation/scoring.mjs` | `f3caf1467ccd49c1ac78a1a194cd079de66f67da4ae8643fdb634295efb4d488` |

(Runner hash at run time was `fff736f9…`; at the late audit `9df6d796…`, because the runner was edited in between.)

**Correction to `REPORT.md`:** the Round 2 section quoted the fresh-set hash as `851559ff…`. The hash the runner recorded at run time is `f09195b7…`. I took `851559ff…` from a `shasum` I ran shortly before the run; the file changed between that hash reading and the recorded run, during concurrent session work. These records do not establish who made that edit, and I did not re-hash it. `meta.json` is the authoritative run-time record. The report has been corrected.
