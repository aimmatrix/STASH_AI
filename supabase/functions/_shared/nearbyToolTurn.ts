/** Require a search only for the first response, then restore AUTO for framing/refinements.
 * Keep Google's complete model content in history, including thought signatures.
 */
export async function startNearbyToolTurn(
    model: any,
    history: any[],
    message: string,
    requiredTool: boolean | 'find_nearby_food' | 'plan_budget_meals' | null,
): Promise<{ chat: any; res: any }> {
    if (!requiredTool) {
        const chat = model.startChat({ history });
        return { chat, res: await chat.sendMessage(message) };
    }
    const requiredToolName = requiredTool === true ? 'find_nearby_food' : requiredTool;
    const userContent = { role: 'user', parts: [{ text: message }] };
    const res = await model.generateContent({
        contents: [...history, userContent],
        toolConfig: {
            functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [requiredToolName] },
        },
    });
    const content = res.response.candidates?.[0]?.content;
    const chat = model.startChat({
        history: [...history, userContent, ...(content ? [content] : [])],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    });
    return { chat, res };
}
