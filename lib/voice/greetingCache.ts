import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';

// Only fixed public greetings belong here, never financial replies. Bump the
// version when server voice mappings change. Text includes the language.
// v2 (2026-09-23): tts-stream speaks plain Solon ('onyx') through ElevenLabs,
// so a v1 greeting would open the call in the old OpenAI voice.
// v3 (2026-10-13): tts-stream pins the language. A greeting that an accented
// character voice once read in Mandarin was cached on-device for good, so v2
// entries are dropped rather than replayed.
const VERSION = 'v3';
let sequence = 0;

export async function cachedGreetingAudio(
    key: { text: string; voice: string; model: string; character: string },
    synthesize: () => Promise<string>,
): Promise<string> {
    const root = FileSystem.cacheDirectory;
    if (!root) return synthesize();
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([VERSION, key.character, key.voice, key.model, key.text]));
    const cached = `${root}solon-greeting-${digest}.mp3`;
    // Playback owns a disposable copy. Stop/interrupt must never delete the
    // reusable original, and cache eviction must be an ordinary cache miss.
    try {
        const info = await FileSystem.getInfoAsync(cached);
        if (info.exists && !info.isDirectory && info.size > 0) {
            const copy = `${root}stash-tts-${Date.now()}-greeting-${sequence++}.mp3`;
            await FileSystem.copyAsync({ from: cached, to: copy });
            return copy;
        }
    } catch { /* cache unavailable: synthesize normally */ }
    const fresh = await synthesize();
    // Promote atomically: write beside the entry, then move into place, so an
    // interrupted copy (app killed, disk full) can never leave a truncated file
    // that would otherwise be served forever. moveAsync replaces an existing
    // destination on both platforms, so an entry that could not be copied out
    // is overwritten with no window in which the old one is already gone.
    const staging = `${cached}.${Date.now()}-${sequence++}.tmp`;
    try {
        await FileSystem.copyAsync({ from: fresh, to: staging });
        await FileSystem.moveAsync({ from: staging, to: cached });
    } catch {
        // caching must never prevent playback; leave no staging file behind
        try { await FileSystem.deleteAsync(staging, { idempotent: true }); } catch { /* noop */ }
    }
    return fresh;
}
