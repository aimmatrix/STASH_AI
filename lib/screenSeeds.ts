// What a screen last showed, ready before it opens.
//
// Tabs mount the first time they are tapped, so a screen that starts from empty
// state and fetches paints its defaults first and then jumps to the real values:
// rows appear, cards resize, numbers change. The tab layout primes these from disk
// when it mounts, so each screen can take them synchronously for its first paint
// and refresh quietly behind them.
//
// Tiles live in lib/tileCache: per user, and swept on sign-out. The pet, bot and room
// seeds are per-user maps in memory, gone when the app closes.
import { primeStashBotMind } from '../hooks/useStashBot';
import { primeStashBotRoom } from '../hooks/useStashBotRoom';
import { primeStashPet } from '../hooks/useStashPet';
import { CHAT_PREVIEWS_TILE, PROFILE_SUMMARY_TILE, STASH_GOALS_TILE } from './screenSeedKeys';
import { primeCachedTiles } from './tileCache';

export function primeScreenSeeds(userId: string): void {
    void primeCachedTiles([PROFILE_SUMMARY_TILE, CHAT_PREVIEWS_TILE, STASH_GOALS_TILE], userId);
    void primeStashPet(userId);
    void primeStashBotMind(userId);
    void primeStashBotRoom(userId); // which layout Stash Bot opens in, so it never swaps after the first paint
}
