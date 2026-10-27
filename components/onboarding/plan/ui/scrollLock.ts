// components/onboarding/plan/ui/scrollLock.ts
//
// Lets something inside a step's scroll view hold it still while a finger is on it. The
// Stash Bot stage uses it: on iOS the page's scroll view otherwise takes a drag that drifts
// up or down and cancels it, so spinning the bot catches and stops part-way.

import React from 'react';

export const ScrollLockContext = React.createContext<(locked: boolean) => void>(() => {});
