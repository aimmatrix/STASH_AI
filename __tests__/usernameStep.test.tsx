/**
 * __tests__/usernameStep.test.tsx
 *
 * The optional onboarding username step (components/onboarding/UsernameStep.tsx):
 * only a new account without a username is asked; the field starts empty; the
 * availability hint ignores stale answers; the typed text survives every
 * response; Save is single-flight and always clears its busy state; "Not now"
 * never calls the RPC; success refreshes the profile before finishing.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockAuth: { username: string | null; user: { id: string; email: string } | null; refreshProfile: jest.Mock } = {
    username: null,
    user: { id: 'u1', email: 'private.person@example.com' },
    refreshProfile: jest.fn(),
};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/analytics', () => ({ Analytics: { onboardingStepCompleted: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('../lib/username', () => ({
    ...jest.requireActual('../lib/username'),
    checkUsernameAvailable: jest.fn(),
    setUsername: jest.fn(),
}));

import { UsernameStep } from '../components/onboarding/UsernameStep';
import { __clearAvailabilityCacheForTests, checkUsernameAvailable, setUsername } from '../lib/username';

const check = checkUsernameAvailable as jest.Mock;
const save = setUsername as jest.Mock;

function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

const flush = async (ms = 0) => { await act(async () => { jest.advanceTimersByTime(ms); }); };

function setup(planSaved = true) {
    const onFinish = jest.fn();
    const ui = render(<UsernameStep planSaved={planSaved} onFinish={onFinish} />);
    return { ui, onFinish };
}

async function type(ui: ReturnType<typeof render>, text: string) {
    fireEvent.changeText(ui.getByLabelText('Username'), text);
    await flush(450);
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    __clearAvailabilityCacheForTests();
    mockAuth.username = null;
    mockAuth.user = { id: 'u1', email: 'private.person@example.com' };
    mockAuth.refreshProfile = jest.fn(async () => undefined);
    check.mockResolvedValue({ available: true });
});
afterEach(() => jest.useRealTimers());

describe('who is asked', () => {
    it('finishes at once for an account that was already onboarded', () => {
        const { ui, onFinish } = setup(false);
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(ui.queryByText('Pick a username')).toBeNull();
    });

    it('finishes at once for a user who already has a username', () => {
        mockAuth.username = 'alex';
        const { ui, onFinish } = setup(true);
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(ui.queryByText('Pick a username')).toBeNull();
    });

    it('shows for a new account with no username, with an empty field', () => {
        const { ui, onFinish } = setup(true);
        expect(onFinish).not.toHaveBeenCalled();
        expect(ui.getByText('Pick a username')).toBeTruthy();
        expect(ui.getByText('Friends find and add you with it. Everyone can see it.')).toBeTruthy();
        expect(ui.getByLabelText('Username').props.value).toBe('');
        const input = ui.getByLabelText('Username');
        expect(input.props.autoCapitalize).toBe('none');
        expect(input.props.autoCorrect).toBe(false);
        expect(input.props.textContentType).toBe('username');
    });
});

describe('Not now', () => {
    it('finishes without any RPC, even while a check is pending', async () => {
        const pending = deferred<{ available: true }>();
        check.mockReturnValue(pending.promise);
        const { ui, onFinish } = setup();
        await type(ui, 'alex_99');
        expect(check).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByLabelText('Not now'));
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(save).not.toHaveBeenCalled();
    });
});

describe('availability', () => {
    it('ignores a stale response that resolves after a newer one', async () => {
        const first = deferred<{ available: false; reason: 'taken' }>();
        const second = deferred<{ available: true }>();
        check.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { ui } = setup();
        await type(ui, 'sam_one');
        await type(ui, 'sam_two');
        expect(check).toHaveBeenCalledTimes(2);
        await act(async () => { second.resolve({ available: true }); });
        expect(ui.getByText('That one’s free.')).toBeTruthy();
        await act(async () => { first.resolve({ available: false, reason: 'taken' }); });
        expect(ui.queryByText('That one’s taken. Try another.')).toBeNull();
        expect(ui.getByText('That one’s free.')).toBeTruthy();
        expect(ui.getByLabelText('Username').props.value).toBe('sam_two');
    });

    it('debounces: one check for fast typing', async () => {
        const { ui } = setup();
        fireEvent.changeText(ui.getByLabelText('Username'), 'abc');
        await flush(100);
        fireEvent.changeText(ui.getByLabelText('Username'), 'abcd');
        await flush(100);
        expect(check).not.toHaveBeenCalled();
        await flush(450);
        expect(check).toHaveBeenCalledTimes(1);
        expect(check).toHaveBeenCalledWith('abcd');
    });

    it('keeps the text and Save enabled when the check cannot run', async () => {
        check.mockResolvedValue({ available: false, reason: 'network_error' });
        save.mockResolvedValue({ ok: true });
        const { ui, onFinish } = setup();
        await type(ui, 'offline_ok');
        expect(ui.getByText('Can’t check right now. You can still save, or add one later.')).toBeTruthy();
        expect(ui.getByLabelText('Username').props.value).toBe('offline_ok');
        const button = ui.getByLabelText('Save username');
        expect(button.props.accessibilityState?.disabled).toBeFalsy();
        await act(async () => { fireEvent.press(button); });
        expect(save).toHaveBeenCalledWith('offline_ok');
        expect(onFinish).toHaveBeenCalledTimes(1);
    });

    it('offers suggestions built from what was typed when it is taken', async () => {
        check.mockResolvedValue({ available: false, reason: 'taken' });
        const { ui } = setup();
        await type(ui, 'maya');
        expect(ui.getByText('That one’s taken. Try another.')).toBeTruthy();
        expect(ui.getByText('Try one of these')).toBeTruthy();
        expect(ui.getAllByText(/^@maya_/).length).toBeGreaterThan(0);
    });
});

describe('Save', () => {
    it('on taken: shows the message and keeps the text', async () => {
        save.mockResolvedValue({ ok: false, code: 'taken' });
        const { ui, onFinish } = setup();
        await type(ui, 'racey_name');
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(ui.getByText('That one’s taken. Try another.')).toBeTruthy();
        expect(ui.getByLabelText('Username').props.value).toBe('racey_name');
        expect(onFinish).not.toHaveBeenCalled();
        // Not now is still there.
        expect(ui.getByLabelText('Not now')).toBeTruthy();
    });

    it('a double tap makes one setUsername call', async () => {
        const pending = deferred<{ ok: true }>();
        save.mockReturnValue(pending.promise);
        const { ui, onFinish } = setup();
        await type(ui, 'double_tap');
        const button = ui.getByLabelText('Save username');
        fireEvent.press(button);
        fireEvent.press(button);
        expect(save).toHaveBeenCalledTimes(1);
        // Not now is hidden while the save is in flight.
        expect(ui.queryByLabelText('Not now')).toBeNull();
        await act(async () => { pending.resolve({ ok: true }); });
        expect(onFinish).toHaveBeenCalledTimes(1);
    });

    it('clears busy after a thrown RPC and keeps the text', async () => {
        save.mockRejectedValueOnce(new Error('boom'));
        const { ui, onFinish } = setup();
        await type(ui, 'throws_once');
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(ui.getByText('Couldn’t save. Check your connection and try again.')).toBeTruthy();
        expect(ui.getByLabelText('Username').props.value).toBe('throws_once');
        expect(ui.getByLabelText('Not now')).toBeTruthy();
        expect(onFinish).not.toHaveBeenCalled();
        // Busy resolved: a retry goes through.
        save.mockResolvedValueOnce({ ok: true });
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(save).toHaveBeenCalledTimes(2);
        expect(onFinish).toHaveBeenCalledTimes(1);
    });

    it('maps network_error and unauthenticated to the connection message', async () => {
        save.mockResolvedValue({ ok: false, code: 'unauthenticated' });
        const { ui } = setup();
        await type(ui, 'no_session');
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(ui.getByText('Couldn’t save. Check your connection and try again.')).toBeTruthy();
    });

    it('on success refreshes the profile, then finishes', async () => {
        const order: string[] = [];
        save.mockResolvedValue({ ok: true });
        mockAuth.refreshProfile = jest.fn(async () => { order.push('refresh'); });
        const { ui, onFinish } = setup();
        onFinish.mockImplementation(() => order.push('finish'));
        await type(ui, 'fresh_start');
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(order).toEqual(['refresh', 'finish']);
    });

    it('does not call the RPC for an invalid or reserved name', async () => {
        const { ui } = setup();
        await type(ui, 'admin');
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(ui.getByText('That name is reserved. Try another.')).toBeTruthy();
        await type(ui, 'bad name!');
        expect(ui.getByText('Use 3–20 letters, numbers, underscores or full stops.')).toBeTruthy();
        await act(async () => { fireEvent.press(ui.getByLabelText('Save username')); });
        expect(save).not.toHaveBeenCalled();
    });
});

describe('onboarding route', () => {
    const route = readFileSync(join(__dirname, '../app/(auth)/onboarding.tsx'), 'utf8');

    it('runs plan -> username -> offer -> bank -> remind', () => {
        expect(route).toMatch(/'plan' \| 'name' \| 'username' \| 'offer' \| 'bank' \| 'remind'/);
        expect(route).toMatch(/setPlanSaved\(saved\);/);
        expect(route).toMatch(/setStep\('username'\);\n\s+if \(saved && user\?\.id/);
        expect(route).toMatch(/<UsernameStep planSaved=\{planSaved\} onFinish=\{\(\) => \{ if \(homeAfterUsername\) handleComplete\(\); else setStep\('offer'\); \}\}/);
        expect(route).toMatch(/setStep\('bank'\)/);
        expect(route).toMatch(/setStep\('remind'\)/);
        expect(route.indexOf('<UsernameStep')).toBeLessThan(route.indexOf('<OfferStep'));
        expect(route.indexOf('<OfferStep')).toBeLessThan(route.indexOf('<BankLinkStep'));
        expect(route.indexOf('<BankLinkStep')).toBeLessThan(route.indexOf('<ReminderStep'));
    });

    // vNext ('home'): a new account is asked its name, then a username, then lands on Home
    // with no offer, bank or reminder step (owner's sim check, 27 Oct 2026).
    it('runs vNext plan -> name -> username -> Home', () => {
        const home = route.slice(route.indexOf("if (next === 'home')"), route.indexOf("setStep('username');\n"));
        expect(home).toMatch(/if \(!saved\) \{ handleComplete\(\); return; \}/);
        expect(home).toMatch(/setHomeAfterUsername\(true\);\s+setStep\('name'\);/);
        expect(route).toMatch(/<NameStep planSaved=\{planSaved\} onFinish=\{\(name\) => \{ setPersonName\(name\); setStep\('username'\); \}\}/);
        expect(route.indexOf('<NameStep')).toBeLessThan(route.indexOf('<UsernameStep'));
    });

    it('leaves the legacy gate untouched', () => {
        expect(route).not.toMatch(/UsernameGate/);
    });
});

describe('Personal details copy', () => {
    const src = readFileSync(join(__dirname, '../app/personal-details.tsx'), 'utf8');
    it('says what each row is for', () => {
        expect(src).toMatch(/What we call you/);
        expect(src).toMatch(/Shown to friends/);
        expect(src).toMatch(/How friends find you/);
    });
});
