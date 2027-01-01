import { NextResponse } from "next/server";

import { claimToken, findToken } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" && body.token.length <= 200 ? body.token : "";

  try {
    const record = token ? await findToken(prisma, token, "EMAIL_VERIFICATION") : null;
    const verified =
      record !== null &&
      (await prisma.$transaction(async (tx) => {
        if (!(await claimToken(tx, record.id))) return false;
        await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
        return true;
      }));

    if (!verified) {
      return NextResponse.json(
        { error: "This link is invalid or has expired. Open your wallet to send a new one." },
        { status: 400 },
      );
    }
    return NextResponse.json({ verified: true });
  } catch (error) {
    console.error("[auth/verify-email] Failed", error);
    return NextResponse.json({ error: "Unable to confirm your email right now. Please try again." }, { status: 500 });
  }
}
