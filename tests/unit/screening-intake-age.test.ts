import { describe, expect, it } from "vitest"
import { parseScreeningIntakeNarrative } from "@/lib/screening-intake"

describe("whose age is used for screening", () => {
  it.each<[string, number]>([
    ["45, male, never screened for colorectal cancer", 45],
    ["I am 37. My 68-year-old father had colon cancer at 48.", 37],
    ["My mother is a 68-year-old woman. I’m 37.", 37],
    ["My age is 38; my mother is 62 years old.", 38],
    ["My dad was 69 years old at diagnosis. 42F with no symptoms.", 42],
    ["I'm a 46-year-old mother of two.", 46],
    ["What screening does a 50-year-old woman need?", 50],
  ])("%s", (text, expected) => {
    expect(parseScreeningIntakeNarrative(text).extracted.age).toBe(expected)
  })

  it.each([
    "My 68-year-old father had colon cancer at age 48.",
    "My mother, age 63, had breast cancer.",
    "My sister was 46 years old when diagnosed.",
    "I had a colonoscopy at age 45.",
    "I was 42 years old when I had my colonoscopy.",
    "I'm 12 weeks pregnant.",
    "My BMI is 22.5.",
    "Age -5 male",
  ])("leaves current patient age unknown for %s", (text) => {
    expect(parseScreeningIntakeNarrative(text).extracted.age).toBeUndefined()
  })
})
