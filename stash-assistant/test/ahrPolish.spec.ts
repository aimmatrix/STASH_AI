// Polish run (17 Nov 2026, feat/ahr-polish): fixed-rule failures the testers found on the local rig (RESULTS-A to D).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { person } from './support/understandPerson';
import { chat } from './support/chat';

afterEach(() => { vi.unstubAllEnvs(); });

const TWO = ['Italy holiday', 'Holiday'];

describe('1. money into a goal is never read as an afford question', () => {
  it('"put £20 into holiday" after "who are you" (Stash asked "What can I help with?") goes to the goal, not afford', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('put £20 into holiday', ['who are you']);
    expect(r.out).not.toMatch(/fits|left today|afford/i);
    expect(r.out).toMatch(/Holiday/);
  });
  it.each(['add £20 to italy', 'chuck 20 quid towards the holiday', 'stick £15 in the italy holiday', 'move £10 into holiday'])('"%s" after an ask-back is a goal top-up', async (t) => {
    const p = await person({ goals: TWO });
    const r = await p.run(t, ['who are you']);
    expect(r.out).not.toMatch(/fits|left today/i);
    expect(r.out).toMatch(/holiday/i);
  });
});

describe('2. a bare "undo" undoes the most recent change when it is recent, and otherwise asks one yes/no', () => {
  it('a read-only question in between (within 30 minutes): undone at once, naming what', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    await w.say('what can I spend today?');
    const out = (await w.say('undo')).join('\n');
    expect(out).toMatch(/^Removed: £12 on lunch\./);
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(0);
  });
  it('cancel a goal, look at the goals, "undo": the goal is back at once (rig A row 27)', async () => {
    const p = await person({ goals: TWO });
    await p.run('cancel my Italy holiday goal');
    await p.run('show my goals');
    const r = await p.run('undo');
    expect(r.out).not.toMatch(/Do you mean|Say "/);
    expect(r.now.goals.find((g) => g.name === 'Italy holiday')?.status).toBe('active');
  });
  it('older than 30 minutes: ONE yes/no question naming it; "yes" does it', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    w.clock.advanceMinutes(45);
    await w.say('what can I spend today?');
    const ask = await w.say('undo');
    expect(ask).toEqual(['Undo the £12 on lunch? Reply yes or no.']);
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(1);
    expect((await w.say('yes')).join(' ')).toMatch(/^Removed: £12 on lunch\./);
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(0);
  });
  it('another change since (a setting): asks, never undoes on a guess', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    await w.say('daily on');
    expect(w.s().profile.dailyReminders).toBe(true);
    expect(await w.say('undo')).toEqual(['Undo the £12 on lunch? Reply yes or no.']);
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(1);
  });
  it('with a set-up question open, the ask is still a yes/no and "yes" undoes (never "say this long phrase")', async () => {
    const w = await chat({ keepQuestions: true });
    await w.say('spent £40 on dinner');
    w.clock.advanceMinutes(40);
    await w.say('what can I spend today?');
    const ask = (await w.say('undo')).join('\n');
    expect(ask).not.toMatch(/Say "/);
    expect(ask).toMatch(/^Undo the £40 on dinner\? Reply yes or no\.$/m);
    expect((await w.say('yes')).join(' ')).toMatch(/Removed: £40 on dinner/);
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(0);
  });
  it('with a goal being set up, the ask is a yes/no and the goal question is still open after it', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    w.clock.advanceMinutes(40);
    await w.say('I want to save for a holiday');
    expect(w.s().flow?.type).toBe('goal');
    expect(await w.say('undo')).toEqual(['Undo the £12 on lunch? Reply yes or no.']);
    expect((await w.say('yes')).join(' ')).toMatch(/Removed: £12 on lunch/);
    expect(w.s().flow?.type).toBe('goal');
  });
});

