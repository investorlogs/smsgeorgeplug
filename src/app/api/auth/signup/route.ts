import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { createSessionToken, SESSION_COOKIE, SESSION_DURATION_SECONDS } from "@/lib/auth";
import { sendVerificationEmail } from "@/lib/auth-tokens";
import { prisma } from "@/lib/prisma";
import { clientIp, withinLimits } from "@/lib/rate-limit";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").transform((value) => value.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

function isDatabaseConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; name?: string; message?: string };

  return (
    candidate.code === "P1001" ||
    candidate.code === "P1002" ||
    candidate.code === "P2024" ||
    candidate.name === "PrismaClientInitializationError" ||
    /can't reach database server|database server|connection.*refused|timed? out/i.test(candidate.message ?? "")
  );
}

function logSignupError(error: unknown) {
  if (process.env.NODE_ENV !== "development") return;

  if (error instanceof Error) {
    const extended = error as Error & {
      code?: string;
      meta?: unknown;
      clientVersion?: string;
      errorCode?: unknown;
    };

    console.error("[signup] Server error", {
      code: extended.code,
      meta: extended.meta,
      message: extended.message,
      stack: extended.stack,
      clientVersion: extended.clientVersion,
      errorCode: extended.errorCode,
    });
  } else {
    console.error("[signup] Server error", { message: String(error) });
  }
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup details" },
        { status: 400 },
      );
    }

    const { name, email, password } = parsed.data;

    if (!(await withinLimits([{ name: "signup-ip", id: clientIp(request), max: 30, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many sign-ups from this network. Please try again later." }, { status: 429 });
    }

    // The admin account is created with `npm run admin:create`, never by public
    // signup, because signup does not prove ownership of the email address.
    if (email === process.env.ADMIN_EMAIL?.trim().toLowerCase()) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    let existingUser;
    try {
      existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    } catch (error) {
      logSignupError(error);
      if (isDatabaseConnectionError(error)) {
        return NextResponse.json(
          { error: "Database is temporarily unavailable. Please try again shortly." },
          { status: 503 },
        );
      }
      throw error;
    }

    if (existingUser) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    let passwordHash: string;
    try {
      passwordHash = await bcrypt.hash(password, 12);
    } catch (error) {
      logSignupError(error);
      return NextResponse.json({ error: "Unable to secure your password. Please try again." }, { status: 500 });
    }

    let user;
    try {
      user = await prisma.user.create({
        data: { name, email, passwordHash, role: "USER" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });
    } catch (error) {
      logSignupError(error);

      const code = (error as { code?: string }).code;
      if (code === "P2002") {
        return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
      }
      if (isDatabaseConnectionError(error)) {
        return NextResponse.json(
          { error: "Database is temporarily unavailable. Please try again shortly." },
          { status: 503 },
        );
      }
      if (code === "P2021" || code === "P2022") {
        return NextResponse.json(
          { error: "Database setup is incomplete. Please try again after migration." },
          { status: 500 },
        );
      }

      throw error;
    }

    try {
      await sendVerificationEmail(user);
    } catch (error) {
      // The customer can send it again from their wallet.
      console.error("[signup] Could not send verification email", error);
    }

    let token: string;
    try {
      token = await createSessionToken({
        sub: user.id,
        email: user.email,
        role: user.role,
        name: user.name ?? name,
        version: 0,
      });
    } catch (error) {
      logSignupError(error);
      return NextResponse.json(
        { error: "Account created, but automatic sign-in is unavailable. Please log in." },
        { status: 201 },
      );
    }

    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
    });

    return response;
  } catch (error) {
    logSignupError(error);
    if (isDatabaseConnectionError(error)) {
      return NextResponse.json(
        { error: "Database is temporarily unavailable. Please try again shortly." },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "Unable to create account" }, { status: 500 });
  }
}
