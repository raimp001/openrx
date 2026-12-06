import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { OPENCLAW_CONFIG } from "@/lib/openclaw/config"

// Repository rules that used to live as prose in AGENTS.md, SOUL.md and
// CLAUDE.md. Each one is checked here instead, so it holds whether or not an
// agent ever opens those files (Claude Code does not load AGENTS.md at all
// when CLAUDE.md exists). Every failure message says what to do instead.

const ROOT = path.resolve(__dirname, "../../..")

function walk(dir: string, accept: (file: string) => boolean): string[] {
  const out: string[] = []
  for (const entry of readdirSync(path.join(ROOT, dir))) {
    if (entry === "node_modules" || entry.startsWith(".")) continue
    const rel = path.join(dir, entry)
    if (statSync(path.join(ROOT, rel)).isDirectory()) out.push(...walk(rel, accept))
    else if (accept(rel)) out.push(rel)
  }
  return out
}
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8")
const isTs = (file: string) => /\.(ts|tsx)$/.test(file)

// Remove string and template-literal *text* so rules match code, not prose
// inside messages. Template ${expressions} are kept: they are code.
function codeOnly(source: string): string {
  return source
    .replace(/\/\/[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/`(?:\\.|\$\{[^}]*\}|[^`\\])*`/g, (literal) => "`" + (literal.match(/\$\{[^}]*\}/g) || []).join(" ") + "`")
}

// Argument text of every console.* call, balanced across lines.
function consoleCalls(source: string): string[] {
  const calls: string[] = []
  const pattern = /console\.(?:log|info|warn|error|debug)\(/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source))) {
    let depth = 1
    let i = match.index + match[0].length
    const start = i
    while (i < source.length && depth > 0) {
      if (source[i] === "(") depth++
      else if (source[i] === ")") depth--
      i++
    }
    calls.push(source.slice(start, i - 1))
  }
  return calls
}

describe("external model calls stay server-side", () => {
  it("no client component imports an LLM SDK or the AI engine", () => {
    const offenders = walk(".", (file) => isTs(file) && /^(app|components|lib)\//.test(file))
      .filter((file) => /^\s*["']use client["']/m.test(read(file)))
      .filter((file) => /from\s+["'](@anthropic-ai\/sdk|openai|@\/lib\/ai-engine)["']/.test(read(file)))
    expect(offenders, "Move model calls behind an app/api route; client code must never hold a model key or send PHI to a provider directly.").toEqual([])
  })
})

describe("server logs stay PHI-free", () => {
  // Request-derived values that carry patient content. Property access such as
  // `error.message` is fine; logging the value itself is not.
  const PHI_BEARING = /(?<![.\w])(body|rawBody|requestBody|reqBody|payload|intake|symptoms|transcript|messages?|patientContext|notes)(?![\w])/
  it("no console call in server code logs a request body or patient content", () => {
    const offenders: string[] = []
    for (const file of walk(".", (f) => isTs(f) && /^(app\/api|lib)\//.test(f))) {
      for (const call of consoleCalls(codeOnly(read(file)))) {
        const hit = call.match(PHI_BEARING)
        if (hit) offenders.push(`${file}: console(...${hit[1]}...)`)
      }
    }
    expect(offenders, "Log request ids, error codes, rule ids and hashes — never request bodies or patient text.").toEqual([])
  })
})

describe("wallet-scoped API routes verify the caller owns the wallet", () => {
  const GATES = /\b(requestWalletProofMatches|canUseWalletScopedData|resolveChatHistoryOwner)\b/
  // Routes that mention a wallet but never use it to reach patient data.
  // Adding a route here is a reviewable decision; say why.
  const EXEMPT: Record<string, string> = {
    "app/api/openclaw/orchestrator/route.ts": "uses the wallet only as a `walletLinked` boolean; never queries by it",
    "app/api/openclaw/cron/[jobId]/route.ts": "admin-authorized cron trigger; wallet override is request-scoped and gated",
    "app/api/patients/route.ts": "returns walletAddress as an output field of an auth-gated listing",
    "app/api/payments/self-test/route.ts": "synthetic fixture wallet 0x…0001, no patient data",
  }
  it("every route that reads a wallet from the request applies a vetted gate", () => {
    const offenders = walk("app/api", (file) => file.endsWith("route.ts"))
      .filter((file) => /walletAddress|x-wallet-address|x-openrx-wallet|x-user-wallet/.test(read(file)))
      .filter((file) => !GATES.test(read(file)) && !(file in EXEMPT))
    expect(
      offenders,
      "Gate wallet-scoped data with canUseWalletScopedData(session, wallet) || requestWalletProofMatches(request, wallet) — see app/api/vitals/route.ts. A signed-in session alone is not proof of owning the wallet."
    ).toEqual([])
  })
  it("every exemption still exists and still lacks a gate (stale exemptions hide new code)", () => {
    for (const file of Object.keys(EXEMPT)) {
      expect(() => read(file), `${file} no longer exists; drop its exemption`).not.toThrow()
      expect(GATES.test(read(file)), `${file} now uses a wallet gate; drop its exemption`).toBe(false)
    }
  })
})

describe("clinical records are keyed by internal ids, not wallets", () => {
  // Wallet columns are legitimate on identity, payments and ops records only.
  const WALLET_OK = /^(User|OpenClaw\w*|Ledger\w*|Treasury\w*|Commitment\w*|NetworkApplicationRecord)$/
  it("no clinical model carries a walletAddress column", () => {
    const schema = read("prisma/schema.prisma")
    const offenders = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)]
      .filter(([, , body]) => /^\s*walletAddress\s/m.test(body))
      .map(([, name]) => name)
      .filter((name) => !WALLET_OK.test(name))
    expect(offenders, "Key clinical records by patientId/userId. Wallets are public on-chain identifiers.").toEqual([])
  })
})

describe("product copy does not overclaim certifications", () => {
  // Narrow on purpose: these phrases are never true of OpenRx today and are
  // unambiguous. Broader capability claims (ordering, PA submission) need a
  // human eye and are left to review.
  const CLAIMS = /\bHIPAA[- ]compliant\b|\bSOC ?2 (?:Type (?:I|II|1|2) )?(?:certified|compliant)\b|\bHITRUST[- ]certified\b/i
  it("no UI or API source asserts HIPAA compliance, SOC 2 or HITRUST certification", () => {
    const offenders = walk(".", (file) => isTs(file) && /^(app|components|lib)\//.test(file)).filter((file) => CLAIMS.test(read(file)))
    expect(offenders, "OpenRx does not hold these certifications. Say what the control actually is, or that it is not yet in place.").toEqual([])
  })
})

describe("OpenClaw agent wiring is complete", () => {
  const ids = OPENCLAW_CONFIG.agents.map((agent) => agent.id as string)
  it("the semantic router knows every agent", () => {
    const router = read("lib/openclaw/router.ts")
    expect(ids.filter((id) => !router.includes(`"${id}"`) && !router.includes(`${id}:`) && !router.includes(`- ${id}`) && !router.includes(id))).toEqual([])
  })
  it("every canMessage target is a real agent", () => {
    const dangling = OPENCLAW_CONFIG.agents.flatMap((agent) =>
      (agent.canMessage as string[]).filter((target) => target !== "*" && !ids.includes(target)).map((target) => `${agent.id} -> ${target}`)
    )
    expect(dangling).toEqual([])
  })
  it("agent ids are unique", () => {
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe("unit test files assert something", () => {
  // Seen in the agent-text ablation: a run left behind a debug "test" that only
  // console.logged. It passes forever and verifies nothing.
  it("every tests/unit file contains an assertion", () => {
    const hollow = walk("tests/unit", (file) => file.endsWith(".test.ts")).filter(
      (file) => !/\bexpect\(|\bassert[.(]|expectTypeOf/.test(read(file))
    )
    expect(hollow, "Delete scratch/debug test files, or make them assert.").toEqual([])
  })
})
