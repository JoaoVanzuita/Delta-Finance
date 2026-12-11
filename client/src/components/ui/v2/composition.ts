export interface CompositionInput {
  readonly key: string
  readonly value: number
}

export interface CompositionShare {
  readonly key: string
  readonly share: number
}

/** Proporção (0 a 1) de cada parte; negativos, zero e não numéricos ficam em 0. */
export function composition(parts: readonly CompositionInput[]): CompositionShare[] {
  const positive = parts.map((p) => (Number.isFinite(p.value) && p.value > 0 ? p.value : 0))
  const total = positive.reduce((sum, v) => sum + v, 0)
  return parts.map((p, i) => ({
    key: p.key,
    share: total > 0 ? Math.min(1, (positive[i] ?? 0) / total) : 0,
  }))
}
