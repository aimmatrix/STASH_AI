// Merge M4 (the design change): the reviewer's three tables at the six yes / no set-up kinds (test/support/m4Tables.ts).
import { describe, it } from 'vitest';
import { OPENERS, expectItem } from './support/m4Tables';

describe('MR2a tables (i) (ii) (iii) × the yes / no set-up kinds', () => {
  for (const [name, make] of OPENERS.slice(7)) it(name, () => expectItem(name, make), 300_000);
});
