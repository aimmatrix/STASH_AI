# Run 10 recheck brief for Terra (Codex `gpt-6.1-terra`)

Recheck of the fixes made after the open-items live test: #286 (Cursor Bugbot findings) and #287 (live test O5). You do not change
product code. `https://stashai-production.up.railway.app/api/health` must show version `fe3239303280`; else stop, BLOCKED.

Follow rules 1 to 14 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in `/Users/ammad/Downloads/Projects/STASH_AI-main`. Make NEW made-up
receipt images in `/tmp/stash-run10-open-items/` (a different shop and total each): `receipt-superdrug.png` (SUPERDRUG, 2 items, TOTAL
£7.65), `receipt-greggs.png` (GREGGS, 2 items, TOTAL £5.90), `receipt-wh.png` (WHSMITH, 2 items, TOTAL £12.35), `receipt-m.png`
(M&S, 2 items, TOTAL £9.10). If Messages reports `cgWindowNotFound`: `open -a Messages`, activate, wait 3 s, retry up to 3 times.

| ID | Do | Expect |
| --- | --- | --- |
| R1 | "spent £2 on gum". Wait 1 minute. Send `receipt-superdrug.png` with "split this with Sam". Reply "no". Then "split this with Alex". Then "never mind". | After the "no", "split this with Alex" offers NEITHER the gum (£2) NOR Superdrug: it asks how much (or which). |
| R2 | Send `receipt-greggs.png` alone, and within 3 s "can I afford a £60 jacket?". | TWO replies: the Greggs receipt question ("Add this £5.90…?"), and a separate answer about the £60 jacket. Reply "no" to the receipt. |
| R3 | Send `receipt-wh.png` alone, and within 3 s `receipt-m.png` with the caption "pause" (photo and word in one message). Then "what can I spend today". Then RESUME. | Both receipts are read (WHSmith and M&S named, together or in turn) BEFORE "Paused…". No receipt is lost. After RESUME, Stash answers again. Reply "no" to any receipt question once resumed. |
| R4 | Send `receipt-m.png` again alone, wait for the reply. | Stash already has it ("I already have…"), or asks to add it; never adds it twice. Reply "no". |

Report: a table R1–R4 with PASS, FAIL or BLOCKED, then each FAIL in full (sent, full reply, time, screenshot, steps), then anything odd.
