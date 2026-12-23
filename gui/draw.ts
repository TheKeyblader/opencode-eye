/**
 * The eye, its props and the scene under it, as operations for one `ui.canvas`. Ported from `reference/eye.html` and
 * `reference/eye.css`: the shapes, sizes and durations are the mock-up's. The engine gives the pose, motion.ts the
 * easings; nothing here reads a clock or the host.
 */
import { createEyeEngine, spiralPath, type EngineInput } from "./engine"
import type { EyeState, Mods } from "./machine"
import {
  createTransitions,
  easeBounce,
  easeIn,
  easeInOut,
  easeOut,
  easePop,
  keyframes,
  linear,
  loop,
  type Transitions,
} from "./motion"
import { COMPACT, strokeWidth, type InkColors, type Stroke } from "./palette"
import { createBrush, mix, outlines, partOf, type Brush, type Point } from "./shapes"

/** What to draw. */
export interface EyeLook {
  readonly state: EyeState
  /** Whether a tool is shown: the hourglass of `impatient` only shows with one. */
  readonly tool: boolean
  readonly mods: Mods
  /** The eye's width, in points. */
  readonly size: number
  readonly brow: boolean
  readonly stroke: Stroke
  readonly colors: InkColors
  readonly reduced: boolean
  readonly pointer?: EngineInput["pointer"]
}

/** One eye and what it remembers from a frame to the next. */
export interface EyeDrawing {
  /** The canvas operations of the frame at `now` (ms), centered in a canvas `width` points wide. */
  frame(now: number, look: EyeLook, width: number): CanvasOp[]
  /** Lets time pass up to `now` without drawing: for a still picture. */
  skip(now: number, look: EyeLook): void
  /** A double blink, for a click on the eye. */
  blinkTwice(now: number): void
}

/** The width of the drawing, in viewBox units: `size` points cover it. */
const UNITS = 200
/** Room above the eye's center for the brow and the thought bubble, under it for the ring, then for the scene. */
const ABOVE = 168
const BELOW = 100
const SCENE = 130
/** Without the bubble and the scene. */
const ABOVE_COMPACT = 130

/** Under this width, only the eye shows. */
const isCompact = (size: number) => size < COMPACT

/** The height of the canvas for an eye `size` points wide. */
export function drawingHeight(size: number): number {
  return Math.ceil((size / UNITS) * (isCompact(size) ? ABOVE_COMPACT + BELOW : ABOVE + BELOW + SCENE))
}

/** The center of the ring, in points from the top of the canvas. */
export const eyeCenterY = (size: number) => (size / UNITS) * (isCompact(size) ? ABOVE_COMPACT : ABOVE)

/** A point of the canvas, in viewBox units from the eye's center: the engine's pointer. */
export function toPointer(x: number, y: number, size: number, width: number): { x: number; y: number } {
  const unit = size / UNITS

  return { x: (x - width / 2) / unit, y: (y - eyeCenterY(size)) / unit }
}

// ---------- The eye's shapes ----------
const SPIRAL = outlines(spiralPath())
const TICKS = [-44, -22, 0, 22, 44]
const BROW = outlines("M 64 -6 Q 100 -20 136 -6")
const SMILE = outlines("M 46 112 Q 100 48 154 112")
const STAR = outlines("M 0 -9 Q 1.6 -1.6 9 0 Q 1.6 1.6 0 9 Q -1.6 1.6 -9 0 Q -1.6 -1.6 0 -9 Z")
const STARS: readonly Point[] = [
  [190, 100],
  [55, 178],
  [55, 22],
]
const LETTER_Z: readonly Point[] = [
  [-4.5, -5],
  [4.5, -5],
  [-4.5, 5],
  [4.5, 5],
]
const CONFETTI: readonly (readonly [x: number, y: number, delay: number])[] = [
  [34, -34, 0],
  [56, -48, 80],
  [78, -28, 30],
  [96, -52, 120],
  [112, -36, 50],
  [130, -46, 150],
  [148, -30, 20],
  [166, -50, 100],
  [46, -20, 180],
  [138, -22, 200],
]
const HOURGLASS = outlines("M -7 -10 H 7 M -7 10 H 7 M -5.5 -10 L 0 0 L -5.5 10 M 5.5 -10 L 0 0 L 5.5 10")
const SAND = outlines("M -3 8.5 L 0 4 L 3 8.5 Z")
const CUP = outlines("M -10 -4 H 8 V 4 Q 8 12 -1 12 Q -10 12 -10 4 Z")
const CUP_HANDLE = outlines("M 8 -1 Q 14 -1 14 3 Q 14 7 8 7")
const STEAM = ["M -5 -8 q -3 -4 0 -8 q 3 -4 0 -8", "M 2 -8 q -3 -4 0 -8 q 3 -4 0 -8"].map(outlines)

