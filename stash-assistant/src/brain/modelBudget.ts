// Hardening A9 (LLM-6): a daily cap on model calls per person and a daily ceiling for everyone. Every model call a turn makes (classify,
// reply, a find's structured calls and page reads, a photo, a categorise during an on-demand bank sync) goes through budgetedLlm and is
// counted before it is made. Over either limit the call is not made and returns null, exactly as if the model had failed, so the rules
// and templates answer (every caller already handles a null). Always on.
import type { IsoDay, LlmClient, Store, UserState } from '../types';
import { modelCallLimits } from '../features';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';

type Env = Record<string, string | undefined>;

/** Everyone's count for today, kept in memory per store between turns and saved to the store's meta once per turn (flush). */
const global = new WeakMap<Store, { day: IsoDay; count: number }>();

function globalFor(store: Store, day: IsoDay): { day: IsoDay; count: number } {
  let g = global.get(store);
  if (!g || g.day !== day) {
    const saved = store.getMeta().modelCalls;
    g = saved && saved.day === day ? { ...saved } : { day, count: 0 };
    global.set(store, g);
  }
  return g;
}

export interface ModelBudget {
  llm: LlmClient;
  /** Saves everyone's count once, when this turn made a call. */
  flush(): void;
}

/**
 * The turn's model client. `onCapped` runs each time a call is refused (the router adds the one MODEL_CAP line). The person's count is
 * kept on their state (state.modelUse, their local day), everyone's in the store meta (UTC day).
 */
export function budgetedLlm(llm: LlmClient, store: Store, state: UserState, now: Date, onCapped: () => void, env: Env = process.env): ModelBudget {
  const limits = modelCallLimits(env);
  const personDay = toLocalIsoDay(now, timeZoneFor(state.profile));
  const utcDay = now.toISOString().slice(0, 10) as IsoDay;
  let used = false;
  const take = (): boolean => {
    const mine = state.modelUse?.day === personDay ? state.modelUse : { day: personDay, count: 0 };
    const all = globalFor(store, utcDay);
    if (mine.count >= limits.perPerson || all.count >= limits.ceiling) { onCapped(); return false; }
    state.modelUse = { ...mine, count: mine.count + 1 };
    all.count += 1;
    used = true;
    return true;
  };
  const out: LlmClient = {
    classify: (text, ctx) => (take() ? llm.classify(text, ctx) : Promise.resolve(null)),
    reply: (text, ctx) => (take() ? llm.reply(text, ctx) : Promise.resolve(null)),
  };
  if (typeof llm.categorise === 'function') out.categorise = (items) => (take() ? llm.categorise!(items) : Promise.resolve(null));
  if (typeof llm.structured === 'function') out.structured = (system, user) => (take() ? llm.structured!(system, user) : Promise.resolve(null));
  if (typeof llm.vision === 'function') out.vision = (images, system) => (take() ? llm.vision!(images, system) : Promise.resolve(null));
  return {
    llm: out,
    flush() {
      if (!used) return;
      const g = global.get(store);
      if (g) store.setMeta({ modelCalls: { ...g } });
    },
  };
}

/** Whether the MODEL_CAP line is still owed today (the person has not been told yet). */
export function capNoticeOwed(state: UserState, now: Date): boolean {
  const day = toLocalIsoDay(now, timeZoneFor(state.profile));
  return !(state.modelUse?.day === day && state.modelUse.noticed);
}

/** Marks the MODEL_CAP line as said today. */
export function capNoticed(state: UserState, now: Date): void {
  const day = toLocalIsoDay(now, timeZoneFor(state.profile));
  const mine = state.modelUse?.day === day ? state.modelUse : { day, count: 0 };
  state.modelUse = { ...mine, noticed: true };
}
