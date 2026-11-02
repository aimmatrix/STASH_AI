/**
 * delete-user's choice of which of a deleting user's own uploads to erase
 * (supabase/functions/delete-user/storageErase.ts): personal proofs always go;
 * goal attachments stay only while the goal is shared with people who remain.
 */
import { goalIdsToCheck, storagePathsToErase } from '../supabase/functions/delete-user/storageErase';

const SHARED = 'aaaaaaaa-1111-4111-8111-111111111111';
const SOLO = 'bbbbbbbb-2222-4222-8222-222222222222';

const OBJECTS = [
    { bucket_id: 'split-bill-proofs', name: 'bill-1/participant-1/proof.jpg' },
    { bucket_id: 'family-chore-proofs', name: 'chore-1/photo.jpg' },
    { bucket_id: 'summer-proofs', name: 'week-1/proof.png' },
    { bucket_id: 'goal-chat-attachments', name: `${SHARED}/msg-1.jpg` },
    { bucket_id: 'goal-journal-attachments', name: `${SOLO}/entry-1.jpg` },
    { bucket_id: 'goal-chat-attachments', name: 'not-a-goal-id/odd.jpg' },
    { bucket_id: 'avatars', name: 'uid/avatar.jpg' },
    { bucket_id: 'some-new-bucket', name: 'x/y.jpg' },
];

describe('storagePathsToErase', () => {
    const erase = storagePathsToErase(OBJECTS, new Set([SHARED]));

    it('erases every personal proof the user uploaded', () => {
        expect(erase.get('split-bill-proofs')).toEqual(['bill-1/participant-1/proof.jpg']);
        expect(erase.get('family-chore-proofs')).toEqual(['chore-1/photo.jpg']);
        expect(erase.get('summer-proofs')).toEqual(['week-1/proof.png']);
    });

    it("keeps a shared goal's history and erases uploads nobody else shares", () => {
        expect(erase.get('goal-chat-attachments')).toEqual(['not-a-goal-id/odd.jpg']);
        expect(erase.get('goal-journal-attachments')).toEqual([`${SOLO}/entry-1.jpg`]);
    });

    it('leaves avatars (handled by prefix) and unknown buckets alone', () => {
        expect(erase.has('avatars')).toBe(false);
        expect(erase.has('some-new-bucket')).toBe(false);
    });

    it('only asks about goal ids from goal-attachment buckets', () => {
        expect(goalIdsToCheck(OBJECTS).sort()).toEqual([SHARED, SOLO].sort());
    });

    it('keeps every goal attachment when all their goals are shared', () => {
        const all = storagePathsToErase(OBJECTS.filter((o) => o.name.startsWith(SHARED)), new Set([SHARED]));
        expect(all.size).toBe(0);
    });
});
