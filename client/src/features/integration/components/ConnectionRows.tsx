import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Landmark } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { ListRow, ListSection, SyncPill, type SyncStatus } from '@/components/ui/v2'
import { connectionsApi, type Connection } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { invalidateIntegrationViews } from '@/lib/invalidation'
import { ago } from '@/lib/sync-status'

import { connectionJourneyState } from '../journeyState'
import { requiresUserAction } from '../syncLabels'

interface ConnectionReading {
  readonly status: SyncStatus
  readonly label: string
  readonly description: string
}

/**
 * Selo de uma conexão. Mesma linguagem do selo global (`fresh`, `stale`, `syncing`,
 * `error`), calculada só com fatos da própria conexão.
 */
function connectionSyncReading(connection: Connection, now = Date.now()): ConnectionReading {
  const quality = connection.quality
  if (connection.status === 'SYNCING' || quality?.state === 'IMPORT_PENDING') {
    return { status: 'syncing', label: 'Atualizando', description: 'Atualizando os dados' }
  }
  if (
    requiresUserAction(connection.status) ||
    connection.status === 'ITEM_UNAVAILABLE' ||
    quality?.state === 'ACTION_REQUIRED' ||
    quality?.state === 'TEMPORARY_ERROR'
  ) {
    return { status: 'error', label: 'Atenção', description: 'Esta conexão precisa de atenção' }
  }
  const last = quality?.lastImportCompletedAt ? Date.parse(quality.lastImportCompletedAt) : NaN
  if (Number.isNaN(last)) {
    return { status: 'stale', label: 'sem dados', description: 'Ainda sem atualização' }
  }
  const label = ago(last, now)
  const stale =
    quality?.state === 'POSSIBLY_OUTDATED' || quality?.state === 'UNKNOWN' || !quality?.state
  return {
    status: stale ? 'stale' : 'fresh',
    label,
    description: `Atualizado ${label}`,
  }
}

interface ConnectionRowsProps {
  readonly connections: readonly Connection[]
  readonly configured: boolean
}

/**
 * Uma linha por instituição, com selo próprio. Tocar no selo enfileira a consulta
 * dessa conexão (`POST /connections/{id}/sync`), a mesma ação do cartão de Diagnóstico.
 */
export function ConnectionRows({ connections, configured }: ConnectionRowsProps) {
  const queryClient = useQueryClient()
  const sync = useMutation({
    mutationFn: (id: string) => connectionsApi.syncConnection(id),
    onSettled: () => {
      void invalidateIntegrationViews(queryClient)
    },
  })
  const failed = sync.isError
    ? sync.error instanceof ApiError
      ? sync.error.message
      : 'Não foi possível enfileirar a consulta.'
    : null

  return (
    <>
      {failed ? (
        <Alert variant="danger" role="alert">
          {failed}
        </Alert>
      ) : null}
      <ListSection title="Instituições" variant="section">
        {connections.length === 0 ? (
          <li className="list-none px-4 py-4 text-copy text-ink-muted">
            Nenhuma instituição conectada.
          </li>
        ) : (
          connections.map((connection) => {
            const reading = connectionSyncReading(connection)
            const pending = sync.isPending && sync.variables === connection.id
            return (
              <ListRow
                key={connection.id}
                icon={<Landmark />}
                tone="blue"
                title={
                  connection.displayName ??
                  connection.institutionName ??
                  'Instituição não informada'
                }
                subtitle={connectionJourneyState(connection, configured).label}
                value={
                  <SyncPill
                    status={pending ? 'syncing' : reading.status}
                    label={reading.label}
                    description={reading.description}
                    onRefresh={() => sync.mutate(connection.id)}
                  />
                }
              />
            )
          })
        )}
      </ListSection>
    </>
  )
}
