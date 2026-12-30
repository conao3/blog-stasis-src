import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) yield* walk(full)
    else if (name.endsWith(".md")) yield full
  }
}

function loadTsv(file) {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split("\t"))
}

function stripInline(line) {
  return line
    .replace(/`[^`]*`/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
}

function* iterProseLines(text) {
  const lines = text.split("\n")
  let inHeader = true
  let inFence = false
  let fenceChar = ""
  let fenceLen = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const lineno = i + 1
    if (inHeader) {
      if (line.trim() === "") {
        inHeader = false
      } else if (line.startsWith("Title: ")) {
        yield { lineno, line: line.slice(7), isTitle: true }
      }
      continue
    }
    const fm = line.match(/^(\s*)(`{3,}|~{3,})/)
    if (fm) {
      const fc = fm[2][0]
      const fl = fm[2].length
      if (!inFence) {
        inFence = true
        fenceChar = fc
        fenceLen = fl
      } else if (fc === fenceChar && fl >= fenceLen && line.trim() === fm[2]) {
        inFence = false
      }
      continue
    }
    if (inFence) continue
    if (line.startsWith("    ") && !/^\s*[-*+]\s/.test(line) && !/^\s*\d+\.\s/.test(line)) {
      continue
    }
    if (/^<div class="(?:github|tweet|youtube|speakerdeck|canvas-map|sanlab-embed)/.test(line)) {
      continue
    }
    yield { lineno, line, isTitle: false }
  }
}

const ignore = JSON.parse(readFileSync(".yomiyasu-words/audit-ignore.json", "utf8"))
const flagPatterns = loadTsv(".yomiyasu-words/flag-patterns.txt").map(([desc, pat]) => {
  // Replace trailing \b after ms with (?![A-Za-z]) so CJK-adjacent numbers like "0.92 msと" are matched.
  const normalized = pat.replace(/ms\\b/g, "ms(?![A-Za-z])")
  return { desc, pat, regex: new RegExp(normalized, "g") }
})
const enLeanSpecRegex = /\bLean(?:\s+4)?(?:'s)?\s+spec(?:ification)?s?\b/gi
const flagWords = loadTsv(".yomiyasu-words/flag.txt")

const ignoredFlagPatterns = new Set(
  (ignore.flag_patterns_exceptions ?? []).map((x) => `${x.file}\0${x.match}`)
)
const ignoredFlagWords = new Set(
  (ignore.flag_words_kept ?? []).map((x) => `${x.file}\0${x.word}`)
)
const ignoredMiddleDots = new Set(
  (ignore.middle_dot_kept ?? []).map((x) => `${x.file}\0${x.snippet}`)
)
const ignoredDashes = new Set(
  (ignore.dashes_kept ?? []).map((x) => `${x.file}\0${x.snippet}`)
)
const ignoredSvg = new Set(
  (ignore.svg_kept ?? []).map((x) => `${x.svg}\0${x.kind}`)
)
const parensLegacyPrefixes = ignore.parens_ja_kept?.legacy_prefixes ?? []
const parensKeptEntries = new Set(
  (ignore.parens_ja_kept?.entries ?? []).map((x) => `${x.file}\0${x.match}`)
)

function hasSnippet(set, file, text) {
  for (const key of set) {
    const [f, snippet] = key.split("\0")
    if (f === file && text.includes(snippet)) return true
  }
  return false
}

const problems = []

// 1. Check form-feed (^L) count in contents.org
const orgText = readFileSync("contents.org", "utf8")
const formFeedCount = (orgText.match(/\x0c/g) ?? []).length
if (formFeedCount !== 1) {
  problems.push(`contents.org: expected 1 form-feed (^L), found ${formFeedCount}`)
}

// 2. Scan markdown files (published only by default, or specific ID/path including drafts)
const args = process.argv.slice(2).filter(Boolean)
const targets = []
for (const absPath of walk(resolve("generated/contents"))) {
  const relPath = relative(".", absPath)
  if (args.length > 0) {
    const matched = args.some(
      (arg) => relPath === arg || relPath === `${arg}.md` || relPath.endsWith(`/${arg}.md`)
    )
    if (!matched) continue
  }
  const text = readFileSync(absPath, "utf8")
  const header = text.split("\n\n", 1)[0]
  if (args.length === 0 && header.includes("Draft: true")) continue
  const isEn = header.includes("Lang: en")
  targets.push({ relPath, text, isEn })
}
if (args.length > 0 && targets.length === 0) {
  console.error(`No post matched: ${args.join(", ")}`)
  process.exit(1)
}

const pubSvgs = new Set()
const middleDotRe = /[\u30fb\u00b7]/
const dashRe = /[\u2014\u2015\u2013]|&[mn]dash;/
const brokenOrgCodeRe = /`[^`]+`\s+[^`\n]{1,60}=(?:\s|[。、,.）)\]]|$)/
const parensRe = /[（(]([^()（）]{2,})[）)]/g
const brokenTableSepRe = /<td[^>]*>\s*(?:---|&mdash;)\s*<\/td>/
const enInlineCodeSpaceRe = /(?:`[^`\n]+`\s+[.,;:)]|\(\s+`[^`\n]+`)/
const realNameRe = /Naoya\s+Yamashita|山下\s*直哉/
const goldenSummaryExempt = new Set([
  "generated/contents/blog/2026/0e2216.md",
  "generated/contents/blog/2026/2ce74f.md",
])

