# Character voice bake-off

Generated 2026-09-15T02:54:47.812Z by scripts/bench/character-voices.mjs. Listen to each mp3 next to this file and pick per character.

Pricing at time of writing: OpenAI tts-1 $15 / 1M chars; gpt-4o-mini-tts ≈ $0.015 per minute of audio (~$0.6 / 1M text tokens + $12 / 1M audio tokens); ElevenLabs flash v2.5 = 0.5 credits per char (plan-dependent, roughly $0.05–0.10 per 1k chars on Creator/Pro).

| character | engine | clip | ttfb ms | total ms | chars | note |
|---|---|---|---:|---:|---:|---|
| wise_shifu | eleven | eleven-multilingual-v2-wenchang_chinese_accent | 3457 | 4398 | 315 | voice_id NxUQ5SgevJvRsX9HsM0O |
| wise_shifu | eleven | eleven-turbo-v2_5-wenchang_chinese_accent | 2420 | 2757 | 315 | voice_id NxUQ5SgevJvRsX9HsM0O |
| wise_shifu | eleven | eleven-multilingual-v2-deep_bass_malaysian_soul | 4898 | 5962 | 315 | voice_id NIkIuJZ8oQMuKZqwKtnm |
| wise_shifu | eleven | eleven-turbo-v2_5-deep_bass_malaysian_soul | 2081 | 2456 | 315 | voice_id NIkIuJZ8oQMuKZqwKtnm |
| wise_shifu | eleven | eleven-multilingual-v2-haoran_deep_calm_steady | 4024 | 4990 | 315 | voice_id pU9NaAwkoR3v0Mrg3uKz |
| wise_shifu | eleven | eleven-turbo-v2_5-haoran_deep_calm_steady | 1867 | 2138 | 315 | voice_id pU9NaAwkoR3v0Mrg3uKz |

To promote a winner: OpenAI → CHARACTER_TTS in supabase/functions/tts-stream/index.ts (voice + instructions); ElevenLabs → add the provider branch with the voice_id above.