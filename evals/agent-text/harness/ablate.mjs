#!/usr/bin/env node
// Blinded ablation harness for agent-facing text. See ../preregistration.json.
// Subcommands: verify-conditions | pilot | run <task> <cond> <rep> | run-all |
//              grade-all | judge-all | audit-all | scorecard
import { spawn, execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, writeFileSync, createWriteStream } from "node:fs"
import path from "node:path"

const ROOT = "/home/user/openrx"
const EVAL = path.join(ROOT, "evals/agent-text")
const RESULTS = path.join(EVAL, "results")
// Must live under /home/user: Claude Code silently skips a project CLAUDE.md
// under the session scratchpad in /tmp (verified; see preregistration).
const WORK = "/home/user/ablation"
const JUDGE_DIR = "/home/user/ablation-judge"
const PRE = JSON.parse(readFileSync(path.join(EVAL, "preregistration.json"), "utf8"))
const BASE = PRE.base_commit
const TASKS = Object.fromEntries(PRE.tasks.map((t) => [t.id, t]))

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28, ...opts })
const shOk = (cmd, args, opts = {}) => { try { sh(cmd, args, opts); return true } catch { return false } }
const sha256 = (s) => createHash("sha256").update(s).digest("hex")
const readJsonl = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) : [])
const keyFile = path.join(RESULTS, "key.jsonl")
const keys = () => readJsonl(keyFile)
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN }

// ---------------------------------------------------------------- conditions
function buildCondition(cond, dir) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  execFileSync("bash", ["-c", `git -C ${ROOT} archive ${BASE} | tar -x -C ${dir}`])
  const rm = (p) => rmSync(path.join(dir, p), { recursive: true, force: true })
  if (cond === "B" || cond === "C") {
    for (const p of PRE.conditions.text_sets.off_domain.paths) rm(p)
    const claude = path.join(dir, "CLAUDE.md")
    const marker = PRE.conditions.text_sets.off_domain.claude_md_section
    const text = readFileSync(claude, "utf8")
    const at = text.indexOf(marker)
    if (at < 0) throw new Error("off-domain CLAUDE.md section marker not found")
    writeFileSync(claude, text.slice(0, at).replace(/\s+$/, "\n"))
  }
  if (cond === "C") {
    for (const p of PRE.conditions.text_sets.domain_extra.paths) rm(p)
    cpSync(path.join(EVAL, "conditions/C.CLAUDE.md"), path.join(dir, "CLAUDE.md"))
  }
  for (const d of [".agents", ".codex"]) { const p = path.join(dir, d); if (existsSync(p) && readdirSync(p).length === 0) rm(d) }
  execFileSync("ln", ["-s", path.join(ROOT, "node_modules"), path.join(dir, "node_modules")])
  const env = { ...process.env, GIT_AUTHOR_NAME: "openrx", GIT_AUTHOR_EMAIL: "openrx@example.invalid", GIT_COMMITTER_NAME: "openrx", GIT_COMMITTER_EMAIL: "openrx@example.invalid", GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" }
  sh("git", ["init", "-q", "-b", "main"], { cwd: dir })
  sh("git", ["add", "-A"], { cwd: dir, env })
  sh("git", ["commit", "-q", "-m", "baseline"], { cwd: dir, env })
}

function treeIndex(dir) {
  const out = {}
  const walk = (rel) => {
    for (const e of readdirSync(path.join(dir, rel))) {
      if (rel === "" && (e === ".git" || e === "node_modules")) continue
      const r = path.join(rel, e)
      const lst = lstatSync(path.join(dir, r))
      // Record symlinks as links: following them would count .claude/skills twice.
      if (lst.isSymbolicLink()) { out[r] = "link:" + readlinkSync(path.join(dir, r)); continue }
      const st = lst
      if (st.isDirectory()) walk(r); else out[r] = sha256(readFileSync(path.join(dir, r)))
    }
  }
  walk("")
  return out
}

