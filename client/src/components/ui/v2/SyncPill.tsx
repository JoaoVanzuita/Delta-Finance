import { RefreshCw } from 'lucide-react'

import { cn } from '@/lib/cn'

export type SyncStatus = 'fresh' | 'stale' | 'syncing' | 'error'

export interface SyncPillProps {
  readonly status: SyncStatus
  /** Texto curto visível (`há 2 h`, `agora`). */
  readonly label: string
  /** Frase para leitor de tela (`Atualizado há 2 horas`); a ação é acrescentada. */
  readonly description?: string
  /** Sem `onRefresh` o selo é só informativo. */
  readonly onRefresh?: () => void
  readonly className?: string
}

const DOT: Record<Exclude<SyncStatus, 'syncing'>, string> = {
  fresh: 'bg-income',
  stale: 'bg-attention',
  error: 'bg-danger',
}

/** Selo global de atualização: ponto de estado e tempo; tocar atualiza. Um só no app. */
export function SyncPill({ status, label, description, onRefresh, className }: SyncPillProps) {
  const base = cn(
    'inline-flex h-8 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-secondary text-ink-muted',
    onRefresh &&
      'hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
    className,
  )
  const content = (
    <>
      {status === 'syncing' ? (
        <RefreshCw aria-hidden="true" className="size-3.5 animate-spin" />
      ) : (
        <span aria-hidden="true" className={cn('size-[7px] rounded-pill', DOT[status])} />
      )}
      <span>{label}</span>
    </>
  )
  const spoken = description ?? label

  if (!onRefresh) {
    return (
      <span role="status" aria-label={spoken} className={base}>
        {content}
      </span>
    )
  }
  return (
    <button
      type="button"
      aria-label={status === 'syncing' ? `${spoken}. Atualizando` : `${spoken}. Atualizar`}
      aria-busy={status === 'syncing' || undefined}
      disabled={status === 'syncing'}
      onClick={onRefresh}
      className={cn(base, 'h-11')}
    >
      {content}
    </button>
  )
}
