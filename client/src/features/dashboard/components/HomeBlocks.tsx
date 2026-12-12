import { ArrowLeftRight, CreditCard, Link2Off, PiggyBank } from 'lucide-react'
import { Link } from 'react-router'

import {
  AttentionList,
  AttentionRow,
  CompositionBar,
  CompositionDonut,
  type CompositionPart,
  ListRow,
  ListSection,
  MeterBar,
  Money,
} from '@/components/ui/v2'
import type { DashboardCategory, DashboardSummary } from '@/features/dashboard/api'
import { categoryDisplayName } from '@/features/dashboard/format'
import { categoryVisual } from '@/features/categories/visuals'
import type { CardOverviewItem } from '@/lib/api/domains/cards'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { formatDate, plural } from '@/lib/format'
import { CARD_UNDETAILED_CATEGORY_ID, CARD_UNDETAILED_CATEGORY_NAME } from '@/lib/labels'
import { transactionsPath } from '@/lib/transaction-links'

const TOP_CATEGORIES = 5

/**
 * Lado a lado, "Gastos" (com ação de 44 px + 10 px de respiro) e "Cartões" (sem ação) precisam da mesma altura de
 * cabeçalho, senão a lista de Cartões sobe em relação à de Gastos.
 */
const ALIGNED_HEADER = '[&>div:first-child]:min-h-13.5 [&>div:first-child]:items-center'

function dueText(days: number, dueDate: string): string {
  // Vencida há muito tempo: a data diz mais do que a contagem de dias.
  if (days < 0) return `venceu em ${formatDate(dueDate)}`
  if (days === 0) return 'vence hoje'
  return `vence em ${plural(days, 'dia', 'dias')}`
}

/**
 * "Precisa de você": só o que exige ação (R25) — fatura vencendo ou vencida, conexão que precisa de
 * nova autorização e itens "A confirmar". Falha temporária e estado da sincronização ficam no selo
 * global do casco. Sem itens, o bloco não aparece (não há "Tudo em dia").
 */
export function HomeAttention({
  summary,
  month,
  connectionActionCount,
  remaining = null,
}: {
  readonly summary: DashboardSummary
  readonly month: string
  readonly connectionActionCount: number
  /** Restante do limite geral, só quando está abaixo de 20 % do limite. */
  readonly remaining?: string | null
}) {
  const invoice = summary.nextInvoice
  const toConfirm = summary.toConfirmCount ?? summary.pendingInternalMatches ?? 0
  // Passou do limite: o saldo negativo vira "Acima do limite" com o excedente em valor positivo.
  const overLimit = remaining !== null && Number(remaining) < 0
  const connections = Math.max(summary.balanceQuality.actionRequiredCount, connectionActionCount)
  return (
    <AttentionList label="Precisa de você" className="mx-0 mt-0">
      {invoice ? (
        <AttentionRow
          icon={<CreditCard />}
          href={`/invoices/${invoice.invoiceId}`}
          value={<Money value={invoice.outstanding} bare />}
        >
          <span className="block">Fatura {invoice.cardLabel}</span>
          <span className={cn('block text-secondary', invoice.overdue ? 'text-danger' : '')}>
            {dueText(invoice.daysUntilDue, invoice.dueDate)}
          </span>
        </AttentionRow>
      ) : null}
      {toConfirm > 0 ? (
        <AttentionRow
          icon={<ArrowLeftRight />}
          href={`${transactionsPath({ month })}&toConfirm=true`}
        >
          {plural(toConfirm, 'lançamento', 'lançamentos')} para confirmar
        </AttentionRow>
      ) : null}
      {connections > 0 ? (
        <AttentionRow icon={<Link2Off />} href="/settings/integration">
          {connections === 1 ? 'Uma conexão precisa' : `${connections} conexões precisam`} de nova
          autorização
        </AttentionRow>
      ) : null}
      {remaining !== null ? (
        <AttentionRow
          icon={<PiggyBank />}
          href="/budgets"
          value={
            overLimit ? (
              <Money value={Math.abs(Number(remaining)).toFixed(2)} bare tone="danger" />
            ) : (
              <Money value={remaining} bare />
            )
          }
        >
          {overLimit ? 'Acima do limite' : 'Ainda pode gastar'}
        </AttentionRow>
      ) : null}
    </AttentionList>
  )
}

function nameOf(category: DashboardCategory): string {
  if (category.categoryId === CARD_UNDETAILED_CATEGORY_ID) return CARD_UNDETAILED_CATEGORY_NAME
  return categoryDisplayName(category.categoryName, 'EXPENSE')
}