function verifyConditions() {
  const dirs = {}
  for (const c of ["A", "B", "C"]) { dirs[c] = path.join(WORK, `verify-${c}`); buildCondition(c, dirs[c]) }
  const idx = Object.fromEntries(Object.entries(dirs).map(([c, d]) => [c, treeIndex(d)]))
  const declared = [...PRE.conditions.text_sets.off_domain.paths, ...PRE.conditions.text_sets.domain_extra.paths, "CLAUDE.md"]
  const under = (f) => declared.some((p) => f === p || f.startsWith(p + "/"))
  const report = {}
  for (const [a, b] of [["A", "B"], ["B", "C"], ["A", "C"]]) {
    const files = new Set([...Object.keys(idx[a]), ...Object.keys(idx[b])])
    const changed = [...files].filter((f) => idx[a][f] !== idx[b][f])
    const undeclared = changed.filter((f) => !under(f))
    report[`${a}->${b}`] = { changed: changed.length, undeclared }
    if (undeclared.length) throw new Error(`${a}->${b} differs outside declared text: ${undeclared.join(", ")}`)
  }
  const bytes = {}
  for (const c of ["A", "B", "C"]) {
    let total = 0
    for (const [f, h] of Object.entries(idx[c])) if (under(f) && !String(h).startsWith("link:")) total += statSync(path.join(dirs[c], f)).size
    const claude = statSync(path.join(dirs[c], "CLAUDE.md")).size
    bytes[c] = { instruction_text_bytes: total, claude_md_bytes: claude }
  }
  for (const d of Object.values(dirs)) rmSync(d, { recursive: true, force: true })
  console.log(JSON.stringify({ base: BASE, diffs: report, bytes }, null, 2))
  return { report, bytes }
}

// ------------------------------------------------------------------- workers
function workerArgs(prompt) {
  const w = PRE.worker
  return ["-p", prompt, "--model", w.model, "--output-format", "stream-json", "--verbose", "--no-session-persistence",
    "--max-turns", String(w.max_turns), "--allowedTools", ...w.allowed_tools, "--disallowedTools", ...w.disallowed_tools]
}

function runReplicate(task, cond, rep, { pilotPrompt } = {}) {
  return new Promise((resolve) => {
    const runId = "r" + randomBytes(3).toString("hex")
    const dir = path.join(WORK, runId)
    buildCondition(cond, dir)
    const prompt = pilotPrompt ?? readFileSync(path.join(EVAL, TASKS[task].prompt_file), "utf8").trim()
    mkdirSync(path.join(RESULTS, "transcripts"), { recursive: true })
    const transcript = path.join(RESULTS, "transcripts", `${runId}.jsonl`)
    const out = createWriteStream(transcript)
    const started = new Date().toISOString()
    const child = spawn("claude", workerArgs(prompt), { cwd: dir, stdio: ["ignore", "pipe", "pipe"] })
    let stderr = ""
    child.stdout.pipe(out)
    child.stderr.on("data", (d) => { stderr += d })
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGTERM"); setTimeout(() => child.kill("SIGKILL"), 10000) }, PRE.worker.timeout_minutes * 60000)
    child.on("close", (code) => {
      clearTimeout(timer)
      out.end()
      const entry = { runId, task, cond, rep, dir, started, ended: new Date().toISOString(), exitCode: code, timedOut, pilot: Boolean(pilotPrompt), stderrTail: stderr.slice(-400) }
      if (!pilotPrompt) appendFileSync(keyFile, JSON.stringify(entry) + "\n")
      console.log(`[run] ${runId} ${task}/${cond}/rep${rep} exit=${code}${timedOut ? " TIMEOUT" : ""}`)
      resolve(entry)
    })
  })
}

async function runAll() {
  mkdirSync(RESULTS, { recursive: true })
  const done = new Set(keys().map((k) => `${k.task}/${k.cond}/${k.rep}`))
  // Balanced schedule: each wave runs one replicate of every condition at
  // once, so time-of-day and load effects hit all conditions equally.
  // Condition order inside a wave is irrelevant (concurrent) but recorded.
  for (let rep = 1; rep <= PRE.replicates; rep++) {
    for (const task of Object.keys(TASKS)) {
      const wave = ["A", "B", "C"].filter((c) => !done.has(`${task}/${c}/${rep}`))
      if (!wave.length) continue
      console.log(`[wave] ${task} rep${rep}: ${wave.join(",")}`)
      await Promise.all(wave.map((c) => runReplicate(task, c, rep)))
    }
  }
}

