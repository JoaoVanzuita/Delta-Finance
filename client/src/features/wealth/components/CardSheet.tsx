import { useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { ListRow, ListSection, Money, Sheet } from '@/components/ui/v2'
import { cardsApi, type CardOverviewItem } from '@/lib/api/finance'
import { ApiError, INVOICE_MONTH_NOT_FOUND } from '@/lib/api/problem'
import { currentCivilMonth, formatCivilMonth, formatDate, shiftCivilMonth } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

interface CardSheetProps {
  readonly card: CardOverviewItem | null
  readonly onClose: () => void
}

/**
 * Cartão aberto a partir do Patrimônio: fatura do mês (‹ ›), itens e limite disponível.
 * Só leitura; o pagamento fica na página do cartão manual.
 */
export function CardSheet({ card, onClose }: CardSheetProps) {
  const [months, setMonths] = useState<Record<string, string>>({})
  const month = card
    ? (months[card.accountId] ?? card.invoiceSummary?.dueDate.slice(0, 7) ?? currentCivilMonth())
    : currentCivilMonth()
  return (
    <Sheet
      open={card !== null}
      onClose={onClose}
      title={card ? (card.alias ?? card.institutionName ?? 'Cartão') : 'Cartão'}
      description={card?.institutionName ?? undefined}
      footer={
        card ? (
          <Link
            to={`/cards/${card.accountId}?month=${month}`}
            className="flex min-h-11 items-center text-primary hover:underline"
          >
            Abrir cartão
          </Link>
        ) : null
      }
    >
      {card ? (
        <CardSheetBody
          key={card.accountId}
          card={card}
          month={month}
          setMonth={(next) => setMonths((previous) => ({ ...previous, [card.accountId]: next }))}
        />
      ) : null}
    </Sheet>
  )
}

function CardSheetBody({
  card,
  month,
  setMonth,
}: {
  readonly card: CardOverviewItem
  readonly month: string
  readonly setMonth: (month: string) => void
}) {
  const monthQuery = useQuery({
    queryKey: queryKeys.cardMonthInvoice(card.accountId, month, undefined),
    queryFn: () => cardsApi.monthInvoice(card.accountId, month),
    retry: false,
  })
  const detail = monthQuery.data
  const empty =
    monthQuery.error instanceof ApiError && monthQuery.error.code === INVOICE_MONTH_NOT_FOUND
  const items = detail?.items ?? []

  return (
    <div className="pb-2">
      <div className="flex items-center justify-between px-2 pt-1">
        <button
          type="button"
          aria-label="Mês anterior"
          onClick={() => setMonth(shiftCivilMonth(month, -1))}
          className="flex size-11 items-center justify-center rounded-pill text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <span className="text-copy font-semibold capitalize">{formatCivilMonth(month)}</span>
        <button
          type="button"
          aria-label="Próximo mês"
          onClick={() => setMonth(shiftCivilMonth(month, 1))}
          className="flex size-11 items-center justify-center rounded-pill text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>

      {monthQuery.isLoading ? (
        <p role="status" className="px-5 py-4 text-secondary text-ink-muted">
          Carregando fatura…
        </p>
      ) : null}
      {empty ? (
        <p className="px-5 py-4 text-secondary text-ink-muted">Sem fatura neste mês.</p>
      ) : null}
      {monthQuery.isError && !empty ? (
        <p role="alert" className="px-5 py-4 text-secondary text-danger">
          Não foi possível carregar a fatura.
        </p>
      ) : null}

      {detail ? (
        <>
          <p className="px-5 pt-2 text-secondary text-ink-muted">Fatura</p>
          <p className="px-5 text-hero">
            <Money value={detail.total} size="hero" />
          </p>
          <p className="px-5 pt-1 text-secondary text-ink-muted">
            vence {formatDate(detail.dueDate).slice(0, 5)}
            {detail.status === 'OVERDUE' ? ' · em atraso' : null}
            {detail.status === 'PAID' ? ' · paga' : null}
          </p>
        </>
      ) : null}

      {card.availableLimit !== null ? (
        <p className="px-5 pt-3 text-copy text-ink-muted">
          Disponível <Money value={card.availableLimit} bare />
        </p>
      ) : null}

      {items.length > 0 ? (
        <ListSection title="Itens" headingLevel={3} flat>
          {items.map((item) => (
            <ListRow
              key={item.id}
              title={item.description}
              subtitle={formatDate(item.occurredOn).slice(0, 5)}
              value={<Money value={item.amount} bare />}
            />
          ))}
        </ListSection>
      ) : null}
    </div>
  )
}
