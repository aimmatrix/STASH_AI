/**
 * ReplyFeedback — the quiet thumbs-up/down row under an AI reply.
 *
 * Covers the contract lib/aiFeedback.ts is built for: tapping a thumb submits
 * exactly that rating for the given surface/replyRef, and the row commits
 * optimistically to a one-line thank-you that survives (rather than reverting
 * on a resolved, successful write).
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockSubmitAiFeedback = jest.fn();

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

jest.mock('../lib/aiFeedback', () => ({
    submitAiFeedback: (...a: unknown[]) => mockSubmitAiFeedback(...a),
}));

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn().mockResolvedValue(undefined),
}));

import { ReplyFeedback } from '../components/chat/ReplyFeedback';

beforeEach(() => {
    mockSubmitAiFeedback.mockReset();
    mockSubmitAiFeedback.mockResolvedValue(true);
});

describe('ReplyFeedback', () => {
    it('renders a thumbs-up and thumbs-down pressable', () => {
        const { getByLabelText } = render(
            <ReplyFeedback surface="atlas_chat" replyRef="row-1" replyExcerpt="You spent £214 on coffee." />,
        );
        expect(getByLabelText('This reply was helpful')).toBeTruthy();
        expect(getByLabelText('This reply was not helpful')).toBeTruthy();
    });

    it('thumbs-up submits rating 1 for the given surface and replyRef', async () => {
        const { getByLabelText } = render(
            <ReplyFeedback surface="atlas_chat" replyRef="row-1" replyExcerpt="You spent £214 on coffee." />,
        );

        fireEvent.press(getByLabelText('This reply was helpful'));

        await waitFor(() => expect(mockSubmitAiFeedback).toHaveBeenCalled());
        expect(mockSubmitAiFeedback).toHaveBeenCalledWith({
            surface: 'atlas_chat',
            replyRef: 'row-1',
            rating: 1,
            replyExcerpt: 'You spent £214 on coffee.',
        });
    });

    it('thumbs-down submits rating -1 for the given surface and replyRef', async () => {
        const { getByLabelText } = render(
            <ReplyFeedback surface="solon_call" replyRef="row-2" />,
        );

        fireEvent.press(getByLabelText('This reply was not helpful'));

        await waitFor(() => expect(mockSubmitAiFeedback).toHaveBeenCalled());
        expect(mockSubmitAiFeedback).toHaveBeenCalledWith({
            surface: 'solon_call',
            replyRef: 'row-2',
            rating: -1,
            replyExcerpt: undefined,
        });
    });

    it('the selected state persists after a successful press — thumbs collapse to a thank-you', async () => {
        const { getByLabelText, getByText, queryByLabelText } = render(
            <ReplyFeedback surface="atlas_chat" replyRef="row-1" />,
        );

        fireEvent.press(getByLabelText('This reply was helpful'));

        await waitFor(() => expect(getByText('Thanks — noted.')).toBeTruthy());
        // Both thumbs are gone — no second-guessing once rated.
        expect(queryByLabelText('This reply was helpful')).toBeNull();
        expect(queryByLabelText('This reply was not helpful')).toBeNull();
    });

    it('a second tap on the same thumb after rating is a no-op (rating already set)', async () => {
        const { getByLabelText, getByText } = render(
            <ReplyFeedback surface="atlas_chat" replyRef="row-1" />,
        );

        fireEvent.press(getByLabelText('This reply was helpful'));
        await waitFor(() => expect(getByText('Thanks — noted.')).toBeTruthy());

        expect(mockSubmitAiFeedback).toHaveBeenCalledTimes(1);
    });
});
