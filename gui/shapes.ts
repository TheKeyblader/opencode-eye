/**
 * Drawing on `ui.canvas`: affine matrices, SVG paths as points, and a brush that writes canvas operations. The canvas
 * has no transform, group opacity or clip, so the brush applies them to the points and the colors itself.
 */

export type Point = readonly [x: number, y: number]

/** `x' = a·x + c·y + e`, `y' = b·x + d·y + f`, as in SVG. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

/** The matrix that applies `inner`, then `outer`. */
export const multiply = (outer: Matrix, inner: Matrix): Matrix => [
  outer[0] * inner[0] + outer[2] * inner[1],
  outer[1] * inner[0] + outer[3] * inner[1],
  outer[0] * inner[2] + outer[2] * inner[3],
  outer[1] * inner[2] + outer[3] * inner[3],
  outer[0] * inner[4] + outer[2] * inner[5] + outer[4],
  outer[1] * inner[4] + outer[3] * inner[5] + outer[5],
]

export const apply = (m: Matrix, [x, y]: Point): number[] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

/** Points per quarter turn: under 0.1 px off the circle at the eye's largest size. */
const QUARTER = 14
const CURVE = 14

/** A line of points, closed or not. */
export interface Outline {
  readonly points: readonly Point[]
  readonly closed: boolean
}

const CIRCLE: readonly Point[] = Array.from({ length: QUARTER * 4 }, (_, i) => {
  const angle = (i / (QUARTER * 4)) * Math.PI * 2

  return [Math.cos(angle), Math.sin(angle)]
})

/** The points of an ellipse. */
export const ellipse = (cx: number, cy: number, rx: number, ry: number): readonly Point[] =>
  CIRCLE.map(([x, y]) => [cx + x * rx, cy + y * ry])

/**
 * An SVG path as points. It reads what the eye's drawing uses: `M L H V Q Z` and circular `A`, absolute, with `q` and
 * `l` relative.
 */
export function outlines(path: string): readonly Outline[] {
  const tokens = path.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? []
  const all: { points: Point[]; closed: boolean }[] = []
  let points: Point[] = []
  let at: Point = [0, 0]
  let command = ""
  let i = 0
  const next = () => Number(tokens[i++])
  const to = (x: number, y: number) => {
    at = [x, y]
    points.push(at)
  }

  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i]!)) command = tokens[i++]!

    switch (command) {
      case "M":
        points = []
        all.push({ points, closed: false })
        to(next(), next())
        command = "L"
        break
      case "L":
        to(next(), next())
        break
      case "l":
        to(at[0] + next(), at[1] + next())
        break
      case "H":
        to(next(), at[1])
        break
      case "V":
        to(at[0], next())
        break
      case "Q":
      case "q": {
        const [x0, y0] = at
        const [ox, oy] = command === "q" ? at : [0, 0]
        const x1 = ox + next()
        const y1 = oy + next()
        const x2 = ox + next()
        const y2 = oy + next()

        for (let step = 1; step <= CURVE; step++) {
          const t = step / CURVE
          const u = 1 - t

          to(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2)
        }
        break
      }
      case "A": {
        const [x0, y0] = at
        const radius = next()

        // The other radius and the rotation: a circle has neither.
        i += 2
        const large = next() === 1
        const sweep = next() === 1
        const x1 = next()
        const y1 = next()
        const half = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 2
        const height = Math.sqrt(Math.max(0, radius * radius - half * half)) * (large === sweep ? -1 : 1)
        const cx = (x0 + x1) / 2 - (height * (y1 - y0)) / (2 * half)
        const cy = (y0 + y1) / 2 + (height * (x1 - x0)) / (2 * half)
        const start = Math.atan2(y0 - cy, x0 - cx)
        let turn = Math.atan2(y1 - cy, x1 - cx) - start

        if (sweep && turn < 0) turn += Math.PI * 2
        if (!sweep && turn > 0) turn -= Math.PI * 2
        for (let step = 1; step <= CURVE; step++) {
          const angle = start + (turn * step) / CURVE

          to(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius)
        }
        break
      }
      case "Z":
        all[all.length - 1]!.closed = true
        break
      default:
        throw new Error(`unknown path command "${command}" in ${path}`)
    }
  }
  return all
}

