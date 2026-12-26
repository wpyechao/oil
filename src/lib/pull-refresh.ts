export const PTR_START = 6
export const PTR_THRESHOLD = 64
export const PTR_MAX = 112
export const PTR_HOLD = 56
export const PTR_RETURN_MS = 360
export const PTR_DONE_MS = 700
export const PTR_ERROR_MS = 1400

const PTR_RESIST = 90

export function getPullDistance(rawDeltaY: number): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0) return 0
  return (PTR_MAX * rawDeltaY) / (rawDeltaY + PTR_RESIST)
}
