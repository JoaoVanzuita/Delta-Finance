import {
  transactionsApi,
  type Category,
  type TransactionFilters,
  type TransactionPage,
  type TransactionSummary,
} from '@/lib/api/finance'
import { addDecimals } from '@/lib/format'

/**
 * Lente "Outras receitas" (pendência da F28): o gráfico de receitas soma o Pix recebido em
 * "Outras receitas", mas o filtro por categoria não. Com a categoria "Outros" e entradas
 * (`type=CREDIT`), o Extrato soma também "Transferências" (Pix/TED com terceiros).
 */
export const PIX_CATEGORY_NAME = 'Transferências'
const OTHER_CATEGORY_NAME = 'Outros'

export function otherIncomeExtraCategoryIds(
  filters: Pick<TransactionFilters, 'categoryId' | 'type'>,
  categories: readonly Category[],
): string[] {
  if (!filters.categoryId || filters.type !== 'CREDIT') return []
  const selected = categories.find((category) => category.id === filters.categoryId)
  if (selected?.name !== OTHER_CATEGORY_NAME) return []
  const pix = categories.find((category) => category.name === PIX_CATEGORY_NAME)
  return pix ? [pix.id] : []
}

export type ExtratoPage = TransactionPage & { readonly cursors: ReadonlyArray<string | null> }

/**
 * Uma página do Extrato. Com categorias extras, cada fonte tem o próprio cursor e as páginas são
 * mescladas; `null` marca a fonte esgotada.
 */
export async function fetchExtratoPage(
  filters: TransactionFilters,
  extraCategoryIds: readonly string[],
  cursors: ReadonlyArray<string | null | undefined> | undefined,
  limit: number,
): Promise<ExtratoPage> {
  const sources =
    extraCategoryIds.length > 0 ? [filters.categoryId, ...extraCategoryIds] : [undefined]
  const pages = await Promise.all(
    sources.map((categoryId, index) => {
      const cursor = cursors?.[index]
      if (cursor === null) return Promise.resolve(null)
      const base = extraCategoryIds.length > 0 ? { ...filters, categoryId } : filters
      return transactionsApi.transactions({ ...base, cursor: cursor ?? undefined, limit })
    }),
  )
  const live = pages.filter((page): page is TransactionPage => page !== null)
  const first = live[0] ?? pages[0]
  if (!first) throw new Error('Página vazia.')
  return {
    ...first,
    items: live.flatMap((page) => page.items),
    total: live.reduce((sum, page) => sum + (page.total ?? 0), 0),
    hasMore: live.some((page) => page.hasMore),
    nextCursor: live.find((page) => page.hasMore)?.nextCursor,
    cursors: pages.map((page) => (page?.hasMore ? (page.nextCursor ?? null) : null)),
  }
}

export async function fetchExtratoSummary(
  filters: TransactionFilters,
  extraCategoryIds: readonly string[],
): Promise<TransactionSummary> {
  if (extraCategoryIds.length === 0) return transactionsApi.summary(filters)
  const parts = await Promise.all(
    [filters.categoryId, ...extraCategoryIds].map((categoryId) =>
      transactionsApi.summary({ ...filters, categoryId }),
    ),
  )
  const [head] = parts
  if (!head) throw new Error('Resumo vazio.')
  return {
    ...head,
    income: addDecimals(parts.map((part) => part.income)),
    expenses: addDecimals(parts.map((part) => part.expenses)),
    result: addDecimals(parts.map((part) => part.result)),
    countedCount: parts.reduce((sum, part) => sum + part.countedCount, 0),
  }
}
