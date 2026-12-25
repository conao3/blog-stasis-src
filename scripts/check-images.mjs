// Check that every image in published posts and articles exists under resources/public.
//
// Usage:
//   node scripts/check-images.mjs
//
// Exits 1 when any image is missing or external.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { parseHeader, stripFences } from "./post-index.mjs"

function* markdownFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* markdownFiles(path)
    else if (name.endsWith(".md")) yield path
  }
}

export function imageTargets(body) {
  const prose = stripFences(body).replace(/`[^`\n]*`/g, "")
  return [
    ...[...prose.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)].map((m) => m[1]),
    ...[...prose.matchAll(/<img\b[^>]*?\ssrc=(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2]),
  ]
}

export function checkImage(target, file, publicDir) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) return `${target} is not in resources/public`
  let name
  try {
    name = decodeURIComponent(target.split(/[?#]/)[0])
  } catch {
    return `${target} has an invalid percent escape`
  }
  const path = name.startsWith("/") ? join(publicDir, name) : resolve(dirname(file), name)
  if (!path.startsWith(publicDir + "/")) return `${target} is not in resources/public`
  if (!existsSync(path)) return `${target} does not exist`
  return null
}

export function main(root = process.cwd()) {
  const publicDir = resolve(root, "resources/public")
  const problems = []
  let count = 0
  for (const file of markdownFiles(resolve(root, "generated/contents"))) {
    const { meta, body } = parseHeader(readFileSync(file, "utf8"))
    if (meta.draft) continue
    for (const target of imageTargets(body)) {
      count++
      const problem = checkImage(target, file, publicDir)
      if (problem) problems.push(`${relative(root, file)}: ${problem}`)
    }
  }
  for (const problem of problems) console.log(problem)
  console.log(`${count} images, ${problems.length} problems`)
  return problems.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main()
}
