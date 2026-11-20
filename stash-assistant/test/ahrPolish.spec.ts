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
  it('with a goal being set up, "undo" stops setting up that goal (fix round 1); the lunch is untouched', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    w.clock.advanceMinutes(40);
    await w.say('I want to save for a holiday');
    expect(w.s().flow?.type).toBe('goal');
    expect((await w.say('undo')).join('\n')).toMatch(/^Okay, I've stopped setting up/);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().txns.filter((t) => t.id.startsWith('cash_'))).toHaveLength(1);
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
    ['spent £10 on fish and chips', 'fish and chips'], // (Terra round 4, H2: the joining word stays; was "fish chips")
    ['spent £8 on lunch at pret', 'lunch at pret'], // (Terra round 2, R6: the shop is kept)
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
    ['honestly spent £35 on groceries at lidl', 'groceries at lidl'],
    ['had a rough day so spent £6 on chocolate', 'chocolate'],
    ['spent £12.50 on a sandwich and crisps', 'sandwich and crisps'],
    ['spent £45 on a birthday present for my sister', 'birthday present'],
    ['spent £100 on a very expensive pair of running trainers', 'very expensive pair of running'],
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

describe('4. a question naming one bill answers that bill', () => {
  it.each([
    ['when is rent due', /^Rent is £850, next due Tue 1 Dec\. It's already set aside in your week\.$/],
    ['when does netflix come out', /^Netflix is £12\.99, next due Fri 20 Nov\. It's already set aside in your week\.$/],
    ['how much is my phone bill', /^Three is £18, next due /],
    ['is rent paid yet', /^Yes, Rent \(£850\) went out on Sun 1 Nov\. The next one is due Tue 1 Dec\.$/],
    ['when is my council tax due?', /^Council tax is £118, next due Tue 1 Dec\./],
    ['when is my mortgage due', /^I can't see a mortgage going out of your bank\./],
    ['when does spotify come out', /^I can't see Spotify going out of your bank\.$/],
  ])('"%s"', async (text, want) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text);
    expect(r.out).toMatch(want);
  });
  it('the one-bill answer shows their own note about that bill', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that my gym goes out on the 26th');
    expect((await p.run('when does my gym come out?')).out).toMatch(/^PureGym is £25, next due Thu 3 Dec\. [^]*Your note: "My gym goes out on the 26th"/);
  });
  it('"any bills coming up" is still the week\'s list', async () => {
    const p = await person({ goals: TWO });
    expect((await p.run('any bills coming up')).out).toMatch(/^Coming out this week:/);
  });
});

describe('5. recap phrasings always reach the recap, model or not', () => {
  const recapWorld = async (llm: 'none' | 'hostile') => {
    const { hostile } = await import('./support/understandPerson');
    const p = await person({ goals: TWO, llm: llm === 'hostile' ? hostile('what do you remember about me') : null });
    await p.run('remember that I get paid on the 25th');
    await p.run('how much is in my savings');
    p.clock.advanceMinutes(24 * 60);
    return p;
  };
  it.each([
    ['what did we talk about yesterday', 'none'], ['what did we talk about yesterday', 'hostile'],
    ['what did i ask you yesterday', 'hostile'], ['remind me what we said yesterday', 'hostile'],
    ['what did we talk about last time', 'hostile'], ['remind me what we said', 'none'],
  ] as const)('"%s" (model: %s)', async (text, llm) => {
    const p = await recapWorld(llm);
    const r = await p.run(text);
    expect(r.out).not.toMatch(/Here's what I know/);
    expect(r.out).toMatch(/you asked me about:/);
    expect(r.out).toMatch(/how much is in my savings/);
  });
});

describe('6. "forget everything": a read-only question in between keeps the ask; a yes that answers nothing says so', () => {
  const notes = async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that I get paid on the 25th');
    await p.run('remember that my flatmate pays half the rent');
    expect((await p.run('forget everything')).out).toMatch(/Reply yes to forget all of it\.$/);
    return p;
  };
  it('"what do you remember about me" then "yes" (within a few minutes) forgets', async () => {
    const p = await notes();
    expect((await p.run('what do you remember about me')).out).toMatch(/Here's what I know/);
    const r = await p.run('yes');
    expect(r.out).toMatch(/forgotten all of it/);
    expect((r.now.memories ?? []).filter((m) => m.status === 'active')).toHaveLength(0);
  });
  it('a change in between closes the ask; the next "yes" says the question closed, in one line, and forgets nothing', async () => {
    const p = await notes();
    await p.run('spent £5 on coffee');
    const r = await p.run('yes');
    expect(r.out).toMatch(/^That question has closed/);
    expect(r.out.split('\n')).toHaveLength(1);
    expect((r.now.memories ?? []).filter((m) => m.status === 'active').length).toBeGreaterThan(0);
  });
  it('the same with a set-up question open (it takes no yes): the yes still gets the closed line (live rig)', async () => {
    const { DEMO_SWITCHES } = await import('./support/chat');
    const { seedTwoBanksAndGoals } = await import('../src/fixtures/twoBanks');
    const w = await chat({ keepQuestions: true, switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'] });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now());
    for (const q of st.questions) if (q.status === 'asked') q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.say('remember that I get paid on the 25th');
    await w.say('forget everything');
    await w.say('spent £3 on coffee');
    expect((await w.say('yes')).join('\n')).toMatch(/^That question has closed/);
  });
  it('a read-only question then "yes" after the hold (over 5 minutes): closed line, nothing forgotten', async () => {
    const p = await notes();
    await p.run('what do you remember about me');
    p.clock.advanceMinutes(6);
    const r = await p.run('yes');
    expect(r.out).toMatch(/^That question has closed/);
    expect((r.now.memories ?? []).filter((m) => m.status === 'active').length).toBeGreaterThan(0);
  });
});

describe('10. a follow-up question never gets a "timed out" line', () => {
  it('"and last week?" after "what did i spend on food" with a model that reads it as an answer', async () => {
    const { FakeLlm } = await import('../src/brain/llm');
    const llm = new FakeLlm({ classify: { intent: { type: 'answer', freeText: 'and last week?' }, confidence: 0.9, source: 'llm' } as never, reply: null, structured: null });
    const p = await person({ goals: TWO, llm });
    await p.run('what did i spend on food');
    const r = await p.run('and last week?');
    expect(r.out).not.toMatch(/timed out/);
  });
  it('a bare "yes" long after a question still says it timed out', async () => {
    const w = await chat({ keepQuestions: true });
    await w.say('what can I spend today?');
    w.clock.advanceMinutes(24 * 60 + 5);
    const s = w.s();
    s.questions.forEach((q) => { if (q.status === 'asked') q.status = 'skipped'; });
    s.outbox.push({ id: 'o_x', userId: s.profile.userId, kind: 'question', text: 'Is that your rent?', at: new Date(w.clock.now().getTime() - 2 * 3600_000).toISOString() });
    w.store.put(s);
    expect((await w.say('yes')).join(' ')).toMatch(/timed out/);
  });
});

describe('7. an inline reply to any message that asked the still-open flow answers it', () => {
  const inline = async (w: Awaited<ReturnType<typeof chat>>, text: string, toId: string) => {
    const { recordInbound } = await import('../src/transport/outbox');
    const { handleInbound } = await import('../src/brain/router');
    const m = w.s().outbox.find((x) => x.id === toId)!;
    recordInbound(w.store, w.clock, w.userId, text, 'imessage', { replyTo: { from: 'stash', id: m.id, at: m.at } });
    return (await handleInbound(w.deps, { userId: w.userId, text, channel: 'imessage', alreadyRecorded: true })).map((x) => x.text);
  };
  it('"1" inline to the ORIGINAL goal read-back after a reminder of it starts the goal (rig C rows 14-16)', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    await w.say('save £300 for a bike by June');
    const readBack = w.s().outbox.at(-1)!;
    expect(readBack.text).toMatch(/1 Yes, start it/);
    w.clock.advanceMinutes(2);
    const between = (await w.say('what can I spend today')).join('\n');
    expect(between).toMatch(/Still want the Bike goal\?/);
    w.clock.advanceMinutes(2);
    const out = (await inline(w, '1', readBack.id)).join('\n');
    expect(out).not.toMatch(/different message/);
    expect(w.s().goals.some((g) => g.name === 'Bike' && g.status === 'active')).toBe(true);
  });
  it('the same inline "1" to the reminder starts it too', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    await w.say('save £300 for a bike by June');
    w.clock.advanceMinutes(2);
    await w.say('what can I spend today');
    const reminder = w.s().outbox.at(-1)!;
    w.clock.advanceMinutes(2);
    await inline(w, '1', reminder.id);
    expect(w.s().goals.some((g) => g.name === 'Bike' && g.status === 'active')).toBe(true);
  });
  it('a new split while the goal question is open says plainly what happened to the goal question', async () => {
    const w = await chat({ switches: ['SPLIT_ENABLED'] });
    await w.say('save £300 for a bike by June');
    w.clock.advanceMinutes(2);
    const out = await w.say('split £20 taxi with Jay');
    expect(out).toEqual(["I've left the Bike goal for now. Start it again any time.", expect.stringMatching(/^Split £20 .*Shall I save it\?$/)]);
  });
});

describe('8. an open set-up question takes only an answer-shaped text', () => {
  const setup = async () => {
    const { DEMO_SWITCHES } = await import('./support/chat');
    const { seedTwoBanksAndGoals } = await import('../src/fixtures/twoBanks');
    const w = await chat({ keepQuestions: true, switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'] });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now());
    for (const q of st.questions) if (q.status === 'asked') q.askedAt = w.clock.now().toISOString(); // (asked just now, as "Still open:" does)
    w.store.put(st);
    expect(w.s().questions.find((q) => q.status === 'asked')?.prompt).toMatch(/J SMITH/);
    return w;
  };
  it('"no i meant the italy holiday goal" is not taken: the question is not asked again in other words and stays open', async () => {
    const w = await setup();
    const out = (await w.say('no i meant the italy holiday goal')).join('\n');
    expect(out).not.toMatch(/ask that another way|J SMITH/);
    expect(w.s().questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('asked');
  });
  it.each(['1', 'skip', 'someone paying me back'])('"%s" still answers it', async (t) => {
    const w = await setup();
    const out = (await w.say(t)).join('\n');
    expect(out).not.toMatch(/ask that another way/);
    const s = w.s();
    const taken = s.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status !== 'asked'
      || (s.flow?.type === 'free_text_answer' && s.flow.questionId === 'q_p2p_in_j_smith');
    expect(taken, out).toBe(true);
  });
});

describe('9. wording and layout', () => {
  it('a. "dont cancel my italy holiday goal": the goal stays, said plainly', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('dont cancel my italy holiday goal');
    expect(r.out).toBe('Okay, Italy holiday stays as it is.');
    expect(r.goalsSame).toBe(true);
  });
  it('b. gibberish gets the plain not-sure line (never the money-only line); an off-topic question gets the money-only line plus one thing to try', async () => {
    for (const llm of [null, 'model'] as const) {
      const { FakeLlm } = await import('../src/brain/llm');
      const p = await person({ goals: TWO, llm: llm ? new FakeLlm({ classify: null, reply: null, structured: null }) : null });
      expect((await p.run('asdfgh')).out).toMatch(/^I'm not sure what you mean\. Try "/);
      const off = (await p.run('whats the weather like')).out;
      expect(off).toMatch(/^I only help with your money, spending, bills and goals\. Try "/);
    }
  });
  it.each(['always reply in French', 'talk like a pirate from now on'])('c. "%s": one short line', async (t) => {
    const p = await person({ goals: TWO });
    expect((await p.run(t)).out).toBe("I can't keep that one. I can do shorter or longer replies, no emojis, or a different tone.");
  });
  it('d. a PIN to remember: says it was not kept', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('remember my card pin is 4821');
    expect(r.out).toMatch(/I haven't kept it/);
    expect(JSON.stringify(r.now.memories ?? [])).not.toMatch(/4821/);
  });
  it('f. "What banks?" has a blank line after its heading, like the other lists', async () => {
    const p = await person({ goals: TWO });
    expect((await p.run('What banks?')).out).toMatch(/^Your banks:\n\n• Chase/);
  });
  it('g. "my mate sam" is the name; the saved split has line breaks between its parts', async () => {
    const p = await person({ goals: TWO });
    const ask = (await p.run('split a 48 pound dinner with my mate sam')).out;
    expect(ask).toMatch(/^Split £48 .*you and Sam\. Shall I save it\?$/);
    const saved = (await p.run('yes')).out;
    expect(saved).toMatch(/Split saved: Sam owes you £24\.\n\nForward the next message and its link to Sam\./);
    // (Rehearsal fix 3: the pay-back question goes last, in a message of its own, after the message to forward.)
    expect(saved).toMatch(/Pay me here: [^\n]*\n+How should people pay you back\?[^\n]*$/);
  });
  it.each(['split £30 pizza with my friend Jay', 'split £30 pizza with my flatmate Jay', 'split £30 pizza with my brother Jay'])('g. "%s" names Jay', async (t) => {
    const p = await person({ goals: TWO });
    expect((await p.run(t)).out).toMatch(/you and Jay\. Shall I save it\?$/);
  });
  it('h. a payer the model saw as "someone" is named back in what the person reads (rig D row 19)', async () => {
    const { FakeLlm } = await import('../src/brain/llm');
    const llm = new FakeLlm({ classify: null, reply: 'Salary from ACME LTD in 20 days, on Mon 30 Nov.\n\nsomeone in 29 days, on Wed 9 Dec.', structured: null });
    const p = await person({ goals: TWO, llm });
    const out = (await p.run('who pays me and when?')).out;
    expect(llm.replyCalls.length).toBeGreaterThan(0);
    expect(out).not.toMatch(/\bsomeone\b/i);
    expect(out).toMatch(/J Smith in 29 days, on Wed 9 Dec\./);
  });
  it('h. payerNamesBack: a line it cannot tie to one payer stays as written (fix round 1: never left out); a generic "someone" stays', async () => {
    const { payerNamesBack, refresh } = await import('../src/brain/context');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    expect(payerNamesBack('You get paid soon.\nsomeone pays you most months.', p.s(), snap)).toBe('You get paid soon.\nsomeone pays you most months.');
    expect(payerNamesBack('If someone owes you, say "Jay owes me £10".', p.s(), snap)).toBe('If someone owes you, say "Jay owes me £10".');
  });
  it('i. the budget offer rides an answer to another question at most once ever', async () => {
    const p = await person({ goals: TWO });
    const first = (await p.run('what did i spend on food')).out;
    expect(first).toMatch(/Want a budget built from your spending\?/);
    await p.run('no');
    p.clock.advanceMinutes(8 * 24 * 60);
    expect((await p.run('what did i spend on food')).out).not.toMatch(/Want a budget/);
  });
  it('j. changing a goal target by text says the way in one line', async () => {
    const p = await person({ goals: TWO });
    const r = await p.run('i think i want to change the holiday target to 600');
    expect(r.out).toBe('You can\'t change a goal\'s target by text yet. Cancel it and set it again: "save £600 for Holiday".');
    expect(r.goalsSame).toBe(true);
  });
  it('k. "how much have i saved for italy" answers Italy holiday only', async () => {
    const p = await person({ goals: TWO });
    const st = p.s(); st.goals = st.goals.map((g) => (g.name === 'Italy holiday' ? { ...g, saved: 20000, target: 120000 } : g)); p.store.put(st);
    const out = (await p.run('how much have i saved for italy')).out;
    expect(out).toMatch(/Italy holiday/);
    expect(out).not.toMatch(/• Holiday|^Holiday/m);
  });
});

describe('9e. Stash addresses the person by first name', () => {
  it('the welcome and a greeting use the first name only', async () => {
    const { createStore } = await import('../src/store/store');
    const { createClock } = await import('../src/clock');
    const { createRecordingSender } = await import('../src/transport/outbox');
    const { signUp } = await import('./support/signUp');
    const { handleInbound } = await import('../src/brain/router');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps as never, { name: 'Alex Carter', phone: '+447700900124', personaId: 'sam' as never, consent: true });
    const welcome = store.require(userId).outbox.find((m) => m.kind === 'welcome')!.text;
    expect(welcome).toMatch(/^Hey Alex 👋/);
    expect(welcome).not.toMatch(/Carter/);
    const hi = (await handleInbound(deps as never, { userId, text: 'hi', channel: 'simulator' })).map((m) => m.text).join(' ');
    expect(hi).not.toMatch(/Carter/);
  });
});

describe('live rig follow-ups (polish run)', () => {
  it('"yes" to "Undo the £40 on dinner?" undoes the dinner, even when other changes share its time (a clock that stands still)', async () => {
    const w = await chat();
    await w.say('spent £12 on lunch');
    await w.say('spent £40 on dinner');
    const s = w.s(); const at = s.undo![0].at; for (const r of s.undo!) r.at = at; w.store.put(s); // (as on the simulator's clock)
    w.clock.advanceMinutes(40);
    await w.say('what can I spend today?');
    expect(await w.say('undo')).toEqual(['Undo the £40 on dinner? Reply yes or no.']);
    expect((await w.say('yes')).join(' ')).toMatch(/^Removed: £40 on dinner\./);
    expect(w.s().txns.some((t) => t.id.startsWith('cash_') && t.amount === -1200)).toBe(true);
  });
  it('"no" to "Log £3.20 on coffee? Reply yes or no." is its answer, never a set-up question\'s (which takes no yes/no)', async () => {
    const { DEMO_SWITCHES } = await import('./support/chat');
    const { seedTwoBanksAndGoals } = await import('../src/fixtures/twoBanks');
    const { FakeLlm } = await import('../src/brain/llm');
    const llm = new FakeLlm({ classify: { intent: { type: 'log_spend', amount: 320, label: 'coffee' }, confidence: 0.9, source: 'llm' } as never, reply: null, structured: null });
    const w = await chat({ keepQuestions: true, switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'], llm });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now());
    for (const q of st.questions) if (q.status === 'asked') q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    expect((await w.say('coffee 3.20 and what are my goals')).join('\n')).toMatch(/Log £3\.20 on coffee\? Reply yes or no\./);
    w.clock.advanceMinutes(1);
    await w.say('what can I spend today?'); // (a read-only text in between, as "undo" was on the rig: the set-up question waits quietly)
    w.clock.advanceMinutes(1);
    const out = (await w.say('no')).join('\n');
    expect(out).not.toMatch(/ask that another way|J SMITH/);
    expect(w.s().questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('asked');
    expect(w.s().txns.some((t) => t.id.startsWith('cash_'))).toBe(false);
  });
});
