// Creates the admin account for ADMIN_EMAIL, or resets its password.
// Usage: npm run admin:create
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// Same precedence as Next.js: real environment, then .env.local, then .env.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
if (!email || !process.env.DATABASE_URL) {
  console.error("ADMIN_EMAIL and DATABASE_URL must be set.");
  process.exit(1);
}

const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
const input = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
const lines = input[Symbol.asyncIterator]();

async function askHidden(question) {
  process.stdout.write(question);
  const { value } = await lines.next();
  process.stdout.write("\n");
  return value ?? "";
}

console.log(`Admin account: ${email}`);
const password = await askHidden("New admin password (12-72 characters, hidden): ");
const confirmation = await askHidden("Repeat password: ");
input.close();

if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
  console.error("Password must be 12 to 72 characters. Nothing was changed.");
  process.exit(1);
}
if (password !== confirmation) {
  console.error("Passwords do not match. Nothing was changed.");
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    create: { email, name: "Admin", passwordHash, role: "ADMIN", emailVerifiedAt: new Date() },
    update: { passwordHash, role: "ADMIN", emailVerifiedAt: new Date(), sessionVersion: { increment: 1 } },
  });
  console.log("Admin account is ready. You can now log in.");
} finally {
  await prisma.$disconnect();
}
