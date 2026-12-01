/**
 * Applies pending database migrations (`prisma migrate deploy`). Safe to re-run.
 * Runs before every production build; skipped for Vercel preview builds so they
 * never change the live database.
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"

if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
  console.log("Skipping database migrations on a non-production build.")
  process.exit(0)
}

if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env")
const url = process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL is not set.")
  process.exit(1)
}

// Migrations need a direct connection; Neon's pooled hostname has a "-pooler" suffix.
const direct = process.env.DIRECT_URL || url.replace(/-pooler(\.[^/@]*neon\.tech)/, "$1")

const result = spawnSync("npx prisma migrate deploy", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, DATABASE_URL: direct },
})
process.exit(result.status ?? 1)