// ---------- The scene's shapes ----------
const PAPER = outlines("M 52 10 H 136 L 150 24 V 112 H 52 Z")
const FOLD = outlines("M 136 10 V 24 H 150")
// The sheet: each line's y, its text's end, and its written stroke's end.
const LINES: readonly (readonly [y: number, text: number, written: number])[] = [
  [32, 136, 134],
  [50, 138, 138],
  [68, 124, 120],
  [86, 104, 96],
]
const PENCIL = outlines("M 0 0 L 3 -9 L 23 -29 L 29 -23 L 9 -3 Z M 19 -33 L 25 -39 L 33 -31 L 27 -25")
const PENCIL_TIP = outlines("M 0 0 L 1.6 -4.6 L 4.6 -1.6 Z")
// The terminal: 3 lengths repeated, so the scroll loops unseen.
const TERMINAL = [140, 118, 130, 140, 118, 130, 140, 118, 130]
const PUZZLE = outlines("M -12 -12 H -3 A 4 4 0 1 1 3 -12 H 12 V -3 A 4 4 0 1 1 12 3 V 12 H -12 Z")
const PARALLELS = outlines("M 73 42 Q 100 48 127 42 M 73 74 Q 100 80 127 74")
const CHECKS: readonly (readonly [y: number, end: number])[] = [
  [19, 138],
  [41, 124],
  [63, 132],
  [85, 110],
]
const SPEECH_TAIL = outlines("M 91 20.5 L 100 6 L 109 20.5 Z")
const SPEECH_EDGE = outlines("M 92 19 L 100 6 L 108 19")
const SPEECH_LINES = [72, 64, 42]
const QUESTION = outlines("M 93 36 Q 93 28 100 28 Q 107 28 107 35 Q 107 40 100 43 V 47")
const PILLOW = outlines(
  "M 44 26 Q 46 10 66 14 Q 100 6 134 14 Q 154 10 156 26 Q 162 44 156 62 Q 154 78 134 74 Q 100 82 66 74 Q 46 78 44 62 Q 38 44 44 26 Z",
)
const PILLOW_FOLDS = outlines("M 60 24 Q 64 30 60 34 M 140 24 Q 136 30 140 34")

/** What every part draws with. */
interface Frame {
  readonly now: number
  readonly look: EyeLook
  readonly pose: ReturnType<ReturnType<typeof createEyeEngine>["step"]>
  readonly glide: Transitions["value"]
  /** The outline: the user's or the theme's color, or the error's. */
  readonly ink: string
  readonly on: (...states: readonly EyeState[]) => number
}

/** One eye. `random` drives its blinks and glances. */
export function createEye(random?: () => number): EyeDrawing {
  const engine = createEyeEngine(random)
  const transitions = createTransitions()

  return {
    blinkTwice: engine.blinkTwice,
    skip: (now, look) => void engine.step(now, look),
    frame(now, look, width) {
      const ops: CanvasOp[] = []
      const unit = look.size / UNITS
      const on = (...states: readonly EyeState[]) => (states.includes(look.state) ? 1 : 0)
      const failed = transitions.value("error", on("error-flash", "error", "error-spiral"), now, 200)
      const frame: Frame = {
        now,
        look,
        pose: engine.step(now, look),
        glide: transitions.value,
        ink: mix(look.colors.contour, look.colors.error, failed),
        on,
      }
      // The drawing's (0, 0) is the viewBox's: the ring's center is at (100, 100).
      const eye = createBrush(ops, [width / 2 - 100 * unit, eyeCenterY(look.size) - 100 * unit], unit)

      drawBody(eye, frame)
      drawStars(eye, frame)
      if (!isCompact(look.size)) {
        drawConfetti(eye, frame)
        drawModifiers(eye, frame)
        drawBubble(eye, frame)
        drawScene(eye.move(0, 204), frame)
      }
      return ops
    },
  }
}

