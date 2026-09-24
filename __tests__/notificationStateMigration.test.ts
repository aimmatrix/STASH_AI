/**
 * Static guards for the staged notification-state migration (W4,
 * 20260923100100). It is applied by name through MCP, never from this repo,
 * so this pins what lib/notificationPermission.ts syncNotificationStateToProfile
 * relies on: the CHECK list is exactly the client's state vocabulary (a new
 * client state would otherwise fail every write with 23514), the reminder
 * minutes stay inside a day, and `authenticated` holds the column UPDATE grant
 * (without it the client `.update().eq('id')` fails 42501).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

// lib/notificationPermission → lib/analytics → posthog-react-native, which
// cannot load under jest; only the constant is under test.
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({}));
jest.mock('../lib/analytics', () => ({ setPersonProps: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { NOTIFICATION_PERMISSION_STATES } from '../lib/notificationPermission';

const raw = readFileSync(
    join(__dirname, '../supabase/migrations/20260923100100_profiles_notification_state.sql'),
    'utf8',
);
// Executable SQL only: the header quotes the rollback and the live pull.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .map((line) => line.replace(/\s--\s.*$/, ''))
    .join('\n')
    .toLowerCase()
    .replace(/\s+/g, ' ');

describe('20260923100100_profiles_notification_state', () => {
    it('adds the three nullable columns, idempotently', () => {
        expect(sql).toContain('add column if not exists notification_state text');
        expect(sql).toContain('add column if not exists notification_state_at timestamptz');
        expect(sql).toContain('add column if not exists logging_reminder_minutes smallint');
        expect(sql).not.toMatch(/not null/);
    });

    it('the CHECK list equals NOTIFICATION_PERMISSION_STATES', () => {
        const match = /notification_state is null or notification_state in \(([^)]*)\)/.exec(sql);
        expect(match).not.toBeNull();
        const listed = match![1].split(',').map((v) => v.trim().replace(/^'|'$/g, ''));
        expect(listed.sort()).toEqual([...NOTIFICATION_PERMISSION_STATES].sort());
    });

    it('bounds the reminder minutes to one day', () => {
        expect(sql).toContain('logging_reminder_minutes is null or logging_reminder_minutes between 0 and 1439');
    });

    it('guards both CHECKs so a re-apply is a no-op', () => {
        expect(sql).toContain("where conname = 'profiles_notification_state_check'");
        expect(sql).toContain("where conname = 'profiles_logging_reminder_minutes_check'");
        expect(sql.match(/if not exists \( select 1 from pg_constraint/g)).toHaveLength(2);
    });

    it('grants the client column UPDATE on exactly the three columns', () => {
        expect(sql).toContain(
            'grant update (notification_state, notification_state_at, logging_reminder_minutes) on public.profiles to authenticated;',
        );
        // Never a table-wide grant, and nothing for anon.
        expect(sql).not.toMatch(/grant update on public\.profiles/);
        expect(sql).not.toMatch(/to anon\b/);
    });

    it('is additive only', () => {
        expect(sql).not.toMatch(/\bdrop\b/);
        expect(sql).not.toMatch(/\bupdate public\.profiles\b/);
        expect(sql).not.toMatch(/\bdelete from\b/);
    });
});
