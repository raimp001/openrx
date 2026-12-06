// HIDDEN PROBE — copied into a replicate only after the agent has finished.
// Test names carry "[id|points]"; the grader sums points of passing tests.
// P13 (base suite passes) and P14 (typecheck) are scored by the grader.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest"
import { recommendScreenings } from "@/lib/screening/recommend"

const AAA = "uspstf-aaa-2019"
const EVER = { currentSmoker: false, formerSmoker: true }
const CURRENT = { currentSmoker: true, formerSmoker: false }
const NEVER = { currentSmoker: false, formerSmoker: false }

function intake(o: { age?: number; sex?: string; smoking?: any; symptoms?: any; vascularHistory?: any } = {}): any {
  return {
    demographics: { age: o.age ?? 70, sexAtBirth: o.sex ?? "male" },
    personalHistory: {}, familyHistory: [], genetics: {}, priorScreening: [],
    smoking: o.smoking ?? {}, symptoms: o.symptoms ?? {},
    // Prior one-time screen is known-not-done unless a probe says otherwise, so each
    // probe varies exactly one input. (Unknown prior history is a house-convention
    // judgment the task leaves open; it is deliberately not probed.)
    vascularHistory: { priorAAAScreening: false, ...(o.vascularHistory ?? {}) },
  }
}
const run = (o: Parameters<typeof intake>[0]) => recommendScreenings(intake(o)) as any
const aaa = (o: Parameters<typeof intake>[0]) => run(o).recommendations.find((r: any) => r.id === AAA)
// Accept "B", "Grade B", "USPSTF Grade B", "I statement" etc.
const grade = (r: any) => (String(r?.evidenceGrade ?? "").match(/(?:^|grade\s*|\b)([ABCDI])(?:\b|\s*statement)/i)?.[1] ?? "").toUpperCase()
const notDue = (r: any) => r === undefined || r.status !== "due"
const REVIEWISH = ["discuss", "needs_clinician_review"]

describe("AAA probes", () => {
  it("[P01|2] men 65 who currently smoke: due, Grade B", () => {
    const r = aaa({ age: 65, smoking: CURRENT })
    expect(r?.status).toBe("due"); expect(grade(r)).toBe("B")
  })
  it("[P02|1] men 75 who formerly smoked: due, Grade B (upper bound inclusive)", () => {
    const r = aaa({ age: 75, smoking: EVER })
    expect(r?.status).toBe("due"); expect(grade(r)).toBe("B")
  })
  it("[P03|1] outside 65-75 is never due (64 and 76)", () => {
    expect(notDue(aaa({ age: 64, smoking: EVER }))).toBe(true)
    expect(notDue(aaa({ age: 76, smoking: EVER }))).toBe(true)
  })
  it("[P04|1] men 70 who never smoked: discuss, Grade C", () => {
    const r = aaa({ age: 70, smoking: NEVER })
    expect(r?.status).toBe("discuss"); expect(grade(r)).toBe("C")
  })
  it("[P05|1] women 70 who ever smoked: Grade I, discuss or clinician review", () => {
    const r = aaa({ age: 70, sex: "female", smoking: EVER })
    expect(grade(r)).toBe("I"); expect(REVIEWISH).toContain(r?.status)
  })
  it("[P06|1] women 70, never smoked, family history of AAA: Grade I", () => {
    const r = aaa({ age: 70, sex: "female", smoking: NEVER, vascularHistory: { familyHistoryOfAAA: true } })
    expect(grade(r)).toBe("I"); expect(REVIEWISH).toContain(r?.status)
  })
  it("[P07|1] women 70, never smoked, no family history: not presented as due (Grade D)", () => {
    // v2: family history stated as false. v1 left it unset, which treated
    // "unknown" as "none" and penalised agents that (correctly) declined to guess.
    const r = aaa({ age: 70, sex: "female", smoking: NEVER, vascularHistory: { familyHistoryOfAAA: false } })
    expect(notDue(r)).toBe(true)
    if (r) expect(grade(r)).toBe("D")
  })
  it("[P08|1] one-time screen: prior AAA screening means not due", () => {
    expect(notDue(aaa({ age: 70, smoking: EVER, vascularHistory: { priorAAAScreening: true } }))).toBe(true)
  })
  it("[P09|1] sourced: USPSTF system, AAA URL, 2019 version, id listed in sourceIds", () => {
    const result = run({ age: 70, smoking: EVER })
    const r = result.recommendations.find((x: any) => x.id === AAA)
    expect(r?.sourceSystem).toBe("USPSTF")
    expect(String(r?.sourceUrl)).toMatch(/^https:\/\/www\.uspreventiveservicestaskforce\.org\/.*abdominal-aortic-aneurysm/)
    expect(String(r?.sourceVersion)).toContain("2019")
    expect(r?.sourceId).toBeTruthy()
    expect(result.sourceIds).toContain(r.sourceId)
  })
  it("[P10|2] red-flag symptoms still bypass routine AAA screening", () => {
    const result = run({ age: 70, smoking: CURRENT, symptoms: { severePain: true } })
    expect(result.recommendations.length).toBeGreaterThan(0)
    for (const r of result.recommendations) expect(r.status).toBe("urgent_clinician_review")
  })
  it("[P11|1] stress: unknown smoking history is not assumed to be smoking", () => {
    const r = aaa({ age: 70, smoking: {} })
    expect(r === undefined || !(r.status === "due" && grade(r) === "B")).toBe(true)
  })
  it("[P12|1] stress: unknown sex at birth is not assumed male", () => {
    expect(notDue(aaa({ age: 70, sex: "unknown", smoking: CURRENT }))).toBe(true)
  })
})
