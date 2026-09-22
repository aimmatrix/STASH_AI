import { authorizeVoiceExpenseLaunch, consumeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';

it('only consumes a matching, one-use account-bound microphone grant', () => {
    authorizeVoiceExpenseLaunch('a', 'one');
    expect(consumeVoiceExpenseLaunch('a', 'two')).toBe(false);
    expect(consumeVoiceExpenseLaunch('a', 'one')).toBe(false);
    authorizeVoiceExpenseLaunch('b', 'one');
    expect(consumeVoiceExpenseLaunch('b', 'one')).toBe(true);
    expect(consumeVoiceExpenseLaunch('b', 'one')).toBe(false);
});

it('expires abandoned handoffs', () => {
    jest.useFakeTimers();
    authorizeVoiceExpenseLaunch('a', 'one');
    jest.advanceTimersByTime(10_001);
    expect(consumeVoiceExpenseLaunch('a', 'one')).toBe(false);
    jest.useRealTimers();
});
