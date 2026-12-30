import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function isPlaceholderDatabaseUrl(url: string | undefined): boolean {
  if (!url) return true;

  const lowerUrl = url.toLowerCase();
  return (
    lowerUrl.includes("://user:") ||
    lowerUrl.includes("@host:") ||
    lowerUrl.includes("//user:password") ||
    lowerUrl.includes("@host/")
  );
}

function readDatabaseUrlFromFile(fileName: string): string | undefined {
  try {
    const contents = readFileSync(
      join(/* turbopackIgnore: true */ process.cwd(), fileName),
      "utf8"
    );
    const match = contents.match(/^DATABASE_URL\s*=\s*(.+)$/m);
    if (!match) return undefined;

    return match[1].trim().replace(/^['"]|['"]$/g, "");
  } catch {
    return undefined;
  }
}

function resolveDatabaseUrl(): string | undefined {
  const processUrl = process.env.DATABASE_URL;
  if (!isPlaceholderDatabaseUrl(processUrl)) return processUrl;

  const envFileUrl = readDatabaseUrlFromFile(".env");
  if (!isPlaceholderDatabaseUrl(envFileUrl)) return envFileUrl;

  return undefined;
}

const datasourceUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    ...(datasourceUrl ? { datasourceUrl } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
