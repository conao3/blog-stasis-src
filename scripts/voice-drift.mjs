// Measure how far a Japanese blog post drifts from the golden corpus in style/golden.json.
//
// Usage:
//   node scripts/voice-drift.mjs <ID | path.md> [org file] [--md] [--strict]   check one post
//   node scripts/voice-drift.mjs --trend [N] [--strict]                       medians of the latest N posts
//   node scripts/voice-drift.mjs --diff <rev1> <rev2> <ID> [--md] [--strict]  compare two revisions of one post
//   node scripts/voice-drift.mjs --check-golden                               verify golden corpus hashes
//
// Warnings exit 0 unless --strict is given. --check-golden exits 1 on any mismatch. Usage errors exit 2.

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { cleanInline, loadFiles, parseHeader, stripFences } from "./post-index.mjs"
import { findOrgArticle, lengthStats, orgDisplayText, orgParagraphs, splitSentences } from "./rhythm.mjs"

export const GOLDEN_PATH = "style/golden.json"
export const BAND_METRICS = ["perParagraph", "meanLen", "p90Len", "cv", "narratorRate", "defensiveRate"]
const LONG_SENTENCE = 90

export function compileMarkers(markers) {
  return {
    narrator: new RegExp(markers.narrator, "g"),
    defensive: new RegExp(markers.defensive, "g"),
    specLead: Object.fromEntries(Object.entries(markers.specLead).map(([k, v]) => [k, new RegExp(v)])),
    specLeadSentences: markers.specLeadSentences,
  }
}

function tableRows(lines, display) {
  return lines
    .filter((line) => !/^\|[-+:|\s]*\|?$/.test(line.trim()))
    .map((line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => display(cell).trim()))
}

function groupTables(lines, display) {
  const tables = []
  let current = []
  for (const line of [...lines, ""]) {
    if (line.trimStart().startsWith("|")) current.push(line)
    else if (current.length) {
      tables.push(tableRows(current, display))
      current = []
    }
  }
  return tables.filter((rows) => rows.length)
}

function countOrgBold(text) {
  const noCode = text.replace(/(^|[\s(（「『、。])([=~])(\S|\S.*?\S)\2(?=[\s)）」』、。.,:;!?！？]|$)/g, "$1 ")
  const star = noCode.match(/(^|[\s(（「『、。])\*(\S|\S.*?\S)\*(?=[\s)）」』、。.,:;!?！？]|$)/g) ?? []
  const html = noCode.match(/@@html:<strong>@@[\s\S]*?@@html:<\/strong>@@/g) ?? []
  return star.length + html.length
}

