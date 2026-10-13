import { render } from '@testing-library/react-native';
import React from 'react';

import { ShareCardSolon } from '../components/share/ShareCardSolon';
import { hasCharacterArt } from '../components/solonAvatar/art';
import { SOLON_CHARACTER_META, SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';

jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('../lib/storyShare', () => ({
    isInstagramStoriesAvailable: jest.fn(async () => false),
    isSnapchatAvailable: jest.fn(async () => false),
    shareToInstagramStory: jest.fn(async () => false),
    shareToSnapchat: jest.fn(async () => false),
}));

describe('ShareCardSolon character', () => {
    it.each(SOLON_CHARACTER_ORDER.filter(hasCharacterArt))('shows the drawn %s, not an emoji', (character) => {
        const { queryByTestId, queryByText } = render(
            <ShareCardSolon text="You can afford this." character={character} verdict="go" />,
        );
        // Decorative (hidden from screen readers), so the query must include hidden nodes.
        expect(queryByTestId(`solon-avatar-${character}-idle`, { includeHiddenElements: true })).toBeTruthy();
        expect(queryByText(SOLON_CHARACTER_META[character].emoji)).toBeNull();
    });

    it.each(SOLON_CHARACTER_ORDER.filter(c => !hasCharacterArt(c)))('keeps the emoji for %s, which has no art yet', (character) => {
        const { queryByTestId, queryByText } = render(
            <ShareCardSolon text="You can afford this." character={character} />,
        );
        expect(queryByTestId(`solon-avatar-${character}-idle`, { includeHiddenElements: true })).toBeNull();
        expect(queryByText(SOLON_CHARACTER_META[character].emoji)).toBeTruthy();
    });

    it('quotes the reply verbatim next to the character', () => {
        const { getByText } = render(<ShareCardSolon text="That's £41.20 you didn't need." character="wise_shifu" />);
        expect(getByText("That's £41.20 you didn't need.")).toBeTruthy();
    });
});
