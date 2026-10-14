/**
 * __tests__/proGateOverrides.test.tsx
 *
 * ProGate's optional `title`, `description` and `note` props (already-translated
 * strings a caller knows and the catalog does not). Absent, the catalog copy
 * is unchanged.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: false, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: jest.fn() } }));
jest.mock('../components/ProUpsellPanel', () => {
    const { Text, View } = jest.requireActual('react-native');
    return {
        ProUpsellPanel: (p: { title: string; body: string }) => (
            <View><Text testID="panel-title">{p.title}</Text><Text testID="panel-body">{p.body}</Text></View>
        ),
    };
});

import { ProGate } from '../components/ProGate';

describe('ProGate overrides', () => {
    it('without overrides: the catalog copy, and no note', () => {
        render(<ProGate featureKey="scanReceipts" isPro={false} />);
        expect(screen.getByTestId('panel-title').props.children).toBe('Screenshot Scan');
        expect(screen.getByTestId('panel-body').props.children).toMatch(/^Upload screenshots of your bank app/);
        expect(screen.queryByTestId('pro-gate-note')).toBeNull();
    });

    it('title, description and note replace the catalog copy', () => {
        render(
            <ProGate featureKey="scanReceipts" isPro={false} title="Custom title" description="Custom body" note="Quiet line">
                <></>
            </ProGate>,
        );
        expect(screen.getByTestId('panel-title').props.children).toBe('Custom title');
        expect(screen.getByTestId('panel-body').props.children).toBe('Custom body');
        expect(screen.getByTestId('pro-gate-note').props.children).toBe('Quiet line');
    });

    it('a Pro viewer sees the children, not the overrides', () => {
        render(<ProGate featureKey="scanReceipts" isPro title="Custom title"><></></ProGate>);
        expect(screen.queryByTestId('panel-title')).toBeNull();
    });
});
