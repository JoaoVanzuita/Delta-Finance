import { Navigate, Outlet, useLocation } from 'react-router'

import { TabLink, TabNav } from '@/components/ui/tabs'
import { isCivilMonth } from '@/lib/month/useMonthParam'

function withMonth(to: string, search: string): string {
  const month = new URLSearchParams(search).get('month')
  return isCivilMonth(month) ? `${to}?month=${month}` : to
}

/**
 * Casca de Planejamento.
 *
 * Orçamento, Contas fixas e Metas continuam em URLs próprias; as abas são links
 * reais e preservam o mês de referência ao alternar.
 */
export function PlanningLayout() {
  const location = useLocation()
  return (
    <div className="space-y-6">
      <TabNav label="Seções de planejamento">
        <TabLink to={withMonth('/budgets', location.search)}>Orçamento</TabLink>
        <TabLink to={withMonth('/recurring', location.search)}>Contas fixas</TabLink>
        <TabLink to={withMonth('/goals', location.search)}>Metas</TabLink>
      </TabNav>
      <Outlet />
    </div>
  )
}

/**
 * Casca de Investimentos.
 *
 * Mantém a página existente (com Resumo, Posições, Proventos e Aportes) e expõe
 * Patrimônio como aba irmã, sem duplicar consultas nem formulários.
 */
export function InvestmentsLayout() {
  return (
    <div className="space-y-6">
      <TabNav label="Seções de investimentos">
        <TabLink to="/investments">Investimentos</TabLink>
        <TabLink to="/wealth">Patrimônio</TabLink>
      </TabNav>
      <Outlet />
    </div>
  )
}

/** Alias transitório de `/cards` para a seção ancorada de Contas e cartões. */
export function CardsRedirect() {
  const location = useLocation()
  return <Navigate to={`/accounts${location.search}#cartoes`} replace />
}
