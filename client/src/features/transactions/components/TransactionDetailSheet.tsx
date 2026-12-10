import { useState } from 'react'
import type { ReactNode } from 'react'

import { FileText, History, ReceiptText, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Disclosure } from '@/components/ui/disclosure'
import { Money, Sheet } from '@/components/ui/v2'
import { SpendingSwitch } from '@/features/transactions/components/SpendingSwitch'
import { Alert } from '@/components/ui/alert'
import { MoneyText } from '@/features/dashboard/visibility'
import { CategoryQuickEdit } from '@/features/transactions/components/CategoryQuickEdit'
import { TransactionMatchingPanel } from '@/features/transactions/components/TransactionMatchingPanel'
import { TransactionTagsEditor } from '@/features/transactions/components/TransactionTagsEditor'
import { transactionsApi, type Transaction } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { formatDate, formatDateTime } from '@/lib/format'
import { invalidateTransactionViews } from '@/lib/invalidation'
import {
  CATEGORY_CORRECTION_ORIGIN_LABELS,
  CATEGORY_PROVENANCE_LABEL,
  CATEGORY_RULE_MATCHER_LABELS,
  CATEGORY_SOURCE_LABELS,
  TECHNICAL_DETAILS_LABEL,
  TRANSACTION_STATUS_LABELS,
} from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'

import { DeleteManualTransaction } from './DeleteManualTransaction'

const FIELD_LABELS: Record<string, string> = {
  description: 'Descrição',
  amount: 'Valor',
  postedOn: 'Data',
  categoryId: 'Categoria',
  notes: 'Observações',
  relatedTransactionId: 'Transação original',
  excludedFromAnalysis: 'Participação nas análises',
}

const RECONCILIATION_LABELS: Record<string, string> = {
  NONE: 'Nenhuma correspondência',
  PENDING_MATCH: 'Aguardando confirmação',
  MATCHED: 'Movimento interno conciliado',
  SOURCE_REMOVED: 'Removida na origem',
}

/**
 * Um lançamento só tem detalhe técnico quando o modelo de leitura traz proveniência, origem
 * externa, correção registrada ou histórico. Sem nada disso o bloco recolhido mostra o estado
 * vazio, e não uma lista de linhas "não informado".
 */
function hasTechnicalDetails(display: Transaction, historyCount: number): boolean {
  const candidates = [
    display.categorySource,
    display.categoryRuleId,
    display.providerCategory,
    display.descriptionSource,
    display.amountSource,
    display.externalIdMasked,
    display.suggestedCategoryId,
    display.suggestionReason,
    display.reconciliationState,
    display.relatedTransactionId,
    display.invoiceId,
  ]
  return (
    candidates.some((value) => Boolean(value)) ||
    (display.editedFields ?? []).length > 0 ||
    historyCount > 0
  )
}