const STILL_STEP_MS = 33

/** The operations of a still picture: the frames up to `still`, at once, with no chance in them. */
export function stillShapes(look: EyeLook, still: number, width: number): CanvasOp[] {
  const eye = createEye(() => 0.5)
  // Any time but 0, which the engine takes for "never".
  const start = 60_000

  // Start at rest, so the state's props come in as they do live.
  eye.frame(start - STILL_STEP_MS, { ...look, state: "idle", tool: false }, width)
  eye.frame(start, look, width)
  for (let time = STILL_STEP_MS; time < still; time += STILL_STEP_MS) eye.skip(start + time, look)
  return eye.frame(start + still, look, width)
}

function drawBody(eye: Brush, { now, look, pose, glide, ink, on }: Frame) {
  const { colors, reduced } = look
  const width = strokeWidth(look.stroke)
  const body = eye.move(pose.shake, 0).scale(pose.kick, 100, 100)

  if (look.state === "attention") {
    const ping = easeOut(loop(pose.elapsed, 1600))
    const halo = reduced ? body.scale(1.1, 100, 100).fade(0.35) : body.scale(1 + 0.28 * ping, 100, 100)

    halo.fade(reduced ? 1 : 0.55 * (1 - ping)).ellipse(100, 100, 72, 72, { stroke: colors.contour, width: 2 })
  }

  if (look.brow)
    body
      .move(0, pose.browY)
      .turn(pose.browR, 100, -10)
      .outline(BROW, { stroke: ink, width: width * 1.15 })

  // Everything that follows the lid.
  const lids = body.squash(1, 1 - pose.lid * 0.94, 100, 100).fade(glide("lids", 1 - on("happy"), now, 140))

  // The glow around the ring, as wide faint lines.
  for (const [spread, alpha] of [
    [22, 0.03],
    [14, 0.04],
    [7, 0.07],
  ] as const)
    lids.fade(alpha * (1 - 0.8 * pose.lid)).ellipse(100, 100, 72, 72, { stroke: ink, width: width + spread })

  if (!isCompact(look.size)) {
    const ticks = lids
      .scale(glide("ticks", on("attention") ? 1.07 : 1, now, 500, easePop), 100, 100)
      .fade(glide("ticks-fade", on("sleep") ? 0.35 : 1, now, 400))

    for (const angle of TICKS) ticks.turn(angle, 100, 100).capsule([100, 19], [100, 8], width, ink)
  }

  lids.fade(0.09).ellipse(100, 100, 72, 72, { fill: colors.contour })
  lids.ring(100, 100, 72, width, ink)
  lids
    .fade(glide("look", 1 - on("error-spiral"), now, 250))
    .move(pose.lookX, pose.lookY)
    .scale(pose.pupil, 100, 100)
    .ellipse(100, 100, 17, 17, { fill: ink })
  lids
    .fade(glide("spiral", on("error-spiral"), now, 300))
    .turn(reduced ? 0 : loop(now, 1800) * 360, 100, 100)
    .outline(SPIRAL, { stroke: colors.error, width })

  body
    .fade(glide("smile-fade", on("happy"), now, 150))
    .scale(glide("smile", on("happy") ? 1 : 0.5, now, 450, easeBounce), 100, 96)
    .outline(SMILE, { stroke: colors.contour, width: width * 1.3 })

  if (look.state === "sleep")
    for (const [index, size] of [1, 1, 1.35].entries()) {
      const time = pose.elapsed - index * 850

      if (time < 0 && !reduced) continue
      const progress = loop(time, 2600)
      const letter = reduced
        ? body.move(156 + index * 9, 21 - index * 12).fade(0.8)
        : body
            .move(156 + 16 * easeOut(progress), 21 - 34 * easeOut(progress))
            .scale(0.6 + 0.65 * easeOut(progress))
            .fade(
              keyframes(
                progress,
                [
                  [0, 0],
                  [0.2, 1],
                  [1, 0],
                ],
                easeOut,
              ),
            )

      letter.scale(size).polyline(LETTER_Z, { stroke: colors.contour, width: 2.6 })
    }
}