/** The first `share` (0 to 1) of a line, by length: what a dash offset shows of it. */
export function partOf(points: readonly Point[], share: number): readonly Point[] {
  if (share >= 1) return points
  if (share <= 0 || points.length < 2) return []
  const lengths = points.slice(1).map((point, i) => {
    const [x, y] = points[i]!

    return Math.sqrt((point[0] - x) ** 2 + (point[1] - y) ** 2)
  })
  let left = share * lengths.reduce((sum, length) => sum + length, 0)
  const part: Point[] = [points[0]!]

  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i]!
    const [x0, y0] = points[i]!
    const [x1, y1] = points[i + 1]!

    if (left < length) {
      part.push([x0 + ((x1 - x0) * left) / length, y0 + ((y1 - y0) * left) / length])
      break
    }
    part.push([x1, y1])
    left -= length
  }
  return part
}

/** The channels of `#rrggbb` or `#rrggbbaa`, each from 0 to 255. */
function channels(color: string): readonly [number, number, number, number] {
  const at = (index: number) => parseInt(color.slice(index, index + 2), 16)

  return [at(1), at(3), at(5), color.length > 7 ? at(7) : 255]
}

const hex = (values: readonly number[]): HexColor =>
  `#${values
    .map((value) =>
      Math.round(Math.min(255, Math.max(0, value)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`

/** `color` with its opacity multiplied by `alpha`. */
export function fade(color: string, alpha: number): HexColor {
  const [r, g, b, a] = channels(color)

  return hex([r, g, b, a * alpha])
}

/** `share` (0 to 1) of `to` in `from`. */
export function mix(from: string, to: string, share: number): HexColor {
  const a = channels(from)
  const b = channels(to)

  return hex(a.map((value, i) => value + (b[i]! - value) * share))
}

/** How to paint a shape. Widths are in the units of the drawing. */
export interface Paint {
  readonly fill?: string
  readonly stroke?: string
  readonly width?: number
}

/** Writes shapes as canvas operations, under a transform and an opacity. A transform returns a new brush. */
export interface Brush {
  /** Moves by `x`, `y`. */
  move(x: number, y: number): Brush
  /** Turns by `degrees` around a point. */
  turn(degrees: number, x?: number, y?: number): Brush
  /** Scales around a point, with the line widths. */
  scale(factor: number, x?: number, y?: number): Brush
  /** Squashes around a point; the lines keep their width. */
  squash(sx: number, sy: number, x?: number, y?: number): Brush
  /** Multiplies the opacity. */
  fade(alpha: number): Brush
  /** Lines of points, open or closed. */
  outline(shapes: readonly Outline[], paint: Paint): void
  line(from: Point, to: Point, paint: Paint): void
  /** An open line through points. */
  polyline(points: readonly Point[], paint: Paint): void
  ellipse(cx: number, cy: number, rx: number, ry: number, paint: Paint): void
  rect(x: number, y: number, w: number, h: number, radius: number, paint: Paint): void
  /** A closed line of the given width that the transform squashes too, as a filled ring. */
  ring(cx: number, cy: number, radius: number, width: number, color: string): void
  /** A round-ended line the transform squashes too, as a filled shape. */
  capsule(from: Point, to: Point, width: number, color: string): void
}

// Under this opacity nothing shows: skip the shape.
const INVISIBLE = 0.004

/** A brush that appends to `ops`. `unit` is the size of a drawing unit, in points. */
export function createBrush(ops: CanvasOp[], origin: Point, unit: number): Brush {
  return brush(ops, [unit, 0, 0, unit, origin[0], origin[1]], unit, 1)
}

