import "server-only";

import crypto from "node:crypto";

import { prisma } from "@/lib/prisma";

export type Limit = { name: string; id: string; max: number; windowSeconds: number };

// Keys are hashed so the table never stores emails or IP addresses.
function keyFor({ name, id }: Limit): string {
  return `${name}:${crypto.createHash("sha256").update(id).digest("hex")}`;
}

// Counts one attempt against every limit. Returns false if any is exceeded.
// The counters live in the database because each server instance has its own memory.
export async function withinLimits(limits: Limit[]): Promise<boolean> {
  const counts = await Promise.all(
    limits.map(async (limit) => {
      const now = new Date();
      const resetAt = new Date(now.getTime() + limit.windowSeconds * 1000);
      const [row] = await prisma.$queryRaw<Array<{ count: number }>>`
        INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${keyFor(limit)}, 1, ${resetAt})
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
          "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
        RETURNING "count"`;
      return Number(row.count) <= limit.max;
    }),
  );
  return counts.every(Boolean);
}

export async function clearLimit(limit: Limit): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key: keyFor(limit) } });
}

// Vercel sets these headers itself, so visitors cannot choose their own value.
export function clientIp(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown"
  );
}