for (const { relPath, text, isEn } of targets) {
  const header = text.split("\n\n", 1)[0]
  if (
    !parensLegacyPrefixes.some((p) => relPath.startsWith(p)) &&
    realNameRe.test(text)
  ) {
    problems.push(`${relPath}:1: [real-name] real name string found in published content`)
  }
  if (
    (relPath.startsWith("generated/contents/blog/2026/") ||
      relPath.startsWith("generated/contents/article/")) &&
    !goldenSummaryExempt.has(relPath) &&
    !header.split("\n").some((line) => line.startsWith("Summary: ") && line.slice(9).trim().length > 0)
  ) {
    problems.push(`${relPath}:1: [missing-summary] missing Summary header`)
  }
  for (const m of text.matchAll(/resources\/public\/img\/([^\s)"']+\.svg)/g)) {
    pubSvgs.add(`resources/public/img/${m[1]}`)
  }

  for (const { lineno, line, isTitle } of iterProseLines(text)) {
    if (!isTitle && brokenTableSepRe.test(line)) {
      problems.push(`${relPath}:${lineno}: [broken-table-separator] ${line.trim().slice(0, 120)}`)
    }
    if (
      isEn &&
      !isTitle &&
      !line.trimStart().startsWith("<") &&
      enInlineCodeSpaceRe.test(line)
    ) {
      problems.push(`${relPath}:${lineno}: [en-code-space] ${line.trim().slice(0, 120)}`)
    }
    const cleaned = stripInline(line)

    // flag-patterns.txt
    for (const { desc, regex } of flagPatterns) {
      regex.lastIndex = 0
      for (const m of cleaned.matchAll(regex)) {
        if (ignoredFlagPatterns.has(`${relPath}\0${m[0]}`)) continue
        problems.push(`${relPath}:${lineno}: [flag-pattern] ${m[0]} (${desc})`)
      }
    }

    // English "Lean spec(ification)"
    if (isEn) {
      for (const m of cleaned.matchAll(enLeanSpecRegex)) {
        if (ignoredFlagPatterns.has(`${relPath}\0${m[0]}`)) continue
        problems.push(`${relPath}:${lineno}: [lean-spec-en] ${m[0]} (use Lean model / Lean function)`)
      }
    }

    // flag.txt
    for (const [word, repl] of flagWords) {
      if (cleaned.includes(word) && !ignoredFlagWords.has(`${relPath}\0${word}`)) {
        problems.push(`${relPath}:${lineno}: [flag-word] ${word} -> ${repl}`)
      }
    }

    // Broken Org =...= inline code
    if (!isTitle && brokenOrgCodeRe.test(line)) {
      problems.push(`${relPath}:${lineno}: [broken-org-code] ${line.trim().slice(0, 120)}`)
    }

    // Middle dots
    if (middleDotRe.test(cleaned) && !hasSnippet(ignoredMiddleDots, relPath, line)) {
      problems.push(`${relPath}:${lineno}: [middle-dot] ${line.trim().slice(0, 120)}`)
    }

    // Dashes
    if (dashRe.test(cleaned) && !hasSnippet(ignoredDashes, relPath, line)) {
      problems.push(`${relPath}:${lineno}: [dash] ${line.trim().slice(0, 120)}`)
    }

    // Japanese prose parentheticals (outside table cells)
    if (
      !isEn &&
      !isTitle &&
      !line.trimStart().startsWith("<td") &&
      !line.trimStart().startsWith("<th") &&
      !parensLegacyPrefixes.some((p) => relPath.startsWith(p))
    ) {
      for (const m of cleaned.matchAll(parensRe)) {
        const inner = m[1]
        if (/[ぁ-んァ-ヶ一-龥]/.test(inner) || inner.length >= 12) {
          if (!parensKeptEntries.has(`${relPath}\0${m[0]}`)) {
            problems.push(`${relPath}:${lineno}: [parens-ja] ${m[0]}`)
          }
        }
      }
    }

    // Trailing double spaces
    if (!isTitle && /[^ ] {2,}$/.test(line)) {
      problems.push(`${relPath}:${lineno}: [trailing-spaces]`)
    }
  }
}

// 3. Scan SVGs referenced by published articles
for (const svg of [...pubSvgs].sort()) {
  let stext
  try {
    stext = readFileSync(svg, "utf8")
  } catch {
    continue
  }
  const lines = stext.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const txt = lines[i].replace(/<[^>]+>/g, " ").trim()
    if (!txt) continue
    for (const { desc, regex } of flagPatterns) {
      regex.lastIndex = 0
      for (const m of txt.matchAll(regex)) {
        problems.push(`${svg}:${i + 1}: [svg-flag-pattern] ${m[0]} (${desc})`)
      }
    }
    for (const [word, repl] of flagWords) {
      if (txt.includes(word)) {
        problems.push(`${svg}:${i + 1}: [svg-flag-word] ${word} -> ${repl}`)
      }
    }
    if (middleDotRe.test(txt) && !ignoredSvg.has(`${svg}\0middle_dot`)) {
      problems.push(`${svg}:${i + 1}: [svg-middle-dot] ${txt.slice(0, 100)}`)
    }
    if (dashRe.test(txt) && !ignoredSvg.has(`${svg}\0dash`)) {
      problems.push(`${svg}:${i + 1}: [svg-dash] ${txt.slice(0, 100)}`)
    }
  }
}

for (const p of problems) console.error(p)
const label = args.length === 0 ? "published posts" : "post(s)"
console.log(`${targets.length} ${label}, ${pubSvgs.size} svgs, ${problems.length} problem(s)`)
process.exit(problems.length ? 1 : 0)
