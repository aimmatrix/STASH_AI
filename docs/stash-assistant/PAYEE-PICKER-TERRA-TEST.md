# Payee picker live test for Terra (Codex `gpt-6.1-terra`)

The owner is WATCHING the screen: work in the Messages app in the foreground, at a pace a person can follow (about 2 s between steps).
You test PR #305 (one payee name with several accounts, "Which …?" picker, "my payees" list). You change no code.

- `https://stashai-production.up.railway.app/api/health` must show version starting `76401e62`; else stop, BLOCKED.
- Follow rules 1, 2, 4, 5 and 8 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in `/Users/ammad/Downloads/Projects/STASH_AI-main`
  (Messages to the Stash demo number only; record sent / full reply / time for every step).
- If Messages reports `cgWindowNotFound` or the screen is locked: `open -a Messages`, activate, wait 3 s, retry up to 3 times; then
  stop BLOCKED and say the owner must unlock the Mac / open a Messages window.
- MONEY RULE: replying YES only creates a sandbox approval link. NEVER open, tap or follow an approval link, and never approve a payment.
  The payee is saved at the YES; approval is not needed for this test.
- Stash allows 3 payments a day (each YES counts). This script uses exactly 2 YESes. If Stash says the day's limit is reached, stop,
  BLOCKED, and report it.
- Stash replies can take up to ~40 s on iMessage. Wait for each reply before the next step.

| ID | Send | Expect |
| --- | --- | --- |
| P0 | `my payees` | "People you can pay:" with one line per saved account, or "You haven't saved anyone to pay yet…". Note any existing Muhammad Usman lines (an earlier test may have saved some; then adapt numbers below and say so). |
| P1 | `send £1 to Muhammad Usman` | If no Muhammad Usman saved: "What's Muhammad Usman's sort code, account number and the name on their account?" |
| P2 | `60-84-07 12345678 Muhammad Usman` | "Send £1 to Muhammad Usman (Chase account ending 5678)? Reply YES and I'll send you a link to approve it in your bank." |
| P3 | `YES` | "Tap to approve the £1 to Muhammad Usman in your bank: <link>". Do NOT open the link. |
| P4 | `send £1 to Muhammad Usman` | Read-back of the Chase account ending 5678, plus a second line "To pay a different account, send me its details instead." |
| P5 | `04-00-04 87654321 Muhammad Usman` | "Send £1 to Muhammad Usman (Monzo account ending 4321)? Reply YES …" |
| P6 | `YES` | Approval link line. Do NOT open the link. |
| P7 | `send £1 to Muhammad Usman` | "Which Muhammad Usman? Reply with a number:" then "1. Chase account ending 5678", "2. Monzo account ending 4321", "Or send me new details to pay a different account." |
| P8 | `2` | Read-back of the Monzo account ending 4321 (no "different account" line). |
| P9 | `cancel` | "OK, nothing sent." |
| P10 | `send £1 to Muhammad Usman` then `the chase one` | The list, then the read-back of the Chase account ending 5678. |
| P11 | `cancel` | "OK, nothing sent." |
| P12 | `send £1 to Muhammad Usman` then `4321` | The list, then the Monzo read-back. Then send `cancel`. |
| P13 | `send £1 to Muhammad Usman` then `7` | The list, then "Reply with a number from 1 to 2, or cancel." Then send `cancel`. |
| P14 | `list all the current payees I have` | "People you can pay:" including "• Muhammad Usman: Chase account ending 5678" and "• Muhammad Usman: Monzo account ending 4321". |

Report: a table P0–P14 with PASS, FAIL or BLOCKED, each step's sent text, full reply and time; then each FAIL in full (screenshot path,
what differed). Judge wording too: short, plain, at most one question mark per message.
