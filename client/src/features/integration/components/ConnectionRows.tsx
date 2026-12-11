import { useState } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Landmark } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { ListRow, ListSection, SyncPill, type SyncStatus } from '@/components/ui/v2'
import { Sheet } from '@/components/ui/v2/Sheet'
import { connectionsApi, type Connection } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { invalidateIntegrationViews, purgeRecurringViews } from '@/lib/invalidation'
import { ago } from '@/lib/sync-status'

import { connectionJourneyState } from '../journeyState'
import { requiresUserAction } from '../syncLabels'
import type { ConnectionIssueKind } from './ConnectionIssueAction'
import { ConnectionQualityDrawer } from './ConnectionQualityDrawer'
import { ConnectionRemovalDialog } from './ConnectionRemovalDialog'
import { InstitutionConnectionCard } from './InstitutionConnectionCard'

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

function nameOf(connection: Connection | null | undefined): string {
  return connection?.displayName ?? connection?.institutionName ?? 'Instituição não informada'
}

/**
 * Uma lista de conexões, com selo próprio por linha. Tocar na linha abre a folha da
 * conexão, onde ficam consultar, atualizar autorização, renomear e remover.
 */
export function ConnectionRows({ connections, configured }: ConnectionRowsProps) {
  const queryClient = useQueryClient()
  const [openId, setOpenId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [qualityId, setQualityId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const opened = connections.find((connection) => connection.id === openId) ?? null
  const removing = connections.find((connection) => connection.id === removingId) ?? null
  const refresh = () => {
    void invalidateIntegrationViews(queryClient)
  }

  const sync = useMutation({
    mutationFn: (id: string) => connectionsApi.syncConnection(id),
    onSuccess: () => {
      setError(null)
      setMessage('Consulta enfileirada. O resultado aparecerá no histórico.')
      refresh()
    },
    onError: (caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível enfileirar a consulta.',
      )
    },
  })

  const update = useMutation({
    mutationFn: (input: { id: string; itemId: string }) =>
      connectionsApi.updateConnection(input.id, input.itemId),
    onSuccess: () => {
      setError(null)
      setMessage('Autorização validada. O histórico foi reconciliado sem duplicar registros.')
      refresh()
    },
    onError: (caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível validar a nova autorização.',
      )
    },
  })

  const remove = useMutation({
    mutationFn: (input: { id: string; deleteHistory: boolean }) =>
      connectionsApi.removeConnection(input.id, input.deleteHistory),
    onSuccess: (_result, input) => {
      if (input.deleteHistory) purgeRecurringViews(queryClient)
      setRemovingId(null)
      setError(null)
      setMessage(
        input.deleteHistory
          ? 'Conexão e dados importados removidos. Contas manuais, categorias e notas históricas foram preservadas.'
          : 'Conexão desativada. O histórico importado foi preservado e saiu dos saldos correntes.',
      )
      refresh()
    },
    onError: (caught) => {
      setMessage(null)
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível remover a conexão.')
    },
  })

  const busy = sync.isPending || update.isPending || remove.isPending

  function startSync(id: string) {
    setError(null)
    setMessage(null)
    sync.mutate(id)
  }

  function handleIssueAction(connection: Connection, kind: ConnectionIssueKind) {
    if (kind === 'check-coverage') {
      setOpenId(null)
      setQualityId(connection.id)
    } else if (kind === 'check-data' || kind === 'wait') {
      startSync(connection.id)
    }
  }

  const feedback = (
    <>
      {message ? (
        <Alert variant="success" role="status">
          {message}
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      ) : null}
    </>
  )

  return (
    <>
      {opened ? null : feedback}
      <ListSection title="Conexões" variant="section" id="conexoes">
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
                title={nameOf(connection)}
                subtitle={connectionJourneyState(connection, configured).label}
                chevron
                ariaLabel={`Abrir ${nameOf(connection)}`}
                onClick={() => setOpenId(connection.id)}
                value={
                  <SyncPill
                    status={pending ? 'syncing' : reading.status}
                    label={reading.label}
                    description={reading.description}
                  />
                }
              />
            )
          })
        )}
      </ListSection>

      <Sheet
        open={Boolean(opened)}
        onClose={() => setOpenId(null)}
        title={nameOf(opened)}
        size="md"
      >
        {opened ? feedback : null}
        {opened ? (
          <InstitutionConnectionCard
            connection={opened}
            configured={configured}
            busy={busy}
            syncPending={sync.isPending && sync.variables === opened.id}
            updatePending={update.isPending && update.variables?.id === opened.id}
            onSync={() => startSync(opened.id)}
            onOpenQuality={() => {
              setOpenId(null)
              setQualityId(opened.id)
            }}
            onUpdateAuthorization={async (itemId) => {
              await update.mutateAsync({ id: opened.id, itemId })
            }}
            onRemove={() => {
              setError(null)
              setMessage(null)
              setOpenId(null)
              setRemovingId(opened.id)
            }}
            onRename={async (displayName) => {
              const updated = await connectionsApi.renameConnection(opened.id, displayName)
              refresh()
              return updated
            }}
            onResetName={async () => {
              const updated = await connectionsApi.resetConnectionName(opened.id)
              refresh()
              return updated
            }}
            onAction={(kind) => handleIssueAction(opened, kind)}
          />
        ) : null}
      </Sheet>

      <ConnectionQualityDrawer
        open={Boolean(qualityId)}
        connectionId={qualityId}
        connectionName={nameOf(connections.find((connection) => connection.id === qualityId))}
        onClose={() => setQualityId(null)}
      />

      <ConnectionRemovalDialog
        open={Boolean(removing)}
        connection={removing}
        busy={remove.isPending}
        onClose={() => setRemovingId(null)}
        onConfirm={(deleteHistory) => {
          if (removing) remove.mutate({ id: removing.id, deleteHistory })
        }}
      />
    </>
  )
}
