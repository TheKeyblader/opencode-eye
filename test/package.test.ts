import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import en from "../gui/locales/en.json"
import fr from "../gui/locales/fr.json"
import pkg from "../package.json"

const root = new URL("../", import.meta.url)
const manifest = Bun.TOML.parse(readFileSync(new URL("gui/plugin.toml", root), "utf8")) as Record<string, any>

describe("the manifest", () => {
  test("has the package's version and an entry that exists", () => {
    expect(manifest.version).toBe(pkg.version)
    expect(existsSync(new URL(`gui/${manifest.entry}`, root))).toBe(true)
  })

  test("is what the package exports to the app", () => {
    expect(existsSync(new URL(pkg.exports["./gui-experimental"], root))).toBe(true)
  })
})

describe("the copy", () => {
  const source = readdirSync(new URL("gui", root))
    .filter((file) => file.endsWith(".ts"))
    .map((file) => readFileSync(new URL(`gui/${file}`, root), "utf8"))
    .join("\n")

  test("has the same keys and parameters in English and French", () => {
    const parameters = (copy: Record<string, string>) =>
      Object.entries(copy).map(([key, text]) => [key, (text.match(/\{+\w+\}+/g) ?? []).sort()])

    expect(Object.fromEntries(parameters(fr))).toEqual(Object.fromEntries(parameters(en)))
  })

  test("has every key the code names, and none that nothing uses", () => {
    const named = [...source.matchAll(/\bt\("([a-z.-]+)"/g)].map((match) => match[1]!)
    // Keys built from a state, a tool kind, a color…
    const built = [...source.matchAll(/t\(`([a-z.]+)\$\{/g)].map((match) => match[1]!)

    for (const key of named) expect(Object.keys(en)).toContain(key)
    expect(
      Object.keys(en).filter((key) => !named.includes(key) && !built.some((prefix) => key.startsWith(prefix))),
    ).toEqual([])
  })
})
