import assert from "node:assert/strict"
import { test } from "node:test"
import { checkSvg } from "./check-svg-fonts.mjs"

function svg(body, { attrs = 'width="800" height="400" viewBox="0 0 800 400"', style = "" } = {}) {
  const styleBlock = style ? `<style>${style}</style>` : ""
  return `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${styleBlock}${body}</svg>`
}

test("clean flat SVG passes all checks", () => {
  const input = svg(
    `
    <defs>
      <marker id="a" viewBox="0 0 13 9" refX="13" refY="4.5" markerWidth="13" markerHeight="9" orient="auto">
        <path d="M0,0 L13,4.5 L0,9 z" fill="#111111"/>
      </marker>
    </defs>
    <rect x="0" y="0" width="800" height="400" fill="#ffffff"/>
    <rect x="40" y="100" width="180" height="60" rx="6" fill="#1b76d2" stroke="#222222"/>
    <text x="130" y="138" font-size="20" fill="#ffffff">View 1</text>
    <line x1="220" y1="130" x2="300" y2="130" stroke="#111111" marker-end="url(#a)"/>
    <text x="340" y="138" font-size="20" fill="#111111">Student</text>
    `,
    { style: "text { font-family: 'Noto Sans JP', sans-serif; }" }
  )
  const { okLine, problems } = checkSvg(input, "clean.svg")
  assert.deepEqual(problems, [])
  assert.match(okLine, /^OK clean\.svg:/)
})

test("dark background and prefers-color-scheme: dark SVGs are not flagged for light text", () => {
  const darkBg = svg(
    `
    <rect x="0" y="0" width="800" height="400" fill="#181818"/>
    <text x="40" y="80" font-size="20" fill="#cbd5e1">Node A</text>
    <text x="40" y="120" font-size="20" fill="#cbd5e1">Node B</text>
    <text x="40" y="160" font-size="20" fill="#cbd5e1">Node C</text>
    <line x1="40" y1="200" x2="200" y2="200" stroke="#94a3b8" marker-end="url(#m)"/>
    `
  )
  assert.deepEqual(checkSvg(darkBg, "dark.svg").problems, [])

  const mediaDark = svg(
    `
    <text x="40" y="80" font-size="20" class="label">HTTP</text>
    <text x="40" y="120" font-size="20" class="label">SQL</text>
    <text x="40" y="160" font-size="20" class="label">AF_VSOCK</text>
    `,
    {
      style:
        ".label { fill: #24292f; } @media (prefers-color-scheme: dark) { .label { fill: #e6edf3; } }",
    }
  )
  assert.deepEqual(checkSvg(mediaDark, "media.svg").problems, [])
})

test("rejects small font-size and system-ui font-family", () => {
  const input = svg(`<text x="10" y="30" font-family="system-ui, sans-serif" font-size="14">Small</text>`)
  const { problems } = checkSvg(input, "font.svg")
  assert.equal(problems.length, 2)
  assert.match(problems[0], /uses system-ui/)
  assert.match(problems[1], /min effective font-size/)
})

test("rejects feDropShadow and CSS drop-shadow filters", () => {
  const withFilter = svg(
    `<defs><filter id="sh"><feDropShadow dx="0" dy="2" stdDeviation="3"/></filter></defs>
     <text x="20" y="40" font-size="20" fill="#111">Box</text>`
  )
  assert.match(checkSvg(withFilter, "shadow.svg").problems.join("\n"), /drop shadow/)

  const withCss = svg(
    `<rect x="10" y="10" width="100" height="40" style="filter: drop-shadow(0 2px 3px #000)"/>
     <text x="20" y="40" font-size="20" fill="#111">Box</text>`
  )
  assert.match(checkSvg(withCss, "css-shadow.svg").problems.join("\n"), /drop shadow/)
})

test("rejects wide letter-spacing and decorative ALL-CAPS labels while allowing technical identifiers", () => {
  const aiCaps = svg(
    `
    <text x="20" y="40" font-size="20" class="caps">INPUT</text>
    <text x="20" y="80" font-size="20" class="caps">ENCODER</text>
    <text x="20" y="120" font-size="20" class="caps">OBJECTIVE</text>
    `,
    { style: ".caps { letter-spacing: 1.2px; text-transform: uppercase; fill: #111111; }" }
  )
  const problems = checkSvg(aiCaps, "caps.svg").problems
  assert.match(problems.join("\n"), /letter-spacing/)
  assert.match(problems.join("\n"), /text-transform: uppercase/)
  assert.match(problems.join("\n"), /decorative ALL-CAPS labels/)

  const techIds = svg(
    `
    <text x="20" y="40" font-size="20" fill="#111">API</text>
    <text x="20" y="80" font-size="20" fill="#111">SQL</text>
    <text x="20" y="120" font-size="20" fill="#111">AF_VSOCK</text>
    <text x="20" y="160" font-size="20" fill="#111">INSERT 7</text>
    <text x="20" y="200" font-size="20" fill="#111">SIGSEGV</text>
    `
  )
  assert.deepEqual(checkSvg(techIds, "tech.svg").problems, [])
})

test("rejects low-contrast gray text and arrows on light background", () => {
  const aiGray = svg(
    `
    <defs>
      <marker id="g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M1,1 L9,5 L1,9" fill="none" stroke="#9ca3af"/>
      </marker>
    </defs>
    <rect x="0" y="0" width="800" height="400" fill="#ffffff"/>
    <text x="20" y="40" font-size="20" class="muted">Label 1</text>
    <text x="20" y="80" font-size="20" class="muted">Label 2</text>
    <text x="20" y="120" font-size="20" class="muted">Label 3</text>
    <text x="20" y="160" font-size="20" fill="#111111">Main</text>
    <path d="M100,40 L200,40" stroke="#9ca3af" marker-end="url(#g)"/>
    `,
    { style: ".muted { fill: #9ca3af; }" }
  )
  const problems = checkSvg(aiGray, "gray.svg").problems
  assert.match(problems.join("\n"), /low-contrast gray text/)
  assert.match(problems.join("\n"), /low-contrast gray arrow\/marker/)
})
