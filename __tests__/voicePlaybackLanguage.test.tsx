import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { VoicePlaybackButton } from '../components/VoicePlaybackButton';
import { isProUser } from '../lib/subscription';
import { playVoiceTts } from '../lib/voice/tts';
let mockRevision = 1;
jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'nl', accountId: 'synthetic', revision: mockRevision }),
    assertLanguageRequestCurrent: (request: { revision: number }) => {
        if (request.revision !== mockRevision) { const error = new Error('superseded'); error.name = 'AbortError'; throw error; }
    },
}));
jest.mock('../lib/subscription', () => ({ isProUser: jest.fn() }));
jest.mock('../lib/voice/tts', () => ({ playVoiceTts: jest.fn(async () => {}), stopVoicePlayback: jest.fn(async () => {}), subscribeVoicePlaybackEnd: () => () => {} }));
jest.mock('../lib/analytics', () => ({ Analytics: {} }));
jest.mock('lucide-react-native', () => ({ Volume2: () => null, Square: () => null }));
beforeEach(() => { mockRevision = 1; jest.clearAllMocks(); });
it('does not send an old message to speech after the entitlement await crosses a session change', async () => {
    let finish!: (value: boolean) => void;
    (isProUser as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const onError = jest.fn();
    const ui = render(<VoicePlaybackButton messageText="synthetic old reply" onError={onError} />);
    fireEvent.press(ui.getByLabelText('Play read-aloud'));
    await act(async () => { await Promise.resolve(); });
    mockRevision++;
    await act(async () => { finish(true); });
    expect(playVoiceTts).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
});
it('passes the persisted one-turn speech language without changing app language', async () => {
    (isProUser as jest.Mock).mockResolvedValueOnce(true);
    const ui = render(<VoicePlaybackButton messageText="Synthetic English reply" language="en" />);
    await act(async () => { fireEvent.press(ui.getByLabelText('Play read-aloud')); });
    expect(playVoiceTts).toHaveBeenCalledWith('Synthetic English reply', { language: 'en' });
    expect(mockRevision).toBe(1);
});
