# AI fixes — commit plan (2026-09-02)

The working tree also holds another session's uncommitted work (Plaid bank linking, keyboard/TextInput, onboarding, AU currency). Nothing below was committed. Two groups:

## A. AI-only files — safe to stage whole (75)

```bash
git add "__mocks__/@sentry/" "__tests__/actionProposalCard.test.tsx" "__tests__/aiFeedback.test.ts" "__tests__/aiWhisperPrompt.test.ts" "__tests__/atlasBrainError.test.ts" "__tests__/atlasDataIncomplete.test.ts" "__tests__/replyFeedback.test.tsx" "__tests__/solonBrainTurnSilence.test.ts" "__tests__/statementParsing.test.ts" "__tests__/statementReconciliation.test.ts" "__tests__/taxKnowledgeSync.test.ts" "__tests__/voiceTtsTruncation.test.ts" "__tests__/whisperVocabularyHint.test.ts" "components/RegionTaxAiButton.tsx" "components/chat/ActionProposalCard.tsx" "components/chat/ReplyFeedback.tsx" "docs/ai-fixes-deploy-2026-09-02.md" "lib/aiFeedback.ts" "lib/aiWhisperPrompt.ts" "lib/solonCall.ts" "lib/statementAnalysis.ts" "lib/tax/__tests__/ukTaxCalculator.test.ts" "lib/tax/brackets.ts" "lib/tax/compliance.ts" "lib/tax/hmrcKnowledge.ts" "lib/tax/regions/__tests__/engine.test.ts" "lib/tax/regions/chat.ts" "lib/tax/regions/citations.ts" "lib/tax/regions/data/ae.ts" "lib/tax/regions/data/au.ts" "lib/tax/regions/data/ca.ts" "lib/tax/regions/data/de.ts" "lib/tax/regions/data/es.ts" "lib/tax/regions/data/fr.ts" "lib/tax/regions/data/gb.ts" "lib/tax/regions/data/ie.ts" "lib/tax/regions/data/it.ts" "lib/tax/regions/data/ng.ts" "lib/tax/regions/data/nl.ts" "lib/tax/regions/data/om.ts" "lib/tax/regions/data/tr.ts" "lib/tax/regions/data/us.ts" "lib/tax/regions/engine.ts" "lib/tax/regions/registry.ts" "lib/tax/types.ts" "lib/tax/ukTaxCalculator.ts" "lib/tax/ukTaxChat.ts" "lib/tax/ukTaxChatContext.ts" "lib/voice/speakableText.ts" "lib/voice/tts.ts" "lib/voice/ttsPipeline.ts" "lib/voice/voiceStrings.ts" "lib/voice/whisper.ts" "lib/voiceTurnLogic.ts" "scripts/ai-model-bench.mjs" "supabase/functions/_shared/aiTelemetry.ts" "supabase/functions/_shared/benchHelpers.ts" "supabase/functions/_shared/conversationStyle.ts" "supabase/functions/_shared/geminiCall.ts" "supabase/functions/_shared/geminiModel.ts" "supabase/functions/_shared/grounding.ts" "supabase/functions/_shared/hmrcKnowledge.ts" "supabase/functions/_shared/language.ts" "supabase/functions/_shared/personaCore.ts" "supabase/functions/_shared/regionAdvice.ts" "supabase/functions/_shared/regionTaxKnowledge.ts" "supabase/functions/_shared/statementParsing.ts" "supabase/functions/_shared/validation.ts" "supabase/functions/_shared/withTimeout.ts" "supabase/functions/analyze-bank-statement/index.ts" "supabase/functions/gemini-proxy/index.ts" "supabase/functions/gemini-proxy/nearby.ts" "supabase/functions/tts-stream/index.ts" "supabase/functions/whisper-stt/index.ts" "supabase/migrations/20260902120000_ai_telemetry_and_refund.sql"
```

## B. Entangled files — this work AND the other session both changed them (21)

Stage by hunk (`git add -p`) or commit the whole tree in one go once the other session's work is ready. The AI hunks in these files are: action proposals / thumbs / chat_history writer (assistant), data_incomplete + AtlasBrainError (gemini_v2, atlasContext, geminiWrapper), Whisper card prompt + thumbs (AIWhisper), reconciliation banner (BankImportScreen), GB tax chat routing (uk-tax, UkTaxCard, region-tax-chat, _layout, profile), Solon voice persona/TTS (solon-call), i18n keys (supplementalStrings), and the voice/atlas tests.

```
__tests__/atlasReplySanitizer.test.ts
__tests__/geminiProxyResponseStyle.test.ts
__tests__/solonCallUnit.test.ts
__tests__/solonVoiceTurn.test.ts
__tests__/speakableText.test.ts
__tests__/voiceStrings.test.ts
app/(tabs)/profile.tsx
app/_layout.tsx
app/assistant/[id].tsx
app/region-tax-chat.tsx
app/solon-call.tsx
app/uk-tax-chat.tsx
app/uk-tax.tsx
components/AIWhisper.tsx
components/BankImportScreen.tsx
components/UkTaxAiButton.tsx
components/UkTaxCard.tsx
constants/i18n/supplementalStrings.ts
lib/api/geminiWrapper.ts
lib/atlasContext.ts
lib/gemini_v2.ts
```

Deleted files (all AI work): app/uk-tax-chat.tsx, components/UkTaxAiButton.tsx, lib/tax/hmrcKnowledge.ts, lib/tax/ukTaxChat.ts, lib/tax/ukTaxChatContext.ts.
