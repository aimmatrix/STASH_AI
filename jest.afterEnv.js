/* global afterEach, jest */
/**
 * Analytics catalogue gate (final_design.md §B.5), run after every test.
 *
 * track() never throws in any runtime: a canonical event whose props break its
 * schema (unknown key, bad value, missing required key) is sent trimmed and
 * recorded in lib/analyticsPolicy's in-memory violation sink. Here, any
 * `canonical_*` violation a test left behind fails that test, so schema drift
 * cannot merge. Other rules (legacy sanitiser edits) are reset but never fail:
 * existing suites may trip them, and the static and poison guards cover legacy
 * leaks. The sink lives on globalThis, so module resets and isolateModules all
 * share it; requireActual keeps a suite's own mock of the module out of it.
 */
afterEach(() => {
  const { getPolicyViolations, resetPolicyViolations } = jest.requireActual('./lib/analyticsPolicy');
  const bad = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'));
  resetPolicyViolations();
  if (bad.length) throw new Error('Canonical analytics drift: ' + JSON.stringify(bad));
});
