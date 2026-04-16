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
    // If it's not JSON-shaped at all, return as plain chat text
    const trimmed = rawResponse.trim();
    if (!trimmed.startsWith('{')) {
        return {
            type: 'chat',
            text_reply: rawResponse,
            simulation_data: null,
        };
    }

    try {
        // 1. Strip out markdown code blocks if Gemini includes them
        let cleanString = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim();

        // 2. Attempt to parse the clean string
        const parsed = JSON.parse(cleanString);

        // 3. Validate the minimum required fields
        if (!parsed.type || !parsed.text_reply) {
            // Has some JSON shape but missing required fields — return raw content
            return {
                type: 'chat',
                text_reply: parsed.text_reply || parsed.text || rawResponse,
                simulation_data: null,
            };
        }

        return parsed as AtlasResponse;
    } catch (error) {
        if (__DEV__) console.warn("Atlas failed to parse JSON, falling back to plain text:", error);

        // Fallback: Return the raw response as plain text rather than a confusing error
        return {
            type: 'chat',
            text_reply: rawResponse.length > 20
                ? rawResponse.replace(/[{}"]/g, '').trim().slice(0, 500)
                : rawResponse,
            simulation_data: null,
        };
    }
};
