// Review fix 4 (18 Nov 2026), the sweeps, all NEW (none from an earlier test set), on the reviewer's fixture (test/support/reviewX4.ts),
// rules only (no model). Counts, before the fixes of this round (on e201f0a9) and after:
//
// 1. 40 shop questions (brand look-alikes: Tesco / Tesco Bank / Tesco Stores, Boots / Boots Opticians, Uber Eats / Trip, Amazon / Prime,
//    H&M / Zara refunds sharing one library key, Argos refunded the next month), asked again in private mode. Before: 14 wrong totals
//    (Tesco with the Tesco Bank loan x2, Boots with Boots Opticians x4, H&M £15 for £40 x2, Zara £25 for £45 x2, Argos "Nothing" for the
//    £45 bought in October x2, Amazon with Prime x2) and 38 of 40 private answers in plain chat. After: 0 wrong totals, 0 in plain chat.
// 2. 30 yes / no-then-rest texts (12 take-backs, 10 yes + rest, 8 no + rest) x 4 open questions (a split read-back, a goal read-back, a yes/no
//    set-up question, a "What is it?" question) = 120. Before: 48 wrong (a taken-back yes saved, logged or answered; a yes's result sent
//    after the rest; a yes lost after "go on" / "thanks"). After: 0 (a clear cancel, "yes erm actually leave it", lets the flow go, as its
//    no does: nothing saved).
// 3. 40 period phrasings. Before: 12 confident wrong (11 got this week's status or this week's bills for another time, one tax year was
//    refused as tax advice). After: 0; each is answered by code for that period or gets the honest line.
import { describe, expect, it } from 'vitest';
import { person, reviewed, setUpQuestion, t } from './support/reviewX4';

const CANT = /^I can't work that one out without my assistant model right now\./;
const LINK_LINE = /^That's private\. See it here: https:\/\/stash\.test\/verify\/[A-Za-z0-9_-]+$/;
const WEEK_STATUS = /of £[\d,]+ spent\*? this week|here's your week|Coming out this week/;

const SHOP: [string, RegExp][] = [
  ["how much did i spend at tesco this week", /^\*£32\.49 at Tesco this week so far\.\*/],
  ["how much at tesco bank this week", /^\*£150 at Tesco Bank this week so far\.\*/],
  ["what did tesco cost me this month", /^\*£50\.42 at Tesco this month so far\.\*/],
  ["how much have i spent in tesco today", /^\*Nothing at Tesco today that I can see\.\*/],
  ["how much did i spend at boots this week", /^\*£6\.50 at Boots this week so far\.\*/],
  ["how much at boots opticians this week", /^\*£120 at Boots Opticians this week so far\.\*/],
  ["how much did boots cost me today", /^\*£6\.50 at Boots today\.\*/],
  ["what have i spent at boots this month", /^\*£12\.55 at Boots this month so far\.\*/],
  ["how much did i spend on uber this week", /^\*£36\.25 at Uber this week so far\.\*/],
  ["how much on uber eats this week", /^\*£23\.50 at Uber Eats this week so far\.\*/],
  ["how much did uber trip cost me this week", /^\*£12\.75 at Uber Trip this week so far\.\*/],
  ["how much at uber yesterday", /^\*£23\.50 at Uber yesterday\.\*/],
  ["how much did i spend at amazon this week", /^\*£19\.99 at Amazon this week so far\.\*/],
  ["how much on amazon prime this month", /^\*£8\.99 at Amazon Prime this month so far\.\*/],
  ["what did amazon cost me in october", /^\*£55\.97 at Amazon in October\.\*/],
  ["how much at amazon this month", /^\*£48\.95 at Amazon this month so far\.\*/],
  ["how much did i spend at h&m this week", /^\*£40 at H&M this week so far\.\*/],
  ["how much at h&m in october", /^\*Nothing at H&M in October that I can see\.\*/],
  ["how much did i spend at zara this week", /^\*Nothing at Zara this week so far that I can see\.\*/],
  ["how much did i spend at zara in october", /^\*£45 at Zara in October\.\*/],
  ["how much at zara last month", /^\*£45 at Zara last month \(October\)\.\*/],
  ["how much at h&m this month", /^\*£40 at H&M this month so far\.\*/],
  ["how much did i spend at argos in october", /^\*£45 at Argos in October\.\*/],
  ["how much did i spend at argos this week", /^\*Nothing at Argos this week so far that I can see\.\*/],
  ["how much did i spend at argos this month", /^\*Nothing at Argos this month so far that I can see\.\* That only covers what I can see: befo/],
  ["how much did i spend at whsmith this week", CANT],
  ["how much did i spend at pret today", /^\*£8\.90 at Pret today\.\*/],
  ["how much at pret this week", /^\*£8\.90 at Pret this week so far\.\*/],
  ["how much did i spend at tesco last week", /^\*£7\.45 at Tesco last week\.\*/],
  ["how much at uber last month", /^\*£94\.62 at Uber last month \(October\)\.\*/],
  ["what did i spend at boots yesterday", /^\*Nothing at Boots yesterday that I can see\.\*/],
  ["how much at amazon last week", /^\*£28\.96 at Amazon last week\.\*/],
  ["how much did i spend at h&m today", /^\*Nothing at H&M today that I can see\.\*/],
  ["how much did i spend at zara today", /^\*Nothing at Zara today that I can see\.\*/],
  ["how much at tesco in october", /^\*£161\.21 at Tesco in October\.\*/],
  ["how much did i spend on boots this week", /^\*£6\.50 at Boots this week so far\.\*/],
  ["how much at tesco stores this week", /^\*£32\.49 at Tesco Stores this week so far\.\*/],
  ["how much did i spend at amazon today", /^\*Nothing at Amazon today that I can see\.\*/],
  ["how much did i spend on uber today", /^\*£12\.75 at Uber today\.\*/],
  ["how much at argos last month", /^\*£45 at Argos last month \(October\)\.\*/],
];

