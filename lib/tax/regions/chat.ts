// The ONE tax chat client. Every region — including the UK, via GB_CHAT_MODEL —
// routes through the generic `tax_chat` proxy action and resolves citations
// against the active region's own citation library (model.citations). For GB
// that library IS the shared HMRC set, so [ref:id] tokens the model emits
// resolve to the same gov.uk links the server prompted with.
// (The parallel lib/tax/ukTaxChat.ts + `uk_tax_chat` action were deleted.)

import { invokeGeminiProxy } from '../../gemini_v2';
import type { RegionTaxModel } from './types';

export type RegionTaxChatTurn = { role: 'user' | 'model'; text: string };

export type RegionTaxChatCitation = {
  id: string;
  title: string;
  url: string;
  section: string;
};

export type RegionTaxChatResult = {
  reply: string;
  citations: RegionTaxChatCitation[];
  refused: boolean;
};

type RawPayload = {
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

function extractCitationIds(text: string): string[] {
  const matches = text.matchAll(/\[ref:([a-z0-9_]+)\]/gi);
  const ids = new Set<string>();
  for (const match of matches) {
    if (match[1]) ids.add(match[1].toLowerCase());
  }
  return [...ids];
}

function stripCitationMarkers(text: string): string {
  return text.replace(/\s*\[ref:[a-z0-9_]+\]/gi, '').trim();
}

function resolveCitations(ids: string[], model: RegionTaxModel): RegionTaxChatCitation[] {
  const byId = new Map(model.citations.map((c) => [c.id.toLowerCase(), c]));
  return ids
    .map((id) => byId.get(id.toLowerCase()))
    .filter((c): c is RegionTaxModel['citations'][number] => Boolean(c))
    .map((c) => ({ id: c.id, title: c.title, url: c.url, section: c.section }));
}

function mapError(error: unknown, model: RegionTaxModel): RegionTaxChatResult {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (msg === 'PRO_REQUIRED') {
    // tax_chat is Pro-gated server-side; expected for free accounts — not a failure, so no warn.
    if (__DEV__) console.log('[region-tax-chat] Pro-gated for this account');
    return { reply: `The ${model.name} tax assistant requires a Stash Pro subscription. The tax calculator itself stays free.`, citations: [], refused: false };
  }
  if (__DEV__) console.warn('[region-tax-chat]', msg);

  if (msg === 'RATE_LIMIT' || msg.includes('429')) {
    return { reply: 'Too many requests right now — please wait a moment and try again.', citations: [], refused: false };
  }
  if (msg === 'AUTH_ERROR') {
    return { reply: 'Your session expired. Sign out and back in, then try again.', citations: [], refused: false };
  }
  if (msg === 'SERVER_CONFIG' || msg.includes('GEMINI_API_KEY not configured')) {
    return { reply: 'The tax assistant is not configured on the server yet. Please try again later.', citations: [], refused: false };
  }
  if (msg.includes('Unknown action')) {
    return { reply: 'The tax assistant is being updated on the server. Please try again in a few minutes.', citations: [], refused: false };
  }
  return { reply: `I could not reach the ${model.name} tax assistant. Check your connection and try again.`, citations: [], refused: false };
}

function parseResponse(raw: string, model: RegionTaxModel): RegionTaxChatResult {
  const trimmed = raw.trim();
  if (!trimmed) return { reply: 'No response — please try again.', citations: [], refused: false };

  const jsonStr = extractJsonPayload(trimmed);
  try {
    const parsed = JSON.parse(jsonStr) as RawPayload;
    const reply = String(parsed.reply ?? '').trim();
    const ids = Array.isArray(parsed.citations)
      ? parsed.citations.map((id) => String(id).toLowerCase())
      : extractCitationIds(reply);
    const cleanReply = stripCitationMarkers(reply);

    if (parsed.refused) {
      return {
        reply: cleanReply || String(parsed.refusal_reason ?? `I can only help with ${model.name} tax topics.`),
        citations: [],
        refused: true,
      };
    }
    return { reply: cleanReply || reply || trimmed, citations: resolveCitations(ids, model), refused: false };
  } catch {
    const ids = extractCitationIds(trimmed);
    return { reply: stripCitationMarkers(trimmed), citations: resolveCitations(ids, model), refused: false };
  }
}

export async function getRegionTaxChatResponse(
  model: RegionTaxModel,
  history: RegionTaxChatTurn[],
  userMessage: string,
  calculatorContext?: string,
): Promise<RegionTaxChatResult> {
  try {
    const raw = await invokeGeminiProxy('tax_chat', {
      regionCode: model.code,
      regionName: model.name,
      taxYear: model.taxYearLabel,
      history,
      userMessage,
      calculatorContext,
    });
    return parseResponse(raw, model);
  } catch (error) {
    return mapError(error, model);
  }
}
