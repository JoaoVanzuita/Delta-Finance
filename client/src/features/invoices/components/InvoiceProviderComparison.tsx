import type { ProviderBill } from '@/lib/api/finance'

import { Alert } from '@/components/ui/alert'
import { MoneyText } from '@/features/dashboard/visibility'
import {
  absoluteDecimal,
  formatDate,
  formatMoney,
  isPositiveDecimal,
  isZeroDecimal,
  plural,
  subtractDecimals,
} from '@/lib/format'

const PAYMENT_MODE_LABELS: Record<string, string> = {
  PIX: 'Pix',
  TED: 'TED',
  DOC: 'DOC',
  BANK_SLIP: 'Boleto',
  BOLETO: 'Boleto',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  ACCOUNT_DEBIT: 'Débito em conta',
}

const PAYMENT_VALUE_TYPE_LABELS: Record<string, string> = {
  PARTIAL_PAYMENT: 'Pagamento parcial',
  TOTAL_PAYMENT: 'Pagamento total',
  MINIMUM_PAYMENT: 'Pagamento mínimo',
  OTHER: 'Outro valor',
}

const ATTRIBUTION_LABELS: Record<string, string> = {
  SAME_CYCLE: 'Pagamento vinculado ao mesmo ciclo',
  NEXT_CYCLE: 'Pagamento vinculado ao ciclo seguinte',
  AMBIGUOUS: 'Vínculo ambíguo — revisão necessária',
  NONE: 'Nenhum pagamento oficial vinculado',
}

function attributionLabel(state: string | undefined): string {
  return state ? (ATTRIBUTION_LABELS[state] ?? state) : 'Vínculo não informado'
}

/**
 * Comparação entre a fatura exibida e a Bill oficial.
 *
 * A Bill não reescreve compras: o total exibido já é o do banco e a diferença com as compras
 * conhecidas aparece como aviso. Não existe ação de conciliar o total local com o oficial.
 */
