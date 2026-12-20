import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { analyze, failures, findOrgArticle, isCleft, LIMITS, lengthStats, main, orgDisplayText, orgParagraphs, splitSentences } from "./rhythm.mjs"

function org(id, body, extra = "") {
  return [
    "* 見出し",
    ":properties:",
    `:export_file_name: generated/contents/blog/2026/${id}`,
    ":export_date: 2026-12-01 10:00",
    extra,
    ":end:",
    body,
  ].filter((line) => line !== "").join("\n")
}

test("orgDisplayText keeps only the visible text of links, footnotes and inline markup", () => {
  assert.equal(orgDisplayText("[[https://example.com/very/long/path][名前]]です。"), "名前です。")
  assert.equal(orgDisplayText("画像[[./img/a.png]]です。"), "画像です。")
  assert.equal(orgDisplayText("脚注[fn:1]です。"), "脚注です。")
  assert.equal(orgDisplayText("=nil= と =t= と *強調* を使います。"), "nil と t と 強調 を使います。")
  assert.equal(orgDisplayText("式 a=b=c はそのままです。"), "式 a=b=c はそのままです。")
})

test("findOrgArticle matches the export file name exactly, not export_original", () => {
  const ja = org("abc123", "日本語の本文です。")
  const en = [
    "* English",
    ":properties:",
    ":export_file_name: generated/contents/blog/2026/def456",
    ":export_original: /blog/2026/abc123",
    ":end:",
    "English body.",
  ].join("\n")
  const source = `${en}\n${ja}\n`
  assert.match(findOrgArticle(source, "abc123"), /日本語の本文/)
  assert.equal(findOrgArticle(source, "abc12"), null)
  assert.equal(findOrgArticle(source, "missing"), null)
})

test("orgParagraphs skips blocks, tables, lists, headings, indented lines and link-only paragraphs", () => {
  const article = org("abc123", [
    "最初の文です。",
    "",
    "#+begin_src sh",
    "echo 本文ではありません。",
    "#+end_src",
    "",
    "| 表 | です |",
    "- リストです。",
    "** 小見出し",
    "   字下げした続きです。",
    "",
    "[[github:conao3/x::Lean][カード]]",
    "",
    "[[tweet:x/1::Asia/Tokyo::名前][複数行の",
    "ツイートです。]]",
    "",
    "[[https://example.com][リンク]] で始まる文も本文です。",
  ].join("\n"))
  assert.deepEqual(orgParagraphs(article), ["最初の文です。", "リンク で始まる文も本文です。"])
})

test("sentence lengths are measured on display text without URLs", () => {
  const url = `https://example.com/${"x".repeat(200)}`
  const paragraphs = orgParagraphs(org("abc123", `[[${url}][名前]]を作りました。\n短い文です。`))
  const stats = analyze(paragraphs)
  assert.deepEqual(stats.sentences.map((s) => s.length), [9, 6])
  assert.equal(stats.mean, 7.5)
  assert.equal(stats.sd, 1.5)
  assert.equal(stats.cv, 0.2)
})

test("lengthStats handles empty and uniform input", () => {
  assert.deepEqual(lengthStats([]), { mean: 0, sd: 0, cv: 0 })
  assert.deepEqual(lengthStats([10, 10]), { mean: 10, sd: 0, cv: 0 })
})

test("splitSentences splits after Japanese and ASCII terminators and drops fragments", () => {
  assert.deepEqual(splitSentences("一つ目です。二つ目！三つ目?。"), ["一つ目です。", "二つ目！", "三つ目?"])
})

test("analyze reports sentences per paragraph, comma rate and cleft sentences", () => {
  const stats = analyze(["これは、文です。次の文です。", "作ったのは、このツールです。"])
  assert.equal(stats.paragraphs, 2)
  assert.equal(stats.perParagraph, 1.5)
  const chars = "これは、文です。次の文です。作ったのは、このツールです。".length
  assert.equal(stats.commaRate, (2 / chars) * 100)
  assert.deepEqual(stats.clefts, ["作ったのは、このツールです。"])
  assert.equal(isCleft("試したのは、2つだけ。"), true)
  assert.equal(isCleft("試したのは2つです。"), false)
})

test("failures applies each limit at its boundary", () => {
  const ok = { perParagraph: LIMITS.perParagraph, cv: LIMITS.cvMin, commaRate: LIMITS.commaRate, clefts: ["a"] }
  assert.deepEqual(failures(ok), [])
  const bad = { perParagraph: 2.1, cv: 0.3, commaRate: 2.5, clefts: ["a", "b"] }
  assert.equal(failures(bad).length, 4)
  assert.match(failures(bad)[1], /0\.30 < 0\.34/)
})

test("main keeps the CLI contract: 0 on pass, 1 on failure, 2 on usage errors", () => {
  const dir = mkdtempSync(join(tmpdir(), "rhythm-"))
  try {
    const file = join(dir, "contents.org")
    const varied = "短い文です。\n\nこれはもう少しだけ長い文になっていて読点がなくても読みやすく書けています。\n\n中くらいの長さの文です。"
    const flat = "同じ長さの文です。\n同じ長さの文です。\n同じ長さの文です。"
    writeFileSync(file, `${org("aaaaaa", varied)}\n${org("bbbbbb", flat)}\n`)
    const log = console.log
    const error = console.error
    console.log = () => {}
    console.error = () => {}
    try {
      assert.equal(main(["aaaaaa", file]), 0)
      assert.equal(main(["bbbbbb", file]), 1)
      assert.equal(main(["cccccc", file]), 2)
      assert.equal(main([]), 2)
    } finally {
      console.log = log
      console.error = error
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
