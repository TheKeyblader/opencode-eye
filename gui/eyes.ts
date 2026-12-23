/**
 * Every session's eye: one state machine per session, fed by the events of the app's own server. They run whether a
 * panel shows them or not, so an eye opened mid-run already knows what is going on.
 */
import { adapt, contextTokens, EVENTS, sessionOf, stepUsage } from "./adapt"
import { announced, viewLabel } from "./labels"
import { EyeStateMachine, type EyeEvent, type EyeView } from "./machine"
import { seed } from "./seed"

/** Every session's eye, as the panel reads it. */
export interface Eyes {
  /** What the eye of a session shows at `now`. Safe in a render. */
  view(sessionId: string, now: number): EyeView
  /** Fills in the eye of a session it has seen no event of yet, from what the server holds. Not in a render. */
  ensure(sessionId: string): void
}

/** The key of the app's own server. */
const LOCAL = { server: "local" }
// Enough to find the tools in flight and a compaction: only the latest messages can hold them.
const SEED_MESSAGES = 20

/** Listens to the server and keeps the eyes. `shown` says whether a session's eye is on screen. */
export function createEyes(ctx: WindowContext, shown: (sessionId: string) => boolean): Eyes {
  const { App, I18n, Models, Server, Sessions } = ctx.services
  const machines = new Map<string, EyeStateMachine>()
  // The eye still works without what failed, but the failure must show in the console.
  const warn = (what: string, error: unknown) => console.warn(`[${ctx.id}] ${what}`, error)

  const machine = (sessionId: string) => {
    let found = machines.get(sessionId)

    if (!found) machines.set(sessionId, (found = new EyeStateMachine()))
    return found
  }

  const dispatch = (sessionId: string, events: readonly EyeEvent[]) => {
    const now = Date.now()
    const eye = machine(sessionId)
    const before = eye.tick(now).state

    for (const event of events) eye.dispatch(event, now)
    const view = eye.tick(now)

    // A screen reader hears attention, the errors and the end of a run, not every tool.
    if (view.state !== before && announced(view.state) && shown(sessionId))
      App.Announce(viewLabel((key, args) => I18n.T(key, args), view))
  }

  // How full the context is, over its model's window: the `tired` modifier.
  const usage = (sessionId: string, tokens: number | undefined) => {
    const session = Sessions.Get(sessionId, LOCAL.server)
    const provider = session?.usageProviderId ?? session?.providerId
    const model = session?.usageModelId ?? session?.modelId

    if (!tokens || !provider || !model) return
    const limit = Models.Get(provider, model).contextLimit

    if (limit) dispatch(sessionId, [{ type: "context.usage", ratio: tokens / limit }])
  }

  for (const prefix of EVENTS)
    Server.OnEvent(prefix, LOCAL).Connect((event) => {
      const sessionId = sessionOf(event)

      if (!sessionId) return
      if (event.type === "session.deleted") {
        machines.delete(sessionId)
        return
      }
      const events = adapt(event)

      if (events.length) dispatch(sessionId, events)
      const step = stepUsage(event)

      if (step) usage(sessionId, step.tokens)
    })

  // Back after a while away: the eyes are surprised.
  let hiddenAt: number | undefined

  App.VisibilityChanged.Connect((visible) => {
    if (!visible) {
      hiddenAt = Date.now()
      return
    }
    if (hiddenAt === undefined) return
    const awayMs = Date.now() - hiddenAt

    hiddenAt = undefined
    for (const sessionId of machines.keys()) dispatch(sessionId, [{ type: "window.visible", awayMs }])
  })

  // Once per session and connection to the server; then the events take over.
  const seeded = new Set<string>()

  Server.Connected.Connect((up) => {
    if (up) seeded.clear()
  })

  const list = async (path: string): Promise<any[] | undefined> => {
    const response = await Server.RequestAsync<{ data?: unknown }>("GET", path, undefined, LOCAL)

    if (response.ok && Array.isArray(response.json?.data)) return response.json.data
    warn(`could not read ${path}`, response.error ?? response.status)
    return undefined
  }

  const load = async (sessionId: string, running: boolean) => {
    const path = `/api/session/${Server.EncodeUri(sessionId)}`
    const [messages, permissions, forms] = await Promise.all([
      running ? list(`${path}/message?limit=${SEED_MESSAGES}&order=desc`) : [],
      list(`${path}/permission`),
      list(`${path}/form`),
    ])

    machine(sessionId).seed(
      seed(sessionId, { status: running ? "running" : "idle", messages: messages?.reverse(), permissions, forms }),
    )
  }

  return {
    view: (sessionId, now) => machine(sessionId).tick(now),
    ensure(sessionId) {
      if (seeded.has(sessionId)) return
      const session = Sessions.Get(sessionId, LOCAL.server)

      // Not known yet, or on another server: the eye rests until its events come.
      if (!session || !Server.IsLive()) return
      seeded.add(sessionId)
      const running = session.busy

      machine(sessionId).seed(seed(sessionId, { status: running ? "running" : "idle" }))
      const used = session.usage

      if (used) usage(sessionId, contextTokens({ ...used, cache: { read: used.cacheRead, write: used.cacheWrite } }))
      task.spawn(() => load(sessionId, running).catch((error) => warn(`could not read session ${sessionId}`, error)))
    },
  }
}
