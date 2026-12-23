/** The details card the eye opens. Informative only: × closes it, and the focus goes back to the eye. */
import ui from "@opencode/ui"
import type { Env } from "./env"
import { formatClock, formatDuration, transitionLabel } from "./labels"
import type { EyeView } from "./machine"

/** The tool in flight, how long the state has lasted, the latest transitions. `focusReturn` is the eye's key. */
export function detailsCard(env: Env, view: EyeView, now: number, focusReturn: string, close: () => void): UiNode {
  const { System } = env.services
  const row = (name: string, value: string) =>
    ui.row({ gap: 12 }, [
      ui.text(name, { size: 12, color: "text-weak", w: 56 }),
      ui.text(value, { size: 12, color: "text-base", grow: 1, shrink: true, wrap: true }),
    ])
  const tool = view.tool
    ? [view.tool.name || "…", view.count > 1 && env.t("card.tools", { count: view.count })].filter(Boolean).join(" · ")
    : env.t("card.tool.none")

  return ui.frame(
    {
      key: "card",
      w: "full",
      maxW: 300,
      px: 14,
      py: 12,
      gap: 10,
      radius: 8,
      fill: "surface-1",
      border: "border-weak",
      role: "group",
      label: env.t("card.title"),
      enter: "fade scale",
      focusReturn,
    },
    [
      ui.row({ align: "center", gap: 8 }, [
        ui.text(env.t("card.title"), { size: 13, weight: "semibold", color: "text-strong", grow: 1 }),
        ui.iconButton({ key: "close", icon: "close-small", size: "small", label: env.t("card.close"), onPress: close }),
      ]),
      ui.col({ gap: 4 }, [row(env.t("card.tool"), tool), row(env.t("card.since"), formatDuration(now - view.since))]),
      ui.text(env.t("card.history"), { size: 11, weight: "semibold", color: "text-weak" }),
      ui.col(
        { gap: 6 },
        view.history.length
          ? view.history.map((item, index) =>
              ui.row({ key: `${item.at}-${index}`, gap: 8 }, [
                ui.text(formatClock(item.at, System.UtcOffset(item.at)), {
                  size: 12,
                  color: "text-weak",
                  tabular: true,
                }),
                ui.col({ grow: 1, shrink: true }, [
                  ui.text(
                    transitionLabel((key) => env.t(key), item),
                    { size: 12 },
                  ),
                  ui.text(item.event, { size: 11, mono: true, color: "text-weaker" }),
                ]),
              ]),
            )
          : [ui.text(env.t("card.history.empty"), { size: 12, color: "text-weak" })],
      ),
    ],
  )
}
