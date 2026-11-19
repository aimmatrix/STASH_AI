// Polish run, fix round 2 (18 Nov 2026, feat/ahr-polish-fix2): the second independent review's findings on feat/ahr-polish-fix1.
// One rule for N1, N3 and the forget chain: a bare answer ("yes", "no", "1", "2", "ok") only ever answers the LAST thing Stash asked,
// and only if Stash has sent nothing else since asking it.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { person } from './support/understandPerson';
import { world, DETAILS } from './support/sendWorld';
import { fireDue, tickUser } from '../src/scheduler/scheduler';
import { londonAt, localAt } from '../src/clock';

afterEach(() => { vi.unstubAllEnvs(); });

const TWO = ['Italy holiday', 'Holiday'];
const cash = (s: { txns: { id: string }[] }) => s.txns.filter((t) => t.id.startsWith('cash_'));
const activeNotes = (s: { memories?: { status: string }[] }) => (s.memories ?? []).filter((m) => m.status === 'active').length;
const SENT_SINCE = "I'd sent you something else since, so I haven't sent anything. Say it again if you still want to.";

/** A person with daily reminders on, the clock at 08:20 on 11 Nov (London), so the 08:30 reminder slot is ten minutes off. */
async function morning() {
  const p = await person({ goals: TWO });
  const st = p.s();
  st.profile.dailyReminders = true;
  p.store.put(st);
  p.clock.set(londonAt('2026-11-11', '08:20').toISOString());
  const reminder = async () => {
    const sent = await fireDue(p.deps, p.userId, londonAt('2026-11-11', '08:30'));
    expect(sent.map((m) => m.kind)).toContain('daily_reminder');
    return sent;
  };
  return { ...p, reminder };
}

describe('N1: a number never answers an older menu once Stash has asked something else', () => {
  it('menu -> "forget everything" -> "1": nothing is logged, nothing forgotten, one line', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that rent is 850');
    expect((await p.run("couldn't resist £8 on sweets at tesco")).out).toMatch(/Did you mean one of these\?\n1 /);
    expect((await p.run('forget everything')).out).toMatch(/Reply yes to forget all of it\.$/);
    const r = await p.run('1');
    expect(cash(r.now)).toEqual([]);
    expect(activeNotes(r.now)).toBe(1);
    expect(r.out.split('\n')).toHaveLength(1);
    expect(r.out).not.toMatch(/Got it|£8/);
    expect(r.now.flow).toBeUndefined();
  });
  it('menu -> "forget everything" -> "yes": forgets (the newer question takes it); the menu is gone', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that rent is 850');
    await p.run("couldn't resist £8 on sweets at tesco");
    await p.run('forget everything');
    const r = await p.run('yes');
    expect(r.out).toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(0);
    const again = await p.run('1');
    expect(cash(again.now)).toEqual([]);
  });
});

