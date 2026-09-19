# Deploy: Solon characters (2026-09-14)

NOT DEPLOYED. Migration + 2 edge functions staged; the client half is JS-only and ships by
OTA once the server is live (app.json `version` == live 2.2.5, so `eas update` reaches users).

## Why

Product-led growth: users pick a comedic character (African Mum, Desi Aunty, Posh Banker,
Gen Z Bestie) that Solon (spending verdicts, the voice call) and Roast Me speak in, with a
matching steered voice. The character changes delivery only — every number and the verdict
are unchanged, and hardship overrides the act. Built to be screen-recorded for TikTok.

## Order matters

1. Migration FIRST (the proxy and tts-stream read the new column; without it the lookup logs
   an error and silently falls back to plain Solon, so nothing breaks — but nothing works).
2. gemini-proxy.
3. tts-stream.
4. Client OTA.

## 1. Migration

`supabase/migrations/20260914120000_profiles_solon_character.sql` — adds
`profiles.solon_character text NOT NULL DEFAULT 'solon'` + CHECK
(`solon|african_mum|desi_aunty|posh_banker|gen_z_bestie`) + `GRANT UPDATE (solon_character) TO
authenticated` + `NOTIFY pgrst`. Same shape as `coach_intensity`. No function, so no
service_role-only trap. Apply with the Supabase MCP `apply_migration` (name
`profiles_solon_character`) or `supabase db push`.

Verify:
```sql
select column_name, column_default from information_schema.columns
 where table_name = 'profiles' and column_name = 'solon_character';
select grantee, privilege_type from information_schema.column_privileges
 where table_name = 'profiles' and column_name = 'solon_character';
```

## 2. gemini-proxy

```bash
supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt
```
- New `getProfileSolonCharacter()` (memoised, service client, never the payload). Looked up
  only on Solon turns and Roast Me turns.
- Solon prompt: a non-default character REPLACES `coachIntensityBlock/Tail` for the 'solon'
  surface (voice call gets the shorter 'solon_call' block). Roast turns get the 'roast'
  block appended after `roastBlock`. Plain 'solon' = byte-identical prompt to today.
- Character copy lives in `supabase/functions/_shared/solonCharacters.ts`; the Deno test
  `solonCharacters_test.ts` pins truth-first / hardship / no-accent invariants.
- `npx -y deno@2 check supabase/functions/gemini-proxy/index.ts` passed 2026-09-14.

## 3. tts-stream

```bash
supabase functions deploy tts-stream --project-ref inilmwnucqhxdnznlidt
```
- Body gains optional `character` (validated in `_shared/validation.ts`, ≤32 chars).
- `CHARACTER_TTS` map (server-side) picks `gpt-4o-mini-tts` + a stock voice + the steering
  `instructions` per character; a client can never send instruction text. Unknown ids fall
  back to the client's voice/model (no 400). `ALLOWED_MODELS` gains `gpt-4o-mini-tts`.
- Telemetry meta gains `character`.
- If the bake-off (`scripts/bench/character-voices.mjs`, keys in `.env.bench`) picks
  ElevenLabs for any character, add the provider branch + `ELEVENLABS_API_KEY` secret before
  deploying; the map is the only place that changes.

Probe after deploy (expect 200 audio, plain voice):
```bash
curl -s -o /dev/null -w '%{http_code}\n' "$SUPABASE_URL/functions/v1/tts-stream" \
  -H "Authorization: Bearer $USER_JWT" -H "apikey: $ANON" -H 'Content-Type: application/json' \
  -d '{"text":"Skip it.","voice":"onyx","model":"tts-1","character":"not_a_character"}'
```

## 4. Client OTA

```bash
eas update --channel production --environment production --message "Solon characters"
```
Then curl the served manifest and confirm `extra.expoClient.extra` still carries the PostHog and
AppsFlyer keys (a prior OTA dropped them — see memory `env_eas_update_drops_app_config_extra`).

## Rollback

Set a user's `solon_character` back to `'solon'` (or `update profiles set solon_character='solon'`
for everyone) — the prompt and voice return to today's exactly. The column can stay.

## Deferred

- ElevenLabs branch (pending bake-off).
- Characters in ordinary Atlas chat / whisper / reports / pushes (deliberately out).
- Onboarding step and dashboard prompt (out; Roast Me and the chat chip are the entry points).

---

# Wave 2: ElevenLabs voices + Wise Shifu (2026-09-15)

The OpenAI steered voices shipped in wave 1 read as synthetic, which defeats a
feature whose whole premise is sounding like a person. Wave 2 moves every
character to ElevenLabs and adds a fifth character.

## Order matters

1. **Secret first.** `ELEVENLABS_API_KEY` already exists but holds a DIFFERENT
   key from the paid-plan one (digests compared 2026-09-15). The voice ids in
   `CHARACTER_TTS` resolve only for the account that owns the key, so deploying
   the function before rotating the secret makes every character fall back to
   the plain OpenAI voice.
   ```bash
   supabase secrets set ELEVENLABS_API_KEY=<paid-plan key> --project-ref inilmwnucqhxdnznlidt
   ```
2. **Migration.** `20260915030833_profiles_solon_character_wise_shifu.sql` —
   extends the CHECK constraint to accept `wise_shifu`. Without it the picker
   appears to work and every write of the new character fails with a silent
   23514.
3. **gemini-proxy** — carries the Wise Shifu prompt block.
4. **tts-stream** — carries the ElevenLabs provider branch and the voice map.
5. **OTA** — client enum, picker card, i18n.

## Voices (all library voices already added to the account)

| character | voice | id |
|---|---|---|
| african_mum | Ifeoma Odumodu | `reGkImJki7uJOve2F4A0` |
| desi_aunty | Rashi | `gM97WcXnv5iYPHhVZJN8` |
| posh_banker | AK | `y0SYydk17lMbUIUvSf3N` |
| gen_z_bestie | Megan | `45Ax8wdajmGTaLOJAJwK` |
| wise_shifu | Wenchang | `NxUQ5SgevJvRsX9HsM0O` |

Model is chosen by SURFACE, not character: `eleven_turbo_v2_5` for live calls
(first chunk is on the critical path) and `eleven_multilingual_v2` for
read-aloud. Alternates for every character are listed in `characterVoices.ts`.

All 10 combinations (5 voices x 2 models) probed 200 with audio on 2026-09-15
using the ids parsed from the shipped file.

## Rollback

Revert `CHARACTER_TTS` to the OpenAI shape, or unset `ELEVENLABS_API_KEY` — the
function falls back to the plain OpenAI voice and logs, rather than failing the
turn. The `wise_shifu` CHECK value can stay; an unknown character normalises to
plain Solon everywhere.
