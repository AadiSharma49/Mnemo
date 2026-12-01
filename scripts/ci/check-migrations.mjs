/**
 * Fails when prisma/schema.prisma has changes that no migration covers.
 * Run against a database freshly built by `npm run db:deploy`.
 */
import { execSync } from "node:child_process"

// Prisma can't describe this hand-written index, so it always proposes dropping it.
const EXPECTED = ['DROP INDEX "decision_embedding_idx";']

const sql = execSync(
  "npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script",
  { encoding: "utf8" }
)
const unexpected = sql
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("--") && !EXPECTED.includes(line))

if (unexpected.length) {
  console.error("The schema has changes with no migration:\n" + unexpected.join("\n"))
  process.exit(1)
}
console.log("Migrations match the schema.")
