import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const BODY_FONT_PX = 16
const MIN_RATIO = 1.2
const MIN_EFFECTIVE_PX = BODY_FONT_PX * MIN_RATIO // 19.2px
const CONTENT_MAX_WIDTH = 1100
const MIN_LIGHT_BG_LUM = 0.5
const MIN_GRAY_CONTRAST = 3.0
const WHITE_TEXT_CONTRAST_FLOOR = 1.2
const MAX_GRAY_SATURATION = 30
const MIN_LOW_CONTRAST_TEXT_COUNT = 3
const MIN_LOW_CONTRAST_TEXT_RATIO = 0.2
const MIN_ALL_CAPS_LABEL_COUNT = 3

function parseHexColor(raw) {
  if (!raw) return null
  let hex = raw.trim().replace(/^#/, "")
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("")
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ]
}

function relativeLuminance([r, g, b]) {
  const channel = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrastRatio(rgbA, rgbB) {
  const lumA = relativeLuminance(rgbA)
  const lumB = relativeLuminance(rgbB)
  const hi = Math.max(lumA, lumB)
  const lo = Math.min(lumA, lumB)
  return (hi + 0.05) / (lo + 0.05)
}

function isLowContrastGray(rgb, bgRgb) {
  const sat = Math.max(...rgb) - Math.min(...rgb)
  if (sat > MAX_GRAY_SATURATION) return false
  const cr = contrastRatio(rgb, bgRgb)
  return cr > WHITE_TEXT_CONTRAST_FLOOR && cr < MIN_GRAY_CONTRAST
}

function stripDarkColorSchemeMedia(css) {
  let out = ""
  let idx = 0
  const re = /@media[^{]*prefers-color-scheme\s*:\s*dark[^{]*\{/gi
  while (idx < css.length) {
    re.lastIndex = idx
    const m = re.exec(css)
    if (!m) {
      out += css.slice(idx)
      break
    }
    out += css.slice(idx, m.index)
    let depth = 1
    let j = m.index + m[0].length
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++
      else if (css[j] === "}") depth--
      j++
    }
    idx = j
  }
  return out
}

function parseCssClasses(css) {
  const fills = new Map()
  const strokes = new Map()
  let svgBackground = null
  for (const m of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
    const selectors = m[1].split(",").map((s) => s.trim())
    const body = m[2]
    const fillMatch = body.match(/(?:^|;)\s*fill\s*:\s*(#[0-9a-fA-F]{3,6})\b/i)
    const strokeMatch = body.match(/(?:^|;)\s*stroke\s*:\s*(#[0-9a-fA-F]{3,6})\b/i)
    const bgMatch = body.match(/(?:^|;)\s*background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,6})\b/i)
    for (const sel of selectors) {
      const classMatch = sel.match(/\.([A-Za-z0-9_-]+)$/)
      if (classMatch) {
        if (fillMatch) fills.set(classMatch[1], fillMatch[1])
        if (strokeMatch) strokes.set(classMatch[1], strokeMatch[1])
      }
      if (bgMatch && /^(?:svg|html|body)$/i.test(sel)) {
        svgBackground = bgMatch[1]
      }
    }
  }
  return { fills, strokes, svgBackground }
}

function resolveColorAttr(attrs, prop, classMap) {
  const styleMatch = attrs.match(
    new RegExp(`style=["'][^"']*?(?:^|;)\\s*${prop}\\s*:\\s*(#[0-9a-fA-F]{3,6})\\b`, "i")
  )
  if (styleMatch) return styleMatch[1]
  const attrMatch = attrs.match(new RegExp(`\\b${prop}=["'](#[0-9a-fA-F]{3,6})["']`, "i"))
  if (attrMatch) return attrMatch[1]
  const classMatch = attrs.match(/\bclass=["']([^"']+)["']/i)
  if (classMatch) {
    for (const cls of classMatch[1].trim().split(/\s+/)) {
      if (classMap.has(cls)) return classMap.get(cls)
    }
  }
  return null
}

function detectCanvasBackground(text, svgTag, vbWidth, vbHeight, classFills, cssBg) {
  for (const m of text.matchAll(/<rect\b([^>]*)>/gi)) {
    const attrs = m[1]
    const wm = attrs.match(/\bwidth=["']([0-9.]+)(%?)["']/i)
    const hm = attrs.match(/\bheight=["']([0-9.]+)(%?)["']/i)
    if (!wm || !hm) continue
    const wVal = Number(wm[1])
    const hVal = Number(hm[1])
    const wFull = wm[2] === "%" ? wVal >= 90 : Number.isFinite(vbWidth) && wVal >= vbWidth * 0.9
    const hFull = hm[2] === "%" ? hVal >= 90 : Number.isFinite(vbHeight) && hVal >= vbHeight * 0.9
    if (!wFull || !hFull) continue
    const color = resolveColorAttr(attrs, "fill", classFills)
    const rgb = parseHexColor(color)
    if (rgb) return rgb
  }
  const inlineBg = svgTag.match(/background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,6})\b/i)?.[1]
  return parseHexColor(inlineBg ?? cssBg) ?? [255, 255, 255]
}

export function checkSvg(text, where = "<svg>") {
  const problems = []
  const svgTag = text.match(/<svg\b[^>]*>/s)?.[0] ?? ""
  const vbMatch = svgTag.match(/viewBox=["']([^"']+)["']/)
  const wMatch = svgTag.match(/\bwidth=["']([0-9.]+)(?:px)?["']/)
  const vbParts = vbMatch ? vbMatch[1].trim().split(/[\s,]+/).map(Number) : []
  const vbWidth = vbParts.length >= 4 ? vbParts[2] : NaN
  const vbHeight = vbParts.length >= 4 ? vbParts[3] : NaN
  const declaredWidth = wMatch ? Number(wMatch[1]) : vbWidth
  if (!Number.isFinite(vbWidth) || vbWidth <= 0) {
    problems.push(`${where}: missing or invalid viewBox width`)
    return { okLine: null, problems }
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
  let minDeclared = null
  let minEffective = null
  if (sizes.length === 0) {
    problems.push(`${where}: no font-size declarations found`)
  } else {
    minDeclared = Math.min(...sizes)
    minEffective = minDeclared * scale
    if (minEffective + 1e-6 < MIN_EFFECTIVE_PX) {
      problems.push(
        `${where}: min effective font-size is ${minEffective.toFixed(1)}px (declared ${minDeclared}px * scale ${scale.toFixed(3)}) < ${MIN_EFFECTIVE_PX}px (${MIN_RATIO}x of ${BODY_FONT_PX}px body)`
      )
    }
  }

  // AI-style visual anti-patterns (figure-docs.md)
  if (/<feDropShadow\b|drop-shadow\s*\(/i.test(text)) {
    problems.push(
      `${where}: uses drop shadow (feDropShadow / drop-shadow) in SVG; remove shadow filters and use flat borders or background blocks instead`
    )
  }

  const styleRaw = [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n")
  const styleLight = stripDarkColorSchemeMedia(styleRaw)
  const { fills: classFills, strokes: classStrokes, svgBackground } = parseCssClasses(styleLight)

  if (
    /letter-spacing\s*[:=]\s*["']?\s*(?:(?:[1-9]\d*(?:\.\d+)?|0\.[5-9]\d*)(?:px)?(?![A-Za-z%])|(?:0\.0[5-9]\d*|0\.[1-9]\d*|[1-9]\d*(?:\.\d+)?)em)/i.test(
      text
    )
  ) {
    problems.push(
      `${where}: uses wide letter-spacing in SVG; remove decorative tracking on labels`
    )
  }

  if (/text-transform\s*:\s*uppercase/i.test(text)) {
    problems.push(
      `${where}: uses text-transform: uppercase in SVG; avoid decorative ALL-CAPS labels`
    )
  }

  const bgRgb = detectCanvasBackground(text, svgTag, vbWidth, vbHeight, classFills, svgBackground)
  const isLightBg = relativeLuminance(bgRgb) >= MIN_LIGHT_BG_LUM

  const textMatches = [...text.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)]
  const allCapsLabels = []
  const lowContrastTexts = []
  for (const [, attrs, inner] of textMatches) {
    const plain = inner.replace(/<[^>]+>/g, "").trim()
    if (/^[A-Z][A-Z\s-]{4,}$/.test(plain) && plain.replace(/[\s-]/g, "").length >= 5) {
      allCapsLabels.push(plain)
    }
    if (isLightBg) {
      const color = resolveColorAttr(attrs, "fill", classFills)
      const rgb = parseHexColor(color)
      if (rgb && isLowContrastGray(rgb, bgRgb)) {
        lowContrastTexts.push({ color, contrast: contrastRatio(rgb, bgRgb), text: plain })
      }
    }
  }

  if (allCapsLabels.length >= MIN_ALL_CAPS_LABEL_COUNT) {
    const sample = allCapsLabels.slice(0, 3).join(", ")
    problems.push(
      `${where}: uses ${allCapsLabels.length} decorative ALL-CAPS labels (${sample}); use sentence case or normal technical labels instead`
    )
  }

  if (
    isLightBg &&
    lowContrastTexts.length >= MIN_LOW_CONTRAST_TEXT_COUNT &&
    textMatches.length > 0 &&
    lowContrastTexts.length / textMatches.length >= MIN_LOW_CONTRAST_TEXT_RATIO
  ) {
    const first = lowContrastTexts[0]
    problems.push(
      `${where}: uses low-contrast gray text (${lowContrastTexts.length}/${textMatches.length} text elements, e.g. ${first.color} contrast ${first.contrast.toFixed(2)}:1 < ${MIN_GRAY_CONTRAST}:1); darken text for readability`
    )
  }

  if (isLightBg) {
    let badArrow = null
    for (const m of text.matchAll(/<(?:path|line|polyline|g)\b([^>]*\bmarker-(?:end|start)[^>]*)>/gi)) {
      const color = resolveColorAttr(m[1], "stroke", classStrokes)
      const rgb = parseHexColor(color)
      if (rgb && isLowContrastGray(rgb, bgRgb)) {
        badArrow = { color, contrast: contrastRatio(rgb, bgRgb) }
        break
      }
    }
    if (!badArrow) {
      for (const mm of text.matchAll(/<marker\b[^>]*>([\s\S]*?)<\/marker>/gi)) {
        for (const cm of mm[1].matchAll(/\b(?:stroke|fill)\s*[:=]\s*["']?(#[0-9a-fA-F]{3,6})\b/gi)) {
          const rgb = parseHexColor(cm[1])
          if (rgb && isLowContrastGray(rgb, bgRgb)) {
            badArrow = { color: cm[1], contrast: contrastRatio(rgb, bgRgb) }
            break
          }
        }
        if (badArrow) break
      }
    }
    if (badArrow) {
      problems.push(
        `${where}: uses low-contrast gray arrow/marker color (${badArrow.color}, contrast ${badArrow.contrast.toFixed(2)}:1 < ${MIN_GRAY_CONTRAST}:1); use darker arrows`
      )
    }
  }

  const okLine =
    problems.length === 0 && minEffective !== null
      ? `OK ${where}: min effective font-size ${minEffective.toFixed(1)}px (declared ${minDeclared}px, scale ${scale.toFixed(3)})`
      : null
  return { okLine, problems }
}

export function main(argv = process.argv.slice(2)) {
  const args = argv.filter(Boolean)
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
    return 1
  }

  const problems = []
  for (const file of files) {
    const where = relative(".", file)
    const text = readFileSync(file, "utf8")
    const result = checkSvg(text, where)
    if (result.okLine) console.log(result.okLine)
    problems.push(...result.problems)
  }

  for (const problem of problems) console.error(`FAIL ${problem}`)
  console.log(`${files.length} svg(s), ${problems.length} problem(s)`)
  return problems.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
