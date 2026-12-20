import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import {
  buildIndex, crossLanguageLinks, extractHeadings, extractLinks, extractSummary, formatEntry, main, normalizeInternalUrl,
  parseArgs, parseHeader, queryIndex, serializeIndex,
} from "./post-index.mjs"

function post({ title, date = "2026-01-01 10:00", lang, original, tags, summary, draft, body = "本文です。" }) {
  return [
    `Title: ${title}`,
    `Date: ${date}`,
    draft ? "Draft: true" : null,
    lang ? `Lang: ${lang}` : null,
    original ? `Original: ${original}` : null,
    tags ? `Tags: ${tags}` : null,
    summary ? `Summary: ${summary}` : null,
    "",
    "",
    body,
  ].filter((line) => line !== null).join("\n")
}

const files = [
  { rel: "blog/2026/aaaaaa.md", text: post({ title: "Emacs 31の新機能", date: "2026-03-01 10:00", tags: "emacs release",
    body: "Emacs 31の新機能を紹介します。\n\n# 概要\n\n[英語版](/blog/2026/bbbbbb) と [関連](/blog/2026/cccccc.html#top)。" }) },
  { rel: "blog/2026/bbbbbb.md", text: post({ title: "New in Emacs 31", date: "2026-03-02 10:00", lang: "en", original: "/blog/2026/aaaaaa",
    tags: "emacs", body: "This post shows new features. It has screenshots.\n\nSee [the Japanese post](/blog/2026/aaaaaa) and [Lean](/blog/2026/dddddd/)." }) },
  { rel: "blog/2026/cccccc.md", text: post({ title: "Leanの話", date: "2026-02-01 10:00", tags: "lean", summary: "Lean の要約です。",
    body: "<div class=\"github-card\"><a href=\"https://github.com/x/y\">card</a></div>\n\n本文。" }) },
  { rel: "blog/2026/dddddd.md", text: post({ title: "Lean in English", date: "2026-02-02 10:00", lang: "en", tags: "lean",
    body: "Plain English body." }) },
  { rel: "blog/2026/eeeeee.md", text: post({ title: "下書き", date: "2026-04-01 10:00", draft: true,
    body: "[リンク](/blog/2026/cccccc)" }) },
  { rel: "article/topic.md", text: "Title: 全体地図\nUpdated: 2026-01-15 09:00\n\n\n地図です。\n\n## 節\n\n[a](https://s.conao3.com/blog/2026/aaaaaa.md)" },
]

test("parseHeader reads title, lang, original, tags, summary and draft", () => {
  const { meta, body } = parseHeader(post({ title: "T", lang: "en", original: "/blog/2026/aaaaaa.html", tags: "a b",
    summary: "Short  summary.", draft: true, body: "Body" }))
  assert.equal(meta.title, "T")
  assert.equal(meta.lang, "en")
  assert.equal(meta.original, "/blog/2026/aaaaaa")
  assert.deepEqual(meta.tags, ["a", "b"])
  assert.equal(meta.summary, "Short summary.")
  assert.equal(meta.draft, true)
  assert.equal(body.trim(), "Body")
  assert.equal(parseHeader("Title: X\n\nBody").meta.lang, "ja")
})

test("extractSummary prefers Summary override and skips cards, images and code", () => {
  assert.equal(extractSummary("本文。", "ja", "上書き"), "上書き")
  const body = [
    "<div class=\"github-card\"><a href=\"x\">card</a></div>",
    "![image](/img/a.png)",
    "```clojure\n(def x 1)\n```",
    "# 見出し",
    "> quote",
    "| a | b |",
    "[leaf.el](https://github.com/conao3/leaf.el) は `use-package` の代替です。二文目です。三文目です。",
  ].join("\n\n")
  assert.equal(extractSummary(body, "ja"), "leaf.el は use-package の代替です。二文目です。")
  assert.equal(extractSummary("This is one sentence about #![no_std] crates. Another one follows here.", "en"),
    "This is one sentence about #![no_std] crates. Another one follows here.")
  assert.equal(extractSummary("I build the site at <https://emacs-doc.conao3.com> with GitHub Actions.", "en"),
    "I build the site at https://emacs-doc.conao3.com with GitHub Actions.")
  const long = `${"word ".repeat(60)}end.`
  const cut = extractSummary(long, "en")
  assert.ok(cut.length <= 180)
  assert.ok(cut.endsWith("…"))
  assert.ok(!/\s…$/.test(cut))
})

test("extractHeadings keeps top-level headings outside code fences", () => {
  assert.deepEqual(extractHeadings("# A\n\n```\n# not\n```\n\n## B `x`\n\n### C"), ["A", "B x"])
})

test("normalizeInternalUrl handles .html, .md, anchors and absolute site URLs", () => {
  assert.equal(normalizeInternalUrl("/blog/2026/abc123.html#sec"), "/blog/2026/abc123")
  assert.equal(normalizeInternalUrl("https://s.conao3.com/blog/2026/abc123.md"), "/blog/2026/abc123")
  assert.equal(normalizeInternalUrl("/article/en/clojure-ecosystem/"), "/article/en/clojure-ecosystem")
  assert.equal(normalizeInternalUrl("/article/index"), null)
  assert.equal(normalizeInternalUrl("https://example.com/blog/2026/abc123"), null)
  assert.deepEqual(extractLinks("[a](/blog/2026/b.html) [c](/blog/2026/a#x)\n\n```\n[d](/blog/2026/z)\n```"),
    ["/blog/2026/a", "/blog/2026/b"])
})

