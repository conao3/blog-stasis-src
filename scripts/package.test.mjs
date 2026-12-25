import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { test } from "node:test"

const gnuTar = spawnSync("tar", ["--version"], { encoding: "utf8" }).stdout?.includes("GNU tar")

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "package-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  copyFileSync(resolve("Makefile"), join(root, "Makefile"))
  return root
}

const makePackage = (root) => spawnSync("make", ["package"], { cwd: root, encoding: "utf8" })

test("make package fails without a build and writes no checksum", (t) => {
  const root = workspace(t)
  assert.notEqual(makePackage(root).status, 0)
  assert.equal(existsSync(join(root, "SITE_SHA256")), false)
})

test("make package is reproducible", { skip: !gnuTar && "requires GNU tar" }, (t) => {
  const root = workspace(t)
  mkdirSync(join(root, "target"))
  writeFileSync(join(root, "target/index.html"), "<p>x</p>")
  const checksum = () => {
    const { status, stderr } = makePackage(root)
    assert.equal(status, 0, stderr)
    return readFileSync(join(root, "SITE_SHA256"), "utf8")
  }
  const first = checksum()
  assert.match(first, /^[0-9a-f]{64}\n$/)
  assert.equal(checksum(), first)
  assert.equal(existsSync(join(root, "build/dist.tar")), false)
})
