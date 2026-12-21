/**
 * Applies pending database migrations (`prisma migrate deploy`). Safe to re-run.
 * Runs before every production build; skipped for Vercel preview builds so they
 * never change the live database.
 *
 * Neon's free tier suspends an idle database and takes a few seconds to wake it,
 * so this waits longer than Prisma's 5s default and retries "can't reach" errors.
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"

if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
  console.log("Skipping database migrations on a non-production build.")
  process.exit(0)
}

if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env")
const url = process.env.DIRECT_URL || process.env.DATABASE_URL
if (!url) {
  console.error("DATABASE_URL is not set.")
  process.exit(1)
}

// Migrations need a direct connection; Neon's pooled hostname has a "-pooler" suffix.
const direct = new URL(process.env.DIRECT_URL || url.replace(/-pooler(\.[^/@]*neon\.tech)/, "$1"))
if (!direct.searchParams.has("connect_timeout")) direct.searchParams.set("connect_timeout", "30")

const ATTEMPTS = 4
const WAIT_MS = 10_000
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  const result = spawnSync("npx prisma migrate deploy", {
    shell: true,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: direct.toString() },
  })
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
  process.stdout.write(output)
  if (result.status === 0) process.exit(0)

  if (output.includes("P3005")) {
    console.error(
      "\nThis database was created before migrations existed. Run this once against it, then deploy again:\n" +
        "  npx prisma migrate resolve --applied 0_init\n" +
        "See docs/deploy.md."
    )
    process.exit(1)
  }
  if (output.includes("P1001") && attempt < ATTEMPTS) {
    console.log(`\nDatabase not reachable yet (attempt ${attempt} of ${ATTEMPTS}); it may be waking up. Retrying in ${WAIT_MS / 1000}s…`)
    sleep(WAIT_MS)
    continue
  }
  process.exit(result.status ?? 1)
}