describe('3. a spend\'s label is the thing bought or the shop, nothing around it', () => {
  const T = '2026-11-10' as never;
  const LABELS: [string, string][] = [
    ['didnt have breakfast so spent £6 on a sandwich', 'sandwich'],
    ['cant believe i spent £40 on dinner', 'dinner'],
    ["can't believe I spent £40 on dinner", 'dinner'],
    ['spent £12 on lunch, not bad', 'lunch'],
    ['no way, spent £60 on shoes', 'shoes'],
    ['just spent 4.50 on a coffee cash btw', 'coffee'],
    ['i spent 20 on a taxi lol never again', 'taxi'],
    ['just spent £15 at tesco, should have gone to aldi', 'tesco'],
    ['spent £12 on lunch', 'lunch'],
    ['spent 12 on lunch', 'lunch'],
    ['£12 on lunch', 'lunch'],
    ['spent £5 on coffee', 'coffee'],
    ['spent £10 on fish and chips', 'fish chips'],
    ['spent £8 on lunch at pret', 'lunch pret'],
    ['paid £20 for parking', 'parking'],
    ['bought a coffee for £3', 'coffee'],
    ['spent £30 in primark', 'primark'],
    ['spent £25 at m&s', 'm&s'],
    ['spent £9 on a haircut tbh', 'haircut'],
    ['spent £14 on pizza haha', 'pizza'],
    ['spent £3 on a meal deal smh', 'meal deal'],
    ['spent £50 on a jacket though', 'jacket'],
    ['spent £7 on a burrito but it was worth it', 'burrito'],
    ['spent £4 on snacks and then went home', 'snacks'],
    ['spent £6 on a sandwich which was rubbish', 'sandwich'],
    ['spent £11 on a cinema ticket because i was bored', 'cinema ticket'],
    ['spent £6 on a sandwich so hungry', 'sandwich'],
    ['spent £5 on coffee again', 'coffee'],
    ['spent £20 on drinks 🍻', 'drinks'],
    ['ugh spent £18 on a takeaway. never again', 'takeaway'],
    ['honestly spent £35 on groceries at lidl', 'groceries lidl'],
    ['had a rough day so spent £6 on chocolate', 'chocolate'],
    ['spent £12.50 on a sandwich and crisps', 'sandwich crisps'],
    ['spent £45 on a birthday present for my sister', 'birthday present sister'],
    ['spent £100 on a very expensive pair of running trainers', 'very expensive pair running'],
    ['spent £2 on a supercalifragilisticexpialidocious lolly', 'supercalifragilisticexpialidocious'],
    ['bought lunch for £8', 'lunch'],
    ['£20 on petrol', 'petrol'],
    ['spent £15 on uber', 'uber'],
    ['grabbed a coffee for £3.50', 'coffee'],
  ];
  it.each(LABELS)('"%s" -> %s', async (text, label) => {
    const { parseRules } = await import('../src/brain/rules');
    const r = parseRules(text, { today: T });
    expect(r.intent.type).toBe('log_spend');
    expect((r.intent as { label?: string }).label).toBe(label);
  });
  it('a label is never cut mid-word', async () => {
    const { parseRules } = await import('../src/brain/rules');
    for (const [text] of LABELS) {
      const label = (parseRules(text, { today: T }).intent as { label?: string }).label ?? '';
      const words = normaliseWords(text);
      for (const w of label.split(' ')) expect(words, `${text} -> ${label}`).toContain(w);
    }
  });
  it.each([null, 'model'])('"can\'t believe I spent £40 on dinner" is logged (model: %s)', async (m) => {
    const { FakeLlm } = await import('../src/brain/llm');
    const w = await chat({ llm: m ? new FakeLlm({ classify: null, reply: null, structured: null }) : null });
    const out = (await w.say("can't believe I spent £40 on dinner")).join('\n');
    expect(out).toMatch(/£40 on dinner/);
    expect(w.s().txns.some((t) => t.id.startsWith('cash_') && t.amount === -4000)).toBe(true);
  });
});

function normaliseWords(s: string): string[] {
  return s.toLowerCase().replace(/[’']/g, "'").split(/[^\p{L}\p{N}&']+/u).filter(Boolean);
}
