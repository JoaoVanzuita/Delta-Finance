/**
 * Construtor do link de lançamentos por recorte.
 *
 * Orçamento, Início e qualquer total clicável precisam chegar à mesma lista de Transações com o
 * mesmo recorte e o mesmo total. Um construtor único garante que os três pontos de entrada
 * produzam a mesma URL, em vez de cada tela reimplementar a lista num drawer próprio.
 *
 * O `month` é a unidade de navegação da F09 e é sempre preservado: ele define a janela padrão da
 * lista e é o que faz o total aberto ser o total que originou o clique.
 */
export interface TransactionSlice {
  /** Categoria do recorte. Ignorada quando `uncategorized` é verdadeiro. */
  readonly categoryId?: string | null
  /** Tag do recorte. */
  readonly tagId?: string | null
  /** Conta ou cartão do recorte. */
  readonly accountId?: string | null
  /** Mês de referência, no formato `AAAA-MM`. */
  readonly month?: string | null
  /** Recorte de lançamentos sem categoria, mutuamente exclusivo com `categoryId`. */
  readonly uncategorized?: boolean
}

/** Parâmetros de `/transactions` para o recorte, na ordem fixa da URL. */
export function transactionSliceParams(slice: TransactionSlice): URLSearchParams {
  const params = new URLSearchParams()
  if (slice.month) params.set('month', slice.month)
  if (slice.uncategorized) {
    params.set('uncategorized', 'true')
  } else if (slice.categoryId) {
    params.set('categoryId', slice.categoryId)
  }
  if (slice.tagId) params.set('tagId', slice.tagId)
  if (slice.accountId) params.set('accountId', slice.accountId)
  return params
}

/** Caminho completo da lista de Transações para o recorte. */
export function transactionsPath(slice: TransactionSlice): string {
  const query = transactionSliceParams(slice).toString()
  return query ? `/transactions?${query}` : '/transactions'
}
