import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import {
  BAND_METRICS, checkGolden, compileMarkers, deriveBands, diffMetrics, formatDiff, formatJudgement, formatTrend, goldenBands, hasSpecLead,
  judge, latestPosts, main, measure, median, mdProse, orgProse, parseArgs, percentile, sha256, side, summarizeTrend,
} from "./voice-drift.mjs"

const markers = {
  narrator: "思います|ですね",
  defensive: "ただし|必ず",
  specLead: { repository: "リポジトリ", license: "ライセンス", version: "バージョン|\\bv\\d+\\.\\d+" },
  specLeadSentences: 6,
}
const compiled = compileMarkers(markers)
const thresholds = {
  bandLayers: ["voice"], bandWiden: 0.1, bands: {}, over90RateMax: 0.2, commaRateMax: 2.0, boldRateMax: 2.0, bulletShareMax: 0.12, tablesMax: 1, maxTableCellMax: 10, meanLenDeltaWarn: 15, trendCount: 2,
}

function md({ title = "T", date = "2026-01-01 10:00", draft = false, lang = null, body }) {
  return [`Title: ${title}`, `Date: ${date}`, draft ? "Draft: true" : null, lang ? `Lang: ${lang}` : null, "", "", body]
    .filter((line) => line !== null).join("\n")
}

function orgArticle(id, body) {
  return ["* 見出し", ":properties:", `:export_file_name: generated/contents/blog/2026/${id}`, ":end:", body].join("\n")
}

const voiceBody = "便利だと思います。\n\n短いですね。\n\nこれは少しだけ長めの文として書いています。"
const longBody = `${"長".repeat(100)}です。\n\nただし${"必".repeat(80)}ずです。\n\nリポジトリはx、ライセンスはMIT、v1.0です。`

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "voice-drift-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (rel, text) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
    return rel
  }
  const corpus = [
    { id: "aaaaaa", layer: "voice", path: write("generated/contents/blog/2020/aaaaaa.md", md({ date: "2020-01-01", body: voiceBody })) },
    { id: "bbbbbb", layer: "structure", path: write("generated/contents/blog/2026/bbbbbb.md", md({ date: "2026-01-01 10:00", body: longBody })) },
  ].map((e) => ({ ...e, type: "oss-intro", commit: "0".repeat(40), sha256: sha256(readFileSync(join(root, e.path))) }))
  write("style/golden.json", JSON.stringify({ markers, thresholds, corpus }))
  write("generated/contents/blog/2026/cccccc.md", md({ date: "2026-03-01 10:00", body: voiceBody }))
  write("generated/contents/blog/2026/dddddd.md", md({ date: "2026-04-01 10:00", body: longBody }))
  write("generated/contents/blog/2026/eeeeee.md", md({ date: "2026-05-01 10:00", draft: true, body: voiceBody }))
  write("generated/contents/blog/2026/ffffff.md", md({ date: "2026-06-01 10:00", lang: "en", body: "English. Body." }))
  write("contents.org", `${orgArticle("cccccc", voiceBody)}\n${orgArticle("dddddd", longBody)}\n`)
  return { root, write, corpus }
}

function capture(fn) {
  const out = []
  const log = console.log
  console.log = (line) => out.push(line)
  try {
    return { code: fn(), out: out.join("\n") }
  } finally {
    console.log = log
  }
}

