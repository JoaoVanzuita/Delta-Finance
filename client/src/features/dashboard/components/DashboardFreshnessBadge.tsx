import { useState } from 'react'

import { RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router'

import { ConnectionQualityDrawer } from '@/features/integration/components/ConnectionQualityDrawer'
import type { DashboardSummary } from '@/features/dashboard/api'
import { formatDate } from '@/features/dashboard/format'
import type { Connection, SyncStatus } from '@/lib/api/finance'
import { cn } from '@/lib/cn'
import { plural } from '@/lib/format'

interface DashboardFreshnessBadgeProps {
  readonly summary: DashboardSummary
  readonly syncStatus?: SyncStatus
  readonly syncError?: boolean
  readonly syncLoading?: boolean
  readonly onRetrySync?: () => void
}

const ACTION_STATUSES = new Set([
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ACTION_REQUIRED',
  'ITEM_UNAVAILABLE',
])

function connectionName(connection: Connection | undefined): string {
  return connection?.displayName ?? connection?.institutionName ?? 'Conexão'
}

function hoursSince(value: string | null | undefined): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return null
  return Math.max(0, Math.floor((Date.now() - parsed) / 3_600_000))
}

function daysSince(value: string | null | undefined): number | null {
  const hours = hoursSince(value)
  return hours === null ? null : Math.floor(hours / 24)
}

function updatedLabel(lastSuccessfulSyncAt: string | null | undefined): string | null {
  if (!lastSuccessfulSyncAt) return null
  const date = formatDate(lastSuccessfulSyncAt)
  const today = formatDate(new Date().toISOString())
  const yesterday = formatDate(new Date(Date.now() - 86_400_000).toISOString())
  if (date === today) return 'Atualizado hoje'
  if (date === yesterday) return 'Atualizado ontem'
  return null
}

/**
 * Selo compacto de atualização do Início.
 *
 * Substitui referência, frescor e cobertura como legenda técnica. Prioriza ação necessária,
 * conexão atrasada e, por fim, o estado de atualização; o clique abre a qualidade da conexão
 * correspondente quando existe uma, ou leva às conexões quando a ação é global.
 */
export function DashboardFreshnessBadge({
  summary,
  syncStatus,
  syncError = false,
  syncLoading = false,
  onRetrySync,
}: DashboardFreshnessBadgeProps) {
  const [qualityId, setQualityId] = useState<string | null>(null)
  const navigate = useNavigate()
  const connections = syncStatus?.connections ?? []
  const actionConnection = connections.find((connection) => ACTION_STATUSES.has(connection.status))
  const staleConnection = connections.find((connection) => {
    const hours = hoursSince(connection.lastSyncAt)
    return hours !== null && hours > 36
  })
  const manualOnly =
    summary.balanceQuality.connectionCount === 0 && summary.balanceQuality.manualAccountCount > 0
  const updated = updatedLabel(summary.lastSuccessfulSyncAt)
  const partial = summary.balanceQuality.coverageState === 'PARTIAL'
  const unknown =
    summary.balanceQuality.coverageState === 'UNKNOWN' ||
    summary.balanceQuality.coverageState === 'ERROR'

  let label: string
  let tone: 'neutral' | 'warning' | 'expense' = 'neutral'
  let connection: Connection | undefined
  let href: string | undefined

  if (syncError) {
    label = 'Atualização indisponível'
    tone = 'warning'
  } else if (syncLoading) {
    label = 'Verificando atualização…'
  } else if (actionConnection) {
    label = `Reconectar ${connectionName(actionConnection)}`
    tone = 'expense'
    connection = actionConnection
  } else if (summary.balanceQuality.actionRequiredCount > 0) {
    label = 'Reconectar banco'
    tone = 'expense'
    href = '/settings/integration'
  } else if (staleConnection) {
    const days = daysSince(staleConnection.lastSyncAt)
    label =
      days && days >= 1
        ? `${connectionName(staleConnection)} sem dados há ${plural(days, 'dia', 'dias')}`
        : `${connectionName(staleConnection)} sem dados`
    tone = 'warning'
    connection = staleConnection
  } else if (summary.balanceQuality.freshnessState === 'POSSIBLY_OUTDATED') {
    label = 'Dados possivelmente desatualizados'
    tone = 'warning'
  } else if (manualOnly) {
    label = 'Dados manuais'
  } else if (partial) {
    label = 'Atualização parcial'
    tone = 'warning'
  } else if (unknown) {
    label = 'Atualização desconhecida'
    tone = 'warning'
  } else {
    label = updated ?? 'Atualizado'
  }

  const interactive = Boolean(connection || href || (syncError && onRetrySync))
  const className = cn(
    'inline-flex min-h-11 items-center gap-1 rounded-pill border px-3 py-1 text-caption font-semibold',
    tone === 'expense'
      ? 'border-expense/40 bg-expense-soft text-expense'
      : tone === 'warning'
        ? 'border-warning/50 bg-warning-soft text-ink'
        : 'border-line bg-surface-muted text-ink-muted',
    interactive
      ? 'hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
      : '',
  )

  function open() {
    if (syncError && onRetrySync) {
      onRetrySync()
      return
    }
    if (connection) {
      setQualityId(connection.id)
      return
    }
    if (href) {
      navigate(href)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {interactive ? (
        <button type="button" className={className} onClick={open}>
          <RefreshCw aria-hidden="true" className="size-3.5" />
          {label}
        </button>
      ) : (
        <span className={className}>
          <RefreshCw aria-hidden="true" className="size-3.5" />
          {label}
        </span>
      )}
      <ConnectionQualityDrawer
        open={Boolean(qualityId)}
        connectionId={qualityId}
        connectionName={connectionName(connections.find((item) => item.id === qualityId))}
        onClose={() => setQualityId(null)}
      />
    </div>
  )
}
