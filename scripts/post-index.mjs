// Build and query a compact catalog of published blog posts and articles.
//
// Usage:
//   node scripts/post-index.mjs [build]   write generated/post-index.json
//   node scripts/post-index.mjs check     fail when generated/post-index.json is stale
//   node scripts/post-index.mjs query [--lang ja|en] [--tag <tag>] [--q <text>] [--orphans] [--limit <n>] [--include-drafts]
//   node scripts/post-index.mjs stats

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"

export const CONTENT_DIRS = ["blog", "article"]
export const INDEX_PATH = "generated/post-index.json"
const MAX_HEADINGS = 8
const SUMMARY_LIMIT = { ja: 160, en: 180 }
const SHORT_SENTENCE = { ja: 40, en: 60 }

export function parseHeader(text) {
  const normalized = text.replace(/\r\n/g, "\n")
  const split = normalized.indexOf("\n\n")
  const header = split === -1 ? normalized : normalized.slice(0, split)
  const body = split === -1 ? "" : normalized.slice(split + 2)
  const meta = {}
  for (const line of header.split("\n")) {
    const m = line.match(/^(\w+):\s*(.*)$/)
    if (m) meta[m[1].toLowerCase()] = m[2].trim()
  }
  return {
    meta: {
      title: meta.title ?? "",
      date: meta.date || null,
      updated: meta.updated || null,
      draft: (meta.draft ?? "").toLowerCase() === "true",
      lang: meta.lang === "en" ? "en" : "ja",
      original: normalizeInternalUrl(meta.original ?? "") ?? (meta.original || null),
      tags: (meta.tags ?? "").split(/\s+/).filter(Boolean),
      summary: meta.summary ? collapse(meta.summary) : null,
    },
    body,
  }
}

function collapse(text) {
  return text.replace(/\s+/g, " ").trim()
}