function countMdBold(text) {
  const noCode = text.replace(/`[^`]*`/g, " ")
  return (noCode.match(/\*\*[^*\n]+\*\*|<strong>[^<]+<\/strong>/g) ?? []).length
}

export function orgProse(article) {
  const allLines = article.split("\n")
  const titleLen = orgDisplayText((allLines[0] ?? "").replace(/^\*+\s+/, "")).trim().length
  const lines = []
  let inBlock = false
  let inBullet = false
  let bulletChars = 0
  let boldCount = 0
  for (const line of allLines.slice(1)) {
    const head = line.trimStart().toLowerCase()
    if (head.startsWith("#+begin")) {
      inBlock = true
      inBullet = false
      lines.push("")
      continue
    }
    if (head.startsWith("#+end")) {
      inBlock = false
      lines.push("")
      continue
    }
    lines.push(inBlock ? "" : line)
    if (inBlock) continue
    if (!line.trim()) {
      inBullet = false
      continue
    }
    const bullet = line.match(/^\s*(?:[-+]|\d+[.)])\s+(.*)$/)
    if (bullet) {
      inBullet = true
      boldCount += countOrgBold(bullet[1])
      bulletChars += orgDisplayText(bullet[1]).trim().length
      continue
    }
    if (inBullet && /^\s+/.test(line)) {
      const rest = line.trim()
      boldCount += countOrgBold(rest)
      bulletChars += orgDisplayText(rest).trim().length
      continue
    }
    inBullet = false
    if (/^\s/.test(line) || /^(:|#|\||\*+\s|\[fn:)/.test(line)) continue
    const trimmed = line.trim()
    if (/^\[\[[^\]]*\](\[[^\]]*\])?\]$/.test(trimmed)) continue
    boldCount += countOrgBold(trimmed)
  }
  return { titleLen, paragraphs: orgParagraphs(article), tables: groupTables(lines, orgDisplayText), bulletChars, boldCount }
}

function isBulletBlock(block) {
  const first = block.replace(/^\n+/, "")
  if (!first.trim() || /^( {4}|\t)/.test(first)) return false
  return /^([-*+]|\d+[.)])\s/.test(first.trimStart())
}

function isProseBlock(block) {
  const first = block.replace(/^\n+/, "")
  if (!first.trim() || /^( {4}|\t)/.test(first)) return false
  return !/^(#{1,6}\s|!\[|<|\||>|([-*+]|\d+[.)])\s|(-{3,}|\*{3,}|_{3,})\s*$)/.test(first.trimStart())
}

function htmlTables(body) {
  return [...body.matchAll(/<table\b[\s\S]*?<\/table>/g)]
    .map(([table]) => [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/g)]
      .map(([row]) => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => cleanInline(m[1]))))
    .filter((rows) => rows.length)
}

export function mdProse(text) {
  const parsed = parseHeader(text)
  const titleLen = cleanInline(parsed.meta.title).trim().length
  const body = stripFences(parsed.body)
  const paragraphs = []
  let bulletChars = 0
  let boldCount = 0
  for (const block of body.split(/\n\s*\n/)) {
    if (isBulletBlock(block)) {
      boldCount += countMdBold(block)
      const cleaned = cleanInline(
        block.split("\n").map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim()).join(""),
      )
      bulletChars += cleaned.length
      continue
    }
    if (!isProseBlock(block)) continue
    boldCount += countMdBold(block)
    const cleaned = cleanInline(block.split("\n").map((line) => line.trim()).join(""))
    if (cleaned) paragraphs.push(cleaned)
  }
  return { titleLen, paragraphs, tables: [...groupTables(body.split("\n"), cleanInline), ...htmlTables(body)], bulletChars, boldCount }
}

export function percentile(values, p) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const rank = p * (sorted.length - 1)
  const lo = Math.floor(rank)
  const hi = Math.ceil(rank)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo)
}

export function median(values) {
  return percentile(values, 0.5)
}

function countMatches(text, pattern) {
  pattern.lastIndex = 0
  return (text.match(pattern) ?? []).length
}

export function hasSpecLead(sentences, specLead, count) {
  const lead = sentences.slice(0, count).join("")
  return Object.values(specLead).every((pattern) => pattern.test(lead))
}

export function measure(prose, markers) {
  const sentences = prose.paragraphs.flatMap(splitSentences)
  const lengths = sentences.map((s) => s.length)
  const { mean, cv } = lengthStats(lengths)
  const text = sentences.join("")
  const chars = text.length
  const commas = (text.match(/、/g) ?? []).length
  const bulletChars = prose.bulletChars ?? 0
  const boldCount = prose.boldCount ?? 0
  const totalChars = chars + bulletChars
  const perKilo = (pattern) => (chars ? (countMatches(text, pattern) / chars) * 1000 : 0)
  return {
    titleLen: prose.titleLen ?? 0,
    chars,
    sentences: sentences.length,
    perParagraph: prose.paragraphs.length ? sentences.length / prose.paragraphs.length : 0,
    meanLen: mean,
    p90Len: percentile(lengths, 0.9),
    over90Rate: lengths.length ? lengths.filter((n) => n > LONG_SENTENCE).length / lengths.length : 0,
    commaRate: chars ? (commas / chars) * 100 : 0,
    boldRate: totalChars ? (boldCount / totalChars) * 1000 : 0,
    bulletShare: totalChars ? bulletChars / totalChars : 0,
    cv,
    narratorRate: perKilo(markers.narrator),
    defensiveRate: perKilo(markers.defensive),
    tables: prose.tables.length,
    maxTableCell: Math.max(0, ...prose.tables.flat(2).map((cell) => cell.length)),
    specLead: hasSpecLead(sentences, markers.specLead, markers.specLeadSentences),
  }
}

export function deriveBands(layerMetrics, thresholds) {
  const widen = thresholds.bandWiden
  const bands = {}
  for (const key of BAND_METRICS) {
    const values = layerMetrics.map((m) => m[key])
    bands[key] = { low: Math.min(...values) * (1 - widen), high: Math.max(...values) * (1 + widen) }
  }
  return { ...bands, ...thresholds.bands }
}

export function side(value, band) {
  if (value < band.low) return "↓"
  if (value > band.high) return "↑"
  return null
}

export function judge(metrics, bands, thresholds) {
  const rows = BAND_METRICS.map((key) => ({ key, value: metrics[key], limit: bands[key], dir: side(metrics[key], bands[key]) }))
  const upper = (key, max) => ({ key, value: metrics[key], limit: { low: null, high: max }, dir: metrics[key] > max ? "↑" : null })
  rows.push(upper("over90Rate", thresholds.over90RateMax))
  rows.push(upper("commaRate", thresholds.commaRateMax))
  rows.push(upper("boldRate", thresholds.boldRateMax))
  rows.push(upper("bulletShare", thresholds.bulletShareMax))
  rows.push(upper("tables", thresholds.tablesMax))
  rows.push(upper("maxTableCell", thresholds.maxTableCellMax))
  if (thresholds.titleLenMax !== undefined) rows.push(upper("titleLen", thresholds.titleLenMax))
  rows.push({ key: "specLead", value: metrics.specLead, limit: null, dir: metrics.specLead ? "↑" : null })
  return rows.map((row) => ({ ...row, status: row.dir ? "WARN" : "OK" }))
}

export function summarizeTrend(entries) {
  const keys = ["titleLen", "chars", "sentences", ...BAND_METRICS, "over90Rate", "commaRate", "boldRate", "bulletShare", "tables", "maxTableCell"]
  const metrics = Object.fromEntries(keys.map((key) => [key, median(entries.map((e) => e.metrics[key]))]))
  return {
    ids: entries.map((e) => e.id),
    metrics,
    tableShare: entries.length ? entries.filter((e) => e.metrics.tables > 0).length / entries.length : 0,
    specLeadShare: entries.length ? entries.filter((e) => e.metrics.specLead).length / entries.length : 0,
  }
}

export function diffMetrics(before, after, bands, thresholds) {
  const keys = ["titleLen", "chars", "sentences", ...BAND_METRICS, "over90Rate", "commaRate", "boldRate", "bulletShare", "tables", "maxTableCell"]
  const rows = keys.map((key) => ({ key, before: before[key], after: after[key], delta: after[key] - before[key] }))
  rows.push({ key: "specLead", before: before.specLead, after: after.specLead, delta: null })
  const warnings = []
  const meanDelta = after.meanLen - before.meanLen
  if (Math.abs(meanDelta) >= thresholds.meanLenDeltaWarn) {
    warnings.push(`meanLen changed by ${signed(meanDelta, 1)} (|Δ| >= ${thresholds.meanLenDeltaWarn})`)
  }
  for (const key of BAND_METRICS) {
    const from = side(before[key], bands[key])
    const to = side(after[key], bands[key])
    if (from && to && from !== to) warnings.push(`${key} jumped across the band (${from} ${fmt(key, before[key])} → ${to} ${fmt(key, after[key])})`)
  }
  return { rows, warnings }
}

export function sha256(text) {
  return createHash("sha256").update(text).digest("hex")
}

export function checkGolden(golden, root) {
  const problems = []
  for (const entry of golden.corpus) {
    const path = join(root, entry.path)
    if (!existsSync(path)) problems.push(`${entry.id}: missing ${entry.path}`)
    else {
      const actual = sha256(readFileSync(path))
      if (actual !== entry.sha256) problems.push(`${entry.id}: ${entry.path} sha256 ${actual} != ${entry.sha256}`)
    }
  }
  return problems
}

export function loadGolden(root) {
  return JSON.parse(readFileSync(join(root, GOLDEN_PATH), "utf8"))
}

export function goldenBands(golden, root, markers) {
  const entries = golden.corpus.filter((e) => golden.thresholds.bandLayers.includes(e.layer))
  return deriveBands(entries.map((e) => measure(mdProse(readFileSync(join(root, e.path), "utf8")), markers)), golden.thresholds)
}

function fmt(key, value) {
  if (typeof value === "boolean") return value ? "yes" : "no"
  if (["titleLen", "chars", "sentences", "tables", "maxTableCell"].includes(key)) return String(Math.round(value))
  if (["over90Rate", "bulletShare"].includes(key)) return `${(value * 100).toFixed(1)}%`
  if (key === "cv") return value.toFixed(3)
  return value.toFixed(2)
}

function signed(value, digits) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`
}

