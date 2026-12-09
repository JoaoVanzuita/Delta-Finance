import { Suspense, useEffect, useRef } from 'react'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, Outlet } from 'react-router'

import { AppShell } from '@/components/layout/AppShell'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { RouteLoading } from '@/components/layout/RouteLoading'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SessionExpiredBanner } from '@/features/auth/components/SessionExpiredBanner'
import { useSession } from '@/features/auth/hooks/useSession'
import { syncApi } from '@/lib/api/finance'
import { invalidateDashboard } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'
import { ProtectedRoute } from './ProtectedRoute'

/** Sessão carregando: evita piscar a Home pública para quem já está autenticado. */
function SessionLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="py-10 text-body-sm text-ink-muted">
      {label}
    </div>
  )
}

/**
 * `/` público para visitantes e atalho para o Dashboard quando há sessão.
 * Preserva a Home pública independente para quem não entrou.
 */
export function HomeRoute() {
  const { data: user, isLoading, isError, refetch } = useSession()

  if (isLoading) {
    return <SessionLoading label="Carregando sua sessão…" />
  }
  if (isError) {
    // Sessão desconhecida não é o mesmo que visitante anônimo.
    return (
      <section className="mx-auto max-w-md space-y-3 py-10">
        <Alert variant="danger" title="Não foi possível carregar sua sessão">
          <p>Ocorreu uma falha temporária. Tente novamente.</p>
        </Alert>
        <Button onClick={() => void refetch()}>Tentar novamente</Button>
      </section>
    )
  }
  if (user) {
    return <Navigate to="/dashboard" replace />
  }
  return <HomePage />
}

/** 404 usa o layout correspondente ao estado da sessão. */
export function NotFoundRoute() {
  const { data: user, isLoading } = useSession()
  if (isLoading) {
    return (
      <PublicLayout>
        <NotFoundPage />
      </PublicLayout>
    )
  }
  if (user) {
    return (
      <AppShell>
        <NotFoundPage authenticated />
      </AppShell>
    )
  }
  return (
    <PublicLayout>
      <NotFoundPage />
    </PublicLayout>
  )
}

/** Rotas autenticadas: proteção + AppShell com navegação agrupada. */
export function AuthenticatedLayout() {
  return (
    <ProtectedRoute>
      <AuthenticatedShell />
    </ProtectedRoute>
  )
}

/**
 * Shell autenticado.
 *
 * `syncStatus` usa a query key e o cache existentes (30 s). Falha ou ausência do
 * status resulta em contador zero, sem bloquear a navegação.
 */
function AuthenticatedShell() {
  const queryClient = useQueryClient()
  const syncStatusQuery = useQuery({
    queryKey: queryKeys.syncStatus,
    queryFn: syncApi.syncStatus,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const pendingInternalMatches = syncStatusQuery.data?.pendingInternalMatches ?? 0
  const syncSignature = (syncStatusQuery.data?.connections ?? [])
    .map((connection) => `${connection.id}:${connection.lastSyncAt ?? ''}`)
    .join('|')
  const previousSyncSignature = useRef<string | null>(null)

  useEffect(() => {
    if (!syncStatusQuery.data) return
    if (previousSyncSignature.current == null) {
      previousSyncSignature.current = syncSignature
      return
    }
    if (previousSyncSignature.current !== syncSignature) {
      previousSyncSignature.current = syncSignature
      // Um sync externo concluído muda os fatos do Dashboard e do orçamento.
      void invalidateDashboard(queryClient)
    }
  }, [queryClient, syncSignature, syncStatusQuery.data])

  return (
    <AppShell
      actionCounts={{ '/transactions': pendingInternalMatches }}
      sync={syncStatusQuery.data}
    >
      <SessionExpiredBanner />
      <Suspense fallback={<RouteLoading />}>
        <Outlet />
      </Suspense>
    </AppShell>
  )
}
