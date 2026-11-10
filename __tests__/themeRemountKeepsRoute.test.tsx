/**
 * app/_layout.tsx rebuilds the navigator on a theme change with
 * `<Fragment key={appTheme}>{stack}</Fragment>`. The user tapped the theme on
 * /profile/colour-theme, so they must still be there afterwards, with Back
 * still going where it went before.
 *
 * expo-router's <Stack> is a React Navigation navigator (useNavigationBuilder)
 * under one container, and the container owns the state. The new navigator
 * reads that state while rendering; on commit the old one's unmount cleanup
 * clears it, then the new one's mount effect writes it straight back (the
 * container is no longer on its first render). This pins that behaviour with
 * the same navigator machinery, so a React Navigation upgrade that changes it
 * fails here rather than on a device.
 */
import React, { Fragment, useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import {
    BaseNavigationContainer,
    StackRouter,
    createNavigationContainerRef,
    createNavigatorFactory,
    useNavigationBuilder,
    type NavigationState,
    type ParamListBase,
    type StackRouterOptions,
} from '@react-navigation/core';

let theme = 'stash';
const listeners = new Set<() => void>();
const setTheme = (next: string) => { theme = next; listeners.forEach((cb) => cb()); };
const useTheme = () => useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => theme,
);

/** A bare stack: draws the focused screen, like a native stack's top card. */
function BareStack(props: { children: React.ReactNode; initialRouteName?: string }) {
    const { state, descriptors, NavigationContent } = useNavigationBuilder<
        NavigationState, StackRouterOptions, Record<string, never>, object, Record<string, never>
    >(StackRouter, props);
    const top = state.routes[state.index];
    return <NavigationContent>{descriptors[top.key].render()}</NavigationContent>;
}
const Stack = createNavigatorFactory(BareStack)();

const mounts: string[] = [];
function Screen({ name }: { name: string }) {
    React.useEffect(() => { mounts.push(name); }, [name]);
    return <Text>{name}</Text>;
}
const Home = () => <Screen name="home" />;
const ColourTheme = () => <Screen name="colour theme" />;

function Layout() {
    const appTheme = useTheme();
    return (
        <Fragment key={appTheme}>
            <Stack.Navigator initialRouteName="home">
                <Stack.Screen name="home" component={Home} />
                <Stack.Screen name="profile/colour-theme" component={ColourTheme} />
            </Stack.Navigator>
        </Fragment>
    );
}

test('a theme change rebuilds the stack but keeps the user on the colour theme screen', async () => {
    const nav = createNavigationContainerRef<ParamListBase>();
    render(<BaseNavigationContainer ref={nav}><Layout /></BaseNavigationContainer>);
    await act(async () => { nav.navigate('profile/colour-theme'); });
    expect(nav.getCurrentRoute()?.name).toBe('profile/colour-theme');
    mounts.length = 0;

    await act(async () => { setTheme('white'); });

    // The screen really was rebuilt (that is what re-applies the colours)...
    expect(mounts).toEqual(['colour theme']);
    // ...and the route and the history behind it survived.
    expect(nav.getCurrentRoute()?.name).toBe('profile/colour-theme');
    expect(screen.getByText('colour theme')).toBeTruthy();
    expect(nav.getRootState().routes.map((r) => r.name)).toEqual(['home', 'profile/colour-theme']);
    expect(nav.canGoBack()).toBe(true);
    await act(async () => { nav.goBack(); });
    expect(nav.getCurrentRoute()?.name).toBe('home');
});
