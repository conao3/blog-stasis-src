import { readdirSync, readFileSync, statSync } from "node:fs"
import { extname, join, relative, resolve } from "node:path"

const targets = [
  "src",
  "docs",
  "scripts",
  "bin",
  "resources/public/assets",
  "resources/oss-map/source.json",
  "resources/maps",
  "resources/contributions/config.json",
  "resources/contributions/records.json",
  "README.md",
]

const textExtensions = new Set([".clj", ".cljs", ".css", ".html", ".js", ".json", ".md", ".mjs", ".sh", ".svg", ".txt", ".xml"])
const forbidden = [
  { char: "\u00b7", code: "U+00B7" },
  { char: "\u30fb", code: "U+30FB" },
  { char: "\u2014", code: "U+2014" },
]

function* walk(target) {
  const full = resolve(target)
  const info = statSync(full)
  if (info.isFile()) {
    if (textExtensions.has(extname(full))) yield full
    return
  }
  for (const name of readdirSync(full)) {
    yield* walk(join(full, name))
  }
}

const problems = []
let count = 0
for (const target of targets) {
  for (const file of walk(target)) {
    count++
    const where = relative(".", file)
    const lines = readFileSync(file, "utf8").split("\n")
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]
      for (const { char, code } of forbidden) {
        if (line.includes(char)) {
          problems.push(`${where}:${index + 1}: forbidden character ${code}`)
        }
      }
    }
  }
}

for (const problem of problems) console.log(problem)
console.log(`${count} files, ${problems.length} problems`)
process.exit(problems.length ? 1 : 0)
