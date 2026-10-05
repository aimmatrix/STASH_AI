import { readFileSync } from 'fs';
import { join } from 'path';

// Reached goals must not hold a free-tier slot: they leave the Goals list and
// wait for auto-archive, so canCreateGoal counts only goals still in progress.
describe('canCreateGoal free-tier count', () => {
    const src = readFileSync(join(__dirname, '../lib/subscription.ts'), 'utf8');
    const start = src.indexOf('export async function canCreateGoal');
    const body = src.slice(start, src.indexOf('\n}\n', start));

    it('excludes completed goals from the count', () => {
        expect(start).toBeGreaterThan(-1);
        expect(body).toMatch(/\.from\('goals'\)/);
        expect(body).toMatch(/\.is\('completed_at',\s*null\)/);
    });
});
