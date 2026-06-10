// app/simulator.tsx — Time Travel Simulator as a real stack route.
//
// This used to live at app/(tabs)/simulator.tsx as a hidden tab, but pushing
// a tab route is a tab SWITCH, not a stack push — so the back button fell
// through to the dashboard tab, and the tab bar threw off the screen's
// KeyboardAvoidingView (keyboard covered the input). As a root stack screen,
// back() returns to the Chat hub that pushed it and the keyboard math is
// plain.

import React from 'react';
import { SimulationScreen } from '../components/SimulationScreen';

export default function SimulatorScreen() {
    return <SimulationScreen />;
}
