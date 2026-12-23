/** The eye's appearance settings: its colors follow the app's theme until the user sets them. */

export type Stroke = "thin" | "normal" | "bold"

/** The line widths a user can pick, thinnest first. */
export const STROKES = ["thin", "normal", "bold"] as const satisfies readonly Stroke[]

/** The line width of each stroke, in viewBox units: the mock-up's is 3.5. */
const STROKE_WIDTH: Readonly<Record<Stroke, number>> = { thin: 2.5, normal: 3.5, bold: 4.5 }

/** A stroke's line width, in viewBox units. */
export const strokeWidth = (stroke: Stroke) => STROKE_WIDTH[stroke]

/** The colors a user can set: `#rrggbb`, or empty to follow the theme. */
export interface Colors {
  /** The outline, the pupil and the props. The theme's `accent` by default. */
  readonly contour: string
  readonly error: string
}

/** The colors a user can set, in the order the settings show them. */
export const COLORS: readonly (keyof Colors)[] = ["contour", "error"]

/** The colors of a drawing, as `#rrggbb` or `#rrggbbaa`: the canvas gets no token, so their opacity can change. */
export interface InkColors extends Colors {
  readonly muted: string
  readonly background: string
}

/** The error color: warmer than the theme's danger, as in the mock-up. */
const ERROR = { dark: "#ff9a6b", light: "#c2410c" } as const

/** The colors to draw with: the user's, else the theme's, which `token` resolves to hex. */
export function inkColors(choice: Colors, dark: boolean, token: (name: SemanticToken) => string): InkColors {
  return {
    contour: isHex(choice.contour) ? choice.contour : token("accent"),
    error: isHex(choice.error) ? choice.error : dark ? ERROR.dark : ERROR.light,
    muted: token("icon-base"),
    background: token("bg-base"),
  }
}

const HEX = /^#[0-9a-f]{6}$/i

/** Whether a value is a `#rrggbb` color, the only form the settings store. */
export const isHex = (value: string) => HEX.test(value)

/** The eye's width, in points. `0` is automatic: `AUTO_RATIO` of the panel's width. */
export const SIZE = { min: 80, max: 300, step: 4, auto: 0 } as const

/** The share of the panel's width the eye takes at the automatic size. */
export const AUTO_RATIO = 0.6

/** Under this width, the scene and the props hide: only the eye stays readable. */
export const COMPACT = 120

/** A width within `SIZE.min` and `SIZE.max`, in whole points; `SIZE.min` for a value that is not a number. */
export function clampSize(size: number): number {
  if (!Number.isFinite(size)) return SIZE.min
  return Math.min(SIZE.max, Math.max(SIZE.min, Math.round(size)))
}

/** The eye's width for a setting and the width of the room it has. */
export function eyeSize(setting: number, room: number): number {
  if (setting !== SIZE.auto) return clampSize(setting)
  return clampSize(room > 0 ? room * AUTO_RATIO : 160)
}

/** What the settings page keeps. `size: 0` is automatic; a color is `#rrggbb`, or empty to follow the theme. */
export interface EyeSettings extends Colors {
  readonly size: number
  readonly brow: boolean
  readonly stroke: Stroke
  readonly reduced: boolean
}

export const DEFAULT_SETTINGS: EyeSettings = {
  size: SIZE.auto,
  brow: true,
  stroke: "normal",
  reduced: false,
  contour: "",
  error: "",
}
