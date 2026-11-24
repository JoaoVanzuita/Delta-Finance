import { ArrowDownRight, ArrowUpRight, CreditCard, Scale } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import type { DashboardSummary } from '@/features/dashboard/api'
import { MoneyText } from '@/features/dashboard/visibility'
import { cn } from '@/lib/cn'

import { BalanceStatus } from './DashboardStates'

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
                Nenhuma conta de caixa elegível neste recorte
              </p>
              <p className="mt-1 text-caption leading-relaxed text-ink-muted">
                O saldo em contas soma apenas contas ativas em BRL dos tipos banco, caixa e
                carteira. Cartões, dívida, posições de investimento, patrimônio, metas e reservas
                separadas não entram — por isso não exibimos um saldo zerado artificial como se
                houvesse uma conta zerada.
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
              <p className="mt-1 text-caption text-ink-muted">
                Contas ativas em BRL (banco, caixa e carteira), incluindo a conta marcada como
                fronteira de investimento. Não soma cartões, dívida, posições de investimento,
                patrimônio, metas ou reservas separadas.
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
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-body-sm font-semibold text-ink-muted">Resultado do período</h3>
            <Badge variant={positive ? 'income' : negative ? 'expense' : 'neutral'}>
              {positive ? (
                <ArrowUpRight aria-hidden="true" className="size-3" />
              ) : negative ? (
                <ArrowDownRight aria-hidden="true" className="size-3" />
              ) : (
                <Scale aria-hidden="true" className="size-3" />
              )}
              {positive ? 'Positivo' : negative ? 'Negativo' : 'Equilibrado'}
            </Badge>
          </div>

          {emptyPeriod ? (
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
            </dl>
          )}
          <p className="mt-2 text-caption text-ink-muted">
            {accountFiltered ? 'Recorte de contas selecionado. ' : ''}
            Receitas menos despesas efetivadas no período: {periodLabel}. Não é fluxo de caixa nem
            variação de saldo.
          </p>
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
    </section>
  )
}
