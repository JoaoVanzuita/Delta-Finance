import { useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader, SectionHeader } from '@/components/ui/page-header'
import { queryKeys } from '@/lib/query-keys'

import { connectionsApi, integrationsApi, investmentsApi, syncApi } from '@/lib/api/finance'
import { InvestmentCoverage } from '@/features/investments/components/InvestmentCoverage'
import { AdvancedPluggyCredentialsSection } from '../components/AdvancedPluggyCredentialsSection'
import { ConnectInstitutionLink } from '../components/ConnectInstitutionLink'
import { ConnectionCreatedBanner } from '../components/ConnectionCreatedBanner'
import { ConnectionLimitNotice } from '../components/ConnectionLimitNotice'
import { ConnectionResultSummary } from '../components/ConnectionResultSummary'
import { ConnectionRows } from '../components/ConnectionRows'
import { ConnectionsList } from '../components/ConnectionsList'
import { SyncStatusPanel } from '../components/SyncStatusPanel'
import { overallSyncState } from '../syncLabels'

interface ConnectedLocationState {
  readonly connectionId?: string
}

/**
 * Visão central “Instituições conectadas”.
 *
 * Reutiliza a rota `/settings/integration`, a fila, a qualidade F01 e a remoção
 * existentes. A configuração Meu Pluggy fica em seção avançada recolhível; o
 * formulário duplicado de Item ID foi absorvido pelo wizard.
 */