function brush(ops: CanvasOp[], m: Matrix, unit: number, alpha: number): Brush {
  const around = (inner: Matrix, x: number, y: number) =>
    multiply(m, multiply([1, 0, 0, 1, x, y], multiply(inner, [1, 0, 0, 1, -x, -y])))
  const map = (points: readonly Point[]) => points.map((point) => apply(m, point))
  const visible = alpha > INVISIBLE
  // Whether a circle stays one: the canvas then draws it itself, which costs far less than its points.
  const round = Math.abs(m[0] - m[3]) + Math.abs(m[1] + m[2]) < 0.001 * unit

  const paintPoints = (points: readonly Point[], closed: boolean, paint: Paint) => {
    if (!visible || points.length < 2) return
    const mapped = map(points)

    if (paint.fill && points.length > 2) ops.push({ kind: "polygon", points: mapped, fill: fade(paint.fill, alpha) })
    if (paint.stroke)
      ops.push({
        kind: "polyline",
        points: mapped,
        closed,
        color: fade(paint.stroke, alpha),
        width: (paint.width ?? 1) * unit,
        cap: "round",
        join: "round",
      })
  }

  return {
    move: (x, y) => brush(ops, multiply(m, [1, 0, 0, 1, x, y]), unit, alpha),
    turn: (degrees, x = 0, y = 0) => {
      const angle = (degrees * Math.PI) / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)

      return brush(ops, around([cos, sin, -sin, cos, 0, 0], x, y), unit, alpha)
    },
    scale: (factor, x = 0, y = 0) =>
      brush(ops, around([factor, 0, 0, factor, 0, 0], x, y), unit * Math.abs(factor), alpha),
    squash: (sx, sy, x = 0, y = 0) => brush(ops, around([sx, 0, 0, sy, 0, 0], x, y), unit, alpha),
    fade: (by) => brush(ops, m, unit, alpha * Math.min(1, Math.max(0, by))),

    outline: (shapes, paint) => {
      for (const shape of shapes) paintPoints(shape.points, shape.closed, paint)
    },
    line: (from, to, paint) => paintPoints([from, to], false, paint),
    polyline: (points, paint) => paintPoints(points, false, paint),
    ellipse: (cx, cy, rx, ry, paint) => {
      if (!round || rx !== ry) return paintPoints(ellipse(cx, cy, rx, ry), true, paint)
      if (!visible) return
      ops.push({
        kind: "circle",
        center: apply(m, [cx, cy]),
        radius: rx * unit,
        fill: paint.fill ? fade(paint.fill, alpha) : undefined,
        stroke: paint.stroke ? fade(paint.stroke, alpha) : undefined,
        strokeWidth: (paint.width ?? 1) * unit,
      })
    },
    rect: (x, y, w, h, radius, paint) => {
      const r = Math.min(radius, w / 2, h / 2)
      const corners: readonly Point[] = [
        [x + w - r, y + h - r],
        [x + r, y + h - r],
        [x + r, y + r],
        [x + w - r, y + r],
      ]
      const points = corners.flatMap(([cx, cy], corner): Point[] => {
        if (!r) return [[cx, cy]]
        return [0, 1, 2, 3, 4, 5].map((step) => {
          const angle = ((corner + step / 5) * Math.PI) / 2

          return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
        })
      })

      paintPoints(points, true, paint)
    },
    ring: (cx, cy, radius, width, color) => {
      if (!visible) return
      if (round) {
        ops.push({
          kind: "circle",
          center: apply(m, [cx, cy]),
          radius: radius * unit,
          stroke: fade(color, alpha),
          strokeWidth: width * unit,
        })
        return
      }
      const path = [radius + width / 2, radius - width / 2]
        .map((r) => {
          const points = map(ellipse(cx, cy, r, r)).map(([x, y]) => `${x!.toFixed(2)} ${y!.toFixed(2)}`)

          return `M ${points.join(" L ")} Z`
        })
        .join(" ")

      ops.push({ kind: "path", d: path, fill: fade(color, alpha), fillRule: "evenodd" })
    },
    capsule: ([x0, y0], [x1, y1], width, color) => {
      if (!visible) return
      const angle = Math.atan2(y1 - y0, x1 - x0)
      const end = (x: number, y: number, from: number): Point[] =>
        [0, 1, 2, 3, 4, 5, 6].map((step) => {
          const a = from + (step / 6) * Math.PI

          return [x + (Math.cos(a) * width) / 2, y + (Math.sin(a) * width) / 2]
        })
      const points = [...end(x1, y1, angle - Math.PI / 2), ...end(x0, y0, angle + Math.PI / 2)]

      ops.push({ kind: "polygon", points: map(points), fill: fade(color, alpha) })
    },
  }
}