function drawStars(eye: Brush, { now, look, glide, on }: Frame) {
  const stars = eye
    .fade(glide("stars", on("error-flash", "error", "error-spiral"), now, 200))
    .turn(look.reduced ? 0 : loop(now, 2200) * 360, 100, 100)

  for (const [x, y] of STARS) stars.move(x, y).outline(STAR, { fill: look.colors.error })
}

function drawConfetti(eye: Brush, { look, pose }: Frame) {
  if (look.state !== "happy" || look.reduced) return
  for (const [index, [x, y, delay]] of CONFETTI.entries()) {
    const progress = easeIn((pose.elapsed - delay) / 1100)

    eye
      .fade(1 - progress)
      .move(x + 1.75, y + 4.5 + 160 * progress)
      .turn(260 * progress)
      .rect(-1.75, -4.5, 3.5, 9, 0, { fill: index % 3 === 1 ? look.colors.muted : look.colors.contour })
  }
}

/** The hourglass of `impatient` and the coffee of `tired`. */
function drawModifiers(eye: Brush, { now, look, glide }: Frame) {
  const { colors, mods, reduced } = look
  const line = { stroke: colors.contour, width: 2.2 }
  const flip = keyframes(
    reduced ? 0 : loop(now, 1800),
    [
      [0, 0],
      [0.65, 0],
      [0.85, 180],
      [1, 180],
    ],
    easeInOut,
  )
  const glass = eye
    .fade(glide("hourglass", mods.impatient && look.tool ? 1 : 0, now, 300))
    .move(16, 4)
    .turn(flip)

  glass.outline(HOURGLASS, line)
  glass.outline(SAND, { fill: colors.contour })

  const coffee = eye.fade(glide("coffee", mods.tired ? 1 : 0, now, 300)).move(18, 170)

  coffee.outline(CUP, { ...line, fill: colors.background })
  coffee.outline(CUP_HANDLE, line)
  STEAM.forEach((steam, index) => {
    const progress = loop(now, 2000, -1000 * index)
    const alpha = keyframes(
      progress,
      [
        [0, 0],
        [0.4, 0.9],
        [1, 0],
      ],
      easeInOut,
    )

    coffee
      .fade(reduced ? 1 : alpha)
      .move(0, reduced ? 0 : 2 - 8 * easeInOut(progress))
      .outline(steam, { stroke: colors.muted, width: 2 })
  })
}

/** `think`: the thought bubble, on the side the eye looks at. */
function drawBubble(eye: Brush, { now, look, pose, glide, on }: Frame) {
  const { colors } = look
  const bubble = eye.squash(pose.side, 1, 100, 100)
  const parts = [
    [146, 6, 3.5, 3.5],
    [158, -10, 5.5, 5.5],
    [174, -42, 32, 21],
  ] as const

  parts.forEach(([x, y, rx, ry], index) => {
    const delay = 80 * index

    bubble
      .fade(glide(`bubble-fade-${index}`, on("think"), now, 200, undefined, delay))
      .scale(glide(`bubble-${index}`, on("think") ? 1 : 0.3, now, 450, easeBounce, delay), x, y)
      .ellipse(x, y, rx, ry, { fill: colors.background, stroke: colors.contour, width: 2.5 })
  })

  if (look.state !== "think") return
  for (const [index, x] of [162, 174, 186].entries()) {
    const time = pose.elapsed - 150 * index
    const wave = keyframes(
      loop(time, 1200),
      [
        [0, 0.25],
        [0.5, 1],
        [1, 0.25],
      ],
      easeInOut,
    )

    bubble.fade(look.reduced ? 0.8 : time < 0 ? 0 : wave).ellipse(x, -42, 3.5, 3.5, { fill: colors.contour })
  }
}

