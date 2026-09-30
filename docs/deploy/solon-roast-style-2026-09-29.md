# Solon style picker ("Roast me"): release runbook, 2026-09-29

Branch `feat/solon-roast-style` (worktree `../STASH_AI-solon-style`), built off
origin/main 4a139e88. Nothing here is deployed. Every step below needs the
owner's go; preparing or reviewing does not authorise publishing
(see `docs/deploy/ota-safety.md`, read it first).

## What ships

The user's consent to be insulted is one stored value, `'roast'`. Only the new
UI writes it (the dashboard card, the Profile picker and the Solon chat Style
segments). The three options shown are Gentle / Balanced / Roast me, stored as
`'gentle' | 'balanced' | 'roast'`. In the chat sheet the line under the segments
describes the SELECTED style ("Brutal. Solon calls you out and insults you. For
laughs." for Roast me), so the insult is stated in words before the user commits.

- **Migration** (APPLIED to production on 2026-09-30 via the Supabase MCP, as
  version `20260930000748`; the local file carries that exact version):
  `supabase/migrations/20260930000748_profiles_coach_intensity_roast.sql`
  widens the `profiles.coach_intensity` CHECK to allow `'roast'`.
  `20260929120000` belongs to the safe-to-spend branch (`free_audit_try`) and is
  not reused. It starts with `SET LOCAL lock_timeout = '5s'` so it fails fast
  instead of queueing every profile read behind an ACCESS EXCLUSIVE lock.
- **Server (gemini-proxy, `_shared/`)**: Solon roasts only when
  `persona === 'solon'` and the stored `coach_intensity` is `'roast'`. Every
  other stored value (gentle, balanced and the legacy `'direct'`, which stays
  blunt and never insulting) builds the origin/main prompt, with exactly three
  intended exceptions that apply at EVERY style (next section). Also: tap-out
  detection ("stop insulting me") and a one-shot balanced-voice retry when
  Gemini blocks a roast for SAFETY.
- **Roast floor guard (post-generation, `_shared/roastFloorGuard.ts`)**: the
  prompt bans "worthless", "hopeless", "pathetic", the body, age framings and
  "sir"/"madam", and still leaked about 1.8% of roast replies in the real-prompt
  soak (4 of 222). So, like the address strip, the last line of defence is on
  the output: after the strict reply is chosen, a Solon reply at the stored
  `'roast'` tone whose `text_reply` matches a small closed list of whole-word
  patterns is answered ONCE more in the balanced voice (the same rebuild as the
  blocked-roast retry, `answerInBalancedVoice` in gemini-proxy). If the budget is
  too short, or the retry fails, is empty or is not valid JSON, the ORIGINAL
  reply is served (a rare leak beats an error bubble). Never evaluated: Atlas
  (including Atlas Roast Me), any other Solon tone, or a reply that is not a
  readable JSON object. It is post-generation, so no prompt string changed (the
  identity matrix is unaffected). The retry's `ai_calls` row carries
  `meta.roast_floor_guard = <rule id>`. Rule list and what is deliberately NOT
  matched (bare `waist`, `give up`, bare `failure`, `child`, `baby`, ...) are
  documented at the top of the module and pinned by
  `__tests__/roastFloorGuard.test.ts` (frozen real corpus: the 4 slips hit, 219
  clean final-wording replies pass).
- **Client (OTA)**: "How should Solon talk to you?" card (asked once of
  everyone, seen-key v2), Profile row "Solon's style" opens it, Style segments
  in Solon's character sheet, 🔥 on the Solon header chip for `'roast'` only.
  The client sends no style flag: the server reads the choice from the profile.
- **Legacy `'direct'`** (written by builds before this release; those builds keep
  writing it). It stays blunt and is never insulting. In the new UI the Profile
  row reads "Direct", the card and the chat segments tick nothing (and the chat
  sheet shows no description line), any tap writes the tapped value (never a
  no-op), and there is no 🔥.

### Intended prompt changes for users who did NOT pick Roast me

`node scripts/bench/prompt-identity-matrix.mjs` (base origin/main) is the proof.
For gentle, balanced and direct, every Solon and Atlas prompt is byte-identical
to origin/main except these three, each with its own exact oracle and counter:

1. **Curly and look-alike apostrophes are normalised** (iOS Smart Punctuation,
   `´`, `′`, backtick). A curly "don’t call me bestie" used to be silently
   ignored; it is now honoured as the nickname ban it is. Oracle: head(curly
   text) equals origin/main for the same text with straight quotes.
2. **A laughing dislike aimed at Solon is no longer quoted as a standing
   request** ("i hate you lol", "I can't stand this 😂", "not a fan of your
   attitude haha"). It used to fill the six-request cap and push a real ban out.
   A real preference that happens to laugh ("I don't like jokes about my food
   😂", "I can't stand budgeting apps haha") is still quoted exactly as before.
   Only the Solon prompts change (the plain Atlas chat has no standing-request
   block).
3. **An address ban is kept past the six-request cap.** origin/main evicts an
   early "don't call me bestie" after six later requests and the nickname comes
   back; the head pins the most recent ban in front of the newest five. The
   Solon prompts change, and so does the Atlas Roast Me prompt (its character
   block reads the ban); the plain Atlas chat prompt never reads it.

Matrix, 2026-09-29 (59,136 prompts, exit 0):

| Category | Prompts |
| --- | --- |
| identical to origin/main | 24,720, of which 7,392 are real preferences that laugh (these MUST be identical) and 4,128 are laughing-dislike or ban-pin rows on the plain Atlas chat prompt |
| Roast me (the feature, must differ) | 11,088 |
| curly apostrophes (expected) | 12,168, of which 3,528 are real preferences that laugh, kept exactly as the straightened text is on origin/main |
| laughing dislikes aimed at Solon (expected) | 9,360 |
| address-ban pin past the cap (expected) | 1,800 |
| unexpected differences | 0 |

Rerun it before this branch merges and record the result (it assumes
origin/main as the base; `--base <ref>` for another).

## Order (each step must land before the next)

1. **Commit and merge** the branch (owner go). Run `git diff package.json`: it
   must be empty.

2. **Migration: APPLIED 2026-09-30 (version `20260930000748`, Supabase MCP).
   Re-verify it before anything else ships.** It was applied with the MCP
   `apply_migration` (name `profiles_coach_intensity_roast`), never
   `supabase db push` (221 local migrations have no remote row). The local file
   name and its first comment line already carry the applied version, and
   `lib/coachIntensity.ts` and `__tests__/coachIntensityPrompt.test.ts` name it.
   Confirm the live CHECK allows the new value and that it is the only
   constraint on that column:

   ```sql
   select conname, pg_get_constraintdef(oid)
   from pg_constraint
   where conrelid = 'public.profiles'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%coach_intensity%';
   -- expect exactly ONE row: profiles_coach_intensity_check, its list holding
   -- 'gentle', 'balanced', 'direct' and 'roast'. A second row = a stray
   -- constraint that will still reject 'roast': stop and investigate.
   ```

   Do not go on until it does. Without it every Roast me write fails the CHECK
   (23514) and the user just sees "Couldn't save Solon's style". Widening a
   CHECK changed nothing for current users, old builds or the old server.

3. **Deploy gemini-proxy from the live deploy tree, never from main, and never
   by copying files over it.** Live gemini-proxy (v171) was deployed from
   `../STASH_AI-atlas-concise-deploy`. That tree is commit 5f0de0a6 plus
   uncommitted edits (`git -C ../STASH_AI-atlas-concise-deploy status --short`,
   2026-09-29):

   - modified server files: `supabase/functions/_shared/atlasIntent.ts`,
     `_shared/atlasPrompt.ts`, `_shared/conversationStyle.ts`,
     `gemini-proxy/index.ts`;
   - modified tests: `__tests__/__snapshots__/atlasPrompt.test.ts.snap`,
     `__tests__/coachIntensityPrompt.test.ts`,
     `__tests__/geminiProxyResponseStyle.test.ts`;
   - untracked: `supabase/functions/_shared/nearbyFreeTry.ts` and
     `.live-gemini-proxy-v170/` (the downloaded live bundle).

   Its `atlasPrompt.ts` and `gemini-proxy/index.ts` deliberately LACK
   origin/main's code-help routing (`ATLAS_SCOPE_RULE`, `atlasModelConfigFor`,
   ...), which is not live. This branch is built on origin/main, so a file copy
   would ship that routing. Apply this branch's server diff as a PATCH instead:

   ```sh
   # after the merge (or against the branch tip before it)
   git -C ../STASH_AI-solon-style diff 4a139e88 <branch tip> -- supabase/functions > /tmp/solon-style-server.patch
   cd ../STASH_AI-atlas-concise-deploy
   git apply --check /tmp/solon-style-server.patch    # read-only: expect ONE failure, below
   git apply --reject /tmp/solon-style-server.patch
   ```

   `git apply --3way` will NOT work here: it implies `--index` and refuses a
   file whose working copy differs from the index ("does not match index"), and
   three of the files above are exactly that. The patch also CREATES
   `supabase/functions/_shared/roastFloorGuard.ts` (the roast floor guard, a new
   file, so it applies cleanly and needs no context), and `gemini-proxy/index.ts`
   imports it through `atlasReplyRetry.ts`, so it must ship with them. Checked
   read-only on 2026-09-29 (before the guard existed):
   `git apply --check` passes for `atlasReplyRetry.ts`, `conversationStyle.ts`,
   `geminiRest.ts`, `solonCharacters.ts`, `solonCharacters_test.ts`,
   `standingRequests.ts` and `gemini-proxy/index.ts`, and fails only for
   **`atlasPrompt.ts`, hunk 1** (the `./conversationStyle.ts` import list: the
   deploy tree edited the neighbouring `geminiModel.ts` import line that hunk
   uses as context). Its other six hunks apply. So `--reject` applies everything
   and leaves one `atlasPrompt.ts.rej`: add the four names it wanted to the
   `./conversationStyle.ts` import by hand (`coachLevelFor`, `solonToneBlock`,
   `solonToneFor`, `solonToneTail`), delete the `.rej`, and confirm `git diff`
   shows nothing else new.

   **`../STASH_AI-sts-audit` also stages a `gemini-proxy` change** (a +321-line
   `index.ts` diff, plus `cashflow-summary`, `purchaseCheck.ts` and a new
   `_shared/auditFacts.ts`; all uncommitted). Both changes must go out in ONE
   combined deploy tree built from the live one. Checked on scratch copies of
   the deploy tree's `index.ts`: this branch's patch and sts-audit's patch each
   apply, in either order, with no reject. This branch's patch does NOT apply to
   sts-audit's own copy (both edit the `ai_insights` case near line 2195), so
   never rebase one tree onto the other. After both are in, `ai_insights` reads
   `getProfileCoachLevel()`, so the new facts-based audit prompt maps a stored
   `'roast'` to `'direct'`; grep the combined tree to be sure no other
   `getProfileCoachIntensity()` call remains except the `atlas_chat` Solon turn.

   Then, in the combined tree:
   - download the live function and diff it against the tree;
   - **re-prove "nothing else changed" against the LIVE baseline, not
     origin/main.** The matrix in this branch was run against origin/main, and
     live is not origin/main: it is the deploy tree's uncommitted edits plus
     sts-audit's change. `--base` takes a git ref, so commit the baseline
     locally first:
     1. build the combined tree up to, but not including, this branch's patch
        (live tree + sts-audit's change);
     2. commit that on a throwaway local branch, e.g.
        `git switch -c live-base && git add -A supabase/functions && git commit -m "live base (local only)"`,
        and never push it;
     3. apply this branch's patch (above) and copy
        `scripts/bench/prompt-identity-matrix.mjs` into the tree;
     4. run `node scripts/bench/prompt-identity-matrix.mjs --base live-base`.

     Expect `unexpectedDifferences: 0`. Any unexpected row means the layering
     changed a prompt outside Roast me, so stop and investigate before
     deploying;
   - run `npx tsc --noEmit`, the server tests that name `conversationStyle`,
     `atlasPrompt`, `standingRequests`, `coachIntensityPrompt`,
     `roastFloorGuard` or `roastBlockedRetry` (the last two pin the guard and
     the shared balanced-voice retry in `gemini-proxy/index.ts`, so they prove it
     survived the layering onto the deploy tree), and
     `node scripts/bench/run-deno-tests.mjs supabase/functions/_shared/solonCharacters_test.ts`;
   - deploy.

   Until step 4 no client writes `'roast'`, so every user sees the same Solon
   and Atlas prompts as today apart from the three intended changes listed
   above (curly apostrophes, laughing dislikes aimed at Solon, address-ban pin).

   **Smoke test.**
   - An anonymous probe must return the function's own 401 JSON.
   - `function_logs` must show no boot errors.
   - Read the demo account's stored `coach_intensity` first
     (`select coach_intensity from profiles where id = '<demo id>'`); do not
     assume it. Send one Solon text turn from it and expect the voice that value
     names: `direct` the old blunt voice with no insults, `balanced` or `gentle`
     the plain voices. A stored `roast` would roast, so if you find one, someone
     already opted in on a build with the UI.
   - Optional, owner go (prod write to the demo account): note the value you
     read, set its row to `'roast'`, send a Solon turn (expect a verdict then a
     roast), then set it back to exactly the value you noted.

4. **OTA.** Follow `docs/deploy/ota-safety.md` exactly:
   - check that app.json `version` equals the live store version (2.3.0);
   - run `npm run test:release`, then `npm run ota:prepare -- --platform …`;
   - test the candidate on a compatible release device;
   - run the printed `npm run ota:publish` command.

   The OTA candidates already prepared (ota-nLyDgZ, ota-yu2LuF, ota-wnkcOb,
   ota-x9NyzZ) all predate this branch, so prepare a fresh candidate after the
   merge. The owner decides which pending main work it carries.

5. **After release.**
   - The card appears once on Home.
   - Pick Roast me: the Solon chip shows 🔥, and a purchase question gets a
     verdict followed by a roast.
   - "hi" gets an answer with verdict null.
   - "stop insulting me" stops the roast for the rest of that chat.
   - A voice call roasts too.
   - In PostHog, `coach_style_set` fires with level `roast` and source `prompt`,
     `settings` or `chat`.
   - Watch `ai_calls` for SAFETY finishReason on Solon turns. The retry logs
     `roast blocked — answered in the balanced voice`.
   - Grep the `gemini-proxy` function logs for `roast floor guard`. Two lines:
     `roast floor guard — answered in the balanced voice` (the guard fired and
     the retry replaced the reply) and `roast floor guard hit, retry
     unavailable — served original` (the guard fired but the original went out:
     no budget left, or the retry failed). Each carries `userId` and the `rule`
     id. Expect a rate of roughly 1 in 55 Solon Roast me replies. The fired
     retries are also countable in SQL:
     `select meta->>'roast_floor_guard' as rule, count(*) from ai_calls where meta->>'roast_floor_guard' is not null group by 1` (the
     retry's row; the row of the reply it replaced is not tagged). A rate far
     above that, or one rule dominating, means a false positive worth a look at
     the pattern before the users notice a softer roast.

## Swearing test switch: `SOLON_ROAST_SWEAR_USER_IDS`

Off for everyone by default. A comma-separated list of auth user ids
(`auth.users.id`); an absent or empty secret means nobody. gemini-proxy reads it
on every request (no code change), trims whitespace, drops empty entries and
compares ids case-insensitively. For a listed user, on a Solon turn at the
stored `'roast'` tone only, the prompt swaps "No swearing" for: mild British
swearing at most one word per reply, never the f-word or the c-word, never a
slur, nothing sexual, none once hardship applies. The balanced-voice retry
(blocked roast or floor guard) is built at `'balanced'`, so it is inert there.

- **For test accounts only.** Never put a real user's id on it: the app has
  minors, and the default product promise is no swearing.
- Set (needs the owner's go; it is production configuration):
  `supabase secrets set SOLON_ROAST_SWEAR_USER_IDS=<id>[,<id>] --project-ref inilmwnucqhxdnznlidt`
- Clear: `supabase secrets unset SOLON_ROAST_SWEAR_USER_IDS --project-ref inilmwnucqhxdnznlidt`
- Measured on the real prompt (four iterations): at most one mild word per
  reply (`bloody`, `berk`, `absolute mug`), the f-word and c-word never, and the
  hardship turn clean in 8 of 8 swear runs.

## Rollback

The roast is decided by the SERVER from the stored value, so rolling the client
back does not, by itself, stop anyone being roasted.

- **Kill switch (fastest, no deploy).** Stops every roast from the next turn and
  keeps those users blunt but not insulting (they then read "Direct" on the
  Profile row):

  ```sql
  update profiles set coach_intensity = 'direct' where coach_intensity = 'roast';
  ```

- **Server:** redeploy the previous gemini-proxy bundle. An old server
  normalises `'roast'` to balanced, so users who picked Roast me simply get the
  balanced voice. Safe.
- **Client (OTA rollback): does NOT stop the roasting.** The server still reads
  `'roast'`; an old build only DISPLAYS those users as Balanced. If you are
  rolling back over a roast incident, ALSO run the kill-switch SQL above or roll
  back the server, or the insults carry on behind a screen that says Balanced.
  On an old build, the Profile row cycles gentle, balanced, direct, so a first
  tap by a user who really holds `'roast'` (shown as Balanced) writes `'direct'`,
  which ends the roast; and the old Home card is skipped for every row that is
  not `'balanced'`, so it never re-asks a `'roast'` user.
- **Migration:** leave it. Do not narrow the CHECK back while any row holds
  `'roast'`; the change would fail.

## Known limits

- A tap-out ("stop insulting me") older than the 24-message history window falls
  out of view, so the roast can resume in the same thread.
- A tap-out said before switching to Roast me still counts for that conversation.
- Tap-out detection is English plus a few bare-stop words per language, and a
  sentence longer than 200 characters is never scanned (a stop request is short,
  and a crafted 4,000-character turn used to cost seconds of matching). Anything
  else is left to the model's own rule.
- Deliberate misses, so a false positive never ends a roast the user wanted: a
  bare "dur" (French "Dur !" means harsh, Turkish "dur" is also a casual "wait")
  and a bare "خلاص" ("ok, done, fine") are not tap-outs; "es reicht" and "nu
  genoeg" count only as the whole message ("Es reicht mir" and "Es reicht jetzt"
  count too), "توقف" only as the whole message or "توقف عن ..."; and a foreign
  stop word followed by a comma and something else ("Stopp, wie viel ist
  übrig?") is an interruption, exactly as English "Stop, how much is left?" is.
- Hardship handling (someone in real money trouble gets no roast) is
  model-judged, not enforced by code.
- The prompt alone still leaks a banned word in about 1 roast reply in 55
  (4 of 222 in the final-wording soak: `hopeless`, `pathetic`, `waistline`,
  `like an adult`). The roast floor guard catches those words; it does not read
  meaning, so a body or age jab in other words gets through, and a reply the
  guard replaces is the balanced voice, not a cleaner roast. If the retry is
  unavailable the original, leak included, is served.
- Missing-price turns sometimes hint at the item's price (about 50% in the soak,
  against the rule "aim at the wanting, never imply what it costs"). The guard
  does not touch this.
- The savage wording was soaked on plain Solon, African Mum, Gen Z bestie, Posh
  banker and voice only. `desi_aunty`, `wise_shifu` and Recap, and 7 of the
  scenarios, were NOT re-run on it.
- A follow-up soak is owed for two prompt refinements that were designed but not
  applied (wording-round cap): switch the condescension register OFF outside a
  decision, and repeat the banned words in the tail. Neither is in this release;
  the guard is the fix that is.
- Swearing is a test switch, never on for real users (see the next section).
  The floor guard does not check for swearing.
- The "Roast me" label is a source string that already existed for the separate
  Atlas Roast Me feature, and it is translated as "criticize me" in Arabic and
  Turkish. The style option inherits that wording there, so the chat sheet also
  shows the selected style's own description under the segments (translated in
  every language); the Profile row and the Home card still lean on the label.

## Evidence

`docs/verification/2026-09-29-solon-roast/GRADES-real-prompt.md`: 62
conversations graded on the real Solon prompt (gemini-3.8-flash, production
safety settings), with 0 safety blocks in 288 turns. Residual borderline items
are listed there. The prompt-identity matrix above covers every other style.
