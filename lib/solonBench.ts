// lib/solonBench.ts
// Client helper for the Solon voice-AI bench (dev screen at /solon-bench).
// Records a single audio clip via expo-av, sends it to each provider's edge
// function, and returns latency + cost metrics so we can compare them.

import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';

import { getFunctionAuthHeaders } from './functionAuth';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export type BenchProvider = 'openai' | 'gemini' | 'groq' | 'elevenlabs';

export const BENCH_PROVIDERS: { id: BenchProvider; label: string; subtitle: string }[] = [
    { id: 'openai',     label: 'OpenAI',     subtitle: 'whisper-1 · gpt-4o-mini · tts-1' },
    { id: 'gemini',     label: 'Gemini',     subtitle: 'flash audio→json · flash-tts' },
    { id: 'groq',       label: 'Groq',       subtitle: 'whisper-turbo · llama 3.3 70B · tts-1*' },
    { id: 'elevenlabs', label: 'ElevenLabs', subtitle: 'scribe · gemini flash · turbo v2.5' },
];

export interface BenchResult {
    audio_base64: string;
    audio_mime: string;
    transcript_in: string;
    transcript_out: string;
    ms_stt: number;
    ms_llm: number;
    ms_tts: number;
    ms_total: number;
    cost_usd: number;
    model_chain: string;
    input_audio_sec?: number;
    input_tokens?: number;
    output_tokens?: number;
    // Client-side: includes the network round-trip on top of ms_total reported by the server.
    ms_wall_clock?: number;
}

let activeRecording: Audio.Recording | null = null;

export async function ensureMicPermission(): Promise<boolean> {
    const { status } = await Audio.requestPermissionsAsync();
    return status === 'granted';
}

export async function startBenchRecording(): Promise<void> {
    if (activeRecording) throw new Error('Recording already in progress');
    const ok = await ensureMicPermission();
    if (!ok) throw new Error('Microphone permission is required.');

    await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
    });

    const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
    );
    activeRecording = recording;
}

export async function stopBenchRecording(): Promise<{ uri: string; durationMs: number }> {
    const rec = activeRecording;
    activeRecording = null;
    if (!rec) return { uri: '', durationMs: 0 };

    const uri = rec.getURI() ?? '';
    const status = await rec.stopAndUnloadAsync();
    const durationMs = status.durationMillis ?? 0;
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
    return { uri, durationMs };
}

export async function cancelBenchRecording(): Promise<void> {
    try {
        await stopBenchRecording();
    } catch {
        activeRecording = null;
    }
}

export async function readClipAsBase64(uri: string): Promise<string> {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

/**
 * Run a single bench call for one provider. Caller has the audio clip already
 * recorded; we send the same base64 payload to each provider's edge function.
 *
 * `mime_type` defaults to audio/mp4 since expo-av records m4a/AAC inside an
 * MP4 container, which is what every provider's STT endpoint accepts.
 */
export async function runBench(
    provider: BenchProvider,
    audio_base64: string,
    mime_type: string = 'audio/mp4',
): Promise<BenchResult> {
    const fn = `solon-bench-${provider}`;
    const t0 = Date.now();
    const auth = await getFunctionAuthHeaders();

    const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
        method: 'POST',
        headers: {
            ...auth,
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json',
            'x-client-info': 'stash-ai-solon-bench',
        },
        body: JSON.stringify({ audio_base64, mime_type }),
    });

    const raw = await res.text();
    let payload: BenchResult & { error?: string };
    try {
        payload = JSON.parse(raw);
    } catch {
        throw new Error(`${provider}: invalid JSON response (${res.status})`);
    }
    if (!res.ok || payload.error) {
        throw new Error(payload.error || `${provider} failed (${res.status})`);
    }
    payload.ms_wall_clock = Date.now() - t0;
    return payload;
}

/**
 * Write the response audio to a temp file so expo-av can play it back —
 * Audio.Sound does not reliably load `data:` URIs on iOS.
 */
export async function writeResponseAudio(
    provider: BenchProvider,
    base64: string,
    mime: string,
): Promise<string> {
    const ext = mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'audio';
    const path = `${FileSystem.cacheDirectory}solon-bench-${provider}.${ext}`;
    await FileSystem.writeAsStringAsync(path, base64, { encoding: FileSystem.EncodingType.Base64 });
    return path;
}
