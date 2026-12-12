import type { Account, InvoicePayment, InvoicePaymentPair } from '@/lib/api/finance'

import { ApiError } from '@/lib/api/problem'
import { Money } from '@/components/ui/v2'
import { formatDate, formatMoney } from '@/lib/format'

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  REVERSED: 'Revertido',
}

function paymentAccountLabel(
  payment: InvoicePayment,
  accounts: readonly Account[],
  cardAccountId: string,
): string {
  if (payment.source === 'IMPORTED' && payment.paymentAccountId === cardAccountId) {
    return 'Conta debitada não identificada'
  }
  const account = accounts.find((candidate) => candidate.id === payment.paymentAccountId)
  if (!account) {
    return payment.source === 'IMPORTED'
      ? 'Conta debitada não identificada'
      : 'Conta de origem não encontrada'
  }
  return account.alias ?? account.institutionName ?? 'Conta sem nome'
}

function paymentRowLabel(
  payment: InvoicePayment,
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
): string {
  return `${payment.source === 'IMPORTED' ? 'Importado' : 'Manual'} · ${formatDate(payment.paidOn)} · ${formatMoney(payment.amount, currency)} · ${paymentAccountLabel(payment, accounts, cardAccountId)}`
}

/**
 * Referências que distinguem registros com o mesmo rótulo base (mesma conta, data e valor).
 *
 * O índice é estável para a lista carregada; o objetivo é o titular escolher a linha certa, não
 * fabricar uma identidade financeira nova.
 */
function paymentReferences(
  payments: readonly InvoicePayment[],
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
): ReadonlyMap<string, string> {
  const groups = new Map<string, string[]>()
  for (const payment of payments) {
    const label = paymentRowLabel(payment, accounts, cardAccountId, currency)
    groups.set(label, [...(groups.get(label) ?? []), payment.id])
  }
  const references = new Map<string, string>()
  for (const ids of groups.values()) {
    if (ids.length < 2) continue
    ids.forEach((id, index) => references.set(id, `registro ${index + 1} de ${ids.length}`))
  }
  return references
}

function paymentLabel(
  id: string,
  payments: readonly InvoicePayment[],
  accounts: readonly Account[],
  cardAccountId: string,
  currency: string,
  references: ReadonlyMap<string, string> = new Map(),
): string {
  const payment = payments.find((candidate) => candidate.id === id)
  if (!payment) {
    return 'registro não encontrado'
  }
  const base = paymentRowLabel(payment, accounts, cardAccountId, currency)
  const reference = references.get(id)
  return reference ? `${base} · ${reference}` : base
}

/** Referência legível do par para diferenciar controles idênticos de registros iguais. */
function pairReference(pair: InvoicePaymentPair, references: ReadonlyMap<string, string>): string {
  const parts = [
    references.get(pair.manualPaymentId),
    references.get(pair.importedPaymentId),
  ].filter((value): value is string => Boolean(value))
  return parts.length > 0 ? ` · ${parts.join(' e ')}` : ''
}

/**
 * Pagamentos do ciclo, pares manual/importado e decisões auditáveis.
 *
 * A sinalização de possível duplicidade não altera totais; só a decisão explícita do titular
 * registra identidade ou independência. Fatura paga e fatura exclusivamente oficial não abrem ação.
 */
