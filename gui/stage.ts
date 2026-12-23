/** The animated eye as a node: its canvas, its badge and the frames that keep it moving. */
import ui from "@opencode/ui"
import { createEye, drawingHeight, eyeCenterY, toPointer, type EyeLook } from "./draw"

/** Asks for frames as long as something animated is drawn. */
export interface Ticker {
  /** Call it from a render that shows a moving eye: another frame follows. */
  keep(): void
}

const FRAME_MS = 33
// No render for this long: nothing animated is on screen, so the frames stop until a render asks again.
const IDLE_MS = 1000

/** Frames for the renders that call `keep`; `redraw` must make the window render again. */
export function createTicker(redraw: () => void): Ticker {
  let timer: number | undefined
  let kept = 0

  return {
    keep() {
      kept = Date.now()
      timer ??= setInterval(() => {
        if (Date.now() - kept < IDLE_MS) return redraw()
        clearInterval(timer)
        timer = undefined
      }, FRAME_MS)
    },
  }
}

/** The tool the badge shows: its icon, its name and how many run. */
export interface Badge {
  readonly icon: IconName
  readonly text?: string
  readonly count?: number
}

/** What a stage shows. */
export interface StageInput {
  readonly key: string
  /** The room it has, in points: the eye stands in its middle, and follows the pointer all over it. */
  readonly width: number
  readonly look: Omit<EyeLook, "pointer">
  readonly badge?: Badge
  /** Its accessible name; with `onPress`, the eye is a button. */
  readonly label: string
  readonly onPress?: () => void
}

/** One eye on screen. */
export interface Stage {
  render(input: StageInput): UiNode
  blinkTwice(): void
}

/** An eye that moves while it is rendered. */
export function createStage(ticker: Ticker): Stage {
  const eye = createEye()
  let pointer: EyeLook["pointer"]

  return {
    blinkTwice: () => eye.blinkTwice(Date.now()),
    render({ key, width, look, badge, label, onPress }) {
      ticker.keep()
      const size = { w: width, h: drawingHeight(look.size) }
      const button = onPress ? ({ role: "button", focusable: true, onPress } as const) : {}

      return ui.box({ key, ...size }, [
        ui.canvas({
          key: "canvas",
          ...size,
          label,
          ...button,
          shapes: eye.frame(Date.now(), { ...look, pointer }, width),
          onPointerMove: ({ x, y }) => {
            if (x !== undefined && y !== undefined) pointer = toPointer(x, y, look.size, width)
          },
          // A canvas that follows the pointer never gets the mouse's presses: `onPress` is for the keyboard and screen readers.
          onPointerUp: (event) => {
            if (event.button === "left" && event.inside) onPress?.()
          },
          onHover: ({ entered }) => {
            if (!entered) pointer = undefined
          },
        }),
        badge && badgeNode(badge, look, width),
      ])
    },
  }
}

/** A still picture of an eye, from its operations: see `stillShapes`. */
export function stillEye({ key, width, look, badge, label }: StageInput, shapes: CanvasOp[]): UiNode {
  return ui.box({ key, w: width, h: drawingHeight(look.size), label }, [
    ui.canvas({ w: width, h: drawingHeight(look.size), shapes }),
    badge && badgeNode(badge, look, width),
  ])
}

/** The badge, at the top right of the eye. */
function badgeNode(badge: Badge, { size, colors, reduced }: Omit<EyeLook, "pointer">, width: number): UiNode {
  const contour = ui.hex(colors.contour)
  const background = ui.hex(colors.background)

  return ui.row(
    {
      key: "badge",
      pin: { top: Math.max(0, eyeCenterY(size) - size * 0.62), right: Math.max(0, width / 2 - size * 0.66) },
      maxW: Math.round(size * 0.7),
      px: 8,
      py: 4,
      gap: 6,
      align: "center",
      radius: 4,
      border: contour,
      borderWidth: 1.5,
      fill: background,
      enter: reduced ? "none" : "fade scale",
    },
    [
      ui.icon(badge.icon, { size: 14, color: contour }),
      badge.text && ui.text(badge.text, { size: 11, weight: "semibold", mono: true, color: contour, truncate: true }),
      badge.count &&
        badge.count > 1 &&
        ui.box({ px: 4, py: 1, radius: 3, fill: contour }, [
          ui.text(`×${badge.count}`, { size: 11, weight: "semibold", mono: true, color: background, noWrap: true }),
        ]),
    ],
  )
}
