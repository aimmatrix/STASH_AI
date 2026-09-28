/**
 * notify-friend-request-reminder's rules (supabase/functions/_shared/
 * friendRequestReminderLogic.ts): one reminder, 48 hours after the request,
 * never past 30 days, never to or from an internal account, deduped under a
 * key that keeps the email transactional, and a push in every app language.
 */
import fs from 'fs';
import path from 'path';
import {
    FRIEND_REQUEST_REMINDER_PUSH_COPY,
    friendRequestReminderTouchKey,
    isReminderDue,
    recipientGreetingName,
    renderFriendRequestReminderEmail,
    renderFriendRequestReminderPush,
    reminderWindow,
    senderDisplayName,
    type ReminderPerson,
    type ReminderRequest,
} from '../supabase/functions/_shared/friendRequestReminderLogic';
import { classifyEmailTouch } from '../supabase/functions/_shared/emailPolicy';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-09-30T10:40:00Z');

const person = (id: string, over: Partial<ReminderPerson> = {}): ReminderPerson => ({
    id, username: id, nickname: null, full_name: null, language: null, is_internal: false, ...over,
});
const request = (hoursAgo: number, over: Partial<ReminderRequest> = {}): ReminderRequest => {
    const created = new Date(NOW - hoursAgo * HOUR).toISOString();
    return {
        id: 'req-1',
        sender_id: 'sam',
        recipient_id: 'priya',
        status: 'pending',
        created_at: created,
        updated_at: created,
        ...over,
    };
};

describe('which requests are owed a reminder', () => {
    const sam = person('sam');
    const priya = person('priya');

    it('waits 48 hours', () => {
        expect(isReminderDue(request(47), sam, priya, NOW)).toBe(false);
        expect(isReminderDue(request(48), sam, priya, NOW)).toBe(true);
    });

    it('leaves requests older than 30 days alone', () => {
        expect(isReminderDue(request(30 * 24), sam, priya, NOW)).toBe(true);
        expect(isReminderDue(request(30 * 24 + 1), sam, priya, NOW)).toBe(false);
    });

    it('only reminds about a request that is still pending', () => {
        expect(isReminderDue(request(72, { status: 'accepted' }), sam, priya, NOW)).toBe(false);
        expect(isReminderDue(request(72, { status: 'rejected' }), sam, priya, NOW)).toBe(false);
    });

    it('never reminds about a request re-sent after the recipient said no', () => {
        // send_friend_request revives a rejected row: pending again, fresh
        // updated_at, original created_at.
        const revived = request(10 * 24, { updated_at: new Date(NOW - 2 * HOUR).toISOString() });
        expect(isReminderDue(revived, sam, priya, NOW)).toBe(false);
        // A second of drift between the two stamps on insert is not a re-send.
        const created = new Date(NOW - 72 * HOUR);
        const fresh = request(72, { updated_at: new Date(created.getTime() + 1000).toISOString() });
        expect(isReminderDue(fresh, sam, priya, NOW)).toBe(true);
    });

    it('never involves an internal or test account, on either side', () => {
        expect(isReminderDue(request(72), person('sam', { is_internal: true }), priya, NOW)).toBe(false);
        expect(isReminderDue(request(72), sam, person('priya', { is_internal: true }), NOW)).toBe(false);
        expect(isReminderDue(request(72), undefined, priya, NOW)).toBe(false);
    });

    it('queries the same window the rule enforces', () => {
        const { oldestIso, newestIso } = reminderWindow(NOW);
        expect(Date.parse(newestIso)).toBe(NOW - 48 * HOUR);
        expect(Date.parse(oldestIso)).toBe(NOW - 30 * 24 * HOUR);
    });
});

describe('dedupe key', () => {
    it('is per request and separate from the request email', () => {
        expect(friendRequestReminderTouchKey('abc')).toBe('friend_request:abc:reminder');
        expect(friendRequestReminderTouchKey('abc')).not.toBe('friend_request:abc');
    });

    it('keeps the reminder email transactional, so the marketing cap never eats it', () => {
        expect(classifyEmailTouch(friendRequestReminderTouchKey('abc'))).toBe('transactional');
        const sql = fs.readFileSync(
            path.join(__dirname, '../supabase/migrations/20260923100400_lifecycle_messages_email_class.sql'),
            'utf8',
        );
        expect(sql).toContain("starts_with(p_touch_key, 'friend_request:')");
    });
});

