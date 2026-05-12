-- ============================================================================
-- bank_accounts.card_color — optional user-chosen hex color for card art
-- ============================================================================
-- Used by BankCardArt to render a per-card gradient on both credit and debit
-- (manual-bank) accounts. NULL means "use the network/account-type default".
-- ============================================================================

ALTER TABLE bank_accounts
    ADD COLUMN IF NOT EXISTS card_color TEXT
        CHECK (card_color IS NULL OR card_color ~ '^#[0-9A-Fa-f]{6}$');

COMMENT ON COLUMN bank_accounts.card_color IS
    'Optional user-chosen hex color (e.g. #10B981) for the card-art hero. NULL falls back to the network/account-type default.';
