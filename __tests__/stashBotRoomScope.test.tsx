// The room layout and the high-five count belong to one account, not the phone: a second
// account signing in on the same phone must not inherit them. The old phone-wide keys go
// once to the account signed in when the update lands.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { __resetStashBotRoomForTests, primeStashBotRoom, ROOM_KEY, useStashBotRoom } from '../hooks/useStashBotRoom';
import { readScoped, scopedKey } from '../lib/stashBot/scopedStore';

let mockUserId: string | null = 'user-a';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));

beforeEach(async () => {
    await AsyncStorage.clear();
    __resetStashBotRoomForTests();
    mockUserId = 'user-a';
});

describe('readScoped', () => {
    it('hands the old phone-wide value to the first account that reads it, once', async () => {
        await AsyncStorage.setItem('stash_bot_high_fives_v1', '4');
        expect(await readScoped('stash_bot_high_fives_v1', 'user-a')).toBe('4');
        expect(await AsyncStorage.getItem(scopedKey('stash_bot_high_fives_v1', 'user-a'))).toBe('4');
        expect(await AsyncStorage.getItem('stash_bot_high_fives_v1')).toBeNull();
        // Another account on the same phone starts from nothing.
        expect(await readScoped('stash_bot_high_fives_v1', 'user-b')).toBeNull();
        // And the first keeps its own.
        expect(await readScoped('stash_bot_high_fives_v1', 'user-a')).toBe('4');
    });

    it('prefers the account’s own value over the old one', async () => {
        await AsyncStorage.setItem(scopedKey(ROOM_KEY, 'user-a'), 'on');
        await AsyncStorage.setItem(ROOM_KEY, 'off');
        expect(await readScoped(ROOM_KEY, 'user-a')).toBe('on');
        expect(await AsyncStorage.getItem(ROOM_KEY)).toBe('off'); // left for nobody to claim later
    });

    it('lets only one of two reads at the same time claim the old value', async () => {
        await AsyncStorage.setItem(ROOM_KEY, 'on');
        const [a, b] = await Promise.all([readScoped(ROOM_KEY, 'user-a'), readScoped(ROOM_KEY, 'user-b')]);
        expect([a, b]).toEqual(['on', null]);
    });
});

describe('useStashBotRoom', () => {
    it('keeps an existing room user in the room after the update, from the first paint', async () => {
        await AsyncStorage.setItem(ROOM_KEY, 'on'); // set by the build before this one
        await primeStashBotRoom('user-a');
        const { result } = renderHook(() => useStashBotRoom(false));
        expect(result.current).toBe(true); // no classic frame first
        await act(async () => {});
        expect(result.current).toBe(true);
    });

    it('does not give a second account on the phone the first one’s room', async () => {
        await AsyncStorage.setItem(ROOM_KEY, 'on');
        await primeStashBotRoom('user-a');
        mockUserId = 'user-b';
        await primeStashBotRoom('user-b');
        const { result } = renderHook(() => useStashBotRoom(false));
        await act(async () => {});
        expect(result.current).toBe(false);
    });

    it('remembers a new bot’s room for its own account only', async () => {
        const { result, rerender } = renderHook(({ created }: { created: boolean }) => useStashBotRoom(created), { initialProps: { created: false } });
        await act(async () => {});
        expect(result.current).toBe(false);
        rerender({ created: true });
        await act(async () => {});
        expect(result.current).toBe(true);
        expect(await AsyncStorage.getItem(scopedKey(ROOM_KEY, 'user-a'))).toBe('on');
        expect(await AsyncStorage.getItem(ROOM_KEY)).toBeNull();

        __resetStashBotRoomForTests();
        mockUserId = 'user-b';
        const other = renderHook(() => useStashBotRoom(false));
        await act(async () => {});
        expect(other.result.current).toBe(false);
    });

    it('still finds the room when the screen opens before priming (a deep link)', async () => {
        await AsyncStorage.setItem(scopedKey(ROOM_KEY, 'user-a'), 'on');
        const { result } = renderHook(() => useStashBotRoom(false));
        await act(async () => {});
        expect(result.current).toBe(true);
    });
});
