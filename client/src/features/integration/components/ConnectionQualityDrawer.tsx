import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Dialog } from '@/components/ui/dialog'
import { ApiError } from '@/lib/api/problem'
import { plural } from '@/lib/format'
import { connectionsApi } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import {
  coverageStateLabels,
  formatDateTime,
  formatOptionalDateTime,
  importStatusLabels,
  originAvailabilityLabels,
  productLabels,
  qualityActionLabels,
  qualityStateLabels,
  qualityVariant,
  toneTextClass,
} from '../syncLabels'

interface ConnectionQualityDrawerProps {
  readonly open: boolean
  readonly connectionId: string | null
  readonly connectionName: string
  readonly onClose: () => void
}

export function ConnectionQualityDrawer({
  open,
  connectionId,
  connectionName,
  onClose,
}: ConnectionQualityDrawerProps) {
  const query = useQuery({
    queryKey: queryKeys.connectionQuality(connectionId ?? undefined),
    queryFn: () => connectionsApi.connectionQuality(connectionId as string),
    enabled: open && Boolean(connectionId),
  })

  const detail = query.data
  const coverageUnknown =
    detail?.summary.coverageState === 'UNKNOWN' || detail?.summary.coverageState === 'ERROR'
  const coverageSummary = detail?.summary.coverageSummary

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Atualização e dados compartilhados"
      description={connectionName}
      size="lg"
    >
      {query.isPending ? <p className="text-copy text-ink-muted">Carregando detalhes…</p> : null}
      {query.isError ? (
        <Alert variant="danger" role="alert">
          {query.error instanceof ApiError
            ? query.error.message
            : 'Não foi possível consultar a atualização e os dados compartilhados.'}
        </Alert>
      ) : null}

      {detail ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-secondary font-semibold ${toneTextClass(qualityVariant(detail.summary.state))}`}
            >
              {qualityStateLabels[detail.summary.state] ?? detail.summary.state}
            </span>
            {detail.summary.coverageState ? (
              <span className="text-secondary text-ink-muted">
                {coverageStateLabels[detail.summary.coverageState ?? 'UNKNOWN'] ??
                  detail.summary.coverageState}
              </span>
            ) : null}
            {detail.summary.action !== 'NONE' ? (
              <span className="text-copy text-ink-muted">
                {qualityActionLabels[detail.summary.action] ?? detail.summary.action}
              </span>
            ) : null}
          </div>

          <dl className="grid gap-3 text-copy sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-secondary text-ink-muted">Instituição atualizou</dt>
              <dd className="mt-0.5 text-ink">
                {formatDateTime(detail.summary.providerLastUpdatedAt)}
              </dd>
              <p className="text-secondary text-ink-muted">
                Informado pela instituição; não confirma que os dados estão atuais.
              </p>
            </div>
            <div>
              <dt className="text-secondary text-ink-muted">Consulta do Delta</dt>
              <dd className="mt-0.5 text-ink">
                {formatDateTime(detail.summary.metadataCheckedAt)}
              </dd>
              <p className="text-secondary text-ink-muted">
                Quando o Delta consultou os dados disponíveis.
              </p>
            </div>
            <div>
              <dt className="text-secondary text-ink-muted">Importação local concluída</dt>
              <dd className="mt-0.5 text-ink">
                {formatDateTime(detail.summary.lastImportCompletedAt)}
              </dd>
              <p className="text-secondary text-ink-muted">Quando o Delta terminou a importação.</p>
            </div>
            <div>
              <dt className="text-secondary text-ink-muted">Última tentativa</dt>
              <dd className="mt-0.5 text-ink">
                {formatOptionalDateTime(detail.summary.lastImportAttemptAt, 'não informada')}
              </dd>
              <p className="text-secondary text-ink-muted">
                {detail.summary.lastImportAttemptStatus
                  ? (importStatusLabels[detail.summary.lastImportAttemptStatus] ??
                    detail.summary.lastImportAttemptStatus)
                  : 'Status não informado.'}
              </p>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-muted p-3">
            <p className="text-secondary text-ink-muted">
              Origem: Meu Pluggy · importação local do Delta.
            </p>
            {detail.summary.action !== 'NONE' ? (
              <Link
                to="/settings/integration#connections-heading"
                className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-3 text-copy font-semibold text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Abrir ação em Instituições
              </Link>
            ) : null}
          </div>

          <p className="text-copy text-ink-muted">
            {coverageUnknown || !coverageSummary ? (
              <>Dados compartilhados não verificados; contagens de produtos indisponíveis.</>
            ) : (
              <>
                Dados compartilhados:{' '}
                {plural(
                  coverageSummary.knownProducts ?? 0,
                  'produto conhecido',
                  'produtos conhecidos',
                )}
                , {plural(coverageSummary.pendingProducts ?? 0, 'pendente', 'pendentes')} e{' '}
                {plural(coverageSummary.unknownProducts ?? 0, 'desconhecido', 'desconhecidos')}.
              </>
            )}{' '}
            Parcial não significa ausente.
          </p>

          {detail.summary.state === 'TEMPORARY_ERROR' ||
          detail.summary.state === 'PARTIAL' ||
          detail.summary.coverageState === 'ERROR' ||
          detail.summary.coverageState === 'UNKNOWN' ? (
            <Alert variant="info">
              Os últimos dados compartilhados conhecidos continuam disponíveis.
            </Alert>
          ) : null}

          <details className="rounded-card border border-line bg-surface-muted p-3">
            <summary className="cursor-pointer text-copy font-medium text-ink">
              Detalhes técnicos dos dados compartilhados
            </summary>
            <dl className="mt-3 grid gap-2 text-copy sm:grid-cols-2">
              <div>
                <dt className="text-secondary text-ink-muted">Coleta na instituição</dt>
                <dd className="text-ink">
                  {formatOptionalDateTime(detail.summary.providerResourcesCollectedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary text-ink-muted">Consulta de recursos pelo Delta</dt>
                <dd className="text-ink">
                  {formatOptionalDateTime(detail.summary.resourcesCheckedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary text-ink-muted">Próxima atualização automática</dt>
                <dd className="text-ink">
                  {formatOptionalDateTime(detail.summary.nextAutoSyncAt)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary text-ink-muted">Erro de verificação</dt>
                <dd className="text-ink">{detail.summary.resourcesCheckErrorCode ?? 'nenhum'}</dd>
              </div>
            </dl>
          </details>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-copy">
              <caption className="sr-only">Dados compartilhados e importação por produto</caption>
              <thead className="text-secondary text-ink-muted">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Produto
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Origem
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Importação local
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Coleta
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody>
                {detail.products?.map((product) => (
                  <tr key={product.product} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-3 font-medium text-ink">
                      {productLabels[product.product] ?? product.product}
                    </th>
                    <td className="py-2 pr-3 text-ink-muted">
                      {originAvailabilityLabels[product.originAvailability] ??
                        product.originAvailability}
                      {product.originAvailability === 'UNKNOWN' ||
                      product.originAvailability === 'ERROR' ? (
                        <span className="block text-secondary">
                          Dados compartilhados não verificados.
                        </span>
                      ) : product.product !== 'TRANSACTIONS' ? (
                        <span className="block text-secondary">
                          {product.resourceCount === undefined ||
                          product.availableResourceCount === undefined ||
                          product.pendingResourceCount === undefined ||
                          product.unavailableResourceCount === undefined ? (
                            'Contagens não informadas.'
                          ) : (
                            <>
                              {product.availableResourceCount} de {product.resourceCount}{' '}
                              disponíveis,{' '}
                              {plural(product.pendingResourceCount, 'pendente', 'pendentes')},{' '}
                              {plural(
                                product.unavailableResourceCount,
                                'indisponível',
                                'indisponíveis',
                              )}
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="block text-secondary">Depende de contas e cartões.</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-ink-muted">
                      {importStatusLabels[product.importStatus] ?? product.importStatus}
                      {product.errorCode ? (
                        <span className="block text-secondary">
                          Código: <code>{product.errorCode}</code>
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-secondary text-ink-muted">
                      <span className="block">
                        Coleta:{' '}
                        {formatOptionalDateTime(
                          product.observedAt,
                          product.product === 'TRANSACTIONS' ? 'não se aplica' : 'não informado',
                        )}
                      </span>
                      <span className="block">
                        Verificação: {formatOptionalDateTime(product.checkedAt, 'não informado')}
                      </span>
                    </td>
                    <td className="py-2 text-ink-muted">
                      {product.action && product.action !== 'NONE'
                        ? (qualityActionLabels[product.action] ?? product.action)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Dialog>
  )
}
