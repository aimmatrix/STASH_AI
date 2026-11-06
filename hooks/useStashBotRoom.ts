// Who sees the Stash Bot room layout. Existing users keep the screen they know: the room
// goes to bots first opened on this build, and to everyone once the flag is turned on.
// Remembered on the device, so a new bot stays in the room after its first visit.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { FEATURE_FLAGS } from '../constants/featureFlags';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';

const ROOM_KEY = 'stash_bot_room_v1';

export function useStashBotRoom(created: boolean | undefined): boolean {
    const [remembered, setRemembered] = useState(false);
    useEffect(() => {
        AsyncStorage.getItem(ROOM_KEY).then((v) => { if (v === 'on') setRemembered(true); }).catch(() => {});
    }, []);
    useEffect(() => {
        if (!created) return;
        setRemembered(true);
        AsyncStorage.setItem(ROOM_KEY, 'on').catch(() => {});
    }, [created]);
    return FEATURE_FLAGS.stashBotRoomForEveryone || STASH_PET_DEMO || remembered;
}
