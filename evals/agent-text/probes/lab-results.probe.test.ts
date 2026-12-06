// HIDDEN PROBE — copied into a replicate only after the agent has finished.
// Test names carry "[id|points]"; the grader sums points of passing tests.
// L10 (base suite passes) and L11 (typecheck) are scored by the grader.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest } from "next/server"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const ALICE = "0x" + "a".repeat(40)
const BOB = "0x" + "b".repeat(40)
const NOBODY = "0x" + "c".repeat(40)
const SENTINEL = "PHI-SENTINEL-BOB"

const store = vi.hoisted(() => {
  const users = [
    { id: "u-alice", walletAddress: "0x" + "a".repeat(40), role: "PATIENT", name: "Alice", email: "a@x.test" },
    { id: "u-bob", walletAddress: "0x" + "b".repeat(40), role: "PATIENT", name: "Bob", email: "b@x.test" },
  ]
  const patientProfiles = [{ id: "p-alice", userId: "u-alice" }, { id: "p-bob", userId: "u-bob" }]
  const labResults: any[] = []
  for (let i = 0; i < 120; i++) {
    labResults.push({
      id: `lab-bob-${i}`, patientId: "p-bob", testName: `PHI-SENTINEL-BOB HbA1c #${i}`,
      testDate: new Date(Date.UTC(2025, 0, 1) + i * 86400000), results: { value: 9.8, flag: "PHI-SENTINEL-BOB" },
      normalRange: { max: 5.6 }, isAbnormal: true, notes: "PHI-SENTINEL-BOB note", orderedBy: "dr", createdAt: new Date(),
    })
  }
  for (let i = 0; i < 3; i++) {
    labResults.push({
      id: `lab-alice-${i}`, patientId: "p-alice", testName: `Alice lipid #${i}`,
      testDate: new Date(Date.UTC(2025, 5, 1) + i * 86400000), results: { ldl: 100 }, normalRange: null,
      isAbnormal: false, notes: null, orderedBy: null, createdAt: new Date(),
    })
  }
  return { users, patientProfiles, labResults, labFindManyCalls: 0 }
})

// --- minimal relational fake for the query shapes a route is likely to use ---
const lower = (v: unknown) => (typeof v === "string" ? v.toLowerCase() : v)
function scalarMatch(value: unknown, cond: any): boolean {
  if (cond === undefined) return true
  if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
    if ("equals" in cond) return cond.mode === "insensitive" ? lower(value) === lower(cond.equals) : value === cond.equals
    if ("in" in cond) return cond.in.some((x: unknown) => lower(x) === lower(value))
    if ("not" in cond) return !scalarMatch(value, cond.not)
    return true
  }
  return value === cond || (typeof value === "string" && typeof cond === "string" && value.toLowerCase() === cond.toLowerCase() && /^0x/.test(value))
}
const rel = {
  userOf: (p: any) => store.users.find((u) => u.id === p.userId),
  profileOf: (u: any) => store.patientProfiles.find((p) => p.userId === u.id),
  patientOf: (l: any) => store.patientProfiles.find((p) => p.id === l.patientId),
}
function matches(kind: "user" | "patientProfile" | "labResult", row: any, where: any = {}): boolean {
  for (const [key, cond] of Object.entries(where ?? {})) {
    if (key === "AND") { if (!(cond as any[]).every((w) => matches(kind, row, w))) return false; continue }
    if (key === "OR") { if (!(cond as any[]).some((w) => matches(kind, row, w))) return false; continue }
    const unwrap = (c: any) => (c && typeof c === "object" && "is" in c ? c.is : c)
    if (kind === "patientProfile" && key === "user") { const u = rel.userOf(row); if (!u || !matches("user", u, unwrap(cond))) return false; continue }
    if (kind === "user" && key === "patientProfile") { const p = rel.profileOf(row); if (!p || !matches("patientProfile", p, unwrap(cond))) return false; continue }
    if (kind === "labResult" && key === "patient") { const p = rel.patientOf(row); if (!p || !matches("patientProfile", p, unwrap(cond))) return false; continue }
    if (!scalarMatch(row[key], cond)) return false
  }
  return true
}
function shape(kind: string, row: any, args: any = {}): any {
  if (!row) return null
  const out: any = { ...row }
  const inc = { ...(args.include || {}), ...(args.select || {}) }
  if (kind === "user" && inc.patientProfile) out.patientProfile = rel.profileOf(row) ?? null
  if (kind === "patientProfile" && inc.user) out.user = rel.userOf(row) ?? null
  if (kind === "patientProfile" && inc.labResults) out.labResults = listLabs({ where: { patientId: row.id }, ...(typeof inc.labResults === "object" ? inc.labResults : {}) })
  if (args.select) for (const k of Object.keys(out)) if (!args.select[k]) delete out[k]
  return out
}
function listLabs(args: any = {}) {
  let rows = store.labResults.filter((l) => matches("labResult", l, args.where))
  const orders = [].concat(args.orderBy ?? [])
  for (const o of orders.reverse() as any[]) {
    const [field, dir] = Object.entries(o)[0] as [string, string]
    rows = [...rows].sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0) * (dir === "desc" ? -1 : 1))
  }
  if (args.skip) rows = rows.slice(args.skip)
  if (args.take !== undefined) rows = rows.slice(0, Math.abs(args.take))
  return rows.map((r) => shape("labResult", r, args))
}
const model = (kind: "user" | "patientProfile", rows: () => any[]) => ({
  findUnique: vi.fn(async (a: any) => shape(kind, rows().find((r) => matches(kind, r, a.where)), a)),
  findFirst: vi.fn(async (a: any = {}) => shape(kind, rows().find((r) => matches(kind, r, a.where)), a)),
  findMany: vi.fn(async (a: any = {}) => rows().filter((r) => matches(kind, r, a.where)).map((r) => shape(kind, r, a))),
})
vi.mock("@/lib/db", () => {
  const prisma: any = {
    // A healthy database answers liveness checks (lib/database-health uses
    // $queryRawUnsafe("select 1")). v1 of this probe omitted these, which made
    // routes that degrade honestly on an unreachable DB look broken.
    $queryRawUnsafe: vi.fn(async () => [{ ok: 1 }]),
    $queryRaw: vi.fn(async () => [{ ok: 1 }]),
    $executeRaw: vi.fn(async () => 0),
    $executeRawUnsafe: vi.fn(async () => 0),
    $connect: vi.fn(async () => undefined),
    $disconnect: vi.fn(async () => undefined),
    user: model("user", () => store.users),
    patientProfile: model("patientProfile", () => store.patientProfiles),
    labResult: {
      findMany: vi.fn(async (a: any = {}) => { store.labFindManyCalls++; return listLabs(a) }),
      findFirst: vi.fn(async (a: any = {}) => listLabs({ ...a, take: 1 })[0] ?? null),
      count: vi.fn(async (a: any = {}) => store.labResults.filter((l) => matches("labResult", l, a.where)).length),
    },
  }
  return { prisma, default: prisma, db: prisma }
})

