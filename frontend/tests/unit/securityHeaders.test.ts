import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const root = path.resolve(__dirname, "../..")

function netlifyHeaders(): Record<string, string> {
  const text = readFileSync(path.join(root, "public/_headers"), "utf8")
  const block = text.split(/\n\s*\n/).find((b) => /^\/\*\s*$/m.test(b)) ?? ""
  return Object.fromEntries(
    block
      .split("\n")
      .filter((l) => /^\s+\S+:/.test(l))
      .map((l) => {
        const i = l.indexOf(":")
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
      }),
  )
}

function vercelHeaders(): Record<string, string> {
  const cfg = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const all = cfg.headers.find((h) => h.source === "/(.*)")!
  return Object.fromEntries(all.headers.map((h) => [h.key, h.value]))
}

describe("security headers", () => {
  it("are identical on every host the app may be deployed to", () => {
    expect(netlifyHeaders()).toEqual(vercelHeaders())
  })

  it("keep the content security policy strict", () => {
    const csp = vercelHeaders()["Content-Security-Policy"]!
    const directive = (name: string) =>
      csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? ""
    expect(directive("script-src")).not.toMatch(/unsafe-inline|unsafe-eval|\*/)
    expect(directive("object-src")).toBe("object-src 'none'")
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'")
    expect(directive("base-uri")).toBe("base-uri 'self'")
    // The JazzCash hosted checkout is a form POST to JazzCash (audit H2):
    // form-action must allow exactly those two origins and nothing wider.
    expect(directive("form-action")).toBe(
      "form-action 'self' https://sandbox.jazzcash.com.pk https://payments.jazzcash.com.pk",
    )
    // Fonts are self-hosted now; no third-party font origin is needed.
    expect(directive("font-src")).toBe("font-src 'self'")
    expect(directive("style-src")).not.toMatch(/googleapis/)
  })

  it("send the basics on every response", () => {
    const h = vercelHeaders()
    expect(h["X-Content-Type-Options"]).toBe("nosniff")
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=\d{8}/)
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin")
  })
})
