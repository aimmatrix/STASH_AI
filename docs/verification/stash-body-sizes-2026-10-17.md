# Stash gradual body sizes — 17 October 2026

Stash has four visual body sizes, separate from its Baby/Kid/Teen/Grown life stages. The scene roundness values are 0, 0.18, 0.44 and 0.78. Net meals out over the existing rolling window select a target at 4, 9 and 15 meals; each existing gym session offsets 1.5 meals.

The displayed size advances only one step per day toward that target. A long absence cannot skip sizes. First use and migration from an older cache start at no more than the first slightly round size. A successful gym session can reduce size by one step on the same day when the target has fallen. Rebooting to Baby resets size to regular.

Progress uses the existing per-account device cache. It survives screen remounts and app restarts, but is not synchronized across devices; clearing app storage starts the gradual introduction again. Cache restoration completes before server refresh so a slow cache read cannot lose the daily limit.

The habits card displays “Body size {n} of 4” with a short explanation, translated into all supported languages. It adds no competing action. The existing empty/loading/error paths remain intact, and the informational text wraps without a fixed height. Simulator accessibility inspection exposed both new labels. No new hierarchy conflict was identified.

Validation:

- 85 tests passed across the habit, hook, API, scene, catalog and translation suites.
- Hook coverage includes large imports, repeated sync, remounting, slow cache restoration, account switching, next-day growth, workout reduction and Baby reset.
- Simulator displayed the new smaller first size and “Body size 2 of 4”.
- Side-by-side rendering of the actual scene verified all four sizes with the same life stage, outfit and pose.
- `git diff --check` passed. No production update was published.
