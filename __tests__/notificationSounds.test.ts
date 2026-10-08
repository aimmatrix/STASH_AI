/**
 * Custom reminder sounds (lib/notificationSounds.ts): only binaries that
 * bundle the .wav files (2.3.3+) may name them, and Android must route
 * through a channel that carries the sound.
 */
const mockSetChannel = jest.fn().mockResolvedValue(null);
let mockVersion: string | null = '2.3.3';
let mockOS = 'ios';

jest.mock('expo-notifications', () => ({
    setNotificationChannelAsync: (...args: unknown[]) => mockSetChannel(...args),
    AndroidImportance: { DEFAULT: 3 },
}));
jest.mock('expo-application', () => ({
    get nativeApplicationVersion() { return mockVersion; },
}));
jest.mock('react-native', () => ({
    Platform: { get OS() { return mockOS; } },
}));

function load(): typeof import('../lib/notificationSounds') {
    let mod!: typeof import('../lib/notificationSounds');
    jest.isolateModules(() => { mod = require('../lib/notificationSounds'); });
    return mod;
}

beforeEach(() => {
    mockSetChannel.mockClear();
    mockVersion = '2.3.3';
    mockOS = 'ios';
});

describe('customSoundsAvailable', () => {
    it('is on from 2.3.3 and off before it or when the version is unknown', () => {
        const { customSoundsAvailable } = load();
        expect(customSoundsAvailable('2.3.3')).toBe(true);
        expect(customSoundsAvailable('2.4.0')).toBe(true);
        expect(customSoundsAvailable('2.3.2')).toBe(false);
        expect(customSoundsAvailable('2.2.10')).toBe(false);
        expect(customSoundsAvailable('3')).toBe(true);
        expect(customSoundsAvailable('garbage')).toBe(false);
        expect(customSoundsAvailable(null)).toBe(false);
    });
});

describe('reminderSound', () => {
    it('names the bundled file on iOS 2.3.3+, with no channel', async () => {
        const { reminderSound } = load();
        await expect(reminderSound('logExpense')).resolves.toEqual({ sound: 'stash_log_expense.wav' });
        await expect(reminderSound('subscriptionDue')).resolves.toEqual({ sound: 'stash_subscription_due.wav' });
        expect(mockSetChannel).not.toHaveBeenCalled();
    });

    it('keeps the system sound on an older binary (an OTA onto 2.3.2)', async () => {
        mockVersion = '2.3.2';
        mockOS = 'android';
        const { reminderSound } = load();
        await expect(reminderSound('logExpense')).resolves.toEqual({ sound: 'default' });
        expect(mockSetChannel).not.toHaveBeenCalled();
    });

    it('creates one sounding channel per reminder kind on Android, once', async () => {
        mockOS = 'android';
        const { reminderSound } = load();
        const a = await reminderSound('logExpense');
        const b = await reminderSound('subscriptionDue');
        expect(a).toEqual({ sound: 'stash_log_expense.wav', channelId: 'stash-log-expense-v1' });
        expect(b).toEqual({ sound: 'stash_subscription_due.wav', channelId: 'stash-subscription-due-v1' });
        expect(mockSetChannel).toHaveBeenCalledTimes(2);
        expect(mockSetChannel).toHaveBeenCalledWith('stash-log-expense-v1', expect.objectContaining({ sound: 'stash_log_expense.wav' }));
        expect(mockSetChannel).toHaveBeenCalledWith('stash-subscription-due-v1', expect.objectContaining({ sound: 'stash_subscription_due.wav' }));
    });

    it('falls back to the system sound when Android refuses the channel', async () => {
        mockOS = 'android';
        mockSetChannel.mockRejectedValueOnce(new Error('nope'));
        const { reminderSound } = load();
        await expect(reminderSound('logExpense')).resolves.toEqual({ sound: 'default' });
    });
});

describe('scheduledSoundMatches', () => {
    it('compares system vs custom only, since the OS never reports the file name', () => {
        const { scheduledSoundMatches } = load();
        expect(scheduledSoundMatches('custom', 'stash_log_expense.wav')).toBe(true);
        expect(scheduledSoundMatches('unknown', 'stash_log_expense.wav')).toBe(true);
        expect(scheduledSoundMatches('default', 'stash_log_expense.wav')).toBe(false);
        expect(scheduledSoundMatches('default', 'default')).toBe(true);
        expect(scheduledSoundMatches('custom', 'default')).toBe(false);
        expect(scheduledSoundMatches(null, 'stash_log_expense.wav')).toBe(true);
        expect(scheduledSoundMatches(undefined, 'default')).toBe(true);
    });
});
