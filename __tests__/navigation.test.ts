jest.mock('expo-router', () => ({
    router: {
        canGoBack: jest.fn(),
        back: jest.fn(),
        replace: jest.fn(),
    },
}));

import { router } from 'expo-router';
import { safeGoBack } from '../lib/navigation';

const canGoBack = router.canGoBack as jest.Mock;
const back = router.back as jest.Mock;
const replace = router.replace as jest.Mock;

beforeEach(() => {
    canGoBack.mockReset();
    back.mockReset();
    replace.mockReset();
});

describe('safeGoBack', () => {
    it('calls router.back when navigation history exists', () => {
        canGoBack.mockReturnValue(true);
        safeGoBack('/(tabs)');
        expect(back).toHaveBeenCalledTimes(1);
        expect(replace).not.toHaveBeenCalled();
    });

    it('replaces with the fallback route when there is no history', () => {
        canGoBack.mockReturnValue(false);
        safeGoBack('/(tabs)');
        expect(replace).toHaveBeenCalledWith('/(tabs)');
        expect(back).not.toHaveBeenCalled();
    });

    it('defaults fallback to the tab dashboard route', () => {
        canGoBack.mockReturnValue(false);
        safeGoBack();
        expect(replace).toHaveBeenCalledWith('/(tabs)');
    });
});
