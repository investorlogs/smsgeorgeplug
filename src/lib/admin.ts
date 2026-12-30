import "server-only";

import { getCurrentSession } from "@/lib/session";

export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!session) return { session: null, responseStatus: 401 as const };
  if (session.role !== "ADMIN") return { session, responseStatus: 403 as const };
  return { session, responseStatus: null };
}
