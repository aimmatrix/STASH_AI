# Run 10 second recheck for Terra (Codex `gpt-6.1-terra`)

Recheck of #289 (live recheck R1/R2). You change no code. `https://stashai-production.up.railway.app/api/health` must show version
`088861a78901`; else stop, BLOCKED. Follow rules 1 to 14 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. New made-up receipts in `/tmp/stash-run10-open-items/`: `receipt-costa.png` (COSTA,
2 items, TOTAL £6.45), `receipt-argos.png` (ARGOS, 2 items, TOTAL £18.99), `receipt-asda.png` (ASDA, 3 items, TOTAL £11.25).
If Messages reports `cgWindowNotFound`: `open -a Messages`, activate, wait 3 s, retry up to 3 times.

| ID | Do | Expect |
| --- | --- | --- |
| K0 | Cleanup of the last recheck: send "what did I spend today", find the £60 logged at about 16:01 for the jacket question. Send "undo the £60" (answer "yes" if asked). Then "what did I spend today" again. | The £60 is removed; the total drops by £60. If it cannot be removed this way, say exactly what Stash replied. |
| K1 | "spent £1 on a sweet". Wait 1 minute. Send `receipt-costa.png` with "split this with Sam". Reply "no". Then "split this with Alex". Then "never mind". | After the "no", "split this with Alex" asks for the AMOUNT ("Which one…? Just say the amount…" or "How much…"), naming neither the sweet nor Costa, and never "Who are you splitting it with?". |
| K2 | Send `receipt-argos.png` with the caption "can I afford a £60 jacket?" (photo and words in ONE message if Messages allows; else the words within 3 s). | Two replies: first an answer about the £60 jacket, then "Got your Argos receipt… Add this £18.99…?". Nothing logged for £60 (total unchanged). Reply "no". |
| K3 | Send `receipt-asda.png` with the caption "spent £4 on coffee" (one message if possible; else within 3 s). Reply "no". | One reply: "Got it, £4 on coffee… Also got your Asda receipt… Add this £11.25…?". The total goes up by £4 only. Then "undo" (answer "yes" if asked) to remove the £4. |

Report: a table K0–K3 with PASS, FAIL or BLOCKED, then each FAIL in full (sent, full reply, time, screenshot, steps), then anything odd.
