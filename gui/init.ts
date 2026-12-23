/** The plugin's window half: the eyes, and the panel, settings page and commands that show them. */
import plugin from "@opencode/plugin"
import { createEventLog } from "./debug"
import type { Env } from "./env"
import { createEyes } from "./eyes"
import { createIconPicker } from "./icon-picker"
import type { McpIcons } from "./icons"
import { DEFAULT_SETTINGS, type EyeSettings } from "./palette"
import { createPanel } from "./panel"
import { createSettings, ENTRIES } from "./settings"
import { createTicker } from "./stage"

const PANEL = "eye"

export default plugin.defineWindow((ctx) => {
  const { App, I18n, Layout, Server, Store } = ctx.services
  const changed = ctx.CreateSignal<[]>()
  const redraw = () => changed.Fire()
  const log = createEventLog()
  const t = (key: string, args?: Record<string, any>) => I18n.T(key, args)

  const env: Env = {
    services: ctx.services,
    eye: Store.Value<EyeSettings>("eye", DEFAULT_SETTINGS),
    mcp: Store.Value<{ icons: McpIcons }>("mcp", { icons: {} }),
    debug: Store.Value("debug", { enabled: false }),
    eyes: createEyes(ctx, (sessionId) => Layout.PanelState(PANEL, sessionId) === "visible"),
    log,
    changed,
    // Between two frames is when a session the panel just turned to can be read from the server.
    ticker: createTicker(() => {
      const session = panel.session()

      if (session) env.eyes.ensure(session)
      redraw()
    }),
    t,
  }
  const panel = createPanel(env)
  const picker = createIconPicker(ctx, env)
  const settings = createSettings(ctx, env, picker.open)

  env.eye.Changed.Connect(settings.sync)
  // The frames stop while nothing renders: ask for one when the window shows again.
  App.VisibilityChanged.Connect(redraw)
  ctx.FocusChanged.Connect(redraw)

  // Debug: every event of the app's own server, only while the log is on.
  let recording: Connection | undefined
  const record = () => {
    if (!env.debug.Get().enabled) {
      recording?.Disconnect()
      recording = undefined
      return
    }
    recording ??= Server.OnEvent("", { server: "local" }).Connect((event) => {
      const entry = log.record(event.type, { type: event.type, data: event.data })

      if (entry) console.debug(`[${ctx.id}] #${entry.seq} ${event.type}`, event.data)
    })
  }

  record()
  env.debug.Changed.Connect(record)

  // The titles are read once: add everything again in the new language.
  let added: Contribution[] = []
  const add = () => {
    for (const contribution of added) contribution.Withdraw()
    added = [
      ctx.AddPanel({
        id: PANEL,
        title: t("panel.title"),
        description: t("menu.description"),
        icon: "eye",
        mobile: { title: t("panel.title"), order: 50, kind: "menu", icon: "eye" },
        render: panel.render,
      }),
      ctx.AddCommand({
        id: "toggle",
        title: t("command.toggle"),
        group: t("command.group"),
        keywords: "eye oeil œil",
        section: "session",
        bind: "mod+alt+e",
        requiresSession: true,
        run: () => Layout.TogglePanel(PANEL),
      }),
      ctx.AddCommand({
        id: "debug",
        title: t("command.debug"),
        group: t("command.group"),
        keywords: "eye oeil œil debug log events",
        run: () => env.debug.Set({ enabled: !env.debug.Get().enabled }),
      }),
      ctx.AddSettingsPage({
        id: PANEL,
        title: t("settings.title"),
        icon: "eye",
        entries: ENTRIES.map((id) => ({
          id,
          title: t(`settings.entry.${id}`),
          keywords: t("settings.keywords"),
        })),
        render: settings.render,
      }),
    ]
  }

  add()
  I18n.Changed.Connect(add)
})
