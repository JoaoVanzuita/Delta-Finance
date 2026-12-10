import type { QueryClient } from '@tanstack/react-query'

import { invalidateDashboard } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Tempo relativo curto para selos de sincronização (`agora`, `há 2 h`). */
export function ago(lastSyncAt: number, now: number): string {
  const elapsed = Math.max(0, now - lastSyncAt)
  if (elapsed < MINUTE) return 'agora'
  if (elapsed < HOUR) return `há ${Math.floor(elapsed / MINUTE)} min`
  if (elapsed < DAY) return `há ${Math.floor(elapsed / HOUR)} h`
  return `há ${Math.floor(elapsed / DAY)} d`
}

/**
 * Recarrega o estado de sincronização e o Início. É a ação do selo do cabeçalho e
 * também a etapa final do puxar-para-atualizar em Configurações.
 */
export function refreshSyncState(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.syncStatus })
  void invalidateDashboard(queryClient)
}
