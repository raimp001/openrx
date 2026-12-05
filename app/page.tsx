import type { Metadata } from "next"
import Link from "next/link"

import { recommendScreenings, screeningIntakeFromLegacy } from "@/lib/screening/recommend"
import { BrandMark } from "@/components/brand-logo"
import { getGuidelineSource } from "@/lib/screening/sources"
import benchmark from "@/lib/benchmark/published.json"

export const dynamic = "force-dynamic"
export const revalidate = 0

export const metadata: Metadata = {
  title: "OpenRx | Health answers, built for verification",
  description:
    "Ask a clinical or coverage question. OpenRx shows the source, the rule, what could change the answer, and the next care workflow for human review.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "OpenRx | Health answers, built for verification",
    description:
      "Explore guideline-linked screening information or a sample insurance appeal, and see what still needs clinician review.",
    url: "https://openrx.health",
    siteName: "OpenRx",
    type: "website",
  },
}

const softwareApplicationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "OpenRx",
  applicationCategory: "MedicalApplication",
  operatingSystem: "Web",
  url: "https://openrx.health",
  description:
    "OpenRx turns version-stamped guideline logic and evidence metadata into auditable care-navigation and prior-authorization workflows.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free guideline-based screening preview",
  },
}

const ink = "#211c16"
const paper = "#f7f4ee"
const ember = "#ba421c"

const exampleQuestions = [
  { label: "Colorectal screening at age 45", prompt: "45, male, never screened for colorectal cancer. What screening may be due?" },
  { label: "Medicare wellness visit", prompt: "Does Medicare cover an annual wellness visit?" },
  { label: "Family history of colon cancer", prompt: "My father had colon cancer at 48. What screening should I discuss with my clinician?" },
]

const benchmarkGrades = [
  { key: "green", label: "All checks green", color: "#26704a" },
  { key: "yellow", label: "Needs review", color: "#9a5c0a" },
  { key: "red", label: "Release-blocking flags", color: "#a13024" },
] as const


const demoPrompt =
  "“45, male, no symptoms, no family cancer history, never screened for colorectal cancer. What's due?”"

const navItems = [
  { label: "Product", href: "#product" },
  { label: "Validation", href: "/benchmark" },
  { label: "Trust", href: "/trust" },
]

function buildDemoExample() {
  const result = recommendScreenings(
    screeningIntakeFromLegacy({
      age: 45,
      gender: "male",
      reportedHistory: {
        personalCancer: "no",
        familyCancer: "no",
        symptoms: "no",
        colorectalScreening: "no",
      },
    })
  )
  const recommendation =
    result.recommendations.find((item) => item.id === "uspstf-average-risk-colorectal") ||
    result.recommendations[0]

  return {
    result,
    recommendation,
    source: getGuidelineSource(recommendation?.sourceId),
    facts: [
      ["age", "45"],
      ["screening_context", "male"],
      ["family_history", "none reported"],
      ["prior_screening", "none"],
    ] as const,
  }
}

function MonoLabel({ children, tone = "dark" }: { children: React.ReactNode; tone?: "dark" | "light" }) {
  return (
    <span
      className="font-landing-mono text-[11px] uppercase tracking-[0.08em]"
      style={{ color: tone === "dark" ? "rgba(33,28,22,.65)" : "rgba(247,244,238,.6)" }}
    >
      {children}
    </span>
  )
}

