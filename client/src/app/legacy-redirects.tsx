import { cardsApi } from '@/lib/api/finance'
import { Alert } from '@/components/ui/alert'
import { ApiError } from '@/lib/api/problem'
import { currentCivilMonth } from '@/lib/format'
import { isCivilMonth } from '@/lib/month/useMonthParam'
import { queryKeys } from '@/lib/query-keys'
import { useQuery } from '@tanstack/react-query'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'

/**
 * Resolve o endereço antigo de reconciliação na lista filtrada de Transações.
 *
 * A tela de reconciliação deixou de existir; o filtro "a confirmar" que ela mostrava é o mesmo
 * que `GET /transactions?toConfirm=true` oferece.
 */
export function ReconciliationRedirect() {
  return <Navigate to="/transactions?toConfirm=true" replace />
}

/**
 * Adapta a entrada antiga de histórico do cartão para a página mensal.
 *
 * Preserva um mês válido e traduz a aba de configurações para o drawer da página do cartão.
 * A aba de transações também é preservada para a consulta de movimentos.
 */
export function CardInvoicesRedirect() {
  const { accountId = '' } = useParams<{ accountId: string }>()
  const [params] = useSearchParams()
  const requested = params.get('month')
  const month = isCivilMonth(requested) ? requested : currentCivilMonth()
  const tab = params.get('tab')
  const next = new URLSearchParams()
  next.set('month', month)
  if (tab === 'settings' || tab === 'transactions') {
    next.set('tab', tab)
  }
  return <Navigate to={`/cards/${accountId}?${next.toString()}`} replace />
}

/**
 * Resolve um favorito antigo de fatura pelo ID e o converte na URL mensal do cartão.
 *
 * O mês vem do vencimento da própria fatura; itemId, paymentId e returnTo interno permitido são
 * preservados. Um 404 não redireciona para um cartão arbitrário e uma falha transitória permite
 * repetir.
 */
export function InvoiceLegacyRedirect() {
  const { id = '' } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const query = useQuery({
    queryKey: queryKeys.invoice(id),
    queryFn: () => cardsApi.invoice(id),
    enabled: Boolean(id),
    retry: false,
  })

  if (query.isLoading) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Abrindo fatura…
      </p>
    )
  }

  if (!query.data) {
    const notFound = query.error instanceof ApiError && query.error.status === 404
    if (notFound) {
      return (
        <Alert variant="warning" title="Fatura não encontrada">
          A fatura pode ter sido removida ou não pertence ao seu usuário.{' '}
          <Link
            to="/cards"
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Ir para cartões
          </Link>
        </Alert>
      )
    }
    return (
      <Alert variant="danger" title="Não foi possível abrir a fatura">
        <p>Tente novamente para resolver o favorito.</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
        >
          Tentar novamente
        </button>
      </Alert>
    )
  }

  const invoice = query.data
  const month = invoice.dueDate.slice(0, 7)
  const next = new URLSearchParams()
  next.set('month', month)
  next.set('invoiceId', invoice.id)
  const itemId = params.get('itemId')
  const paymentId = params.get('paymentId')
  const returnTo = params.get('returnTo')
  if (itemId) next.set('itemId', itemId)
  if (paymentId) next.set('paymentId', paymentId)
  if (returnTo?.startsWith('/budgets')) next.set('returnTo', returnTo)
  return <Navigate to={`/cards/${invoice.cardAccountId}?${next.toString()}`} replace />
}
