/** The eye's settings page: a preview, the drawing, the MCP servers' icons and every state. */
import ui from "@opencode/ui"
import { stillShapes } from "./draw"
import { colorsOf, settingsOf, updateSettings, type Env } from "./env"
import { GALLERY, modsOf, NO_MODS, stillOf, type GalleryItem } from "./gallery"
import { isIconName, toolIcon } from "./icons"
import { stateLabel } from "./labels"
import { logSwitch } from "./log-view"
import { COLORS, eyeSize, isHex, SIZE, STROKES, type Colors, type Stroke } from "./palette"
import { createStage, stillEye, type StageInput } from "./stage"

/** The search entries of the settings page: each one is the id of a row. */
export const ENTRIES = ["size", "look", "colors", "motion", "states", "mcp", "debug"] as const

// The preview at the automatic size, as in a panel of this width.
const PREVIEW_ROOM = 280
// Above the size where the scene hides: the props are the point of the gallery.
const GALLERY_SIZE = 128
const CARD = 184
const CARD_ROOM = CARD - 16
// The host stops a render that takes too long: draw the gallery a few pictures at a time.
const STILLS_PER_RENDER = 2

/** The settings page of one window. `pickIcon` asks for the icon of an MCP server. */
export function createSettings(ctx: WindowContext, env: Env, pickIcon: (server: string) => void) {
  const { I18n, Server, Sessions } = env.services
  const preview = createStage(env.ticker)
  // The gallery's cards are still pictures, but the one under the pointer moves.
  let hovered: { readonly key: string; readonly stage: ReturnType<typeof createStage> } | undefined

  // The gallery's pictures, each with what it was drawn for.
  const stills = new Map<string, { readonly version: string; readonly shapes: CanvasOp[] }>()
  let budget = 0

  const editors: Readonly<Record<keyof Colors, Editor>> = {
    contour: ctx.CreateEditor(settingsOf(env).contour),
    error: ctx.CreateEditor(settingsOf(env).error),
  }

  for (const key of COLORS)
    editors[key].Changed.Connect((text) => {
      const color = text.trim().toLowerCase()

      // What is being typed is not a color yet: keep the last one.
      if (color === "" || isHex(color)) updateSettings(env, { [key]: color })
    })

  const size = () => {
    const auto = settingsOf(env).size === SIZE.auto

    return ui.settingsRow(
      { id: "size", title: env.t("settings.size"), description: env.t("settings.size.auto") },
      ui.row({ gap: 12, align: "center" }, [
        !auto &&
          ui.slider({
            key: "size-slider",
            w: 160,
            label: env.t("settings.size"),
            min: SIZE.min,
            max: SIZE.max,
            step: SIZE.step,
            value: settingsOf(env).size,
            showValue: true,
            onChange: ({ numberValue }) => {
              if (numberValue !== undefined) updateSettings(env, { size: eyeSize(numberValue, PREVIEW_ROOM) })
            },
          }),
        ui.switch({
          key: "size-auto",
          label: env.t("settings.size.auto"),
          checked: auto,
          onChange: ({ checked }) =>
            updateSettings(env, { size: checked ? SIZE.auto : eyeSize(SIZE.auto, PREVIEW_ROOM) }),
        }),
      ]),
    )
  }

  const look = () => [
    ui.settingsRow(
      { id: "look", title: env.t("settings.brow") },
      ui.switch({
        key: "brow",
        label: env.t("settings.brow"),
        checked: settingsOf(env).brow,
        onChange: ({ checked }) => updateSettings(env, { brow: !!checked }),
      }),
    ),
    ui.settingsRow(
      { id: "stroke", title: env.t("settings.stroke") },
      ui.segmented({
        key: "stroke",
        label: env.t("settings.stroke"),
        showLabels: true,
        value: settingsOf(env).stroke,
        items: STROKES.map((id) => ({ id, label: env.t(`settings.stroke.${id}`) })),
        onChange: ({ value }) => updateSettings(env, { stroke: value as Stroke }),
      }),
    ),
  ]

  const colors = () => {
    const shown = colorsOf(env)

    return COLORS.map((key) => {
      const editor = editors[key]
      const text = editor.Text().trim()

      return ui.settingsRow(
        // Search reveals the first of them.
        {
          id: key === "contour" ? "colors" : key,
          title: env.t(`settings.color.${key}`),
          description: env.t("settings.colors.hint"),
        },
        ui.row({ gap: 8, align: "center" }, [
          settingsOf(env)[key] !== "" &&
            ui.iconButton({
              key: `${key}-reset`,
              icon: "reset",
              label: env.t("settings.color.reset"),
              help: env.t("settings.color.reset"),
              onPress: () => editor.SetText(""),
            }),
          ui.box({ w: 20, h: 20, radius: 4, fill: ui.hex(shown[key]), border: "border-base" }),
          ui.field({
            key: `${key}-field`,
            w: 110,
            editor,
            mono: true,
            label: env.t(`settings.color.${key}`),
            placeholder: shown[key].slice(0, 7),
            invalid: text !== "" && !isHex(text),
          }),
        ]),
      )
    })
  }

  /** The MCP servers of the routed session's folder (else the default one), and those that already have an icon. */
  const mcp = () => {
    const directory = Sessions.Routed()?.directory
    const query = directory ? `?location%5Bdirectory%5D=${Server.EncodeUri(directory)}` : ""
    const answer = Server.Resource<{ data?: unknown }>(`/api/mcp${query}`, "1", { server: "local" })
    const listed: any[] = Array.isArray(answer.json?.data) ? answer.json.data : []
    const { icons } = env.mcp.Get()
    const names = [...new Set([...listed.map((server) => String(server.name)), ...Object.keys(icons)])].sort()

    if (!names.length)
      return [ui.settingsRow({ id: "mcp", title: env.t("settings.mcp.none"), description: answer.error })]
    return names.map((name, index) => {
      const icon = icons[name]
      const chosen = icon !== undefined && isIconName(icon) ? icon : undefined

      return ui.settingsRow(
        {
          id: index ? `mcp-${name}` : "mcp",
          key: `mcp-${name}`,
          title: name,
          description: index ? undefined : env.t("settings.mcp.hint"),
        },
        ui.row({ gap: 8, align: "center" }, [
          chosen &&
            ui.iconButton({
              key: "reset",
              icon: "reset",
              label: env.t("settings.mcp.reset"),
              help: env.t("settings.mcp.reset"),
              onPress: () => {
                const { [name]: _, ...rest } = env.mcp.Get().icons

                env.mcp.Set({ icons: rest })
              },
            }),
          ui.iconButton({
            key: "pick",
            icon: chosen ?? "mcp",
            variant: "neutral",
            label: env.t("settings.mcp.pick", { server: name }),
            help: env.t("settings.mcp.pick", { server: name }),
            onPress: () => pickIcon(name),
          }),
        ]),
      )
    })
  }

  const card = (view: View, item: GalleryItem, reduced: boolean): UiNode | null => {
    const moving = hovered?.key === item.key ? hovered.stage : undefined
    const settings = settingsOf(env)
    const drawn = colorsOf(env)
    const icons = env.mcp.Get().icons
    const title = item.mod ? env.t(`mod.${item.mod}`) : stateLabel(env.t, item.state)
    const input: StageInput = {
      key: "eye",
      width: CARD_ROOM,
      look: {
        state: item.state,
        tool: !!item.tool,
        mods: modsOf(item),
        size: GALLERY_SIZE,
        brow: settings.brow,
        stroke: settings.stroke,
        colors: drawn,
        reduced,
      },
      badge: item.tool ? { icon: toolIcon(item.tool, icons) } : undefined,
      label: title,
    }
    const node = (eye: UiNode) =>
      ui.col(
        {
          key: `state-${item.key}`,
          w: CARD,
          pad: 8,
          gap: 4,
          align: "center",
          radius: 8,
          fill: "surface-1",
          onHover: ({ entered }) => {
            if (entered) hovered = { key: item.key, stage: createStage(env.ticker) }
            else if (hovered?.key === item.key) hovered = undefined
            env.changed.Fire()
          },
        },
        [
          eye,
          ui.text(title, { size: 12, weight: "semibold", color: "text-strong" }),
          ui.text(item.mod ? `${item.state} + ${item.mod}` : item.state, {
            size: 11,
            mono: true,
            color: "text-weaker",
          }),
          ui.text(env.t(`states.${item.key}`), { size: 12, color: "text-weak", wrap: true, textAlign: "center" }),
        ],
      )

    if (moving) return node(moving.render(input))
    const version = [
      I18n.Locale().id,
      settings.brow,
      settings.stroke,
      reduced,
      Object.values(drawn).join(),
      input.badge?.icon,
    ].join("|")

    let still = stills.get(item.key)

    // The preview keeps the page rendering, so the next pictures come with the next frames.
    if (still?.version !== version && budget > 0) {
      budget--
      still = { version, shapes: stillShapes(input.look, stillOf(item), CARD_ROOM) }
      stills.set(item.key, still)
    }
    const shapes = still?.shapes ?? []

    return view.Memo(`state-${item.key}`, `${still?.version}|${title}`, () => node(stillEye(input, shapes)))
  }

  return {
    render(view: View): UiNode {
      env.changed.Version()
      budget = STILLS_PER_RENDER
      const settings = settingsOf(env)
      const reduced = settings.reduced || view.reducedMotion

      return ui.col({ w: "full", gap: 24 }, [
        ui.row({ key: "preview", justify: "center" }, [
          preview.render({
            key: "preview",
            width: PREVIEW_ROOM + 120,
            look: {
              state: "idle",
              tool: false,
              mods: NO_MODS,
              size: eyeSize(settings.size, PREVIEW_ROOM),
              brow: settings.brow,
              stroke: settings.stroke,
              colors: colorsOf(env),
              reduced,
            },
            label: env.t("settings.preview"),
          }),
        ]),
        ui.settingsList({ key: "drawing", title: env.t("settings.look") }, [
          size(),
          ...look(),
          ...colors(),
          ui.settingsRow(
            { id: "motion", title: env.t("settings.reduced"), description: env.t("settings.reduced.description") },
            ui.switch({
              key: "reduced",
              label: env.t("settings.reduced"),
              checked: settings.reduced,
              onChange: ({ checked }) => updateSettings(env, { reduced: !!checked }),
            }),
          ),
        ]),
        ui.settingsList({ key: "servers", title: env.t("settings.mcp") }, mcp()),
        ui.settingsList({ key: "log", title: env.t("debug.title") }, [
          ui.settingsRow(
            { id: "debug", title: env.t("debug.switch"), description: env.t("debug.description") },
            logSwitch(env),
          ),
        ]),
        ui.settingsList({ key: "states", title: env.t("settings.states") }, [
          ui.settingsRow({ id: "states", title: env.t("settings.states.hint") }),
        ]),
        ui.row(
          { key: "gallery", gap: 12, wrap: true, align: "stretch", justify: "center" },
          GALLERY.map((item) => card(view, item, reduced)),
        ),
      ])
    },
    /** Shows the colors another window saved. */
    sync() {
      for (const key of COLORS) {
        const saved = settingsOf(env)[key]
        const text = editors[key].Text().trim().toLowerCase()

        if (text !== saved && (text === "" || isHex(text))) editors[key].SetText(saved)
      }
    },
  }
}