describe('push copy', () => {
    it('names the sender by @handle like the request push, else by name', () => {
        expect(senderDisplayName({ username: 'sam_k', nickname: 'Sammy', full_name: 'Sam Khan' })).toBe('@sam_k');
        expect(senderDisplayName({ username: null, nickname: 'Sammy', full_name: 'Sam Khan' })).toBe('Sammy');
        expect(senderDisplayName({ username: null, nickname: null, full_name: 'Sam Khan' })).toBe('Sam');
        expect(senderDisplayName({ username: null, nickname: '  ', full_name: null })).toBe('Someone');
    });

    it('greets the recipient by nickname first, like the request email', () => {
        expect(recipientGreetingName({ nickname: 'Pri', full_name: 'Priya Shah' })).toBe('Pri');
        expect(recipientGreetingName({ nickname: null, full_name: 'Priya Shah' })).toBe('Priya');
        expect(recipientGreetingName({ nickname: null, full_name: null })).toBeNull();
    });

    it('keeps the email a plain service message', () => {
        const email = renderFriendRequestReminderEmail('@sam_k', null);
        expect(email.subject).toBe('Reminder: @sam_k sent you a friend request');
        expect(email.heading).toBe('A friend request is waiting for you.');
        expect(email.paragraphs).toEqual(['Hi there, @sam_k wants to be friends with you on Stash, and the request is still open.']);
        expect(renderFriendRequestReminderEmail('@sam_k', 'Pri').paragraphs[0]).toMatch(/^Hi Pri, /);
    });

    it('keeps an Arabic title right to left even when it opens with a Latin @handle', () => {
        expect(renderFriendRequestReminderPush('ar', '@sam_k').title.startsWith('\u200F@sam_k')).toBe(true);
    });

    it('has every app language, each keeping {name} in the title', () => {
        for (const code of ['en', ...SUPPORTED_LANGUAGE_CODES]) {
            const copy = FRIEND_REQUEST_REMINDER_PUSH_COPY[code];
            expect(copy).toBeDefined();
            expect(copy.title).toContain('{name}');
            expect(copy.body.length).toBeGreaterThan(0);
        }
    });

    it('renders in the recipient language, English when unknown', () => {
        expect(renderFriendRequestReminderPush('de', '@sam_k').title).toBe('@sam_k wartet auf dich');
        expect(renderFriendRequestReminderPush('fr-FR', '@sam_k').title).toBe('@sam_k attend ta réponse');
        expect(renderFriendRequestReminderPush(null, '@sam_k')).toEqual({
            title: '@sam_k is waiting for you',
            body: 'Tap to accept their friend request.',
        });
        expect(renderFriendRequestReminderPush('pt', '@sam_k').title).toBe('@sam_k is waiting for you');
    });
});

describe('wiring', () => {
    const root = path.join(__dirname, '..');

    it('is a cron function: no JWT, derived bearer, daily job', () => {
        const config = fs.readFileSync(path.join(root, 'supabase/config.toml'), 'utf8');
        expect(config).toMatch(/\[functions\.notify-friend-request-reminder\]\nenabled = true\nverify_jwt = false/);
        const fn = fs.readFileSync(path.join(root, 'supabase/functions/notify-friend-request-reminder/index.ts'), 'utf8');
        expect(fn).toContain("assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN)");
        expect(fn).toContain('isPushSendableHour');
        const migration = fs.readdirSync(path.join(root, 'supabase/migrations'))
            .find((f) => f.endsWith('_notify_friend_request_reminder_cron.sql'));
        expect(migration).toBeDefined();
        const sql = fs.readFileSync(path.join(root, 'supabase/migrations', migration!), 'utf8');
        expect(sql).toContain("public.cron_bearer('notify-friend-request-reminder')");
    });

    it('sends the push data the app already routes to Friends', () => {
        const fn = fs.readFileSync(path.join(root, 'supabase/functions/notify-friend-request-reminder/index.ts'), 'utf8');
        expect(fn).toContain("type: 'friend_request'");
        const layout = fs.readFileSync(path.join(root, 'app/_layout.tsx'), 'utf8');
        expect(layout).toContain("data.type === 'friend_request'");
    });
});
