-- Match the names and defaults declared in schema.prisma.
ALTER TYPE "Role" RENAME TO "UserRole";

ALTER TABLE "User" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "PlatformSettings" ALTER COLUMN "updatedAt" DROP DEFAULT;
