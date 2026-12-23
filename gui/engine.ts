/**
 * The eye's animation engine, ported from `reference/eye-engine.js` (validated in the mock-up; its values were tuned
 * by eye, keep them). Pure: a frame takes the time, what the eye shows and the pointer, and gives the pose to draw
 * (see draw.ts).
 *
 * Differences from the reference: the caller runs the frames, the random source can be injected, and the pointer is
 * known only while it is over the canvas, so the gaze reaches its full range within it.
 */
import type { EyeState, Mods } from "./machine"

/** What the engine reads on every frame. */
export interface EngineInput {
  readonly state: EyeState
  readonly mods: Mods
  readonly reduced: boolean
  /** The pointer, in viewBox units from the eye's center, while it is over the canvas. */
  readonly pointer?: { readonly x: number; readonly y: number }
}

/** The motion of one frame, in viewBox units and degrees. */
export interface Pose {
  /** How long the state has lasted, in ms. */
  readonly elapsed: number
  readonly lookX: number
  readonly lookY: number
  /** 0 open, 1 closed. */
  readonly lid: number
  readonly pupil: number
  readonly browY: number
  readonly browR: number
  /** The scale of the whole eye, and its sideways shake. */
  readonly kick: number
  readonly shake: number
  /** The thought bubble's side: 1 right, -1 left, in between while it flips. */
  readonly side: number
  /** The magnifier, and the line of the sheet it reads. */
  readonly lens: { readonly x: number; readonly y: number; readonly line: number }
  /** The pencil, and what is left to write of each line (1 to 0). */
  readonly pen: { readonly x: number; readonly y: number; readonly r: number; readonly left: readonly number[] }
  /** How much of each check is drawn (0 to 1). */
  readonly checks: readonly number[]
  readonly puzzle: { readonly x: number; readonly y: number }
  readonly mini: { readonly x: number; readonly y: number; readonly lookX: number; readonly lookY: number }
}

/** One eye's motion: see `createEyeEngine`. */
export interface Engine {
  /** The pose at `now` (ms). Call it on every frame, with a time that only grows. */
  step(now: number, input: EngineInput): Pose
  /** A double blink, for a click on the eye. */
  blinkTwice(now: number): void
}

/** The error spiral's path: center (100, 100), r = 2 + 1.75θ, θ from 0 to 7π. */
export function spiralPath(): string {
  let d = ""

  for (let a = 0; a <= Math.PI * 7; a += 0.2) {
    const r = 2 + a * 1.75

    d += (d ? " L " : "M ") + (100 + Math.cos(a) * r).toFixed(1) + " " + (100 + Math.sin(a) * r).toFixed(1)
  }
  return d
}

const TOOL_STATES: ReadonlySet<EyeState> = new Set(["read", "write", "shell", "generic", "delegate", "web", "plan"])
const NO_TIRED: ReadonlySet<EyeState> = new Set(["attention", "surprised", "happy", "sleep"])
// The gaze's amplitude, in viewBox units.
const AX = 40
const AY = 36
// How far the pointer pulls the gaze all the way, and the radius where the pupil widens, in viewBox units.
const REACH = 110
const NEAR = 72

const easeInOutQuad = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2)

interface Motion {
  st: EyeState | null
  t0: number
  // gaze (−1…1)
  x: number
  y: number
  vx: number
  vy: number
  // lid (0 open, 1 closed)
  lid: number
  vlid: number
  // pupil scale
  p: number
  // brow (translation, rotation)
  by: number
  vby: number
  br: number
  vbr: number
  // scale kick, shake
  k: number
  vk: number
  shake: number
  // side of the bubble and of the gaze while thinking
  bs: number
  vbs: number
  side: number
  sideAt: number
  blinkAt: number
  blinkStart: number
  blink2: number
  jx: number
  jy: number
  jitAt: number
  wx: number
  wy: number
  wanderAt: number
  gx: number
  gy: number
  gbr: number
  gAt: number
  // magnifier
  lx: number
  ly: number
  line: number
  // pencil, written lines
  px: number
  py: number
  pr: number
  w: readonly number[]
  // checks
  c: readonly number[]
  // puzzle
  zx: number
  zy: number
  vzx: number
  vzy: number
  // mini eye
  mix: number
  miy: number
  vmix: number
  vmiy: number
  mpx: number
  mpy: number
}

