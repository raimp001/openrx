import { existsSync, lstatSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// Drift was the recurring failure of this repo's agent instructions: CLAUDE.md
// pointed at app/(app)/care-team after it moved, listed 4 user roles when the
// schema had 6, and told agents to run test commands that skipped the unit
// suite. Whatever prose remains in the root instruction files must stay
// checkable, so every repo path and npm script it names has to exist.

const ROOT = path.resolve(__dirname, "../../..")
const INSTRUCTION_FILES = ["CLAUDE.md", "AGENTS.md"].filter((f) => existsSync(path.join(ROOT, f)) && !lstatSync(path.join(ROOT, f)).isSymbolicLink())
const scripts = Object.keys(JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts ?? {})

describe.each(INSTRUCTION_FILES)("%s stays true to the repo", (file) => {
  const text = readFileSync(path.join(ROOT, file), "utf8")

  it("every repo path it names exists", () => {
    const named = [...text.matchAll(/`([^`\s]+)`/g)].map((m) => m[1])
      .filter((p) => /^(app|lib|components|tests|prisma|scripts|docs|public|evals)\//.test(p) && !/[<{]/.test(p))
      .map((p) => p.replace(/[:#].*$/, "").replace(/\/\*+$/, "").replace(/\/$/, ""))
    expect(named.filter((p) => !existsSync(path.join(ROOT, p)))).toEqual([])
  })

  it("every npm script it tells you to run exists", () => {
    const named = [...text.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1])
    expect(named.filter((s) => !scripts.includes(s))).toEqual([])
  })
})