export function TransactionDetailSheet({
  transaction,
  open,
  onClose,
  accountName,
  onCorrect,
  returnLink,
}: {
  readonly transaction: Transaction | null
  readonly open: boolean
  readonly onClose: () => void
  readonly accountName?: string
  readonly onCorrect: (transaction: Transaction) => void
  readonly returnLink?: ReactNode
}) {
  const queryClient = useQueryClient()
  const transactionId = transaction?.id
  const detailQuery = useQuery({
    queryKey: queryKeys.transactionDetail(transactionId ?? ''),
    queryFn: () => transactionsApi.transaction(transactionId as string),
    enabled: open && Boolean(transactionId),
  })
  const historyQuery = useQuery({
    queryKey: queryKeys.transactionCategoryHistory(transactionId ?? ''),
    queryFn: () => transactionsApi.categoryHistory(transactionId as string),
    enabled: open && Boolean(transactionId),
  })
  const display = detailQuery.data ?? transaction
  // O bloco de detalhes técnicos começa recolhido e volta a recolher ao trocar de lançamento.
  const [technical, setTechnical] = useState<{ id?: string; open: boolean }>({ open: false })
  const technicalOpen = technical.id === transactionId && technical.open
  const revert = useMutation({
    mutationFn: (previousCategoryId: string | null) =>
      transactionsApi.correctTransaction(transactionId as string, {
        categoryId: previousCategoryId ?? undefined,
        clearCategory: previousCategoryId === null,
      }),
    onSuccess: async () => {
      await invalidateTransactionViews(queryClient)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactionDetail(transactionId ?? ''),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactionCategoryHistory(transactionId ?? ''),
        }),
      ])
    },
  })

  const counts = display ? !display.excludedFromAnalysis : true

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Detalhes"
      footer={
        display ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {display.invoiceId ? (
              <Link
                to={`/invoices/${display.invoiceId}`}
                className="inline-flex min-h-11 items-center gap-2 text-copy font-medium text-primary"
              >
                <ReceiptText aria-hidden="true" className="size-4" />
                Abrir fatura
              </Link>
            ) : (
              <span />
            )}
            <Button type="button" variant="secondary" onClick={() => onCorrect(display)}>
              Corrigir
            </Button>
          </div>
        ) : undefined
      }
    >
      {returnLink}
      {detailQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar os detalhes">
          <p>
            {detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : 'Os metadados completos da transação não puderam ser consultados.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 min-h-11"
            onClick={() => void detailQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}
      {display ? (
        <div className="space-y-5">
          <section className="text-center">
            <p className="text-copy text-ink-muted">{display.description || 'Sem descrição'}</p>
            <Money
              value={display.amount}
              currency={display.currency}
              size="hero"
              signDisplay="auto"
              tone={Number(display.amount) < 0 ? 'ink' : 'income'}
              className="mt-1 text-[2.5rem]"
            />
            <p className="mt-1 text-secondary text-ink-muted">
              {formatDate(display.postedOn)}
              {display.status === 'PENDING' ? ' · Pendente' : ''}
              {display.currency !== 'BRL' ? ` · ${display.currency}` : ''}
            </p>
          </section>

          <section aria-label="Conta nos gastos">
            <SpendingSwitch
              transaction={display}
              counts={counts}
              onDone={() => void detailQuery.refetch()}
            />
          </section>

          <section>
            <h4 className="mb-2 text-copy font-semibold text-ink">Categoria</h4>
            <CategoryQuickEdit transaction={display} key={display.categoryId ?? 'sem-categoria'} />
          </section>

          <TransactionTagsEditor
            transaction={display}
            key={display.id}
            onSaved={() => void detailQuery.refetch()}
          />

          <TransactionMatchingPanel
            transaction={display}
            onChanged={() => void detailQuery.refetch()}
          />

          <dl className="grid grid-cols-[6rem_1fr] gap-y-2 text-copy">
            <dt className="text-ink-muted">Conta</dt>
            <dd className="text-ink">{accountName ?? 'Conta não identificada'}</dd>
            <dt className="text-ink-muted">Data</dt>
            <dd className="text-ink">{formatDate(display.postedOn)}</dd>
            <dt className="text-ink-muted">Notas</dt>
            <dd className="text-ink">{display.notes ?? 'Nenhuma nota.'}</dd>
          </dl>

          <Disclosure
            title={TECHNICAL_DETAILS_LABEL}
            hint="auditoria e suporte"
            open={technicalOpen}
            onOpenChange={(open) => setTechnical({ id: transactionId, open })}
            emptyMessage="Nenhum detalhe técnico registrado para este lançamento."
          >
            {hasTechnicalDetails(display, historyQuery.data?.items?.length ?? 0) ? (
              <div className="space-y-3">
                <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[200px_1fr]">
                  <dt className="text-ink-muted">{CATEGORY_PROVENANCE_LABEL}</dt>
                  <dd className="text-ink">
                    {display.categorySource
                      ? (CATEGORY_SOURCE_LABELS[display.categorySource] ?? display.categorySource)
                      : 'Origem não registrada (histórico)'}
                  </dd>
                  {display.categoryRuleId ? (
                    <>
                      <dt className="text-ink-muted">Regra aplicada</dt>
                      <dd className="text-ink">
                        {display.categoryRuleName ?? display.categoryRuleId}
                        {display.categoryRuleVersion
                          ? ` · versão ${display.categoryRuleVersion}`
                          : ''}
                        {display.categoryRulePriority != null
                          ? ` · prioridade ${display.categoryRulePriority}`
                          : ''}
                      </dd>
                      {display.categoryRuleMatcherKind ? (
                        <>
                          <dt className="text-ink-muted">Condição correspondida</dt>
                          <dd className="text-ink">
                            {CATEGORY_RULE_MATCHER_LABELS[display.categoryRuleMatcherKind] ??
                              display.categoryRuleMatcherKind}
                            {display.categoryRuleMatcherValue
                              ? `: “${display.categoryRuleMatcherValue}”`
                              : ''}
                          </dd>
                        </>
                      ) : null}
                      {display.categoryRuleCurrentVersion != null &&
                      display.categoryRuleVersion != null &&
                      display.categoryRuleCurrentVersion !== display.categoryRuleVersion ? (
                        <>
                          <dt className="text-ink-muted">Regra alterada</dt>
                          <dd className="text-ink">
                            A regra está na versão {display.categoryRuleCurrentVersion}; esta
                            transação foi classificada pela versão {display.categoryRuleVersion}.
                          </dd>
                        </>
                      ) : null}
                    </>
                  ) : null}
                  <dt className="text-ink-muted">Categoria da instituição</dt>
                  <dd className="text-ink">{display.providerCategory ?? 'Não informada'}</dd>
                  <dt className="text-ink-muted">Descrição original</dt>
                  <dd className="text-ink">{display.descriptionSource ?? 'Igual à efetiva'}</dd>
                  <dt className="text-ink-muted">Valor e moeda de origem</dt>
                  <dd className="text-ink">
                    {display.amountSource ? (
                      <MoneyText
                        value={display.amountSource}
                        currency={display.sourceCurrency ?? display.currency}
                      />
                    ) : (
                      'Igual ao efetivo'
                    )}
                  </dd>
                  <dt className="text-ink-muted">ID externo</dt>
                  <dd className="text-ink">{display.externalIdMasked ?? 'Não informado'}</dd>
                  <dt className="text-ink-muted">Origem do lançamento</dt>
                  <dd className="text-ink">
                    {display.source === 'IMPORTED' ? 'Importada' : 'Manual'}
                  </dd>
                  <dt className="text-ink-muted">Moeda</dt>
                  <dd className="text-ink">{display.currency}</dd>
                  <dt className="text-ink-muted">Estado</dt>
                  <dd className="text-ink">
                    {TRANSACTION_STATUS_LABELS[display.status] ?? display.status}
                  </dd>
                  <dt className="text-ink-muted">Conciliação</dt>
                  <dd className="text-ink">
                    {RECONCILIATION_LABELS[display.reconciliationState ?? ''] ?? 'Não informada'}
                  </dd>
                  {display.relatedTransactionId ? (
                    <>
                      <dt className="text-ink-muted">Transação original</dt>
                      <dd className="text-ink">Vinculada para reembolso/chargeback</dd>
                    </>
                  ) : null}
                  {display.invoiceId ? (
                    <>
                      <dt className="text-ink-muted">Fatura</dt>
                      <dd className="text-ink">Vinculada a uma fatura</dd>
                    </>
                  ) : null}
                </dl>

                {display.suggestedCategoryId || display.suggestionReason ? (
                  <section className="rounded-card border border-line p-3">
                    <h4 className="text-body-sm font-semibold text-ink">Categoria sugerida</h4>
                    <p className="mt-1 text-caption text-ink-muted">
                      {display.suggestedCategoryName ?? display.suggestedCategoryId}
                      {display.suggestionReason ? ` · ${display.suggestionReason}` : ''}
                    </p>
                  </section>
                ) : null}

                {(display.editedFields ?? []).length > 0 ? (
                  <section className="rounded-card border border-line p-3">
                    <h4 className="flex items-center gap-2 text-body-sm font-semibold text-ink">
                      <FileText aria-hidden="true" className="size-4 text-ink-muted" />
                      Dados de correção
                    </h4>
                    <p className="mt-1 text-caption text-ink-muted">
                      Campos corrigidos manualmente:{' '}
                      {(display.editedFields ?? [])
                        .map((field) => FIELD_LABELS[field] ?? field)
                        .join(', ') || 'nenhum'}
                    </p>
                  </section>
                ) : null}

                <section aria-labelledby="category-history-title">
                  <h4
                    id="category-history-title"
                    className="flex items-center gap-2 text-body-sm font-semibold text-ink"
                  >
                    <History aria-hidden="true" className="size-4 text-ink-muted" />
                    Histórico de categoria
                  </h4>
                  {historyQuery.isError ? (
                    <Alert variant="danger" className="mt-2">
                      Não foi possível carregar o histórico de categoria.
                    </Alert>
                  ) : null}
                  {(historyQuery.data?.items ?? []).length === 0 ? (
                    <p className="mt-2 text-caption text-ink-muted">Nenhuma correção registrada.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line rounded-card border border-line">
                      {(historyQuery.data?.items ?? []).map((entry) => (
                        <li key={entry.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                          <span className="min-w-0 flex-1 text-caption text-ink">
                            {entry.oldCategoryName ?? 'Sem categoria'} →{' '}
                            {entry.newCategoryName ?? 'Sem categoria'}
                            <span className="block text-ink-muted">
                              {entry.origin
                                ? (CATEGORY_CORRECTION_ORIGIN_LABELS[entry.origin] ?? entry.origin)
                                : 'Correção'}
                              {' · '}
                              {formatDateTime(entry.changedAt)}
                            </span>
                            {entry.categoryRuleName ? (
                              <span className="block text-ink-muted">
                                Regra: {entry.categoryRuleName}
                              </span>
                            ) : null}
                            {entry.reason ? (
                              <span className="block text-ink-muted">Motivo: {entry.reason}</span>
                            ) : null}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11"
                            onClick={() => revert.mutate(entry.oldCategoryId ?? null)}
                            loading={revert.isPending}
                            loadingLabel="Revertendo…"
                            leadingIcon={<RotateCcw aria-hidden="true" className="size-4" />}
                          >
                            Reverter
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {revert.error ? (
                    <p role="alert" className="mt-2 text-caption text-expense">
                      {revert.error instanceof ApiError
                        ? revert.error.message
                        : 'Não foi possível reverter a categoria.'}
                    </p>
                  ) : null}
                </section>
              </div>
            ) : undefined}
          </Disclosure>

          <DeleteManualTransaction transaction={display} />
        </div>
      ) : null}
    </Sheet>
  )
}
