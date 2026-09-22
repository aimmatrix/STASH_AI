import { CALL_CHARACTER_DEADLINE_MS, CALL_GREETING_IDENTITY_DEADLINE_MS, awaitWithDeadline, resolveCallIdentity } from '../lib/solonCallIdentity';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('resolveCallIdentity — the greeting must never be hung up by a network blip', () => {
    it('resolves the id from the local session and waits for the saved character', async () => {
        const loadCharacter = jest.fn(async () => {});
        const onUserId = jest.fn();
        const out = await resolveCallIdentity({
            getSessionUserId: async () => 'u1', loadCharacter, characterDeadlineMs: 1000, onUserId,
        });
        expect(out).toEqual({ userId: 'u1' });
        expect(loadCharacter).toHaveBeenCalledWith('u1');
        expect(onUserId).toHaveBeenCalledWith('u1');
    });

    it('REGRESSION: a null session (what getUser() returns on a fetch failure) resolves, never rejects', async () => {
        const loadCharacter = jest.fn();
        await expect(resolveCallIdentity({
            getSessionUserId: async () => null, loadCharacter, characterDeadlineMs: 1000,
        })).resolves.toEqual({ userId: null });
        expect(loadCharacter).not.toHaveBeenCalled();
    });

    it('a throwing session read resolves to an unknown identity', async () => {
        await expect(resolveCallIdentity({
            getSessionUserId: async () => { throw new Error('lock timeout'); },
            loadCharacter: async () => {}, characterDeadlineMs: 1000,
        })).resolves.toEqual({ userId: null });
    });

    it('a hung character load cannot hold the greeting past the deadline', async () => {
        jest.useFakeTimers();
        const never = new Promise<void>(() => {});
        const p = resolveCallIdentity({
            getSessionUserId: async () => 'u1', loadCharacter: () => never, characterDeadlineMs: CALL_CHARACTER_DEADLINE_MS,
        });
        let settled = false;
        void p.then(() => { settled = true; });
        await jest.advanceTimersByTimeAsync(CALL_CHARACTER_DEADLINE_MS - 1);
        expect(settled).toBe(false);
        await jest.advanceTimersByTimeAsync(2);
        expect(settled).toBe(true);
        jest.useRealTimers();
    });

    it('a rejecting character load is swallowed', async () => {
        await expect(resolveCallIdentity({
            getSessionUserId: async () => 'u1', loadCharacter: async () => { throw new Error('offline'); }, characterDeadlineMs: 1000,
        })).resolves.toEqual({ userId: 'u1' });
        await flush();
    });
});

describe('awaitWithDeadline — the greeting never waits on a token refresh', () => {
    afterEach(() => jest.useRealTimers());

    it('REGRESSION: a session read stuck in a refresh retry loop yields the fallback at the deadline', async () => {
        jest.useFakeTimers();
        const stuck = new Promise<{ userId: string }>(() => {});
        let out: unknown = 'unsettled';
        void awaitWithDeadline(stuck, CALL_GREETING_IDENTITY_DEADLINE_MS, null).then((v) => { out = v; });
        await jest.advanceTimersByTimeAsync(CALL_GREETING_IDENTITY_DEADLINE_MS - 1);
        expect(out).toBe('unsettled');
        await jest.advanceTimersByTimeAsync(2);
        expect(out).toBeNull();
    });

    it('a prompt answer wins and the timer is cleared', async () => {
        jest.useFakeTimers();
        await expect(awaitWithDeadline(Promise.resolve({ userId: 'u1' }), 3000, null)).resolves.toEqual({ userId: 'u1' });
        expect(jest.getTimerCount()).toBe(0);
    });
});
