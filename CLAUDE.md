# Mandatory OTA release safety

Before any OTA work, read `docs/deploy/ota-safety.md`. Use `npm run ota:prepare`
and `npm run ota:publish`; never run bare `eas update` or bypass a failed gate.
Run `npm run test:release`, check shipped native-runtime compatibility, and test
the candidate on a compatible release device. Local `.env` fallback and rebuilding
after verifying can repeat the 17–18 September launch crash. Preparing or reviewing
a fix does not itself authorize publishing it to production.

# Context management

This project uses **graphify** for context management. OpenWolf is retired (as of 2026-05-25 per user instruction).

- When the user says `/graphify`, invoke the `graphify` skill before doing anything else.
- Do NOT run the OpenWolf protocol: stop reading `.wolf/anatomy.md` before file reads, stop checking `.wolf/cerebrum.md` before code, stop appending to `.wolf/memory.md`, stop logging to `.wolf/buglog.json`. Those files are frozen reference data, not a live protocol.
- Existing `.wolf/*` files are preserved for historical reference only — do not modify them going forward unless the user explicitly asks.

# Design bar
Before designing or building any UI, read `docs/design/PRINCIPLES.md` (the simplicity bar: a child could use it, one primary action, tappable things look tappable, delete before you add). Hold every screen, empty state and error to it.