export function InvoiceProviderComparison({
  bill,
  currency,
}: {
  readonly bill: ProviderBill
  readonly currency: string
}) {
  if (bill.localDetailComplete === false) {
    return (
      <section
        aria-labelledby="provider-bill-heading"
        className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
      >
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Detalhamento local incompleto
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Importada em {formatDate(bill.syncedOn)}. O total e o vencimento estão disponíveis, mas
            os itens por compra não foram importados.
          </p>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total oficial</dt>
            <dd className="numeric mt-1 font-semibold text-ink">
              {formatMoney(bill.total, bill.currency ?? currency)}
            </dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Importada em</dt>
            <dd className="mt-1 font-semibold text-ink">{formatDate(bill.syncedOn)}</dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Pagamento</dt>
            <dd className="mt-1 font-semibold text-ink">
              {attributionLabel(bill.attributionState)}
            </dd>
          </div>
        </dl>
        {bill.attributionState === 'AMBIGUOUS' ? (
          <Alert variant="warning" title="Revisão necessária">
            <p>
              Os pagamentos oficiais podem pertencer ao ciclo desta fatura ou ao seguinte. Nenhum
              pagamento foi aplicado automaticamente.
            </p>
          </Alert>
        ) : null}
        {bill.payments.length > 0 ? (
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">
              Pagamentos informados pela instituição
            </h3>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {bill.payments.map((payment, index) => (
                <li
                  key={`${payment.paidOn}-${payment.amount}-${index}`}
                  className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="text-ink">{formatDate(payment.paidOn)}</span>
                  <span className="numeric font-medium text-ink">
                    {formatMoney(payment.amount, payment.currency ?? currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    )
  }
  if (bill.comparable === false) {
    return (
      <section
        aria-labelledby="provider-bill-heading"
        className="space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4"
      >
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Fatura do banco em {bill.currency ?? 'moeda não informada'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Esta fatura está em {currency}. A fatura do banco em outra moeda não entra na
            comparação.
          </p>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Total informado pela instituição</dt>
            <dd className="numeric mt-1 font-semibold text-ink">
              {formatMoney(bill.total, bill.currency ?? currency)}
            </dd>
          </div>
          <div className="rounded-card border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">Importada em</dt>
            <dd className="mt-1 font-semibold text-ink">{formatDate(bill.syncedOn)}</dd>
          </div>
        </dl>
      </section>
    )
  }
  const totalDifference = bill.totalDifference ?? '0.00'
  const paymentsDifference = bill.paymentsDifference ?? '0.00'
  const hasTotalDifference = !isZeroDecimal(totalDifference)
  const hasPaymentsDifference = !isZeroDecimal(paymentsDifference)
  const hasDifference = hasTotalDifference || hasPaymentsDifference
  const paymentsSide = paymentsDifference.startsWith('-')
    ? `Pago pela instituição ${formatMoney(absoluteDecimal(paymentsDifference), currency)} maior`
    : isPositiveDecimal(paymentsDifference)
      ? `Pago registrado no Delta ${formatMoney(paymentsDifference, currency)} maior`
      : null
  // O total das compras conhecidas é o outro lado da diferença informada pelo servidor.
  const purchasesTotal = subtractDecimals(bill.total, totalDifference)
  return (
    <section
      aria-labelledby="provider-bill-heading"
      className={
        hasDifference
          ? 'space-y-3 rounded-card border border-warning/40 bg-warning/5 p-4'
          : 'space-y-3 rounded-card border border-income/30 bg-income/5 p-4'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="provider-bill-heading" className="text-sm font-semibold text-ink">
            Fatura do banco
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Importada em {formatDate(bill.syncedOn)}. Comparar o total não altera o pagamento.
            Pagamento: {attributionLabel(bill.attributionState).toLowerCase()}.
          </p>
        </div>
        <span
          className={
            hasDifference
              ? 'rounded-card border border-warning/40 bg-surface px-2 py-1 text-xs font-semibold text-warning'
              : 'rounded-card border border-income/30 bg-surface px-2 py-1 text-xs font-semibold text-income'
          }
        >
          {hasDifference ? 'Divergente' : 'Conciliada'}
        </span>
      </div>

      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Total do banco</dt>
          <dd className="mt-1 font-semibold text-ink">
            <MoneyText value={bill.total} currency={currency} />
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Compras conhecidas</dt>
          <dd className="mt-1 font-semibold text-ink">
            <MoneyText value={purchasesTotal} currency={currency} />
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Diferença</dt>
          <dd className="mt-1 font-semibold text-ink">
            <MoneyText value={absoluteDecimal(totalDifference)} currency={currency} />
          </dd>
        </div>
      </dl>

      {hasTotalDifference ? (
        <Alert variant="warning" title="Soma das compras difere do banco">
          <p>
            A fatura exibe o total informado pelo banco. As compras conhecidas somam{' '}
            <MoneyText value={purchasesTotal} currency={currency} />, uma diferença de{' '}
            <MoneyText value={absoluteDecimal(totalDifference)} currency={currency} /> que não é
            ajustada aqui: ela aparece no detalhamento para conferência.
          </p>
        </Alert>
      ) : null}

      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <table className="w-full text-sm">
          <caption className="sr-only">Pagamentos comparados entre o Delta e a instituição</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th scope="col" className="px-3 py-2 font-medium">
                Pago
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Delta
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Instituição
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Diferença
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <tr>
              <th scope="row" className="px-3 py-2 text-left font-medium text-ink">
                Pagamentos
              </th>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.localPayments, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.paymentsTotal, currency)}
              </td>
              <td className="numeric px-3 py-2 text-right text-ink">
                {formatMoney(bill.paymentsDifference, currency)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {paymentsSide ? <p className="text-sm font-medium text-ink">{paymentsSide}.</p> : null}

      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Pagamento mínimo</dt>
          <dd className="numeric mt-1 font-semibold text-ink">
            {formatMoney(bill.minimumPayment, currency)}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Encargos do ciclo seguinte</dt>
          <dd className="numeric mt-1 font-semibold text-ink">
            {formatMoney(bill.financeCharges, currency)}
          </dd>
        </div>
        <div className="rounded-card border border-line bg-surface px-3 py-2">
          <dt className="text-xs text-ink-muted">Vencimento oficial</dt>
          <dd className="mt-1 font-semibold text-ink">{formatDate(bill.dueDate)}</dd>
        </div>
      </dl>

      {bill.attributionState === 'AMBIGUOUS' ? (
        <Alert variant="warning" title="Revisão de pagamento necessária">
          <p>
            Os pagamentos oficiais cobrem o ciclo atual e o seguinte. Revise a origem e a data do
            pagamento antes de ajustar.
          </p>
        </Alert>
      ) : bill.settled ? (
        <p className="text-xs leading-relaxed text-ink-muted">
          {bill.attributionState === 'NEXT_CYCLE'
            ? 'Fatura do banco paga pelos pagamentos do ciclo seguinte.'
            : 'Fatura do banco paga pelos pagamentos do mesmo ciclo.'}
        </p>
      ) : null}

      {bill.payments.length > 0 ? (
        <div>
          <h3 className="text-xs font-semibold tracking-[0.12em] text-ink-muted uppercase">
            Pagamentos vinculados pela instituição
          </h3>
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {bill.payments.map((payment, index) => (
              <li
                key={`${payment.paidOn}-${payment.amount}-${index}`}
                className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="text-ink">
                  {formatDate(payment.paidOn)}
                  {payment.paymentMode
                    ? ` · ${PAYMENT_MODE_LABELS[payment.paymentMode] ?? 'Meio não informado'}`
                    : ''}
                  {payment.valueType
                    ? ` · ${PAYMENT_VALUE_TYPE_LABELS[payment.valueType] ?? 'Tipo não informado'}`
                    : ''}
                  {payment.currency && payment.currency !== currency
                    ? ` · ${payment.currency} · não somado ao ciclo`
                    : ''}
                </span>
                <span className="numeric font-medium text-ink">
                  {formatMoney(payment.amount, payment.currency ?? currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-ink-muted">Nenhum pagamento oficial vinculado a esta fatura.</p>
      )}

      {bill.ignoredPayments > 0 ? (
        <p className="text-xs text-ink-muted">
          {plural(bill.ignoredPayments, 'pagamento ignorado', 'pagamentos ignorados')} da fatura do
          banco: fora deste ciclo ou em outra moeda.
        </p>
      ) : null}
    </section>
  )
}
