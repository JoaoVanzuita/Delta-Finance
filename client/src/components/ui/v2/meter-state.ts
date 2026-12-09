export type MeterState = 'ok' | 'near' | 'over'

const NEAR_RATIO = 0.8

export function meterStateFor(value: number, max: number): MeterState {
  if (!(max > 0)) return value > 0 ? 'over' : 'ok'
  const ratio = value / max
  if (ratio > 1) return 'over'
  if (ratio >= NEAR_RATIO) return 'near'
  return 'ok'
}
