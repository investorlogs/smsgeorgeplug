-- Create the live pricing settings table if it is missing.
CREATE TABLE IF NOT EXISTS "PlatformSettings" (
  "id" TEXT NOT NULL,
  "usdToNgnRate" INTEGER NOT NULL,
  "profitMarkupKobo" INTEGER NOT NULL DEFAULT 100000,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformSettings_pkey" PRIMARY KEY ("id")
);

-- Seed one settings row only when the table is empty.
INSERT INTO "PlatformSettings" ("id", "usdToNgnRate", "profitMarkupKobo", "updatedAt")
SELECT 'default', 1600, 100000, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "PlatformSettings");
