import { NextResponse } from "next/server";

import { sendVerificationEmail } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";
import { withinLimits } from "@/lib/rate-limit";
import { getCurrentSession } from "@/lib/session";

export async function POST() {
  try {
    const session = await getCurrentSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.sub },
      select: { id: true, email: true, emailVerifiedAt: true },
    });
    if (user.emailVerifiedAt) return NextResponse.json({ sent: false, verified: true });

    if (!(await withinLimits([{ name: "verify-user", id: user.id, max: 3, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many emails sent. Please try again in an hour." }, { status: 429 });
    }

    await sendVerificationEmail(user);
    return NextResponse.json({ sent: true });
  } catch (error) {
    console.error("[auth/resend-verification] Failed", error);
    return NextResponse.json({ error: "Unable to send the email right now. Please try again." }, { status: 500 });
  }
}
