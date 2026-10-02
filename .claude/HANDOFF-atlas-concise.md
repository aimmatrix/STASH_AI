# Atlas: shorter replies + no more "wipe" on send (overnight 29 Sep 2026)

## Update 29 Sep, 11:59 UTC: shorter replies are LIVE
- You deployed `gemini-proxy` v171 from the deploy tree. All users now get the shorter replies, with no app update needed.
- Rollback is v170, in `.live-gemini-proxy-v170/`.
- The app "wipe" fix was MERGED to origin/main at 4a139e88 (prompt commit a714e8e4). It's still in no OTA; the next OTA prepared from main after 4a139e88 will carry it.
- The full Jest run had one failure, `__tests__/onboardingOfferStep.test.tsx`. It fails identically on origin/main before these commits, so it isn't caused by this work.

## What you'll see, and when (as of the night before)
Nothing changes on your phone yet. Everything is built and tested, but nothing is shipped:
- **Shorter replies:** a server change. Users get it as soon as `gemini-proxy` is deployed, with no app update needed.
- **No wipe on send:** an app change. Users get it only in the next OTA or build.

Nothing was committed, deployed, or published.

## 1. Shorter Atlas replies
- **What changed:**
  - Normal questions: 1-2 sentences, 40 words or fewer (was 1-3 sentences, 70 words).
  - Explicit "break it down" requests: 4 sentences at most, 80 words or fewer (was 5 sentences, 130 words).
  - Greetings and thanks: one sentence under 20 words.
  - Rule: "Say the most useful thing and stop. They'll ask if they want more."
  - A final LENGTH rule is now the last thing Atlas reads, because it is the most-obeyed spot in a 55k-character prompt.
- **What stays the same:** Solon and roasts are unchanged.
- **Measured with the eval harness (prod model gemini-3.8-flash, 86 Atlas items):**

  | | Before | After |
  |---|---|---|
  | Median words per reply | 31 | 25 |
  | Longest 10% of replies | 58 words | 45 words |
  | Accuracy | 100% | 100% |
  | False claims / criticals | 0 | 0 |

- **Example:**
  - Before (58 words): "You have 7 days left until your next allowance on Thursday, 1 October. With ₦45,000 in safe-to-spend, you are in great shape… Log what you spend today and I can be more precise."
  - After (13 words): "You have 7 days left until your next allowance on Thursday, 1 October."
- **Still long:** hardship and thin-data replies (50-67 words), because other rules require their caveats. Say if you want those trimmed too.
- **Re-checked on the exact tree that would be deployed** (live v170 + change, 50 cases): PASS, 98% (49/50), 0 false claims, 0 criticals, median 23 words.
  - That run caught one issue: the first wording ("give the one number that decides it") made Atlas squeeze a £ figure into an off-topic refusal once.
  - I reworded it to "If a number decides the answer, give only that one number". That case then passed 3/3.
  - The only remaining failure is a Solon voice item. Its prompt is byte-identical before and after this change (same prompt hash), so it's model noise, not this change.
  - Codex reviewed everything before that one-line rewording; the rewording itself was checked by tests and the eval only.

**Deploy, when you want it live.** The deploy tree is `../STASH_AI-atlas-concise-deploy`, on branch `deploy/gemini-proxy-concise-on-live-v170`, uncommitted. The branch's HEAD commit is 5f0de0a6, but the files are the live source.
- It is the exact source of the LIVE gemini-proxy (v170, downloaded tonight) plus only this change: 3 lines in `_shared/atlasPrompt.ts` and 21 in `_shared/conversationStyle.ts`.
- Why that tree: live doesn't match main or any single commit, and deploying from main would ship other unreviewed server changes.
- Tests on that exact tree: 197/197 pass.
- To deploy, ask me to "deploy the Atlas concise proxy", or run from that folder: `supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt`.
- Rollback is to redeploy the untouched live v170 source, saved at `../STASH_AI-atlas-concise-deploy/.live-gemini-proxy-v170/` (deploy from inside that folder).

## 2. The "everything wipes away" glitch
- **Cause, confirmed on the simulator (before/after videos attached):**
  - The first message of a chat creates the conversation, which is every session after 30 minutes idle.
  - When the reply arrived, the screen adopted the new conversation id and ran its "you switched chats, clear the screen" logic.
  - For about 0.3 s your message and the reply vanished, and the Atlas intro + starter chips (the "home screen") showed.
  - Then everything reloaded and the reply's typing animation played a second time.
- **Fixed:** the screen now recognises it's the same chat, keeps the bubbles and skips the pointless reload.
- **Smoothness fixes found along the way:**
  - A small spinner above the thread that never went away after the first reply. It is in the current app; it's fixed now.
  - A stray "Hey I'm Atlas" greeting that could get injected after the wipe.
  - A failed first message could be duplicated on resend and sent to the AI twice.
  - A quick retry after a failed first reply could bring the old question back.
- **Code:** worktree `../STASH_AI-atlas-concise`, branch `atlas-concise-smooth`, uncommitted. The same worktree also carries the prompt change.
- **Files:** `app/assistant/[id].tsx`, `lib/chatSession.ts` (new pure helpers), plus tests.
- **Ships in:** the next OTA / build. Per the OTA safety runbook I did not prepare one.
- **This fix is NOT on main and NOT in any prepared OTA candidate** (ota-yu2LuF, ota-nLyDgZ, ota-wnkcOb all predate it). The path is: commit on `atlas-concise-smooth` → merge to main → then include it in the OTA. An OTA prepared from main before that merge will not have it.

## Checks
- **Tests:** 804/804 across 9 suites, tsc clean, eslint clean, package.json untouched.
- **Codex adversarial review ("Astra"):** 3 passes.
  - Pass 1 found the failed-resend duplicate; fixed.
  - Pass 2 found the retry race; fixed.
  - Pass 3: **approve**, with no findings.
- **Simulator:** before/after recordings on the demo account (prod DB), made in a separate simulator with this worktree's own Metro (port 8096, now stopped).
  - Before: the thread vanished for about 0.3 s and the intro + starter chips showed.
  - After, on the final code: no blank frame, the reply animated in once, no stuck spinner.
  - Clip: `.claude/atlas-concise-proof/atlas-send-before-LEFT-after-RIGHT.mp4`.
  - The runs created three test chats in the demo account: two "How much can I spend today?" (Atlas) and one "Should I buy a £60 hoodie?" (Solon).
  - The replies in the videos still come from the CURRENT live prompt, because the shorter-replies change isn't deployed.

## Noticed, not changed
- **"Your past chats live here" tip:** it dims the whole screen straight after your first reply. It's a one-time tip, but it lands at the worst moment. Worth delaying it or showing it on the next visit instead; your call.
- **User bubbles have no entrance animation:** only replies animate in. Adding one needs a stable list key; a small follow-up if you want it.
