# Dashboard stability audit — 5 September 2026

## Findings and changes

- The initial-load watchdog awaited AsyncStorage before releasing loading. A hung cache read could strand the skeleton even after the outer network timeout. Recovery now clears loading independently of storage and catches cache failures.
- Timed-out session reads could resume an abandoned pass and start the query batch. Session results now check the pass generation and mounted state before continuing. Cache recovery and post-overlay publication also check ownership.
- A timed-out refresh could immediately run queued background passes, extending the spinner during an outage. Timeout now drops those queued passes and invalidates pending overlay publication; the next user pull can retry.
- Cashflow and net-worth requests had single-flight locks without deadlines. Both now use transport cancellation plus an independent promise deadline, bounded error-body parsing, and caught failures that expose existing retry UI and release their locks.
- Widget dragging disabled scrolling until the settle callback or exit from edit mode. Tab blur and app interruption now also reset drag state, covering gestures interrupted by navigation or backgrounding.

## Splash

Replaced the long bill/coin choreography with a 3.8-second perspective reveal of the existing logo, bevel layers, a floating second tilt, a moving light sweep, an emerald halo pulse, responsive shadow, and staggered wordmark/tagline. Uses Reanimated transforms and opacity; no new graphics engine or remote asset dependency. Reduced motion shows a static lockup followed by a dissolve. Cleanup cancels animation and timer; completion is one-shot with both local and existing root fallback timers.

## Validation and limits

All 27 tests across four targeted suites pass: refresh coalescing, hung session plus hung storage, abandoned session results, promise deadlines, modal sequencing, and splash fallback/cleanup/reduced-motion lifecycle. TypeScript passes. Targeted lint reports no errors and six existing warnings. A standalone browser motion preview is provided separately; it approximates the native transforms and holds the final frame for inspection.

This is a source audit and automated validation, not a reproduction of the reported freeze on a physical device. Before release, exercise repeated pulls during bank sync, offline launch, recovery after reconnect, background/foreground during widget dragging, native sheet presentation/dismissal, and cold launch with Reduce Motion on/off. Measure native frame pacing on an older supported device. No source audit can guarantee that every future freeze is impossible.
