import { runCancellableRequest } from '../lib/requestCancellation';

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('cancels promptly even when the transport ignores abort; a new request can complete', async () => {
    const oldReply = deferred<string>();
    const controller = new AbortController();
    const saveReply = jest.fn();
    const first = runCancellableRequest(() => oldReply.promise, controller).then(saveReply);
    const cancelled = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await Promise.resolve();
    controller.abort();
    await cancelled;
    expect(jest.getTimerCount()).toBe(0);

    const secondReply = deferred<string>();
    const second = runCancellableRequest(() => secondReply.promise, new AbortController()).then(saveReply);
    oldReply.resolve('late cancelled reply');
    await Promise.resolve();
    expect(saveReply).not.toHaveBeenCalled();
    secondReply.resolve('new reply');
    await second;
    expect(saveReply).toHaveBeenCalledTimes(1);
    expect(saveReply).toHaveBeenCalledWith('new reply');
    expect(jest.getTimerCount()).toBe(0);
});

it('does not start an already cancelled request', async () => {
    const controller = new AbortController();
    controller.abort();
    const operation = jest.fn();
    await expect(runCancellableRequest(operation, controller)).rejects.toMatchObject({ name: 'AbortError' });
    expect(operation).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
});

it('aborts the transport on timeout while preserving the timeout error', async () => {
    const controller = new AbortController();
    const reply = deferred<string>();
    const pending = runCancellableRequest(() => reply.promise, controller);
    const timedOut = expect(pending).rejects.toThrow('ATLAS_TIMEOUT');
    await Promise.resolve();
    jest.advanceTimersByTime(30_000);
    await timedOut;
    expect(controller.signal.aborted).toBe(true);
    reply.reject(new Error('late transport rejection'));
    await Promise.resolve();
    expect(jest.getTimerCount()).toBe(0);
});

it('cleans up after normal failures without mislabelling them as cancellation', async () => {
    const controller = new AbortController();
    await expect(runCancellableRequest(async () => { throw new Error('offline'); }, controller)).rejects.toThrow('offline');
    expect(controller.signal.aborted).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
});