function fmtDelta(key, value) {
  if (["titleLen", "chars", "sentences", "tables", "maxTableCell"].includes(key)) return signed(value, 0)
  if (["over90Rate", "bulletShare"].includes(key)) return `${signed(value * 100, 1)}pt`
  return signed(value, key === "cv" ? 3 : 2)
}

function fmtLimit(key, limit) {
  if (key === "specLead") return "no"
  if (limit.low === null) return `<= ${fmt(key, limit.high)}`
  return `${fmt(key, limit.low)}–${fmt(key, limit.high)}`
}

export function formatJudgement(label, metrics, rows) {
  const lines = [`${label}: ${metrics.chars} chars, ${metrics.sentences} sentences`]
  for (const row of rows) {
    const status = row.dir && row.key !== "specLead" ? `WARN (${row.dir})` : row.status
    lines.push(`  ${row.key.padEnd(14)} ${fmt(row.key, row.value).padStart(8)}  ${fmtLimit(row.key, row.limit).padEnd(16)} ${status}`)
  }
  const warnings = rows.filter((r) => r.status === "WARN").length
  lines.push(warnings ? `${warnings} warning(s)` : "all metrics within band")
  return { text: lines.join("\n"), warnings }
}

export function formatTrend(summary, bands, thresholds) {
  const lines = [`trend over latest ${summary.ids.length} posts: ${summary.ids.join(" ")}`]
  const limits = {
    ...bands,
    over90Rate: { low: null, high: thresholds.over90RateMax },
    commaRate: { low: null, high: thresholds.commaRateMax },
    boldRate: { low: null, high: thresholds.boldRateMax },
    bulletShare: { low: null, high: thresholds.bulletShareMax },
    ...(thresholds.titleLenMax !== undefined ? { titleLen: { low: null, high: thresholds.titleLenMax } } : {}),
  }
  let warnings = 0
  const checkedKeys = [
    ...BAND_METRICS,
    "over90Rate",
    "commaRate",
    "boldRate",
    "bulletShare",
    ...(thresholds.titleLenMax !== undefined ? ["titleLen"] : []),
  ]
  for (const key of checkedKeys) {
    const value = summary.metrics[key]
    const limit = limits[key]
    const dir = limit.low === null ? (value > limit.high ? "↑" : null) : side(value, limit)
    const gap = dir === "↑" ? value - limit.high : dir === "↓" ? value - limit.low : 0
    if (dir) warnings++
    lines.push(`  ${key.padEnd(14)} ${fmt(key, value).padStart(8)}  ${fmtLimit(key, limit).padEnd(16)} ${dir ? `WARN (${dir}) ${fmtDelta(key, gap)}` : "OK"}`)
  }
  for (const key of ["chars", "sentences", "tables", "maxTableCell"]) lines.push(`  ${key.padEnd(14)} ${fmt(key, summary.metrics[key]).padStart(8)}  (median)`)
  lines.push(`  ${"tableShare".padEnd(14)} ${`${(summary.tableShare * 100).toFixed(0)}%`.padStart(8)}  (posts with tables)`)
  lines.push(`  ${"specLeadShare".padEnd(14)} ${`${(summary.specLeadShare * 100).toFixed(0)}%`.padStart(8)}  (posts opening with a spec sheet)`)
  lines.push(warnings ? `${warnings} warning(s)` : "all medians within band")
  return { text: lines.join("\n"), warnings }
}

