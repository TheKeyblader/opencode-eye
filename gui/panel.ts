/** The eye's panel tab: the eye, its status, its details card and the debug log. */
import ui from "@opencode/ui"
import { detailsCard } from "./card"
import { colorsOf, settingsOf, type Env } from "./env"
import { toolIcon } from "./icons"
import { statusDot, viewLabel } from "./labels"
import { createLogView } from "./log-view"
import type { EyeState } from "./machine"
import { eyeSize } from "./palette"
import { createStage } from "./stage"

const PAD = 16
// The click blinks twice, then the card opens.
const OPEN_MS = 380
const EYE = "eye"

/** The panel of one window. It follows the session it is rendered for. */
export function createPanel(env: Env) {
  const stage = createStage(env.ticker)
  const log = createLogView(env)
  let sessionId: string | undefined
  let open = false
  let opening: number | undefined

  const setOpen = (value: boolean) => {
    clearTimeout(opening)
    open = value
    env.changed.Fire()
  }
  const toggle = (reduced: boolean) => {
    if (open) return setOpen(false)
    stage.blinkTwice()
    clearTimeout(opening)
    opening = setTimeout(() => setOpen(true), reduced ? 0 : OPEN_MS)
  }

  return {
    /** The session the panel showed last. */
    session: () => sessionId,
    render(view: View, props: PanelProps): UiNode {
      // Read so that a fired signal renders again.
      env.changed.Version()
      // The card belongs to the session it opened on.
      if (sessionId !== props.sessionId) {
        sessionId = props.sessionId
        open = false
        clearTimeout(opening)
      }
      const now = Date.now()
      const settings = settingsOf(env)
      const reduced = settings.reduced || view.reducedMotion
      const seen = env.eyes.view(props.sessionId, now)
      const width = Math.max(0, props.width - 2 * PAD)
      const colors = colorsOf(env)
      const label = viewLabel(env.t, seen)
      // On the frame around the eye and the card: a click leaves the focus on the eye.
      const escape = open ? { keys: ["Escape"], onKey: () => setOpen(false) } : {}

      return ui.col({ w: "full", h: "full", pad: PAD, gap: 12, scrollY: true }, [
        ui.frame({ key: "body", grow: 1, align: "center", justify: "center", gap: 12, enter: "none", ...escape }, [
          stage.render({
            key: EYE,
            width,
            look: {
              state: seen.state,
              tool: !!seen.tool,
              mods: seen.mods,
              size: eyeSize(settings.size, width),
              brow: settings.brow,
              stroke: settings.stroke,
              colors,
              reduced,
            },
            badge: seen.tool
              ? {
                  icon: toolIcon(seen.tool.name, env.mcp.Get().icons),
                  text: seen.tool.name || env.t(`state.${seen.state}`),
                  count: seen.count,
                }
              : undefined,
            label: `${env.t("eye.label")} (${label})`,
            onPress: () => toggle(reduced),
          }),
          ui.row({ key: "status", gap: 8, align: "center", maxW: width }, [
            dot(seen.state, colors.contour, colors.error, reduced),
            ui.text(label, { size: 12, mono: true, color: "text-weak", wrap: true, shrink: true }),
          ]),
          open && detailsCard(env, seen, now, EYE, () => setOpen(false)),
        ]),
        log.render(view, props.sessionId),
      ])
    },
  }
}

/** The status dot: lit at work, in the error's color on an error, blinking while waiting for the user. */
function dot(state: EyeState, contour: string, error: string, reduced: boolean): UiNode {
  const kind = statusDot(state)

  return ui.box({
    key: `dot-${kind}`,
    w: 7,
    h: 7,
    radius: 2,
    fill: kind === "err" ? ui.hex(error) : kind ? ui.hex(contour) : "icon-base",
    loop: kind === "att" && !reduced ? "blink:1:0.2" : undefined,
  })
}
