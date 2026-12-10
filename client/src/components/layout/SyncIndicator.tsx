import { useQueryClient } from '@tanstack/react-query'

import { SyncPill, type SyncStatus as PillStatus } from '@/components/ui/v2'
import type { SyncStatus } from '@/lib/api/finance'
import { ago, refreshSyncState } from '@/lib/sync-status'

interface Reading {
  readonly status: PillStatus
  readonly label: string
  readonly description: string
}

/** Traduz o estado de sincronização em selo; `null` quando não há conexão bancária. */
export function readSync(data: SyncStatus | undefined, now = Date.now()): Reading | null {
  const connections = data?.connections ?? []
  if (connections.length === 0) return null

  const syncing = (data?.pendingJobs ?? 0) > 0 || connections.some((c) => c.status === 'SYNCING')
  if (syncing) {
    return { status: 'syncing', label: 'Atualizando', description: 'Atualizando os dados' }
  }
  const state = data?.overallQuality?.state
  if (state === 'ACTION_REQUIRED' || state === 'TEMPORARY_ERROR') {
    return {
      status: 'error',
      label: 'Atenção',
      description: 'Uma conexão precisa de atenção',
    }
  }
  const times = connections
    .map((c) => (c.lastSyncAt ? Date.parse(c.lastSyncAt) : Number.NaN))
    .filter((time) => !Number.isNaN(time))
  const last = times.length > 0 ? Math.max(...times) : null
  const label = last == null ? 'sem dados' : ago(last, now)
  const stale = state === 'POSSIBLY_OUTDATED' || state === 'UNKNOWN' || last == null
  return {
    status: stale ? 'stale' : 'fresh',
    label,
    description:
      last == null ? 'Ainda sem atualização' : `Atualizado ${label === 'agora' ? 'agora' : label}`,
  }
}

/** Único selo de atualização do app; tocar recarrega o estado de sincronização e o Início. */
export function SyncIndicator({ data }: { readonly data?: SyncStatus }) {
  const queryClient = useQueryClient()
  const reading = readSync(data)
  if (!reading) return null
  return (
    <SyncPill
      status={reading.status}
      label={reading.label}
      description={reading.description}
      onRefresh={() => refreshSyncState(queryClient)}
    />
  )
}
