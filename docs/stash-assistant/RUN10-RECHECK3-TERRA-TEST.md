# Run 10 third recheck for Terra (Codex `gpt-6.1-terra`)

Recheck of #290 (K3 wording). You change no code. `https://stashai-production.up.railway.app/api/health` must show version
`3b2e335953bc`; else stop, BLOCKED. Follow rules 1 to 14 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. New made-up receipt in `/tmp/stash-run10-open-items/`: `receipt-tkmaxx.png` (TK MAXX,
2 items, TOTAL £14.98) and `receipt-wilko.png` (WILKO, 2 items, TOTAL £8.40). If Messages reports `cgWindowNotFound`: `open -a Messages`, activate, wait 3 s, retry up to 3 times.

| ID | Do | Expect |
| --- | --- | --- |
| K3 | Send `receipt-tkmaxx.png` with the caption "spent £3 on coffee" (one message if possible; else within 3 s). Reply "no". Then "undo" (answer "yes" if asked). | One reply of three short sentences exactly like: "Got it, £3 on coffee. Also got your TK Maxx receipt, 2 items. Add this £14.98 to today's spending?" (no over-budget line in it). The total rises by £3 only; "undo" removes it. |
| K3b | Rerun (the first K3 send was lost by LoopMessage, 16:28:11 "failed (no answer)"): send `receipt-wilko.png` with the caption "spent £2 on tea". Wait up to 60 s. Reply "no". Then "undo" (answer "yes" if asked). | One reply: "Got it, £2 on tea. Also got your Wilko receipt, 2 items. Add this £8.40 to today's spending?". Total up £2 only; undo removes it. |
| K4 | Cleanup: "undo the £1 sweet" (from the last recheck; answer "yes" if asked). | The £1 sweet is removed. If not possible, say what Stash replied. |

Report: a table K3–K4 with PASS, FAIL or BLOCKED, then each FAIL in full (sent, full reply, time, screenshot, steps).
