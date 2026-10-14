/**
 * The queued-question footer in the assistant thread shipped with three bare
 * <Text>s. The app's Text has no default colour, so they drew near-black on the
 * dark chat background: the status was unreadable and "Retry" / "Keep as
 * draft" did not look tappable (iOS sim, 2026-09-24). Every Text in the footer
 * must carry an explicit colour — muted for the status, the accent
 * interactive-text colour for the two actions.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { QueuedAskFooter } from '../components/chat/QueuedAskFooter';
import { accent, text } from '../constants/designTokens';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const STATUS = {
    offline: 'Your question is queued until you reconnect.',
    error: 'Could not load your money details.',
    preparing: 'Preparing your question with your latest money details…',
    slow: 'Still loading your money details. Try again in a moment.',
};

type Node = { type: unknown; props: { style?: unknown; children?: unknown } };

function colourOf(node: Node): unknown {
    return (StyleSheet.flatten(node.props.style as TextStyle) as TextStyle | undefined)?.color;
}

function renderFooter(props: Partial<React.ComponentProps<typeof QueuedAskFooter>> = {}) {
    const onRetry = jest.fn();
    const onKeepDraft = jest.fn();
    const utils = render(
        <QueuedAskFooter status="waiting_context" contextError={false} onRetry={onRetry} onKeepDraft={onKeepDraft} {...props} />,
    );
    return { ...utils, onRetry, onKeepDraft };
}

describe('QueuedAskFooter', () => {
    afterEach(() => setActiveTranslationLanguage('en'));

    it.each<[string, Partial<React.ComponentProps<typeof QueuedAskFooter>>, string]>([
        ['offline', { status: 'offline' }, STATUS.offline],
        ['context failed', { status: 'context_error', contextError: true }, STATUS.error],
        ['context slow', { status: 'context_error' }, STATUS.slow],
        ['stuck', { status: 'stuck' }, STATUS.slow],
        ['preparing', {}, STATUS.preparing],
    ])('%s: the status line is drawn in the muted text colour', (_label, props, status) => {
        const { getByText } = renderFooter(props);
        expect(colourOf(getByText(status))).toBe(text.muted);
    });

    it('Retry and Keep as draft are drawn in the accent interactive-text colour', () => {
        const { getByText } = renderFooter({ status: 'context_error', contextError: true });
        expect(colourOf(getByText('Retry'))).toBe(accent.light);
        expect(colourOf(getByText('Keep as draft'))).toBe(accent.light);
    });

    it('no Text in the footer is left without a colour, in any state', () => {
        for (const props of [{ status: 'offline' }, { status: 'context_error', contextError: true }, { status: 'stuck' }, {}] as const) {
            const { getByTestId, unmount } = renderFooter(props);
            const texts = getByTestId('queued-ask-footer').findAll(
                (n: Node) => n.type === 'Text' && typeof n.props.children === 'string',
            );
            expect(texts.length).toBeGreaterThan(0);
            for (const t of texts) expect(colourOf(t)).toEqual(expect.any(String));
            unmount();
        }
    });

    it('offers Retry only for context_error / stuck, and each action fires its handler', () => {
        expect(renderFooter().queryByText('Retry')).toBeNull();
        expect(renderFooter({ status: 'offline' }).queryByText('Retry')).toBeNull();
        expect(renderFooter({ status: 'offline' }).queryByText('Keep as draft')).toBeTruthy();

        const { getByTestId, onRetry, onKeepDraft } = renderFooter({ status: 'context_error', contextError: true });
        fireEvent.press(getByTestId('queued-ask-retry'));
        fireEvent.press(getByTestId('queued-ask-keep-draft'));
        expect(onRetry).toHaveBeenCalledTimes(1);
        expect(onKeepDraft).toHaveBeenCalledTimes(1);
    });

    it('renders nothing while sending or idle', () => {
        expect(renderFooter({ status: 'sending' }).queryByTestId('queued-ask-footer')).toBeNull();
        expect(renderFooter({ status: 'idle' }).queryByTestId('queued-ask-footer')).toBeNull();
    });

    it('announces the status politely and labels the buttons', () => {
        const { getByTestId } = renderFooter({ status: 'context_error', contextError: true });
        expect(getByTestId('queued-ask-status').props.accessibilityLiveRegion).toBe('polite');
        expect(getByTestId('queued-ask-status').props.accessibilityRole).toBe('text');
        expect(getByTestId('queued-ask-retry').props.accessibilityLabel).toBe('Retry');
        expect(getByTestId('queued-ask-keep-draft').props.accessibilityLabel).toBe('Keep as draft');
    });

    it('translates through the global Text translator', () => {
        setActiveTranslationLanguage('de');
        const { getByText } = renderFooter({ status: 'context_error', contextError: true });
        expect(getByText('Deine Finanzdaten konnten nicht geladen werden.')).toBeTruthy();
        expect(getByText('Wiederholen')).toBeTruthy();
        expect(getByText('Als Entwurf behalten')).toBeTruthy();
    });
});

describe('assistant screen', () => {
    const SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');

    it('renders the queued-question footer through QueuedAskFooter', () => {
        expect(SRC).toMatch(/<QueuedAskFooter\s+status=\{askStatus\}/);
    });

    it('has no bare, uncoloured <Text>', () => {
        expect(SRC).not.toContain('<Text>');
    });
});
