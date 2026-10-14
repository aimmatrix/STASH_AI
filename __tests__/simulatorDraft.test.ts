import { clearSimulatorDraft, getSimulatorDraft, setSimulatorDraft } from '../lib/simulatorDraft';

beforeEach(() => clearSimulatorDraft());

describe('simulator draft store', () => {
    it('returns empty string when nothing is stored', () => {
        expect(getSimulatorDraft('a')).toBe('');
    });
    it('isolates drafts per user', () => {
        setSimulatorDraft('a', 'spend £50');
        setSimulatorDraft('b', 'spend £70');
        expect(getSimulatorDraft('a')).toBe('spend £50');
        expect(getSimulatorDraft('b')).toBe('spend £70');
        expect(getSimulatorDraft('c')).toBe('');
    });
    it('deletes the entry for empty or whitespace-only text', () => {
        setSimulatorDraft('a', 'spend £50');
        setSimulatorDraft('a', '   \n ');
        expect(getSimulatorDraft('a')).toBe('');
        setSimulatorDraft('a', 'x');
        setSimulatorDraft('a', '');
        expect(getSimulatorDraft('a')).toBe('');
    });
    it('caps stored text at 150 characters', () => {
        setSimulatorDraft('a', 'x'.repeat(400));
        expect(getSimulatorDraft('a')).toHaveLength(150);
    });
    it('clears one user or all users', () => {
        setSimulatorDraft('a', 'one');
        setSimulatorDraft('b', 'two');
        clearSimulatorDraft('a');
        expect(getSimulatorDraft('a')).toBe('');
        expect(getSimulatorDraft('b')).toBe('two');
        clearSimulatorDraft();
        expect(getSimulatorDraft('b')).toBe('');
    });
});