type SpringKey = "x" | "y" | "lid" | "by" | "br" | "k" | "bs" | "zx" | "zy" | "mix" | "miy"
type VelocityKey = "vx" | "vy" | "vlid" | "vby" | "vbr" | "vk" | "vbs" | "vzx" | "vzy" | "vmix" | "vmiy"

/** The animation engine of one eye. `random` drives its blinks, glances and jumps. */
export function createEyeEngine(random: () => number = Math.random): Engine {
  const rnd = random
  let last = 0

  const e: Motion = {
    st: null,
    t0: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lid: 0,
    vlid: 0,
    p: 1,
    by: 0,
    vby: 0,
    br: 0,
    vbr: 0,
    k: 1,
    vk: 0,
    shake: 0,
    bs: 1,
    vbs: 0,
    side: 1,
    sideAt: 0,
    blinkAt: 0,
    blinkStart: -1,
    blink2: 0,
    jx: 0,
    jy: 0,
    jitAt: 0,
    wx: 0,
    wy: 0,
    wanderAt: 0,
    gx: 0,
    gy: 0,
    gbr: 0,
    gAt: 0,
    lx: 64,
    ly: 32,
    line: -1,
    px: 64,
    py: 32,
    pr: 0,
    w: [1, 1, 1, 1],
    c: [0, 0, 0, 0],
    zx: 100,
    zy: 60,
    vzx: 0,
    vzy: 0,
    mix: 100,
    miy: 62,
    vmix: 0,
    vmiy: 0,
    mpx: 0,
    mpy: -7,
  }

  function spring(key: SpringKey, vkey: VelocityKey, target: number, k: number, c: number, h: number) {
    e[vkey] += ((target - e[key]) * k - e[vkey] * c) * h
    e[key] += e[vkey] * h
  }

  function enter(st: EyeState) {
    if (st === "error-flash") {
      e.vk -= 0.05
      e.shake = 7
    } else if (st === "error" || st === "error-spiral") {
      e.vk -= 0.04
      e.shake = 5
    } else if (st === "surprised") e.vk += 0.1
    else if (st === "vexed") e.vk -= 0.08
    else if (st === "attention") e.vk += 0.06
    else if (st === "happy") e.vk += 0.07
    e.line = -1
  }

  function step(now: number, input: EngineInput): Pose {
    const dt = Math.min(3, Math.max(0.25, (now - (last || now - 16.7)) / 16.667))
    const { state: st, mods: M, reduced: R, pointer } = input

    // The first blink comes a little after the eye does.
    if (!last) e.blinkAt = now + 1500
    last = now
    if (st !== e.st) {
      e.st = st
      e.t0 = now
      enter(st)
    }
    const T = now - e.t0

    let mx = 0
    let my = 0
    let near = false
    const has = !!pointer

    if (pointer) {
      const d = Math.sqrt(pointer.x * pointer.x + pointer.y * pointer.y) || 1
      const m = Math.min(1, d / REACH)

      mx = (pointer.x / d) * m
      my = (pointer.y / d) * m
      near = d < NEAR
    }
    const jitter = (ax: number, ay: number, minT: number, maxT: number) => {
      if (now > e.jitAt) {
        e.jx = (rnd() - 0.5) * ax
        e.jy = (rnd() - 0.5) * ay
        e.jitAt = now + minT + rnd() * (maxT - minT)
      }
    }

    let tx = 0
    let ty = 0
    let lid = 0
    let pupil = 1
    let by = 0
    let br = 0
    let blink = true
    let k = 0.12
    let c = 0.4
    let lidDirect: number | null = null

    switch (st) {
      case "idle": {
        if (has) {
          tx = mx
          ty = my
        } else {
          if (now > e.wanderAt) {
            e.wx = (rnd() - 0.5) * 0.9
            e.wy = (rnd() - 0.5) * 0.6
            e.wanderAt = now + 1400 + rnd() * 2200
          }
          tx = e.wx
          ty = e.wy
        }
        jitter(0.08, 0.1, 500, 2000)
        tx += e.jx
        ty += e.jy
        pupil = (1 + 0.04 * Math.sin(now / 1100)) * (near ? 1.14 : 1)
        if (M.bored) {
          lid = 0.42
          k = 0.04
          c = 0.3
          pupil *= 0.92
          by = 5
          if (!has) {
            tx *= 0.6
            ty = ty * 0.5 + 0.2
          }
        }
        break
      }
      case "think": {
        if (now > e.sideAt) {
          e.side = -e.side
          e.sideAt = now + 3000 + rnd() * 3000
        }
        jitter(0.16, 0.12, 250, 650)
        tx = e.side * 0.62 + e.jx
        ty = -0.62 + e.jy
        pupil = 0.95
        by = -6
        br = -e.side * 9
        k = 0.16
        c = 0.45
        break
      }
      case "respond": {
        tx = 0.07 * Math.sin(T / 900)
        ty = 0.04 + 0.03 * Math.sin(T / 260)
        pupil = 1 + 0.08 * Math.abs(Math.sin(T / 120)) * (0.5 + 0.5 * Math.sin(T / 650))
        by = -2 + 2.5 * Math.sin(T / 260)
        lid = 0.05
        break
      }
      case "read": {
        // The magnifier goes over the sheet's 4 lines; the eye follows it.
        const sweep = 1150
        const ret = 320
        const lineDur = sweep + ret
        const lines = 4
        const li = Math.floor(T / lineDur) % lines
        const lt = T % lineDur
        const ys = [32, 50, 68, 86]
        const ends = [136, 138, 124, 104]
        const x0 = 64
        let lx: number
        let ly: number
        let cur: number

        if (lt < sweep) {
          lx = x0 + (ends[li]! - x0) * easeInOutQuad(lt / sweep)
          ly = ys[li]!
          cur = li
        } else {
          const u = easeInOutQuad((lt - sweep) / ret)
          const nl = (li + 1) % lines

          lx = ends[li]! + (x0 - ends[li]!) * u
          ly = ys[li]! + (ys[nl]! - ys[li]!) * u
          cur = nl
        }
        e.lx += (lx - e.lx) * Math.min(1, 0.35 * dt)
        e.ly += (ly - e.ly) * Math.min(1, 0.35 * dt)
        e.line = cur
        tx = ((e.lx - 100) / 40) * 0.75
        ty = 0.5 + (e.ly - 59) * 0.004
        pupil = 0.62
        by = 1
        break
      }
      case "write": {
        // The pencil writes 4 lines then lifts; the eye follows its tip.
        const lineT = 1400
        const lines = 4
        const pause = 800
        const cycle = lineT * lines + pause
        const ct = T % cycle
        const ys = [32, 50, 68, 86]
        const ends = [134, 138, 120, 96]
        const x0 = 64
        const writing = ct < lineT * lines
        const li = writing ? Math.floor(ct / lineT) : lines - 1
        const p = writing ? (ct - li * lineT) / lineT : 1

        e.w = [0, 1, 2, 3].map((i) => (i < li ? 0 : i === li ? 1 - p : 1))
        let px = x0 + (ends[li]! - x0) * p
        let py = ys[li]! - 1 + (writing ? Math.sin(T / 55) * 1.3 : 0)

        if (!writing) {
          px = ends[li]! + 8
          py = ys[li]! - 10
        }
        e.px = px
        e.py = py
        e.pr = writing ? -4 + 6 * Math.sin(T / 110) : -14
        tx = ((px - 100) / 40) * 0.75
        ty = 0.58
        lid = 0.45
        pupil = 0.8
        by = 4
        break
      }
      case "shell": {
        tx = 0
        ty = 0.42
        if (!R) {
          tx += (rnd() - 0.5) * 0.05
          ty += (rnd() - 0.5) * 0.05
        }
        pupil = 0.48
        by = 6
        lid = 0.12
        k = 0.3
        c = 0.55
        break
      }
      case "generic": {
        // The puzzle piece jumps from point to point; the eye follows it.
        if (now > e.gAt) {
          const a = rnd() * Math.PI * 2
          const rr = 0.35 + rnd() * 0.45

          e.gx = Math.cos(a) * rr
          e.gy = Math.sin(a) * rr * 0.85
          e.gbr = (rnd() - 0.5) * 10
          e.gAt = now + 350 + rnd() * 450
        }
        spring("zx", "vzx", 100 + e.gx * 48, 0.2, 0.45, dt)
        spring("zy", "vzy", 60 + e.gy * 30, 0.2, 0.45, dt)
        tx = ((e.zx - 100) / 48) * 0.6
        ty = 0.42 + ((e.zy - 60) / 30) * 0.22
        pupil = 0.9
        by = -3
        br = e.gbr
        k = 0.22
        c = 0.5
        break
      }
      case "delegate": {
        // Phase 1: the two eyes look at each other. Phase 2: the small one goes to work, the big one watches it.
        const cyc = T % 3400
        let mxT = 100
        const myT = 62
        let ppx = 0
        let ppy = -7

        if (cyc < 1300) {
          tx = 0
          ty = 0.62
          br = -4
        } else {
          const w = (cyc - 1300) / 2100

          mxT = 100 + 42 * Math.sin(w * Math.PI * 2)
          ppx = 5 * Math.sign(Math.cos(w * Math.PI * 2))
          ppy = 4
          tx = ((e.mix - 100) / 48) * 0.6
          ty = 0.55
        }
        spring("mix", "vmix", mxT, 0.15, 0.4, dt)
        spring("miy", "vmiy", myT, 0.15, 0.4, dt)
        e.mpx += (ppx - e.mpx) * Math.min(1, 0.2 * dt)
        e.mpy += (ppy - e.mpy) * Math.min(1, 0.2 * dt)
        pupil = 0.85
        by = -2
        break
      }
      case "web": {
        tx = 0.18 * Math.sin(T / 2400)
        ty = -0.28 + 0.05 * Math.sin(T / 1700)
        pupil = 0.42
        by = -5
        k = 0.06
        c = 0.35
        break
      }
      case "plan": {
        // 4 checks of 800 ms, then 2 beats of pause, then again.
        const stepT = 800
        const row = Math.floor(T / stepT) % 6
        const ph = (T % stepT) / stepT

        e.c = [0, 1, 2, 3].map((i) => (i < row ? 1 : i === row ? Math.min(1, Math.max(0, (ph - 0.3) / 0.25)) : 0))
        const r = Math.min(row, 3)

        tx = -0.45 + (row >= 4 ? 0.3 : 0)
        ty = 0.35 + r * 0.09 + (row < 4 && ph > 0.25 && ph < 0.55 ? 0.12 : 0)
        pupil = 0.8
        by = 3
        k = 0.2
        c = 0.45
        break
      }
      case "attention": {
        tx = has ? mx * 0.12 : 0
        ty = has ? my * 0.12 : 0
        pupil = 1.4
        blink = false
        by = -10
        break
      }
      case "sleep": {
        lidDirect = easeInOutQuad(Math.min(1, T / 2600))
        tx = 0
        ty = 0.55
        pupil = 0.8
        by = 7
        blink = false
        k = 0.05
        c = 0.3
        break
      }
      case "error-flash":
      case "error": {
        const flash = st === "error-flash"

        if (R) {
          tx = 0
          ty = 0.3
          br = 8
        } else {
          const a = T / (flash ? 140 : 420)

          tx = Math.cos(a) * 0.9
          ty = Math.sin(a) * 0.9
          br = (flash ? 12 : 10) * Math.sin(T / (flash ? 90 : 300))
        }
        pupil = 0.7
        by = 3
        lid = 0.08
        blink = !flash
        k = 0.25
        c = 0.45
        break
      }
      case "error-spiral": {
        br = R ? 8 : 10 * Math.sin(T / 300)
        by = 2
        blink = false
        break
      }
      case "happy": {
        by = -9
        blink = false
        break
      }
      case "vexed": {
        tx = 0.82
        ty = -0.12
        pupil = 0.5
        lid = 0.42
        by = 7
        br = -7
        k = 0.2
        c = 0.45
        break
      }
      case "surprised": {
        tx = 0
        ty = -0.1
        pupil = T < 220 ? 0.4 : 1.2
        by = -16
        blink = false
        k = 0.25
        break
      }
    }

    // Modifiers
    if (M.impatient && TOOL_STATES.has(st)) {
      const ph = T % 2800

      if (ph < 750) {
        tx = has ? mx * 0.35 : 0
        ty = has ? my * 0.35 : 0.05
        pupil = 1.05
        br = -8
        by = -4
      } else if (ph < 1250) lid = Math.max(lid, 0.42 * Math.sin(((ph - 750) / 500) * Math.PI))
    }
    if (M.tired && !NO_TIRED.has(st)) lid = Math.min(1, lid + 0.2)

    // Blinks: 180 ms, sometimes double
    if (!blink) {
      if (e.blinkAt < now + 800) e.blinkAt = now + 800 + rnd() * 2000
    } else if (now > e.blinkAt) {
      e.blinkStart = now
      const dbl = rnd() < 0.18

      e.blinkAt = now + (dbl ? 280 : (st === "idle" ? 2400 : 3800) + rnd() * 4200)
    }
    if (e.blink2 && now >= e.blink2) {
      e.blinkStart = now
      e.blink2 = 0
    }
    let b = 0

    if (e.blinkStart >= 0) {
      const p = (now - e.blinkStart) / 180

      if (p >= 1) e.blinkStart = -1
      else b = p < 0.4 ? Math.sin(((p / 0.4) * Math.PI) / 2) : 1 - (1 - Math.pow(1 - (p - 0.4) / 0.6, 3))
    }

    // Spring integration (steps of at most one frame)
    const steps = Math.ceil(dt)
    const h = dt / steps

    for (let i = 0; i < steps; i++) {
      spring("x", "vx", tx, k, c, h)
      spring("y", "vy", ty, k, c, h)
      if (lidDirect === null) spring("lid", "vlid", lid, 0.07, 0.34, h)
      spring("by", "vby", by, 0.1, 0.35, h)
      spring("br", "vbr", br, 0.1, 0.35, h)
      spring("k", "vk", 1, 0.18, 0.22, h)
      spring("bs", "vbs", e.side, 0.12, 0.3, h)
    }
    if (lidDirect !== null) {
      e.lid = lidDirect
      e.vlid = 0
    }
    e.p += (pupil - e.p) * Math.min(1, 0.12 * dt)
    e.shake *= Math.pow(0.88, dt)
    const lid01 = Math.min(1, e.lid + (1 - e.lid) * b)

    return {
      elapsed: T,
      lookX: e.x * AX,
      lookY: e.y * AY,
      lid: lid01,
      pupil: e.p,
      browY: e.by,
      browR: e.br,
      kick: e.k,
      shake: R ? 0 : e.shake * Math.sin(now / 22),
      side: e.bs,
      lens: { x: e.lx, y: e.ly, line: e.line },
      pen: { x: e.px, y: e.py, r: e.pr, left: e.w },
      checks: e.c,
      puzzle: { x: e.zx, y: e.zy },
      mini: { x: e.mix, y: e.miy, lookX: e.mpx, lookY: e.mpy },
    }
  }

  return {
    step,
    blinkTwice(now) {
      e.blinkStart = now
      e.blink2 = now + 200
    },
  }
}
