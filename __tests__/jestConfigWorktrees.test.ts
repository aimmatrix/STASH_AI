/**
 * Pins the worktree ignore patterns to `<rootDir>`.
 *
 * Background: these patterns exist so a jest run in the main checkout does not
 * also discover the full source+test copies inside .claude/worktrees/ and run
 * them as stale duplicates. They were written as bare '/.claude/worktrees/',
 * which jest matches against the ABSOLUTE path — so a worktree excluded
 * ITSELF. `npx jest` inside .claude/worktrees/<name> collected zero of its own
 * tests and exited 1 with "No files found", and the workaround people reached
 * for was either two override flags or running jest from the main checkout,
 * which measures main WITHOUT the worktree's changes.
 *
 * Anchoring to `<rootDir>` keeps the original protection (nested worktrees are
 * still skipped) while letting a worktree run its own suite with a bare
 * `npx jest`. Reverting to an unanchored pattern silently brings the trap
 * back — nothing else in the suite would notice, because the damage only
 * shows up in a directory the suite never runs from.
 */
import config from '../jest.config';

describe('jest worktree ignore patterns', () => {
    const WORKTREE = '.claude/worktrees/';

    it('anchors every worktree pattern to <rootDir>', () => {
        const all = [
            ...(config.testPathIgnorePatterns ?? []),
            ...(config.modulePathIgnorePatterns ?? []),
        ].filter((p: string) => p.includes(WORKTREE));

        // Both keys must still carry one, or the duplicate-discovery
        // protection has been dropped rather than fixed.
        expect(all).toHaveLength(2);
        for (const pattern of all) {
            expect(pattern.startsWith('<rootDir>/')).toBe(true);
        }
    });

    it('keeps /node_modules/ on testPathIgnorePatterns', () => {
        // testPathIgnorePatterns REPLACES jest's default rather than extending
        // it, so dropping this would start running tests inside dependencies.
        expect(config.testPathIgnorePatterns).toContain('/node_modules/');
    });
});
