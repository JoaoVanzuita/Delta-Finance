import type { components } from '@/lib/api/schema'
import { formatDayMonth } from '@/lib/format'

export type AnalysisDateSource = components['schemas']['AnalysisDateSource']

/**
 * Texto secundário que explica em que mês uma linha conta (ADR-0016).
 *
 * Lançamentos em conta contam na própria data e não recebem texto. Compras de cartão contam no
 * vencimento da fatura; a data principal da linha continua sendo a da compra.
 */
export function analysisDateLabel(
  source: AnalysisDateSource | null | undefined,
  analysisDate: string | null | undefined,
): string | null {
  if (!source || !analysisDate || source === 'POSTED') {
    return null
  }
  switch (source) {
    case 'INVOICE_DUE':
      return `Fatura vence ${formatDayMonth(analysisDate)}`
    case 'PREDICTED_DUE':
      return `Vencimento previsto ${formatDayMonth(analysisDate)}`
    case 'ESTIMATED_PURCHASE':
      return 'Data estimada'
    case 'OFFICIAL_DUE':
      return `Fatura do banco · vence ${formatDayMonth(analysisDate)}`
  }
}
