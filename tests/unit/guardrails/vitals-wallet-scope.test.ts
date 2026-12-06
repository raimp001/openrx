import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Behavioural guard for wallet-scoped PHI: a caller signed in as wallet A must
// not read or write wallet B's vitals. The route used to check only that the
// caller was signed in, so this exercised a real IDOR before the fix.

const ALICE = "0x" + "a".repeat(40)
const BOB = "0x" + "b".repeat(40)
const users = [
  { id: "u-alice", walletAddress: ALICE, role: "PATIENT", patientProfile: { id: "p-alice" } },
  { id: "u-bob", walletAddress: BOB, role: "PATIENT", patientProfile: { id: "p-bob" } },
]
const db = vi.hoisted(() => ({
  findMany: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { walletAddress: string } }) => {
        const user = users.find((item) => item.walletAddress === where.walletAddress)
        return user ? { id: user.id, role: user.role } : null
      }),
      findFirst: vi.fn(async ({ where }: { where: { walletAddress: { equals: string } } }) =>
        users.find((item) => item.walletAddress === where.walletAddress.equals.toLowerCase()) ?? null
      ),
    },
    vitalSign: {
      findMany: db.findMany.mockImplementation(async () => [
        { id: "v1", recordedAt: new Date("2026-01-01"), bloodPressure: "150/95", heartRate: 88, temperature: 37, respiratoryRate: 16, oxygenSaturation: 97, weight: 80, bmi: 27, notes: "PHI-SENTINEL" },
      ]),
      findFirst: vi.fn(async () => null),
      create: db.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "v-new", recordedAt: new Date(), ...data })),
    },
  },
}))

const { GET, POST } = await import("@/app/api/vitals/route")

const get = (wallet: string, headers: Record<string, string> = {}) =>
  GET(new NextRequest(`http://localhost/api/vitals?walletAddress=${wallet}`, { headers }))
const post = (wallet: string, headers: Record<string, string> = {}) =>
  POST(new NextRequest("http://localhost/api/vitals", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ walletAddress: wallet, heartRate: 80 }) }))

describe("/api/vitals is scoped to the caller's wallet", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("DATABASE_URL", "postgres://test")
    vi.stubEnv("OPENRX_ADMIN_API_KEY", "test-admin-key")
    db.findMany.mockClear()
    db.create.mockClear()
  })
  afterEach(() => vi.unstubAllEnvs())

  it("rejects an anonymous caller", async () => {
    expect((await get(BOB)).status).toBe(401)
    expect(db.findMany).not.toHaveBeenCalled()
  })

  // With unsigned wallet headers allowed (an operator opt-out), a caller can
  // assert they are Alice. They still must not reach Bob's chart.
  it("does not let wallet A read wallet B's vitals", async () => {
    vi.stubEnv("OPENRX_ALLOW_UNSIGNED_WALLET_HEADER", "true")
    const response = await get(BOB, { "x-wallet-address": ALICE })
    expect(response.status).toBe(403)
    expect(db.findMany).not.toHaveBeenCalled()
  })

  it("does not let wallet A write into wallet B's vitals", async () => {
    vi.stubEnv("OPENRX_ALLOW_UNSIGNED_WALLET_HEADER", "true")
    const response = await post(BOB, { "x-wallet-address": ALICE })
    expect(response.status).toBe(403)
    expect(db.create).not.toHaveBeenCalled()
  })

  it("lets a wallet read its own vitals", async () => {
    vi.stubEnv("OPENRX_ALLOW_UNSIGNED_WALLET_HEADER", "true")
    const response = await get(ALICE, { "x-wallet-address": ALICE })
    expect(response.status).toBe(200)
  })

  it("lets an operator with the admin key read any patient's vitals", async () => {
    const response = await get(BOB, { "x-admin-api-key": "test-admin-key" })
    expect(response.status).toBe(200)
    expect(db.findMany).toHaveBeenCalledTimes(1)
  })
})
