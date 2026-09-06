/** Require a search only for the first response, then restore AUTO for framing/refinements.
 * Keep Google's complete model content in history, including thought signatures.
 */
export async function startNearbyToolTurn(
    model: any,
    history: any[],
    message: string,
    requireSearch: boolean,
): Promise<{ chat: any; res: any }> {
    if (!requireSearch) {
        const chat = model.startChat({ history });
        return { chat, res: await chat.sendMessage(message) };
    }
    const userContent = { role: 'user', parts: [{ text: message }] };
    const res = await model.generateContent({
        contents: [...history, userContent],
        toolConfig: {
            functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['find_nearby_food'] },
        },
    });
    const content = res.response.candidates?.[0]?.content;
    const chat = model.startChat({
        history: [...history, userContent, ...(content ? [content] : [])],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    });
    return { chat, res };
}
