import { Link, Navigate, Outlet, useLocation } from 'react-router'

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
      {detail ? (
        <Link
          to={withMonth('/budgets', location.search)}
          className="inline-flex min-h-11 items-center text-body-sm text-primary hover:underline"
        >
          Voltar para Planejar
        </Link>
      ) : null}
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
      {detail ? (
        <Link
          to={withMonth('/wealth', location.search)}
          className="inline-flex min-h-11 items-center text-body-sm text-primary hover:underline"
        >
          Voltar para Patrimônio
        </Link>
      ) : null}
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
