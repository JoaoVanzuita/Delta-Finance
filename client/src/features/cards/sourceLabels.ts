import type { CardOverviewItem } from '@/lib/api/finance'

type Source = CardOverviewItem['creditLimitSource'] | CardOverviewItem['cycleSource']

export function creditLimitSourceLabel(source: Source): string | null {
  if (source === 'PROVIDER') return 'limite informado pela instituição'
  if (source === 'USER') return 'limite configurado localmente'
  return null
}

export function cycleSourceLabel(source: Source): string | null {
  if (source === 'PROVIDER') return 'ciclo informado pela instituição'
  if (source === 'USER') return 'ciclo configurado localmente'
  return null
}

/**
 * Origem do utilizado.
 *
 * Com limite local ainda existe uma base positiva e um disponível do provedor, mas a diferença
 * não é a posição oficial do provedor. O rótulo precisa deixar isso explícito.
 */
export function usedAmountSourceLabel(
  usedEstimated: boolean | undefined,
  limitSource: CardOverviewItem['creditLimitSource'],
): string | null {
  if (usedEstimated) return 'utilizado estimado pela dívida'
  if (limitSource === 'USER')
    return 'utilizado derivado do limite local e do disponível da instituição'
  if (limitSource === 'PROVIDER') return 'utilizado pela posição da instituição'
  return null
}
