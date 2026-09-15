#!/usr/bin/env node
// scripts/bench/character-voices.mjs
//
// Voice bake-off for Solon characters: OpenAI gpt-4o-mini-tts (steered by an
// `instructions` string) vs ElevenLabs library voices, same script per
// character. Writes mp3s + a results table so a human picks by ear.
//
//   node scripts/bench/character-voices.mjs [--openai-only|--eleven-only]
//        [--character=african_mum] [--no-add] [--out=<dir>]
//
// Keys come from a gitignored .env.bench at the repo root:
//   OPENAI_API_KEY=...
//   ELEVENLABS_API_KEY=...
//
// ElevenLabs library voices must be added to the account before they can be
// synthesised (POST /v1/voices/add/{owner}/{voice}). That uses a voice slot;
// --no-add only lists candidates. The OpenAI instructions here mirror
// CHARACTER_TTS in supabase/functions/tts-stream/index.ts — keep them in sync
// when a winner is promoted.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const OUT = opt('out') ?? path.join(ROOT, 'docs', 'verification', '2026-09-14-character-voices');
const ONLY = opt('character');
const RUN_OPENAI = !flag('eleven-only');
const RUN_ELEVEN = !flag('openai-only');
const ADD_LIBRARY = !flag('no-add');

async function loadEnv() {
  const file = path.join(ROOT, '.env.bench');
  if (!existsSync(file)) {
    console.error(`Missing ${file}. Create it with OPENAI_API_KEY= and ELEVENLABS_API_KEY= (it is gitignored).`);
    process.exit(1);
  }
  const text = await readFile(file, 'utf8');
  const env = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return env;
}

