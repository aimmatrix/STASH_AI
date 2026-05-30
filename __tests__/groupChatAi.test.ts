import { buildGroupChatTranscript } from '../lib/groupChatTranscript';

describe('group chat AI transcript', () => {
    it('builds a plain-text transcript oldest-first', () => {
        const transcript = buildGroupChatTranscript(
            [
                { sender_id: 'b', body: 'second' },
                { sender_id: 'a', body: 'first' },
            ],
            (id) => (id === 'a' ? 'Alice' : 'Bob'),
        );
        expect(transcript).toBe('Alice: first\nBob: second');
    });

    it('labels AI personas in the transcript', () => {
        const transcript = buildGroupChatTranscript(
            [
                { sender_id: 'a', body: 'hey @solon' },
                { sender_id: 'a', body: 'think twice', ai_persona: 'solon' },
            ],
            () => 'Alice',
        );
        expect(transcript).toContain('Alice: hey @solon');
        expect(transcript).toContain('Solon: think twice');
    });
});
