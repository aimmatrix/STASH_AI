# Phase 29: documents, combined journeys, final review (run 10)

- Docs: PLAN.md section 16; REPORT.md known limit (held photo lost on a crash); `.env.example` switches; `docs/privacy-additions.md` run 10 (photo hold, kept subject 24 h, Plaid names never to a model).
- `test/run10-e2e.spec.ts`: journeys 1-4 with all switches on through the real paths; journey 3 found a defect (fixed, final review fix 3).
- Final review (Fable): round 1 CHANGES (pause swallowed during the wait; one-word official names hid transfers), round 2 CHANGES (money-in regression from the name fix), round 3 PASS at b8c44bcb.
- Probes: no path logs a spend twice; a held photo is never read for someone who stopped; no new image byte, bank detail or person name in a log or model prompt; a subject reply is logged only when it has a spending word.
- Terra live test script: `docs/stash-assistant/RUN10-TERRA-TEST.md` (main checkout).
