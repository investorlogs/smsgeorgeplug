import { after, NextResponse } from "next/server";
import { z } from "zod";

import { sendPasswordResetEmail } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";
import { clientIp, withinLimits } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }
  const { email } = parsed.data;

  try {
    const allowed = await withinLimits([
      { name: "forgot-email", id: email, max: 3, windowSeconds: 3600 },
      { name: "forgot-ip", id: clientIp(request), max: 30, windowSeconds: 3600 },
    ]);
    if (!allowed) {
      return NextResponse.json({ error: "Too many requests. Please try again in an hour." }, { status: 429 });
    }
  } catch (error) {
    console.error("[auth/forgot-password] Failed", error);
    return NextResponse.json({ error: "Unable to send the email right now. Please try again." }, { status: 500 });
  }

  // Runs after the reply, so neither its text nor its speed reveals whether
  // the account exists.
  after(async () => {
    try {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
      if (user) await sendPasswordResetEmail(user);
    } catch (error) {
      console.error("[auth/forgot-password] Could not send email", error);
    }
  });

  return NextResponse.json({ sent: true });
}
