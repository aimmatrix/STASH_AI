const mockAuthenticate = jest.fn();
jest.mock('expo-local-authentication', () => ({ authenticateAsync: (...args: unknown[]) => mockAuthenticate(...args) }));
import { authenticateOwner, clearOwnerAuthentication, ownerJustAuthenticated } from '../lib/ownerAuthentication';

beforeEach(() => { jest.useFakeTimers(); clearOwnerAuthentication(); mockAuthenticate.mockReset(); });
afterEach(() => jest.useRealTimers());

it('shares a single prompt between a simultaneous vault unlock and widget tap', async () => {
    let resolve!: (value: { success: boolean }) => void;
    mockAuthenticate.mockImplementation(() => new Promise(done => { resolve = done; }));
    const vault = authenticateOwner(mockAuthenticate);
    const widget = authenticateOwner(mockAuthenticate);
    expect(vault).toBe(widget);
    await Promise.resolve(); await Promise.resolve();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    resolve({ success: true });
    await vault;
    expect(ownerJustAuthenticated()).toBe(true);
    jest.advanceTimersByTime(2000);
    expect(ownerJustAuthenticated()).toBe(false);
});
it('never treats cancellation as owner authentication', async () => {
    mockAuthenticate.mockResolvedValue({ success: false, error: 'user_cancel' });
    await authenticateOwner(mockAuthenticate);
    expect(ownerJustAuthenticated()).toBe(false);
});
it('does not carry a late authentication success across sign-out', async () => {
    let resolve!: (value: { success: boolean }) => void;
    mockAuthenticate.mockImplementation(() => new Promise(done => { resolve = done; }));
    const pending = authenticateOwner(mockAuthenticate);
    await Promise.resolve(); await Promise.resolve();
    clearOwnerAuthentication();
    resolve({ success: true });
    expect(await pending).toEqual({ success: false, error: 'app_cancel' });
    expect(ownerJustAuthenticated()).toBe(false);
});

it('a cancelled account generation cannot clear a newer prompt', async () => {
    let finishOld!: (value: { success: true }) => void;
    let finishNew!: (value: { success: true }) => void;
    const old = authenticateOwner(() => new Promise(resolve => { finishOld = resolve; }));
    await Promise.resolve();
    clearOwnerAuthentication();
    const next = authenticateOwner(() => new Promise(resolve => { finishNew = resolve; }));
    await Promise.resolve();
    finishOld({ success: true });
    expect((await old).success).toBe(false);
    expect(authenticateOwner(mockAuthenticate)).toBe(next);
    finishNew({ success: true });
    expect((await next).success).toBe(true);
});
