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
