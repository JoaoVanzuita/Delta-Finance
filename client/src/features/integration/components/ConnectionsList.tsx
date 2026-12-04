import { useState } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { ApiError } from '@/lib/api/problem'
import { plural } from '@/lib/format'
import { invalidateIntegrationViews, purgeRecurringViews } from '@/lib/invalidation'

import { connectionsApi, type Connection, type ReservedBalanceTreatment } from '@/lib/api/finance'
import { ConnectionQualityDrawer } from './ConnectionQualityDrawer'
import { ConnectionRemovalDialog } from './ConnectionRemovalDialog'
import type { ConnectionIssueKind } from './ConnectionIssueAction'
import { InstitutionConnectionCard } from './InstitutionConnectionCard'

interface ConnectionsListProps {
  readonly connections: readonly Connection[]
  readonly configured: boolean
  readonly connectionLimit?: number
  readonly onReviewCredentials?: () => void
}

/**
 * Lista de instituições conectadas.
 *
 * Ações seguras (sincronizar, atualizar autorização, renomear) ficam separadas
 * da remoção. O cartão e o diálogo de remoção são componentes próprios; a lista
 * orquestra mutações, cache e refetch.
 */
export function ConnectionsList({
  connections,
  configured,
  connectionLimit,
  onReviewCredentials,
}: ConnectionsListProps) {
  const queryClient = useQueryClient()
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [qualityId, setQualityId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const removing = connections.find((connection) => connection.id === removingId) ?? null

  const refresh = () => {
    void invalidateIntegrationViews(queryClient)
  }

  const sync = useMutation({
    mutationFn: (id: string) => connectionsApi.syncConnection(id),
    onSuccess: () => {
      setError(null)
      setMessage(
        'Consulta enfileirada. O resultado aparecerá no histórico; isso não atualiza a instituição de origem.',
      )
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

  const treatment = useMutation({
    mutationFn: (input: { id: string; treatment: ReservedBalanceTreatment }) =>
      connectionsApi.updateConnectionReservedBalanceTreatment(input.id, input.treatment),
    onSuccess: () => {
      setError(null)
      setMessage('Tratamento padrão de saldos reservados atualizado.')
      refresh()
    },
    onError: (caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível atualizar o tratamento dos saldos reservados.',
      )
    },
  })

  const busy = sync.isPending || update.isPending || remove.isPending || treatment.isPending

  async function renameConnection(id: string, displayName: string) {
    const updated = await connectionsApi.renameConnection(id, displayName)
    refresh()
    return updated
  }

  async function resetConnectionName(id: string) {
    const updated = await connectionsApi.resetConnectionName(id)
    refresh()
    return updated
  }

  function handleIssueAction(connection: Connection, kind: ConnectionIssueKind) {
    if (kind === 'review-credentials') {
      onReviewCredentials?.()
      return
    }
    if (kind === 'check-coverage') {
      setQualityId(connection.id)
      return
    }
    if (kind === 'check-data' || kind === 'wait') {
      setError(null)
      setMessage(null)
      sync.mutate(connection.id)
    }
  }

  return (
    <section aria-labelledby="connections-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="connections-heading" className="text-section-title font-semibold text-ink">
            Conexões
          </h2>
        </div>
        <Badge variant={configured ? 'neutral' : 'warning'}>
          {connectionLimit !== undefined
            ? `${connections.length} de ${connectionLimit} conexões`
            : plural(connections.length, 'conexão', 'conexões')}
        </Badge>
      </div>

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

      {configured && connections.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong bg-surface p-6">
          <p className="text-body-sm font-medium text-ink">Nenhuma conexão configurada</p>
          <p className="mt-1 max-w-prose text-body-sm text-ink-muted">
            Use “Conectar instituição” para autorizar uma instituição no Meu Pluggy e informar o
            código da conexão.
          </p>
        </div>
      ) : null}

      {connections.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {connections.map((connection) => (
            <li key={connection.id}>
              <InstitutionConnectionCard
                connection={connection}
                configured={configured}
                busy={busy}
                syncPending={sync.isPending && sync.variables === connection.id}
                updatePending={update.isPending && update.variables?.id === connection.id}
                onSync={() => {
                  setError(null)
                  setMessage(null)
                  sync.mutate(connection.id)
                }}
                onOpenQuality={() => {
                  setError(null)
                  setMessage(null)
                  setQualityId(connection.id)
                }}
                onUpdateAuthorization={async (itemId) => {
                  await update.mutateAsync({ id: connection.id, itemId })
                }}
                onRemove={() => {
                  setError(null)
                  setMessage(null)
                  setRemovingId(connection.id)
                }}
                onRename={(displayName) => renameConnection(connection.id, displayName)}
                onResetName={() => resetConnectionName(connection.id)}
                onTreatment={(value) => treatment.mutate({ id: connection.id, treatment: value })}
                onAction={(kind) => handleIssueAction(connection, kind)}
              />
            </li>
          ))}
        </ul>
      ) : null}

      <ConnectionQualityDrawer
        open={Boolean(qualityId)}
        connectionId={qualityId}
        connectionName={
          connections.find((connection) => connection.id === qualityId)?.displayName ??
          connections.find((connection) => connection.id === qualityId)?.institutionName ??
          'Conexão'
        }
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
    </section>
  )
}
