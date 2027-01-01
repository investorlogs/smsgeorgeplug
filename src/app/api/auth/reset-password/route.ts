import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";

import { claimToken, findToken } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";
import { clientIp, withinLimits } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

const INVALID_LINK = "This link is invalid or has expired. Please request a new one.";

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues.find((item) => item.path[0] === "password");
    return NextResponse.json({ error: issue?.message ?? INVALID_LINK }, { status: 400 });
  }
  const { token, password } = parsed.data;

  try {
    if (!(await withinLimits([{ name: "reset-ip", id: clientIp(request), max: 30, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const record = await findToken(prisma, token, "PASSWORD_RESET");
    if (!record) return NextResponse.json({ error: INVALID_LINK }, { status: 400 });
    if (record.user.role === "ADMIN" && password.length < 12) {
      return NextResponse.json({ error: "Admin passwords must be at least 12 characters" }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const changed = await prisma.$transaction(async (tx) => {
      if (!(await claimToken(tx, record.id))) return false;
      await tx.user.update({
        where: { id: record.userId },
        // The link reached this inbox, so it also proves the email address.
        data: { passwordHash, emailVerifiedAt: new Date(), sessionVersion: { increment: 1 } },
      });
      return true;
    });

    if (!changed) return NextResponse.json({ error: INVALID_LINK }, { status: 400 });
    return NextResponse.json({ changed: true });
  } catch (error) {
    console.error("[auth/reset-password] Failed", error);
    return NextResponse.json({ error: "Unable to change your password right now. Please try again." }, { status: 500 });
  }
}
