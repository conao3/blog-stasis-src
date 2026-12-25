import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join, relative, resolve } from "node:path"

const targets = [
  ".github",
  "src",
  "test",
  "docs",
  "scripts",
  "bin",
  "resources/public/assets",
  "resources/oss-map/source.json",
  "resources/maps",
  "resources/contributions/config.json",
  "resources/contributions/records.json",
  "Makefile",
  "README.md",
  "deps.edn",
  "flake.nix",
  "package.json",
  "wrangler.toml",
]

const textExtensions = new Set([".clj", ".cljs", ".css", ".edn", ".el", ".html", ".js", ".json", ".md", ".mjs", ".nix", ".sh", ".svg", ".toml", ".txt", ".xml", ".yml"])
const forbidden = [
  { char: "\u00b7", code: "U+00B7" },
  { char: "\u30fb", code: "U+30FB" },
  { char: "\u2014", code: "U+2014" },
]

function* walk(target) {
  const full = resolve(target)
  const info = statSync(full)
  if (info.isFile()) {
    if (basename(full) === "Makefile" || textExtensions.has(extname(full))) yield full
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
