import { Suspense } from 'react'

import { Outlet, useLocation } from 'react-router'

import { RouteLoading } from '@/components/layout/RouteLoading'
import { BackLink } from '@/components/ui/v2/BackLink'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { SettingsNav } from '../components/SettingsNav'

/**
 * Moldura das áreas administrativas.
 *
 * Preferências, Integração, Privacidade e Conta compartilham a navegação
 * secundária, mas preservam título próprio e URL independente. No índice a
 * própria lista é a navegação; no celular a subpágina ganha só o caminho de volta.
 */
export function SettingsLayout() {
  const location = useLocation()
  const mobile = useMediaQuery('(max-width: 767px)', false)
  const isIndex = location.pathname === '/settings'

  return (
    <div className="w-full space-y-6">
      {isIndex ? null : mobile ? (
        <BackLink to="/settings" label="Configurações" />
      ) : (
        <SettingsNav />
      )}
      <Suspense fallback={<RouteLoading />}>
        <Outlet />
      </Suspense>
    </div>
  )
}