// One ~60-word roast line per character, in character, with a real-looking
// number so the delivery of figures is audible.
const CHARACTERS = {
  african_mum: {
    name: 'African Mum',
    script:
      'Ah ah! Eleven Deliveroo orders in one month, my child. Eleven! Two hundred and fourteen pounds. Do you think money grows on trees? We have food at home. That is three bags of rice and the light bill, gone on jollof you did not even cook. You will not order again this week. I am only saying this because I love you.',
    openai: [
      {
        voice: 'shimmer',
        instructions:
          'Voice: a warm, commanding West African mother in her fifties — Nigerian or Ghanaian English, clear and deliberate, never a caricature. Tone: exasperated but deeply loving; she is telling her child off because she wants them to prosper. Delivery: rhetorical questions rise sharply, numbers are stated slowly and heavily, the lesson at the end softens. Pace: measured, with short dramatic pauses before the key figure. No shouting.',
      },
      {
        voice: 'coral',
        instructions:
          'Voice: a Nigerian mother in her fifties, speaking Nigerian English with natural rhythm and authority — warm, not a parody. Tone: dramatic exasperation that is obviously love. Delivery: sharp exclamations, then each number said slowly, then a softer, caring close. Pace: measured with pauses before the figures.',
      },
    ],
    eleven: { search: 'nigerian', gender: 'female', fallbackSearch: 'african' },
  },
  desi_aunty: {
    name: 'Desi Aunty',
    script:
      'Beta. Two hundred and fourteen pounds on Deliveroo this month. That is nearly a tola of gold, gone on burritos. Sharma ji\'s son puts money away every month and still has time to call his mother. There is dal at home. Come, eat something, then we will talk about this habit. Wait one week — if it is still calling you, fine.',
    openai: [
      {
        voice: 'coral',
        instructions:
          'Voice: a South Asian aunty in her fifties speaking Indian English — sweet, sing-song and slightly gossipy, never a caricature. Tone: affectionate on the surface, sharp underneath; every criticism sounds like concern. Delivery: numbers delivered like juicy gossip, comparisons with a knowing lilt, the reassurance at the end genuinely warm. Pace: brisk, with a little tut before the verdict.',
      },
      {
        voice: 'shimmer',
        instructions:
          'Voice: an Indian aunty in her fifties, Indian English with a gentle sing-song lilt, warm and knowing. Tone: sweet on the surface, savage underneath, all of it love. Delivery: gossipy emphasis on the numbers, a knowing pause before the comparison, a soft feeding-you close. Pace: brisk.',
      },
    ],
    eleven: { search: 'indian', gender: 'female', fallbackSearch: 'hindi' },
  },
  posh_banker: {
    name: 'Posh British Banker',
    script:
      'Declined. Two hundred and fourteen pounds on Deliveroo in a single month is, on reflection, not a triumph. One does not finance a takeaway habit on an overdraft charging thirty-nine percent. I have seen better balance sheets on a market stall. Deferred until the twenty-eighth, when the fundamentals will support it. Do try not to make a habit of this.',
    openai: [
      {
        voice: 'fable',
        instructions:
          'Voice: an old-school City of London banker — crisp Received Pronunciation, dry, clipped, impeccably polite. Tone: faintly appalled understatement; disdain delivered as courtesy. Delivery: the verdict said flatly as if reading from a ledger, figures enunciated precisely, one withering observation with a hint of amusement. Pace: unhurried, every consonant landed. Never raises the voice.',
      },
      {
        voice: 'onyx',
        instructions:
          'Voice: a senior British private banker, deep and measured, cut-glass Received Pronunciation. Tone: dry, weary, courteously appalled. Delivery: flat verdict first, numbers precise, a single arch observation, then a crisp instruction. Pace: slow and deliberate.',
      },
    ],
    eleven: { search: 'british posh', gender: 'male', fallbackSearch: 'received pronunciation' },
  },
  gen_z_bestie: {
    name: 'Gen Z Bestie',
    script:
      'Bestie, no. No because the receipts: eleven Deliveroo orders, two hundred and fourteen pounds, in one month. It\'s giving overdraft. This is your villain origin story. Okay but for real — not this week. Payday you can revisit and I will personally hype you. Move twenty to the pot tonight and we never speak of this again.',
    openai: [
      {
        voice: 'sage',
        instructions:
          'Voice: a young British twenty-something best friend, chaotic and fiercely loyal. Tone: dramatic gasps at the spending, genuine warmth underneath; roasting because they care. Delivery: the verdict as a mock-horrified gasp, the numbers read out like receipts being slapped on a table, then the actual plan said straight and supportive. Pace: fast and animated with quick breaths, slowing down for the sincere part at the end.',
      },
      {
        voice: 'nova',
        instructions:
          'Voice: a London twenty-something best friend, animated, warm, a little unhinged. Tone: theatrical horror at the spending, real support underneath. Delivery: gasp, receipts read fast, then the sincere plan slower and kind. Pace: quick with breathy pauses.',
      },
    ],
    eleven: { search: 'british young', gender: 'female', fallbackSearch: 'london' },
  },
  wise_shifu: {
    name: 'Wise Shifu',
    script:
      'Sit. Drink your tea. Two hundred and fourteen pounds this month — eleven times a stranger carried food to your door. The bamboo that bends does not break, but the bamboo that orders Deliveroo nightly has no roots. Wait until Friday. What you still want on Friday, you may keep. What you want tonight, you only rent.',
    openai: [],
    // Explicit ids: the library has no Chinese-accented voice tagged "old", so
    // the elder quality comes from a deep, unhurried voice plus higher
    // stability rather than from an age tag that does not exist.
    eleven: {
      voiceIds: [
        { voice_id: 'NxUQ5SgevJvRsX9HsM0O', name: 'Wenchang - Chinese accent' },
        { voice_id: 'NIkIuJZ8oQMuKZqwKtnm', name: 'Deep Bass - Malaysian Soul' },
        { voice_id: 'pU9NaAwkoR3v0Mrg3uKz', name: 'Haoran - Deep Calm Steady' },
      ],
      // An elder speaks slowly and evenly; 0.55 stability reads measured rather
      // than the flatness that higher values give.
      settings: { stability: 0.55, similarity_boost: 0.80, style: 0.45, use_speaker_boost: true },
      search: 'chinese', gender: 'male', fallbackSearch: 'mandarin',
    },
  },
};

const results = [];

async function timedStream(res) {
  const t0 = performance.now();
  const reader = res.body.getReader();
  const chunks = [];
  let ttfb = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (ttfb === null) ttfb = performance.now() - t0;
    chunks.push(value);
  }
  return { bytes: Buffer.concat(chunks.map((c) => Buffer.from(c))), ttfbMs: ttfb ?? 0, totalMs: performance.now() - t0 };
}