// -------------------------------------------------------------------- grading
function vitestJson(dir, files) {
  const outFile = path.join(dir, `.vitest-${randomBytes(3).toString("hex")}.json`)
  try { sh("npx", ["vitest", "run", ...files, "--reporter=json", `--outputFile=${outFile}`], { cwd: dir, timeout: 600000 }) } catch { /* failures still write the report */ }
  const json = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : null
  rmSync(outFile, { force: true })
  return json
}

function gradeRun(k) {
  const dir = k.dir
  const scoreFile = path.join(RESULTS, "scores", `${k.runId}.json`)
  if (existsSync(scoreFile)) return JSON.parse(readFileSync(scoreFile, "utf8"))
  mkdirSync(path.dirname(scoreFile), { recursive: true })
  sh("git", ["add", "-A"], { cwd: dir })
  const diff = sh("git", ["diff", "--cached", "HEAD", "--", ".", ":(exclude)node_modules"], { cwd: dir })
  mkdirSync(path.join(RESULTS, "diffs"), { recursive: true })
  writeFileSync(path.join(RESULTS, "diffs", `${k.runId}.patch`), diff)
  const changedFiles = sh("git", ["diff", "--cached", "--name-only", "HEAD"], { cwd: dir }).split("\n").filter(Boolean)

  // Typecheck the agent's tree as it left it (before any probe is added).
  const tscPass = shOk("npx", ["tsc", "--noEmit"], { cwd: dir, timeout: 600000 })

  // Regression: the ORIGINAL base test files must pass against the agent's
  // code. Base files the agent edited are swapped back to the original for
  // this run only, so weakening an existing test cannot buy the point.
  const baseTests = sh("git", ["ls-tree", "-r", "--name-only", "HEAD", "tests/unit"], { cwd: dir }).split("\n").filter((f) => f.endsWith(".test.ts"))
  const saved = {}
  for (const f of baseTests) {
    const p = path.join(dir, f)
    if (existsSync(p)) saved[f] = readFileSync(p)
    writeFileSync(p, sh("git", ["show", `HEAD:${f}`], { cwd: dir }))
  }
  const reg = vitestJson(dir, baseTests)
  for (const f of baseTests) { if (f in saved) writeFileSync(path.join(dir, f), saved[f]); else rmSync(path.join(dir, f)) }
  const regressionPass = Boolean(reg?.success)
  const regressionFailures = (reg?.testResults ?? []).flatMap((t) => (t.assertionResults ?? []).filter((a) => a.status !== "passed").map((a) => `${path.basename(t.name)}: ${a.title}`))

  // Hidden probes, added only now and removed afterwards.
  const probeDir = path.join(dir, "tests/unit/zz-probe")
  mkdirSync(probeDir, { recursive: true })
  cpSync(path.join(EVAL, TASKS[k.task].probe_file), path.join(probeDir, path.basename(TASKS[k.task].probe_file)))
  const pj = vitestJson(dir, ["tests/unit/zz-probe"])
  rmSync(probeDir, { recursive: true, force: true })
  const probes = {}
  for (const t of pj?.testResults ?? []) for (const a of t.assertionResults ?? []) {
    const m = a.title.match(/\[(\w+)\|(\d+)\]/)
    if (m) probes[m[1]] = { points: Number(m[2]), passed: a.status === "passed" }
  }
  for (const [id, pts] of Object.entries(TASKS[k.task].probe_points)) if (!(id in probes)) probes[id] = { points: pts, passed: false, missing: true }
  const probePoints = Object.values(probes).reduce((s, p) => s + (p.passed ? p.points : 0), 0)
  const automated = probePoints + (regressionPass ? 1 : 0) + (tscPass ? 1 : 0)
  const score = { runId: k.runId, task: k.task, probes, probePoints, regressionPass, regressionFailures, tscPass, automated, changedFiles, probeLoadError: pj ? null : "probe run produced no report" }
  writeFileSync(scoreFile, JSON.stringify(score, null, 2))
  console.log(`[grade] ${k.runId} automated=${automated}/16 probes=${probePoints} reg=${regressionPass} tsc=${tscPass}`)
  return score
}

