// `npm run e2e`: the scripted week for every persona, on the virtual clock, with no
// network and no Twilio. Writes out/demo-<persona>.md (a readable transcript) and
// out/guard.log, prints one line per persona, and exits 1 when an anti-spam check fails.
// The scripted week itself (runWeek) and its checks (checkWeek) are also used by
// test/e2e.spec.ts, so the test and the demo can never drift apart.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onboardUser } from '../src/brain/onboard';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { createClock, formatDayShort, isQuietHours, londonAt, londonParts, toIsoDay } from '../src/clock';
import { checkMessage } from '../src/copy/format';
import { PERSONA_LIST, getPersona } from '../src/fixtures/personas';
import { advanceTo } from '../src/scheduler/scheduler';
import { runScenario } from '../src/scheduler/scenarios';
import { mergeThread } from '../src/server/routes';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import type { Deps, LlmClient, OutboundKind, OutboundMessage, ScenarioId, Store, ThreadItem } from '../src/types';

/** Monday 9 November 2026, 09:00 London (GMT). */
export const WEEK_START = '2026-11-09T09:00:00.000Z';
export const DEMO_PHONE = '+447700900123';
/** A fixed id for the scripted demo, so out/ is the same on every run (a real sign-up gets a random id). The number is a made-up Ofcom drama number. */
export const DEMO_USER_ID = 'u_447700900123';

export interface WeekRun {
  personaId: string;
  store: Store;
  deps: Deps;
  userId: string;
  /** Every message Stash sent, in order. */
  messages: OutboundMessage[];
  /** The whole chat, both sides, in order. */
  thread: ThreadItem[];
  /** What was done, and where in the thread it happened (index = thread length at that moment). */
  markers: { index: number; label: string }[];
  welcomeText: string;
}

/**
 * The scripted week: welcome, answers, a normal day, a bad day, end of day, daily on,
 * a morning, a goal, a question, a light week and Sunday's review.
 * `askLlm` is used only for the "can I afford it" step (a fake that invents a number shows the guard working).
 */
export async function runWeek(
  personaId: string, opts: { askLlm?: LlmClient | null; log?: (line: string) => void } = {},
): Promise<WeekRun> {
  const persona = getPersona(personaId);
  if (!persona) throw new Error(`Unknown persona ${personaId}`);
  const store = createStore();
  const clock = createClock(WEEK_START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), ...(opts.log ? { log: opts.log } : {}) };
  const markers: WeekRun['markers'] = [];
  const threadLength = () => {
    const s = store.get(userId);
    return s ? s.inbox.length + s.outbox.length : 0;
  };
  const mark = (label: string) => markers.push({ index: threadLength(), label });
  const scenario = async (id: ScenarioId, label: string) => {
    mark(label);
    await runScenario(deps, userId, id);
  };
  const say = async (text: string) => {
    mark(`You text "${text}"`);
    await handleInbound(deps, { userId, text, channel: 'simulator' });
  };

  const userId = (await onboardUser(deps, { name: persona.name, phone: DEMO_PHONE, personaId: persona.id, consent: true }, { userId: DEMO_USER_ID })).userId;
  mark('Sign-up: welcome and first question');

  await scenario('answer_for_me', 'Answer the questions');
  await scenario('normal_day', 'Normal day (Monday)');
  mark('Tuesday 12:00');
  await advanceTo(deps, londonAt('2026-11-10', '12:00'));
  await scenario('go_over_today', 'Go over today');
  await scenario('end_of_day', 'End of day');
  await scenario('daily_on', 'Daily reminders on');
  await scenario('morning', 'Morning');
  await scenario('set_goal', 'Set a goal');
  if (store.require(userId).flow?.type === 'goal') await say('1');
  deps.llm = opts.askLlm ?? null;
  await scenario('ask_question', 'Ask a question');
  deps.llm = null;
  await scenario('under_budget_week', 'Under-budget week, then Sunday 18:00');
  if (store.require(userId).flow?.type === 'leftover') await say('1');

  const state = store.require(userId);
  return {
    personaId, store, deps, userId,
    messages: [...state.outbox],
    thread: mergeThread(state.inbox, state.outbox),
    markers,
    welcomeText: state.outbox.find((m) => m.kind === 'welcome')?.text ?? '',
  };
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** One of these a day at most (over alerts and the opted-in reminder do not count). */
const ONE_A_DAY: OutboundKind[] = ['eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed'];
/** Messages Stash starts itself: none may go out in quiet hours. */
const UNPROMPTED: OutboundKind[] = ['daily_reminder', 'over_alert', ...ONE_A_DAY];

const hhmm = (iso: string) => {
  const p = londonParts(new Date(iso));
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
};
const dayOf = (iso: string) => toIsoDay(new Date(iso));

