/**
 * What the server already knows about a session, for an eye that joins it mid-run: after the plugin loads or
 * reloads, or a window opens. Pure: it reads plain values, which eyes.ts gets from the server.
 */

/** The parts of the server's answers the seed reads. A list that could not be read is undefined: it counts as empty. */
export interface SeedSource {
  readonly status: "idle" | "running"
  /** Oldest first. */
  readonly messages?: readonly unknown[]
  readonly permissions?: readonly { readonly id: string; readonly action: string }[]
  readonly forms?: readonly { readonly id: string; readonly title: string }[]
}

/** What an eye joining mid-run starts from: a `Snapshot` for the machine. */
export interface Seed {
  readonly sessionID: string
  readonly running: boolean
  readonly compacting: boolean
  readonly tools: readonly { readonly id: string; readonly name: string }[]
  readonly asks: readonly { readonly id: string; readonly kind: "permission" | "question"; readonly label?: string }[]
}

// A tool part streams its input, then runs; `completed` and `error` are done.
const IN_FLIGHT = new Set(["streaming", "running"])

/** What the server's data says about a session: whether it runs, its tools in flight, what waits for the user. */
export function seed(sessionID: string, source: SeedSource): Seed {
  const running = source.status === "running"
  const messages = source.messages ?? []
  const tools: { id: string; name: string }[] = []
  let compacting = false

  // A part left "running" by a run that is over is stale: trust the parts only while the session runs.
  if (running) {
    for (const message of messages) {
      const item = record(message)

      if (item.type === "compaction") compacting = item.status === "running"
      if (item.type !== "assistant" || !Array.isArray(item.content)) continue
      for (const part of item.content) {
        const tool = record(part)

        if (tool.type !== "tool" || typeof tool.id !== "string") continue
        if (IN_FLIGHT.has(String(record(tool.state).status)))
          tools.push({ id: tool.id, name: typeof tool.name === "string" ? tool.name : "" })
      }
    }
  }

  return {
    sessionID,
    running,
    compacting,
    tools,
    asks: [
      ...(source.permissions ?? []).map((item) => ({ id: item.id, kind: "permission" as const, label: item.action })),
      ...(source.forms ?? []).map((item) => ({ id: item.id, kind: "question" as const, label: item.title })),
    ],
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}
