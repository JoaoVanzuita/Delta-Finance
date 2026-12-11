import { accountsApi, cardsApi, type InvoicePaymentInput } from '@/lib/api/finance'
import { useRef, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api/problem'

import {
  formatMoney,
  normalizeMoneyInput,
  parseMoneyInput,
  plural,
  todayIsoDate,
} from '@/lib/format'
import { invalidateInvoiceViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

interface InvoicePaymentDialogProps {
  readonly invoiceId: string
  readonly outstanding: string
  readonly currency: string
  /** Contexto legível do cartão/ciclo; exibido antes da confirmação. */
  readonly context?: string
  /**
   * Recebe o restante e o crédito acumulado relidos pelo domínio após o registro; `null` quando a
   * releitura correspondente falhou.
   */
  readonly onRecorded?: (remaining: string | null, credit: string | null) => void
  readonly onClose: () => void
}

interface PendingIntent {
  readonly input: InvoicePaymentInput
  readonly rawAmount: string
  readonly key: string
  /** Instante local da primeira tentativa; a proteção de replay do servidor expira em 24 h. */
  readonly createdAt: number
}

interface Verification {
  readonly matchingPayments: number
  readonly paymentsTotal: string
  readonly remaining: string
}

/**
 * Intenções com resultado incerto ficam apenas em memória, pelo tempo da sessão da SPA.
 *
 * Nenhum valor financeiro é persistido em storage. Fechar e reabrir o diálogo na mesma sessão
 * recupera a carga e a chave originais; recarregar a página exige uma nova leitura do estado.
 */
const pendingIntents = new Map<string, PendingIntent>()

/** Mesma janela de replay de `IdempotencyFilter`. */
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

const RECOVERY_MESSAGE =
  'Não foi possível confirmar o resultado. Confira o histórico antes de repetir; a mesma intenção conserva a chave de proteção.'

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 18)}`
}

function isAmbiguous(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true
  // O filtro devolve 409 enquanto a primeira requisição ainda está em processamento. A intenção
  // continua sendo a mesma; descartá-la criaria outra chave e perderia o vínculo com o resultado.
  if (error.status === 409 && error.code === 'IDEMPOTENCY_IN_PROGRESS') {
    return true
  }
  return error.status === 0 || error.status === 408 || error.status >= 500
}

/** Pagamento total ou parcial, sempre em conta ativa do próprio usuário. */
export function InvoicePaymentDialog({
  invoiceId,
  outstanding,
  currency,
  context,
  onRecorded,
  onClose,
}: InvoicePaymentDialogProps) {
  const queryClient = useQueryClient()
  const accountsQuery = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: accountsApi.accounts,
    retry: false,
  })
  const [pending, setPending] = useState<PendingIntent | null>(
    () => pendingIntents.get(invoiceId) ?? null,
  )
  const [paymentAccountId, setPaymentAccountId] = useState(pending?.input.paymentAccountId ?? '')
  const [amount, setAmount] = useState(pending?.rawAmount ?? outstanding)
  const [paidOn, setPaidOn] = useState(pending?.input.paidOn ?? today())
  const [error, setError] = useState<string | null>(pending ? RECOVERY_MESSAGE : null)
  const [verification, setVerification] = useState<Verification | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    account?: string
    amount?: string
    date?: string
  }>({})
  // A mesma intenção conserva a chave ao repetir após resposta perdida; um novo diálogo cria outra.
  const [idempotencyKey, setIdempotencyKey] = useState(pending?.key ?? newIdempotencyKey)
  const [attemptedSignature, setAttemptedSignature] = useState<string | null>(
    pending ? JSON.stringify(pending.input) : null,
  )
  // Carga e chave efetivamente entregues à mutação. A edição durante o envio não as altera.
  const lastAttempt = useRef<PendingIntent | null>(null)
  // Clique duplo no envio não pode criar uma segunda intenção para a mesma confirmação.
  const submitting = useRef(false)
  const locked = pending !== null
  const [intentExpired, setIntentExpired] = useState(false)
  const accountRef = useRef<HTMLSelectElement>(null)
  const parsedAmount = parseMoneyInput(amount)
  const parsedOutstanding = parseMoneyInput(outstanding)
  const exceedsOutstanding = Number.isFinite(parsedAmount) && parsedAmount > parsedOutstanding
  const paymentAccounts = (accountsQuery.data?.items ?? []).filter(
    (account) =>
      account.status === 'ACTIVE' && account.type !== 'CREDIT' && account.currency === currency,
  )

  const save = useMutation({
    mutationFn: ({ input, key }: { input: InvoicePaymentInput; key: string }) =>
      cardsApi.addInvoicePayment(invoiceId, input, key),
    onSuccess: async () => {
      pendingIntents.delete(invoiceId)
      setPending(null)
      setVerification(null)
      let remaining: string | null = null
      let credit: string | null = null
      try {
        // Invalida primeiro: a fatura em cache pode estar fresca por 30 s e esconder a baixa.
        await invalidateInvoiceViews(queryClient, invoiceId)
        const updated = await queryClient.fetchQuery({
          queryKey: queryKeys.invoice(invoiceId),
          queryFn: () => cardsApi.invoice(invoiceId),
          staleTime: 0,
        })
        remaining = updated.outstanding
        try {
          const overview = await queryClient.fetchQuery({
            queryKey: queryKeys.cardOverview,
            queryFn: cardsApi.cardOverview,
            staleTime: 0,
          })
          credit =
            overview.items.find((item) => item.accountId === updated.cardAccountId)
              ?.creditBalance ?? null
        } catch {
          // Crédito é complementar: a baixa confirmada continua anunciada sem ele.
        }
      } catch {
        // Releitura falhou: o anúncio usa a mensagem genérica, sem inventar restante.
      }
      onRecorded?.(remaining, credit)
      onClose()
    },
    onError: (caught) => {
      if (isAmbiguous(caught)) {
        // Conserva a carga e a chave efetivamente entregues, mesmo que o formulário tenha sido
        // editado enquanto a resposta estava pendente.
        const intent = pending ?? lastAttempt.current
        if (intent) {
          pendingIntents.set(invoiceId, intent)
          setPending(intent)
          setPaymentAccountId(intent.input.paymentAccountId)
          setAmount(intent.rawAmount)
          setPaidOn(intent.input.paidOn)
          setIdempotencyKey(intent.key)
          setAttemptedSignature(JSON.stringify(intent.input))
        }
        setError(RECOVERY_MESSAGE)
        return
      }
      // Rejeição definitiva permite corrigir os campos e gera uma nova intenção.
      pendingIntents.delete(invoiceId)
      lastAttempt.current = null
      setPending(null)
      setError(
        caught instanceof ApiError ? caught.message : 'Não foi possível registrar o pagamento.',
      )
    },
    onSettled: () => {
      submitting.current = false
    },
  })

  function submit() {
    if (submitting.current || save.isPending) {
      return
    }
    setError(null)
    if (pending) {
      if (Date.now() - pending.createdAt > IDEMPOTENCY_TTL_MS) {
        setIntentExpired(true)
        setError(
          'A proteção de repetição expirou. Confira o histórico antes de iniciar um novo registro.',
        )
        return
      }
      lastAttempt.current = pending
      submitting.current = true
      save.mutate({ input: pending.input, key: pending.key })
      return
    }
    const nextErrors: typeof fieldErrors = {}
    if (!paymentAccountId) {
      nextErrors.account = 'Selecione a conta de pagamento.'
    }
    const parsed = parseMoneyInput(amount)
    if (!amount.trim() || Number.isNaN(parsed) || parsed <= 0) {
      nextErrors.amount = 'Informe um valor positivo.'
    }
    if (!paidOn) {
      nextErrors.date = 'Informe a data do pagamento.'
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setError('Revise os campos destacados antes de continuar.')
      return
    }
    const input = {
      paymentAccountId,
      amount: normalizeMoneyInput(amount),
      paidOn,
    }
    const signature = JSON.stringify(input)
    const key =
      attemptedSignature && attemptedSignature !== signature ? newIdempotencyKey() : idempotencyKey
    if (key !== idempotencyKey) {
      setIdempotencyKey(key)
    }
    setAttemptedSignature(signature)
    lastAttempt.current = { input, rawAmount: amount, key, createdAt: Date.now() }
    submitting.current = true
    save.mutate({ input, key })
  }

  /**
   * Relê a fatura antes de repetir um resultado incerto. A contagem de registros manuais iguais é
   * uma pista para o titular; não decide sozinha que houve baixa.
   */
  async function verifyResult() {
    if (!pending || verifying) {
      return
    }
    setVerifying(true)
    try {
      const updated = await cardsApi.invoice(invoiceId)
      setIntentExpired(Date.now() - pending.createdAt > IDEMPOTENCY_TTL_MS)
      const matchingPayments = (updated.payments ?? []).filter(
        (payment) =>
          payment.source === 'MANUAL' &&
          payment.status === 'CONFIRMED' &&
          payment.paidOn === pending.input.paidOn &&
          payment.amount === pending.input.amount,
      ).length
      setVerification({
        matchingPayments,
        paymentsTotal: updated.paymentsTotal,
        remaining: updated.outstanding,
      })
      setError(null)
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível reler a fatura. Tente novamente antes de repetir o registro.',
      )
    } finally {
      setVerifying(false)
    }
  }

  /** Só depois de conferir o histórico o titular libera uma nova intenção, com chave própria. */
  function startNewIntent() {
    pendingIntents.delete(invoiceId)
    lastAttempt.current = null
    setPending(null)
    setVerification(null)
    setIntentExpired(false)
    setIdempotencyKey(newIdempotencyKey())
    setAttemptedSignature(null)
    setFieldErrors({})
    setError(null)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Registrar pagamento"
      description={
        context
          ? `${context} · O pagamento reduz o saldo devedor e não cria nova despesa.`
          : 'O pagamento reduz o saldo devedor e não cria nova despesa.'
      }
      size="sm"
      busy={save.isPending}
      initialFocusRef={locked ? undefined : accountRef}
    >
      {error ? (
        <Alert variant="danger" className="mb-4">
          {error}
        </Alert>
      ) : null}

      {locked ? (
        <section
          aria-labelledby="invoice-payment-recovery"
          className="mb-4 space-y-2 rounded-card border border-line bg-surface-muted p-3 text-secondary text-ink"
        >
          <h3 id="invoice-payment-recovery" className="text-copy font-semibold text-ink">
            Resultado a confirmar
          </h3>
          <p className="text-ink-muted">
            {intentExpired
              ? 'A proteção de repetição de 24 h expirou. Confira o histórico antes de registrar de novo.'
              : 'Se a resposta anterior foi perdida, confira a fatura antes de repetir a mesma intenção.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={verifying}
            onClick={() => void verifyResult()}
          >
            Conferir resultado
          </Button>
          {verification ? (
            <div role="status" aria-live="polite" className="space-y-1">
              <p>
                {verification.matchingPayments === 0
                  ? 'Nenhum registro manual confirmado com este valor e data.'
                  : `${plural(
                      verification.matchingPayments,
                      'registro manual confirmado',
                      'registros manuais confirmados',
                    )} com este valor e data.`}
              </p>
              <p>
                Pago atual {formatMoney(verification.paymentsTotal, currency)} · Restante{' '}
                {formatMoney(verification.remaining, currency)}.
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={startNewIntent}>
                Iniciar novo registro
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <Field
          id="invoice-payment-account"
          label="Conta de pagamento"
          hint={`Somente contas ativas em ${currency}, exceto cartões de crédito.`}
          error={fieldErrors.account}
        >
          <Select
            ref={accountRef}
            id="invoice-payment-account"
            value={paymentAccountId}
            disabled={locked}
            aria-invalid={Boolean(fieldErrors.account)}
            aria-describedby={fieldErrors.account ? 'invoice-payment-account-error' : undefined}
            onChange={(event) => setPaymentAccountId(event.target.value)}
          >
            <option value="">Selecione</option>
            {paymentAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.alias ?? account.institutionName ?? account.id}
              </option>
            ))}
          </Select>
        </Field>

        {accountsQuery.isLoading ? (
          <p role="status" className="text-secondary text-ink-muted">
            Carregando contas de pagamento…
          </p>
        ) : null}

        {accountsQuery.isError ? (
          <Alert variant="danger" title="Contas de pagamento indisponíveis">
            <p>Não foi possível consultar as contas próprias desta moeda.</p>
            <button
              type="button"
              onClick={() => void accountsQuery.refetch()}
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
            >
              Tentar novamente
            </button>
          </Alert>
        ) : null}

        {accountsQuery.isSuccess && paymentAccounts.length === 0 ? (
          <p className="rounded-card border border-warning/35 bg-warning-soft p-3 text-secondary text-ink">
            Nenhuma conta ativa compatível com a moeda do cartão. Cadastre ou ative uma conta antes
            de registrar o pagamento.
          </p>
        ) : null}

        <Field
          id="invoice-payment-amount"
          label={`Valor (${currency === 'BRL' ? 'R$' : currency})`}
          hint={`Restante atual: ${formatMoney(outstanding, currency)}`}
          error={fieldErrors.amount}
        >
          <Input
            id="invoice-payment-amount"
            type="text"
            inputMode="decimal"
            value={amount}
            disabled={locked}
            aria-invalid={Boolean(fieldErrors.amount)}
            aria-describedby={fieldErrors.amount ? 'invoice-payment-amount-error' : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>

        {exceedsOutstanding ? (
          <p className="rounded-card border border-line bg-surface-muted p-2 text-secondary text-ink-muted">
            O valor supera o restante. O excedente pode virar crédito para faturas futuras.
          </p>
        ) : null}

        <Field id="invoice-payment-date" label="Data do pagamento" error={fieldErrors.date}>
          <Input
            id="invoice-payment-date"
            type="date"
            value={paidOn}
            disabled={locked}
            aria-invalid={Boolean(fieldErrors.date)}
            aria-describedby={fieldErrors.date ? 'invoice-payment-date-error' : undefined}
            onChange={(event) => setPaidOn(event.target.value)}
          />
        </Field>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            loading={save.isPending}
            loadingLabel="Registrando…"
            disabled={(accountsQuery.isSuccess && paymentAccounts.length === 0) || intentExpired}
          >
            {locked ? 'Confirmar novamente' : 'Registrar pagamento'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function today(): string {
  return todayIsoDate()
}
