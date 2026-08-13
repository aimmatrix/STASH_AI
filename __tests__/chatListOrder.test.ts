import { orderChatsByRecentActivity } from '../lib/chatListOrder';

describe('orderChatsByRecentActivity', () => {
    const chats = [
        { id: 'newest-created' },
        { id: 'most-recent-message' },
        { id: 'older-message' },
        { id: 'no-messages' },
    ];

    it('puts the chat with the latest sent or received message first', () => {
        const ordered = orderChatsByRecentActivity(chats, {
            'newest-created': { lastActivityAt: null },
            'most-recent-message': { lastActivityAt: '2026-08-12T00:30:00.000Z' },
            'older-message': { lastActivityAt: '2026-08-11T20:00:00.000Z' },
            'no-messages': { lastActivityAt: null },
        });

        expect(ordered.map((chat) => chat.id)).toEqual([
            'most-recent-message',
            'older-message',
            'newest-created',
            'no-messages',
        ]);
    });

    it('keeps the existing order when chats have the same activity time', () => {
        const ordered = orderChatsByRecentActivity(chats, {
            'newest-created': { lastActivityAt: null },
            'most-recent-message': { lastActivityAt: null },
        });

        expect(ordered).toEqual(chats);
    });
});
