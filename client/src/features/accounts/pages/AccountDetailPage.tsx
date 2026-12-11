import { accountsApi, transactionsApi } from '@/lib/api/finance'
import { useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { HeroFigure, ListRow, ListSection, Money } from '@/components/ui/v2'
import { Sheet } from '@/components/ui/v2/Sheet'
import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { formatDate, formatDateTime, todayIsoDate } from '@/lib/format'
import { ACCOUNT_STATUS_LABELS, ACCOUNT_SUBTYPE_LABELS, ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { invalidateAccountViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { transactionsPath } from '@/lib/transaction-links'
import { ApiError } from '@/lib/api/problem'

import { connectionStatusLabels } from '@/features/integration/syncLabels'

import { ReservedBalancesSection } from '../components/ReservedBalancesSection'

type AccountSheet = 'name' | 'broker' | 'data'
type CashPeriod = 'CURRENT_MONTH' | 'PREVIOUS_MONTH' | 'LAST_30_DAYS'

function periodRange(period: CashPeriod): { from: string; to: string } {
  const today = todayIsoDate()
  const date = new Date(`${today}T12:00:00Z`)
  if (period === 'LAST_30_DAYS') {
    const start = new Date(date)
    start.setUTCDate(start.getUTCDate() - 29)
    return { from: start.toISOString().slice(0, 10), to: today }
  }
  const offset = period === 'PREVIOUS_MONTH' ? -1 : 0
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1, 12))
  const end =
    period === 'CURRENT_MONTH'
      ? date
      : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 12))
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  }
}

