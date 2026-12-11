import { Alert } from '@/components/ui/alert'
import { Card } from '@/components/ui/card'
import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { formatMoney } from '@/lib/format'
import type { Account, ReservedBalance } from '@/lib/api/finance'

interface ReservedBalancesSectionProps {
  readonly account: Account
  readonly items: readonly ReservedBalance[]
  readonly loading: boolean
  readonly error: boolean
  readonly onRename: (id: string, displayName: string) => Promise<unknown>
  readonly onReset: (id: string) => Promise<unknown>
  readonly onRetry?: () => void
}

/**
 * Saldo reservado da conta em uma linha informativa.
 *
 * O valor é o total agregado que o servidor devolve em `Account.reservedBalanceTotal`; a tela não
 * soma nada. Reserva desconhecida aparece como indisponível, nunca como zero. O seletor de
 * tratamento no patrimônio e a série mensal deixaram de existir na F21: o efeito atual do
 * tratamento continua valendo no patrimônio, sem decisão do titular. Nome de exibição da conta e
 * das reservas seguem preservados.
 */
export function ReservedBalancesSection({
  account,
  items,
  loading,
  error,
  onRename,
  onReset,
  onRetry,
}: ReservedBalancesSectionProps) {
  const currency = account.currency || 'BRL'
  const total = account.reservedBalanceTotal
  const knownTotal = total !== null && total !== undefined

  return (
    <Card className="p-5">
      <section aria-labelledby="reserved-balances-heading" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2 id="reserved-balances-heading" className="text-copy font-semibold text-ink">
              Saldos reservados
            </h2>
            {items.length > 0 ? (
              <ul className="mt-1 space-y-1">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-secondary text-ink-muted"
                  >
                    <span className="text-ink">{item.name}</span>
                    <DisplayNameEditor
                      currentName={item.name}
                      originalName={item.providerName}
                      customized={item.nameCustomized}
                      onRename={(displayName) => onRename(item.id, displayName)}
                      onReset={() => onReset(item.id)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-secondary text-ink-muted">
                Reserva informada pela instituição, sem detalhamento por nome.
              </p>
            )}
          </div>
          <p className="numeric text-body font-semibold text-ink">
            {loading ? (
              <span role="status" className="text-secondary font-normal text-ink-muted">
                Carregando…
              </span>
            ) : knownTotal ? (
              formatMoney(total, currency)
            ) : (
              'Indisponível'
            )}
          </p>
        </div>

        {error ? (
          <Alert variant="danger" title="Saldos reservados indisponíveis">
            Não foi possível carregar o valor reservado.{' '}
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
              >
                Tentar novamente
              </button>
            ) : null}
          </Alert>
        ) : null}
      </section>
    </Card>
  )
}
