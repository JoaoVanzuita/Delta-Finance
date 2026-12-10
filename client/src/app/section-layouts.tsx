import { Navigate, Outlet, useLocation } from 'react-router'

import { BackLink } from '@/components/ui/v2'
import { isCivilMonth } from '@/lib/month/useMonthParam'

function withMonth(to: string, search: string): string {
  const month = new URLSearchParams(search).get('month')
  return isCivilMonth(month) ? `${to}?month=${month}` : to
}

/**
 * Casca de Planejar (feature 032): a página `/budgets` reúne Orçamento, Contas fixas e Metas.
 * `/recurring` continua como detalhe das regras, com o caminho de volta.
 */
export function PlanningLayout() {
  const location = useLocation()
  const detail = location.pathname !== '/budgets'
  return (
    <div className="space-y-4">
      {detail ? <BackLink to={withMonth('/budgets', location.search)} label="Planejar" /> : null}
      <Outlet />
    </div>
  )
}

/**
 * Casca de Patrimônio (feature 033): `/wealth` é o destino único, sem abas. `/investments` é o
 * detalhe da seção Investimentos e mostra o caminho de volta, com o mês preservado.
 */
export function WealthLayout() {
  const location = useLocation()
  const detail = location.pathname !== '/wealth'
  return (
    <div className="space-y-4">
      {detail ? <BackLink to={withMonth('/wealth', location.search)} label="Patrimônio" /> : null}
      <Outlet />
    </div>
  )
}

/** Alias de `/accounts`: Contas é uma seção de Patrimônio. */
export function AccountsRedirect() {
  const location = useLocation()
  return <Navigate to={`/wealth${location.search}${location.hash || '#contas'}`} replace />
}

/** Alias de `/cards` para a seção Cartões de Patrimônio. */
export function CardsRedirect() {
  const location = useLocation()
  return <Navigate to={`/wealth${location.search}#cartoes`} replace />
}