/** Composição do mês por categoria e as 5 maiores com % do total; "Ver todas" abre o Extrato. */
export function HomeCategories({
  categories,
  month,
  coverageUnknown,
}: {
  readonly categories: readonly DashboardCategory[]
  readonly month: string
  readonly coverageUnknown: boolean
}) {
  const sorted = [...categories].sort((a, b) => Number(b.amount) - Number(a.amount))
  const top = sorted.slice(0, TOP_CATEGORIES)
  const rest = sorted
    .slice(TOP_CATEGORIES)
    .reduce((sum, c) => sum + Math.max(0, Number(c.amount)), 0)
  const total = sorted.reduce((sum, category) => sum + Math.max(0, Number(category.amount)), 0)
  const percentOf = (amount: string) =>
    total > 0 ? Math.round((Math.max(0, Number(amount)) / total) * 100) : 0
  // Donut com a legenda ao lado no desktop; no celular, barra e lista de categorias.
  const desktop = useMediaQuery('(min-width: 768px)')
  const UNCATEGORIZED = '00000000-0000-0000-0000-000000000000'
  const compositionParts: CompositionPart[] = [
    ...top.map((category) => {
      const uncategorized = category.categoryId === UNCATEGORIZED
      return {
        key: category.categoryId,
        label: nameOf(category),
        value: category.amount,
        color: categoryVisual({ id: category.categoryId, name: nameOf(category) }).colorVar,
        href: transactionsPath({
          month,
          categoryId:
            uncategorized || category.categoryId === CARD_UNDETAILED_CATEGORY_ID
              ? undefined
              : category.categoryId,
          uncategorized,
        }),
      }
    }),
    ...(rest > 0
      ? [
          {
            key: 'others',
            label: 'Outros',
            value: rest.toFixed(2),
            color: 'var(--df-category-neutral)',
          },
        ]
      : []),
  ]
  return (
    <ListSection
      title="Gastos"
      action={{ label: 'Ver todas', href: transactionsPath({ month }) }}
      className={ALIGNED_HEADER}
    >
      {top.length === 0 ? (
        <li className="list-none px-4 py-4 text-copy text-ink-muted">
          {coverageUnknown
            ? 'Os gastos por categoria não estão disponíveis neste mês.'
            : 'Sem gastos neste mês.'}
        </li>
      ) : desktop ? (
        <li className="list-none px-4 py-4">
          <CompositionDonut
            label="Gastos por categoria"
            caption="Gastos"
            parts={compositionParts}
          />
        </li>
      ) : (
        <>
          <li className="list-none px-4 pb-1 pt-4">
            <CompositionBar label="Gastos por categoria" legend={false} parts={compositionParts} />
          </li>
          {top.map((category) => {
            const visual = categoryVisual({ id: category.categoryId, name: nameOf(category) })
            const Icon = visual.icon
            const part = compositionParts.find((item) => item.key === category.categoryId)
            return (
              <ListRow
                key={category.categoryId}
                href={part?.href}
                icon={<Icon style={{ color: visual.colorVar }} />}
                title={nameOf(category)}
                value={<Money value={category.amount} bare />}
                subtitle={`${percentOf(category.amount)}% dos gastos`}
              />
            )
          })}
        </>
      )}
    </ListSection>
  )
}

/** Cartões: fatura do mês, limite disponível e atraso, tudo de `/cards/overview` (F30). */
export function HomeCards({ items }: { readonly items: readonly CardOverviewItem[] }) {
  const cards = items.filter((item) => item.status === 'ACTIVE' && item.invoiceSummary)
  if (cards.length === 0) return null
  return (
    <ListSection title="Cartões" className={cn(ALIGNED_HEADER, 'lg:col-span-1')}>
      {cards.map((card) => {
        const invoice = card.invoiceSummary!
        const limit = Number(card.creditLimit ?? 0)
        const available = card.availableLimit === null ? null : Number(card.availableLimit)
        const used = limit > 0 && available !== null ? Math.max(0, limit - available) : null
        const name = card.alias ?? card.institutionName ?? 'Cartão'
        return (
          <li key={card.accountId} className="list-none">
            <Link
              to={`/cards/${card.accountId}`}
              className="block space-y-2 px-4 py-3.5 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
            >
              <span className="flex items-baseline justify-between gap-3 text-copy">
                <span className="min-w-0 truncate">{name}</span>
                <span className="font-semibold">
                  <Money value={invoice.amount} bare />
                </span>
              </span>
              {used !== null ? (
                <MeterBar state="ok" value={used} max={limit} label={`Limite usado de ${name}`} />
              ) : null}
              <span className="block text-secondary text-ink-muted">
                vence {formatDate(invoice.dueDate).slice(0, 5)}
                {card.availableLimit !== null ? (
                  <>
                    {' · disponível '}
                    <Money value={card.availableLimit} bare hideCents />
                  </>
                ) : null}
              </span>
              {card.overdueAmount ? (
                <span className="block text-secondary text-danger">
                  em atraso <Money value={card.overdueAmount} bare tone="danger" />
                </span>
              ) : null}
            </Link>
          </li>
        )
      })}
    </ListSection>
  )
}
