import type { ReactNode } from 'react'

import { Alert } from '@/components/ui/alert'
import { formatDateMedium } from '@/lib/format'

interface ConnectionLimitNoticeProps {
  /** Quantidade de conexões que ocupam vaga (nome legado). */
  readonly count?: number
  /** Alias preferencial para a quantidade usada. */
  readonly used?: number
  readonly limit: number
  readonly checkedAt: string
  /** Variante compacta para a página central e o wizard. */
  readonly compact?: boolean
  /** Ação única quando o limite é atingido (administrar/remover). */
  readonly action?: ReactNode
}

/**
 * Aviso versionado e datado do limite da modalidade Meu Pluggy (FR-022, FR-046).
 *
 * O limite é do conector, nunca da quantidade de contas ou cartões. Conexões
 * `ITEM_UNAVAILABLE` não ocupam vaga; a contagem usada vem do backend.
 */
export function ConnectionLimitNotice({
  count,
  used,
  limit,
  checkedAt,
  compact = false,
  action,
}: ConnectionLimitNoticeProps) {
  const value = used ?? count ?? 0
  const reached = value >= limit
  const date = formatDateMedium(`${checkedAt}T12:00:00Z`)

  return (
    <Alert variant={reached ? 'warning' : 'neutral'} className={compact ? 'p-3' : undefined}>
      <p className="font-semibold text-ink">
        {value} de {limit} conexões da modalidade Meu Pluggy
      </p>
      <p className="mt-1">
        {compact
          ? `Verificado em ${date}. O limite é do conector e não se confunde com a quantidade de contas ou cartões.`
          : `Limite da modalidade Meu Pluggy verificado em ${date}. O limite é por conta pessoal e não se confunde com a quantidade de contas ou cartões retornados por uma conexão.`}
      </p>
      {reached ? (
        <div className="mt-2 space-y-2">
          <p className="font-medium text-ink">
            Limite atingido. Remova ou desative uma conexão para adicionar outra.
          </p>
          {action}
        </div>
      ) : null}
    </Alert>
  )
}
