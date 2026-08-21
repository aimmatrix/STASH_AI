import { readFileSync } from 'fs';
import { join } from 'path';

describe('Recent Activity recorded order migration', () => {
    const migration = readFileSync(
        join(__dirname, '../supabase/migrations/20260818130000_record_activity_insertion_time.sql'),
        'utf8',
    ).toLowerCase();

    it('captures insertion time from the database clock', () => {
        expect(migration).toMatch(
            /alter column recorded_at set default clock_timestamp\(\)/,
        );
        expect(migration).toMatch(
            /on public\.transactions \(user_id, recorded_at desc\)/,
        );
    });

    it('keeps the activity view behind underlying-table RLS', () => {
        expect(migration).toMatch(
            /alter view public\.user_activity_feed set \(security_invoker = true\);/,
        );
    });

    it('updates the wallet and writes a balance-neutral ledger row atomically', () => {
        const functionBody = migration.slice(
            migration.indexOf('create or replace function public.set_manual_wallet_balance_with_adjustment'),
            migration.indexOf('revoke all on function public.set_manual_wallet_balance_with_adjustment'),
        );

        expect(functionBody).toMatch(/from public\.profiles\s+where id = p_user_id\s+for update;/);
        expect(functionBody).toMatch(/update public\.profiles/);
        expect(functionBody).toMatch(/insert into public\.transactions/);
        expect(functionBody).toMatch(/'transfer'/);
    });
});

