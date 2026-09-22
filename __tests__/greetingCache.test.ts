import { cachedGreetingAudio } from '../lib/voice/greetingCache';
import * as FileSystem from 'expo-file-system/legacy';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'cache/', getInfoAsync: jest.fn(), copyAsync: jest.fn(), moveAsync: jest.fn(), deleteAsync: jest.fn(),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: jest.fn(async (_algorithm, value) => encodeURIComponent(value)),
}));

const key = { text: 'Hello.', voice: 'onyx', model: 'tts-1', character: 'wise_shifu' };
beforeEach(() => {
  jest.clearAllMocks();
  (FileSystem.copyAsync as jest.Mock).mockResolvedValue(undefined);
  (FileSystem.moveAsync as jest.Mock).mockResolvedValue(undefined);
  (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);
});
const cachedPath = () => (FileSystem.getInfoAsync as jest.Mock).mock.calls[0][0] as string;
it('replays a disposable copy without synthesis', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true, size: 100 });
  const synth = jest.fn();
  const path = await cachedGreetingAudio(key, synth);
  expect(path).toContain('stash-tts-');
  expect(synth).not.toHaveBeenCalled();
  expect(FileSystem.copyAsync).toHaveBeenCalledWith(expect.objectContaining({ to: path }));
});
it('synthesizes and saves a missing or evicted greeting', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: false });
  const synth = jest.fn().mockResolvedValue('fresh.mp3');
  expect(await cachedGreetingAudio(key, synth)).toBe('fresh.mp3');
  expect(synth).toHaveBeenCalledTimes(1);
  // written beside the entry, then moved into place — never a partial entry
  const staged = (FileSystem.copyAsync as jest.Mock).mock.calls.find(([a]) => a.from === 'fresh.mp3')![0].to as string;
  expect(staged.startsWith(cachedPath())).toBe(true);
  expect(staged).not.toBe(cachedPath());
  expect(FileSystem.moveAsync).toHaveBeenCalledWith({ from: staged, to: cachedPath() });
});
it('REGRESSION: an entry that exists but cannot be copied out is replaced, not served forever', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true, size: 12 });
  (FileSystem.copyAsync as jest.Mock).mockImplementation(async ({ from }) => {
    if (from !== 'fresh.mp3') throw new Error('unreadable entry');
  });
  const synth = jest.fn().mockResolvedValue('fresh.mp3');
  expect(await cachedGreetingAudio(key, synth)).toBe('fresh.mp3');
  expect(synth).toHaveBeenCalledTimes(1);
  // overwritten in place by the move — never deleted first (no window without an entry)
  expect(FileSystem.deleteAsync).not.toHaveBeenCalledWith(cachedPath(), expect.anything());
  expect(FileSystem.moveAsync).toHaveBeenCalledWith(expect.objectContaining({ to: cachedPath() }));
});
it('a failed staging write leaves no entry and no staging file behind', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: false });
  (FileSystem.copyAsync as jest.Mock).mockRejectedValue(new Error('disk full'));
  expect(await cachedGreetingAudio(key, async () => 'fresh.mp3')).toBe('fresh.mp3');
  expect(FileSystem.moveAsync).not.toHaveBeenCalled();
  const [[deleted]] = (FileSystem.deleteAsync as jest.Mock).mock.calls;
  expect(String(deleted)).toMatch(/\.tmp$/);
});
it('separates characters, translated text, and voice versions', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: false });
  const synth = jest.fn().mockResolvedValue('fresh.mp3');
  for (const variant of [key, { ...key, character: 'african_mum' }, { ...key, text: 'Bonjour.' }, { ...key, model: 'new-model' }]) {
    await cachedGreetingAudio(variant, synth);
  }
  const paths = (FileSystem.getInfoAsync as jest.Mock).mock.calls.map(([path]) => path);
  expect(new Set(paths).size).toBe(4);
});
it('still plays when the cache cannot be written', async () => {
  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: false });
  (FileSystem.copyAsync as jest.Mock).mockRejectedValue(new Error('disk full'));
  expect(await cachedGreetingAudio(key, async () => 'fresh.mp3')).toBe('fresh.mp3');
});
