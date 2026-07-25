# Render budget on tab screens (freeze prevention)

The 2026-07-24 dashboard freeze was a render **livelock**, not a single bad effect: tab screens are
never frozen once visited (there is no `enableFreeze()`), so every visited tab stays live and
re-renders on shared context changes. Cost per render pass is therefore a shared budget, and
`components/Pressable.tsx` uses `unstable_pressDelay`, so once the budget blows, no press can be
recognised and the app reads as frozen while the JS thread is still alive.

Rules when touching `app/(tabs)/*` or dashboard widgets:
- A new widget/child must be `React.memo`-wrapped and receive **stable** props — `useCallback` for
  handlers, `useMemo` for object/array props. Unstable props make memo useless. Analog:
  `components/BalanceHeader.tsx`.
- Child→parent callbacks (`onDone`, `onClose`, `onLayout`, setState props) fire on **user action
  only** — never per render or per effect. That shape is how a cross-component render loop starts.
- Don't add a global `enableFreeze()`/`freezeOnBlur` to "fix" this — it was measured and refuted
  (react-freeze re-runs layout effects at the moment of focus, i.e. on the switch you're speeding up).
  The fix is memoization and fewer trigger fan-outs.
- Never gate a fix on `tsc` alone when another session has uncommitted files in the working tree —
  typecheck what **HEAD** contains, or a half-committed feature will pass locally and break the branch.

# Context management

This project uses **graphify** for context management. OpenWolf is retired (as of 2026-05-25 per user instruction).

- When the user says `/graphify`, invoke the `graphify` skill before doing anything else.
- Do NOT run the OpenWolf protocol: stop reading `.wolf/anatomy.md` before file reads, stop checking `.wolf/cerebrum.md` before code, stop appending to `.wolf/memory.md`, stop logging to `.wolf/buglog.json`. Those files are frozen reference data, not a live protocol.
- Existing `.wolf/*` files are preserved for historical reference only — do not modify them going forward unless the user explicitly asks.