describe('review fix 4 sweep 1: 40 new shop questions, then the same in private mode', () => {
  it('each total is that shop\'s own spending in the period; in private mode every one behind the link', async () => {
    for (const priv of [false, true]) {
      const w = await reviewed({ private: priv });
      const s0 = w.snap();
      w.edit((st) => st.txns.push(t('c_argos', '2026-10-20', -4500, 'ARGOS', { category: 'Shopping' }), t('c_argos_r', s0.plan.countFrom, 4500, 'ARGOS REFUND', { type: 'refund', category: 'Shopping' })));
      for (const [q, want] of SHOP) {
        const out = await w.asks(q);
        if (!priv) { expect(out.join(' // '), q).toMatch(want); continue; }
        // (Private mode: a shop's answer is one line with the link, never a name or a figure; a word that is no shop gets the honest line.)
        if (want === CANT) expect(out.join(' // '), q).toMatch(CANT);
        else { expect(out, q).toHaveLength(1); expect(out[0], q).toMatch(LINK_LINE); }
      }
    }
  }, 120_000);
});

const TEXTS: [string, 'yes' | 'no' | 'back'][] = [
  ['yes wait no', 'back'], ['yeah nah not yet', 'back'], ['yes hmm actually no', 'back'], ['yep no hang on', 'back'], ['yes oh wait', 'back'],
  ['yes erm actually leave it', 'back'], ['yes no stop', 'back'], ['yes actually hold off', 'back'], ['yeah wait a sec', 'back'], ['yes actually not that', 'back'],
  ['yeah nope not now', 'back'], ['yes no no', 'back'],
  ['yes and how much is left today', 'yes'], ['yes please and £6 coffee', 'yes'], ['yeah go on, what did i spend yesterday', 'yes'], ['yes, spent 4 on a meal deal', 'yes'],
  ['yes and where did my money go last week', 'yes'], ['yep and how much did i spend at tesco this week', 'yes'], ['yes thanks and how close am i to italy', 'yes'],
  ['yes ok and what bills are due next week', 'yes'], ['yes and also £3 on a coffee', 'yes'], ['yes do it', 'yes'],
  ['no thanks, how much is left this week', 'no'], ['nah, spent £7 on lunch', 'no'], ['no and how much did i spend in october', 'no'], ['nope, what can i spend today', 'no'],
  ['no not now, where did my money go this week', 'no'], ['no ta', 'no'], ['no, how much at uber this week', 'no'], ['nah leave it', 'no'],
];

