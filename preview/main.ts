/**
 * The eye outside the app: `bun run preview`. Query: `?state=read` (one state), `?mode=light`, `?size=120`,
 * `?stroke=bold`, `?nobrow`, `?reduced`, `?still` (still pictures, for screenshots) and `?bare` (no controls).
 */
import { createEye, drawingHeight, stillShapes, toPointer, type EyeLook } from "../gui/draw"
import { GALLERY, modsOf, stillOf, type GalleryItem } from "../gui/gallery"
import { inkColors, type Stroke } from "../gui/palette"
import { toSvg } from "./svg"

// The mock-up's colors, for the tokens of the app's theme the eye uses.
const THEMES: Readonly<Record<"dark" | "light", Readonly<Record<string, string>>>> = {
  dark: { accent: "#8fb3ff", "icon-base": "#8d929d", "bg-base": "#16181d", text: "#d5d8de" },
  light: { accent: "#2f55c8", "icon-base": "#5d616a", "bg-base": "#fbfbfa", text: "#26282d" },
}

const params = new URLSearchParams(location.search)
const mode = params.get("mode") === "light" ? "light" : "dark"
const theme = THEMES[mode]
const size = Number(params.get("size") ?? 143)
const width = Math.round(size * 1.36)
const height = drawingHeight(size)
const shown = params.has("state") ? GALLERY.filter((item) => item.key === params.get("state")) : GALLERY

const lookOf = (item: GalleryItem): EyeLook => ({
  state: item.state,
  tool: !!item.tool,
  mods: modsOf(item),
  size,
  brow: !params.has("nobrow"),
  stroke: (params.get("stroke") ?? "normal") as Stroke,
  colors: inkColors({ contour: "", error: "" }, mode === "dark", (token) => theme[token]!),
  reduced: params.has("reduced"),
})

document.body.style.background = theme["bg-base"]!
document.body.style.color = theme.text!

const nav = document.querySelector("nav")!

if (params.has("bare")) nav.remove()
else {
  const link = (text: string, change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params)
    const node = document.createElement("a")

    change(next)
    node.href = `?${next}`
    node.textContent = text
    node.style.color = "inherit"
    nav.append(node)
  }

  link("all", (next) => next.delete("state"))
  for (const item of GALLERY) link(item.key, (next) => next.set("state", item.key))
  link(mode === "dark" ? "light mode" : "dark mode", (next) => next.set("mode", mode === "dark" ? "light" : "dark"))
}

for (const item of shown) {
  const figure = document.createElement("figure")
  const picture = document.createElement("div")
  const caption = document.createElement("figcaption")

  caption.textContent = item.key
  figure.append(picture, caption)
  document.querySelector("main")!.append(figure)

  if (params.has("still")) {
    picture.innerHTML = toSvg(stillShapes(lookOf(item), stillOf(item), width), width, height)
    continue
  }
  const eye = createEye()
  let pointer: EyeLook["pointer"]

  picture.addEventListener("pointermove", (event) => {
    const box = picture.getBoundingClientRect()

    pointer = toPointer(event.clientX - box.left, event.clientY - box.top, size, width)
  })
  picture.addEventListener("pointerleave", () => {
    pointer = undefined
  })
  picture.addEventListener("click", () => eye.blinkTwice(performance.now()))
  const frame = (now: number) => {
    picture.innerHTML = toSvg(eye.frame(now, { ...lookOf(item), pointer }, width), width, height)
    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}