export function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [sheet, setSheet] = useState<AccountSheet | null>(null)
  const [cashPeriod, setCashPeriod] = useState<CashPeriod>('CURRENT_MONTH')
  const range = periodRange(cashPeriod)

  const accountQuery = useQuery({
    queryKey: queryKeys.account(id ?? ''),
    queryFn: () => accountsApi.account(id ?? ''),
    enabled: Boolean(id),
  })
  const transactionsQuery = useQuery({
    queryKey: queryKeys.transactionFilters({
      accountId: id,
      limit: 5,
    }),
    queryFn: () =>
      transactionsApi.transactions({
        accountId: id ?? '',
        limit: 5,
      }),
    enabled: Boolean(id),
  })
  const cashQuery = useQuery({
    queryKey: queryKeys.accountCashSummary(id ?? '', range.from, range.to),
    queryFn: () => accountsApi.cashSummary(id ?? '', range.from, range.to),
    enabled: Boolean(id) && Boolean(accountQuery.data) && accountQuery.data?.type !== 'CREDIT',
  })

  const account = accountQuery.data
  const accountId = account?.id ?? id ?? ''

  const rename = useMemo(
    () => async (displayName: string) => {
      const updated = await accountsApi.renameAccount(accountId, displayName)
      queryClient.setQueryData(queryKeys.account(accountId), updated)
      await invalidateAccountViews(queryClient)
      return updated
    },
    [accountId, queryClient],
  )

  const resetName = useMemo(
    () => async () => {
      const updated = await accountsApi.resetAccountName(accountId)
      queryClient.setQueryData(queryKeys.account(accountId), updated)
      await invalidateAccountViews(queryClient)
      return updated
    },
    [accountId, queryClient],
  )

  const investmentFlag = useMutation({
    mutationFn: (investmentAccount: boolean) =>
      accountsApi.updateAccountInvestment(accountId, investmentAccount),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.account(accountId), updated)
      await invalidateAccountViews(queryClient)
      await queryClient.invalidateQueries({ queryKey: queryKeys.investments })
    },
  })

  const reservedBalancesQuery = useQuery({
    queryKey: queryKeys.accountReservedBalances(accountId),
    queryFn: () => accountsApi.reservedBalances(accountId),
    enabled: Boolean(accountId) && Boolean(account?.hasReservedBalance),
  })

  const renameReservedBalance = useMutation({
    mutationFn: ({ id, displayName }: { id: string; displayName: string }) =>
      accountsApi.renameReservedBalance(id, displayName),
    onSuccess: async () => {
      await reservedBalancesQuery.refetch()
      await queryClient.invalidateQueries({ queryKey: queryKeys.wealth })
    },
  })

  const resetReservedBalanceName = useMutation({
    mutationFn: (id: string) => accountsApi.resetReservedBalanceName(id),
    onSuccess: async () => {
      await reservedBalancesQuery.refetch()
      await queryClient.invalidateQueries({ queryKey: queryKeys.wealth })
    },
  })

  if (accountQuery.isLoading) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <span className="sr-only">Carregando conta…</span>
        <Skeleton className="h-24 w-full max-w-2xl rounded-panel" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    )
  }

  if (accountQuery.isError || !account) {
    const notFound = accountQuery.error instanceof ApiError && accountQuery.error.status === 404
    return (
      <Alert
        variant="danger"
        title={notFound ? 'Conta não encontrada' : 'Não foi possível carregar a conta'}
      >
        {accountQuery.error instanceof ApiError
          ? accountQuery.error.message
          : 'Não foi possível carregar a conta.'}{' '}
        {notFound ? (
          <Link
            to="/wealth#contas"
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Voltar para contas
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void accountQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        )}
      </Alert>
    )
  }

  if (account.type === 'CREDIT') {
    return <Navigate to={`/cards/${account.id}`} replace />
  }

  const transactions = transactionsQuery.data?.items ?? []
  const cash = cashQuery.data

  const notes = [
    account.status === 'ACTIVE'
      ? null
      : (ACCOUNT_STATUS_LABELS[account.status ?? ''] ?? 'Não informado'),
    account.currency !== 'BRL' ? `Moeda ${account.currency}` : null,
  ].filter(Boolean)

  return (
    <PageFrame width="narrow" className="space-y-4">
      <div className="space-y-1">
        <PageHeader
          back={{ to: '/wealth#contas', label: 'Contas' }}
          title={account.alias ?? 'Sem apelido'}
        />
        {notes.length > 0 ? (
          <p className="text-secondary text-ink-muted">{notes.join(' · ')}</p>
        ) : null}
      </div>

      <div>
        <HeroFigure
          caption="Saldo atual"
          value={account.currentBalance}
          currency={account.currency}
          className="px-2"
        />
        <p className="px-2 text-secondary text-ink-muted">
          {account.origin === 'MANUAL'
            ? account.balanceReferenceAt
              ? `Saldo derivado do valor de referência de ${formatDate(account.balanceReferenceAt)}.`
              : 'Data de referência não informada.'
            : 'Valor informado pela instituição na última sincronização.'}
        </p>
        <ListSection title="Referência do saldo" variant="group" flat>
          <ListRow
            title={account.origin === 'MANUAL' ? 'Saldo de referência' : 'Saldo na origem'}
            value={
              account.referenceBalance == null ? (
                'Não informado'
              ) : (
                <Money value={account.referenceBalance} currency={account.currency} />
              )
            }
          />
          <ListRow
            title="Data de referência"
            value={
              account.balanceReferenceAt ? formatDate(account.balanceReferenceAt) : 'Não informada'
            }
          />
          <ListRow
            title="Origem do saldo atual"
            value={account.origin === 'MANUAL' ? 'Derivado dos movimentos' : 'Instituição'}
          />
        </ListSection>
        {account.connectionStatus === 'ITEM_UNAVAILABLE' ||
        account.connectionStatus === 'AUTHORIZATION_EXPIRED' ||
        account.connectionStatus === 'CREDENTIAL_FAILURE' ? (
          <p className="mt-2 rounded-control bg-warning-soft p-2 text-secondary text-ink">
            Conexão indisponível. O último saldo e a referência conhecidos foram preservados; os
            valores não são apresentados como atuais.
          </p>
        ) : null}
      </div>

      <ListSection
        title="Caixa do período"
        subtitle={
          <label className="block font-medium text-ink" htmlFor="account-cash-period">
            Período
            <Select
              id="account-cash-period"
              className="mt-1 min-w-44"
              value={cashPeriod}
              onChange={(event) => setCashPeriod(event.target.value as CashPeriod)}
            >
              <option value="CURRENT_MONTH">Mês atual</option>
              <option value="PREVIOUS_MONTH">Mês anterior</option>
              <option value="LAST_30_DAYS">Últimos 30 dias</option>
            </Select>
          </label>
        }
        status={
          cashQuery.isLoading ? (
            <p role="status" className="px-2 text-copy text-ink-muted">
              Carregando caixa do período…
            </p>
          ) : cashQuery.isError ? (
            <Alert variant="danger" title="Caixa do período indisponível">
              {cashQuery.error instanceof ApiError
                ? cashQuery.error.message
                : 'Não foi possível apurar entradas e saídas deste período.'}{' '}
              <button
                type="button"
                onClick={() => void cashQuery.refetch()}
                className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </Alert>
          ) : undefined
        }
      >
        {cash ? (
          <>
            <ListRow
              title="Entradas"
              value={<Money value={cash.inflows} currency={cash.currency} tone="income" />}
            />
            <ListRow
              title="Saídas"
              value={<Money value={cash.outflows} currency={cash.currency} />}
            />
            <ListRow
              title="Variação de caixa"
              value={<Money value={cash.net} currency={cash.currency} />}
            />
          </>
        ) : null}
      </ListSection>
      {cash ? (
        <p className="px-2 text-secondary text-ink-muted">
          {formatDate(cash.from)} a {formatDate(cash.to)}
          {cash.coverage === 'COMPLETE' ? '' : ' · O extrato da instituição pode ser parcial.'}
          {cash.coverage === 'DERIVED' && cash.inflows === '0.00' && cash.outflows === '0.00'
            ? ' · Nenhum movimento local no período.'
            : ''}
        </p>
      ) : null}

      <ListSection
        title="Últimos lançamentos"
        action={{ label: 'Ver no Extrato', href: transactionsPath({ accountId: account.id }) }}
        empty="Nenhum lançamento nesta conta."
        status={
          transactionsQuery.isLoading ? (
            <p role="status" className="px-2 text-copy text-ink-muted">
              Carregando movimentações…
            </p>
          ) : transactionsQuery.isError ? (
            <Alert variant="danger" title="Movimentações indisponíveis">
              {transactionsQuery.error instanceof ApiError
                ? transactionsQuery.error.message
                : 'Não foi possível carregar as movimentações desta conta.'}{' '}
              <button
                type="button"
                onClick={() => void transactionsQuery.refetch()}
                className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
              >
                Tentar novamente
              </button>
            </Alert>
          ) : undefined
        }
      >
        {transactions.map((transaction) => (
          <ListRow
            key={transaction.id}
            title={transaction.description || 'Sem descrição'}
            subtitle={[
              formatDate(transaction.postedOn),
              transaction.categoryName,
              transaction.status === 'PENDING' ? 'Pendente' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            value={
              <Money
                value={transaction.amount}
                currency={transaction.currency}
                tone={Number(transaction.amount) < 0 ? 'ink' : 'income'}
              />
            }
          />
        ))}
      </ListSection>

      {account.hasReservedBalance ? (
        <ReservedBalancesSection
          account={account}
          items={reservedBalancesQuery.data?.items ?? []}
          loading={reservedBalancesQuery.isLoading}
          error={reservedBalancesQuery.isError}
          onRename={(reservedBalanceId, displayName) =>
            renameReservedBalance.mutateAsync({ id: reservedBalanceId, displayName })
          }
          onReset={(reservedBalanceId) => resetReservedBalanceName.mutateAsync(reservedBalanceId)}
          onRetry={() => void reservedBalancesQuery.refetch()}
        />
      ) : null}

      {account.currency !== 'BRL' ? (
        <Alert variant="warning" title={`Conta em ${account.currency}`}>
          O saldo é exibido na moeda original. Ele não entra nos totais consolidados em BRL.
        </Alert>
      ) : null}

      <ListSection title="Ajustes">
        {account.origin === 'IMPORTED' ? (
          <ListRow
            title="Nome de exibição"
            value={account.alias ?? 'Sem apelido'}
            chevron
            onClick={() => setSheet('name')}
          />
        ) : (
          <ListRow title="Editar conta manual" chevron href={`/accounts/${account.id}/edit`} />
        )}
        {account.origin === 'IMPORTED' ? (
          <ListRow
            title="Conta da corretora"
            value={account.investmentAccount ? 'Ativa' : 'Inativa'}
            chevron
            onClick={() => setSheet('broker')}
          />
        ) : null}
        <ListRow title="Dados da conta" chevron onClick={() => setSheet('data')} />
      </ListSection>

      <Sheet open={sheet === 'name'} onClose={() => setSheet(null)} title="Nome da conta" size="sm">
        <DisplayNameEditor
          currentName={account.alias ?? null}
          originalName={account.providerName ?? null}
          customized={Boolean(account.nameCustomized)}
          onRename={rename}
          onReset={resetName}
        />
      </Sheet>

      <Sheet
        open={sheet === 'broker'}
        onClose={() => setSheet(null)}
        title="Conta da corretora"
        size="sm"
      >
        <label className="flex min-h-11 items-start gap-2 text-copy text-ink">
          <input
            type="checkbox"
            checked={Boolean(account.investmentAccount)}
            disabled={investmentFlag.isPending}
            onChange={(event) => investmentFlag.mutate(event.target.checked)}
            className="mt-1 size-4 accent-primary"
          />
          <span>
            Usar esta conta para aportes e resgates.
            {investmentFlag.isPending ? ' Salvando…' : ''}
          </span>
        </label>
        {investmentFlag.isError ? (
          <p role="alert" className="mt-2 text-copy text-danger">
            {investmentFlag.error instanceof ApiError
              ? investmentFlag.error.message
              : 'Não foi possível atualizar a marcação.'}
          </p>
        ) : null}
      </Sheet>

      <Sheet
        open={sheet === 'data'}
        onClose={() => setSheet(null)}
        title="Dados da conta"
        size="md"
      >
        <ul className="divide-y divide-divider">
          <ListRow title="Tipo" value={ACCOUNT_TYPE_LABELS[account.type] ?? account.type} />
          <ListRow title="Moeda" value={account.currency} />
          <ListRow
            title="Estado"
            value={ACCOUNT_STATUS_LABELS[account.status ?? ''] ?? 'Não informado'}
          />
          {account.connectionStatus ? (
            <ListRow
              title="Conexão"
              value={connectionStatusLabels[account.connectionStatus] ?? account.connectionStatus}
            />
          ) : null}
          <ListRow title="Última sincronização" value={formatDateTime(account.lastSyncAt)} />
          <ListRow
            title="Subtipo"
            value={
              account.subtype
                ? (ACCOUNT_SUBTYPE_LABELS[account.subtype] ?? 'Outro')
                : 'Não informado'
            }
          />
          <ListRow title="Origem" value={account.origin === 'IMPORTED' ? 'Importada' : 'Manual'} />
          {account.providerName ? (
            <ListRow title="Nome na instituição" value={account.providerName} />
          ) : null}
          <ListRow title="Identificador" value={<span className="break-all">{account.id}</span>} />
        </ul>
      </Sheet>
    </PageFrame>
  )
}
