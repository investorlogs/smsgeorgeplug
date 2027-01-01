import "server-only";

import crypto from "node:crypto";
import type { AuthTokenType, Prisma } from "@prisma/client";

import { SITE_URL, sendLinkEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const RESET_MINUTES = 60;
const VERIFY_HOURS = 24;

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

// Only the hash is stored, so a database leak does not expose usable links.
// Issuing a link cancels the user's earlier links of the same type.
async function issueToken(userId: string, type: AuthTokenType, minutes: number): Promise<string> {
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, type } }),
    prisma.authToken.create({
      data: { userId, type, tokenHash: hash(token), expiresAt: new Date(Date.now() + minutes * 60 * 1000) },
    }),
  ]);
  return token;
}

export function findToken(tx: Prisma.TransactionClient, token: string, type: AuthTokenType) {
  return tx.authToken.findFirst({
    where: { tokenHash: hash(token), type, expiresAt: { gt: new Date() } },
    include: { user: { select: { role: true } } },
  });
}

// Deleting is what claims the token: only one request can succeed.
export async function claimToken(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  return (await tx.authToken.deleteMany({ where: { id } })).count === 1;
}

export async function sendVerificationEmail(user: { id: string; email: string }): Promise<void> {
  const token = await issueToken(user.id, "EMAIL_VERIFICATION", VERIFY_HOURS * 60);
  await sendLinkEmail({
    to: user.email,
    subject: "Confirm your GeorgePlug email",
    intro: "Confirm your email address to start adding money to your wallet.",
    action: "Confirm email",
    url: `${SITE_URL}/verify-email?token=${token}`,
    outro: `This link expires in ${VERIFY_HOURS} hours. If you did not create a GeorgePlug account, ignore this email.`,
  });
}

export async function sendPasswordResetEmail(user: { id: string; email: string }): Promise<void> {
  const token = await issueToken(user.id, "PASSWORD_RESET", RESET_MINUTES);
  await sendLinkEmail({
    to: user.email,
    subject: "Reset your GeorgePlug password",
    intro: "We received a request to reset your password.",
    action: "Choose a new password",
    url: `${SITE_URL}/reset-password?token=${token}`,
    outro: `This link works once and expires in ${RESET_MINUTES} minutes. If you did not ask for it, ignore this email and your password will stay the same.`,
  });
}