describe('N3: a message Stash sends on its own between a question and the bare answer', () => {
  it('split read-back -> the 08:30 reminder (real slot) -> yes: not saved; asked again once; yes then saves', async () => {
    const p = await morning();
    expect((await p.run('split £30 dinner with Jay')).out).toMatch(/Shall I save it\?$/);
    await p.reminder();
    const r = await p.run('yes');
    expect(r.now.splits ?? []).toHaveLength(0);
    expect(cash(r.now)).toHaveLength(0);
    expect(r.out).toBe('Split £30 for dinner: £15 each for you and Jay. Shall I save it?');
    const ok = await p.run('yes');
    expect(ok.now.splits ?? []).toHaveLength(1);
  });
  it('goal menu -> the reminder -> "1": no goal started; asked again; "1" then starts it', async () => {
    const p = await morning();
    expect((await p.run('save £500 for a bike by march')).out).toMatch(/1 Yes, start it/);
    await p.reminder();
    const r = await p.run('1');
    expect(r.now.goals.some((g) => g.name === 'Bike')).toBe(false);
    expect(r.out).toMatch(/Bike/);
    expect(r.out).toMatch(/1/);
    const ok = await p.run('1');
    expect(ok.now.goals.find((g) => g.name === 'Bike')?.status).toBe('active');
  });
  it('goal menu -> a message sent straight through deps.send -> "1": no goal started', async () => {
    const p = await person({ goals: TWO });
    await p.run('save £500 for a bike by march');
    await p.deps.send(p.userId, 'bill_heads_up', 'Quick one: your Holiday pot is at £50.');
    const r = await p.run('1');
    expect(r.now.goals.some((g) => g.name === 'Bike')).toBe(false);
  });
  it('"did you mean" menu -> the reminder -> "1": nothing logged; the menu is asked again', async () => {
    const p = await morning();
    await p.run("couldn't resist £8 on sweets at tesco");
    await p.reminder();
    const r = await p.run('1');
    expect(cash(r.now)).toEqual([]);
    expect(r.out).toMatch(/^Did you mean one of these\?/);
  });
  it('undo question -> a nudge -> yes: nothing removed; asked again', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    p.clock.advanceMinutes(40);
    await p.run('what can I spend today?');
    expect((await p.run('undo')).out).toBe('Undo the £12 on lunch? Reply yes or no.');
    await p.deps.send(p.userId, 'bill_heads_up', 'Your Holiday pot is at £50.');
    const r = await p.run('yes');
    expect(cash(r.now)).toHaveLength(1);
    expect(r.out).toBe('Undo the £12 on lunch? Reply yes or no.');
  });
  it('a newer message from Stash between turns that is a reply to the person (another text) also counts: split -> question -> yes', async () => {
    const p = await person({ goals: TWO });
    await p.run('split £30 dinner with Jay');
    await p.run('what can I spend today?');
    const r = await p.run('yes');
    expect(r.now.splits ?? []).toHaveLength(0);
  });
  it('the question itself is the last thing (no other message): yes acts at once, as before', async () => {
    const p = await morning();
    await p.run('split £30 dinner with Jay');
    const r = await p.run('yes');
    expect(r.now.splits ?? []).toHaveLength(1);
  });
  it('"Which goal should I cancel? 1 … 2 …" -> a nudge -> "1": no goal cancelled; asked again; "1" then cancels', async () => {
    const p = await person({ goals: TWO });
    expect((await p.run('cancel my goal')).out).toMatch(/\n1 /);
    await p.deps.send(p.userId, 'bill_heads_up', 'Your week so far: £40 spent.');
    const r = await p.run('1');
    expect(r.now.goals.every((g) => g.status === 'active')).toBe(true);
    expect(r.out).toMatch(/\n1 /);
    const ok = await p.run('1');
    expect(ok.now.goals.filter((g) => g.status === 'active')).toHaveLength(1);
  });
});

describe('N3: send money and payee details close on ANY message from Stash after the read-back', () => {
  it('send-money read-back -> the 08:30 reminder (real tick) -> YES: no payment, no link; one line', async () => {
    const w = await world();
    const st = w.s();
    st.profile.dailyReminders = true;
    w.deps.store.put(st);
    w.at('2026-11-17', '08:20');
    await w.say('send £20 to Jay for dinner');
    expect(await w.say(DETAILS)).toMatch(/Reply YES/);
    await tickUser(w.deps, w.userId, localAt('2026-11-17', '08:21')); // (the ticker's first sight of them: nothing due)
    const sent = await tickUser(w.deps, w.userId, localAt('2026-11-17', '08:31'));
    expect(sent.length).toBeGreaterThan(0);
    w.at('2026-11-17', '08:32');
    expect(await w.say('YES')).toBe(SENT_SINCE);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
    expect(w.paths('/link/token/create')).toEqual([]);
    expect(w.s().flow).toBeUndefined();
  });
  it('send-money read-back -> deps.send nudge -> "ok": the same line; nothing made', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await w.deps.send(w.userId, 'bill_heads_up', 'Heads up: rent goes out tomorrow.');
    expect(await w.say('ok')).toBe(SENT_SINCE);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('send-money read-back -> an urgent note -> a fresh "send £5 to Jay": read as a new request, nothing sent for the old one', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await w.deps.send(w.userId, 'over_alert', 'Jay paid you £15.');
    const r = await w.say('what can I spend today?');
    expect(r).not.toMatch(/haven't sent/);
    expect(await w.say('YES')).not.toMatch(/Tap to approve/);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('send-money read-back -> YES with nothing between: the link as before', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    expect(await w.say('YES')).toMatch(/Tap to approve/);
  });
  it('payee details read-back -> a nudge -> yes: nothing saved; one line', async () => {
    const p = await person({ goals: TWO });
    await p.run('split £30 dinner with Jay');
    await p.run('yes');
    expect((await p.run('40-47-84 31927729 Sam Smith')).out).toMatch(/\?$/);
    await p.deps.send(p.userId, 'bill_heads_up', 'Morning! You have £38 to spend today.');
    const r = await p.run('yes');
    expect(r.now.payee).toBeUndefined();
    expect(r.out).toBe("I'd sent you something else since, so I haven't saved anything. Say it again if you still want to.");
  });
});

describe('chain: "forget everything" stays open across ONE remember/recap question at most', () => {
  it('forget -> what do you remember -> what did we talk about today -> yes: nothing forgotten', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that rent is 850');
    await p.run('forget everything');
    await p.run('what do you remember about me');
    await p.run('what did we talk about today');
    const r = await p.run('yes');
    expect(r.out).not.toMatch(/forgotten all of it/);
    expect(activeNotes(r.now)).toBe(1);
  });
  it('forget -> what do you remember -> yes: still forgets (one question between)', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that rent is 850');
    await p.run('forget everything');
    await p.run('what do you remember about me');
    const r = await p.run('yes');
    expect(activeNotes(r.now)).toBe(0);
  });
});

