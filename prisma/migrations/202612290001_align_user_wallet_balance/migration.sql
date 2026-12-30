-- Preserve existing users and add the required wallet balance with a safe default.
ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "walletBalanceKobo" INTEGER NOT NULL DEFAULT 0;
