// Merge M4 (the design change, MR2a findings 2, 3, 7, 8, 9): the reviewer's three tables (80 harmless yeses, 80 doubtful yeses, 30 no-side
// texts) at the seven flow items, with the reviewer's expected values (test/support/m4Tables.ts). Set-up kinds: ahrMergeM4TablesSetup.
import { describe, it } from 'vitest';
import { OPENERS, expectItem } from './support/m4Tables';

describe('MR2a tables (i) (ii) (iii) × the flow items', () => {
  for (const [name, make] of OPENERS.slice(0, 7)) it(name, () => expectItem(name, make), 300_000);
});
