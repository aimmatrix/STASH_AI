# Phase 15 — remembered answers, settings and receipts

Run 8, base `7ae26dc1`. Status recovered from `RUN8-STATE.md` on 14 November.

- 15.0: owner answers recorded, PASS (`a9aa1171`).
- 15.1: memory and chat, PASS after rework (`62afd7d4`, `f745dfa2`).
- 15.2: search settings and longer find-page waits, PASS after rework
  (`33740d09`, `e49b782d`; later IPA follow-up).
- 15.3: plan settings, PASS after rework (`7a7d6b64`, `58a4ca47`, `f8913756`).
- 15.4: price book and receipts, PASS after rework (`3399b05d`, `14246b01`,
  `c7e74b83`, `fff18fea`).

Accepted limits recorded by the earlier reviews: a narrowly worded request to
ask about loyalty cards again can say too much remains off; an unknown name
without an apostrophe (for example “Siobhans cake”) can be shared as an item;
a bank merge of a cash receipt with a format-specific bank line retains the
main shop key. These are not new review findings from this resume.

The price-book change introduced schema v2; phase 16 raises it to v3. Back up
the live database before any deployment. No deployment was made.

The 14 November resume's whole-checkout validation is in `PHASE-19.md`.
