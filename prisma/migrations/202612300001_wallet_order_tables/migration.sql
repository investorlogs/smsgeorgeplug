-- Create missing enums required by the live Prisma schema.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'WalletTransactionType' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "WalletTransactionType" AS ENUM ('DEPOSIT', 'ORDER_DEBIT', 'REFUND');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'WalletTransactionStatus' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "WalletTransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'NumberOrderStatus' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "NumberOrderStatus" AS ENUM ('PENDING_CODE', 'COMPLETED', 'CANCELLED', 'EXPIRED');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "WalletTransaction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" "WalletTransactionType" NOT NULL,
  "amountKobo" INTEGER NOT NULL,
  "reference" TEXT NOT NULL,
  "status" "WalletTransactionStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WalletTransaction_reference_key" UNIQUE ("reference"),
  CONSTRAINT "WalletTransaction_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "WalletTransaction_userId_idx"
ON "WalletTransaction"("userId");

CREATE TABLE IF NOT EXISTS "NumberOrder" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "phoneNumber" TEXT NOT NULL,
  "providerOrderId" TEXT NOT NULL,
  "code" TEXT,
  "vendorCostUsd" DOUBLE PRECISION NOT NULL,
  "vendorCostNgnKobo" INTEGER NOT NULL,
  "profitKobo" INTEGER NOT NULL,
  "totalChargedKobo" INTEGER NOT NULL,
  "status" "NumberOrderStatus" NOT NULL DEFAULT 'PENDING_CODE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NumberOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NumberOrder_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "NumberOrder_userId_idx" ON "NumberOrder"("userId");
CREATE INDEX IF NOT EXISTS "NumberOrder_providerOrderId_idx" ON "NumberOrder"("providerOrderId");

CREATE TABLE IF NOT EXISTS "AdminProfitLedger" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "vendorCostNgnKobo" INTEGER NOT NULL,
  "profitEarnedKobo" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminProfitLedger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminProfitLedger_orderId_key" UNIQUE ("orderId"),
  CONSTRAINT "AdminProfitLedger_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "NumberOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
