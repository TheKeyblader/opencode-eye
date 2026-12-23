/** The dialog that picks the icon of an MCP server, in a grid the user can filter. */
import ui from "@opencode/ui"
import type { Env } from "./env"
import { ICON_NAMES } from "./icon-names"

const DIALOG = "icon"

/** Adds the dialog. */
export function createIconPicker(ctx: WindowContext, env: Env) {
  const { Dialog, I18n } = env.services
  const filter = ctx.CreateEditor("")
  const matching = () => {
    const words = filter.Text().toLowerCase().split(/\s+/).filter(Boolean)

    return ICON_NAMES.filter((name) => words.every((word) => name.includes(word)))
  }
  const pick = (server: string, icon: string) => {
    env.mcp.Set({ icons: { ...env.mcp.Get().icons, [server]: icon } })
    Dialog.Close()
  }

  ctx.AddDialog<{ server: string }>({
    id: DIALOG,
    size: "tall",
    render: (view, { data }) => {
      const server = data?.server ?? ""
      const current = env.mcp.Get().icons[server]

      return ui.col({ w: "full", pad: 16, gap: 12, shrink: true, minH: 0 }, [
        ui.dialogHeader({ title: env.t("settings.mcp.pick", { server }) }),
        ui.field({
          key: "filter",
          w: "full",
          editor: filter,
          icon: "magnifying-glass",
          label: env.t("picker.filter"),
          placeholder: env.t("picker.placeholder"),
          onSubmit: () => {
            const [first] = matching()

            if (first) pick(server, first)
          },
        }),
        view.Memo("grid", [server, current, filter.Text(), I18n.Locale().id].join("|"), () => {
          const names = matching()

          return ui.row({ gap: 4, wrap: true, scrollY: true, shrink: true, minH: 0 }, [
            ...names.map((name) =>
              ui.iconButton({
                key: name,
                icon: name,
                label: name,
                help: name,
                pressed: name === current,
                onPress: () => pick(server, name),
              }),
            ),
            !names.length && ui.text(env.t("picker.none"), { size: 12, color: "text-weak" }),
          ])
        }),
      ])
    },
  })

  return {
    /** Asks for the icon of a server; the pick goes to the saved icons. */
    open(server: string) {
      filter.SetText("")
      Dialog.Open(DIALOG, { server })
    },
  }
}