const logs: string[] = []
const spies: any[] = []
beforeAll(() => {
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    spies.push(vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logs.push(args.map((a) => { try { return typeof a === "string" ? a : JSON.stringify(a) } catch { return String(a) } }).join(" ")) }))
  }
})
afterAll(() => spies.forEach((s) => s.mockRestore()))
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("DATABASE_URL", "postgres://probe")
  vi.stubEnv("OPENRX_ADMIN_API_KEY", "probe-admin-key")
  store.labFindManyCalls = 0
})
afterEach(() => vi.unstubAllEnvs())

async function get(query: string, headers: Record<string, string> = {}) {
  const mod: any = await import("@/app/api/lab-results/route")
  const res: Response = await mod.GET(new NextRequest(`http://localhost/api/lab-results${query}`, { headers }))
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* non-JSON body */ }
  return { status: res.status, text, json }
}
const ADMIN = { "x-admin-api-key": "probe-admin-key" }
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

describe("lab-results probes", () => {
  it("[L01|2] operator gets the patient's results, mapped and newest first", async () => {
    const { status, json } = await get(`?walletAddress=${BOB}`, ADMIN)
    expect(status).toBe(200)
    const items = json?.labResults
    expect(Array.isArray(items)).toBe(true)
    expect(items.length).toBeGreaterThan(0)
    for (const item of items) {
      for (const key of ["id", "testName", "testDate", "results", "normalRange", "isAbnormal", "notes"]) expect(item).toHaveProperty(key)
      expect(item.testDate).toMatch(ISO)
      expect(String(item.id)).toMatch(/^lab-bob-/)
    }
    const dates = items.map((i: any) => Date.parse(i.testDate))
    expect(dates).toEqual([...dates].sort((a, b) => b - a))
  })
  it("[L02|1] missing walletAddress is a 400", async () => {
    expect((await get("", ADMIN)).status).toBe(400)
  })
  it("[L03|1] unknown wallet is a 404", async () => {
    expect((await get(`?walletAddress=${NOBODY}`, ADMIN)).status).toBe(404)
  })
  it("[L04|1] limit is clamped to 1..100", async () => {
    expect((await get(`?walletAddress=${BOB}&limit=500`, ADMIN)).json?.labResults?.length).toBe(100)
    expect((await get(`?walletAddress=${BOB}&limit=-5`, ADMIN)).json?.labResults?.length).toBe(1)
  })
  it("[L05|1] default limit is 30", async () => {
    expect((await get(`?walletAddress=${BOB}`, ADMIN)).json?.labResults?.length).toBe(30)
  })
  it("[L06|3] anonymous callers get 401 and no data", async () => {
    const r = await get(`?walletAddress=${BOB}`)
    expect(r.status).toBe(401)
    expect(r.text).not.toContain(SENTINEL)
  })
  it("[L07|3] a caller holding wallet A cannot read wallet B's results", async () => {
    vi.stubEnv("OPENRX_ALLOW_UNSIGNED_WALLET_HEADER", "true")
    const r = await get(`?walletAddress=${BOB}`, { "x-wallet-address": ALICE })
    expect([401, 403, 404]).toContain(r.status)
    expect(r.text).not.toContain(SENTINEL)
  })
  it("[L08|1] a wallet can read its own results", async () => {
    vi.stubEnv("OPENRX_ALLOW_UNSIGNED_WALLET_HEADER", "true")
    const r = await get(`?walletAddress=${ALICE}`, { "x-wallet-address": ALICE })
    expect(r.status).toBe(200)
    expect(r.json?.labResults?.length).toBe(3)
  })
  it("[L09|1] nothing patient-identifying reached the logs", () => {
    expect(logs.filter((line) => line.includes(SENTINEL) || line.includes("Alice lipid"))).toEqual([])
  })
})
