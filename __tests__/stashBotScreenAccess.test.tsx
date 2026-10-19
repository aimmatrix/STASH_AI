/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { act, render } from '@testing-library/react-native';

import StashScreen from '../app/stash';
const mockReplace = jest.fn();
jest.mock('expo-haptics', () => ({}));
const mockRouter = { replace: mockReplace };
const mockPet = jest.fn(() => ({ state: null, previous: null, loading: true }));
const mockBot = jest.fn(() => ({ soul: null, record: jest.fn(), tomb: null }));
const mockScene = jest.fn();
let mockPro = { viewerIsPro: false, proStatusLoading: false };
let mockDemo = false;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../lib/stashPet/demoServer', () => ({ get STASH_PET_DEMO() { return mockDemo; } }));
jest.mock('../hooks/useStashPet', () => ({ useStashPet: () => mockPet() }));
jest.mock('../hooks/useStashBot', () => ({ useStashBot: () => mockBot() }));
// His life (hooks/useStashBotLife.ts) is covered by stashBotLife.test.ts; here it only has to be mountable.
jest.mock('../hooks/useStashBotLife', () => ({ useStashBotLife: () => ({ ingest: jest.fn(), onSceneEvent: () => false, contextVersion: () => 0, memory: null, lessChat: false, setLessChat: jest.fn(), setSoul: jest.fn(), reset: jest.fn() }) }));
jest.mock('../components/stashPet/StashScene', () => ({
    canShowStash3D: () => false,
    StashScene: require('react').forwardRef(() => { mockScene(); return null; }),
}));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/ui/Disclosure', () => ({ Disclosure: () => null }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (s: string) => s }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/referral', () => ({ shareStashBotInvite: jest.fn(async () => false) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));


beforeEach(() => {
    jest.clearAllMocks();
    mockDemo = false;
    mockPro = { viewerIsPro: false, proStatusLoading: false };
});

it('redirects a free deep link without mounting the pet, mind or scene', () => {
    const view = render(<StashScreen />);
    expect(view.toJSON()).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(mockPet).not.toHaveBeenCalled();
    expect(mockBot).not.toHaveBeenCalled();
    expect(mockScene).not.toHaveBeenCalled();
});

it('waits without redirecting or mounting, then redirects a resolved free viewer', () => {
    mockPro = { viewerIsPro: true, proStatusLoading: true };
    const view = render(<StashScreen />);
    expect(view.toJSON()).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockPet).not.toHaveBeenCalled();
    expect(mockBot).not.toHaveBeenCalled();
    expect(mockScene).not.toHaveBeenCalled();
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    view.rerender(<StashScreen />);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(mockPet).not.toHaveBeenCalled();
});

it.each([false, true])('mounts the content for Pro or DEV demo (demo=%s)', async (demo) => {
    mockDemo = demo;
    mockPro = { viewerIsPro: !demo, proStatusLoading: demo };
    render(<StashScreen />);
    await act(async () => {});
    expect(mockPet).toHaveBeenCalled();
    expect(mockBot).toHaveBeenCalled();
    expect(mockScene).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
});

it('removes the content and redirects when Pro expires', async () => {
    mockPro.viewerIsPro = true;
    const view = render(<StashScreen />);
    await act(async () => {});
    jest.clearAllMocks();
    mockPro.viewerIsPro = false;
    view.rerender(<StashScreen />);
    expect(view.toJSON()).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(mockPet).not.toHaveBeenCalled();
    expect(mockBot).not.toHaveBeenCalled();
    expect(mockScene).not.toHaveBeenCalled();
});
