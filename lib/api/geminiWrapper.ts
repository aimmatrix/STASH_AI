interface AtlasResponse {
    type: 'chat' | 'simulation';
    text_reply: string;
    simulation_data?: {
        is_affordable: boolean;
        impact_summary: string;
        impact_amount: number;
        monthly_requirement: number;
        fund_name: string;
        suggested_action: string;
    } | null;
}

export const safeParseGeminiResponse = (rawResponse: string): AtlasResponse => {
    try {
        // 1. Strip out markdown code blocks if Gemini includes them
        let cleanString = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim();

        // 2. Attempt to parse the clean string
        const parsed = JSON.parse(cleanString);

        // 3. Validate the minimum required fields
        if (!parsed.type || !parsed.text_reply) {
            throw new Error("Missing required Atlas fields");
        }

        return parsed as AtlasResponse;
    } catch (error) {
        if (__DEV__) console.warn("Atlas failed to parse JSON, falling back to safe mode:", error);

        // Fallback: Prevent the app from crashing by returning a standard chat message
        return {
            type: 'chat',
            text_reply: "I had a little trouble calculating that exact simulation, but I'm here to help. Could you rephrase the numbers for me?",
            simulation_data: null,
        };
    }
};
