import { investmentsApi, type InvestmentIncome, type InvestmentIncomeItem } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table'
import { Tooltip } from '@/components/ui/tooltip'
import { ApiError } from '@/lib/api/problem'
import { cn } from '@/lib/cn'
import { formatMoney, formatPercent, plural } from '@/lib/format'
import { formatDayMonth, formatReferenceDate, incomeTransactionHref } from '../format'
import { INCOME_SOURCE_LABELS } from '../labels'
import { InvestmentIncomeChart } from './InvestmentIncomeChart'

const INCOME_TYPE_LABELS: Record<string, string> = {
  DIVIDEND: 'Dividendo',
  INTEREST: 'Juro/rendimento',
  JCP: 'JCP',
  RENT: 'Aluguel de FII',
  COUPON: 'Cupom',
  OTHER: 'Outro',
}

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

interface InvestmentIncomeSectionProps {
  readonly income: InvestmentIncome
  readonly onCreate: () => void
  readonly onEdit: (item: InvestmentIncomeItem) => void
  readonly onChanged: () => void
}

function hasActions(item: InvestmentIncomeItem): boolean {
  return item.source === 'BANK' ? Boolean(item.transactionId) : Boolean(item.editable && item.id)
}

/** Nome do ativo; só crédito de conta pode ficar sem posição. */
function assetName(entry: {
  readonly investmentId?: string | null
  readonly investmentName?: string | null
}): string {
  if (!entry.investmentId) return 'Posição não identificada'
  return entry.investmentName ?? 'Posição sem nome'
}

function itemKey(item: InvestmentIncomeItem, index: number): string {
  return item.transactionId ?? item.id ?? `provider-${item.date}-${item.investmentId}-${index}`
}

function IncomeSource({ item }: { readonly item: InvestmentIncomeItem }) {
  const label = INCOME_SOURCE_LABELS[item.source] ?? item.source
  if (item.source !== 'BANK') return <>{label}</>
  return (
    <Tooltip label="Também entra nas receitas do Dashboard.">
      <span tabIndex={0} className="underline decoration-dotted underline-offset-4">
        {label}
      </span>
    </Tooltip>
  )
}

/** A decisão de marcar é do servidor; aqui só se formata o crédito apontado. */
function PossibleDuplicateBadge({ item }: { readonly item: InvestmentIncomeItem }) {
  const credit = item.possibleDuplicate
  if (!credit) return null
  const detail = `Há crédito de ${formatMoney(credit.amount, 'BRL')} em ${formatDayMonth(credit.date)} na conta de investimento.`
  return (
    <span className="mt-1 block">
      <Tooltip label={detail}>
        <Badge
          variant="warning"
          role="note"
          tabIndex={0}
          aria-label={`Possível duplicidade. ${detail}`}
        >
          Possível duplicidade
        </Badge>
      </Tooltip>
    </span>
  )
}

