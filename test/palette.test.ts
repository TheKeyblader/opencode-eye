import { describe, expect, test } from "bun:test"
import { clampSize, COMPACT, eyeSize, inkColors, SIZE, strokeWidth } from "../gui/palette"

describe("inkColors", () => {
  const theme = (token: string) => `<${token}>`

  test("follows the app's theme until the user picks a color", () => {
    expect(inkColors({ contour: "", error: "" }, true, theme)).toEqual({
      contour: "<accent>",
      error: "#ff9a6b",
      muted: "<icon-base>",
      background: "<bg-base>",
    })
    expect(inkColors({ contour: "", error: "" }, false, theme).error).toBe("#c2410c")
  })

  test("keeps #rrggbb and leaves anything else to the theme", () => {
    const colors = inkColors({ contour: "#2e8b57", error: "red" }, true, theme)

    expect(colors.contour).toBe("#2e8b57")
    expect(colors.error).toBe("#ff9a6b")
  })
})

describe("size", () => {
  test("stays within 80 to 300 px", () => {
    expect(clampSize(10)).toBe(SIZE.min)
    expect(clampSize(1000)).toBe(SIZE.max)
    expect(clampSize(Number.NaN)).toBe(SIZE.min)
  })

  test("automatic: 60 % of the panel", () => {
    expect(eyeSize(SIZE.auto, 300)).toBe(180)
    expect(eyeSize(SIZE.auto, 100)).toBe(SIZE.min)
    expect(eyeSize(200, 300)).toBe(200)
  })

  test("the scene hides under 120 px, and the mock-up's stroke is the normal one", () => {
    expect(COMPACT).toBe(120)
    expect(strokeWidth("normal")).toBe(3.5)
  })
})
