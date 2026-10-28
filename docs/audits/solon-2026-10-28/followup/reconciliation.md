# gemini-proxy: deployed v197 reconciled with the Solon branch (28 Oct 2026, late)

Read-only against production. Nothing was deployed, pushed or merged, and no
model calls were made. Everything below can be re-checked with the recipe at
the end.

## Sources

| What | Value |
|---|---|
| Live function | `gemini-proxy`, ACTIVE, **version 197**, updated **2026-10-26 19:52:03 UTC** (`supabase functions list`, checked at the start and again at the end of this work) |
| Live source | `supabase functions download gemini-proxy --project-ref inilmwnucqhxdnznlidt --use-api`, 63 files: 62 `.ts` plus `gemini-proxy/deno.json` |
| Hash check | All 62 `.ts` files match the SHA-256 list in `production-source.md`. The full manifest, including `deno.json`, is [`v197.sha256`](v197.sha256) |
| Branch before this work | `4fb856ae` (`chore/solon-prod-reconcile` starts here) |
| Merge base | `ad044b6e` |
| Candidate | this branch's HEAD. The function source is identical from `59c0d93e` onwards; later commits only add docs |

## The finding that explains the whole diff

v197 is **branch commit `9a3c2ec8` plus a small, fully listed delta**. Across
all 62 files, the deployed source differs from `9a3c2ec8` in 8 files and 128
lines. For comparison, it differs from the merge base in 1,656 lines and from
`4fb856ae` in 779. The `9a3c2ec8` commit ("recover the integration branch's
conversation fixes onto main") was committed on 28 Oct, but its content matches
what was deployed on 26 Oct.

So every difference between live and the branch is one of two things:

1. **The live delta over `9a3c2ec8`**, listed in full below. It has three
   origins:
   - **Old server Recap code.** The Recap character was removed on 19 Oct in
     `1b2c791e` (#128), but the tree v197 was built from still had it in the
     server files.
   - **The `fix/solon-responses-v2` pass** (`9ad90c84`, `5f21e49b`,
     `cc78656d`, 14 Oct). The `9a3c2ec8` recovery ported from `bc987cb3` and
     never saw these commits. Its report said "not deployed", but the session
     09 handoff (`287dc5bb`) already found `smallTalkFallbackEnvelope` live in
     v192.
   - **Stale lines:** one out-of-date comment, one untranslated sentence and one
     moved line.
2. **Branch work after `9a3c2ec8`**: commits `970e0145 634fe650 9e5692f1 e3878b59
   28f68e4d b2555a5f 7e9afbf4 5ca46f3b 5d0928ac d8778d57 4cfe4611 1e6e0a85 955d9131
   a1fc1376 d910d6b2 ad342ca6`. These are branch-only (decision a).

I checked this with a three-way merge (`git merge-file`, base `9a3c2ec8`,
ours = branch, theirs = live) on all 8 files. The only live-only hunks are the
ones listed under "Live delta over 9a3c2ec8".

## Per-file decisions

Notes on the columns:

- "vs base": lines that differ between live and `ad044b6e`.
- "vs 4fb856ae": lines that differ between live and the branch before this
  work.
- 48 files are byte-identical to the branch at `4fb856ae`: 47 of the `.ts`
  files plus `deno.json`. They are not listed.

| File | vs base | vs 4fb856ae | Decision | Reason |
|---|---|---|---|---|
| `constants/i18n/languageRepairStrings.ts` | 0 | 32 | (a) keep branch | Live is the same as the base. In `970e0145` the branch rewords "Put aside {amount} a week…" to "If you can spare {amount} a week…" (an offer, not an instruction) in every language |
| `_shared/atlasIntent.ts` | 0 | 3 | (a) | Live is the same as the base. Branch `1e6e0a85` adds help-me routing |
| `_shared/atlasMemory.ts` | 0 | 25 | (a) | Live is the same as the base. Branch `b2555a5f` / `7e9afbf4` add read-only Solon memory, which only runs when the client declares the cap |
| `_shared/atlasPrompt.ts` | 86 | 234 → 232 | (a), plus **one port (c)** | The base-to-live lines are already in `9a3c2ec8`. Live-only: the thank-you sentence (**ported**), the Recap roast rule (superseded by #128) and import order (no effect). Everything else is branch work |
| `_shared/atlasRequest.ts` | 2 | 2 | (a) | Comment only. Live names `20261014210000_…`, but the migration was renamed to `20261014204055` in `86b1a9f2` because that is the name applied live |
| `_shared/atlasResponse.ts` | 231 | 176 | (a); `smallTalkFallbackEnvelope` **not ported, open decision 2** | The Solon verdict helpers and `finalizeAtlasResponse`'s Solon block are byte-identical to `9a3c2ec8` (see "Guard and verdict regions"). Live-only: `smallTalkFallbackEnvelope` (inert in production) and its `SolonCharacter` import |
| `_shared/clientCaps.ts` | 0 | 7 | (a) | Branch adds `SOLON_MEMORY_READ_CAP = 'memory.solon_read.v1'`. `sanitizeCaps` is unchanged |
| `_shared/conversationStyle.ts` | 95 | 2 | (a) | The only live-only token is `'recap'` in `SOLON_COSTUME_IDS`, superseded by #128 |
| `_shared/personaCore.ts` | 2 | 0 | identical | The branch already has the live change |
| `_shared/purchaseCheck.ts` | 547 | 77 | (a); one hunk (b) | Live-only: the Solon small-overrun sentences are template literals, where the branch has `t(...)`. Neither sentence has a translation entry, and `localizedCopy` falls back to the English source with the same interpolation, so the output is identical. Everything else is branch work |
| `_shared/replyAddressStrip.ts` | 0 | 11 | (a) | Live is the same as the base. Branch `970e0145`: a nickname the user allowed by name ("no nicknames except bestie") survives a blanket ban |
| `_shared/solonCharacters.ts` | 298 | 93 → 64 | (a), plus **one port (c)** | Live-only: the conditional-handoff sentence (**ported**), its doc comment (rewritten) and every Recap block (superseded by #128) |
| `_shared/solonTurnKind.ts` | (not in base) | 2 | (a) | The only live-only token is `recap` in `ADDRESSEE`, superseded by #128 |
| `_shared/standingRequests.ts` | 324 | 56 | (a) | Live is the same as `9a3c2ec8`. Branch `e3878b59` / `970e0145` add the English lock, per-preference lifts and allowed nicknames |
| `gemini-proxy/index.ts` | 25 | 59 | (b) for the call plan; (a) otherwise; smallTalk call **not ported** | See "index.ts" below |
| `gemini-proxy/deno.json` | 0 | 0 | identical | |
| `_shared/atlasCallPlan.ts` | branch-only new file | | (b) | The call plan, moved out of `index.ts` (`5d0928ac`). Equivalence is shown below |
| `_shared/solonDecisionGuard.ts` | branch-only new file | | (a) | The new guard. It is being rewritten separately and was not touched here |
| `constants/i18n/languages.ts` | not in the live download | | no action | It is only an `import type` in `localizedCopy.ts`. The deploy bundler drops it, which is why the live download lacks it |

There are no other new or removed files. The candidate's import closure is
the 62 live `.ts` files plus `atlasCallPlan.ts`, `solonDecisionGuard.ts` and
the type-only `languages.ts`, and every file in it resolves.

### index.ts

- **Call plan (b).** These match one for one:
  - `atlasCallBudget({voiceCall, path})` matches the inline ternary: voice
    gives `GEMINI_CALL_BUDGETS.voice`, the tools path gives
    `{16 000, 25 000}`, everything else gives `GEMINI_CALL_BUDGETS.text`.
  - `atlasCallPolicy(budget, startedAt)` matches
    `{thinking:'minimal', retryTransient:true, budget, startedAt}`.
  - `atlasStrictModelOpts(req)` matches
    `{systemInstruction, generationConfig: req.strictGenerationConfig}`.
    Live passes `systemPrompt`, which is
    `const systemPrompt = atlasRequest.systemInstruction`. The balanced retry
    uses `balancedRequest` on both sides.
  - The constants are the same values on both sides:
    `ATLAS_RETRY_HEADROOM_MS 6 000`, `ATLAS_STRICT_MIN_MS 2 × MIN_RETRY_MS`.
  - `parsesAsJsonObject` has the same body.
  - `geminiModel.ts` and `geminiCall.ts` are byte-identical between live and
    the branch.

  The harness parity test (`solonEvalParity`) passes.
- **`plan_guard` (b).** Live sets `body.plan_guard` after `solon_swearing`.
  The branch sets it before `free_scan`. Only the order of keys in the JSON
  changes, and clients read fields by key.
- **Memory read (a).** `isSolonMemoryReadTurn` only runs on a build that
  declares `memory.solon_read.v1`. Shipped builds don't declare it, so they
  are unaffected.
- **`smallTalkFallbackEnvelope` call:** not ported (open decision 2).

### Fields clients see

`index.ts` and `atlasResponse.ts` set the same `body.*` and `env.*` fields on
both sides. The only textual difference is how `env.verdict` gets its value
(`forced ?? modelTag`, which is the same value). No caps were added or
removed apart from the new opt-in `memory.solon_read.v1`.

## Ported (category c)

| Commit | Hunk | Origin | Check |
|---|---|---|---|
| `d8994793` | `atlasPrompt.ts`, thank-you turn line: "…no advice, figures or new question. **Leave out any instruction, reminder or sign-off about money, payday or the plan, and do not name yourself.**" | `9ad90c84` (fix/solon-responses-v2, 14 Oct), live from at least v192 | The line is byte-identical to v197 |
| `6ab71e0b` | `solonCharacters.ts` `solonConditionalFocus` return: "…describe what the purchase changes instead. **When the check gives a date it fits or a cheaper price, offer that as the way through. Size the drop in words (the check sizes it) rather than adding today's allowance, the total left or a day count, and avoid the worn idioms "squeeze" and "tighten your belt".** Their lower spending room…" | `5f21e49b` + `cc78656d` (same branch) | The `return` line is byte-identical to v197. The Recap lens was not restored |
| `59c0d93e` | `__tests__/solonLivePromptParity.test.ts` pins both | — | 7 of 7 fail on `4fb856ae` and pass now |

Both are always-on prompt wording in production, with no flag or cap. Without
them, a deploy would quietly change every Solon thank-you and conditional
purchase turn.

## Guard and verdict regions: nothing to merge by hand

In v197, `atlasResponse.ts` from `// ── Solon verdict` to `const ALREADY_BOUGHT_RE`
(the `HEDGE_RE / NEGATION_RE / REFUSAL_START_RE / POSITIVE_RE /
NEGATED_NEGATIVE_RE / APPROVAL_START_RE` constants and the two-argument
`openerConflict(text, tag)`) is **byte-identical to `9a3c2ec8`**. So is the
18-line `if (d.persona === 'solon') { … } else {` block of
`finalizeAtlasResponse`. v197 has no `solonDecisionGuard.ts`, no
`approvalConflict`, no `withoutAskRidicule` or `repairWeeklySaving`, and no
`verdict_tag_repair` path. Production has **no** behaviour in these regions
that the branch lacks. The branch's later commits replaced it.

What the rewrite should know about how those regions behave in production
today:

- **The English-only checks never run in v197.** Live gates them on
  `!input.languageDirective`. But the proxy always passes
  `languageDirectiveForUser({ lockEnglish: true })`, which for English users
  is `ENGLISH_ONLY_DIRECTIVE`, never `''`. So these never fire in production
  today:
  - the opener guard
  - the `price_uncertain` "How much would the new total be?" clarification
  - the thin-data caveat
  - the memory commitment note
  - `smallTalkFallbackEnvelope`

  The branch fixed this with `isEnglishReplyDirective` (`e3878b59`,
  `28f68e4d`). **Deploying the candidate switches these on for English users
  for the first time.** Production evidence about them is therefore zero.
- Live's `purchaseVerdictSentence` call in the repair passes no `language`.
  The branch passes `input.replyLanguage`.

## Open decisions

1. **Recap.** v197 still serves the Recap character to anyone whose profile
   has `solon_character = 'recap'`. That covers the persona block,
   `SOLON_COSTUME_IDS`, the `ADDRESSEE` regex and the roast rule. The
   candidate keeps #128 ("anyone with recap normalises to plain Solon on both
   client and server"), so a deploy moves those users to Solon. I did not
   count them (no database reads in scope). I recommend keeping #128.
2. **`smallTalkFallbackEnvelope`** (live `atlasResponse.ts` lines 1417–1449,
   its import on line 14, and the `?? smallTalkFallbackEnvelope(atlasTurn)`
   call on live `index.ts` line 2697).
   It never runs in production (see above), so it is not required behaviour
   and was not ported. Porting it as written would be dead code. Porting it
   with `isEnglishReplyDirective` would be a new behaviour: on a model
   failure, Solon would answer a thank-you or greeting with a canned line
   instead of an error bubble. That needs its own decision and a test.
3. **The two restored sentences change the candidate's prompt** compared with
   `4fb856ae`. Any evaluation already run against `4fb856ae` measured a
   candidate without them. The 14 Oct pass that produced them missed 3 of 6
   pre-registered gates (52.5% preference, 32% formula frames, p95 +1.3 s),
   but they are what users get now. Re-run the offline parity check before
   the paid run. If the owner wants them gone, drop them deliberately in a
   commit of their own.
4. **Shipped clients will start getting Solon cards.** The shipped builds'
   `clientCapsFor` (`lib/gemini_v2.ts` on main) declares the full
   `ATLAS_CLIENT_CAPS`, proposal kinds included, on Solon turns too. The
   shipped chat screen renders any `action_proposal` through
   `ActionProposalCard` whatever the persona. So with the candidate
   (`634fe650`), shipped iOS 2.3.5 Solon text turns can show
   log, goal, pot and plan cards. This is new behaviour, not lost production
   behaviour. It has not been checked on a device.

## Recipe

### Re-verify that live has not moved (run right before any deploy)

```
mkdir <new-empty-dir> && cd <new-empty-dir>
supabase functions list --project-ref inilmwnucqhxdnznlidt | grep gemini-proxy   # expect 197, 2026-10-26 19:52:03
supabase functions download gemini-proxy --project-ref inilmwnucqhxdnznlidt --use-api
shasum -a 256 -c <repo>/docs/audits/solon-2026-10-28/followup/v197.sha256        # expect 63 x OK
find . -type f ! -path './supabase/.temp/*' | wc -l                               # expect 63
```

If the version, the timestamp or any hash differs, stop. Someone deployed
after v197, and this reconciliation has to be redone against the new
download.

### Rebuild the candidate deploy folder

Rebuild it from the commit that will actually ship, after the guard and
verdict rewrite is merged. Never reuse an old folder.

```
SHA=<final commit>
mkdir <new-empty-dir>/cand
git archive "$SHA" supabase/functions/_shared supabase/functions/gemini-proxy constants/i18n | tar -x -C <new-empty-dir>/cand
```

Then re-run the three-way check against live:

```
for f in <the 15 differing files>; do
  git show 9a3c2ec8:$f > b; git show "$SHA":$f > o; cp o m
  git merge-file -L cand -L 9a3c2ec8 -L live m b <download>/$f; diff o m
done
```

The only output should be the items already decided above: Recap, the
smallTalk fallback, the template-literal sentences, the `plan_guard` move,
the migration-name comment, import order and the old doc comment. Anything
else is new and needs a decision.

Finally, confirm the import closure resolves inside `cand/`. Every relative
import from `supabase/functions/gemini-proxy/index.ts` must exist; only the
type-only `constants/i18n/languages.ts` may be absent from a downloaded
bundle.

Deploying needs separate authorization. Don't use `supabase db push`.