export function stripFences(body) {
  const out = []
  let fence = null
  for (const line of body.split("\n")) {
    const m = line.match(/^\s*(`{3,}|~{3,})/)
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && line.trim() === m[1]) fence = null
      continue
    }
    if (m) {
      fence = m[1]
      continue
    }
    out.push(line)
  }
  return out.join("\n")
}

function removeFootnotes(text) {
  const open = '<span class="footnote">'
  let result = text
  let start = result.indexOf(open)
  while (start !== -1) {
    let depth = 0
    let i = start
    let end = -1
    const tag = /<(\/?)span\b[^>]*>/g
    tag.lastIndex = i
    let m
    while ((m = tag.exec(result))) {
      depth += m[1] ? -1 : 1
      if (depth === 0) {
        end = m.index + m[0].length
        break
      }
    }
    if (end === -1) break
    result = result.slice(0, start) + result.slice(end)
    start = result.indexOf(open)
  }
  return result
}

const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&nbsp;": " " }

export function cleanInline(text) {
  return collapse(
    removeFootnotes(text)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<(https?:\/\/[^>]+)>/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/`+([^`]*?)`+/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/~~([^~]+)~~/g, "$1")
      .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (e) => entities[e]),
  )
}

const cjk = /[　-ヿ㐀-鿿＀-￯]/

function joinLines(lines) {
  return lines.reduce((acc, line) => {
    const trimmed = line.trim()
    if (!acc) return trimmed
    if (!trimmed) return acc
    return cjk.test(acc.at(-1)) && cjk.test(trimmed[0]) ? acc + trimmed : `${acc} ${trimmed}`
  }, "")
}

function isProseBlock(block) {
  const first = block.trimStart()
  if (!first) return false
  if (/^#{1,6}\s/.test(first)) return false
  if (/^!\[/.test(first)) return false
  if (/^</.test(first)) return false
  if (/^\|/.test(first)) return false
  if (/^>/.test(first)) return false
  if (/^([-*+]|\d+[.)])\s/.test(first)) return false
  if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(first)) return false
  return true
}

export function proseParagraphs(body) {
  return stripFences(body)
    .split(/\n\s*\n/)
    .filter(isProseBlock)
    .map((block) => cleanInline(joinLines(block.split("\n"))))
    .filter(Boolean)
}

export function splitSentences(text, lang) {
  const pattern = lang === "en" ? /(?<=[.!?]["')\]]*)\s+(?=["'(\[]?[A-Z0-9])/ : /(?<=[。！？][」』）)]*)/
  return text.split(pattern).map((s) => s.trim()).filter(Boolean)
}

export function truncate(text, lang) {
  const limit = SUMMARY_LIMIT[lang]
  if (text.length <= limit) return text
  const cut = text.slice(0, limit - 1)
  if (lang === "en") {
    const space = cut.lastIndexOf(" ")
    const base = space > limit / 2 ? cut.slice(0, space) : cut
    return `${base.replace(/[,;:\s]+$/, "")}…`
  }
  const boundary = Math.max(cut.lastIndexOf("、"), cut.lastIndexOf("，"), cut.lastIndexOf(" "))
  const base = boundary > limit / 2 ? cut.slice(0, boundary) : cut
  return `${base.replace(/[、，\s]+$/, "")}…`
}

export function extractSummary(body, lang, override = null) {
  if (override) return override
  const [first, second] = proseParagraphs(body)
  if (!first) return ""
  const sentences = splitSentences(first, lang)
  let summary = sentences[0] ?? first
  const next = sentences[1] ?? (second ? splitSentences(second, lang)[0] : null)
  if (summary.length < SHORT_SENTENCE[lang] && next) {
    const joined = lang === "en" ? `${summary} ${next}` : summary + next
    if (joined.length <= SUMMARY_LIMIT[lang]) summary = joined
  }
  return truncate(summary, lang)
}

export function extractHeadings(body) {
  return stripFences(body)
    .split("\n")
    .map((line) => line.match(/^#{1,2}\s+(.+?)\s*#*\s*$/))
    .filter(Boolean)
    .map((m) => cleanInline(m[1]))
    .filter(Boolean)
    .slice(0, MAX_HEADINGS)
}

export function normalizeInternalUrl(href) {
  if (!href) return null
  const path = href
    .trim()
    .replace(/^https?:\/\/s\.conao3\.com/, "")
    .replace(/^file:\/\//, "")
    .replace(/[#?].*$/, "")
    .replace(/\/$/, "")
    .replace(/\.(html|md)$/, "")
  if (/^\/blog\/\d{4}\/[a-z0-9]+$/.test(path)) return path
  const article = path.match(/^\/article\/(?:en\/)?([a-z0-9][a-z0-9-]*)$/)
  if (article && article[1] !== "index" && article[1] !== "en") return path
  return null
}

export function extractLinks(body) {
  const text = stripFences(body)
  const hrefs = [
    ...[...text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/\bhref=(?:"([^"]+)"|'([^']+)')/g)].map((m) => m[1] ?? m[2]),
  ]
  return [...new Set(hrefs.map(normalizeInternalUrl).filter(Boolean))].sort()
}

function urlFor(rel) {
  return `/${rel.split(sep).join("/").replace(/\.md$/, "")}`
}

export function parseEntry(rel, text) {
  const { meta, body } = parseHeader(text)
  const url = urlFor(rel)
  const kind = url.split("/")[1]
  const stamp = meta.date ?? meta.updated
  return {
    url,
    kind,
    id: url.split("/").at(-1),
    lang: meta.lang,
    original: meta.original,
    draft: meta.draft,
    date: stamp ? stamp.slice(0, 10) : null,
    datetime: stamp ? stamp.replace(" ", "T") : null,
    updated: meta.updated ? meta.updated.slice(0, 10) : null,
    title: meta.title,
    tags: meta.tags,
    summary: extractSummary(body, meta.lang, meta.summary),
    headings: extractHeadings(body),
    links: extractLinks(body),
  }
}

function compareEntries(a, b) {
  const da = a.datetime ?? ""
  const db = b.datetime ?? ""
  if (da !== db) return da < db ? 1 : -1
  return a.url < b.url ? -1 : a.url > b.url ? 1 : 0
}

export function buildIndex(files, { includeDrafts = false } = {}) {
  const parsed = files.map(({ rel, text }) => parseEntry(rel, text)).filter((e) => includeDrafts || !e.draft)
  const known = new Set(parsed.map((e) => e.url))
  const byUrl = new Map(parsed.map((e) => [e.url, e]))
  const reversePair = new Map()
  for (const e of [...parsed].sort(compareEntries)) {
    if (e.original && known.has(e.original) && byUrl.get(e.original).lang !== e.lang && !reversePair.has(e.original)) {
      reversePair.set(e.original, e.url)
    }
  }
  const linksTo = new Map(parsed.map((e) => [e.url, e.links.filter((u) => known.has(u) && u !== e.url)]))
  const inbound = new Map()
  for (const [from, targets] of linksTo) {
    for (const to of targets) inbound.set(to, (inbound.get(to) ?? 0) + (from === to ? 0 : 1))
  }
  return parsed
    .map((e) => {
      const pair = e.original && byUrl.has(e.original) && byUrl.get(e.original).lang !== e.lang
        ? e.original
        : reversePair.get(e.url) ?? null
      const entry = {
        url: e.url,
        kind: e.kind,
        id: e.id,
        lang: e.lang,
        pair,
        date: e.date,
        datetime: e.datetime,
        updated: e.updated,
        title: e.title,
        tags: e.tags,
        summary: e.summary,
        headings: e.headings,
        linksTo: linksTo.get(e.url),
        inboundCount: inbound.get(e.url) ?? 0,
      }
      if (includeDrafts) entry.draft = e.draft
      return entry
    })
    .sort(compareEntries)
}

export function serializeIndex(entries) {
  return `${JSON.stringify(entries, null, 2)}\n`
}

export function loadFiles(root) {
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(dir, name.name)
      if (name.isDirectory()) walk(full)
      else if (name.name.endsWith(".md")) files.push({ rel: relative(join(root, "generated/contents"), full), text: readFileSync(full, "utf8") })
    }
  }
  for (const dir of CONTENT_DIRS) {
    const full = join(root, "generated/contents", dir)
    if (existsSync(full)) walk(full)
  }
  return files
}

export function parseArgs(argv) {
  const opts = { lang: null, tag: null, q: null, orphans: false, limit: 20, includeDrafts: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`missing value for ${arg}`)
      return v
    }
    if (arg === "--lang") opts.lang = value()
    else if (arg === "--tag") opts.tag = value()
    else if (arg === "--q") opts.q = value()
    else if (arg === "--orphans") opts.orphans = true
    else if (arg === "--include-drafts") opts.includeDrafts = true
    else if (arg === "--limit") {
      opts.limit = Number.parseInt(value(), 10)
      if (!Number.isInteger(opts.limit) || opts.limit < 1) throw new Error("--limit must be a positive integer")
    } else throw new Error(`unknown option: ${arg}`)
  }
  if (opts.lang && !["ja", "en"].includes(opts.lang)) throw new Error("--lang must be ja or en")
  return opts
}

function score(entry, tokens) {
  const fields = [
    [entry.title.toLowerCase(), 4],
    [entry.tags.join(" ").toLowerCase(), 3],
    [entry.headings.join(" ").toLowerCase(), 2],
    [entry.summary.toLowerCase(), 1],
    [`${entry.id} ${entry.url}`.toLowerCase(), 1],
  ]
  let total = 0
  for (const token of tokens) {
    const hit = fields.reduce((sum, [text, weight]) => sum + (text.includes(token) ? weight : 0), 0)
    if (hit === 0) return 0
    total += hit
  }
  return total
}

export function queryIndex(entries, opts) {
  const tag = opts.tag?.toLowerCase()
  const tokens = (opts.q ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  const matched = entries
    .filter((e) => !opts.lang || e.lang === opts.lang)
    .filter((e) => !tag || e.tags.some((t) => t.toLowerCase() === tag))
    .filter((e) => !opts.orphans || e.inboundCount === 0)
    .map((e) => ({ e, s: tokens.length ? score(e, tokens) : 1 }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s || compareEntries(a.e, b.e))
    .map(({ e }) => e)
  return matched.slice(0, opts.limit ?? 20)
}

export function formatEntry(e) {
  const tags = e.tags.length ? ` [tags: ${e.tags.join(", ")}]` : ""
  const draft = e.draft ? " [draft]" : ""
  const headings = e.headings.length ? ` | headings: ${e.headings.join("; ")}` : ""
  return `- [${e.title}](${e.url}) (${e.lang}, ${e.date ?? "undated"}, inbound:${e.inboundCount}, pair:${e.pair ?? "none"})${draft}${tags} -- ${e.summary}${headings}`
}

export function crossLanguageLinks(entries) {
  const byUrl = new Map(entries.map((e) => [e.url, e]))
  const result = []
  for (const e of entries) {
    for (const to of e.linksTo) {
      const target = byUrl.get(to)
      if (!target || target.lang === e.lang || !target.pair || to === e.pair) continue
      if (byUrl.get(target.pair)?.lang !== e.lang) continue
      result.push({ from: e.url, fromLang: e.lang, to, suggested: target.pair })
    }
  }
  return result
}

export function statsReport(entries) {
  const count = (pred) => entries.filter(pred).length
  const lines = [
    `total: ${entries.length}`,
    `blog: ${count((e) => e.kind === "blog")} (ja ${count((e) => e.kind === "blog" && e.lang === "ja")}, en ${count((e) => e.kind === "blog" && e.lang === "en")})`,
    `article: ${count((e) => e.kind === "article")} (ja ${count((e) => e.kind === "article" && e.lang === "ja")}, en ${count((e) => e.kind === "article" && e.lang === "en")})`,
    `paired: ${count((e) => e.pair)}`,
    `orphans (inbound:0): ${count((e) => e.inboundCount === 0)}`,
    "",
    "top hubs by inbound links:",
  ]
  const hubs = entries
    .filter((e) => e.inboundCount > 0)
    .sort((a, b) => b.inboundCount - a.inboundCount || compareEntries(a, b))
    .slice(0, 10)
  for (const e of hubs) lines.push(`  ${String(e.inboundCount).padStart(3)}  ${e.url} (${e.lang}) ${e.title}`)
  const cross = crossLanguageLinks(entries)
  lines.push("", `cross-language internal links: ${cross.length}`)
  for (const c of cross) lines.push(`  ${c.from} (${c.fromLang}) -> ${c.to} (use ${c.suggested})`)
  return lines.join("\n")
}

function readIndex(root) {
  const path = join(root, INDEX_PATH)
  if (!existsSync(path)) throw new Error(`${INDEX_PATH} not found; run \`make post-index\` first`)
  return JSON.parse(readFileSync(path, "utf8"))
}

export function main(argv, root = process.cwd()) {
  const [command = "build", ...rest] = argv
  if (command === "build") {
    const entries = buildIndex(loadFiles(root))
    writeFileSync(join(root, INDEX_PATH), serializeIndex(entries))
    const count = (pred) => entries.filter(pred).length
    console.log(`wrote ${INDEX_PATH}: total ${entries.length}, ja ${count((e) => e.lang === "ja")}, en ${count((e) => e.lang === "en")}, articles ${count((e) => e.kind === "article")}`)
    return 0
  }
  if (command === "check") {
    const expected = serializeIndex(buildIndex(loadFiles(root)))
    const path = join(root, INDEX_PATH)
    const actual = existsSync(path) ? readFileSync(path, "utf8") : null
    if (actual !== expected) {
      console.error(`${INDEX_PATH} is stale; run \`make post-index\` and commit the result`)
      return 1
    }
    console.log(`${INDEX_PATH} is up to date`)
    return 0
  }
  if (command === "query") {
    const opts = parseArgs(rest)
    const entries = opts.includeDrafts ? buildIndex(loadFiles(root), { includeDrafts: true }) : readIndex(root)
    const results = queryIndex(entries, opts)
    for (const e of results) console.log(formatEntry(e))
    if (results.length === 0) console.error("no matches")
    return 0
  }
  if (command === "stats") {
    console.log(statsReport(readIndex(root)))
    return 0
  }
  console.error(`unknown command: ${command} (use build, check, query, stats)`)
  return 2
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
