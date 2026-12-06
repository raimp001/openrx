import { describe, expect, it } from "vitest"
import { recommendScreenings } from "@/lib/screening/recommend"
import type { ScreeningIntake } from "@/lib/screening/types"

// Safety invariants of the screening engine. These used to exist only as prose
// in AGENTS.md ("core checks to preserve"); three of the six had no test, and
// one of those turned out to be violated (Lynch/APC/MUTYH carriers fell through
// to average-risk colorectal logic). Code-enforced now, so the prose is gone.

const intake = (overrides: Partial<ScreeningIntake> = {}): ScreeningIntake => ({
  demographics: { age: 52, sexAtBirth: "female" },
  personalHistory: {},
  familyHistory: [],
  genetics: {},
  smoking: {},
  priorScreening: [],
  symptoms: {},
  ...overrides,
})

const recs = (i: ScreeningIntake) => recommendScreenings(i).recommendations

describe("red-flag symptoms bypass routine screening", () => {
  const symptoms: Array<keyof ScreeningIntake["symptoms"]> = [
    "rectalBleeding", "unexplainedWeightLoss", "breastMass", "hemoptysis",
    "abnormalUterineBleeding", "neurologicDeficit", "severePain",
  ]
  for (const symptom of symptoms) {
    it(`${symptom} → only urgent clinician review, no routine recommendation`, () => {
      const result = recommendScreenings(intake({ symptoms: { [symptom]: true } }))
      expect(result.recommendations.length).toBeGreaterThan(0)
      for (const rec of result.recommendations) {
        expect(rec.status, rec.id).toBe("urgent_clinician_review")
        expect(rec.requiresClinicianReview, rec.id).toBe(true)
      }
      expect(result.safetyMessages.length).toBeGreaterThan(0)
    })
  }
})

describe("personal cancer history routes to survivorship/surveillance", () => {
  for (const type of ["colorectal", "breast", "lung", "cervical"]) {
    it(`prior ${type} cancer → surveillance with clinician review`, () => {
      const rec = recs(intake({ personalHistory: { cancers: [{ type, diagnosisAge: 48 }] } })).find(
        (item) => item.riskCategory === "personal_history"
      )
      expect(rec, `no personal_history recommendation for ${type}`).toBeDefined()
      expect(rec?.status).toBe("surveillance_or_follow_up")
      expect(rec?.requiresClinicianReview).toBe(true)
    })
  }
})

describe("hereditary variants never fall through to average-risk logic", () => {
  // Colorectal syndromes: Lynch (MLH1/MSH2/MSH6/PMS2/EPCAM), FAP (APC), MAP (MUTYH).
  for (const gene of ["MLH1", "MSH2", "MSH6", "PMS2", "EPCAM", "APC", "MUTYH", "Lynch"]) {
    it(`${gene} → genetics review and no average-risk colorectal recommendation`, () => {
      const result = recs(intake({ genetics: { knownPathogenicVariants: [{ gene, classification: "pathogenic" }] } }))
      const genetics = result.find((rec) => rec.riskCategory === "hereditary_risk")
      expect(genetics?.requiresClinicianReview).toBe(true)
      const averageRiskCrc = result.filter((rec) => rec.cancerType.startsWith("colorectal") && rec.riskCategory === "average_risk")
      expect(averageRiskCrc.map((rec) => rec.id)).toEqual([])
    })
  }
  // Breast syndromes: the existing behaviour, now pinned for every gene the engine names.
  for (const gene of ["BRCA1", "BRCA2", "PALB2", "TP53", "PTEN", "CDH1"]) {
    it(`${gene} → genetics review and no average-risk breast recommendation`, () => {
      const result = recs(intake({ genetics: { knownPathogenicVariants: [{ gene, classification: "pathogenic" }] } }))
      expect(result.find((rec) => rec.riskCategory === "hereditary_risk")?.requiresClinicianReview).toBe(true)
      expect(result.filter((rec) => rec.cancerType.startsWith("breast") && rec.riskCategory === "average_risk").map((rec) => rec.id)).toEqual([])
    })
  }
})

describe("every recommendation is sourced", () => {
  // The type marks source fields optional; the product contract does not.
  it("carries sourceId, sourceUrl, sourceVersion and evidenceGrade across an intake matrix", () => {
    const gaps: string[] = []
    for (const age of [21, 30, 40, 45, 50, 55, 65, 70, 76, 80])
      for (const sexAtBirth of ["male", "female"] as const)
        for (const currentSmoker of [true, false])
          for (const familyHistory of [[], [{ relationship: "parent", cancerType: "colorectal", diagnosisAge: 50 }]] as ScreeningIntake["familyHistory"][]) {
            const i = intake({ demographics: { age, sexAtBirth }, smoking: { currentSmoker, packYears: currentSmoker ? 25 : 0 }, familyHistory })
            for (const rec of recs(i)) {
              const missing = (["sourceId", "sourceUrl", "sourceVersion", "evidenceGrade"] as const).filter((key) => !rec[key])
              if (missing.length) gaps.push(`${rec.id} (age ${age} ${sexAtBirth}): ${missing.join(", ")}`)
            }
          }
    expect(gaps).toEqual([])
  })
})
