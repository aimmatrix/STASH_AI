// Guardrails, the joins between the two streams: (1) a text is cut at the door, so a very long one cannot hold the server up;
// (2) the model client says whether it has room, counting nothing; (3) a search is not started, and no Parallel request is spent,
// when the model that must read its pages has no room left.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import { MAX_INBOUND_CHARS, MODEL_MESSAGE_MAX_CHARS, capInboundText, replyLeak } from '../src/brain/promptGuard';
import { SHOP_PROMPT } from '../src/brain/openChat';
import { maskStashLinks } from '../src/brain/prompt';
import { FakeLlm } from '../src/brain/llm';
import { CEILING_RESERVE_SHARE, RESERVE_LIGHT_CALLS, asPerson, createModelGuard } from '../src/brain/modelQuota';
import { FIND_MODEL_CALLS, findOptions, lookupGroceryPrice, type SearchDeps } from '../src/search/service';
import type { ShoppingRequestV1 } from '../src/search/contract';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { buildReplySystemPrompt } from '../src/brain/prompt';
import { guardReply } from '../src/brain/guard';
import { formatMoney } from '../src/money';
import { moneyLeft } from '../src/copy/format';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import type { Deps, LlmClient, UserState } from '../src/types';

const DAY = '2026-11-12';
const NOW = Date.parse('2026-11-12T10:00:00Z');
const ON = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '0' };

function person(userId = 'u1'): UserState {
    return newUserState({
        userId, name: 'Priya Ramanathan', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
        dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
    }, []);
}

const kettle: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null,
    priceMax: { minor: 2500, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated',
};

/** A fetch that fails the test if anything is ever sent. */
const noFetch = (async () => { throw new Error('a request was made'); }) as unknown as typeof fetch;

describe('a text is cut at the door (promptGuard.ts capInboundText)', () => {
    it('leaves an ordinary text as it is', () => {
        expect(capInboundText('spent £12 on lunch')).toBe('spent £12 on lunch');
        expect(capInboundText('a'.repeat(MAX_INBOUND_CHARS))).toHaveLength(MAX_INBOUND_CHARS);
    });

    it('cuts a longer text to MAX_INBOUND_CHARS, keeping its start', () => {
        const long = `find me a kettle ${'x'.repeat(300_000)}`;
        const cut = capInboundText(long);
        expect(cut).toHaveLength(MAX_INBOUND_CHARS);
        expect(cut.startsWith('find me a kettle ')).toBe(true);
    });

    it('reads anything that is not a string as an empty text', () => {
        for (const v of [undefined, null, 42, {}, ['a']]) expect(capInboundText(v)).toBe('');
    });

    it('a text at the cap is masked quickly (the unbroken 250,000-character text it replaces took over a minute)', () => {
        const worst = capInboundText('1'.repeat(250_000));
        const started = performance.now();
        maskStashLinks(worst, { anyRandom: true });
        expect(performance.now() - started).toBeLessThan(2_000);
    });
});