export function formatDiff(label, diff) {
  const lines = [`${label}`]
  for (const row of diff.rows) {
    const delta = row.delta === null ? (row.before === row.after ? "" : "changed") : fmtDelta(row.key, row.delta)
    lines.push(`  ${row.key.padEnd(14)} ${fmt(row.key, row.before).padStart(8)} → ${fmt(row.key, row.after).padStart(8)}  ${delta}`)
  }
  for (const w of diff.warnings) lines.push(`WARN: overcorrection: ${w}`)
  lines.push(diff.warnings.length ? `${diff.warnings.length} warning(s)` : "no overcorrection")
  return { text: lines.join("\n"), warnings: diff.warnings.length }
}

export function latestPosts(files, count) {
  return files
    .filter((f) => f.rel.startsWith("blog/"))
    .map((f) => ({ id: f.rel.replace(/^.*\//, "").replace(/\.md$/, ""), rel: f.rel, text: f.text, meta: parseHeader(f.text).meta }))
    .filter((p) => !p.meta.draft && p.meta.lang === "ja" && p.meta.date)
    .sort((a, b) => (a.meta.date !== b.meta.date ? (a.meta.date < b.meta.date ? 1 : -1) : a.rel < b.rel ? -1 : 1))
    .slice(0, count)
}

function findMarkdown(files, id) {
  return files.find((f) => f.rel.replace(/^.*\//, "") === `${id}.md`)
}

export function parseArgs(argv) {
  const opts = { mode: "check", strict: false, md: false, positional: [] }
  for (const arg of argv) {
    if (arg === "--strict") opts.strict = true
    else if (arg === "--md") opts.md = true
    else if (arg === "--trend") opts.mode = "trend"
    else if (arg === "--diff") opts.mode = "diff"
    else if (arg === "--check-golden") opts.mode = "golden"
    else if (arg.startsWith("--")) throw new Error(`unknown option: ${arg}`)
    else opts.positional.push(arg)
  }
  return opts
}

function defaultGit(root) {
  return (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
}

function readPost(text, id, { md, label }) {
  if (md) return mdProse(text)
  const article = findOrgArticle(text, id)
  if (!article) throw new Error(`no article with ID ${id} in ${label}`)
  return orgProse(article)
}

export function main(argv, root = process.cwd(), git = defaultGit(root)) {
  const opts = parseArgs(argv)
  const golden = loadGolden(root)
  if (opts.mode === "golden") {
    const problems = checkGolden(golden, root)
    for (const p of problems) console.log(`MISMATCH: ${p}`)
    console.log(problems.length ? `${problems.length} of ${golden.corpus.length} golden files differ` : `${golden.corpus.length} golden files match`)
    return problems.length ? 1 : 0
  }
  const markers = compileMarkers(golden.markers)
  const bands = goldenBands(golden, root, markers)
  const exit = (warnings) => (opts.strict && warnings > 0 ? 1 : 0)
  if (opts.mode === "trend") {
    const count = opts.positional[0] === undefined ? golden.thresholds.trendCount : Number.parseInt(opts.positional[0], 10)
    if (!Number.isInteger(count) || count < 1) throw new Error("--trend N must be a positive integer")
    const posts = latestPosts(loadFiles(root), count)
    const summary = summarizeTrend(posts.map((p) => ({ id: p.id, metrics: measure(mdProse(p.text), markers) })))
    const { text, warnings } = formatTrend(summary, bands, golden.thresholds)
    console.log(text)
    return exit(warnings)
  }
  if (opts.mode === "diff") {
    const [rev1, rev2, id] = opts.positional
    if (!id) throw new Error("usage: node scripts/voice-drift.mjs --diff <rev1> <rev2> <ID> [--md] [--strict]")
    const measureAt = (rev) => {
      const path = opts.md
        ? git(["ls-tree", "-r", "--name-only", rev, "generated/contents"]).split("\n").find((p) => p.endsWith(`/${id}.md`))
        : "contents.org"
      if (!path) throw new Error(`no Markdown file for ${id} at ${rev}`)
      return measure(readPost(git(["show", `${rev}:${path}`]), id, { md: opts.md, label: `${rev}:${path}` }), markers)
    }
    const diff = diffMetrics(measureAt(rev1), measureAt(rev2), bands, golden.thresholds)
    const { text, warnings } = formatDiff(`${id}: ${rev1} → ${rev2} (${opts.md ? "Markdown" : "contents.org"})`, diff)
    console.log(text)
    return exit(warnings)
  }
  const [target, orgFile = "contents.org"] = opts.positional
  if (!target) throw new Error("usage: node scripts/voice-drift.mjs <ID | path.md> [org file] [--md] [--strict]")
  let prose
  let label
  if (target.endsWith(".md")) {
    prose = mdProse(readFileSync(resolve(root, target), "utf8"))
    label = target
  } else if (opts.md) {
    const file = findMarkdown(loadFiles(root), target)
    if (!file) throw new Error(`no Markdown file for ${target} under generated/contents`)
    prose = mdProse(file.text)
    label = `${target} (generated/contents/${file.rel})`
  } else {
    prose = readPost(readFileSync(resolve(root, orgFile), "utf8"), target, { md: false, label: orgFile })
    label = `${target} (${orgFile})`
  }
  const metrics = measure(prose, markers)
  const { text, warnings } = formatJudgement(label, metrics, judge(metrics, bands, golden.thresholds))
  console.log(text)
  return exit(warnings)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