describe('review fix 4 sweep 2: 30 new yes / no-then-rest texts x 4 open questions', () => {
  it('nothing saved on a yes taken back; a yes\'s result first; a no never saves; a "What is it?" question asked again, last', async () => {
    const wrong: string[] = [];
    const check = (ok: boolean, what: string) => { if (!ok) wrong.push(what); };
    for (const [text, want] of TEXTS) {
      const cancel = want === 'back' && /\b(?:leave it|cancel|scrap|never ?mind|forget it)\b/.test(text);
      { const w = await person(); await w.ask('split £48 dinner with jay'); const r = await w.asks(text); const saved = (w.s().splits ?? []).length > 0;
        check(want === 'yes' ? saved && /^Got it, £48/.test(r[0]) : !saved && (want !== 'back' || cancel || /Shall I save it\?$/.test(r.at(-1) ?? '')), `split "${text}": ${r.join(' // ')}`); }
      { const w = await person(); await w.ask('save £300 for a bike by march'); const r = await w.asks(text); const saved = w.s().goals.some((g) => g.name === 'Bike');
        check(want === 'yes' ? saved && /^Done, Bike/.test(r[0]) : !saved && (want !== 'back' || cancel || /1 Yes, start it/.test(r.at(-1) ?? '')), `goal "${text}": ${r.join(' // ')}`); }
      // (Merge M3, MR1a finding 11, principle 3: at a yes / no set-up question a cancel after the yes, "yes erm actually leave it", lets it go
      // as a bare "cancel" does, and "nah leave it" is a way out there as at every set-up kind (skipped, never also applied as the no).)
      { const { w, q } = await setUpQuestion('sam', 'amount_changed'); const r = await w.asks(text); const st = w.s().questions.find((x) => x.id === q.id)!.status;
        if (cancel || text === 'nah leave it') { check(st === 'skipped' && /leave that/.test(r[0] ?? ''), `yes/no question "${text}": ${r.join(' // ')}`); }
        // (Merge M6, MR3a finding 1, the decided rule, expectation changed: Sam has no Italy goal, so no code answers "how close am i to italy"
        // here: no clear yes. Nothing is applied and the question is asked again.)
        else if (text === 'yes thanks and how close am i to italy') check(st === 'asked' && /Netflix/.test(r.at(-1) ?? ''), `yes/no question "${text}": ${r.join(' // ')}`);
        else check(want === 'back' ? st === 'asked' && /Netflix/.test(r.at(-1) ?? '') : st === 'answered' && (want === 'yes' ? /plan on Netflix at £12\.99/ : /keep setting/).test(r[0]), `yes/no question "${text}": ${r.join(' // ')}`); }
      { const { w, q } = await setUpQuestion('sam', 'p2p_in'); const r = await w.asks(text); const st = w.s().questions.find((x) => x.id === q.id)!.status;
        // (Merge M2: "nah leave it" is a way-out word; by principle 3 (polish fix5 H4/M3) it lets the question go first time, in one line,
        // with nothing answered. Every other text: the question asked again, last.)
        const wayOut = text === 'nah leave it';
        check(wayOut ? st === 'skipped' && /leave that out/.test(r[0] ?? '') : st === 'asked' && /J SMITH/.test(r.at(-1) ?? ''), `"What is it?" "${text}": ${r.join(' // ')}`); }
    }
    expect(wrong).toEqual([]);
  }, 300_000);
});

