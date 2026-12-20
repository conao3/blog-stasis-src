// Check the sentence rhythm of one Japanese article in contents.org.
//
// Usage:
//   node scripts/rhythm.mjs <article ID> [org file]
//
// Exits 1 when any rule fails, 2 on usage errors.

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

export const LIMITS = { perParagraph: 2.0, cvMin: 0.34, commaRate: 2.0, clefts: 1 }

export function findOrgArticle(source, id) {
  const pattern = new RegExp(`^:export_file_name: generated/contents/(?:blog|article)/(?:.+/)?${id}$`, "m")
  return source.split(/\n(?=\* )/).find((a) => pattern.test(a)) ?? null
}

export function orgDisplayText(text) {
  return text
    .replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, "$1")
    .replace(/\[\[[^\]]*\]\]/g, "")
    .replace(/\[fn:[^\]]*\]/g, "")
    .replace(/(^|[\s(（「『、。])([=~*])(\S|\S.*?\S)\2(?=[\s)）」』、。.,:;!?！？]|$)/g, "$1$3")
}

export function orgParagraphs(article) {
  const lines = []
  let inBlock = false
  for (const line of article.split("\n").slice(1)) {
    const head = line.trimStart().toLowerCase()
    if (head.startsWith("#+begin")) {
      inBlock = true
      lines.push("")
      continue
    }
    if (head.startsWith("#+end")) {
      inBlock = false
      lines.push("")
      continue
    }
    const skip = inBlock || /^\s/.test(line) || /^(:|#|\||\*+\s|[-+]\s|\d+[.)]\s|\[fn:)/.test(line)
    lines.push(skip ? "" : line.trim())
  }
  return lines
    .join("\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\n/g, ""))
    .filter((p) => !/^\[\[[^\]]*\](\[[^\]]*\])?\]$/.test(p))
    .map((p) => orgDisplayText(p).trim())
    .filter(Boolean)
}

export function splitSentences(paragraph) {
  return paragraph.split(/(?<=[。！？!?])/).filter((s) => s.trim().length > 1)
}

export function lengthStats(lengths) {
  if (lengths.length === 0) return { mean: 0, sd: 0, cv: 0 }
  const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length
  const sd = Math.sqrt(lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length)
  return { mean, sd, cv: mean === 0 ? 0 : sd / mean }
}

export function isCleft(sentence) {
  return /のは、.*(です|でした|だけ)/.test(sentence)
}

export function analyze(paragraphs) {
  const sentences = paragraphs.flatMap(splitSentences)
  const lengths = sentences.map((s) => s.length)
  const { mean, sd, cv } = lengthStats(lengths)
  const plain = sentences.join("")
  const commas = (plain.match(/、/g) ?? []).length
  return {
    sentences,
    paragraphs: paragraphs.length,
    perParagraph: paragraphs.length ? sentences.length / paragraphs.length : 0,
    mean,
    sd,
    cv,
    commaRate: plain.length ? (commas / plain.length) * 100 : 0,
    clefts: sentences.filter(isCleft),
  }
}

export function failures(stats, limits = LIMITS) {
  const result = []
  if (stats.perParagraph > limits.perParagraph) result.push(`sentences per paragraph ${stats.perParagraph.toFixed(1)} > ${limits.perParagraph.toFixed(1)}`)
  if (stats.cv < limits.cvMin) result.push(`sentence length sd/mean ${stats.cv.toFixed(2)} < ${limits.cvMin.toFixed(2)}`)
  if (stats.commaRate > limits.commaRate) result.push(`読点 per 100 characters ${stats.commaRate.toFixed(2)} > ${limits.commaRate.toFixed(1)}`)
  if (stats.clefts.length > limits.clefts) result.push(`${stats.clefts.length} sentences of the form 〜のは、〜です > ${limits.clefts}`)
  return result
}

export function report(id, stats) {
  return (
    `${id}: ${stats.sentences.length} sentences, ${stats.paragraphs} paragraphs, ` +
    `${stats.perParagraph.toFixed(1)} per paragraph, mean length ${stats.mean.toFixed(1)}, sd/mean ${stats.cv.toFixed(2)}, ` +
    `${stats.commaRate.toFixed(2)} 読点 per 100 characters, ${stats.clefts.length} 〜のは、〜です`
  )
}

export function main(argv) {
  const [id, orgFile = "contents.org"] = argv
  if (!id) {
    console.error("usage: node scripts/rhythm.mjs <article ID> [org file]")
    return 2
  }
  const article = findOrgArticle(readFileSync(orgFile, "utf8"), id)
  if (!article) {
    console.error(`no article with ID ${id} in ${orgFile}`)
    return 2
  }
  const stats = analyze(orgParagraphs(article))
  console.log(report(id, stats))
  for (const s of stats.clefts) console.log(`  のは: ${s}`)
  const failed = failures(stats)
  for (const f of failed) console.log(`FAIL: ${f}`)
  return failed.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2))
}