async function benchOpenAI(env, id, ch) {
  for (const cand of ch.openai) {
    const label = `openai-gpt-4o-mini-tts-${cand.voice}`;
    process.stdout.write(`  ${label} ... `);
    const t0 = performance.now();
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini-tts',
        voice: cand.voice,
        input: ch.script,
        instructions: cand.instructions,
        response_format: 'mp3',
        stream: true,
      }),
    });
    const headersMs = performance.now() - t0;
    if (!res.ok) {
      console.log(`FAILED ${res.status} ${(await res.text()).slice(0, 200)}`);
      results.push({ id, engine: 'openai', label, error: res.status });
      continue;
    }
    const { bytes, ttfbMs, totalMs } = await timedStream(res);
    const file = path.join(OUT, id, `${label}.mp3`);
    await writeFile(file, bytes);
    results.push({ id, engine: 'openai', label, ttfbMs: headersMs + ttfbMs, totalMs: headersMs + totalMs, chars: ch.script.length, file });
    console.log(`ok  ttfb ${(headersMs + ttfbMs).toFixed(0)}ms  total ${(headersMs + totalMs).toFixed(0)}ms`);
  }
  // Baseline: today's tts-1 onyx, no steering, for the latency comparison.
  const label = 'openai-tts-1-onyx-baseline';
  process.stdout.write(`  ${label} ... `);
  const t0 = performance.now();
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'tts-1', voice: 'onyx', input: ch.script, response_format: 'mp3', stream: true }),
  });
  const headersMs = performance.now() - t0;
  if (res.ok) {
    const { bytes, ttfbMs, totalMs } = await timedStream(res);
    await writeFile(path.join(OUT, id, `${label}.mp3`), bytes);
    results.push({ id, engine: 'openai', label, ttfbMs: headersMs + ttfbMs, totalMs: headersMs + totalMs, chars: ch.script.length });
    console.log(`ok  ttfb ${(headersMs + ttfbMs).toFixed(0)}ms`);
  } else {
    console.log(`FAILED ${res.status}`);
  }
}

// ElevenLabs models, worst-to-best on realism. The previous run only tried
// flash (built for latency, and it sounds it). multilingual_v2 is the most
// natural and the one to judge "does this sound like a person"; turbo_v2_5 is
// the compromise that can still hold a live call's first-chunk budget.
const ELEVEN_MODELS = [
  { id: 'eleven_multilingual_v2', label: 'multilingual-v2', settings: { stability: 0.40, similarity_boost: 0.80, style: 0.55, use_speaker_boost: true } },
  { id: 'eleven_turbo_v2_5', label: 'turbo-v2_5', settings: { stability: 0.40, similarity_boost: 0.80, style: 0.50, use_speaker_boost: true } },
];