/** Everything the week must satisfy. [] means all good. */
export function checkWeek(run: WeekRun): string[] {
  const problems: string[] = [];
  const bad = (text: string) => problems.push(text);
  const label = (m: OutboundMessage) => `${dayOf(m.at)} ${hhmm(m.at)} ${m.kind}`;

  for (const m of run.messages) {
    const issues = checkMessage(m.text, m.kind);
    if (issues.length > 0) bad(`${label(m)}: ${issues.join(', ')}`);
    if ((m.text.match(/\?/g) ?? []).length > 1) bad(`${label(m)}: more than one question mark`);
    const unprompted = UNPROMPTED.includes(m.kind) || (m.kind === 'question' && m.text.includes('Quick one:'));
    if (unprompted && isQuietHours(new Date(m.at))) bad(`${label(m)}: sent in quiet hours`);
  }

  const perDay = new Map<string, OutboundMessage[]>();
  for (const m of run.messages) perDay.set(dayOf(m.at), [...(perDay.get(dayOf(m.at)) ?? []), m]);
  for (const [day, list] of perDay) {
    const proactive = list.filter((m) => ONE_A_DAY.includes(m.kind));
    if (proactive.length > 1) bad(`${day}: ${proactive.length} proactive messages (${proactive.map((m) => m.kind).join(', ')})`);
    const queued = list.filter((m) => m.text.includes('Quick one:'));
    if (queued.length > 1) bad(`${day}: ${queued.length} queued questions in one day`);
  }

  const reviews = run.messages.filter((m) => m.kind === 'weekly_review');
  const sunday = londonAt('2026-11-15', '18:00').toISOString();
  if (reviews.length !== 1) bad(`expected one weekly review, got ${reviews.length}`);
  else if (reviews[0].at !== sunday) bad(`weekly review arrived ${reviews[0].at}, expected ${sunday}`);

  const persona = getPersona(run.personaId);
  const state = run.store.require(run.userId);
  for (const kind of persona?.expected.questionKinds ?? []) {
    const asked = state.questions.filter((q) => q.kind === kind && q.status !== 'queued');
    const shown = asked.some((q) => run.messages.some((m) => m.text.includes(q.options[0].label)));
    if (!shown) bad(`a "${kind}" question was never asked`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Transcript
// ---------------------------------------------------------------------------

/** A readable transcript: day dividers, time, kind, Stash and user lines. */
export function renderTranscript(run: WeekRun, title: string): string {
  const out: string[] = [`# ${title}`, ''];
  let day = '';
  const quote = (text: string) => text.split('\n').map((l) => (l.length ? `> ${l}` : '>')).join('\n');
  const flushMarkers = (index: number) => {
    for (const m of run.markers.filter((x) => x.index === index)) out.push(`_${m.label}_`, '');
  };
  run.thread.forEach((item, i) => {
    flushMarkers(i);
    const d = toIsoDay(new Date(item.at));
    if (d !== day) {
      day = d;
      out.push(`## ${formatDayShort(d)} 2026`, '');
    }
    const who = item.from === 'stash' ? `Stash · ${item.kind ?? 'message'}` : 'You';
    out.push(`**${hhmm(item.at)} ${who}**`, quote(item.text), '');
  });
  flushMarkers(run.thread.length);
  return `${out.join('\n').trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<number> {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const outDir = join(root, 'out');
  mkdirSync(outDir, { recursive: true });
  const guardLines: string[] = [];
  let failed = false;

  for (const persona of PERSONA_LIST) {
    const inventor = new FakeLlm({ reply: 'Yes, go for it: you will still have £12,345 left this week.' });
    const run = await runWeek(persona.id, { askLlm: inventor, log: (line) => guardLines.push(line) });
    const problems = checkWeek(run);
    const title = `${persona.name} (${persona.blurb}): scripted week from Mon 9 Nov 2026, 09:00`;
    const header = problems.length === 0
      ? '_Checks: quiet hours, one proactive message a day, one question mark a message, copy rules, Sunday 18:00 review, every expected question asked. All passed._'
      : `_Checks failed:_\n${problems.map((p) => `- ${p}`).join('\n')}`;
    const body = renderTranscript(run, title);
    const [first, ...rest] = body.split('\n');
    writeFileSync(join(outDir, `demo-${persona.id}.md`), [first, '', header, ...rest].join('\n'));

    const proactive = run.messages.filter((m) => UNPROMPTED.includes(m.kind)).length;
    console.log(`${persona.id.padEnd(6)} ${String(run.messages.length).padStart(3)} messages, ${String(proactive).padStart(2)} unprompted, ${problems.length} problem${problems.length === 1 ? '' : 's'}`);
    for (const p of problems) console.log(`  - ${p}`);
    if (problems.length > 0) failed = true;
  }

  writeFileSync(join(outDir, 'guard.log'), guardLines.length ? `${guardLines.join('\n')}\n` : '');
  console.log(`guard.log: ${guardLines.length} rejected repl${guardLines.length === 1 ? 'y' : 'ies'}`);
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((code) => process.exit(code), (err) => { console.error(err); process.exit(1); });
}

