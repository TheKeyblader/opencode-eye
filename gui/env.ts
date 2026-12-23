/** What the plugin's views share: the services, the saved values and the redraw signal. */
import type { EventLog } from "./debug"
import type { Eyes } from "./eyes"
import type { McpIcons } from "./icons"
import { DEFAULT_SETTINGS, inkColors, type EyeSettings, type InkColors } from "./palette"
import type { Ticker } from "./stage"

export interface Env {
  readonly services: WindowServices
  readonly eye: StoreValue<EyeSettings>
  /** Icons the user chose, by MCP server name. A store of its own, so it never invalidates the settings. */
  readonly mcp: StoreValue<{ readonly icons: McpIcons }>
  readonly debug: StoreValue<{ readonly enabled: boolean }>
  readonly eyes: Eyes
  readonly log: EventLog
  /** Fire it when what a view draws changes. */
  readonly changed: ScriptSignal<[]>
  readonly ticker: Ticker
  /** The plugin's copy, in the app's language. */
  t(key: string, args?: Record<string, any>): string
}

/** The settings, whatever an older version saved. */
export const settingsOf = (env: Env): EyeSettings => ({ ...DEFAULT_SETTINGS, ...env.eye.Get() })

/** Saves some of the settings. */
export const updateSettings = (env: Env, change: Partial<EyeSettings>) => env.eye.Set({ ...settingsOf(env), ...change })

/** The colors to draw with, from the settings and the app's theme. */
export function colorsOf(env: Env): InkColors {
  const { Theme } = env.services

  return inkColors(settingsOf(env), Theme.IsDark(), (token) => Theme.Resolve(token))
}