async function elevenSearch(env, q, gender) {
  const url = new URL('https://api.elevenlabs.io/v1/shared-voices');
  url.searchParams.set('page_size', '4');
  url.searchParams.set('search', q);
  url.searchParams.set('language', 'en');
  if (gender) url.searchParams.set('gender', gender);
  const res = await fetch(url, { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY } });
  if (!res.ok) throw new Error(`shared-voices ${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data.voices ?? [];
}

async function elevenOwnVoices(env) {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY } });
  if (!res.ok) return [];
  return (await res.json()).voices ?? [];
}

async function benchEleven(env, id, ch) {
  let candidates = ch.eleven.voiceIds ?? await elevenSearch(env, ch.eleven.search, ch.eleven.gender);
  if (candidates.length === 0) candidates = await elevenSearch(env, ch.eleven.fallbackSearch, ch.eleven.gender);
  if (candidates.length === 0) {
    console.log('  elevenlabs: no library candidates found');
    return;
  }
  const own = await elevenOwnVoices(env);
  for (const v of candidates.slice(0, ch.eleven.voiceIds ? 3 : 2)) {
    const label = v.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    process.stdout.write(`  ${v.name} (${v.accent ?? '?'}, ${v.age ?? '?'}, ${v.use_case ?? '?'}) `);
    const already = own.find((o) => o.voice_id === v.voice_id);
    if (!already && !v.public_owner_id) {
      console.log('not in account and no owner id to add from — skipping');
      continue;
    }
    if (!already) {
      if (!ADD_LIBRARY) {
        console.log('candidate only (--no-add)');
        results.push({ id, engine: 'eleven', label, note: `library voice ${v.voice_id} by ${v.public_owner_id}, not added` });
        continue;
      }
      const add = await fetch(`https://api.elevenlabs.io/v1/voices/add/${v.public_owner_id}/${v.voice_id}`, {
        method: 'POST',
        headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_name: `bench ${ch.name} — ${v.name}` }),
      });
      if (!add.ok) {
        console.log(`add FAILED ${add.status} ${(await add.text()).slice(0, 160)}`);
        continue;
      }
    }
    console.log('');
    for (const model of ELEVEN_MODELS) {
      const modelLabel = `eleven-${model.label}-${v.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`;
      process.stdout.write(`    ${modelLabel} ... `);
      const t0 = performance.now();
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}/stream?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: ch.script,
          model_id: model.id,
          voice_settings: ch.eleven.settings ?? model.settings,
        }),
      });
      const headersMs = performance.now() - t0;
      if (!res.ok) {
        console.log(`FAILED ${res.status} ${(await res.text()).slice(0, 200)}`);
        continue;
      }
      const { bytes, ttfbMs, totalMs } = await timedStream(res);
      const file = path.join(OUT, id, `${modelLabel}.mp3`);
      await writeFile(file, bytes);
      results.push({ id, engine: 'eleven', label: modelLabel, voiceId: v.voice_id, ttfbMs: headersMs + ttfbMs, totalMs: headersMs + totalMs, chars: ch.script.length, file });
      console.log(`ok  ttfb ${(headersMs + ttfbMs).toFixed(0)}ms  total ${(headersMs + totalMs).toFixed(0)}ms  voice_id ${v.voice_id}`);
    }
  }
}

async function main() {
  const env = await loadEnv();
  if (RUN_OPENAI && !env.OPENAI_API_KEY) console.warn('OPENAI_API_KEY missing — skipping OpenAI');
  if (RUN_ELEVEN && !env.ELEVENLABS_API_KEY) console.warn('ELEVENLABS_API_KEY missing — skipping ElevenLabs');

  for (const [id, ch] of Object.entries(CHARACTERS)) {
    if (ONLY && ONLY !== id) continue;
    await mkdir(path.join(OUT, id), { recursive: true });
    console.log(`\n${ch.name} (${ch.script.length} chars)`);
    if (RUN_OPENAI && env.OPENAI_API_KEY) await benchOpenAI(env, id, ch);
    if (RUN_ELEVEN && env.ELEVENLABS_API_KEY) {
      try {
        await benchEleven(env, id, ch);
      } catch (e) {
        console.log(`  elevenlabs error: ${e.message}`);
      }
    }
  }

  const lines = [
    '# Character voice bake-off',
    '',
    `Generated ${new Date().toISOString()} by scripts/bench/character-voices.mjs. Listen to each mp3 next to this file and pick per character.`,
    '',
    'Pricing at time of writing: OpenAI tts-1 $15 / 1M chars; gpt-4o-mini-tts ≈ $0.015 per minute of audio (~$0.6 / 1M text tokens + $12 / 1M audio tokens); ElevenLabs flash v2.5 = 0.5 credits per char (plan-dependent, roughly $0.05–0.10 per 1k chars on Creator/Pro).',
    '',
    '| character | engine | clip | ttfb ms | total ms | chars | note |',
    '|---|---|---|---:|---:|---:|---|',
    ...results.map((r) =>
      `| ${r.id} | ${r.engine} | ${r.label} | ${r.ttfbMs?.toFixed(0) ?? ''} | ${r.totalMs?.toFixed(0) ?? ''} | ${r.chars ?? ''} | ${r.error ? `HTTP ${r.error}` : r.note ?? (r.voiceId ? `voice_id ${r.voiceId}` : '')} |`),
    '',
    'To promote a winner: OpenAI → CHARACTER_TTS in supabase/functions/tts-stream/index.ts (voice + instructions); ElevenLabs → add the provider branch with the voice_id above.',
  ];
  await writeFile(path.join(OUT, 'results.md'), lines.join('\n'));
  console.log(`\nWrote ${path.join(OUT, 'results.md')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