export default function HomePage() {
  const example = buildDemoExample()
  const recommendation = example.recommendation
  const sourceYear = example.source?.versionOrDate?.slice(0, 4)
  const benchmarkCounts = { green: 0, yellow: 0, red: 0 }
  for (const result of benchmark.results) {
    if (result.overall === "green" || result.overall === "yellow" || result.overall === "red") {
      benchmarkCounts[result.overall] += 1
    }
  }

  return (
    <div
      className="min-h-screen font-landing-sans"
      style={{ background: paper, color: ink }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd) }}
      />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Announce bar */}
      <Link
        href="/benchmark"
        className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-2 text-center font-landing-mono text-[12px]"
        style={{ background: ink, color: paper }}
      >
        <span style={{ color: "#e0704a" }} aria-hidden>
          ●
        </span>
        <span>OpenRx benchmark: {benchmark.scenarioCount} published test scenarios</span>
        <span className="underline">Learn more</span>
      </Link>

      {/* Nav */}
      <header className="border-b" style={{ borderColor: "rgba(33,28,22,.14)" }}>
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-4 sm:px-10">
          <div className="flex items-center gap-9">
            <Link href="/" className="flex items-center gap-2.5" aria-label="OpenRx home">
              {/* Shared brand mark so landing (light) and app shell (dark) read as one product */}
              <BrandMark size="sm" tone="light" className="h-[26px] w-[26px] rounded-[6px]" />
              <span className="text-[17px] font-semibold tracking-[-0.01em]">OpenRx</span>
            </Link>
            <nav className="hidden items-center gap-6 text-[14px] md:flex" aria-label="Main" style={{ color: "rgba(33,28,22,.75)" }}>
              {navItems.map((item) => (
                <Link key={item.href} href={item.href} className="transition hover:text-[#211c16]" style={{ color: "inherit" }}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/demo"
              className="hidden rounded-md border px-4 py-2 text-[14px] font-medium sm:inline-block"
              style={{ borderColor: "rgba(33,28,22,.25)", color: ink }}
            >
              For clinicians
            </Link>
            <Link
              href="/chat"
              className="rounded-md px-4 py-2 text-[14px] font-medium"
              style={{ background: ink, color: paper }}
            >
              Try OpenRx
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section
          className="px-4 pb-14 pt-16 sm:px-10 sm:pt-[88px]"
          style={{ background: paper }}
        >
          <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center gap-6 text-center">
            <h1
              className="max-w-[18ch] text-[clamp(2.5rem,6vw,4rem)] font-medium leading-[1.06] tracking-[-0.035em]"
              style={{ textWrap: "balance", color: ink }}
            >
              Health answers,
              <br />
              built for <span style={{ color: ember }}>verification</span>
            </h1>
            <p className="max-w-[46ch] text-[17px] leading-relaxed sm:text-[19px]" style={{ color: "rgba(33,28,22,.7)" }}>
              See what a guideline says, what might change the answer, and what to discuss with your care team.
            </p>

            <div className="grid w-full max-w-[850px] gap-3 text-left sm:grid-cols-2" aria-label="Choose how to use OpenRx">
              <article className="flex flex-col items-start gap-3 rounded-xl border border-[#ded8cc] bg-white p-5 sm:p-6">
                <MonoLabel>For patients</MonoLabel>
                <h2 className="text-xl font-semibold">What screenings might I need?</h2>
                <p className="text-[15px] leading-relaxed text-[#5b5046]">Check what may be due and bring the source and next steps to your clinician.</p>
                <Link href="/screening" className="mt-auto inline-flex min-h-11 items-center rounded-lg px-4 text-[14px] font-semibold text-white" style={{ background: ember }}>
                  Check my screening — free
                </Link>
              </article>
              <article className="flex flex-col items-start gap-3 rounded-xl border border-[#ded8cc] bg-white p-5 sm:p-6">
                <MonoLabel>For care teams</MonoLabel>
                <h2 className="text-xl font-semibold">How do I prepare an appeal?</h2>
                <p className="text-[15px] leading-relaxed text-[#5b5046]">Use a sample insurance denial to see how OpenRx assembles an appeal draft for human review.</p>
                <Link href="/demo" className="mt-auto inline-flex min-h-11 items-center rounded-lg border border-[#b5aa9b] px-4 text-[14px] font-semibold">
                  Try the sample appeal
                </Link>
              </article>
            </div>
            <div className="flex w-full max-w-[850px] flex-col items-center gap-2">
              <p className="text-sm font-semibold">Just looking? Run a sample question.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {exampleQuestions.map(({ label, prompt }) => (
                  <Link key={label} href={{ pathname: "/chat", query: { prompt, autorun: "1" } }} prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-full border border-[#ded8cc] bg-white px-4 text-sm text-[#51473f]">
                    {label}
                  </Link>
                ))}
              </div>
              <p className="max-w-[58ch] text-sm leading-relaxed text-[#5b5046]">
                These examples use fictional details. For your own question, <Link href="/chat" className="font-medium underline underline-offset-2">open chat</Link> without names or identifying details.{" "}
                <Link href="/privacy-explained" className="font-medium underline underline-offset-2">How OpenRx handles data</Link>
              </p>
            </div>

            {/* Demo panel */}
            <div
              className="mt-8 w-full max-w-[920px] overflow-hidden rounded-[14px] border bg-white text-left"
              style={{ borderColor: "rgba(33,28,22,.14)", boxShadow: "0 12px 32px -24px rgba(33,28,22,.22)" }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-[18px]"
                style={{ borderColor: "rgba(33,28,22,.1)" }}
              >
                <div className="flex gap-1.5 font-landing-mono text-[12.5px]">
                  <span className="rounded-md px-3 py-1.5 font-medium" style={{ background: ink, color: paper }}>
                    Screening
                  </span>
                  <Link href={{ pathname: "/chat", query: { topic: "coverage" } }} className="rounded-md px-3 py-1.5" style={{ color: "rgba(33,28,22,.7)" }}>
                    Coverage
                  </Link>
                  <Link href="/providers" className="rounded-md px-3 py-1.5" style={{ color: "rgba(33,28,22,.7)" }}>
                    Find care
                  </Link>
                </div>
                <div className="hidden items-center gap-2 font-landing-mono text-[11.5px] sm:flex" style={{ color: "rgba(33,28,22,.65)" }}>
                  <span>input</span>
                  <span className="flex overflow-hidden rounded-md border" style={{ borderColor: "rgba(33,28,22,.15)" }}>
                    <span className="px-2.5 py-1" style={{ background: "#f2ede3", color: ink }}>
                      Plain English
                    </span>
                    <span className="px-2.5 py-1">Structured</span>
                  </span>
                </div>
              </div>
              <div className="grid lg:grid-cols-[1fr_1.15fr]">
                <div
                  className="flex flex-col gap-4 border-b p-5 sm:p-6 lg:border-b-0 lg:border-r"
                  style={{ borderColor: "rgba(33,28,22,.1)" }}
                >
                  <MonoLabel>Sample only · fictional details</MonoLabel>
                  <p className="text-[16px] leading-[1.55]">{demoPrompt}</p>
                  <dl className="flex flex-col gap-1.5 font-landing-mono text-[12.5px]" style={{ color: "rgba(33,28,22,.65)" }}>
                    {example.facts.map(([label, value], index) => (
                      <div
                        key={label}
                        className={`flex justify-between gap-4 pb-1.5 ${index < example.facts.length - 1 ? "border-b border-dashed" : ""}`}
                        style={{ borderColor: "rgba(33,28,22,.12)" }}
                      >
                        <dt>{label}</dt>
                        <dd style={{ color: ink }}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <span className="font-landing-mono text-[11.5px]" style={{ color: "rgba(33,28,22,.65)" }}>
                    engine/{example.result.engineVersion}
                  </span>
                </div>
                <div className="flex flex-col gap-3.5 p-5 sm:p-6" style={{ background: "#fdfcf9" }}>
                  <MonoLabel>Deterministic response</MonoLabel>
                  {recommendation ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className="rounded-[5px] px-2 py-0.5 font-landing-mono text-[11px] font-medium uppercase text-white"
                          style={{ background: "#1f7a4d" }}
                        >
                          {recommendation.status.replaceAll("_", " ")}
                        </span>
                        <span className="text-[17px] font-semibold">{recommendation.screeningName}</span>
                      </div>
                      <p className="text-[14.5px] leading-[1.55]" style={{ color: "rgba(33,28,22,.75)" }}>
                        {recommendation.patientFriendlyExplanation}
                      </p>
                      <div className="flex flex-wrap gap-2 font-landing-mono text-[12px]">
                        <span className="rounded-full border bg-white px-2.5 py-1" style={{ borderColor: "rgba(33,28,22,.15)" }}>
                          {example.source?.organization || recommendation.sourceSystem} {sourceYear}
                        </span>
                        {recommendation.evidenceGrade ? (
                          <span className="rounded-full border bg-white px-2.5 py-1" style={{ borderColor: "rgba(33,28,22,.15)" }}>
                            Grade {recommendation.evidenceGrade}
                          </span>
                        ) : null}
                        {example.source?.url ? (
                          <a
                            href={example.source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full border bg-white px-2.5 py-1"
                            style={{ borderColor: "rgba(33,28,22,.15)", color: ember }}
                          >
                            rule: {recommendation.id} ↗
                          </a>
                        ) : (
                          <span className="rounded-full border bg-white px-2.5 py-1" style={{ borderColor: "rgba(33,28,22,.15)", color: ember }}>
                            rule: {recommendation.id}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5 border-t pt-3" style={{ borderColor: "rgba(33,28,22,.1)" }}>
                        <MonoLabel>What could change this</MonoLabel>
                        <span className="text-[13.5px] leading-normal" style={{ color: "rgba(33,28,22,.7)" }}>
                          Family history, prior colonoscopy or stool testing, inflammatory bowel disease
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={{ pathname: "/providers", query: { kind: "lab" } }}
                          className="rounded-[7px] px-4 py-2 text-[13px] font-medium"
                          style={{ background: ink, color: paper }}
                        >
                          Find a screening site
                        </Link>
                        <Link
                          href={{ pathname: "/providers", query: { kind: "provider" } }}
                          className="rounded-[7px] border px-4 py-2 text-[13px] font-medium"
                          style={{ borderColor: "rgba(33,28,22,.2)", color: ink }}
                        >
                          Find a clinician
                        </Link>
                      </div>
                    </>
                  ) : (
                    <p className="text-[14px]" style={{ color: "rgba(33,28,22,.7)" }}>
                      No applicable rule found. Route to clinician review.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Sources strip */}
            <div
              className="mt-7 flex flex-wrap items-center justify-center gap-x-9 gap-y-2 font-landing-mono text-[13px]"
              style={{ color: "rgba(33,28,22,.65)" }}
            >
              <span className="text-[11px] uppercase tracking-[0.08em]">Guideline sources</span>
              {["USPSTF", "ACS", "NCCN", "CDC", "CMS"].map((source) => (
                <span key={source} style={{ color: "rgba(33,28,22,.7)" }}>
                  {source}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Feature rows */}
        <section
          id="product"
          aria-labelledby="product-heading"
          className="border-t px-4 py-16 sm:px-10 sm:py-[72px]"
          style={{ borderColor: "rgba(33,28,22,.12)" }}
        >
          <h2 id="product-heading" className="sr-only">
            Product
          </h2>
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-[18px]">
            <div className="grid gap-[18px] md:grid-cols-2">
              <div
                className="flex flex-col gap-3.5 rounded-[14px] border bg-white p-6 sm:p-8"
                style={{ borderColor: "rgba(33,28,22,.14)" }}
              >
                <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: ember }}>
                  Evidence
                </span>
                <h3 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] sm:text-[27px]" style={{ color: ink }}>
                  Sources you can check
                </h3>
                <p className="text-[15px] leading-[1.55]" style={{ color: "rgba(33,28,22,.65)" }}>
                  See the guideline behind an applicable rule, with its date and evidence grade when available.
                </p>
                <div
                  className="mt-2 overflow-x-auto rounded-[10px] p-4 font-landing-mono text-[12.5px] leading-[1.7]"
                  style={{ background: "#f2ede3", color: "rgba(33,28,22,.7)" }}
                >
                  &quot;source&quot;: &quot;{example.source?.organization || "USPSTF"}&quot;
                  <br />
                  &quot;grade&quot;: &quot;{recommendation?.evidenceGrade || "B"}&quot;
                  <br />
                  &quot;published&quot;: &quot;{example.source?.versionOrDate || "2021-05-18"}&quot;
                  <br />
                  &quot;rule&quot;: &quot;{recommendation?.id || "uspstf-average-risk-colorectal"}&quot;
                  <br />
                  <span style={{ color: ember }}>&quot;link&quot;: &quot;uspreventiveservices…↗&quot;</span>
                </div>
              </div>
              <div
                className="flex flex-col gap-3.5 rounded-[14px] border bg-white p-6 sm:p-8"
                style={{ borderColor: "rgba(33,28,22,.14)" }}
              >
                <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: ember }}>
                  Audit
                </span>
                <h3 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] sm:text-[27px]" style={{ color: ink }}>
                  Logic you can audit
                </h3>
                <p className="text-[15px] leading-[1.55]" style={{ color: "rgba(33,28,22,.65)" }}>
                  What was understood, which rule fired, what&apos;s missing, where uncertainty remains.
                </p>
                <div
                  className="mt-2 flex flex-col gap-2 rounded-[10px] p-4 font-landing-mono text-[12.5px]"
                  style={{ background: "#f2ede3", color: "rgba(33,28,22,.7)" }}
                >
                  <span>
                    <span style={{ color: "#1f7a4d" }}>✓</span> facts_used: age, sex, history
                  </span>
                  <span>
                    <span style={{ color: "#1f7a4d" }}>✓</span> rule_fired: {recommendation?.id || "uspstf-average-risk-colorectal"}
                  </span>
                  <span>
                    <span style={{ color: ember }}>△</span> context: confirm prior screening history
                  </span>
                  <span>
                    <span style={{ color: ember }}>△</span> boundary: example only, not a diagnosis
                  </span>
                </div>
              </div>
            </div>
            <div
              className="grid items-center gap-8 rounded-[14px] border p-6 sm:p-8 md:grid-cols-2"
              style={{ borderColor: "rgba(33,28,22,.14)", background: ink, color: paper }}
            >
              <div className="flex flex-col gap-3.5">
                <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: "#e0704a" }}>
                  Action
                </span>
                <h3 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] sm:text-[27px]" style={{ color: paper }}>
                  From answer to action in one workflow
                </h3>
                <p className="text-[15px] leading-[1.55]" style={{ color: "rgba(247,244,238,.65)" }}>
                  Find care or prepare a referral or appeal draft for review. Preparing a draft does not submit it.
                </p>
              </div>
              <div className="flex flex-col gap-2 font-landing-mono text-[13px]">
                <span
                  className="flex justify-between gap-3 rounded-lg border px-3.5 py-[11px]"
                  style={{ borderColor: "rgba(247,244,238,.2)" }}
                >
                  <span>1 · Find a screening site</span>
                  <span style={{ color: "#e0704a" }}>ready</span>
                </span>
                <span
                  className="flex justify-between gap-3 rounded-lg border px-3.5 py-[11px]"
                  style={{ borderColor: "rgba(247,244,238,.2)" }}
                >
                  <span>2 · Prepare specialist review request</span>
                  <span style={{ color: "#e0704a" }}>draft</span>
                </span>
                <span
                  className="flex justify-between gap-3 rounded-lg border px-3.5 py-[11px]"
                  style={{ borderColor: "rgba(247,244,238,.2)", background: "rgba(247,244,238,.06)" }}
                >
                  <span>3 · Prepare prior-auth packet</span>
                  <span style={{ color: "rgba(247,244,238,.6)" }}>awaits clinician ✎</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Benchmark */}
        <section
          aria-labelledby="benchmark-heading"
          className="border-t px-4 py-16 sm:px-10 sm:py-[72px]"
          style={{ borderColor: "rgba(33,28,22,.12)" }}
        >
          <div className="mx-auto grid w-full max-w-[1280px] items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
            <div className="flex flex-col gap-3.5">
              <span className="font-landing-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: ember }}>
                Benchmarks
              </span>
              <h2
                id="benchmark-heading"
                className="text-[30px] font-medium leading-[1.12] tracking-[-0.025em] sm:text-[38px]"
                style={{ color: ink }}
              >
                See what our benchmark checks
              </h2>
              <p className="text-[15.5px] leading-relaxed" style={{ color: "rgba(33,28,22,.65)" }}>
                The published run tested {benchmark.scenarioCount} screening and prior-authorization scenarios. Automated checks look for expected sources and key language. They do not establish clinical accuracy or outcomes.
              </p>
              <Link href="/benchmark" className="text-[14.5px] font-medium" style={{ color: ember }}>
                View benchmark results →
              </Link>
            </div>
            <div className="rounded-[14px] border border-[#ded8cc] bg-white p-5 sm:p-6">
              <p className="text-sm font-semibold">Published run · {benchmark.generatedAt.slice(0, 10)}</p>
              <dl className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {benchmarkGrades.map(({ key, label, color }) => (
                  <div key={key} className="flex items-center justify-between gap-2 rounded-lg bg-[#f7f4ee] px-3 py-2.5 sm:flex-col sm:items-start">
                    <dt className="text-sm text-[#554a40]">{label}</dt>
                    <dd className="text-2xl font-semibold tabular-nums" style={{ color }}>{benchmarkCounts[key]}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm leading-relaxed text-[#5b5046]">A scenario can pass without all checks being green. See the scoring method and individual results.</p>
            </div>
          </div>
        </section>

        {/* Trust row */}
        <section
          aria-labelledby="trust-heading"
          className="border-t px-4 py-12 sm:px-10 sm:py-14"
          style={{ borderColor: "rgba(33,28,22,.12)" }}
        >
          <h2 id="trust-heading" className="sr-only">
            Trust commitments
          </h2>
          <div className="mx-auto grid w-full max-w-[1280px] gap-8 md:grid-cols-3 md:gap-10">
            <div className="flex flex-col gap-2">
              <MonoLabel>Start without personal details</MonoLabel>
              <p className="text-[14.5px] leading-[1.55]" style={{ color: "rgba(33,28,22,.7)" }}>
                Try a sample case without providing personal details. Read the privacy explanation before sharing real health information.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <MonoLabel>Human review before action</MonoLabel>
              <p className="text-[14.5px] leading-[1.55]" style={{ color: "rgba(33,28,22,.7)" }}>
                OpenRx can prepare a draft. A clinician or care team reviews it before any external submission.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <MonoLabel>Version-stamped rules</MonoLabel>
              <p className="text-[14.5px] leading-[1.55]" style={{ color: "rgba(33,28,22,.7)" }}>
                When a guideline rule applies, its identifier and version show what the answer relied on.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="px-4 pb-10 pt-16 sm:px-10 sm:pt-[72px]" style={{ background: ink, color: paper }}>
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-12">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end sm:gap-8">
            <h2 className="max-w-[16ch] text-[32px] font-medium leading-[1.1] tracking-[-0.03em] sm:text-[44px]" style={{ color: paper }}>
              Imagine care you can verify
            </h2>
            <Link
              href="/chat"
              className="whitespace-nowrap rounded-lg px-6 py-3 text-[15px] font-medium text-white"
              style={{ background: ember }}
            >
              Ask OpenRx
            </Link>
          </div>
          <div
            className="grid gap-8 border-t pt-10 text-[13.5px] sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]"
            style={{ borderColor: "rgba(247,244,238,.15)" }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="grid h-5 w-5 place-items-center rounded-[5px] text-[12px] font-black"
                  style={{ background: ember, color: paper }}
                  aria-hidden
                >
                  +
                </span>
                <span className="text-[15px] font-semibold">OpenRx</span>
              </div>
              <p className="max-w-[40ch] text-[11.5px] leading-[1.6]" style={{ color: "rgba(247,244,238,.6)" }}>
                Educational, not medical advice or a diagnosis. OpenRx does not place clinical orders or replace
                clinician judgment. OpenRx does not claim HIPAA compliance or SOC 2 certification for public workflows.
              </p>
            </div>
            <nav className="flex flex-col gap-2" aria-label="Product" style={{ color: "rgba(247,244,238,.7)" }}>
              <MonoLabel tone="light">Product</MonoLabel>
              <Link href="/screening" style={{ color: "inherit" }}>
                Screening
              </Link>
              <Link href={{ pathname: "/chat", query: { topic: "coverage" } }} style={{ color: "inherit" }}>
                Coverage
              </Link>
              <Link href="/providers" style={{ color: "inherit" }}>
                Find care
              </Link>
              <Link href="/benchmark" style={{ color: "inherit" }}>
                Benchmark
              </Link>
            </nav>
            <nav className="flex flex-col gap-2" aria-label="Audiences" style={{ color: "rgba(247,244,238,.7)" }}>
              <MonoLabel tone="light">Audiences</MonoLabel>
              <Link href="/screening" style={{ color: "inherit" }}>
                Patients
              </Link>
              <Link href="/demo" style={{ color: "inherit" }}>
                Clinicians
              </Link>
              <Link href="/trust" style={{ color: "inherit" }}>
                Health systems
              </Link>
            </nav>
            <nav className="flex flex-col gap-2" aria-label="Company" style={{ color: "rgba(247,244,238,.7)" }}>
              <MonoLabel tone="light">Company</MonoLabel>
              <Link href="/trust" style={{ color: "inherit" }}>
                Trust
              </Link>
              <Link href="/privacy-explained" style={{ color: "inherit" }}>
                Privacy
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}
