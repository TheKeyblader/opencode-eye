import { STATES, type EyeState, type Mods } from "./machine"

/** One state of the eye, as the settings gallery and the preview show it. */
export interface GalleryItem {
  /** Its copy is `states.<key>`. */
  readonly key: string
  readonly state: EyeState
  /** A tool name for the badge, for the tool states. */
  readonly tool?: string
  /** A modifier the item shows, on top of its state. */
  readonly mod?: keyof Mods
}

// A tool of each kind, for the badge.
const TOOLS: Partial<Record<EyeState, string>> = {
  read: "grep",
  write: "patch",
  shell: "shell",
  generic: "tracker.get_issue",
  delegate: "subagent",
  web: "webfetch",
  plan: "todowrite",
}

/** Every modifier off. */
export const NO_MODS: Mods = { impatient: false, bored: false, tired: false }

/** The 18 states, then the 3 modifiers. */
export const GALLERY: readonly GalleryItem[] = [
  ...STATES.map((state) => ({ key: state, state, tool: TOOLS[state] })),
  { key: "impatient", state: "shell", tool: "shell", mod: "impatient" },
  { key: "bored", state: "idle", mod: "bored" },
  { key: "tired", state: "think", mod: "tired" },
]

/** The modifiers a gallery item shows: its own only. */
export const modsOf = (item: GalleryItem): Mods => (item.mod ? { ...NO_MODS, [item.mod]: true } : NO_MODS)

/**
 * When to freeze each state for a still picture, in ms since it started: once its props are in and tell the
 * most, and before the first blink.
 */
const STILLS: Partial<Record<EyeState, number>> = { happy: 450, sleep: 3400, plan: 2300, write: 3500 }

/** The time of an item's still picture, in ms since the state started. */
export const stillOf = (item: GalleryItem): number => STILLS[item.state] ?? 1400