export function InvoicePaymentsList({
  cardAccountId,
  payments,
  paymentPairs,
  accounts,
  currency,
  highlightPaymentId,
  paid,
  officialOnly,
  managedByProvider = false,
  canRegister = true,
  onRegister,
  onDecidePair,
  decidePending = false,
  decideError,
}: {
  readonly cardAccountId: string
  readonly payments: readonly InvoicePayment[]
  readonly paymentPairs: readonly InvoicePaymentPair[]
  readonly accounts: readonly Account[]
  readonly currency: string
  readonly highlightPaymentId: string | null
  readonly paid: boolean
  readonly officialOnly: boolean
  /** Fatura informada pelo banco: o pagamento vem da importação, sem registro manual. */
  readonly managedByProvider?: boolean
  readonly canRegister?: boolean
  readonly onRegister: () => void
  readonly onDecidePair: (
    pair: InvoicePaymentPair,
    decision: 'SAME_PAYMENT' | 'DISTINCT_PAYMENTS',
  ) => void
  readonly decidePending?: boolean
  readonly decideError?: unknown
}) {
  const paymentRefs = paymentReferences(payments, accounts, cardAccountId, currency)
  const possiblePairs = paymentPairs.filter((pair) => pair.status === 'POSSIBLE')
  const decidedPairs = paymentPairs.filter((pair) => pair.status !== 'POSSIBLE')
  const possiblePaymentIds = new Set(
    possiblePairs.flatMap((pair) => [pair.manualPaymentId, pair.importedPaymentId]),
  )
  const decidedPaymentStatus = new Map<string, string>()
  for (const pair of decidedPairs) {
    if (pair.invalidatedAt) continue
    decidedPaymentStatus.set(pair.manualPaymentId, pair.status)
    decidedPaymentStatus.set(pair.importedPaymentId, pair.status)
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <h2 className="text-section-title font-semibold text-ink">Pagamentos</h2>
        {!paid && !officialOnly && !managedByProvider && canRegister ? (
          <button
            type="button"
            onClick={onRegister}
            className="inline-flex min-h-11 items-center justify-center rounded-card bg-surface px-4 text-copy font-semibold text-ink transition-colors hover:bg-surface-muted"
          >
            Registrar pagamento
          </button>
        ) : null}
      </div>
      {payments.length === 0 ? (
        <p className="rounded-card bg-surface p-4 text-copy text-ink-muted">
          Nenhum pagamento registrado.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card bg-surface">
          {payments.map((payment) => (
            <li
              key={payment.id}
              id={`payment-row-${payment.id}`}
              tabIndex={-1}
              aria-current={highlightPaymentId === payment.id ? true : undefined}
              className={[
                'flex items-start justify-between gap-2 p-4 text-copy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                highlightPaymentId === payment.id
                  ? 'bg-surface-muted ring-2 ring-inset ring-focus'
                  : '',
              ].join(' ')}
            >
              <span className="min-w-0 text-ink">
                <span className="block">
                  {formatDate(payment.paidOn)} ·{' '}
                  {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status} ·{' '}
                  {payment.source === 'IMPORTED' ? 'Importado' : 'Manual'}
                </span>
                <span className="mt-0.5 block text-secondary text-ink-muted">
                  Conta debitada: {paymentAccountLabel(payment, accounts, cardAccountId)}
                </span>
                {paymentRefs.get(payment.id) ? (
                  <span className="mt-0.5 block text-secondary text-ink-muted">
                    {paymentRefs.get(payment.id)}
                  </span>
                ) : null}
                {possiblePaymentIds.has(payment.id) ? (
                  <span className="mt-1 inline-flex rounded-pill border border-warning/40 bg-warning-soft px-2 py-0.5 text-secondary text-ink">
                    Possível duplicidade
                  </span>
                ) : null}
                {decidedPaymentStatus.get(payment.id) === 'SAME_PAYMENT' ? (
                  <span className="mt-1 inline-flex rounded-pill border border-income/30 bg-income/5 px-2 py-0.5 text-secondary text-ink">
                    Mesma liquidação confirmada
                  </span>
                ) : null}
                {decidedPaymentStatus.get(payment.id) === 'DISTINCT_PAYMENTS' ? (
                  <span className="mt-1 inline-flex rounded-pill bg-surface-muted px-2 py-0.5 text-secondary text-ink">
                    Mantido separado
                  </span>
                ) : null}
              </span>
              <Money value={payment.amount} currency={currency} className="shrink-0 font-medium" />
            </li>
          ))}
        </ul>
      )}

      {possiblePairs.length > 0 ? (
        <section
          aria-labelledby="duplicate-payments-heading"
          className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
        >
          <div>
            <h3 id="duplicate-payments-heading" className="text-copy font-semibold text-ink">
              Possível duplicidade
            </h3>
            <p className="mt-1 text-secondary leading-relaxed text-ink-muted">
              Há um registro manual e um importado com o mesmo valor e data. A sinalização não
              altera os totais; confirme somente se os dois descrevem a mesma liquidação.
            </p>
          </div>
          <ul className="space-y-3">
            {possiblePairs.map((pair) => (
              <li
                key={`${pair.manualPaymentId}-${pair.importedPaymentId}`}
                className="rounded-control bg-surface p-3"
              >
                <p className="text-copy font-medium text-ink">
                  {formatDate(pair.paidOn)} · {formatMoney(pair.amount, currency)}
                </p>
                <dl className="mt-2 grid gap-1 text-secondary text-ink-muted sm:grid-cols-2">
                  <div>
                    <dt className="font-medium text-ink">Registro manual</dt>
                    <dd>
                      {paymentLabel(
                        pair.manualPaymentId,
                        payments,
                        accounts,
                        cardAccountId,
                        currency,
                        paymentRefs,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-ink">Registro importado</dt>
                    <dd>
                      {paymentLabel(
                        pair.importedPaymentId,
                        payments,
                        accounts,
                        cardAccountId,
                        currency,
                        paymentRefs,
                      )}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={decidePending}
                    aria-describedby={`payment-row-${pair.manualPaymentId} payment-row-${pair.importedPaymentId}`}
                    aria-label={`Confirmar mesmo pagamento${pairReference(pair, paymentRefs)}`}
                    onClick={() => onDecidePair(pair, 'SAME_PAYMENT')}
                    className="inline-flex min-h-11 items-center justify-center rounded-card bg-primary px-3 text-secondary font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60"
                  >
                    Confirmar mesmo pagamento
                  </button>
                  <button
                    type="button"
                    disabled={decidePending}
                    aria-describedby={`payment-row-${pair.manualPaymentId} payment-row-${pair.importedPaymentId}`}
                    aria-label={`Manter separados${pairReference(pair, paymentRefs)}`}
                    onClick={() => onDecidePair(pair, 'DISTINCT_PAYMENTS')}
                    className="inline-flex min-h-11 items-center justify-center rounded-card bg-surface px-3 text-secondary font-semibold text-ink hover:bg-surface-muted disabled:opacity-60"
                  >
                    Manter separados
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {decideError ? (
            <p role="alert" className="text-secondary text-danger">
              {decideError instanceof ApiError
                ? decideError.message
                : 'Não foi possível registrar a decisão. O par permanece para revisão.'}
            </p>
          ) : null}
        </section>
      ) : null}

      {decidedPairs.length > 0 ? (
        <section aria-labelledby="decided-pairs-heading" className="space-y-2">
          <h3 id="decided-pairs-heading" className="text-copy font-semibold text-ink">
            Decisões sobre pagamentos
          </h3>
          <ul className="space-y-2">
            {decidedPairs.map((pair) => (
              <li
                key={pair.id ?? `${pair.manualPaymentId}-${pair.importedPaymentId}`}
                className="rounded-card bg-surface-muted p-3 text-secondary text-ink-muted"
              >
                {pair.status === 'SAME_PAYMENT'
                  ? 'Mesma liquidação confirmada'
                  : 'Pagamentos mantidos separados'}{' '}
                · {formatDate(pair.paidOn)} · {formatMoney(pair.amount, currency)} · Manual:{' '}
                {paymentLabel(
                  pair.manualPaymentId,
                  payments,
                  accounts,
                  cardAccountId,
                  currency,
                  paymentRefs,
                )}{' '}
                · Importado:{' '}
                {paymentLabel(
                  pair.importedPaymentId,
                  payments,
                  accounts,
                  cardAccountId,
                  currency,
                  paymentRefs,
                )}
                {pair.invalidatedAt
                  ? ` · decisão invalidada em ${formatDate(pair.invalidatedAt)}; revise o par.`
                  : ''}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  )
}