test("mdProse and orgProse produce the same paragraphs and tables for the same post", () => {
  const mdBody = [
    "[oj](https://example.com/oj) は `oj-prepare` を使う**ツール**です。",
    "次の行です。",
    "",
    "```sh\necho 本文ではありません。\n```",
    "",
    "    indented example",
    "",
    "<div class=\"github-card\"><a href=\"x\">card</a></div>",
    "",
    "- リスト",
    "",
    "| 列 | 値 |",
    "|---|---|",
    "| [名前](https://example.com) | 長いセル |",
  ].join("\n")
  const orgBody = [
    "[[https://example.com/oj][oj]] は =oj-prepare= を使う *ツール* です。",
    "次の行です。",
    "",
    "#+begin_src sh\necho 本文ではありません。\n#+end_src",
    "",
    "#+begin_example\nindented example\n#+end_example",
    "",
    "[[github:conao3/x::Lean][card]]",
    "",
    "- リスト",
    "",
    "| 列 | 値 |",
    "|---+---|",
    "| [[https://example.com][名前]] | 長いセル |",
  ].join("\n")
  const fromMd = mdProse(md({ body: mdBody }))
  const fromOrg = orgProse(orgArticle("abcdef", orgBody))
  assert.deepEqual(fromMd.paragraphs, ["oj は oj-prepare を使うツールです。次の行です。"])
  assert.deepEqual(fromOrg.paragraphs, ["oj は oj-prepare を使う ツール です。次の行です。"])
  assert.deepEqual(fromMd.tables, [[["列", "値"], ["名前", "長いセル"]]])
  assert.deepEqual(fromOrg.tables, fromMd.tables)
  assert.equal(fromMd.titleLen, 1)
  assert.equal(fromOrg.titleLen, 3)
  assert.equal(fromMd.boldCount, 1)
  assert.equal(fromOrg.boldCount, 1)
  assert.equal(fromMd.bulletChars, 3)
  assert.equal(fromOrg.bulletChars, 3)
})

test("mdProse reads HTML tables exported from Org", () => {
  const body = "本文です。\n\n<table>\n<thead><tr><th>保証</th></tr></thead>\n<tbody><tr><td><code>Subtype</code> &amp; 範囲</td></tr></tbody>\n</table>"
  assert.deepEqual(mdProse(md({ body })).tables, [[["保証"], ["Subtype & 範囲"]]])
})

test("percentile interpolates and median handles even counts and empty input", () => {
  assert.equal(percentile([10, 20, 30, 40, 50], 0.9), 46)
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.equal(median([]), 0)
})

test("measure computes length, marker, table and spec-lead metrics", () => {
  const prose = {
    paragraphs: ["便利だと、思います。", `ただし${"あ".repeat(90)}です。`],
    tables: [[["短い", "とても長いセルの中身"]]],
    bulletChars: 24,
    boldCount: 2,
  }
  const m = measure(prose, compiled)
  assert.equal(m.sentences, 2)
  assert.equal(m.chars, 10 + 96)
  assert.equal(m.perParagraph, 1)
  assert.equal(m.meanLen, 53)
  assert.equal(m.over90Rate, 0.5)
  assert.equal(m.commaRate, (1 / 106) * 100)
  assert.equal(m.boldRate, (2 / 130) * 1000)
  assert.equal(m.bulletShare, 24 / 130)
  assert.equal(m.narratorRate, (1 / 106) * 1000)
  assert.equal(m.defensiveRate, (1 / 106) * 1000)
  assert.equal(m.tables, 1)
  assert.equal(m.maxTableCell, 10)
  assert.equal(m.specLead, false)
  const empty = measure({ paragraphs: [], tables: [] }, compiled)
  assert.deepEqual([empty.chars, empty.meanLen, empty.over90Rate, empty.commaRate, empty.boldRate, empty.bulletShare, empty.narratorRate, empty.maxTableCell], [0, 0, 0, 0, 0, 0, 0, 0])
})

test("measure counts a sentence of exactly 90 characters as not long", () => {
  assert.equal(measure({ paragraphs: [`${"あ".repeat(89)}。`], tables: [] }, compiled).over90Rate, 0)
  assert.equal(measure({ paragraphs: [`${"あ".repeat(90)}。`], tables: [] }, compiled).over90Rate, 1)
})

test("hasSpecLead needs all three elements within the first N sentences", () => {
  const lead = ["作りました。", "リポジトリはxです。", "ライセンスはMITです。", "v0.1.0で試しました。"]
  assert.equal(hasSpecLead(lead, compiled.specLead, 6), true)
  assert.equal(hasSpecLead(lead, compiled.specLead, 3), false)
  assert.equal(hasSpecLead(lead.slice(0, 3), compiled.specLead, 6), false)
})

