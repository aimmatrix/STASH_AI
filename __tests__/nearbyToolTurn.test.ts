import { startNearbyToolTurn } from '../supabase/functions/_shared/nearbyToolTurn';

it('requires places on the first response and preserves full model content for the AUTO continuation', async () => {
    const content = { role: 'model', parts: [{ functionCall: { name: 'find_nearby_food', args: { query: 'restaurants' } }, thoughtSignature: 'signature' }] };
    const res = { response: { candidates: [{ content }] } };
    const chat = { sendMessage: jest.fn() };
    const model = { generateContent: jest.fn().mockResolvedValue(res), startChat: jest.fn().mockReturnValue(chat) };
    const history = [{ role: 'user', parts: [{ text: 'Hi' }] }, { role: 'model', parts: [{ text: 'Hello' }] }];
    const turn = await startNearbyToolTurn(model, history, 'places where I cna go and eat', true);
    expect(model.generateContent).toHaveBeenCalledWith({
        contents: [...history, { role: 'user', parts: [{ text: 'places where I cna go and eat' }] }],
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['find_nearby_food'] } },
    });
    expect(model.startChat.mock.calls[0][0].history.at(-1)).toBe(content);
    expect(model.startChat.mock.calls[0][0].toolConfig.functionCallingConfig.mode).toBe('AUTO');
    expect(turn).toEqual({ chat, res });
    expect(chat.sendMessage).not.toHaveBeenCalled();
});

it('keeps normal questions on the existing automatic tool path', async () => {
    const res = { response: {} };
    const chat = { sendMessage: jest.fn().mockResolvedValue(res) };
    const model = { generateContent: jest.fn(), startChat: jest.fn().mockReturnValue(chat) };
    await startNearbyToolTurn(model, [], 'How much have I spent on food?', false);
    expect(model.generateContent).not.toHaveBeenCalled();
    expect(chat.sendMessage).toHaveBeenCalledWith('How much have I spent on food?');
});

it('can require the budget meal tool on an explicit cooking-budget request', async () => {
    const content = { role: 'model', parts: [{ functionCall: { name: 'plan_budget_meals', args: { budget: 20 } } }] };
    const res = { response: { candidates: [{ content }] } };
    const model = { generateContent: jest.fn().mockResolvedValue(res), startChat: jest.fn().mockReturnValue({ sendMessage: jest.fn() }) };
    await startNearbyToolTurn(model, [], 'what can I cook with £20', 'plan_budget_meals');
    expect(model.generateContent.mock.calls[0][0].toolConfig.functionCallingConfig)
        .toEqual({ mode: 'ANY', allowedFunctionNames: ['plan_budget_meals'] });
});

it.each(['Where can we get fast food now', 'Where can we get fast food'])(
    'still requires search for "%s" after the stale location instruction appears in history', async message => {
        const history = [
            { role: 'user', parts: [{ text: 'Where can we get fast food now' }] },
            { role: 'model', parts: [{ text: 'Just tap the location pin next to the chat input and share your location.' }] },
        ];
        const content = { role: 'model', parts: [{ functionCall: { name: 'find_nearby_food', args: { query: 'fast food' } } }] };
        const model = {
            generateContent: jest.fn().mockResolvedValue({ response: { candidates: [{ content }] } }),
            startChat: jest.fn().mockReturnValue({ sendMessage: jest.fn() }),
        };
        await startNearbyToolTurn(model, history, message, true);
        expect(model.generateContent.mock.calls[0][0].toolConfig.functionCallingConfig).toEqual({ mode: 'ANY', allowedFunctionNames: ['find_nearby_food'] });
        expect(model.generateContent.mock.calls[0][0].contents.at(-1).parts[0].text).toBe(message);
    },
);
