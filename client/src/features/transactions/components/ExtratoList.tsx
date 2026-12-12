import { useState } from 'react'

import { ArrowLeftRight, Check, ChevronDown, ChevronUp, Circle, CreditCard } from 'lucide-react'

import { ListRow, ListSection, Money } from '@/components/ui/v2'
import { categoryVisual } from '@/features/categories/visuals'
import {
  dayTitle,
  invoiceCountLabel,
  invoiceGroupHeading,
  invoiceGroupTitle,
  transferRoute,
  type ExtratoSection,
  type InvoiceGroup,
} from '@/features/transactions/extrato'
import type { Transaction } from '@/lib/api/finance'

const NO_CATEGORY_ID = '00000000-0000-0000-0000-000000000000'

interface ExtratoListProps {
  readonly sections: readonly ExtratoSection[]
  readonly accountNames: ReadonlyMap<string, string>
  readonly categoryNames: ReadonlyMap<string, string>
  /** Há mais páginas a carregar: contagem de compras por fatura vira "N+". */
  readonly partial: boolean
  readonly selecting: boolean
  readonly isSelected: (id: string) => boolean
  readonly onOpen: (transaction: Transaction) => void
  readonly onToggle: (id: string) => void
  readonly onLongPress: (id: string) => void
}

/** Dias do Extrato: cada dia é uma `ListSection`; compras de cartão ficam em linhas de fatura. */
export function ExtratoList({
  sections,
  accountNames,
  categoryNames,
  partial,
  selecting,
  isSelected,
  onOpen,
  onToggle,
  onLongPress,
}: ExtratoListProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())

  function toggleGroup(key: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function transactionRow(transaction: Transaction, nested = false) {
    const categoryName =
      transaction.categoryName ??
      (transaction.categoryId ? categoryNames.get(transaction.categoryId) : undefined) ??
      'Sem categoria'
    const Icon = categoryVisual({
      id: transaction.categoryId ?? NO_CATEGORY_ID,
      name: categoryName,
    }).icon
    const ignored = Boolean(transaction.excludedFromAnalysis)
    const route = transferRoute(transaction, accountNames)
    const subtitle = [
      route ?? accountNames.get(transaction.accountId) ?? 'Conta',
      transaction.status === 'PENDING' ? 'Pendente' : null,
      ignored ? 'Não conta' : null,
    ]
      .filter(Boolean)
      .join(' · ')
    const income = Number(transaction.amount) > 0
    return (
      <ListRow
        key={transaction.id}
        icon={
          selecting ? (
            isSelected(transaction.id) ? (
              <Check />
            ) : (
              <Circle />
            )
          ) : route ? (
            <ArrowLeftRight />
          ) : (
            <Icon />
          )
        }
        tone={
          selecting
            ? isSelected(transaction.id)
              ? 'blue'
              : 'neutral'
            : route
              ? 'sky'
              : income
                ? 'green'
                : 'neutral'
        }
        title={transaction.description || 'Sem descrição'}
        subtitle={subtitle}
        value={
          <Money
            value={transaction.amount}
            currency={transaction.currency}
            tone={ignored || route ? 'muted' : income ? 'income' : 'ink'}
            signDisplay={income && !route ? 'always' : 'auto'}
          />
        }
        muted={ignored}
        selected={selecting ? isSelected(transaction.id) : undefined}
        ariaLabel={`${transaction.description || 'Transação'}, ${categoryName}`}
        className={nested ? 'pl-8' : undefined}
        onClick={() => (selecting ? onToggle(transaction.id) : onOpen(transaction))}
        onLongPress={selecting ? undefined : () => onLongPress(transaction.id)}
      />
    )
  }

  function invoiceRows(group: InvoiceGroup) {
    const open = expanded.has(group.key)
    const title = invoiceGroupTitle(
      accountNames.get(group.accountId) ?? 'cartão',
      group.dueDate,
      group.items.length,
      partial,
    )
    const heading = invoiceGroupHeading(
      accountNames.get(group.accountId) ?? 'cartão',
      group.dueDate,
    )
    const count = invoiceCountLabel(group.items.length, partial)
    return [
      <ListRow
        key={group.key}
        icon={<CreditCard />}
        tone="violet"
        title={heading}
        value={<Money value={group.total} />}
        ariaLabel={`${title}, ${open ? 'recolher' : 'expandir'}`}
        onClick={() => toggleGroup(group.key)}
        chevron={false}
        subtitle={
          open ? (
            <span className="inline-flex items-center gap-1">
              <ChevronUp aria-hidden="true" className="size-3.5" />
              {count} · Recolher
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <ChevronDown aria-hidden="true" className="size-3.5" />
              {count} · Ver compras
            </span>
          )
        }
      />,
      ...(open ? group.items.map((item) => transactionRow(item, true)) : []),
    ]
  }

  return (
    <div>
      {sections.map((section) => (
        <ListSection
          key={section.date}
          title={dayTitle(section.date)}
          variant="group"
          headingLevel={2}
        >
          {section.entries.flatMap((entry) =>
            entry.kind === 'invoice' ? invoiceRows(entry) : [transactionRow(entry.transaction)],
          )}
        </ListSection>
      ))}
    </div>
  )
}