describe('a whole turn with a very long text (brain/router.ts handleInbound)', () => {
    it('is answered quickly, and only the first MAX_INBOUND_CHARS are kept or sent to a model', async () => {
        const store = createStore();
        const clock = createClock('2026-11-10T10:00:00Z');
        const fake = new FakeLlm({ classify: null, reply: null });
        const deps: Deps = { store, clock, llm: fake, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
        const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
        for (const q of store.require(userId).questions) q.status = 'answered';
        store.put(store.require(userId));
        const started = performance.now();
        const sent = await handleInbound(deps, { userId, text: `is this normal ${'1'.repeat(250_000)}`, channel: 'simulator' });
        expect(performance.now() - started).toBeLessThan(5_000);
        expect(sent.length).toBeGreaterThan(0); // still answered
        const kept = store.require(userId).inbox.at(-1)!.text;
        expect(kept.length).toBeLessThanOrEqual(MAX_INBOUND_CHARS);
        for (const c of [...fake.classifyCalls, ...fake.replyCalls]) expect(c.text.length).toBeLessThanOrEqual(MAX_INBOUND_CHARS);
    });
});

describe('the model client says whether it has room (modelQuota.ts room)', () => {
    function guarded(env: Record<string, string>) {
        const store = createStore();
        store.put(person());
        const fake = new FakeLlm({ reply: 'ok', structured: {} });
        const llm = createModelGuard({ store, env, now: () => NOW }).wrap(fake)!;
        return { store, fake, llm };
    }

    it('says yes while the calls asked for fit the person\'s day, and counts nothing', () => {
        const { store, fake, llm } = guarded({ MODEL_CALLS_PER_PERSON_DAY: '30' });
        asPerson('u1', () => {
            expect(llm.room!(FIND_MODEL_CALLS)).toBe(true);
            expect(llm.room!(30)).toBe(true);
            expect(llm.room!(31)).toBe(false);
        });
        expect(store.get('u1')!.modelUse).toBeUndefined();
        expect(fake.replyCalls).toHaveLength(0);
    });

    it('says no once the calls already made leave too few', async () => {
        const { llm } = guarded({ MODEL_CALLS_PER_PERSON_DAY: '22' });
        await asPerson('u1', async () => {
            expect(llm.room!(FIND_MODEL_CALLS)).toBe(true);
            await llm.reply('hi', {} as never);
            await llm.reply('hi', {} as never);
            expect(llm.room!(FIND_MODEL_CALLS)).toBe(false);
            expect(llm.room!(1)).toBe(true);
        });
    });

    it('says no when the service\'s day cannot take them', () => {
        const { llm } = guarded({ MODEL_DAILY_CEILING: '5' });
        asPerson('u1', () => expect(llm.room!(FIND_MODEL_CALLS)).toBe(false));
        expect(llm.room!(FIND_MODEL_CALLS)).toBe(false); // outside any person too
    });

    it('the last fifth of the service\'s day is kept for people who have used little (CEILING_RESERVE_SHARE, RESERVE_LIGHT_CALLS)', async () => {
        expect([CEILING_RESERVE_SHARE, RESERVE_LIGHT_CALLS]).toEqual([0.2, 40]);
        const { store, fake, llm } = guarded({ MODEL_DAILY_CEILING: '1000' });
        store.put(person('u2'));
        const used = (userId: string, calls: number) => { const s = store.get(userId)!; s.modelUse = { day: DAY, calls, images: 0 }; store.put(s); };
        used('u1', RESERVE_LIGHT_CALLS);
        used('u2', RESERVE_LIGHT_CALLS - 1);
        // 800 used: 200 left, exactly the reserve. The heavy person gets the template (null, no call); the light one the model.
        store.setMeta({ model: { day: DAY, requests: 800 } });
        expect(await asPerson('u1', () => llm.reply('hi', {} as never))).toBeNull();
        expect(asPerson('u1', () => llm.room!(1))).toBe(false);
        expect(store.get('u1')!.modelUse!.calls).toBe(RESERVE_LIGHT_CALLS); // nothing counted
        expect(fake.replyCalls).toHaveLength(0);
        expect(await asPerson('u2', () => llm.reply('hi', {} as never))).toBe('ok');
        expect(asPerson('u2', () => llm.room!(1))).toBe(false); // that call took them to the line: held from here on
        expect(fake.replyCalls).toHaveLength(1);
        // Outside the reserve (201 left) the heavy person is answered by the model as before.
        store.setMeta({ model: { day: DAY, requests: 799 } });
        expect(await asPerson('u1', () => llm.reply('hi', {} as never))).toBe('ok');
        // Calls with no person (the scheduler, bank sync) are never held.
        store.setMeta({ model: { day: DAY, requests: 900 } });
        expect(await llm.reply('hi', {} as never)).toBe('ok');
    });

    it('says no for a person the store does not hold (nowhere to count)', () => {
        const { llm } = guarded({});
        asPerson('nobody', () => expect(llm.room!(1)).toBe(false));
    });
});

describe('a search is not started when the model has no room (search/service.ts)', () => {
    function deps(room: boolean): { deps: SearchDeps; store: ReturnType<typeof createStore>; asked: number[] } {
        const store = createStore();
        store.put(person());
        const asked: number[] = [];
        const llm: LlmClient = {
            classify: async () => null,
            reply: async () => null,
            structured: async () => { throw new Error('the model was asked'); },
            room: (calls) => { asked.push(calls); return room; },
        };
        return { deps: { env: ON, store, llm, fetchImpl: noFetch, now: () => NOW, log: () => {} }, store, asked };
    }

    it('a find answers "disabled": no fetch, nothing spent, room for a whole find was asked for', async () => {
        const d = deps(false);
        const out = await findOptions('u1', kettle, DAY, d.deps);
        expect(out.status).toBe('disabled');
        expect(d.asked).toEqual([FIND_MODEL_CALLS]);
        expect(d.store.get('u1')!.searchUse).toBeUndefined();
        expect(d.store.getMeta().search?.requests ?? 0).toBe(0);
    });

    it('a grocery lookup answers "disabled": no fetch, nothing spent', async () => {
        const d = deps(false);
        const out = await lookupGroceryPrice('u1', { item: 'semi skimmed milk 2 pints', shop: 'Tesco', country: 'GB', today: DAY }, d.deps);
        expect(out.status).toBe('disabled');
        expect(d.asked).toEqual([1]);
        expect(d.store.get('u1')!.searchUse).toBeUndefined();
        expect(d.store.getMeta().search?.requests ?? 0).toBe(0);
    });

    it('with room, the find goes on to its own gates (here the fetch is reached)', async () => {
        const d = deps(true);
        // The fake fetch throws, so the find fails after starting: what matters is that it got past the room check.
        const out = await findOptions('u1', kettle, DAY, d.deps).catch(() => ({ status: 'threw' }));
        expect(out.status).not.toBe('disabled');
        expect(d.asked).toEqual([FIND_MODEL_CALLS]);
    });
});

describe('the shop reading is sent at most MODEL_MESSAGE_MAX_CHARS (brain/router.ts shopTurn)', () => {
    afterEach(() => vi.unstubAllEnvs());

    async function shopReadings(text: string): Promise<string[]> {
        vi.stubEnv('OPEN_CHAT_ENABLED', '1');
        vi.stubEnv('SEARCH_ENABLED', '1');
        const store = createStore();
        const clock = createClock('2026-11-10T10:00:00Z');
        const fake = new FakeLlm({ classify: null, reply: null, structured: { shop: false, item: '', min: null, max: null } });
        const deps: Deps = { store, clock, llm: fake, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
        const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
        for (const q of store.require(userId).questions) q.status = 'answered';
        store.put(store.require(userId));
        await handleInbound(deps, { userId, text, channel: 'simulator' });
        return fake.structuredCalls.filter((c) => c.system === SHOP_PROMPT).map((c) => c.user);
    }

    it('a long buying sentence is cut, its start kept', async () => {
        const start = 'I need a present for my sister, around £40. ';
        const sent = await shopReadings(start + 'she likes books and tea '.repeat(140));
        expect(sent).toHaveLength(1);
        expect(sent[0].length).toBe(MODEL_MESSAGE_MAX_CHARS);
        expect(sent[0].startsWith(start)).toBe(true);
    });

    it('an ordinary one is sent whole', async () => {
        const text = 'I need a present for my sister, around £40';
        expect(await shopReadings(text)).toEqual([text]);
    });
});

describe('what is left today is given to the model as its own figure (brain/prompt.ts, brain/context.ts)', () => {
    async function world(spendFirst: string | null) {
        const store = createStore();
        const clock = createClock('2026-11-10T10:00:00Z');
        const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
        const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
        for (const q of store.require(userId).questions) q.status = 'answered';
        store.put(store.require(userId));
        if (spendFirst) await handleInbound(deps, { userId, text: spendFirst, channel: 'simulator' });
        const state = store.require(userId);
        const ctx = buildChatContext(state, refresh(state, clock.now()), [], 'open');
        const today = (JSON.parse(buildReplySystemPrompt(ctx).split('CONTEXT:\n')[1]) as { today: Record<string, unknown> }).today;
        return { ctx, today };
    }

    it('after a spend: leftToday is today\'s amount less what was spent, and a reply may call it left; today\'s amount may not be', async () => {
        const { ctx, today } = await world('spent £4.50 on coffee');
        // (Review fix 3, finding 1: what is left is said rounded DOWN, moneyLeft, as every fixed reply says it.)
        const left = moneyLeft(ctx.day.allowanceToday - ctx.day.spentToday);
        const amount = formatMoney(ctx.day.allowanceToday);
        expect(ctx.day.spentToday).toBe(450);
        expect(today.leftToday).toBe(left);
        expect(today.todaysAmount).toBe(amount);
        expect(guardReply(`You've got ${left} left for today.`, ctx)).toMatchObject({ ok: true });
        // The reply Grok gave before this figure was there: today's whole amount said as what they have. Still refused.
        expect(guardReply(`You've got ${amount} for today.`, ctx)).toMatchObject({ ok: false });
        // The new field's name is a CONTEXT field name like the others: a reply that writes it is refused.
        expect(replyLeak(`Your leftToday is ${left}.`, ctx)).toBe('a field name: leftToday');
    });

    it('before any spend there is no leftToday: today\'s amount is itself what is left (the prompt is unchanged)', async () => {
        const { ctx, today } = await world(null);
        expect(ctx.day.spentToday).toBe(0);
        expect(today).not.toHaveProperty('leftToday');
        expect(guardReply(`You've got ${formatMoney(ctx.day.allowanceToday)} left for today.`, ctx)).toMatchObject({ ok: true });
    });

    it('over today\'s amount there is no leftToday (the over figure is said instead)', async () => {
        const { ctx, today } = await world('spent £200 on a coat');
        expect(ctx.day.spentToday).toBeGreaterThan(ctx.day.allowanceToday);
        expect(today).not.toHaveProperty('leftToday');
        expect(today.overToday).toBe(true);
    });
});