test("deriveBands widens the layer range and lets explicit bands override it", () => {
  const metrics = [
    Object.fromEntries(BAND_METRICS.map((k) => [k, 10])),
    Object.fromEntries(BAND_METRICS.map((k) => [k, 20])),
  ]
  const bands = deriveBands(metrics, { ...thresholds, bands: { cv: { low: 0.3, high: 0.9 } } })
  assert.deepEqual(bands.meanLen, { low: 9, high: 22 })
  assert.deepEqual(bands.cv, { low: 0.3, high: 0.9 })
})

test("side and judge treat band edges as inside and flag explicit limits", () => {
  const band = { low: 1, high: 2 }
  assert.equal(side(1, band), null)
  assert.equal(side(2, band), null)
  assert.equal(side(0.99, band), "↓")
  assert.equal(side(2.01, band), "↑")
  const bands = Object.fromEntries(BAND_METRICS.map((k) => [k, band]))
  const metrics = {
    ...Object.fromEntries(BAND_METRICS.map((k) => [k, 1.5])),
    meanLen: 3, cv: 0.5, over90Rate: 0.2, commaRate: 2.5, boldRate: 2.0, bulletShare: 0.15, tables: 2, maxTableCell: 10, specLead: true,
  }
  const rows = judge(metrics, bands, thresholds)
  const status = Object.fromEntries(rows.map((r) => [r.key, `${r.status}${r.dir ?? ""}`]))
  assert.equal(status.meanLen, "WARN↑")
  assert.equal(status.cv, "WARN↓")
  assert.equal(status.perParagraph, "OK")
  assert.equal(status.over90Rate, "OK")
  assert.equal(status.commaRate, "WARN↑")
  assert.equal(status.boldRate, "OK")
  assert.equal(status.bulletShare, "WARN↑")
  assert.equal(status.tables, "WARN↑")
  assert.equal(status.maxTableCell, "OK")
  assert.equal(status.specLead, "WARN↑")
  const rowsWithTitle = judge({ ...metrics, titleLen: 60 }, bands, { ...thresholds, titleLenMax: 58 })
  assert.equal(rowsWithTitle.find((r) => r.key === "titleLen")?.status, "WARN")
  assert.equal(rowsWithTitle.find((r) => r.key === "titleLen")?.dir, "↑")
  const { text, warnings } = formatJudgement("x", { ...metrics, chars: 10, sentences: 1 }, rows)
  assert.equal(warnings, 6)
  assert.match(text, /meanLen .* WARN \(↑\)/)
})

test("summarizeTrend reports medians, table share and spec-lead share", () => {
  const entries = [1, 2, 3].map((n) => ({
    id: `p${n}`,
    metrics: { ...Object.fromEntries(BAND_METRICS.map((k) => [k, n])), chars: n * 100, sentences: n, over90Rate: 0, commaRate: 1.0, boldRate: 0, bulletShare: 0, tables: n - 1, maxTableCell: 0, specLead: n === 3 },
  }))
  const summary = summarizeTrend(entries)
  assert.deepEqual(summary.ids, ["p1", "p2", "p3"])
  assert.equal(summary.metrics.meanLen, 2)
  assert.equal(summary.metrics.chars, 200)
  assert.equal(summary.tableShare, 2 / 3)
  assert.equal(summary.specLeadShare, 1 / 3)
  const bands = Object.fromEntries(BAND_METRICS.map((k) => [k, { low: 2.5, high: 3 }]))
  const { text, warnings } = formatTrend(summary, bands, thresholds)
  assert.equal(warnings, BAND_METRICS.length)
  assert.match(text, /meanLen .* WARN \(↓\) -0\.50/)
  assert.equal(summarizeTrend([]).tableShare, 0)
})

