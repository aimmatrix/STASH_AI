// components/onboarding/plan/ui/useKeyboardUp.ts
//
// Whether the on-screen keyboard is up (iOS: from the moment it starts to show).
// The vNext footer drops its home-indicator inset while it is; the name and
// username steps hide Stash Bot while it is, so the field and the line under
// it stay above the buttons (sim check, 27 Oct 2026).

import React from 'react';
import { Keyboard, Platform } from 'react-native';

export function useKeyboardUp(): boolean {
    const [up, setUp] = React.useState(() => Keyboard.isVisible());
    React.useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
        return () => { show.remove(); hide.remove(); };
    }, []);
    return up;
}
