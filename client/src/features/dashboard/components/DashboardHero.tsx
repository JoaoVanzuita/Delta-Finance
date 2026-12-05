import { CreditCard } from 'lucide-react'
import { Link } from 'react-router'

import type { DashboardSummary } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'
import { cn } from '@/lib/cn'

import { BalanceStatus } from './DashboardStates'
import { DashboardOpenInvoices } from './DashboardOpenInvoices'

interface DashboardHeroProps {
  readonly summary: DashboardSummary
  readonly periodLabel: string
  /** Existe filtro de conta ativo; o rótulo do saldo deixa o recorte explícito. */
  readonly accountFiltered?: boolean
  /** Sem movimentações no período: não exibir resultado como R$ 0,00 artificial. */
  readonly emptyPeriod?: boolean
  /** Existe filtro avançado ativo. */
  readonly filtered?: boolean
  /** Nenhuma conta de caixa elegível compõe o saldo do recorte. */
  readonly noEligibleBalanceAccounts?: boolean
  /** Cobertura de despesas UNKNOWN: não exibir despesas nem resultado numéricos. */
  readonly expenseUnknown?: boolean
  /** Cobertura de despesas PARTIAL: qualificar uma vez os valores observados. */
  readonly expensePartial?: boolean
}

/**
 * Primeira dobra: saldo em contas como âncora, composição compacta do resultado e
 * status de confiança (referência, frescor e cobertura). Nenhum total é recalculado.
 */
export function DashboardHero({
  summary,
  periodLabel,
  accountFiltered = false,
  emptyPeriod = false,
  filtered = false,
  noEligibleBalanceAccounts = false,
  expenseUnknown = false,
  expensePartial = false,
}: DashboardHeroProps) {
  const quality = summary.balanceQuality
  const result = Number(summary.periodResult)
  const positive = result > 0
  const negative = result < 0
  const balanceLabel = accountFiltered ? 'Saldo em contas selecionadas' : 'Saldo em contas'

  return (
    <section
      data-dashboard-block="hero"
      aria-labelledby="balance-heading"
      className="rounded-panel border border-line bg-surface px-5 py-6 shadow-[var(--shadow-card)] sm:px-7"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
        <div className="min-w-0">
          <h2 id="balance-heading" className="text-body-sm font-semibold text-ink-muted">
            {balanceLabel}
          </h2>
          {noEligibleBalanceAccounts ? (
            <div className="mt-3 rounded-control border border-dashed border-line-strong bg-surface-muted p-3">
              <p className="text-body-sm font-semibold text-ink">
                Nenhuma conta ativa em BRL atende ao filtro
              </p>
              <p className="mt-1 text-caption leading-relaxed text-ink-muted">
                O saldo não é exibido como zero porque nenhuma conta elegível atende a este filtro.
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-caption">
                <Link
                  to="/accounts/new"
                  className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                >
                  Criar conta manual
                </Link>
                <Link
                  to="/settings/integration"
                  className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                >
                  Revisar conexões
                </Link>
              </div>
            </div>
          ) : (
            <>
              <p className="numeric mt-2 text-metric-xl font-bold tracking-tight text-ink">
                <MoneyText value={summary.currentBalance} />
              </p>
              <div className="mt-4 border-t border-line pt-3">
                <BalanceStatus referenceAt={summary.currentBalanceReferenceAt} quality={quality} />
              </div>

              <details className="mt-3 text-caption text-ink-muted">
                <summary className="min-h-11 cursor-pointer rounded-control py-2 font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  O que entra neste saldo?
                </summary>
                <ul className="mt-1 list-disc space-y-1 pl-5 leading-relaxed">
                  <li>Entram: contas ativas em BRL dos tipos banco, caixa e carteira.</li>
                  <li>
                    Entra também a conta de caixa marcada como fronteira de investimento; a marcação
                    não altera o saldo.
                  </li>
                  <li>
                    Não entram: cartões e dívida, posições de investimento, patrimônio, metas ou
                    reservas separadas somadas por fora.
                  </li>
                </ul>
              </details>
            </>
          )}
        </div>

        <div className="min-w-0 lg:border-l lg:border-line lg:pl-8">
          <h3 className="text-body-sm font-semibold text-ink-muted">Resultado do período</h3>

          {emptyPeriod && !expenseUnknown ? (
            <p className="mt-3 rounded-control border border-dashed border-line-strong p-3 text-body-sm text-ink-muted">
              {filtered ? 'Sem resultado para estes filtros.' : 'Sem movimentações no período.'} O
              saldo em contas continua disponível.
            </p>
          ) : (
            <dl className="mt-3 divide-y divide-line">
              <div className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-body-sm text-ink-muted">Receitas</dt>
                <dd className="numeric text-body-sm font-semibold text-income">
                  <MoneyText value={summary.income} />
                </dd>
              </div>
              {!expenseUnknown ? (
                <>
                  <div className="flex items-baseline justify-between gap-3 py-2">
                    <dt className="text-body-sm text-ink-muted">Despesas</dt>
                    <dd className="numeric text-body-sm font-semibold text-expense">
                      <MoneyText value={summary.expenses} />
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="text-body-sm font-semibold text-ink">Resultado líquido</dt>
                    <dd
                      className={cn(
                        'numeric text-metric-sm font-bold',
                        positive ? 'text-income' : negative ? 'text-expense' : 'text-ink',
                      )}
                    >
                      <MoneyText value={summary.periodResult} />
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>
          )}
          {expenseUnknown ? (
            <p className="mt-3 text-caption leading-relaxed text-ink-muted">
              Despesas e resultado dependem da cobertura das fontes deste período.{' '}
              <Link
                to="/settings/integration"
                className="font-semibold text-action underline underline-offset-4"
              >
                Abrir conexões
              </Link>
            </p>
          ) : null}
          {expensePartial ? (
            <p className="mt-2 text-caption font-semibold text-ink">Dados parciais</p>
          ) : null}
          <p className="mt-2 text-caption text-ink-muted">{periodLabel}</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3 text-caption text-ink-muted">
        <CreditCard aria-hidden="true" className="size-4 shrink-0" />
        <span>Dívida de cartões (separada do saldo):</span>
        <MoneyText
          value={summary.cardOutstandingBalance}
          className="numeric font-semibold text-expense"
        />
        <Link
          to="/cards"
          className="font-semibold text-action underline underline-offset-4 hover:text-action-hover"
        >
          Acompanhar cartões
        </Link>
      </div>
      <DashboardOpenInvoices invoices={summary.openInvoices ?? []} />
    </section>
  )
}
