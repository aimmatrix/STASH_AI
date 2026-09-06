import { withDeadline } from '../lib/withDeadline';

afterEach(() => jest.useRealTimers());

it('releases a caller when a transport never settles and safely ignores late completion', async () => {
    jest.useFakeTimers();
    let resolve!: (value: string) => void;
    const source = new Promise<string>(done => { resolve = done; });
    const result = withDeadline(source, 100);
    const assertion = expect(result).rejects.toThrow('timed out');
    await jest.advanceTimersByTimeAsync(100);
    await assertion;
    resolve('late');
    expect(await withDeadline(Promise.resolve('retry'), 100)).toBe('retry');
    expect(jest.getTimerCount()).toBe(0);
});

it('preserves failures and removes its deadline after completion', async () => {
    jest.useFakeTimers();
    await expect(withDeadline(Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    expect(jest.getTimerCount()).toBe(0);
});
