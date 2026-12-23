import { describe, expect, test } from "bun:test"
import { createTransitions, ease, easeBounce, keyframes, linear, loop } from "../gui/motion"

describe("easings", () => {
  test("match CSS's curves", () => {
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(0.5)).toBeCloseTo(0.802, 2)
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => easeBounce(i / 50)))).toBeGreaterThan(1)
  })
})

describe("loop", () => {
  test("goes from 0 to 1 and starts again, a negative delay part way", () => {
    expect(loop(500, 2000)).toBe(0.25)
    expect(loop(2500, 2000)).toBe(0.25)
    expect(loop(0, 2000, -500)).toBe(0.25)
    expect(loop(0, 2000, 500)).toBe(0.75)
  })
})

describe("keyframes", () => {
  test("goes from one frame to the next", () => {
    const frames = [
      [0, 0],
      [0.5, 10],
      [1, 4],
    ] as const

    expect(keyframes(0.25, frames, linear)).toBe(5)
    expect(keyframes(0.75, frames, linear)).toBe(7)
    expect(keyframes(1, frames, linear)).toBe(4)
  })
})

describe("createTransitions", () => {
  test("takes the first target at once, then glides from the value reached so far", () => {
    const { value } = createTransitions()

    expect(value("x", 0, 0, 100, linear)).toBe(0)
    expect(value("x", 10, 1000, 100, linear)).toBe(0)
    expect(value("x", 10, 1050, 100, linear)).toBeCloseTo(5)
    expect(value("x", 0, 1050, 100, linear)).toBeCloseTo(5)
    expect(value("x", 0, 1100, 100, linear)).toBeCloseTo(2.5)
    expect(value("x", 0, 5000, 100, linear)).toBe(0)
  })
})
