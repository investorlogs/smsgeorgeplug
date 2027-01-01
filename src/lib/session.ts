import "server-only";

import { cookies } from "next/headers";

import { SESSION_COOKIE, verifySessionToken, type SessionPayload } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Reads the signed cookie only. Use for display, never to protect data.
export async function getCookieSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token) : null;
}

// Also checks the account, so deleted users and sessions from before a password
// reset are rejected, and the role is always current.
export async function getCurrentSession(): Promise<SessionPayload | null> {
  const session = await getCookieSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { role: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== session.version) return null;
  return { ...session, role: user.role };
}
