import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { fetchHalalPreference, updateHalalPreference, maybeOfferHalalPreference, halalPromptSeenKey } from '../lib/halalPreference';

const mockRead = jest.fn();
const mockWrite = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: {
    from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: () => mockRead() }) }),
        update: (data: unknown) => ({ eq: () => ({ select: () => ({ maybeSingle: () => mockWrite(data) }) }) }),
    }),
} }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));
let userId = '';
let count = 0;
beforeEach(() => {
    userId = `halal-user-${++count}`;
    mockRead.mockReset().mockResolvedValue({ data: { dietary_halal: false }, error: null });
    mockWrite.mockReset().mockImplementation(async data => ({ data, error: null }));
    (AsyncStorage.getItem as jest.Mock).mockReset().mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockReset().mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockReset().mockResolvedValue(undefined);
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('keeps a confirmed enabled value after a failed read', async () => {
    mockRead.mockResolvedValueOnce({ data: { dietary_halal: true }, error: null });
    expect(await fetchHalalPreference(userId)).toBe(true);
    mockRead.mockRejectedValue(new Error('offline'));
    expect(await fetchHalalPreference(userId)).toBe(true);
    expect(await fetchHalalPreference('another-account')).toBeNull();
});
it('keeps unknown distinct from off', async () => {
    mockRead.mockResolvedValue({ data: null, error: new Error('offline') });
    expect(await fetchHalalPreference(userId)).toBeNull();
});
it('ignores a stale read completing after the user changed their preference', async () => {
    let resolveRead!: (value: unknown) => void;
    mockRead.mockReturnValueOnce(new Promise(resolve => { resolveRead = resolve; }));
    const reading = fetchHalalPreference(userId);
    await Promise.resolve();
    expect(await updateHalalPreference(userId, true, 'settings')).toBe(true);
    resolveRead({ data: { dietary_halal: false }, error: null });
    expect(await reading).toBe(true);
});
it('does not report a save as successful if no profile row was updated', async () => {
    mockWrite.mockResolvedValue({ data: null, error: null });
    expect(await updateHalalPreference(userId, true, 'settings')).toBe(false);
});
it('serializes competing saves so the last toggle wins', async () => {
    let finishFirst!: (value: unknown) => void;
    mockWrite.mockReturnValueOnce(new Promise(resolve => { finishFirst = resolve; }));
    const first = updateHalalPreference(userId, true, 'popup');
    const second = updateHalalPreference(userId, false, 'settings');
    await Promise.resolve();
    expect(mockWrite).toHaveBeenCalledTimes(1);
    finishFirst({ data: { dietary_halal: true }, error: null });
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(mockWrite.mock.calls.map(([data]) => data.dietary_halal)).toEqual([true, false]);
    mockRead.mockRejectedValue(new Error('offline'));
    expect(await fetchHalalPreference(userId)).toBe(false);
});
it('does not ask an already opted-in user again', async () => {
    mockRead.mockResolvedValue({ data: { dietary_halal: true }, error: null });
    const changed = jest.fn();
    await maybeOfferHalalPreference(userId, changed);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledWith(true);
});
it('does not show duplicate offers for concurrent pin taps', async () => {
    await Promise.all([maybeOfferHalalPreference(userId), maybeOfferHalalPreference(userId)]);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(halalPromptSeenKey(userId), 'true');
});
it('constrains immediately on opt-in and restores/re-arms the offer if saving fails', async () => {
    const changed = jest.fn();
    let finishSave!: (value: unknown) => void;
    mockWrite.mockReturnValueOnce(new Promise(resolve => { finishSave = resolve; }));
    await maybeOfferHalalPreference(userId, changed);
    const button = (Alert.alert as jest.Mock).mock.calls[0][2][1];
    button.onPress();
    expect(changed).toHaveBeenLastCalledWith(true);
    await Promise.resolve();
    finishSave({ data: null, error: new Error('offline') });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(changed).toHaveBeenLastCalledWith(false);
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(halalPromptSeenKey(userId));
});

it('waits for an in-flight opt-in even when an older profile read rejects', async () => {
    expect(await fetchHalalPreference(userId)).toBe(false);
    let rejectRead!: (error: Error) => void;
    let finishSave!: (value: unknown) => void;
    mockRead.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectRead = reject; }));
    const reading = fetchHalalPreference(userId);
    await Promise.resolve();
    mockWrite.mockReturnValueOnce(new Promise(resolve => { finishSave = resolve; }));
    const saving = updateHalalPreference(userId, true, 'popup');
    rejectRead(new Error('offline'));
    await Promise.resolve();
    finishSave({ data: { dietary_halal: true }, error: null });
    expect(await saving).toBe(true);
    expect(await reading).toBe(true);
});