/** The props under the eye, in a 200 × 120 box: each one comes in and leaves the same way. */
function drawScene(scene: Brush, frame: Frame) {
  const { now, look, glide, on } = frame
  const prop = (name: string, states: readonly EyeState[], draw: (brush: Brush, frame: Frame) => void) => {
    const shown = on(...states)
    const alpha = glide(`${name}-fade`, shown, now, 200)
    const rise = glide(name, shown, now, 500, easePop)

    if (alpha > 0)
      draw(
        scene
          .move(0, 18 * (1 - rise))
          .scale(0.6 + 0.4 * rise, 100, 118)
          .fade(alpha),
        frame,
      )
  }

  prop("paper", ["read", "write"], drawPaper)
  prop("terminal", ["shell"], drawTerminal)
  prop("puzzle", ["generic"], (brush, { pose }) =>
    brush
      .move(pose.puzzle.x, pose.puzzle.y)
      .turn(look.reduced ? 0 : loop(now, 5000) * 360)
      .outline(PUZZLE, filled(look)),
  )
  prop("mini", ["delegate"], drawMiniEye)
  prop("globe", ["web"], drawGlobe)
  prop("plan", ["plan"], drawPlan)
  prop("speech", ["respond"], drawSpeech)
  prop("ask", ["attention"], drawQuestion)
  prop("pillow", ["sleep"], drawPillow)
}

const LINE = 2.5
const outlined = (look: EyeLook) => ({ stroke: look.colors.contour, width: LINE })
const muted = (look: EyeLook) => ({ stroke: look.colors.muted, width: LINE })
const filled = (look: EyeLook) => ({ ...outlined(look), fill: look.colors.background })

/** `read` and `write`: the sheet, with the magnifier or the pencil. */
function drawPaper(brush: Brush, { now, look, pose, glide, on }: Frame) {
  const { colors } = look

  brush.outline(PAPER, filled(look))
  brush.outline(FOLD, outlined(look))

  LINES.forEach(([y, end], index) => {
    const active = on("read") && pose.lens.line === index ? 1 : 0
    const alpha = glide(`text-fade-${index}`, active || 0.45 * on("read"), now, 200)
    const color = mix(colors.muted, colors.contour, glide(`text-${index}`, active, now, 200))

    brush.fade(alpha).line([64, y], [end, y], { stroke: color, width: 3 })
  })
  if (look.state === "write")
    LINES.forEach(([y, , end], index) => {
      const written = 1 - pose.pen.left[index]!

      if (written > 0.01) brush.line([64, y], [64 + (end - 64) * written, y], { stroke: colors.contour, width: 3 })
    })

  const lens = brush.fade(glide("lens", on("read"), now, 200)).move(pose.lens.x, pose.lens.y)

  lens.line([9, 9], [19, 19], { stroke: colors.contour, width: 4.5 })
  lens.fade(0.55).ellipse(0, 0, 12, 12, { fill: mix(colors.background, colors.contour, 0.14) })
  lens.ellipse(0, 0, 12, 12, outlined(look))

  const pencil = brush
    .fade(glide("pencil", on("write"), now, 200))
    .move(pose.pen.x, pose.pen.y)
    .turn(pose.pen.r)

  pencil.outline(PENCIL, filled(look))
  pencil.outline(PENCIL_TIP, { fill: colors.contour })
}

/** `shell`: a terminal that scrolls. What scrolls out is covered, for want of a clip. */
function drawTerminal(brush: Brush, { now, look }: Frame) {
  const { colors } = look
  const cover = { fill: colors.background }
  const scroll = look.reduced
    ? 0
    : keyframes(
        loop(now, 2600),
        [
          [0, 0],
          [0.22, 0],
          [0.33, 18],
          [0.55, 18],
          [0.66, 36],
          [0.88, 36],
          [1, 54],
        ],
        easeInOut,
      )

  brush.rect(44, 12, 112, 96, 6, cover)
  TERMINAL.forEach((end, index) => {
    const y = 40 + 18 * index - scroll

    if (y < 22 || y > 92) return
    brush.polyline(
      [
        [52, y - 4],
        [56, y],
        [52, y + 4],
      ],
      muted(look),
    )
    brush.line([62, y], [end, y], muted(look))
  })
  brush.rect(47, 15, 106, 13, 3, cover)
  brush.rect(47, 86, 106, 19, 3, cover)
  brush.rect(44, 12, 112, 96, 6, outlined(look))
  brush.line([44, 26], [156, 26], outlined(look))
  for (const x of [53, 61, 69]) brush.ellipse(x, 19, 2, 2, { fill: colors.contour })
  brush.polyline(
    [
      [52, 94],
      [56, 98],
      [52, 102],
    ],
    outlined(look),
  )
  if (loop(now, 1000) < 0.5) brush.rect(62, 93, 7, 10, 0, { fill: colors.contour })
}

