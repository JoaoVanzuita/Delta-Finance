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
 * Casca de Patrimônio (feature 026).
 *
 * Reúne as páginas atuais que o destino absorve: Patrimônio, Contas e cartões e
 * Investimentos. Links reais, com o mês e a aba de Investimentos preservados.
 */
export function WealthLayout() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const month = params.get('month')
  const tab = params.get('tab')
  const monthQuery = isCivilMonth(month) ? `month=${month}` : ''
  const investmentsTab =
    tab === 'summary' || tab === 'positions' || tab === 'contributions' || tab === 'income'
      ? `tab=${tab}`
      : ''
  const investmentsQuery = [monthQuery, investmentsTab].filter(Boolean).join('&')
  return (
    <div className="space-y-6">
      <TabNav label="Seções de patrimônio">
        <TabLink to={`/wealth${monthQuery ? `?${monthQuery}` : ''}`}>Patrimônio</TabLink>
        <TabLink to={`/accounts${monthQuery ? `?${monthQuery}` : ''}`}>Contas e cartões</TabLink>
        <TabLink to={`/investments${investmentsQuery ? `?${investmentsQuery}` : ''}`}>
          Investimentos
        </TabLink>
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
