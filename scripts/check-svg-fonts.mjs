import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"

const BODY_FONT_PX = 16
const MIN_RATIO = 1.2
const MIN_EFFECTIVE_PX = BODY_FONT_PX * MIN_RATIO // 19.2px
const CONTENT_MAX_WIDTH = 1100

const args = process.argv.slice(2).filter(Boolean)

const files = []
const imgDir = resolve("resources/public/img")
if (args.length === 0) {
  for (const name of readdirSync(imgDir).sort()) {
    if (name.endsWith(".svg")) files.push(join(imgDir, name))
  }
} else {
  for (const arg of args) {
    if (arg.endsWith(".svg") && existsSync(arg)) {
      files.push(resolve(arg))
    } else {
      const prefix = `${arg}-`
      for (const name of readdirSync(imgDir).sort()) {
        if (name.endsWith(".svg") && (name === `${arg}.svg` || name.startsWith(prefix))) {
          files.push(join(imgDir, name))
        }
      }
    }
  }
}

if (files.length === 0) {
  console.error(`No SVG files matched: ${args.join(", ")}`)
  process.exit(1)
}

const problems = []
for (const file of files) {
  const where = relative(".", file)
  const text = readFileSync(file, "utf8")
  const svgTag = text.match(/<svg\b[^>]*>/s)?.[0] ?? ""
  const vbMatch = svgTag.match(/viewBox=["']([^"']+)["']/)
  const wMatch = svgTag.match(/\bwidth=["']([0-9.]+)(?:px)?["']/)
  const vbWidth = vbMatch ? Number(vbMatch[1].trim().split(/[\s,]+/)[2]) : NaN
  const declaredWidth = wMatch ? Number(wMatch[1]) : vbWidth
  if (!Number.isFinite(vbWidth) || vbWidth <= 0) {
    problems.push(`${where}: missing or invalid viewBox width`)
    continue
  }
  const renderWidth = Number.isFinite(declaredWidth) ? Math.min(CONTENT_MAX_WIDTH, declaredWidth) : CONTENT_MAX_WIDTH
  const scale = renderWidth / vbWidth

  const badFont = text.match(
    /font-family(?:\s*=\s*"[^"]*|\s*=\s*'[^']*|\s*:\s*[^;}]*)(?<![A-Za-z0-9_-])(system-ui|-apple-system|BlinkMacSystemFont)(?![A-Za-z0-9_-])/
  )
  if (badFont) {
    problems.push(
      `${where}: uses ${badFont[1]} in SVG font-family (can break macOS SF Pro kerning/ligatures; use static fonts such as 'Hiragino Sans', 'Noto Sans JP', sans-serif)`
    )
  }

  const sizes = []
  for (const m of text.matchAll(/font-size\s*:\s*([0-9.]+)\s*(?:px)?/g)) {
    sizes.push(Number(m[1]))
  }
  for (const m of text.matchAll(/\bfont-size=["']([0-9.]+)(?:px)?["']/g)) {
    sizes.push(Number(m[1]))
  }
  if (sizes.length === 0) {
    problems.push(`${where}: no font-size declarations found`)
    continue
  }
  const minDeclared = Math.min(...sizes)
  const minEffective = minDeclared * scale
  if (minEffective + 1e-6 < MIN_EFFECTIVE_PX) {
    problems.push(
      `${where}: min effective font-size is ${minEffective.toFixed(1)}px (declared ${minDeclared}px * scale ${scale.toFixed(3)}) < ${MIN_EFFECTIVE_PX}px (${MIN_RATIO}x of ${BODY_FONT_PX}px body)`
    )
  } else if (!badFont) {
    console.log(
      `OK ${where}: min effective font-size ${minEffective.toFixed(1)}px (declared ${minDeclared}px, scale ${scale.toFixed(3)})`
    )
  }
}

for (const problem of problems) console.error(`FAIL ${problem}`)
console.log(`${files.length} svg(s), ${problems.length} problem(s)`)
process.exit(problems.length ? 1 : 0)
