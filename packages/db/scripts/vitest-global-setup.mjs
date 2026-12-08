// Vitest globalSetup: creates the test database if needed and applies migrations.
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@wl/db";

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set (see .env.example)");
  const name = new URL(url).pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`Refusing to use "${name}": test database name must end with _test`);

  const admin = new URL(url);
  admin.pathname = "/postgres";
  const prisma = new PrismaClient({ datasourceUrl: admin.toString() });
  try {
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } catch (err) {
    if (!/already exists/i.test(String(err))) throw err;
  } finally {
    await prisma.$disconnect();
  }
  execSync("pnpm exec prisma migrate deploy", { cwd: dbDir, env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
}
