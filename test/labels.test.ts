import { describe, expect, test } from "bun:test"
import { announced, formatClock, formatDuration, statusDot, viewLabel } from "../gui/labels"
import fr from "../gui/locales/fr.json"
import { STATES, type EyeView } from "../gui/machine"

const t = (key: string) => fr[key as keyof typeof fr] ?? key
const view = (fields: Partial<EyeView>): EyeView => ({
  state: "idle",
  tool: null,
  count: 0,
  mods: { impatient: false, bored: false, tired: false },
  since: 0,
  history: [],
  ...fields,
})
const grep = { callId: "c1", name: "grep", kind: "read" as const, since: 0 }

describe("viewLabel", () => {
  test("the spec's labels", () => {
    expect(viewLabel(t, view({}))).toBe("Au repos")
    expect(viewLabel(t, view({ state: "read", tool: grep }))).toBe("Lit · grep")
    expect(viewLabel(t, view({ state: "error-spiral" }))).toBe("Quelque chose a échoué")
    expect(viewLabel(t, view({ state: "surprised" }))).toBe("Te revoilà")
  })

  test("the modifiers change it", () => {
    const mods = { impatient: true, bored: true, tired: false }

    expect(viewLabel(t, view({ mods }))).toBe("S'ennuie")
    expect(viewLabel(t, view({ state: "read", tool: grep, mods }))).toBe("Lit · grep · ça traîne")
  })

  test("every state has a label", () => {
    for (const state of STATES) expect(viewLabel(t, view({ state }))).not.toContain("state.")
  })
})

describe("announced", () => {
  test("only attention, the errors and the end of a run", () => {
    expect(STATES.filter(announced)).toEqual(["attention", "error-flash", "error", "error-spiral", "happy", "vexed"])
  })
})

describe("statusDot", () => {
  test("blinks while waiting, is red on an error, lit at work", () => {
    expect(statusDot("attention")).toBe("att")
    expect(statusDot("error")).toBe("err")
    expect(statusDot("read")).toBe("on")
    expect(statusDot("idle")).toBe("")
  })
})

describe("formatClock", () => {
  test("the time of day at an offset from UTC, across midnight", () => {
    const at = Date.UTC(2026, 0, 1, 23, 5, 9)

    expect(formatClock(at, 0)).toBe("23:05:09")
    expect(formatClock(at, 3600)).toBe("00:05:09")
    expect(formatClock(at, -19_800)).toBe("17:35:09")
  })
})

describe("formatDuration", () => {
  test("short durations", () => {
    expect(formatDuration(400)).toBe("< 1 s")
    expect(formatDuration(42_000)).toBe("42 s")
    expect(formatDuration(185_000)).toBe("3 min 05 s")
    expect(formatDuration(3_720_000)).toBe("1 h 02 min")
  })
})