/** Proventos da instituição, manuais e da conta; cadastro/edição acontecem em drawer. */
export function InvestmentIncomeSection({
  income,
  onCreate,
  onEdit,
  onChanged,
}: InvestmentIncomeSectionProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const remove = useMutation({
    mutationFn: (id: string) => investmentsApi.deleteInvestmentIncome(id),
    onSuccess: () => {
      setConfirmingId(null)
      setError(null)
      onChanged()
    },
    onError: (caught) => {
      setError(messageFrom(caught, 'Não foi possível excluir o provento.'))
    },
  })

  const empty = income.items.length === 0
  const period = { from: formatReferenceDate(income.from), to: formatReferenceDate(income.to) }

  function actionsFor(item: InvestmentIncomeItem) {
    if (item.source === 'BANK' && item.transactionId) {
      return (
        <Link
          to={incomeTransactionHref(item.transactionId)}
          aria-label={`Abrir lançamento de ${item.code ?? 'posição não identificada'} de ${formatReferenceDate(item.date)}`}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'min-h-11')}
        >
          Abrir lançamento
        </Link>
      )
    }
    if (confirmingId === item.id) {
      return (
        <>
          <Button
            type="button"
            size="sm"
            variant="danger"
            loading={remove.isPending}
            loadingLabel="Excluindo…"
            onClick={() => remove.mutate(item.id ?? '')}
          >
            Confirmar
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmingId(null)}>
            Cancelar
          </Button>
        </>
      )
    }
    return (
      <>
        <Button type="button" size="sm" variant="secondary" onClick={() => onEdit(item)}>
          Editar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setConfirmingId(item.id ?? null)}
        >
          Excluir
        </Button>
      </>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="overline text-ink-muted">Proventos recebidos</p>
          {empty ? null : (
            <>
              <p className="numeric mt-1 text-metric-lg font-semibold text-ink">
                {formatMoney(income.total, 'BRL')}
              </p>
              <p className="mt-1 text-caption text-ink-muted">
                {period.from} a {period.to}
              </p>
            </>
          )}
        </div>
        <Button type="button" onClick={onCreate} leadingIcon={<Plus className="size-4" />}>
          Registrar provento
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-body-sm text-expense">
          {error}
        </p>
      ) : null}

      {empty ? (
        <div className="rounded-card border border-line bg-surface-muted p-4 text-body-sm leading-relaxed text-ink-muted">
          Nenhum provento entre {period.from} e {period.to}.
        </div>
      ) : (
        <>
          <InvestmentIncomeChart byMonth={income.byMonth} />

          <section aria-labelledby="income-by-asset-heading" className="space-y-2">
            <h3 id="income-by-asset-heading" className="text-body-sm font-semibold text-ink">
              Por ativo
            </h3>
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {income.byAsset.map((group) => (
                <li
                  key={group.investmentId ?? group.code ?? 'sem-codigo'}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body-sm font-medium text-ink">
                      {assetName(group)}
                    </span>
                    <span className="text-caption text-ink-muted">
                      {group.code ? `${group.code} · ` : ''}
                      {plural(group.count, 'lançamento', 'lançamentos')} ·{' '}
                      {formatPercent(Number(group.sharePercent), { maximumFractionDigits: 1 })} do
                      período
                    </span>
                  </span>
                  <span className="numeric text-body-sm font-semibold text-ink">
                    {formatMoney(group.amount, 'BRL')}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <Table caption="Proventos de investimento por mês">
            <THead>
              <TR>
                <TH>Mês</TH>
                <TH className="text-right">Proventos</TH>
                <TH className="text-right">Lançamentos</TH>
              </TR>
            </THead>
            <TBody>
              {income.byMonth.map((month) => (
                <TR key={month.month}>
                  <TH scope="row" className="text-left font-medium text-ink">
                    {month.month}
                  </TH>
                  <TD className="numeric text-right text-income">
                    {formatMoney(month.amount, 'BRL')}
                  </TD>
                  <TD className="numeric text-right text-ink-muted">{month.count}</TD>
                </TR>
              ))}
            </TBody>
          </Table>

          <div className="hidden sm:block">
            <Table caption="Proventos de investimento por lançamento">
              <THead>
                <TR>
                  <TH>Data</TH>
                  <TH>Ativo</TH>
                  <TH>Tipo</TH>
                  <TH>Origem</TH>
                  <TH className="text-right">Valor</TH>
                  <TH className="text-right">Ações</TH>
                </TR>
              </THead>
              <TBody>
                {income.items.map((item, index) => (
                  <TR key={itemKey(item, index)}>
                    <TD className="text-ink-muted">{formatReferenceDate(item.date)}</TD>
                    <TD>
                      <span className="block text-ink">{assetName(item)}</span>
                      {item.code ? (
                        <span className="text-caption text-ink-muted">{item.code}</span>
                      ) : null}
                    </TD>
                    <TD>{INCOME_TYPE_LABELS[item.incomeType] ?? item.incomeType}</TD>
                    <TD className="text-caption text-ink-muted">
                      <IncomeSource item={item} />
                      <PossibleDuplicateBadge item={item} />
                    </TD>
                    <TD className="numeric text-right text-ink">
                      {formatMoney(item.amount, 'BRL')}
                    </TD>
                    <TD className="text-right">
                      {hasActions(item) ? (
                        <span className="inline-flex flex-wrap justify-end gap-2">
                          {actionsFor(item)}
                        </span>
                      ) : (
                        <span className="text-caption text-ink-muted">—</span>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <ul className="space-y-2 sm:hidden" aria-label="Proventos por lançamento">
            {income.items.map((item, index) => (
              <li
                key={itemKey(item, index)}
                className="rounded-card border border-line bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-body-sm font-medium break-words text-ink">
                      {assetName(item)}
                      {item.code ? (
                        <span className="ml-1 text-caption text-ink-muted">{item.code}</span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-caption text-ink-muted">
                      {formatReferenceDate(item.date)} ·{' '}
                      {INCOME_TYPE_LABELS[item.incomeType] ?? item.incomeType} ·{' '}
                      <IncomeSource item={item} />
                    </p>
                    <PossibleDuplicateBadge item={item} />
                  </div>
                  <p className="numeric shrink-0 text-body-sm font-semibold text-ink">
                    {formatMoney(item.amount, 'BRL')}
                  </p>
                </div>
                {hasActions(item) ? (
                  <div className="mt-2 flex flex-wrap justify-end gap-2">{actionsFor(item)}</div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
