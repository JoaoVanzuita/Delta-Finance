import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/format'

import type { InvestmentSource } from '@/lib/api/finance'

import { SCOPE_HINTS, SCOPE_LABELS } from '../labels'

function scopeVariant(scope: InvestmentSource['scope']) {
  if (scope === 'AVAILABLE') return 'income' as const
  if (scope === 'NOT_SHARED' || scope === 'PENDING_AUTHORIZATION') return 'warning' as const
  if (scope === 'ERROR') return 'expense' as const
  return 'neutral' as const
}

/** Frescor da última sincronização bem-sucedida, sem prometer atualização em tempo real. */
function freshnessLabel(timestamp: string): string {
  const collected = new Date(timestamp).getTime()
  if (Number.isNaN(collected)) return 'Não informado'
  const days = Math.floor((Date.now() - collected) / 86_400_000)
  if (days <= 0) return 'Atualizado hoje'
  if (days === 1) return 'Atualizado ontem'
  if (days <= 7) return `Atualizado há ${days} dias`
  return 'Desatualizado'
}

/**
 * Dados compartilhados da importação por conexão. Ausência de posição não é saldo zero e
 * cada estado tem uma próxima ação explícita.
 */
export function InvestmentCoverage({
  sources,
  connectionNames,
}: {
  readonly sources: readonly InvestmentSource[]
  readonly connectionNames?: ReadonlyMap<string, string>
}) {
  return (
    <section aria-labelledby="investment-coverage-heading" className="space-y-3">
      <div>
        <h2 id="investment-coverage-heading" className="text-section-title font-semibold text-ink">
          Dados compartilhados da importação
        </h2>
        <p className="text-secondary text-ink-muted">
          O que cada instituição compartilha. Ausência de posição não significa saldo zero.
        </p>
      </div>

      {sources.length === 0 ? (
        <div className="rounded-card border border-warning/40 bg-warning-soft p-4">
          <p className="text-copy font-semibold text-ink">
            Dados compartilhados de investimentos não informados
          </p>
          <p className="mt-1 text-secondary text-ink-muted">
            Verifique a conexão antes de assumir que não há investimentos.
          </p>
          <Link
            to="/settings/integration"
            className="mt-3 inline-flex min-h-11 items-center text-copy font-semibold text-action underline underline-offset-4 hover:text-action-hover"
          >
            Revisar integração
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {sources.map((source, index) => {
            const hint = SCOPE_HINTS[source.scope]
            const showCounts =
              source.scope === 'AVAILABLE' || source.scope === 'PENDING_AUTHORIZATION'
            const connectionName =
              connectionNames?.get(source.connectionId) ?? `Conexão ${index + 1}`
            return (
              <li
                key={source.connectionId}
                className="rounded-card border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-copy font-semibold text-ink">{connectionName}</p>
                    {hint ? <p className="mt-1 text-secondary text-ink-muted">{hint}</p> : null}
                  </div>
                  <Badge variant={scopeVariant(source.scope)}>
                    {SCOPE_LABELS[source.scope] ?? 'Dados compartilhados desconhecidos'}
                  </Badge>
                </div>
                {showCounts ? (
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-secondary sm:grid-cols-4">
                    <div>
                      <dt className="text-ink-muted">Recursos</dt>
                      <dd className="numeric font-semibold text-ink">{source.resourceCount}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Disponíveis</dt>
                      <dd className="numeric font-semibold text-ink">
                        {source.availableResourceCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Pendentes</dt>
                      <dd className="numeric font-semibold text-ink">
                        {source.pendingResourceCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Indisponíveis</dt>
                      <dd className="numeric font-semibold text-ink">
                        {source.unavailableResourceCount}
                      </dd>
                    </div>
                  </dl>
                ) : null}
                <p className="mt-2 text-secondary text-ink-muted">
                  Última tentativa: {formatDateTime(source.lastSyncedAt)}
                </p>
                <p className="text-secondary text-ink-muted">
                  Última sincronização bem-sucedida:{' '}
                  {source.resourcesCollectedAt
                    ? formatDateTime(source.resourcesCollectedAt)
                    : 'Não informada'}
                </p>
                <p className="text-secondary text-ink-muted">
                  Frescor:{' '}
                  {source.resourcesCollectedAt
                    ? freshnessLabel(source.resourcesCollectedAt)
                    : 'Sem sincronização bem-sucedida'}
                </p>
                {source.scope !== 'AVAILABLE' ? (
                  <Link
                    to="/settings/integration"
                    className="mt-2 inline-flex min-h-11 items-center text-copy font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                  >
                    Revisar conexão
                  </Link>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
