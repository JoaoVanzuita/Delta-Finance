import { useQuery } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { queryKeys } from '@/lib/query-keys'

import { connectionsApi, type Connection, type ConnectionProductQuality } from '@/lib/api/finance'
import { journeyState, resultRefetchInterval } from '../journeyState'
import {
  coverageStateLabels,
  formatDateTime,
  importStatusLabels,
  qualityVariant,
  toneTextClass,
} from '../syncLabels'
import { ConnectionIssueAction, type ConnectionIssueKind } from './ConnectionIssueAction'

interface ConnectionResultSummaryProps {
  readonly connection: Connection
  readonly credentialsConfigured?: boolean
  readonly onAction?: (kind: ConnectionIssueKind) => void
}

function product(
  products: readonly ConnectionProductQuality[] | undefined,
  name: ConnectionProductQuality['product'],
): ConnectionProductQuality | undefined {
  return products?.find((item) => item.product === name)
}

function countLabel(value: number | undefined): string {
  return value === undefined ? 'não informado' : String(value)
}

/**
 * Resumo do resultado da conexão.
 *
 * Contagens por produto vêm do detalhe de qualidade; `accountCount` agregado não
 * é exibido como “contas”. As três dimensões temporais permanecem separadas e
 * valores ausentes aparecem como “não informado”, nunca zero artificial.
 */
export function ConnectionResultSummary({
  connection,
  credentialsConfigured = true,
  onAction,
}: ConnectionResultSummaryProps) {
  const qualityQuery = useQuery({
    queryKey: queryKeys.connectionQuality(connection.id),
    queryFn: () => connectionsApi.connectionQuality(connection.id),
    enabled: Boolean(connection.id),
    refetchInterval: (query) =>
      resultRefetchInterval(
        journeyState({
          credentialsConfigured,
          connectionStatus: connection.status,
          quality: query.state.data?.summary ?? connection.quality ?? null,
          errorCode: connection.lastErrorCode ?? null,
        }).key,
      ),
  })
  const detail = qualityQuery.data
  const summary = detail?.summary ?? connection.quality
  const state = journeyState({
    credentialsConfigured,
    connectionStatus: connection.status,
    quality: summary ?? null,
    errorCode: connection.lastErrorCode ?? null,
  })
  const accounts = product(detail?.products, 'ACCOUNTS')
  const cards = product(detail?.products, 'CREDIT_CARDS')
  const coverageState = summary?.coverageState ?? 'UNKNOWN'
  const pending = state.key === 'IMPORT_PENDING'
  const importCompleted = summary?.lastImportCompletedAt
  const importStatus = summary?.lastImportCompletedStatus

  return (
    <section aria-labelledby="connection-result-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="overline text-ink-muted">Resultado da conexão</p>
          <h2
            id="connection-result-heading"
            className="mt-1 text-section-title font-semibold text-ink"
          >
            {connection.displayName ?? connection.institutionName ?? 'Instituição conectada'}
          </h2>
          <p className="mt-1 text-secondary text-ink-muted">
            {connection.nameCustomized && connection.institutionName
              ? `Instituição na conexão: ${connection.institutionName}`
              : `Código da conexão ${connection.itemIdMasked ?? 'não informado'}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-secondary font-semibold ${toneTextClass(qualityVariant(summary?.state))}`}
          >
            {state.label}
          </span>
          <span className="text-secondary text-ink-muted">
            {coverageStateLabels[coverageState] ?? 'Dados compartilhados não verificados'}
          </span>
        </div>
      </div>

      {qualityQuery.isError ? (
        <Alert variant="info" className="mt-4">
          O detalhe de qualidade está indisponível. O resumo abaixo usa o último estado conhecido.
        </Alert>
      ) : null}

      <dl className="mt-5 grid gap-4 text-copy sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-secondary text-ink-muted">Contas na instituição</dt>
          <dd className="numeric mt-1 text-body font-semibold text-ink">
            {pending ? 'em andamento' : countLabel(accounts?.resourceCount)}
          </dd>
        </div>
        <div>
          <dt className="text-secondary text-ink-muted">Cartões na instituição</dt>
          <dd className="numeric mt-1 text-body font-semibold text-ink">
            {pending ? 'em andamento' : countLabel(cards?.resourceCount)}
          </dd>
        </div>
        <div>
          <dt className="text-secondary text-ink-muted">Instituição atualizou</dt>
          <dd className="mt-1 text-ink">{formatDateTime(summary?.providerLastUpdatedAt)}</dd>
        </div>
        <div>
          <dt className="text-secondary text-ink-muted">Consulta do Delta</dt>
          <dd className="mt-1 text-ink">{formatDateTime(summary?.metadataCheckedAt)}</dd>
        </div>
        <div>
          <dt className="text-secondary text-ink-muted">Importação local</dt>
          <dd className="mt-1 text-ink">
            {pending
              ? 'em andamento'
              : importCompleted
                ? `${formatDateTime(importCompleted)}${importStatus ? ` · ${importStatusLabels[importStatus] ?? importStatus}` : ''}`
                : 'não concluída'}
          </dd>
        </div>
        <div>
          <dt className="text-secondary text-ink-muted">Contas e cartões importados</dt>
          <dd className="numeric mt-1 text-ink">
            {pending ? 'em andamento' : (connection.accountCount ?? 0)}
          </dd>
        </div>
      </dl>

      <p className="mt-4 border-y border-divider py-3 text-secondary text-ink-muted">
        {coverageState === 'COMPLETE'
          ? 'Dados compartilhados completos para os produtos verificados. Dados compartilhados não são garantia de atualização bancária.'
          : 'Dados compartilhados parciais ou desconhecidos não significam ausência de dados. Consulte os dados por produto antes de concluir que um produto não existe.'}
      </p>

      {state.key !== 'READY' ? (
        <div className="mt-4">
          <ConnectionIssueAction
            connection={connection}
            credentialsConfigured={credentialsConfigured}
            onAction={onAction}
          />
        </div>
      ) : null}
    </section>
  )
}
