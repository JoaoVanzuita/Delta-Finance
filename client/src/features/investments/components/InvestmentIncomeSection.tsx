import {
  investmentsApi,
  type InvestmentHolding,
  type InvestmentIncome,
  type InvestmentIncomeItem,
} from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { ListRow, ListSection, Money } from '@/components/ui/v2'
import { Sheet } from '@/components/ui/v2/Sheet'
import { ApiError } from '@/lib/api/problem'
import { formatPercent, plural } from '@/lib/format'
import { formatReferenceDate, incomeTransactionHref, monthLabel } from '../format'
import { INCOME_SOURCE_LABELS } from '../labels'
import { InvestmentIncomeChart } from './InvestmentIncomeChart'
import { InvestmentIncomeForm } from './InvestmentIncomeForm'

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
  readonly holdings: readonly InvestmentHolding[]
  readonly onChanged: () => void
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

function groupByMonth(items: readonly InvestmentIncomeItem[]) {
  const groups = new Map<string, InvestmentIncomeItem[]>()
  for (const item of items) {
    const key = item.date.slice(0, 7)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()]
}

/** Proventos como seção da página: total, gráfico mensal, por ativo e lançamentos por mês. */
export function InvestmentIncomeSection({
  income,
  holdings,
  onChanged,
}: InvestmentIncomeSectionProps) {
  const [form, setForm] = useState<'new' | InvestmentIncomeItem | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = useMutation({
    mutationFn: (id: string) => investmentsApi.deleteInvestmentIncome(id),
    onSuccess: () => {
      close()
      onChanged()
    },
    onError: (caught) => {
      setError(messageFrom(caught, 'Não foi possível excluir o provento.'))
    },
  })

  function close() {
    setForm(null)
    setConfirming(false)
    setError(null)
  }

  const empty = income.items.length === 0
  const from = formatReferenceDate(income.from)
  const to = formatReferenceDate(income.to)
  const editing = form !== null && form !== 'new' ? form : null

  function rowFor(item: InvestmentIncomeItem, index: number) {
    const source = INCOME_SOURCE_LABELS[item.source] ?? item.source
    const type = INCOME_TYPE_LABELS[item.incomeType] ?? item.incomeType
    const subtitle = [
      formatReferenceDate(item.date),
      type,
      source,
      item.possibleDuplicate ? 'Possível duplicidade' : null,
    ]
      .filter(Boolean)
      .join(' · ')
    const key = itemKey(item, index)
    const common = {
      title: assetName(item),
      subtitle,
      value: <Money value={item.amount} bare tone="income" />,
    }
    if (item.source === 'BANK' && item.transactionId) {
      return (
        <ListRow
          key={key}
          {...common}
          href={incomeTransactionHref(item.transactionId)}
          chevron
          ariaLabel={`Abrir lançamento de ${item.code ?? 'posição não identificada'} de ${formatReferenceDate(item.date)}`}
        />
      )
    }
    if (item.source !== 'BANK' && item.editable && item.id) {
      return <ListRow key={key} {...common} chevron onClick={() => setForm(item)} />
    }
    return <ListRow key={key} {...common} />
  }

  return (
    <>
      <ListSection
        id="proventos"
        title="Proventos · 12 meses"
        total={empty ? undefined : <Money value={income.total} bare tone="income" />}
        action={{ label: 'Registrar', onClick: () => setForm('new') }}
        empty={empty ? `Nenhum provento entre ${from} e ${to}.` : undefined}
        status={empty ? undefined : <InvestmentIncomeChart byMonth={income.byMonth} />}
      />

      {empty ? null : (
        <>
          <ListSection title="Por ativo" variant="group" headingLevel={3}>
            {income.byAsset.map((group) => (
              <ListRow
                key={group.investmentId ?? group.code ?? 'sem-codigo'}
                title={assetName(group)}
                subtitle={`${group.code ? `${group.code} · ` : ''}${plural(group.count, 'lançamento', 'lançamentos')} · ${formatPercent(Number(group.sharePercent), { maximumFractionDigits: 1 })} do período`}
                value={<Money value={group.amount} bare tone="income" />}
              />
            ))}
          </ListSection>

          {groupByMonth(income.items).map(([month, items]) => (
            <ListSection
              key={month}
              title={monthLabel(month)}
              variant="group"
              headingLevel={3}
              total={
                <Money
                  value={income.byMonth.find((entry) => entry.month === month)?.amount}
                  bare
                  tone="income"
                />
              }
            >
              {items.map((item, index) => rowFor(item, index))}
            </ListSection>
          ))}
        </>
      )}

      <Sheet
        open={form !== null}
        onClose={close}
        title={form === 'new' ? 'Registrar provento' : 'Editar provento'}
        size="md"
      >
        {form !== null ? (
          <div className="space-y-4">
            <InvestmentIncomeForm
              holdings={holdings}
              initial={editing ?? undefined}
              onSaved={() => {
                close()
                onChanged()
              }}
              onCancel={close}
              embedded
            />
            {editing?.id ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-divider pt-3">
                {error ? (
                  <p role="alert" className="w-full text-copy text-danger">
                    {error}
                  </p>
                ) : null}
                {confirming ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={remove.isPending}
                      loadingLabel="Excluindo…"
                      onClick={() => remove.mutate(editing.id ?? '')}
                    >
                      Confirmar exclusão
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setConfirming(false)}
                    >
                      Cancelar
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirming(true)}
                  >
                    Excluir
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </>
  )
}
