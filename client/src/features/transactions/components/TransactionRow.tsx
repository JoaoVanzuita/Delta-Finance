import { MoreHorizontal } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { IconButton } from '@/components/ui/icon-button'
import { Popover } from '@/components/ui/popover'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import { CategoryQuickEdit } from '@/features/transactions/components/CategoryQuickEdit'
import { TagChip } from '@/features/transactions/components/TagChip'
import { TransactionAnalysisAction } from '@/features/transactions/components/TransactionAnalysisAction'
import { analysisDateLabel } from '@/lib/analysisDate'
import type { Transaction } from '@/lib/api/finance'
import { formatDate, formatMoney } from '@/lib/format'
import { TRANSACTION_STATUS_LABELS, TRANSACTION_TYPE_LABELS } from '@/lib/labels'
import { cn } from '@/lib/cn'

/**
 * Linha operacional de transação.
 *
 * <p>Hierarquia: descrição/estabelecimento, categoria com ícone, data, conta e valor com sinal.
 * Não exibe selo "Importada" em toda linha; estados técnicos (PENDING/SOURCE_REMOVED) têm badge
 * explícito. Alvos de toque de 44 px e navegação por teclado são preservados.
 */
export function TransactionRow({
  transaction,
  accountName,
  categoryName,
  selected,
  onSelectChange,
  onDetails,
  onCorrect,
  showDate = true,
}: {
  readonly transaction: Transaction
  readonly accountName: string
  readonly categoryName: string
  readonly selected?: boolean
  readonly onSelectChange?: (checked: boolean) => void
  readonly onDetails: () => void
  readonly onCorrect: () => void
  readonly showDate?: boolean
}) {
  const invoiceDue = transaction.invoiceDueDate
    ? analysisDateLabel('INVOICE_DUE', transaction.invoiceDueDate)
    : null
  const technicalStatus =
    transaction.status === 'PENDING' || transaction.status === 'SOURCE_REMOVED'
  const matchingLabel = transaction.matching ? matchKindLabel(transaction.matching.kind) : null
  const matchingAutomatic = transaction.matching?.origin === 'AUTO'
  const ignored = Boolean(transaction.excludedFromAnalysis)
  return (
    <li
      className={cn(
        'flex items-center gap-2 px-2 py-1.5 sm:px-3',
        ignored && 'bg-surface-muted/50',
      )}
    >
      {onSelectChange ? (
        <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            className="size-5 rounded border-line"
            checked={Boolean(selected)}
            onChange={(event) => onSelectChange(event.target.checked)}
            aria-label={`Selecionar ${transaction.description || 'transação'}`}
          />
        </label>
      ) : null}
      <button
        type="button"
        onClick={onDetails}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-control px-1 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:px-2"
      >
        <CategoryIcon
          id={transaction.categoryId ?? '00000000-0000-0000-0000-000000000000'}
          name={categoryName}
          size="sm"
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-body-sm font-medium',
              ignored ? 'text-ink-muted' : 'text-ink',
            )}
          >
            {transaction.description || 'Sem descrição'}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-ink-muted">
            <span>{categoryName}</span>
            <span aria-hidden="true">·</span>
            {showDate ? (
              <>
                <span>{formatDate(transaction.postedOn)}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : null}
            <span>{accountName}</span>
            <span aria-hidden="true">·</span>
            <span>{TRANSACTION_TYPE_LABELS[transaction.type] ?? transaction.type}</span>
            {invoiceDue ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{invoiceDue}</span>
              </>
            ) : null}
            {matchingLabel ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-info">{matchingLabel}</span>
              </>
            ) : null}
            {(transaction.tags ?? []).length > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {(transaction.tags ?? []).slice(0, 4).map((tag) => (
                    <TagChip key={tag.id} tag={tag} />
                  ))}
                  {(transaction.tags ?? []).length > 4 ? (
                    <span>+{(transaction.tags ?? []).length - 4}</span>
                  ) : null}
                </span>
              </>
            ) : null}
          </span>
        </span>
        {transaction.matching ? (
          <span className="shrink-0">
            <Badge variant={matchingAutomatic ? 'info' : 'neutral'}>
              {matchingAutomatic ? 'Automática' : 'Sua escolha'}
            </Badge>
          </span>
        ) : null}
        {ignored ? (
          <span className="shrink-0">
            <Badge variant="neutral">Ignorada</Badge>
          </span>
        ) : null}
        {technicalStatus ? (
          <span className="shrink-0">
            <Badge variant={transaction.status === 'PENDING' ? 'warning' : 'neutral'}>
              {TRANSACTION_STATUS_LABELS[transaction.status] ?? transaction.status}
            </Badge>
          </span>
        ) : null}
        <span
          className={cn(
            'numeric shrink-0 text-right text-body-sm font-semibold',
            Number(transaction.amount) < 0 ? 'text-expense' : 'text-income',
          )}
        >
          {formatMoney(transaction.amount, transaction.currency)}
        </span>
      </button>

      <Popover
        label={`Ações de ${transaction.description || 'transação'}`}
        align="end"
        trigger={({ toggle, triggerRef, open, id }) => (
          <IconButton
            ref={triggerRef}
            label={`Ações de ${transaction.description || 'transação'}`}
            onClick={toggle}
            aria-expanded={open}
            aria-controls={id}
          >
            <MoreHorizontal aria-hidden="true" className="size-5" />
          </IconButton>
        )}
      >
        {({ close }) => (
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => {
                  close()
                  onDetails()
                }}
                className="flex min-h-11 w-full items-center rounded-control px-3 text-left text-body-sm text-ink hover:bg-surface-muted"
              >
                Ver detalhes
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  close()
                  onCorrect()
                }}
                className="flex min-h-11 w-full items-center rounded-control px-3 text-left text-body-sm text-ink hover:bg-surface-muted"
              >
                Corrigir transação
              </button>
            </li>
            <li className="border-t border-line p-3">
              <TransactionAnalysisAction transaction={transaction} onDone={close} />
            </li>
            <li className="border-t border-line p-3">
              <p className="mb-2 text-caption font-medium text-ink-muted">Categoria rápida</p>
              <CategoryQuickEdit
                transaction={transaction}
                key={transaction.categoryId ?? 'sem-categoria'}
              />
            </li>
          </ul>
        )}
      </Popover>
    </li>
  )
}

function matchKindLabel(kind: string): string {
  switch (kind) {
    case 'TRANSFER':
      return 'Entre suas contas'
    case 'CARD_PAYMENT':
      return 'Pagamento de fatura'
    case 'RECURRING':
      return 'Conta fixa'
    default:
      return 'Movimento interno'
  }
}
