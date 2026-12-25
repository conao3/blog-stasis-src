import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { checkImage, imageTargets, main } from "./check-images.mjs"

function fixture(t, posts) {
  const root = mkdtempSync(join(tmpdir(), "check-images-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, "generated/contents/blog/2026")
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(root, "resources/public/img"), { recursive: true })
  writeFileSync(join(root, "resources/public/img/a b.png"), "x")
  for (const [name, text] of Object.entries(posts)) writeFileSync(join(dir, name), text)
  return { root, file: join(dir, "aaaaaa.md"), publicDir: join(root, "resources/public") }
}

test("image targets cover Markdown and HTML images outside code", () => {
  const body = [
    "![a](x.png) `![no](code.png)`",
    '<img class="c" src="/img/b.png" alt="">',
    "````md",
    "```",
    "![no](inner.png)",
    "```",
    "![no](outer.png)",
    "````",
    "![c](<y.png>)",
  ].join("\n")
  assert.deepEqual(imageTargets(body), ["x.png", "y.png", "/img/b.png"])
})

test("image paths resolve against the post or the public directory", (t) => {
  const { file, publicDir } = fixture(t, {})
  assert.equal(checkImage("../../../../resources/public/img/a%20b.png", file, publicDir), null)
  assert.equal(checkImage("/img/a%20b.png?v=1", file, publicDir), null)
  assert.match(checkImage("/img/none.png", file, publicDir), /does not exist/)
  assert.match(checkImage("/../secret.png", file, publicDir), /not in resources\/public/)
  assert.match(checkImage("https://example.com/a.png", file, publicDir), /not in resources\/public/)
  assert.match(checkImage("//example.com/a.png", file, publicDir), /not in resources\/public/)
  assert.match(checkImage("/img/100%.png", file, publicDir), /invalid percent escape/)
})

test("published posts are checked and drafts are skipped", (t) => {
  const bad = "\n\n![a](/img/none.png)\n"
  t.mock.method(console, "log", () => {})
  assert.equal(main(fixture(t, { "aaaaaa.md": `Title: T\nDraft: true${bad}` }).root), 0)
  assert.equal(main(fixture(t, { "aaaaaa.md": `Title: T${bad}` }).root), 1)
})
