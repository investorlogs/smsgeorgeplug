import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { createSessionToken, SESSION_COOKIE, SESSION_DURATION_SECONDS } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clearLimit, clientIp, withinLimits, type Limit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").transform((value) => value.toLowerCase()),
  password: z.string().min(1, "Password is required"),
});

function redactLoginError(value: string): string {
  let redacted = value.replace(/\bpostgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@");
  redacted = redacted.replace(/\b(password|secret|token|api[_-]?key)\s*[=:]\s*[^,\s]+/gi, "$1=[REDACTED]");

  for (const secret of [
    process.env.DATABASE_URL,
    process.env.NEXTAUTH_SECRET,
    process.env.AUTH_SECRET,
    process.env.FIVESIM_API_KEY,
    process.env.FLUTTERWAVE_SECRET_KEY,
    process.env.FLUTTERWAVE_SECRET_HASH,
    process.env.RESEND_API_KEY,
    process.env.VERCEL_OIDC_TOKEN,
  ]) {
    if (secret) redacted = redacted.replaceAll(secret, "[REDACTED]");
  }

  return redacted;
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login details" },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;
    const ip = clientIp(request);
    const perVisitor: Limit = { name: "login", id: `${email}|${ip}`, max: 8, windowSeconds: 15 * 60 };
    // The wider limits are generous because many customers can share one mobile IP.
    const allowed = await withinLimits([
      perVisitor,
      { name: "login-ip", id: ip, max: 60, windowSeconds: 15 * 60 },
      { name: "login-email", id: email, max: 50, windowSeconds: 60 * 60 },
    ]);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait 15 minutes or reset your password." },
        { status: 429 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
        sessionVersion: true,
      },
    });

    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    await clearLimit(perVisitor);

    const token = await createSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name ?? user.email,
      version: user.sessionVersion,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
    });

    return response;
  } catch (error) {
    const failure = error && typeof error === "object"
      ? error as { code?: string; name?: string; message?: string; stack?: string }
      : {};
    const errorDetails = {
      name: failure.name ?? "UnknownError",
      message: redactLoginError(failure.message ?? String(error)),
      code: failure.code,
      stack: failure.stack ? redactLoginError(failure.stack) : undefined,
      environment: {
        hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
        hasNextAuthSecret: Boolean(process.env.NEXTAUTH_SECRET?.trim()),
        hasAuthSecret: Boolean(process.env.AUTH_SECRET?.trim()),
      },
    };
    console.error("LOGIN_SERVER_ERROR:", errorDetails);

    const configurationFailure =
      (!process.env.NEXTAUTH_SECRET?.trim() && !process.env.AUTH_SECRET?.trim()) ||
      failure.name?.startsWith("PrismaClient") === true ||
      failure.code?.startsWith("P") === true ||
      /NEXTAUTH_SECRET|AUTH_SECRET|DATABASE_URL/i.test(failure.message ?? "");

    return NextResponse.json(
      {
        error: configurationFailure
          ? "Server configuration error. Please contact support."
          : "Unable to sign in right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
