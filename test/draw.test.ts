import { describe, expect, test } from "bun:test"
import { createEye, drawingHeight, stillShapes, toPointer, type EyeLook } from "../gui/draw"
import { GALLERY, modsOf, stillOf, type GalleryItem } from "../gui/gallery"
import { SIZE } from "../gui/palette"

const WIDTH = 500
const look = (item: GalleryItem, change: Partial<EyeLook> = {}): EyeLook => ({
  state: item.state,
  tool: !!item.tool,
  mods: modsOf(item),
  size: SIZE.max,
  brow: true,
  stroke: "bold",
  colors: { contour: "#8fb3ff", error: "#ff9a6b", muted: "#8d929d", background: "#16181d" },
  reduced: false,
  ...change,
})
const IDLE = GALLERY.find((item) => item.key === "idle")!

/** Every number of an operation. */
const numbers = (value: unknown): number[] => {
  if (typeof value === "number") return [value]
  if (typeof value === "string") return value.startsWith("#") ? [] : (value.match(/NaN|-?[\d.]+/g) ?? []).map(Number)
  if (value && typeof value === "object") return Object.values(value).flatMap(numbers)
  return []
}

/** What the host charges a canvas for, and refuses past 2,048 shapes or 16,384 units. */
const cost = (ops: readonly CanvasOp[]) =>
  ops.reduce((sum, op) => {
    if (op.kind === "path") return sum + Math.max(8, op.d!.length / 8)
    if (op.kind === "circle") return sum + 32
    return sum + ("points" in op ? (op.points?.length ?? 0) : 8)
  }, 0)

describe("the drawing", () => {
  test("every state stays valid and well within the canvas's limits, from start to loop", () => {
    for (const item of GALLERY) {
      const eye = createEye(() => 0.5)

      eye.frame(1000, look(IDLE), WIDTH)
      for (let now = 1033; now < 7000; now += 231) {
        const ops = eye.frame(now, look(item), WIDTH)

        expect(ops.length).toBeLessThan(500)
        expect(cost(ops)).toBeLessThan(8000)
        for (const op of ops) if (op.kind === "path") expect(op.d!.length).toBeLessThan(32_768)
        expect(numbers(ops).every(Number.isFinite)).toBe(true)
      }
    }
  })

  test("a still picture never changes", () => {
    for (const item of GALLERY)
      expect(stillShapes(look(item), stillOf(item), WIDTH)).toEqual(stillShapes(look(item), stillOf(item), WIDTH))
  })

  test("a small eye has no scene: only the eye stays readable", () => {
    const read = GALLERY.find((item) => item.key === "read")!
    const draw = (size: number) => stillShapes(look(read, { size }), stillOf(read), WIDTH).length

    expect(draw(100)).toBeLessThan(draw(160))
    expect(drawingHeight(100) / 100).toBeLessThan(drawingHeight(160) / 160)
  })

  test("the pupil follows the pointer", () => {
    const pupil = (x: number) => {
      const eye = createEye(() => 0.5)
      const pointer = toPointer(x, 200, SIZE.max, WIDTH)
      let ops: CanvasOp[] = []

      for (let now = 1000; now < 2500; now += 33) ops = eye.frame(now, look(IDLE, { pointer }), WIDTH)
      const circles = ops.flatMap((op) => (op.kind === "circle" && op.fill ? [op.center![0]!] : []))

      return circles[circles.length - 1]!
    }

    expect(pupil(10)).toBeLessThan(WIDTH / 2 - 10)
    expect(pupil(WIDTH - 10)).toBeGreaterThan(WIDTH / 2 + 10)
  })
})
