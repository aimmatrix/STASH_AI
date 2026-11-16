# Stash Assistant: run 10 open items, CLOSED (16 Nov 2026, evening)

This replaces the 14:27 handoff of the same name. Everything buildable from it is built, merged, deployed to the demo and checked live
by Terra. What is left needs Meta, the owner's decisions, or a provider's approval (section "Still open").

## Where things stand

- **Code:** `feat/stash-assistant-product`, PRs #282, #283, #285–#290 on top of run 10 (#274–#281). Demo live on the tip
  (`/api/health` version shows it). The next deploy descends from this tip.
- **Main:** PR #284 merges the branch (runs 9, 10 and these fixes, only `stash-assistant/`) into main.
- **Demo switches on:** MEDIA, SPLIT, OPEN_CHAT, MULTI_BANK, TYPING, BALANCE, PLAID_SANDBOX_TOOLS, PHOTO_SPLIT, PHOTO_WAIT, CONVO_TOPIC,
  and new **ACCOUNT_MASK** (C1). SCREENSHOT off. `SPLITS_PER_DAY` back to the default 5 after the live tests.
- **Backups** before each deploy in `/app/data/backups/before-*-20261116T*.sqlite` (integrity ok each time).
- **Live test briefs:** `RUN10-OPEN-ITEMS-TERRA-TEST.md`, `RUN10-RECHECK-TERRA-TEST.md`, `RUN10-RECHECK2-TERRA-TEST.md`,
  `RUN10-RECHECK3-TERRA-TEST.md` (this folder).

## Built (each with a test that fails on the code before it)

| Item | What changed | PR | Live (Terra) |
|---|---|---|---|
| A1 | A receipt with no shop name never shows "Shop" or the reader's "Unknown"/"N/A": "Split £14.60: …", logged as "shopping". | #282, #285 | PASS (O1 retest) |
| A2 | A resent photo of a bill already split: "That one's already split" at once. A typed bill is still asked (may be a second dinner). | #282 | PASS (O2) |
| A3 | Receipt + "spent £4 on coffee": ONE short reply, "Got it, £4 on coffee. Also got your … receipt… Add this £X?". A question beside a photo ("can I afford a £60 jacket?") is answered on its own, never logged. | #282, #289, #290 | PASS (O3, K2, K3b) |
| A4 | Words alone get a question, the late photo gets only its read-back. Harder case: "Not the £3 tea, then." before the photo's read-back. | #282, #283 | PASS (O4) |
| A5 | After "no" to a receipt's split, "split this with Alex" asks the amount for 5 minutes (`DECLINED_SKIP_MS`): never that receipt, never a spend logged before it. Naming the amount still splits it. | #282, #287, #289 | PASS (K1) |
| A6 | "save £500 for it" skips a subject closed by "never mind" / "forget it". | #282 | PASS (O6) |
| B1 | "£20 lunch" right after a trip's cost question is logged as lunch (an everyday buy with no trip word is never the subject's cost). | #283 | PASS (O7) |
| B2 | "split £60 dinner with Jay tonight / today / this evening" is the split, not a £60 spend. | #282 | PASS (O8) |
| B3 | Cash ids never repeat when the clock stands still. | #283 | tests only |
| C1 | `ACCOUNT_MASK_ENABLED=1` (Plaid): each account's 3–4 digit mask is kept; a transfer to an 8-digit number ending with one, naming no person or shop, is the person's own move. Masks are taken at LINK time: relink a Plaid bank to fill them. | #283 | tests only (sandbox has no such transfer) |
| Bugbot #284 | Another bank's names no longer hide transfers (whole words, no bank-only names, no person payee); a question with a figure is never a held photo's caption; a "pause" caption reads a held photo first; `mergePhotos` counts pictures read. | #286, #288 | — |

Gates on every PR, from a scratch copy: tsc 0; vitest all passing (8223 at the end; `presence typingWhile`, `e2e "every scenario
button"`, `scenarios`, sqliteStore "three processes" are the known load flakes that pass alone); `npm run e2e` `out/` identical to base;
`eval:plan` 0.

## Not changed, on purpose

- **"undo" after other messages asks "Do you mean the £5 on coffee?"** (D1). That is the design since 10 Nov; a yes undoes it.
- **A3, other order:** "spent £4 on coffee" sent BEFORE the photo is already answered when the photo arrives: two replies, each right.
  Merging them would mean holding every spend text for 8 s.
- **Two different receipts sent within the 8 s photo wait** (R3: WHSmith, then M&S with "pause") are read as ONE picture set, as the
  wait is built for two photos of one long receipt, so the second shop is not read. Send a second receipt after the first is answered.
- **B4** a photo held in the 8 s wait is lost if the server crashes in that window (a clean shutdown answers it). Keeping it would mean
  storing the provider's media links, which the privacy policy says we never keep.
- **B5** (pause grace) and **B6** (the 8 s wait itself) are intended.

## Still open (not code)

- **WhatsApp templates:** all 76 submitted 15 Nov (`whatsapp-template-sids-2026-11-15.txt`) are still **pending** at Meta (checked
  16 Nov 15:20 UTC through Twilio's Content API). When approved, set `WA_TEMPLATE_<NAME>_<EN_GB|EN>` on Railway (docs/whatsapp-templates.md §5).
- **C2 sending money from the chat:** needs Plaid payment initiation in the UK (Plaid's approval), likely FCA cover, and an owner exception
  to "Stash never moves money". Not built. The security run (`feat/assistant-security`, S1.1) is making the Plaid adapter read-only by construction.
- **C3 WhatsApp live test:** Terra could not confirm a WhatsApp chat that reaches the demo (sandbox history only). Needs the owner to
  join the WhatsApp sandbox from their phone, then rerun O9.
- **Privacy policy:** the assistant section on main covers photos, Parallel, xAI, Twilio, LoopMessage, TrueLayer. Before real users with
  Plaid or ACCOUNT_MASK: add Plaid as a provider and one line that "the last 3 or 4 digits of each linked account" are kept.
- **Owner questions (section D of the old file):** unchanged; the live defaults stand.
- **Demo data:** the live tests left the O1 £13.80 and O2 £37.40 splits and an O4 £3 tea in today's demo spending (the £60, £20, £5, £4,
  £3, £2 and £1 test logs were undone). Sandbox only.
- **LoopMessage:** one send failed with "no answer" (16:28:11 UTC); the message was lost, not retried. Worth a retry on a timeout later.
