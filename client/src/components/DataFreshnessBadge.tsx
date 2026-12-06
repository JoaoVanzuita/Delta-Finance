import { useEffect, useState } from 'react'

import { RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router'

import { ConnectionQualityDrawer } from '@/features/integration/components/ConnectionQualityDrawer'
import type { Connection } from '@/lib/api/finance'
import { cn } from '@/lib/cn'
import { formatDate, plural } from '@/lib/format'

const THIRTY_SIX_HOURS_MS = 36 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Relógio do selo; atualiza sem chamar função impura durante o render. */
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

const ACTION_STATUSES = new Set([
  'AUTHORIZATION_EXPIRED',
  'CREDENTIAL_FAILURE',
  'ACTION_REQUIRED',
  'ITEM_UNAVAILABLE',
])

export interface FreshnessQuality {
  readonly coverageState?: string | null
  readonly freshnessState?: string | null
  readonly connectionCount?: number
  readonly manualAccountCount?: number
  readonly actionRequiredCount?: number
  readonly temporaryErrorCount?: number
  readonly partialCount?: number
  readonly unknownCount?: number
  readonly errorCount?: number
  readonly importPendingCount?: number
}

export interface DataFreshnessBadgeProps {
  readonly quality: FreshnessQuality
  readonly connections?: readonly Connection[]
  readonly lastSuccessfulSyncAt?: string | null
  /** Instituições do recorte exibido; ausente significa o recorte global. */
  readonly institutionNames?: readonly string[]
  readonly selectionEmpty?: boolean
  readonly loading?: boolean
  readonly error?: boolean
  readonly onRetry?: () => void
}

type Tone = 'neutral' | 'warning' | 'expense'

interface BadgeState {
  readonly label: string
  readonly tone: Tone
  readonly connection?: Connection
  readonly href?: string
}

function connectionName(connection: Connection | undefined): string {
  return connection?.displayName ?? connection?.institutionName ?? 'Conexão'
}

function parseInstant(value: string | null | undefined, now: number): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return null
  // Datas futuras não comprovam atualização.
  if (parsed > now) return null
  return parsed
}

function scopedConnections(
  connections: readonly Connection[],
  institutionNames: readonly string[] | undefined,
): readonly Connection[] {
  if (!institutionNames || institutionNames.length === 0) return connections
  const names = new Set(institutionNames)
  const matched = connections.filter(
    (connection) =>
      names.has(connection.institutionName ?? '') || names.has(connection.displayName ?? ''),
  )
  return matched.length > 0 ? matched : connections
}

function updatedAt(connection: Connection): string | null | undefined {
  return connection.quality?.providerLastUpdatedAt
}

/**
 * Selo de atualização compartilhado por Início e Contas e cartões.
 *
 * A prioridade segue o contrato: ação necessária, atraso acima de 36 h,
 * condição parcial/pendente/erro/desconhecida e, por fim, atualização completa.
 * A idade é a diferença exata entre instantes e as datas civis usam São Paulo.
 */
