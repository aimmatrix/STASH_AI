# Phase 16 — reuse of searched prices and finds

Status recovered from `RUN8-STATE.md` on 14 November 2026.

- 16.1: searched prices, PASS after rework (`b34a03fb`, `7785e5d8`).
- 16.2: remembered finds, PASS after rework (`acdc494e`, `2043c79c`).

Sharing is enabled when `SEARCH_ENABLED=1`, except when
`SHARE_SEARCH_PRICES` is `0`, `false`, `off` or `no` (trimmed, any case).
The off switch prevents both reads and writes. Returned external prices
still require deterministic page evidence; they are never plan figures.

Accepted operational limits: removing the Parallel key alone does not clear
previously stored prices; use `SHARE_SEARCH_PRICES=0` to stop their use.
A remembered find can be served while fresh searching is paused or its quota
is exhausted. The owner is handling permission for cross-user price reuse
with Parallel; no agreement is claimed here.

Schema v3 includes searched prices and finds. Back up before deployment;
the older Railway runtime already refuses schema v2. No deployment was made.
Live repeat-use measurements remain outstanding in phase 19.
