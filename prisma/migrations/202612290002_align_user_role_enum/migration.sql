-- Create the Prisma Role enum only if it is missing.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'Role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');
  END IF;
END
$$;

-- Convert both legacy enum/text columns to text before normalizing values.
ALTER TABLE "User"
ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
ALTER COLUMN "role" TYPE text
USING ("role"::text);

-- Preserve existing users while normalizing legacy role values.
UPDATE "User"
SET "role" = 'ADMIN'
WHERE lower(trim("role")) = 'admin';

UPDATE "User"
SET "role" = 'USER'
WHERE "role" IS NULL
   OR lower(trim("role")) NOT IN ('user', 'admin');

-- Convert the existing role column to Prisma's Role enum.
ALTER TABLE "User"
ALTER COLUMN "role" TYPE "Role"
USING (upper(trim("role"))::"Role");

ALTER TABLE "User"
ALTER COLUMN "role" SET DEFAULT 'USER';
