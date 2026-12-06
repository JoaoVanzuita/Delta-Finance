import { CreditCard } from 'lucide-react'
import { Link } from 'react-router'

import type { DashboardSummary } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'

import { DashboardOpenInvoices } from './DashboardOpenInvoices'

interface DashboardCurrentPositionsProps {
  readonly summary: DashboardSummary
  readonly noEligibleBalanceAccounts?: boolean
}

/**
 * Linha secundária: saldo e dívida atuais, com as faturas abertas do recorte.
 *
 * Os valores são posições de hoje mesmo quando o mês exibido é antigo; por isso o rótulo diz
 * “atual”. Nenhuma posição é somada ao resultado do mês.
 */
export function DashboardCurrentPositions({
  summary,
  noEligibleBalanceAccounts = false,
}: DashboardCurrentPositionsProps) {
  return (
    <section
      data-dashboard-block="current-positions"
      aria-labelledby="current-positions-heading"
      className="rounded-panel border border-line bg-surface-muted px-4 py-3 sm:px-5"
    >
      <h2 id="current-positions-heading" className="text-body-sm font-semibold text-ink-muted">
        Saldo e cartões
      </h2>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-2 text-body-sm">
        <p className="flex flex-wrap items-baseline gap-2">
          <span className="text-ink-muted">Saldo atual em contas</span>
          {noEligibleBalanceAccounts ? (
            <span className="font-medium text-ink">
              Nenhuma conta ativa em BRL atende ao filtro
            </span>
          ) : (
            <MoneyText
              value={summary.currentBalance}
              className="numeric text-metric-sm font-bold text-ink"
            />
          )}
        </p>
        <p className="flex flex-wrap items-baseline gap-2">
          <CreditCard aria-hidden="true" className="size-4 text-ink-muted" />
          <span className="text-ink-muted">Dívida atual de cartões</span>
          <MoneyText
            value={summary.cardOutstandingBalance}
            className="numeric font-semibold text-expense"
          />
        </p>
        <Link
          to="/cards"
          className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
        >
          Acompanhar cartões
        </Link>
      </div>
      <DashboardOpenInvoices invoices={summary.openInvoices ?? []} />
      {noEligibleBalanceAccounts ? (
        <p className="mt-2 text-caption text-ink-muted">
          O saldo não é exibido como zero porque nenhuma conta elegível atende a este filtro.{' '}
          <Link
            to="/accounts/new"
            className="font-semibold text-action underline underline-offset-4"
          >
            Criar conta manual
          </Link>
        </p>
      ) : null}
    </section>
  )
}