export function IntegrationSetupPage({
  embedded = false,
}: {
  readonly embedded?: boolean
} = {}) {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [diagnosticOpen, setDiagnosticOpen] = useState(false)

  const integrationQuery = useQuery({
    queryKey: queryKeys.integration,
    queryFn: integrationsApi.integration,
  })
  const connectionsQuery = useQuery({
    queryKey: queryKeys.connections,
    queryFn: connectionsApi.connections,
    // Refetch enquanto houver importação/job ativo; nunca promete tempo real.
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      return items.some(
        (connection) =>
          connection.quality?.state === 'IMPORT_PENDING' || connection.status === 'SYNCING',
      )
        ? 5000
        : false
    },
  })
  const statusQuery = useQuery({
    queryKey: queryKeys.syncStatus,
    queryFn: syncApi.syncStatus,
    enabled: Boolean(integrationQuery.data?.clientIdMasked),
  })

  // Cobertura técnica de investimentos (saiu do Patrimônio na 033): só busca com o Diagnóstico aberto.
  const sourcesQuery = useQuery({
    queryKey: queryKeys.investmentSources,
    queryFn: investmentsApi.investmentSources,
    enabled: diagnosticOpen,
  })

  const integration = integrationQuery.data
  const connections = connectionsQuery.data?.items ?? []
  const configured = Boolean(integration?.clientIdMasked)
  const overall = overallSyncState(integration, connections, statusQuery.data?.overallQuality)
  const connectionLimit = integration?.connectionLimit
  const connectionCount = integration?.connectionCount ?? connections.length
  const showConnected = searchParams.get('connected') === '1' && !bannerDismissed

  const locationState = (location.state ?? null) as ConnectedLocationState | null
  const createdConnection =
    connections.find((connection) => connection.id === locationState?.connectionId) ??
    (searchParams.get('connected') === '1' ? connections[0] : undefined)

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex flex-wrap justify-end gap-2">
          <ConnectInstitutionLink from="settings" />
        </div>
      ) : (
        <PageHeader
          overline="Configurações"
          title="Instituições conectadas"
          description="Autorize instituições no Meu Pluggy e acompanhe o que foi importado, os dados compartilhados e a atualização."
          meta={
            <Badge
              variant={
                overall.tone === 'attention'
                  ? 'warning'
                  : overall.tone === 'positive'
                    ? 'income'
                    : 'neutral'
              }
            >
              {overall.label}
            </Badge>
          }
          actions={<ConnectInstitutionLink from="settings" />}
        />
      )}

      {showConnected ? (
        <ConnectionCreatedBanner
          connectionId={createdConnection?.id ?? locationState?.connectionId ?? null}
          onDismiss={() => setBannerDismissed(true)}
          onViewResult={
            createdConnection
              ? () =>
                  document
                    .getElementById('connection-result-heading')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              : undefined
          }
        />
      ) : null}

      {savedMessage ? (
        <Alert variant="success" role="status">
          {savedMessage}
        </Alert>
      ) : null}

      {integrationQuery.isError ? (
        <Alert variant="danger" role="alert">
          Não foi possível consultar a configuração da integração. Tente atualizar a página.
        </Alert>
      ) : null}

      {connectionsQuery.isError ? (
        <Alert variant="danger" role="alert">
          Não foi possível carregar as conexões.
        </Alert>
      ) : null}

      {createdConnection ? (
        <ConnectionResultSummary
          connection={createdConnection}
          credentialsConfigured={configured}
        />
      ) : null}

      {connectionLimit !== undefined && integration?.connectionLimitCheckedAt ? (
        <ConnectionLimitNotice
          used={connectionCount}
          limit={connectionLimit}
          checkedAt={integration.connectionLimitCheckedAt}
          compact
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDiagnosticOpen(true)
                // Espera o Diagnóstico abrir antes de rolar até a lista de conexões.
                window.setTimeout(() => {
                  document
                    .getElementById('connections-heading')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }, 0)
              }}
            >
              Administrar conexões
            </Button>
          }
        />
      ) : null}

      <ConnectionRows connections={connections} configured={configured} />

      <Card className="p-0">
        <details
          className="group"
          open={diagnosticOpen}
          onToggle={(event) => setDiagnosticOpen(event.currentTarget.open)}
        >
          <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4 marker:content-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus">
            <div>
              <p className="text-section-title font-semibold text-ink">Diagnóstico</p>
              <p className="text-caption text-ink-muted">
                Datas, cobertura, histórico de execuções e credenciais.
              </p>
            </div>
            <ChevronDown
              aria-hidden="true"
              className="size-4 text-ink-muted transition-transform group-open:rotate-180"
            />
          </summary>

          <div className="space-y-6 border-t border-line p-5 pt-4">
            <SyncStatusPanel connections={connections} integrationConfigured={configured} />

            <ConnectionsList
              connections={connections}
              configured={configured}
              connectionLimit={connectionLimit}
            />

            {sourcesQuery.data ? (
              <InvestmentCoverage
                sources={sourcesQuery.data.items}
                connectionNames={
                  new Map(
                    connections.flatMap((connection) =>
                      connection.institutionName
                        ? ([[connection.id, connection.institutionName]] as const)
                        : [],
                    ),
                  )
                }
              />
            ) : null}

            <section aria-labelledby="meu-pluggy-heading" className="space-y-4">
              <div>
                <h3 id="meu-pluggy-heading" className="text-section-title font-semibold text-ink">
                  Configuração Meu Pluggy
                </h3>
                <p className="text-caption text-ink-muted">
                  Acesso avançado às credenciais da aplicação pessoal.
                </p>
              </div>
              <dl className="grid gap-3 text-body-sm sm:grid-cols-2">
                <div>
                  <dt className="text-caption text-ink-muted">Client ID</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {integration?.clientIdMasked ?? 'Não configurado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-muted">Conexões</dt>
                  <dd className="numeric mt-0.5 text-ink">
                    {connectionCount}
                    {connectionLimit !== undefined ? ` de ${connectionLimit}` : ''}
                  </dd>
                </div>
              </dl>
              <div>
                <SectionHeader title="Revisar credenciais" level={3} />
                <div className="mt-3">
                  <AdvancedPluggyCredentialsSection
                    integration={integration}
                    submitLabel="Salvar credenciais"
                    onSaved={() => setSavedMessage('Credenciais validadas e salvas.')}
                  />
                </div>
              </div>
            </section>
          </div>
        </details>
      </Card>
    </div>
  )
}

/** Alias de produto para a página central. */
export { IntegrationSetupPage as ConnectedInstitutionsPage }