/** `delegate`: a little eye at work. */
function drawMiniEye(brush: Brush, { look, pose }: Frame) {
  const mini = brush.move(pose.mini.x, pose.mini.y)

  for (const angle of [-32, 0, 32]) mini.turn(angle).line([0, -25], [0, -30], outlined(look))
  mini.ellipse(0, 0, 20, 20, filled(look))
  mini.ellipse(pose.mini.lookX, pose.mini.lookY, 7, 7, { fill: look.colors.contour })
}

/** `web`: a spinning globe. */
function drawGlobe(brush: Brush, { now, look }: Frame) {
  brush.ellipse(100, 58, 32, 32, filled(look))
  brush.line([68, 58], [132, 58], outlined(look))
  brush.outline(PARALLELS, outlined(look))
  if (look.reduced) return
  for (const delay of [0, -1500]) {
    const width = keyframes(
      loop(now, 3000, delay),
      [
        [0, 1],
        [0.5, 0.02],
        [1, 1],
      ],
      linear,
    )

    brush.ellipse(100, 58, 32 * width, 32, outlined(look))
  }
}

/** `plan`: a list whose boxes get checked. */
function drawPlan(brush: Brush, { look, pose }: Frame) {
  brush.rect(48, 8, 104, 104, 6, filled(look))
  CHECKS.forEach(([y, end], index) => {
    const check: readonly Point[] = [
      [61, y + 7],
      [64.5, y + 10.5],
      [70, y + 3.5],
    ]

    brush.rect(58, y, 14, 14, 3, outlined(look))
    brush.line([82, y + 7], [end, y + 7], muted(look))
    brush.polyline(partOf(check, pose.checks[index]!), outlined(look))
  })
}

/** `respond`: a speech bubble whose 3 lines fill up one after the other. */
function drawSpeech(brush: Brush, { look, pose }: Frame) {
  brush.rect(48, 18, 104, 64, 14, filled(look))
  brush.outline(SPEECH_TAIL, { fill: look.colors.background })
  brush.outline(SPEECH_EDGE, outlined(look))
  SPEECH_LINES.forEach((length, index) => {
    const start = index * 0.25
    const shown = keyframes(loop(pose.elapsed, 3200), [
      [0, 0],
      [start, 0],
      [start + 0.25, 80],
      [0.92, 80],
      [1, 0],
    ])
    const y = 38 + 14 * index

    if (shown > 0.5) brush.line([64, y], [64 + Math.min(length, shown), y], outlined(look))
  })
}

/** `attention`: a hanging "?" that swings. */
function drawQuestion(brush: Brush, { now, look }: Frame) {
  const swing = keyframes(
    loop(now, 1600),
    [
      [0, -10],
      [0.5, 10],
      [1, -10],
    ],
    easeInOut,
  )
  const sign = brush.turn(look.reduced ? 0 : swing, 100, 2)

  sign.line([100, 2], [100, 22], outlined(look))
  sign.ellipse(100, 42, 20, 20, filled(look))
  sign.outline(QUESTION, outlined(look))
  sign.ellipse(100, 54, 2.4, 2.4, { fill: look.colors.contour })
}

/** `sleep`: a pillow that breathes. */
function drawPillow(brush: Brush, { now, look }: Frame) {
  const breath = keyframes(
    look.reduced ? 0 : loop(now, 3000),
    [
      [0, 0],
      [0.5, 1],
      [1, 0],
    ],
    easeInOut,
  )
  const pillow = brush.squash(1 + 0.04 * breath, 1 + 0.06 * breath, 100, 60)

  pillow.outline(PILLOW, filled(look))
  pillow.outline(PILLOW_FOLDS, muted(look))
}
