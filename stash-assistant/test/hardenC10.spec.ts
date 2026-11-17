// Hardening C10 (UX-9, live 8.2 "help"): help names the features that are switched on, within one message.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkMessage } from '../src/copy/format';
import { chat, DEMO_SWITCHES } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C10: help', () => {
  it('the demo switches: photos, split, send and find are named, and it fits one message', async () => {
    const w = await chat({ switches: DEMO_SWITCHES });
    const [out] = await w.say('help');
    // (Review fix 1, finding 8a: the help reply groups what Stash does in about six lines; "undo" is no longer listed.)
    for (const bit of ['receipt photo', '"split £12 lunch with Jay"', '"send £12 to Jay"', '"find cheap trainers"']) expect(out).toContain(bit);
    expect(checkMessage(out, 'reply')).toEqual([]);
  });
  it('all off: none of the switched features is named', async () => {
    const w = await chat();
    const [out] = await w.say('help');
    for (const bit of ['receipt', 'split', 'send £', 'find']) expect(out).not.toContain(bit);
    expect(out).toContain('Ask me anything about your money.');
  });
});

describe('C10: another language', () => {
  it.each(["j'ai dépensé 12 pour le déjeuner", 'gasté 12 en el almuerzo'])('"%s" gets one line, nothing logged', async (text) => {
    const w = await chat();
    const n = w.s().txns.length;
    expect(await w.say(text)).toEqual(['I only understand English for now. Try "I spent £12 on lunch" or "help".']);
    expect(w.s().txns.length).toBe(n);
  });
});
