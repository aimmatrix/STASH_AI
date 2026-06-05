/** Plain-text transcript for group-chat AI summons (oldest first). */
export function buildGroupChatTranscript(
    messages: Array<{ sender_id: string; body: string; ai_persona?: string | null }>,
    labelForSender: (senderId: string) => string,
    limit = 12,
): string {
    return messages
        .slice(0, limit)
        .reverse()
        .map((m) => {
            if (m.ai_persona === 'solon') return `Solon: ${m.body}`;
            if (m.ai_persona === 'atlas') return `Atlas: ${m.body}`;
            if (m.ai_persona === 'simulator') return `Simulator: ${m.body}`;
            return `${labelForSender(m.sender_id)}: ${m.body}`;
        })
        .join('\n');
}
