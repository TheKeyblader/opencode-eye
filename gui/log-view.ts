/** The debug log under the eye: a switch, then the latest server events. */
import ui from "@opencode/ui"
import type { Env } from "./env"

const SHOWN = 100

/** The switch that turns the log on, for the panel and the settings page. */
export function logSwitch(env: Env): UiNode {
  return ui.switch({
    key: "debug-switch",
    checked: env.debug.Get().enabled,
    label: env.t("debug.switch"),
    onChange: ({ checked }) => env.debug.Set({ enabled: !!checked }),
  })
}

/** The debug log of one panel. It remembers what is unfolded. */
export function createLogView(env: Env) {
  const { App, I18n, System, Toast } = env.services
  const opened = new Set<number>()
  let open = false
  let onlySession = false
  let types = false
  const change = (update: () => void) => () => {
    update()
    env.changed.Fire()
  }

  const copy = (sessionId: string) => {
    System.CopyText(env.log.serialize({ app: App.Version, platform: App.Platform, session: sessionId }))
    Toast.Success(env.t("debug.copied"))
  }

  const entries = (sessionId: string): UiNode[] => {
    const all = env.log.entries
    const list = (onlySession ? all.filter((entry) => entry.session === sessionId) : all).slice(-SHOWN).reverse()

    if (!list.length) return [ui.text(env.t("debug.empty"), { size: 12, color: "text-weak", wrap: true })]
    return list.map((entry) =>
      ui.collapsible(
        {
          key: `event-${entry.seq}`,
          title: `#${entry.seq} ${entry.name}`,
          open: opened.has(entry.seq),
          size: "small",
          ghost: true,
          opacity: entry.session && entry.session !== sessionId ? 0.5 : 1,
          onToggle: change(() => {
            if (!opened.delete(entry.seq)) opened.add(entry.seq)
          }),
        },
        opened.has(entry.seq)
          ? [ui.code({ content: JSON.stringify(entry.details, null, 2), language: "json", wrap: true, maxLines: 16 })]
          : [],
      ),
    )
  }

  const body = (sessionId: string): UiNode[] => {
    const counts = Object.entries(env.log.counts).sort(([a], [b]) => (a < b ? -1 : 1))

    return [
      ui.row({ key: "bar", gap: 8, align: "center", wrap: true }, [
        ui.switch({
          key: "only-session",
          checked: onlySession,
          label: env.t("debug.session"),
          onChange: change(() => {
            onlySession = !onlySession
          }),
        }),
        ui.text(env.t("debug.session"), { size: 12 }),
        ui.button({
          key: "copy",
          size: "small",
          variant: "ghost",
          icon: "copy",
          text: env.t("debug.copy"),
          onPress: () => copy(sessionId),
        }),
        ui.button({
          key: "clear",
          size: "small",
          variant: "ghost",
          icon: "trash",
          text: env.t("debug.clear"),
          onPress: change(() => {
            env.log.clear()
            opened.clear()
          }),
        }),
      ]),
      counts.length > 0 &&
        ui.collapsible(
          {
            key: "types",
            title: env.t("debug.types"),
            badge: String(counts.length),
            open: types,
            size: "small",
            ghost: true,
            onToggle: change(() => {
              types = !types
            }),
          },
          counts.map(([name, count]) => ui.text(`${name} × ${count}`, { key: name, size: 11, mono: true })),
        ),
      ...entries(sessionId),
    ].filter((node): node is UiNode => !!node)
  }

  return {
    render(view: View, sessionId: string): UiNode | null {
      const enabled = env.debug.Get().enabled
      const version = [
        sessionId,
        I18n.Locale().id,
        enabled,
        open,
        onlySession,
        types,
        [...opened].join(),
        enabled && open && env.log.version,
      ].join("|")

      return view.Memo("log", version, () =>
        ui.collapsible(
          {
            key: "log",
            title: env.t("debug.title"),
            open,
            size: "small",
            ghost: true,
            w: "full",
            onToggle: change(() => {
              open = !open
            }),
          },
          open
            ? [
                ui.col({ gap: 8, w: "full" }, [
                  ui.row({ gap: 8, align: "center" }, [
                    logSwitch(env),
                    ui.col({ grow: 1, shrink: true }, [
                      ui.text(env.t("debug.switch"), { size: 12 }),
                      ui.text(env.t("debug.description"), { size: 11, color: "text-weak", wrap: true }),
                    ]),
                  ]),
                  ...(enabled ? body(sessionId) : []),
                ]),
              ]
            : [],
        ),
      )
    },
  }
}
