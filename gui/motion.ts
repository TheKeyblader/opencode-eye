/**
 * The time-based part of the drawing: CSS easings, transitions and keyframes, computed here because a canvas has none.
 * Pure: every function takes the time.
 */

/** Maps a progress (0 to 1) to an eased one, which may overshoot. */
export type Ease = (progress: number) => number

/** CSS's `cubic-bezier(x1, y1, x2, y2)`. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const at = (a: number, b: number, t: number) => {
    const u = 1 - t

    return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t
  }

  return (progress) => {
    if (progress <= 0) return 0
    if (progress >= 1) return 1
    // x grows with t: halve the interval until x is close enough for a pixel.
    let low = 0
    let high = 1

    for (let i = 0; i < 14; i++) {
      const middle = (low + high) / 2

      if (at(x1, x2, middle) < progress) low = middle
      else high = middle
    }
    return at(y1, y2, (low + high) / 2)
  }
}

export const linear: Ease = (progress) => Math.min(1, Math.max(0, progress))
export const ease = cubicBezier(0.25, 0.1, 0.25, 1)
export const easeIn = cubicBezier(0.42, 0, 1, 1)
export const easeOut = cubicBezier(0, 0, 0.58, 1)
export const easeInOut = cubicBezier(0.42, 0, 0.58, 1)
/** The mock-up's overshoots. */
export const easePop = cubicBezier(0.34, 1.56, 0.64, 1)
export const easeBounce = cubicBezier(0.34, 1.8, 0.5, 1)

/** Where an endless animation of `duration` ms is at `now`, from 0 to 1. A negative `delay` starts it part way. */
export function loop(now: number, duration: number, delay = 0): number {
  const progress = ((now - delay) / duration) % 1

  return progress < 0 ? progress + 1 : progress
}

/** A keyframe: its place in the animation (0 to 1) and its value. */
export type Keyframe = readonly [at: number, value: number]

/** The value of CSS keyframes at `progress`; `easing` applies between two of them, as in CSS. */
export function keyframes(progress: number, frames: readonly Keyframe[], easing: Ease = linear): number {
  let from = frames[0]!

  for (const to of frames) {
    if (progress < to[0]) return from[1] + (to[1] - from[1]) * easing((progress - from[0]) / (to[0] - from[0]))
    from = to
  }
  return from[1]
}

/** Values that glide to their target when it changes, as CSS transitions do. */
export interface Transitions {
  /**
   * The value of `name` at `now`. The first call takes the target at once; a later change of target glides from the
   * value reached so far, in `duration` ms after `delay` ms.
   */
  value(name: string, target: number, now: number, duration: number, easing?: Ease, delay?: number): number
}

interface Transition {
  from: number
  to: number
  start: number
}

/** The transitions of one eye. */
export function createTransitions(): Transitions {
  const known = new Map<string, Transition>()

  return {
    value(name, target, now, duration, easing = ease, delay = 0) {
      const item = known.get(name)

      if (!item) {
        known.set(name, { from: target, to: target, start: now })
        return target
      }
      const reached = item.from + (item.to - item.from) * easing((now - item.start - delay) / duration)

      if (item.to === target) return reached
      item.from = reached
      item.to = target
      item.start = now
      return reached
    },
  }
}
