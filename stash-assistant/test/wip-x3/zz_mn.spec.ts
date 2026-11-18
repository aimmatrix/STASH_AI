import { it } from 'vitest';
import { merchantName } from '../src/engine/normalise';
it('mn', () => { require('node:fs').writeFileSync('/private/tmp/claude-501/-Users-ammad--t3-worktrees-STASH-AI-main-t3-708284a5-6cd0964da1fe29f2/4abcb586-2f33-49fc-9859-c93d6e5c582b/scratchpad/mn.out', ['UBER *TRIP 3K9F','UBER *EATS 8H2K','TESCO STORES 3317','AMAZON.CO.UK*2H7','PRET A MANGER','APPLE.COM/BILL','J SMITH','CARD PAYMENT TO TESCO'].map((d) => `${d} -> ${merchantName({ description: d })}`).join('\n')); });