test("buildIndex resolves pairs both ways, counts inbound links and excludes drafts", () => {
  const entries = buildIndex(files)
  const by = Object.fromEntries(entries.map((e) => [e.url, e]))
  assert.equal(by["/blog/2026/eeeeee"], undefined)
  assert.equal(by["/blog/2026/bbbbbb"].pair, "/blog/2026/aaaaaa")
  assert.equal(by["/blog/2026/aaaaaa"].pair, "/blog/2026/bbbbbb")
  assert.equal(by["/blog/2026/cccccc"].pair, null)
  assert.deepEqual(by["/blog/2026/aaaaaa"].linksTo, ["/blog/2026/bbbbbb", "/blog/2026/cccccc"])
  assert.equal(by["/blog/2026/aaaaaa"].inboundCount, 2)
  assert.equal(by["/blog/2026/cccccc"].inboundCount, 1)
  assert.equal(by["/blog/2026/cccccc"].summary, "Lean の要約です。")
  assert.equal(by["/article/topic"].date, "2026-01-15")
  assert.equal(by["/article/topic"].kind, "article")
  assert.deepEqual(by["/article/topic"].headings, ["節"])
  assert.deepEqual(entries.map((e) => e.url), [
    "/blog/2026/bbbbbb", "/blog/2026/aaaaaa", "/blog/2026/dddddd", "/blog/2026/cccccc", "/article/topic",
  ])
  assert.equal(serializeIndex(buildIndex([...files].reverse())), serializeIndex(entries))
  assert.ok(serializeIndex(entries).endsWith("]\n"))
  assert.equal(buildIndex(files, { includeDrafts: true }).find((e) => e.url === "/blog/2026/eeeeee").draft, true)
})

test("buildIndex resolves pairs when English is the original and Japanese is the translation", () => {
  const enFirst = [
    { rel: "blog/2026/111111.md", text: post({ title: "English original", date: "2026-03-01 10:00", lang: "en" }) },
    { rel: "blog/2026/222222.md", text: post({ title: "日本語訳", date: "2026-03-02 10:00", original: "/blog/2026/111111" }) },
  ]
  const by = Object.fromEntries(buildIndex(enFirst).map((e) => [e.url, e]))
  assert.equal(by["/blog/2026/111111"].pair, "/blog/2026/222222")
  assert.equal(by["/blog/2026/222222"].pair, "/blog/2026/111111")
})

test("queryIndex filters by lang, tag, text and orphans", () => {
  const entries = buildIndex(files)
  assert.deepEqual(queryIndex(entries, parseArgs(["--lang", "en"])).map((e) => e.url), ["/blog/2026/bbbbbb", "/blog/2026/dddddd"])
  assert.deepEqual(queryIndex(entries, parseArgs(["--tag", "LEAN"])).map((e) => e.url), ["/blog/2026/dddddd", "/blog/2026/cccccc"])
  assert.deepEqual(queryIndex(entries, parseArgs(["--q", "emacs 31", "--lang", "ja"])).map((e) => e.url), ["/blog/2026/aaaaaa"])
  assert.deepEqual(queryIndex(entries, parseArgs(["--q", "emacs nothing"])), [])
  assert.deepEqual(queryIndex(entries, parseArgs(["--orphans"])).map((e) => e.url), ["/article/topic"])
  assert.equal(queryIndex(entries, parseArgs(["--limit", "1"])).length, 1)
  assert.throws(() => parseArgs(["--lang", "fr"]))
  assert.match(formatEntry(entries[1]), /^- \[Emacs 31の新機能\]\(\/blog\/2026\/aaaaaa\) \(ja, 2026-03-01, inbound:2, pair:\/blog\/2026\/bbbbbb\) \[tags: emacs, release\] -- /)
})

test("crossLanguageLinks ignores the intentional Original link", () => {
  const extra = [...files, { rel: "blog/2026/ffffff.md", text: post({ title: "JA", body: "[en](/blog/2026/bbbbbb)" }) }]
  assert.deepEqual(crossLanguageLinks(buildIndex(extra)),
    [{ from: "/blog/2026/ffffff", fromLang: "ja", to: "/blog/2026/bbbbbb", suggested: "/blog/2026/aaaaaa" }])
  assert.deepEqual(crossLanguageLinks(buildIndex(files)), [])
})

test("build writes the index and check detects staleness", (t) => {
  const root = mkdtempSync(join(tmpdir(), "post-index-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const { rel, text } of files) {
    const full = join(root, "generated/contents", rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  const log = t.mock.method(console, "log", () => {})
  const error = t.mock.method(console, "error", () => {})
  assert.equal(main(["build"], root), 0)
  const written = readFileSync(join(root, "generated/post-index.json"), "utf8")
  assert.equal(written, serializeIndex(buildIndex(files)))
  assert.equal(main(["check"], root), 0)
  writeFileSync(join(root, "generated/post-index.json"), "[]\n")
  assert.equal(main(["check"], root), 1)
  assert.match(error.mock.calls.at(-1).arguments[0], /stale/)
  log.mock.restore()
})