test("diffMetrics warns on a mean length change at the threshold and on band crossings", () => {
  const bands = Object.fromEntries(BAND_METRICS.map((k) => [k, { low: 40, high: 60 }]))
  const base = { ...Object.fromEntries(BAND_METRICS.map((k) => [k, 50])), chars: 100, sentences: 2, over90Rate: 0, commaRate: 1.0, boldRate: 0, bulletShare: 0, tables: 0, maxTableCell: 0, specLead: false }
  assert.deepEqual(diffMetrics(base, { ...base, meanLen: 64.9 }, bands, thresholds).warnings, [])
  assert.equal(diffMetrics(base, { ...base, meanLen: 65 }, bands, thresholds).warnings.length, 1)
  assert.equal(diffMetrics(base, { ...base, meanLen: 35 }, bands, thresholds).warnings.length, 1)
  const crossed = diffMetrics({ ...base, cv: 70 }, { ...base, cv: 30 }, bands, thresholds)
  assert.deepEqual(crossed.warnings, ["cv jumped across the band (↑ 70.000 → ↓ 30.000)"])
  const oneSide = diffMetrics({ ...base, cv: 70 }, { ...base, cv: 50 }, bands, thresholds)
  assert.deepEqual(oneSide.warnings, [])
  const { text, warnings } = formatDiff("label", diffMetrics(base, { ...base, chars: 150, specLead: true }, bands, thresholds))
  assert.equal(warnings, 0)
  assert.match(text, /chars .* \+50/)
  assert.match(text, /specLead .* changed/)
})

test("checkGolden reports missing and modified files without git", (t) => {
  const { root, write, corpus } = fixture(t)
  const golden = { corpus }
  assert.deepEqual(checkGolden(golden, root), [])
  write(corpus[0].path, "changed")
  rmSync(join(root, corpus[1].path))
  const problems = checkGolden(golden, root)
  assert.equal(problems.length, 2)
  assert.match(problems[0], /^aaaaaa: .* sha256 /)
  assert.match(problems[1], /^bbbbbb: missing /)
})

test("goldenBands uses only the configured layers", (t) => {
  const { root } = fixture(t)
  const golden = JSON.parse(readFileSync(join(root, "style/golden.json"), "utf8"))
  const voiceOnly = goldenBands(golden, root, compiled)
  const both = goldenBands({ ...golden, thresholds: { ...thresholds, bandLayers: ["voice", "structure"] } }, root, compiled)
  assert.ok(voiceOnly.meanLen.high < both.meanLen.high)
})

test("latestPosts keeps published Japanese blog posts newest first", (t) => {
  const { root } = fixture(t)
  const files = ["2020/aaaaaa", "2026/bbbbbb", "2026/cccccc", "2026/dddddd", "2026/eeeeee", "2026/ffffff"].map((p) => ({
    rel: `blog/${p}.md`,
    text: readFileSync(join(root, "generated/contents/blog", `${p}.md`), "utf8"),
  }))
  assert.deepEqual(latestPosts(files, 3).map((p) => p.id), ["dddddd", "cccccc", "bbbbbb"])
  assert.deepEqual(latestPosts([...files, { rel: "article/x.md", text: md({ date: "2027-01-01", body: "x" }) }], 1).map((p) => p.id), ["dddddd"])
})

test("parseArgs recognizes modes and flags", () => {
  assert.deepEqual(parseArgs(["abc", "--md", "--strict"]), { mode: "check", strict: true, md: true, positional: ["abc"] })
  assert.equal(parseArgs(["--trend", "3"]).mode, "trend")
  assert.equal(parseArgs(["--diff", "a", "b", "c"]).mode, "diff")
  assert.equal(parseArgs(["--check-golden"]).mode, "golden")
  assert.throws(() => parseArgs(["--nope"]), /unknown option/)
})

test("main single-post check reads Org by default, Markdown with --md or a path, and honours --strict", (t) => {
  const { root } = fixture(t)
  const quiet = capture(() => main(["cccccc"], root))
  assert.equal(quiet.code, 0)
  assert.match(quiet.out, /cccccc \(contents\.org\)/)
  assert.match(quiet.out, /all metrics within band/)
  assert.equal(capture(() => main(["cccccc", "--strict"], root)).code, 0)
  const drift = capture(() => main(["dddddd", "--strict"], root))
  assert.equal(drift.code, 1)
  assert.match(drift.out, /WARN/)
  assert.equal(capture(() => main(["dddddd"], root)).code, 0)
  assert.match(capture(() => main(["dddddd", "--md"], root)).out, /generated\/contents\/blog\/2026\/dddddd\.md/)
  assert.match(capture(() => main(["generated/contents/blog/2026/cccccc.md"], root)).out, /^generated\/contents\/blog\/2026\/cccccc\.md:/)
  assert.throws(() => main(["zzzzzz"], root), /no article with ID zzzzzz/)
  assert.throws(() => main(["zzzzzz", "--md"], root), /no Markdown file/)
  assert.throws(() => main([], root), /usage/)
})

