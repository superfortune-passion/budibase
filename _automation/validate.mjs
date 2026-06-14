import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  AUTHOR_EMAIL,
  AUTHOR_NAME,
  BRANCH,
  EXPECTED_TOTAL,
  MAX_JAN1,
  MAX_PER_DAY,
  YEAR,
} from "./config.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, "..")

function run(cmd, args) {
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
  })
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(" ")} failed:\n${result.stderr || result.stdout}`
    )
  }
  return result.stdout?.trim() ?? ""
}

function parseCommitLine(line) {
  const parts = line.split("|")
  if (parts.length < 4) {
    return null
  }
  const [hash, authorName, authorEmail, dateStr] = parts
  return { hash, authorName, authorEmail, date: new Date(dateStr) }
}

export function validate() {
  const branch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"])
  if (branch !== BRANCH) {
    throw new Error(`Expected branch ${BRANCH}, got ${branch}`)
  }

  const branches = run("git", ["branch", "--list"])
  const branchLines = branches.split("\n").map((b) => b.trim().replace(/^\* /, ""))
  if (branchLines.length !== 1 || branchLines[0] !== BRANCH) {
    throw new Error(`Only ${BRANCH} should exist, found: ${branchLines.join(", ")}`)
  }

  const raw = run("git", [
    "log",
    BRANCH,
    "--format=%H|%an|%ae|%aI",
  ])
  const commits = raw
    .split("\n")
    .filter(Boolean)
    .map(parseCommitLine)
    .filter(Boolean)

  const total = commits.length
  if (total !== EXPECTED_TOTAL) {
    throw new Error(
      `Abort: expected exactly ${EXPECTED_TOTAL} commits, got ${total}`
    )
  }

  const perDay = new Map()
  let activeDays = 0

  for (const commit of commits) {
    if (commit.authorName !== AUTHOR_NAME || commit.authorEmail !== AUTHOR_EMAIL) {
      throw new Error(
        `Unexpected author on ${commit.hash}: ${commit.authorName} <${commit.authorEmail}>`
      )
    }

    const year = commit.date.getUTCFullYear()
    if (year !== YEAR) {
      throw new Error(`Commit ${commit.hash} is not in ${YEAR}: ${commit.date.toISOString()}`)
    }

    if (!commit.hash) {
      continue
    }

    const msg = run("git", ["log", "-1", "--format=%s", commit.hash])
    if (!msg.startsWith("feat: ")) {
      throw new Error(`Commit ${commit.hash} message must start with 'feat: ': ${msg}`)
    }

    const dayKey = commit.date.toISOString().slice(0, 10)
    perDay.set(dayKey, (perDay.get(dayKey) ?? 0) + 1)
  }

  let maxDay = 0
  for (const [dayKey, count] of perDay) {
    activeDays++
    maxDay = Math.max(maxDay, count)
    const isJan1 = dayKey.endsWith("-01-01")
    const limit = isJan1 ? MAX_JAN1 : MAX_PER_DAY
    if (count > limit) {
      throw new Error(`${dayKey} has ${count} commits (limit ${limit})`)
    }
  }

  return { total, maxDay, activeDays }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stats = validate()
  console.log(JSON.stringify(stats, null, 2))
}
