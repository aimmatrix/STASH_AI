// Final review (17 Nov 2026): the simulator page and the local test rig (POST /api/sim/inbound) skip the duplicate-text check. Their
// clock is virtual and stands still, so a repeat would look like "within 30 seconds" for ever: a second "skip" for the next set-up
// question got no reply on the rig. The webhooks keep the check (test/transportDupes.spec.ts and the fix specs).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { receiveInbound } from '../src/server/inbound';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { chat } from './support/chat';

afterEach(() => { vi.unstubAllEnvs(); });
const NO_FLUSH = { flushHeld: async () => {} } as never;

describe('the simulator page route does not drop a repeat', () => {
  it('the same text twice with noDuplicateCheck: both get a turn; without it the second is dropped', async () => {
    const c = await chat();
    c.deps.store.require(c.userId); // (signed up, questions answered)
    resetOpsCounts();
    const inbox = () => c.deps.store.require(c.userId).inbox.filter((m) => m.text === 'what can I spend today?').length;
    await receiveInbound(c.deps, NO_FLUSH, { userId: c.userId, text: 'what can I spend today?', channel: 'simulator', noDuplicateCheck: true });
    await receiveInbound(c.deps, NO_FLUSH, { userId: c.userId, text: 'what can I spend today?', channel: 'simulator', noDuplicateCheck: true });
    expect(inbox()).toBe(2);
    expect(opsCounts().duplicateTexts).toBe(0);
    await receiveInbound(c.deps, NO_FLUSH, { userId: c.userId, text: 'how am I doing', channel: 'simulator' });
    await receiveInbound(c.deps, NO_FLUSH, { userId: c.userId, text: 'how am I doing', channel: 'simulator' });
    expect(c.deps.store.require(c.userId).inbox.filter((m) => m.text === 'how am I doing').length).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });
});
