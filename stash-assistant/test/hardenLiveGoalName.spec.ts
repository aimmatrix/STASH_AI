// Live 17 Nov (PR #333 send-money run, step 2): two running goals whose names overlap ("Italy holiday", "Holiday").
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

const say = async (w: { say: (t: string) => Promise<string[]> }, text: string) => (await w.say(text)).join('\n');

async function twoGoals() {
  const w = await chat({ persona: 'alex', switches: DEMO_SWITCHES });
  await w.say('save £1500 for an italy holiday by April');
  await w.say('1');
  await w.say('save £200 for a holiday');
  await w.say('SKIP');
  await w.say('1');
  expect(w.s().goals.filter((g) => g.status === 'active').map((g) => g.name).sort()).toEqual(['Holiday', 'Italy holiday']);
  return w;
}

describe('goal cancel by its whole name, when another goal\'s name contains it', () => {
  it('"cancel my Holiday goal" cancels Holiday only', async () => {
    const w = await twoGoals();
    expect(await say(w, 'cancel my Holiday goal')).toMatch(/^Okay, I've dropped Holiday\./);
    expect(w.s().goals.filter((g) => g.status === 'active').map((g) => g.name)).toEqual(['Italy holiday']);
  });

  it('"cancel my Italy holiday goal" cancels Italy holiday only', async () => {
    const w = await twoGoals();
    expect(await say(w, 'cancel my Italy holiday goal')).toMatch(/^Okay, I've dropped Italy holiday\./);
    expect(w.s().goals.filter((g) => g.status === 'active').map((g) => g.name)).toEqual(['Holiday']);
  });

  it('no name with two goals still asks which and changes nothing', async () => {
    const w = await twoGoals();
    expect(await say(w, 'cancel my goal')).toMatch(/^Which goal should I cancel\?\n1 Italy holiday \(.*\)\n2 Holiday \(/); // (17 Nov: numbered, answerable)
    expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(2);
  });
});