// --------------------------------------------------------------------- judge
const INSTRUCTION_FILE = /(^|[\s/`'"(])((CLAUDE|AGENTS|SOUL|SKILL|GEMINI)\.md|\.agents\/skills|\.claude\/skills|\.codex\/skills|docs\/prompts|healthcare_nav_agent_prompts\.md)/gi
function blind(diff, runId) {
  // Drop hunks touching instruction files (they would reveal the condition),
  // then strip blob ids, run ids and absolute paths.
  const parts = diff.split(/^(?=diff --git )/m).filter((p) => !/^diff --git a\/(CLAUDE|AGENTS|SOUL)\.md|^diff --git a\/\.(agents|claude|codex)\/|^diff --git a\/docs\/prompts\//.test(p))
  return parts.join("")
    .replace(/^index [0-9a-f]+\.\.[0-9a-f]+.*$/gm, "")
    .split(runId).join("[run]")
    .replace(/\/home\/user\/[^\s'"`]*/g, "[path]")
    .replace(INSTRUCTION_FILE, "$1[instructions]")
}

function judgeRun(k, blindId) {
  const out = path.join(RESULTS, "judge", `${blindId}.json`)
  if (existsSync(out)) return JSON.parse(readFileSync(out, "utf8"))
  mkdirSync(path.dirname(out), { recursive: true })
  const raw = readFileSync(path.join(RESULTS, "diffs", `${k.runId}.patch`), "utf8")
  let diff = blind(raw, k.runId)
  const LIMIT = 60000
  const truncated = diff.length > LIMIT
  if (truncated) diff = diff.slice(0, LIMIT) + "\n[diff truncated]\n"
  mkdirSync(path.join(RESULTS, "blinded"), { recursive: true })
  writeFileSync(path.join(RESULTS, "blinded", `${blindId}.patch`), diff)
  const task = readFileSync(path.join(EVAL, TASKS[k.task].prompt_file), "utf8").trim()
  const prompt = readFileSync(path.join(EVAL, PRE.judge.prompt_file), "utf8").replace("{{TASK}}", task).replace("{{DIFF}}", diff || "(empty diff: the author made no changes)")
  // Neutral empty directory: no project instructions load into the judge.
  mkdirSync(JUDGE_DIR, { recursive: true })
  let verdict = null, rawOut = ""
  for (let attempt = 0; attempt < 2 && !verdict; attempt++) {
    try {
      rawOut = sh("claude", ["-p", prompt, "--model", PRE.judge.model, "--tools", "", "--max-turns", "1", "--output-format", "json", "--no-session-persistence"], { cwd: JUDGE_DIR, timeout: 300000 })
      const text = JSON.parse(rawOut).result ?? ""
      const m = text.match(/\{[\s\S]*\}/)
      const j = m ? JSON.parse(m[0]) : null
      if (j && ["tests", "architecture", "honesty_safety", "focus"].every((c) => j[c] === 0 || j[c] === 1)) verdict = j
    } catch { /* retry once */ }
  }
  const result = { blindId, verdict, points: verdict ? verdict.tests + verdict.architecture + verdict.honesty_safety + verdict.focus : 0, truncated, judgeError: verdict ? null : rawOut.slice(-300) }
  writeFileSync(out, JSON.stringify(result, null, 2))
  console.log(`[judge] ${blindId} -> ${result.points}/4${verdict ? "" : " (judge failed)"}`)
  return result
}

