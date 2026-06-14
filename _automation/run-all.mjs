import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { BRANCH } from "./config.mjs"
import { generate } from "./generate.mjs"
import { validate } from "./validate.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, "..")

function run(cmd, args) {
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: "inherit",
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

const force = process.argv.includes("--force")

console.log("=== generate ===")
generate({ force })

console.log("=== validate ===")
const stats = validate()
console.log(`total commits: ${stats.total}`)
console.log(`max/day: ${stats.maxDay}`)
console.log(`active days: ${stats.activeDays}`)

console.log("=== push origin/main ===")
run("git", ["push", "-u", "origin", BRANCH])

console.log("Done.")
