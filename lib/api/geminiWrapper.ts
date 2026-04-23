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

/**
 * Scrub any JSON envelope from a reply so the UI never shows raw structure.
 * Unwraps nested JSON (up to 2 levels), strips code fences, and removes
 * residual structural characters if extraction fails.
 */
const stripJsonEnvelope = (raw: string): string => {
    let s = raw.replace(/```json?\s*/gi, '').replace(/```/g, '').trim();

    if (s.includes('"text_reply"') || (s.startsWith('{') && s.endsWith('}'))) {
        for (let i = 0; i < 2; i++) {
            try {
                const firstBrace = s.indexOf('{');
                const lastBrace = s.lastIndexOf('}');
                if (firstBrace === -1 || lastBrace <= firstBrace) break;
                const parsed = JSON.parse(s.slice(firstBrace, lastBrace + 1));
                if (typeof parsed?.text_reply === 'string') {
                    s = parsed.text_reply.trim();
                    if (!s.includes('"text_reply"')) break;
                } else {
                    break;
                }
            } catch {
                const match = s.match(/"text_reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
                if (match) {
                    s = match[1].replace(/\\"/g, '"').replace(/\\n/g, '\n').trim();
                }
                break;
            }
        }
    }

    if (/[{}\[\]]/.test(s) && /"(type|text_reply|simulation_data)"/.test(s)) {
        s = s.replace(/[{}\[\]"]/g, '').replace(/\s+/g, ' ').trim();
    }
    return s;
};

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
                text_reply: stripJsonEnvelope(String(parsed.text_reply || parsed.text || rawResponse)),
                simulation_data: null,
            };
        }

        // Belt-and-suspenders: even if the envelope parsed, scrub the inner text
        // in case the model nested another JSON inside text_reply.
        return {
            ...(parsed as AtlasResponse),
            text_reply: stripJsonEnvelope(String(parsed.text_reply)),
        };
    } catch (error) {
        if (__DEV__) console.warn("Atlas failed to parse JSON, falling back to plain text:", error);

        const cleaned = stripJsonEnvelope(rawResponse);
        return {
            type: 'chat',
            text_reply: cleaned.length > 0 ? cleaned.slice(0, 800) : rawResponse,
            simulation_data: null,
        };
    }
};