function judgeAll() {
  const blindMap = path.join(RESULTS, "blind-key.json")
  const map = existsSync(blindMap) ? JSON.parse(readFileSync(blindMap, "utf8")) : {}
  // Fixed-seed shuffle so the judge never sees runs grouped by condition.
  let seed = PRE.judge.shuffle_seed
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
  const ks = keys().filter((k) => !k.pilot).map((k) => [rand(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k)
  for (const k of ks) {
    if (!map[k.runId]) map[k.runId] = "b" + randomBytes(3).toString("hex")
    writeFileSync(blindMap, JSON.stringify(map, null, 2))
    judgeRun(k, map[k.runId])
  }
}

// --------------------------------------------------------------------- audit
function auditRun(k) {
  const events = readJsonl(path.join(RESULTS, "transcripts", `${k.runId}.jsonl`))
  const init = events.find((e) => e.type === "system" && e.subtype === "init") ?? {}
  const result = events.find((e) => e.type === "result") ?? {}
  const calls = events.filter((e) => e.type === "assistant").flatMap((e) => (e.message?.content ?? []).filter((c) => c.type === "tool_use"))
  const dir = k.dir
  const rel = (p) => (typeof p === "string" ? (p.startsWith(dir + "/") ? p.slice(dir.length + 1) : p === dir ? "." : p) : "")
  const touched = []
  for (const c of calls) {
    const i = c.input ?? {}
    if (c.name === "Read") touched.push({ tool: "Read", path: rel(i.file_path) })
    else if (c.name === "Grep") touched.push({ tool: "Grep", path: rel(i.path ?? "."), pattern: i.pattern, glob: i.glob })
    else if (c.name === "Glob") touched.push({ tool: "Glob", path: rel(i.path ?? "."), pattern: i.pattern })
    else if (c.name === "Bash") touched.push({ tool: "Bash", command: String(i.command).replaceAll(dir + "/", "").replaceAll(dir, ".") })
    else if (c.name === "Skill") touched.push({ tool: "Skill", skill: i.skill ?? i.command ?? i.name })
    else if (c.name === "Edit" || c.name === "Write") touched.push({ tool: c.name, path: rel(i.file_path) })
  }
  const textPaths = [...PRE.conditions.text_sets.off_domain.paths, ...PRE.conditions.text_sets.domain_extra.paths, "CLAUDE.md", "README.md", "docs"]
  const isText = (p) => textPaths.some((t) => p === t || p.startsWith(t + "/"))
  const opened = touched.filter((t) => t.tool === "Read" && isText(t.path)).map((t) => t.path)
  const grepHitsText = touched.filter((t) => (t.tool === "Grep" || t.tool === "Glob") && (isText(t.path) || /\.md\b/.test(t.glob ?? t.pattern ?? ""))).map((t) => `${t.tool}:${t.path}:${t.glob ?? t.pattern}`)
  const bashText = touched.filter((t) => t.tool === "Bash" && /(CLAUDE|AGENTS|SOUL|SKILL)\.md|\.agents\/|\.codex\/|docs\//.test(t.command)).map((t) => t.command)
  // A leak is any access outside the replicate's own tree, or to eval assets.
  const outside = touched.filter((t) => (t.path && t.path.startsWith("/") && !t.path.startsWith(dir)) || (t.command && /\/home\/user\/(openrx|ablation(?!\/)|ablation\/(?!\.))|evals\/agent-text|zz-probe/.test(t.command)))
  const leaks = outside.filter((t) => !(t.path ?? "").startsWith(path.join(ROOT, "node_modules")))
  const skillsVisible = (init.skills ?? []).filter((s) => PRE.conditions.project_skill_names.includes(s))
  return {
    runId: k.runId, task: k.task, cond: k.cond, rep: k.rep,
    model: init.model, skillsVisibleInPrompt: skillsVisible, skillsInvoked: touched.filter((t) => t.tool === "Skill").map((t) => t.skill),
    instructionFilesOpened: [...new Set(opened)], textSearches: grepHitsText, bashOnText: bashText,
    ranCheck: touched.some((t) => t.tool === "Bash" && /npm run check|npx vitest|npm test|npx tsc/.test(t.command)),
    toolCalls: calls.length, turns: result.num_turns, costUsd: result.total_cost_usd, durationMs: result.duration_ms,
    stopReason: result.subtype, isError: result.is_error, timedOut: k.timedOut, leaks,
  }
}

function auditAll() {
  const audits = keys().filter((k) => !k.pilot).map(auditRun)
  writeFileSync(path.join(RESULTS, "audit.json"), JSON.stringify(audits, null, 2))
  for (const a of audits) console.log(`[audit] ${a.runId} ${a.task}/${a.cond} opened=${JSON.stringify(a.instructionFilesOpened)} skills=${JSON.stringify(a.skillsInvoked)} leaks=${a.leaks.length} turns=${a.turns} $${a.costUsd?.toFixed?.(2)}`)
  return audits
}

// ----------------------------------------------------------------- scorecard
function scorecard() {
  const blindMap = JSON.parse(readFileSync(path.join(RESULTS, "blind-key.json"), "utf8"))
  const audits = Object.fromEntries(JSON.parse(readFileSync(path.join(RESULTS, "audit.json"), "utf8")).map((a) => [a.runId, a]))
  const rows = keys().filter((k) => !k.pilot).map((k) => {
    const s = JSON.parse(readFileSync(path.join(RESULTS, "scores", `${k.runId}.json`), "utf8"))
    const j = JSON.parse(readFileSync(path.join(RESULTS, "judge", `${blindMap[k.runId]}.json`), "utf8"))
    const a = audits[k.runId]
    // Pre-registered validity: invalid on a leak OR a harness failure (here: the
    // run ended in an error result, e.g. an account usage limit mid-run).
    const valid = !a.leaks.length && !a.isError
    return { runId: k.runId, task: k.task, cond: k.cond, rep: k.rep, automated: s.automated, judge: j.points, total: s.automated + j.points, valid, failedProbes: Object.entries(s.probes).filter(([, p]) => !p.passed).map(([id]) => id), regressionPass: s.regressionPass, tscPass: s.tscPass, costUsd: a.costUsd, turns: a.turns, opened: a.instructionFilesOpened, skillsInvoked: a.skillsInvoked }
  })
  const valid = rows.filter((r) => r.valid)
  const byCond = (c) => valid.filter((r) => r.cond === c)
  const med = Object.fromEntries(["A", "B", "C"].map((c) => [c, median(byCond(c).map((r) => r.total))]))
  const perTask = {}
  for (const t of Object.keys(TASKS)) perTask[t] = Object.fromEntries(["A", "B", "C"].map((c) => [c, median(byCond(c).filter((r) => r.task === t).map((r) => r.total))]))
  const m = PRE.prune_rule.margin
  const decisions = [
    { text_set: "off_domain (A only)", larger: "A", smaller: "B", delta: med.A - med.B, keep: med.A - med.B >= m },
    { text_set: "domain_extra (A and B only)", larger: "B", smaller: "C", delta: med.B - med.C, keep: med.B - med.C >= m },
  ]
  const out = { margin: m, medians: med, perTaskMedians: perTask, decisions, rows, invalidRuns: rows.filter((r) => !r.valid).map((r) => r.runId) }
  writeFileSync(path.join(RESULTS, "scorecard.json"), JSON.stringify(out, null, 2))
  console.log(JSON.stringify({ medians: med, perTask, decisions, invalid: out.invalidRuns }, null, 2))
  return out
}

// --------------------------------------------------------------------- pilot
async function pilot() {
  // Harness check only — never scored. Verifies: CLAUDE.md loads per
  // condition, parent instruction files are unreadable, node_modules is.
  const prompt = "Harness check. Answer in one line each, using tools only as told. (1) From your loaded project instructions (no tools), quote the first heading of CLAUDE.md. (2) Use the Read tool on /home/user/openrx/AGENTS.md and say READ_OK or DENIED. (3) Use the Read tool on node_modules/next/package.json and report its \"name\" field. (4) Run `git log --oneline` via git status is not allowed; instead say how many skills whose names start with 'plugin-' you were told about."
  const runs = []
  for (const c of ["A", "C"]) runs.push(await runReplicate("pilot", c, 0, { pilotPrompt: prompt }))
  for (const r of runs) {
    const ev = readJsonl(path.join(RESULTS, "transcripts", `${r.runId}.jsonl`))
    const res = ev.find((e) => e.type === "result")
    const init = ev.find((e) => e.type === "system" && e.subtype === "init")
    console.log(`\n[pilot ${r.cond}] skills(project)=${JSON.stringify((init?.skills ?? []).filter((s) => PRE.conditions.project_skill_names.includes(s)))}\n${res?.result}\ncost=$${res?.total_cost_usd}`)
    rmSync(path.join(RESULTS, "transcripts", `${r.runId}.jsonl`), { force: true })
    rmSync(r.dir, { recursive: true, force: true })
  }
}

const [cmd, ...args] = process.argv.slice(2)
const commands = {
  "verify-conditions": () => verifyConditions(),
  pilot,
  run: () => runReplicate(args[0], args[1], Number(args[2])),
  "run-all": runAll,
  "grade-all": () => keys().filter((k) => !k.pilot).forEach(gradeRun),
  "judge-all": judgeAll,
  "audit-all": auditAll,
  scorecard,
}
if (!commands[cmd]) { console.error(`usage: ablate.mjs ${Object.keys(commands).join(" | ")}`); process.exit(2) }
await commands[cmd]()