export function DataFreshnessBadge({
  quality,
  connections = [],
  lastSuccessfulSyncAt,
  institutionNames,
  selectionEmpty = false,
  loading = false,
  error = false,
  onRetry,
}: DataFreshnessBadgeProps) {
  const [qualityId, setQualityId] = useState<string | null>(null)
  const navigate = useNavigate()
  const now = useNow()
  const relevant = scopedConnections(connections, institutionNames)

  const actionConnection = [...relevant]
    .filter(
      (connection) =>
        connection.quality?.actionRequired === true || ACTION_STATUSES.has(connection.status),
    )
    .sort((left, right) => left.id.localeCompare(right.id))[0]

  const stale = [...relevant]
    .map((connection) => {
      const instant = parseInstant(updatedAt(connection), now)
      return { connection, instant }
    })
    .filter(
      (entry): entry is { connection: Connection; instant: number } =>
        entry.instant !== null && now - entry.instant > THIRTY_SIX_HOURS_MS,
    )
    .sort((left, right) => {
      const age = left.instant - right.instant
      return age !== 0 ? age : left.connection.id.localeCompare(right.connection.id)
    })[0]

  const validInstants = relevant
    .map((connection) => {
      const instant = parseInstant(updatedAt(connection), now)
      return instant === null ? null : { connection, instant }
    })
    .filter((entry): entry is { connection: Connection; instant: number } => entry !== null)
    .sort((left, right) => {
      const age = left.instant - right.instant
      return age !== 0 ? age : left.connection.id.localeCompare(right.connection.id)
    })
  const oldest = validInstants[0]

  const manualOnly = (quality.connectionCount ?? 0) === 0 && (quality.manualAccountCount ?? 0) > 0
  const possiblyOutdated = quality.freshnessState === 'POSSIBLY_OUTDATED'
  const partial = (quality.partialCount ?? 0) > 0 || quality.coverageState === 'PARTIAL'
  const pending = (quality.importPendingCount ?? 0) > 0
  const unknown =
    (quality.unknownCount ?? 0) > 0 ||
    (quality.errorCount ?? 0) > 0 ||
    quality.coverageState === 'UNKNOWN' ||
    quality.coverageState === 'ERROR'

  let state: BadgeState

  if (selectionEmpty) {
    state = { label: 'Nenhuma conta selecionada', tone: 'neutral' }
  } else if (error) {
    state = { label: 'Atualização indisponível', tone: 'warning' }
  } else if (loading) {
    state = { label: 'Verificando atualização…', tone: 'neutral' }
  } else if (actionConnection) {
    state = {
      label: `Reconectar ${connectionName(actionConnection)}`,
      tone: 'expense',
      connection: actionConnection,
    }
  } else if ((quality.actionRequiredCount ?? 0) > 0) {
    state = {
      label: 'Reconectar banco',
      tone: 'expense',
      href: '/settings/integration',
    }
  } else if (stale) {
    const age = now - stale.instant
    const days = Math.floor(age / DAY_MS)
    state = {
      label:
        days >= 1
          ? `${connectionName(stale.connection)} sem dados há ${plural(days, 'dia', 'dias')}`
          : `${connectionName(stale.connection)} sem dados`,
      tone: 'warning',
      connection: stale.connection,
    }
  } else if (pending) {
    state = { label: 'Importação pendente', tone: 'warning', href: '/settings/integration' }
  } else if (manualOnly) {
    state = { label: 'Dados manuais', tone: 'neutral' }
  } else if (possiblyOutdated) {
    state = {
      label: 'Dados possivelmente desatualizados',
      tone: 'warning',
      href: '/settings/integration',
    }
  } else if (partial) {
    state = { label: 'Atualização parcial', tone: 'warning', href: '/settings/integration' }
  } else if (unknown || (relevant.length > 0 && !oldest)) {
    state = {
      label: 'Atualização desconhecida',
      tone: 'warning',
      href: '/settings/integration',
    }
  } else if (oldest) {
    const date = formatDate(new Date(oldest.instant).toISOString())
    const today = formatDate(new Date(now).toISOString())
    const yesterday = formatDate(new Date(now - DAY_MS).toISOString())
    state = {
      label:
        date === today
          ? 'Atualizado hoje'
          : date === yesterday
            ? 'Atualizado ontem'
            : `Atualizado em ${date}`,
      tone: 'neutral',
      connection: oldest.connection,
    }
  } else if (lastSuccessfulSyncAt) {
    state = { label: 'Atualização desconhecida', tone: 'warning' }
  } else {
    state = { label: 'Sem dados de atualização', tone: 'neutral' }
  }

  const interactive = Boolean(state.connection || state.href || (error && onRetry))

  const className = cn(
    'inline-flex min-h-11 items-center gap-1 rounded-pill border px-3 py-1 text-caption font-semibold',
    state.tone === 'expense'
      ? 'border-expense/40 bg-expense-soft text-expense'
      : state.tone === 'warning'
        ? 'border-warning/50 bg-warning-soft text-ink'
        : 'border-line bg-surface-muted text-ink-muted',
    interactive
      ? 'hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus'
      : '',
  )

  function open() {
    if (error && onRetry) {
      onRetry()
      return
    }
    if (state.connection) {
      setQualityId(state.connection.id)
      return
    }
    if (state.href) {
      navigate(state.href)
    }
  }

  const label = (
    <>
      <RefreshCw aria-hidden="true" className="size-3.5" />
      {state.label}
    </>
  )

  return (
    <div className="flex flex-wrap items-center gap-2" data-freshness-tone={state.tone}>
      {interactive ? (
        <button type="button" className={className} onClick={open}>
          {label}
        </button>
      ) : (
        <span className={className}>{label}</span>
      )}
      <ConnectionQualityDrawer
        open={Boolean(qualityId)}
        connectionId={qualityId}
        connectionName={connectionName(relevant.find((item) => item.id === qualityId))}
        onClose={() => setQualityId(null)}
      />
    </div>
  )
}