const PERIODS: [string, RegExp][] = [
  ["how much did i spend over the last fortnight", /^\*£1,756\.75 spent in the last 14 days, £45 back: £1,711\.75 in all\.\* £1,003\.98 of it was bil/],
  ["what did i spend this fortnight on food", /^£155\.81 on food in the last 14 days\./],
  ["how much have i spent in the current tax year", /^\*£12,175\.40 spent this tax year so far \(from 6 Apr 2026\)\.\* £7,239 of it was bills\. The most w/],
  ["what did i spend in the previous tax year", /^\*£8,303\.96 spent last tax year \(6 Apr 2025 to 5 Apr 2026\) \(from 9 Nov\)\.\* £5,165 of it was bil/],
  ["how much did i spend since xmas", /^\*£18,460\.75 spent since Christmas \(25 Dec 2025\)\.\* £11,342 of it was bills\. The most went on f/],
  ["how much have i spent since new years day", /^\*£18,265\.78 spent since New Year's Day \(1 Jan\)\.\* £11,342 of it was bills\. The most went on fo/],
  ["how much did i spend on boxing day", /^\*£52\.20 spent on Boxing Day \(Fri 26 Dec 2025\)\.\* The most went on other things \(£30\)\./],
  ["how much did i spend on new year's eve", /^\*£0 spent on New Year's Eve \(Wed 31 Dec 2025\)\.\*/],
  ["how much did i spend on valentines day", /^\*£26\.25 spent on Valentine's Day \(Sat 14 Feb\)\.\* The most went on food \(£19\.97\)\./],
  ["how much did i spend on bonfire night", /^\*£16\.40 spent on Bonfire Night \(Thu 5 Nov\)\.\* £10\.99 of it was bills\. The most went on transport /],
  ["how much did i spend in q1", /^\*£5,019\.48 spent in Q1 \(Jan to Mar\)\.\* £3,099 of it was bills\. The most went on transport \(£60/],
  ["how much did i spend in q2 2026", /^\*£4,840\.56 spent in Q2 \(Apr to Jun\)\.\* £3,099 of it was bills\. The most went on food \(£554\)\./],
  ["where did my money go in q4", /^Where your money went in Q4 \(Oct to Dec\) so far:/],
  ["how much did i spend in the third quarter", /^\*£4,934\.54 spent in Q3 \(Jul to Sep\)\.\* £3,105 of it was bills\. The most went on transport \(£55/],
  ["how much did i spend in 2024", /^I only have your payments from 9 Nov, so I can't tell you about 2024\./],
  ["what did i spend in 2026", /^\*£18,265\.78 spent this year so far\.\* £11,342 of it was bills\. The most went on food \(£2,033\)\./],
  ["how much will i spend the week after next", /^I can't see spending that hasn't happened yet, so I can't say what you'll spend the week a/],
  ["what bills have i got the week after next", /^\*Nothing due the week after next \(23 Nov to 29 Nov\) that I can see\.\*/],
  ["how much did i spend the week before halloween", /^\*£88\.94 spent the week before Halloween \(24 Oct to 30 Oct\)\.\* The most went on food \(£54\.96\)\./],
  ["how much did i spend on christmas eve", /^\*£54\.54 spent on Christmas Eve \(Wed 24 Dec 2025\)\.\* The most went on transport \(£39\.03\)\./],
  ["how much did i spend over christmas", /^\*£29\.48 spent on Christmas \(Thu 25 Dec 2025\)\.\* The most went on transport \(£16\.65\)\./],
  ["how much did i spend on food since christmas", /^£2,058\.28 on food since Christmas \(25 Dec 2025\)\./],
  ["where did my money go since christmas", /^Where your money went since Christmas \(25 Dec 2025\):/],
  ["how much on transport in q3", /^£550\.66 on transport in Q3 \(Jul to Sep\)\./],
  ["how much did i spend last weekend", /^\*£79\.52 spent last weekend \(7 Nov to 8 Nov\)\.\* The most went on shopping \(£39\.80\)\./],
  ["how much did i spend 5 days ago", /^\*£16\.40 spent on Thu 5 Nov\.\* £10\.99 of it was bills\. The most went on transport \(£5\.41\)\./],
  ["how much did i spend a fortnight ago", /^\*£1,136\.50 spent the week of 26 Oct \(2 weeks ago\)\.\* £968 of it was bills\. The most went on fo/],
  ["how much did i spend the month before last", /^\*£1,464\.43 spent in September\.\* £1,035 of it was bills\. The most went on food \(£175\)\./],
  ["how much did i spend the week before last", /^\*£1,136\.50 spent the week of 26 Oct \(2 weeks ago\)\.\* £968 of it was bills\. The most went on fo/],
  ["how much did i spend in the last 10 days", /^\*£1,676\.71 spent in the last 10 days, £45 back: £1,631\.71 in all\.\* £1,003\.98 of it was regular bills\. The most went on other bills/],
  ["how much did i spend in september 2025", /^I only have your payments from 9 Nov, so I can't tell you about September 2025\./],
  ["how much did i spend this time last year", CANT],
  ["how much did i spend in the summer", CANT],
  ["how much did i spend at easter", CANT],
  ["how much did i spend on my birthday", CANT],
  ["how much did i spend during black friday", CANT],
  ["how much did i spend before i got paid", CANT],
  ["how much did i spend in the first week of october", CANT],
  ["how much did i spend over the bank holiday", CANT],
  ["how much did i spend in h1", CANT],
];

describe('review fix 4 sweep 3: 40 new period phrasings', () => {
  it('each answered by code for that period, or the honest line; never this week\'s status', async () => {
    for (const [q, want] of PERIODS) {
      const w = await reviewed();
      const out = (await w.asks(q)).join(' // ');
      expect(out, q).toMatch(want);
      expect(out, q).not.toMatch(WEEK_STATUS);
    }
  }, 300_000);
});
