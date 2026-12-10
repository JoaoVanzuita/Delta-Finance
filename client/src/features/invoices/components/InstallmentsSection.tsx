import { useEffect, useRef, useState } from 'react'

import { useQueries } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { cardsApi, type Invoice } from '@/lib/api/finance'
import { Money } from '@/components/ui/v2'
import { formatDate, plural, todayIsoDate } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

/**
 * Parcelas futuras carregadas sob demanda.
 *
 * A expansão consulta todos os ciclos não pagos já carregados do período atual em diante, em ordem
 * crescente, e continua a paginação enquanto nenhuma parcela aparecer. Cada ciclo tem a própria
 * leitura: uma falha não transforma os demais em lista vazia, e a nova tentativa consulta somente o
 * ciclo que falhou.
 */
export function InstallmentsSection({
  invoices,
  currency,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
}: {
  readonly invoices: readonly Invoice[]
  readonly currency: string
  readonly hasNextPage?: boolean
  readonly isFetchingNextPage?: boolean
  readonly onLoadMore?: () => void
}) {
  const [open, setOpen] = useState(false)
  // Evita repetir a mesma página quando a leitura segue vazia e ainda há histórico.
  const autoLoadedFor = useRef<number | null>(null)
  const today = todayIsoDate()
  const candidates = [...invoices]
    .filter((invoice) => invoice.status !== 'PAID')
    .filter((invoice) => invoice.status === 'OPEN' || invoice.cycleEnd >= today)
    // A API entrega o ciclo mais recente primeiro, mas a leitura começa pelo ciclo mais próximo:
    // assim a próxima parcela é consultada antes do histórico distante carregado na mesma página.
    .sort((left, right) => left.cycleStart.localeCompare(right.cycleStart))
  // Todos os ciclos carregados são examinados; um lote fixo esconderia a parcela no sétimo ciclo.
  const visible = candidates
  const details = useQueries({
    queries: visible.map((invoice) => ({
      queryKey: queryKeys.invoice(invoice.id),
      queryFn: () => cardsApi.invoice(invoice.id),
      enabled: open,
      retry: false,
    })),
  })
  const rows = details.flatMap((detail) =>
    (detail.data?.items ?? [])
      .filter((item) => (item.totalInstallments ?? 0) > 1)
      .map((item) => ({ invoice: detail.data as Invoice, item })),
  )
  const failed = visible
    .map((invoice, index) => ({ invoice, index, query: details[index] }))
    .filter(({ query }) => query?.isError)
  const loading = isFetchingNextPage || details.some((detail) => detail.isPending)
  const canLoadMore = hasNextPage
  // A API entrega os ciclos mais recentes primeiro. Enquanto o ciclo atual ainda não estiver
  // carregado, uma parcela mais próxima pode estar na página seguinte, mesmo que a atual já tenha
  // uma parcela distante.
  const currentCycleLoaded = candidates.some(
    (invoice) => invoice.cycleStart <= today && invoice.cycleEnd >= today,
  )

  // Primeira expansão: continua buscando páginas até alcançar o ciclo atual (ou até não haver mais
  // páginas). Assim a parcela mais próxima aparece sem um segundo clique e o vazio não é anunciado
  // antes de esgotar os cursores pertinentes.
  useEffect(() => {
    if (!open || !hasNextPage || isFetchingNextPage) return
    if (details.some((detail) => detail.isPending)) return
    if (failed.length > 0) return
    if (currentCycleLoaded) return
    if (autoLoadedFor.current === invoices.length) return
    autoLoadedFor.current = invoices.length
    onLoadMore?.()
  }, [
    open,
    hasNextPage,
    isFetchingNextPage,
    invoices.length,
    currentCycleLoaded,
    failed.length,
    details,
    onLoadMore,
  ])

  return (
    <details
      className="group rounded-card border border-line bg-surface"
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-body-sm font-semibold text-ink marker:content-none">
        <span>Parcelas futuras</span>
        {open ? (
          <span className="text-caption font-normal text-ink-muted">
            {plural(visible.length, 'ciclo consultado', 'ciclos consultados')}
          </span>
        ) : null}
      </summary>
      <div className="space-y-3 border-t border-line p-4">
        {loading ? (
          <p role="status" className="text-body-sm text-ink-muted">
            Carregando parcelas…
          </p>
        ) : null}
        {failed.length > 0 ? (
          <Alert variant="danger" title="Parcelas parcialmente indisponíveis">
            <p>Um ou mais ciclos não puderam ser lidos. Os demais continuam disponíveis.</p>
            <ul className="mt-2 space-y-1">
              {failed.map(({ invoice, query }) => (
                <li key={invoice.id} className="flex flex-wrap items-center gap-2">
                  <span className="text-caption text-ink-muted">
                    Ciclo de {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void query?.refetch()}
                    className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
                  >
                    Tentar novamente
                  </button>
                </li>
              ))}
            </ul>
          </Alert>
        ) : null}
        {!loading && failed.length === 0 && rows.length === 0 && !canLoadMore ? (
          <p className="text-body-sm text-ink-muted">
            Nenhuma compra parcelada nos ciclos futuros.
          </p>
        ) : null}
        {rows.length > 0 ? (
          <ul className="divide-y divide-line rounded-control border border-line">
            {rows.map(({ invoice, item }) => (
              <li
                key={item.id}
                className="flex items-baseline justify-between gap-3 px-3 py-2 text-body-sm"
              >
                <span className="min-w-0 text-ink">
                  <span className="block truncate">{item.description || 'Parcela'}</span>
                  <span className="text-caption text-ink-muted">
                    Ciclo {formatDate(invoice.cycleStart)} a {formatDate(invoice.cycleEnd)} · vence{' '}
                    {formatDate(invoice.dueDate)} · parcela {item.installmentNumber}/
                    {item.totalInstallments}
                  </span>
                </span>
                <span className="shrink-0 font-semibold">
                  <Money value={item.amount} currency={currency} />
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {open && hasNextPage ? (
          <Button variant="secondary" loading={isFetchingNextPage} onClick={() => onLoadMore?.()}>
            Carregar mais ciclos
          </Button>
        ) : null}
      </div>
    </details>
  )
}
