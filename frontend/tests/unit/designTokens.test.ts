import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"
import { hg } from "../../src/design/tokens"

const SRC = join(__dirname, "../../src")

function luminance(hex: string): number {
  const h = hex.replace("#", "")
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const [r, g, b] = rgb.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

describe("design tokens", () => {
  it("index.css carries exactly the values in tokens.ts", () => {
    const css = readFileSync(join(SRC, "index.css"), "utf8")
    for (const [name, value] of Object.entries(hg)) {
      expect(css).toContain(`--color-hg-${kebab(name)}: ${value};`)
    }
    const declared = css.match(/--color-hg-[a-z-]+:/g) ?? []
    expect(declared).toHaveLength(Object.keys(hg).length)
  })

  it.each([
    ["main button, white text", hg.green, hg.white],
    ["accent, white text", hg.clay, hg.white],
    ["water, white text", hg.water, hg.white],
    ["highlight, dark text", hg.gold, hg.ink],
    ["quiet text on cream", hg.quiet, hg.cream],
    ["gold text on cream", hg.goldInk, hg.cream],
    ["consistency text on cream", hg.olive, hg.cream],
    ["danger text on cream", hg.danger, hg.cream],
    ["green text on cream", hg.green, hg.cream],
    ["main text on cream", hg.ink, hg.cream],
  ])("%s passes 4.5:1", (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5)
  })

  it("no hex colour codes outside the token file and the plant artwork", () => {
    const allowed = new Set(["design/tokens.ts", "components/PlantSVG.tsx"])
    const offenders = walk(SRC)
      .filter((f) => /\.(tsx?|jsx?)$/.test(f))
      .filter((f) => !allowed.has(relative(SRC, f).split("\\").join("/")))
      .filter((f) =>
        /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])/.test(
          readFileSync(f, "utf8"),
        ),
      )
      .map((f) => relative(SRC, f))
    expect(offenders).toEqual([])
  })
})
