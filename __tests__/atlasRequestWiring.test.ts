/**
 * Wiring guard for the Atlas screen (no render harness: 6k-line screen).
 * R9: one request id per logical message, reused by tap-to-retry, settled
 * exactly where the memory turn ref settles (reply arrived / final failure).
 * Flag hand-offs ask the server for no affordability card.
 */
import fs from 'fs';
import path from 'path';

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');
const count = (needle: string) => SRC.split(needle).length - 1;

describe('Atlas request id wiring', () => {
    it('mints ids from one store keyed by message + conversation', () => {
        expect(SRC).toContain('const atlasRequestIds = useRef(createTurnRefStore(() => newAtlasRequestId()));');
        expect(SRC).toContain('requestId: atlasRequestIds.current.refFor(userMessage, convId),');
    });

    it('settles the id exactly where the memory ref settles, so a retryable failure keeps it', () => {
        expect(count('atlasRequestIds.current.settle(userMessage, convId);')).toBe(2);
        expect(count('memoryTurnRefs.current.settle(userMessage, convId);')).toBe(2);
        const retryBlock = SRC.slice(SRC.indexOf('if (!retryable) {'), SRC.indexOf('if (!retryable) {') + 220);
        expect(retryBlock).toContain('atlasRequestIds.current.settle(userMessage, convId);');
    });

    it('a Solon flag turn asks for no affordability card', () => {
        expect(SRC).toContain('affordability: affordabilityAllowedForIntent(turnIntentId),');
    });
});