describe('undo after a note or a style change says undo does not cover it', () => {
  it('a spend, then a note, then "undo": the note line; the spend stays', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    await p.run('remember that rent is 850');
    const r = await p.run('undo');
    expect(r.out).toBe('I can\'t undo a note: say "forget rent is 850" to remove it.');
    expect(cash(r.now)).toHaveLength(1);
    expect(r.now.flow).toBeUndefined();
  });
  it('a spend, then "no emojis", then "undo": the style line; the spend stays', async () => {
    const p = await person({ goals: TWO });
    await p.run('spent £12 on lunch');
    await p.run('no emojis');
    const r = await p.run('undo');
    expect(r.out).toMatch(/^I can't undo a change to how I reply/);
    expect(cash(r.now)).toHaveLength(1);
  });
  it('a note, then a spend, then "undo": the spend goes, as before', async () => {
    const p = await person({ goals: TWO });
    await p.run('remember that rent is 850');
    await p.run('spent £12 on lunch');
    const r = await p.run('undo');
    expect(cash(r.now)).toHaveLength(0);
  });
});

describe('N4: a payer is named back only as the subject of a pay word, in the sentence with their figure, never in a conditional', () => {
  const setup = async () => {
    const { refresh, payerNamesBack } = await import('../src/brain/context');
    const { formatMoney } = await import('../src/money');
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    const payer = snap.analysis.incomes.find((s) => s.label === 'J Smith');
    expect(payer).toBeTruthy();
    const back = (t: string) => payerNamesBack(t, p.s(), snap);
    return { back, money: formatMoney(payer!.typicalAmount) };
  };
  it('"Someone owes you £15. Someone pays you <figure> on Friday.": only the second sentence\'s someone', async () => {
    const { back, money } = await setup();
    expect(back(`Someone owes you £15. Someone pays you ${money} on Friday.`)).toBe(`Someone owes you £15. J Smith pays you ${money} on Friday.`);
  });
  it('"If someone sends you <figure> by mistake": left as it is', async () => {
    const { back, money } = await setup();
    const t = `If someone sends you ${money} by mistake, tell your bank.`;
    expect(back(t)).toBe(t);
    const u = `When someone pays you ${money}, I'll add it to your week.`;
    expect(back(u)).toBe(u);
  });
  it('the figure in one sentence and "someone pays" in another: left as it is', async () => {
    const { back, money } = await setup();
    const t = `You had ${money} in last month. Someone pays you most weeks.`;
    expect(back(t)).toBe(t);
  });
  it('someone who is not the one paying ("you owe someone <figure>"): left as it is', async () => {
    const { back, money } = await setup();
    const t = `You told me you owe someone ${money}, due Friday.`;
    expect(back(t)).toBe(t);
  });
  it('"Someone pays you <figure> on Friday." alone: named, as before', async () => {
    const { back, money } = await setup();
    expect(back(`Someone pays you ${money} on Friday.`)).toBe(`J Smith pays you ${money} on Friday.`);
  });
});

describe('N7: gibberish is keyboard mashing only', () => {
  it.each(['thnx', 'thnks', 'nvmd', 'kthx', 'hmrc', 'cwtch', 'crwth', 'bhtt', 'strengths', 'twelfths', 'knightsbridge', 'Pszczyna', 'mmhmm', 'hmph', 'ttfn'])('"%s" is not gibberish', async (text) => {
    const { gibberish } = await import('../src/brain/deflect');
    expect(gibberish(text)).toBe(false);
  });
  it.each(['asdfgh', 'qwertyuiop', 'lkjhg', 'jjjjj', 'xkcdqz', 'bcdfghk'])('"%s" is gibberish', async (text) => {
    const { gibberish } = await import('../src/brain/deflect');
    expect(gibberish(text)).toBe(true);
  });
});
