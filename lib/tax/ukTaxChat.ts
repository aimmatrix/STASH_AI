import { invokeGeminiProxy } from '../gemini_v2';
import {
    extractHmrcCitationIds,
    HMRC_REF_BY_ID,
    stripHmrcCitationMarkers,
} from './hmrcKnowledge';

export type UkTaxChatTurn = { role: 'user' | 'model'; text: string };

export type UkTaxChatCitation = {
    id: string;
    title: string;
    url: string;
    section: string;
};

export type UkTaxChatResult = {
    reply: string;
    citations: UkTaxChatCitation[];
    refused: boolean;
};

type RawUkTaxChatPayload = {
    reply?: string;
    citations?: string[];
    refused?: boolean;
    refusal_reason?: string;
};

function extractJsonPayload(raw: string): string {
    let jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
    const firstBrace = jsonStr.indexOf('{');
    const lastBrace = jsonStr.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
    }
    return jsonStr;
}

function mapUkTaxChatError(error: unknown): UkTaxChatResult {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (msg === 'PRO_REQUIRED') {
        // uk_tax_chat is Pro-gated server-side; expected for free accounts —
        // not a failure, so no warn.
        if (__DEV__) console.log('[uk-tax-chat] Pro-gated for this account');
        return {
            reply: 'The tax assistant requires a Stash Pro subscription. The tax calculator itself stays free.',
            citations: [],
            refused: false,
        };
    }
    if (__DEV__) console.warn('[uk-tax-chat]', msg);

    if (msg === 'RATE_LIMIT' || msg.includes('429')) {
        return {
            reply: 'Too many requests right now — please wait a moment and try again.',
            citations: [],
            refused: false,
        };
    }
    if (msg === 'AUTH_ERROR') {
        return {
            reply: 'Your session expired. Sign out and sign back in, then try again.',
            citations: [],
            refused: false,
        };
    }
    if (msg === 'SERVER_CONFIG' || msg.includes('GEMINI_API_KEY not configured')) {
        return {
            reply: 'The tax assistant is not configured on the server yet. Please try again later.',
            citations: [],
            refused: false,
        };
    }
    if (msg.includes('Unknown action')) {
        return {
            reply: 'The tax assistant is being updated on the server. Please try again in a few minutes.',
            citations: [],
            refused: false,
        };
    }
    return {
        reply: 'I could not reach the tax assistant. Check your connection and try again.',
        citations: [],
        refused: false,
    };
}

function resolveCitations(ids: string[]): UkTaxChatCitation[] {
    return ids
        .map((id) => HMRC_REF_BY_ID[id])
        .filter(Boolean)
        .map((ref) => ({
            id: ref.id,
            title: ref.title,
            url: ref.url,
            section: ref.section,
        }));
}

function parseUkTaxChatResponse(raw: string): UkTaxChatResult {
    const trimmed = raw.trim();
    if (!trimmed) {
        return { reply: 'No response — please try again.', citations: [], refused: false };
    }

    const jsonStr = extractJsonPayload(trimmed);

    try {
        const parsed = JSON.parse(jsonStr) as RawUkTaxChatPayload;
        const reply = String(parsed.reply ?? '').trim();
        const citationIds = Array.isArray(parsed.citations)
            ? parsed.citations.map((id) => String(id).toLowerCase())
            : extractHmrcCitationIds(reply);
        const cleanReply = stripHmrcCitationMarkers(reply);

        if (parsed.refused) {
            return {
                reply: cleanReply || String(parsed.refusal_reason ?? 'I can only help with UK tax and HMRC topics.'),
                citations: [],
                refused: true,
            };
        }

        return {
            reply: cleanReply || reply || trimmed,
            citations: resolveCitations(citationIds),
            refused: false,
        };
    } catch {
        const citationIds = extractHmrcCitationIds(trimmed);
        return {
            reply: stripHmrcCitationMarkers(trimmed),
            citations: resolveCitations(citationIds),
            refused: false,
        };
    }
}

export async function getUkTaxChatResponse(
    history: UkTaxChatTurn[],
    userMessage: string,
    calculatorContext?: string,
): Promise<UkTaxChatResult> {
    try {
        const raw = await invokeGeminiProxy('uk_tax_chat', {
            history,
            userMessage,
            calculatorContext,
        });
        return parseUkTaxChatResponse(raw);
    } catch (error) {
        return mapUkTaxChatError(error);
    }
}