test("main --trend summarizes the latest N posts", (t) => {
  const { root } = fixture(t)
  const result = capture(() => main(["--trend"], root))
  assert.equal(result.code, 0)
  assert.match(result.out, /trend over latest 2 posts: dddddd cccccc/)
  assert.match(capture(() => main(["--trend", "1"], root)).out, /latest 1 posts: dddddd/)
  assert.equal(capture(() => main(["--trend", "1", "--strict"], root)).code, 1)
  assert.throws(() => main(["--trend", "0"], root), /positive integer/)
})

test("main --diff measures two revisions through git show", (t) => {
  const { root } = fixture(t)
  const shortened = `${orgArticle("dddddd", voiceBody)}\n`
  const calls = []
  const git = (args) => {
    calls.push(args.join(" "))
    if (args[0] === "ls-tree") return "generated/contents/blog/2026/cccccc.md\ngenerated/contents/blog/2026/dddddd.md\n"
    const [rev, path] = args[1].split(":")
    if (path === "contents.org") return rev === "r1" ? readFileSync(join(root, "contents.org"), "utf8") : shortened
    return md({ body: rev === "r1" ? longBody : voiceBody })
  }
  const org = capture(() => main(["--diff", "r1", "r2", "dddddd", "--strict"], root, git))
  assert.equal(org.code, 1)
  assert.match(org.out, /dddddd: r1 → r2 \(contents\.org\)/)
  assert.match(org.out, /WARN: overcorrection: meanLen changed by -/)
  assert.deepEqual(calls, ["show r1:contents.org", "show r2:contents.org"])
  const markdown = capture(() => main(["--diff", "r1", "r2", "dddddd", "--md"], root, git))
  assert.equal(markdown.code, 0)
  assert.match(markdown.out, /\(Markdown\)/)
  assert.ok(calls.includes("show r1:generated/contents/blog/2026/dddddd.md"))
  assert.throws(() => main(["--diff", "r1", "r2", "zzzzzz", "--md"], root, git), /no Markdown file for zzzzzz at r1/)
  assert.throws(() => main(["--diff", "r1", "r2"], root, git), /usage/)
})

test("main --check-golden exits 1 and lists files that changed", (t) => {
  const { root, write, corpus } = fixture(t)
  const ok = capture(() => main(["--check-golden"], root))
  assert.equal(ok.code, 0)
  assert.match(ok.out, /2 golden files match/)
  write(corpus[1].path, "edited")
  const bad = capture(() => main(["--check-golden"], root))
  assert.equal(bad.code, 1)
  assert.match(bad.out, /MISMATCH: bbbbbb: generated\/contents\/blog\/2026\/bbbbbb\.md sha256/)
  assert.match(bad.out, /1 of 2 golden files differ/)
})

test("style/golden.json lists existing files with matching hashes and valid markers", () => {
  const golden = JSON.parse(readFileSync("style/golden.json", "utf8"))
  assert.deepEqual(checkGolden(golden, "."), [])
  assert.equal(golden.corpus.filter((e) => e.layer === "voice").length, 6)
  assert.equal(golden.corpus.filter((e) => e.layer === "structure").length, 2)
  for (const e of golden.corpus) assert.match(e.commit, /^[0-9a-f]{40}$/)
  const c = compileMarkers(golden.markers)
  assert.ok(c.narrator.test("と思います。"))
  assert.ok(c.defensive.test("ただし"))
  c.defensive.lastIndex = 0
  assert.ok(c.defensive.test("未提供"))
  c.defensive.lastIndex = 0
  assert.ok(c.defensive.test("対象外"))
  assert.equal(hasSpecLead(["ライセンスはApache-2.0です。", "リポジトリはxです。"], c.specLead, 6), false)
})
