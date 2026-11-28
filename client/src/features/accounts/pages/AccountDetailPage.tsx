import { accountsApi, transactionsApi, type ReservedBalanceTreatment } from '@/lib/api/finance'
import { useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, IdCard, Settings2, Wallet } from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/tabs'
import { DisplayNameEditor } from '@/components/DisplayNameEditor'
import { formatDate, formatDateTime, formatMoney, todayIsoDate } from '@/lib/format'
import { ACCOUNT_STATUS_LABELS, ACCOUNT_SUBTYPE_LABELS, ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { invalidateAccountViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'

import { connectionStatusLabels } from '@/features/integration/syncLabels'

import { ReservedBalancesSection } from '../components/ReservedBalancesSection'

type AccountTab = 'overview' | 'transactions' | 'settings'
type CashPeriod = 'CURRENT_MONTH' | 'PREVIOUS_MONTH' | 'LAST_30_DAYS'

function parseTab(value: string | null): AccountTab {
  return value === 'transactions' || value === 'settings' ? value : 'overview'
}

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
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const tab = parseTab(searchParams.get('tab'))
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
      limit: 20,
      from: range.from,
      to: range.to,
    }),
    queryFn: () =>
      transactionsApi.transactions({
        accountId: id ?? '',
        limit: 20,
        from: range.from,
        to: range.to,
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

  const reservedBalanceTreatment = useMutation({
    mutationFn: (treatment: ReservedBalanceTreatment) =>
      accountsApi.updateReservedBalanceTreatment(accountId, treatment),
    onSuccess: async (updated) => {
      queryClient.setQueryData(queryKeys.account(accountId), updated)
      await queryClient.invalidateQueries({ queryKey: queryKeys.wealth })
    },
  })

  function selectTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next === 'overview') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: false })
  }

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
            to="/accounts"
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

  return (
    <div className="space-y-6">
      <Link
        to="/accounts"
        className="inline-flex min-h-11 items-center gap-1 text-body-sm font-medium text-action underline underline-offset-4 hover:text-action-hover"
      >
        ← Contas
      </Link>

      <PageHeader
        overline={ACCOUNT_TYPE_LABELS[account.type] ?? account.type}
        title={account.alias ?? 'Sem apelido'}
        description={[
          account.institutionName ?? 'Instituição não informada',
          account.origin === 'IMPORTED' ? 'Importada' : 'Manual',
        ].join(' · ')}
        meta={
          <>
            <Badge variant={account.status === 'ACTIVE' ? 'income' : 'warning'}>
              {ACCOUNT_STATUS_LABELS[account.status ?? ''] ?? 'Não informado'}
            </Badge>
            {account.currency !== 'BRL' ? (
              <Badge variant="warning">Moeda {account.currency}</Badge>
            ) : null}
            {account.nameCustomized && account.providerName ? (
              <span className="text-caption text-ink-muted">
                Nome original: {account.providerName}
              </span>
            ) : null}
          </>
        }
      />

      <Tabs value={tab} onValueChange={selectTab}>
        <TabList label="Seções da conta">
          <Tab value="overview">Visão geral</Tab>
          <Tab value="transactions">Movimentações</Tab>
          <Tab value="settings">Configurações</Tab>
        </TabList>

        <TabPanel value="overview">
          <div className="space-y-4">
            <Card className="p-5 sm:p-6">
              <p className="overline text-ink-muted">Saldo atual</p>
              <p className="numeric mt-2 text-metric-xl font-bold tracking-tight text-ink">
                {formatMoney(account.currentBalance, account.currency)}
              </p>
              <p className="mt-2 text-body-sm text-ink-muted">
                {account.origin === 'MANUAL'
                  ? account.balanceReferenceAt
                    ? `Saldo derivado do valor de referência de ${formatDate(account.balanceReferenceAt)}.`
                    : 'Data de referência não informada.'
                  : 'Valor informado pela instituição na última sincronização.'}
              </p>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-body-sm sm:grid-cols-2">
                <div>
                  <dt className="text-caption text-ink-muted">
                    {account.origin === 'MANUAL' ? 'Saldo de referência' : 'Saldo na origem'}
                  </dt>
                  <dd className="numeric text-ink">
                    {account.referenceBalance == null
                      ? 'Não informado'
                      : formatMoney(account.referenceBalance, account.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-muted">Data de referência</dt>
                  <dd className="text-ink">
                    {account.balanceReferenceAt
                      ? formatDate(account.balanceReferenceAt)
                      : 'Não informada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-muted">Origem do saldo atual</dt>
                  <dd className="text-ink">
                    {account.origin === 'MANUAL' ? 'Derivado dos movimentos' : 'Instituição'}
                  </dd>
                </div>
              </dl>
              {account.connectionStatus === 'ITEM_UNAVAILABLE' ||
              account.connectionStatus === 'AUTHORIZATION_EXPIRED' ||
              account.connectionStatus === 'CREDENTIAL_FAILURE' ? (
                <p className="mt-2 rounded-control border border-warning/35 bg-warning-soft p-2 text-caption text-ink">
                  Conexão indisponível. O último saldo e a referência conhecidos foram preservados;
                  os valores não são apresentados como atuais.
                </p>
              ) : null}
            </Card>

            <Card className="p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-section-title font-semibold text-ink">Caixa do período</h2>
                  <p className="mt-1 text-caption text-ink-muted">
                    Entradas e saídas efetivadas no período.
                  </p>
                </div>
                <label className="text-caption font-medium text-ink" htmlFor="account-cash-period">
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
              </div>

              {cashQuery.isLoading ? (
                <p role="status" className="mt-4 text-body-sm text-ink-muted">
                  Carregando caixa do período…
                </p>
              ) : null}
              {cashQuery.isError ? (
                <Alert variant="danger" className="mt-4" title="Caixa do período indisponível">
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
              ) : null}
              {cashQuery.data ? (
                <>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-control border border-line bg-surface-muted p-3">
                      <dt className="text-caption text-ink-muted">Entradas</dt>
                      <dd className="numeric mt-1 text-body-sm font-semibold text-income">
                        {formatMoney(cashQuery.data.inflows, cashQuery.data.currency)}
                      </dd>
                    </div>
                    <div className="rounded-control border border-line bg-surface-muted p-3">
                      <dt className="text-caption text-ink-muted">Saídas</dt>
                      <dd className="numeric mt-1 text-body-sm font-semibold text-expense">
                        {formatMoney(cashQuery.data.outflows, cashQuery.data.currency)}
                      </dd>
                    </div>
                    <div className="rounded-control border border-line bg-surface-muted p-3">
                      <dt className="text-caption text-ink-muted">Variação de caixa</dt>
                      <dd className="numeric mt-1 text-body-sm font-semibold text-ink">
                        {formatMoney(cashQuery.data.net, cashQuery.data.currency)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-caption text-ink-muted">
                    {formatDate(cashQuery.data.from)} a {formatDate(cashQuery.data.to)} ·{' '}
                    {cashQuery.data.coverage === 'COMPLETE'
                      ? 'Cobertura completa dos movimentos locais.'
                      : 'Cobertura derivada dos movimentos locais; o extrato da instituição pode ser parcial.'}
                  </p>
                  {cashQuery.data.coverage === 'DERIVED' &&
                  cashQuery.data.inflows === '0.00' &&
                  cashQuery.data.outflows === '0.00' ? (
                    <p className="mt-1 text-caption text-ink-muted">
                      Nenhum movimento local no período.
                    </p>
                  ) : null}
                </>
              ) : null}
            </Card>

            <Card className="p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-section-title font-semibold text-ink">
                    Movimentações recentes
                  </h2>
                  <p className="text-caption text-ink-muted">
                    Período do extrato: {formatDate(range.from)} a {formatDate(range.to)}.
                  </p>
                </div>
                <Link
                  to={`/transactions?accountId=${account.id}&from=${range.from}&to=${range.to}`}
                  className="inline-flex min-h-11 items-center gap-2 text-body-sm inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                >
                  <ArrowLeftRight aria-hidden="true" className="size-4" />
                  Abrir extrato
                </Link>
              </div>

              {transactionsQuery.isLoading ? (
                <p role="status" className="mt-3 text-body-sm text-ink-muted">
                  Carregando movimentações…
                </p>
              ) : null}
              {transactionsQuery.isError ? (
                <Alert variant="danger" className="mt-3" title="Movimentações indisponíveis">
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
              ) : null}
              {transactionsQuery.isSuccess && transactions.length === 0 ? (
                <p className="mt-3 rounded-card border border-line bg-surface-muted p-4 text-body-sm text-ink-muted">
                  Nenhuma movimentação registrada neste período.
                </p>
              ) : null}
              {transactions.length > 0 ? (
                <ul className="mt-3 divide-y divide-line rounded-card border border-line">
                  {transactions.map((transaction) => (
                    <li
                      key={transaction.id}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-body-sm font-medium text-ink">
                          {transaction.description || 'Sem descrição'}
                        </p>
                        <p className="text-caption text-ink-muted">
                          {formatDate(transaction.postedOn)}
                          {transaction.status === 'PENDING' ? ' · Pendente' : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'numeric shrink-0 text-body-sm font-semibold',
                          Number(transaction.amount) < 0 ? 'text-expense' : 'text-income',
                        )}
                      >
                        {formatMoney(transaction.amount, transaction.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>

            {account.hasReservedBalance ? (
              <ReservedBalancesSection
                account={account}
                items={reservedBalancesQuery.data?.items ?? []}
                loading={reservedBalancesQuery.isLoading}
                error={reservedBalancesQuery.isError}
                onRename={(reservedBalanceId, displayName) =>
                  renameReservedBalance.mutateAsync({
                    id: reservedBalanceId,
                    displayName,
                  })
                }
                onReset={(reservedBalanceId) =>
                  resetReservedBalanceName.mutateAsync(reservedBalanceId)
                }
                onTreatmentChange={(treatment) => reservedBalanceTreatment.mutateAsync(treatment)}
                onRetry={() => void reservedBalancesQuery.refetch()}
              />
            ) : null}

            <Card className="p-5">
              <h2 className="text-section-title font-semibold text-ink">Dados da conta</h2>
              <dl className="mt-4 grid gap-x-6 gap-y-3 text-body-sm sm:grid-cols-[180px_1fr]">
                <dt className="text-ink-muted">Tipo</dt>
                <dd className="text-ink">{ACCOUNT_TYPE_LABELS[account.type] ?? account.type}</dd>
                <dt className="text-ink-muted">Moeda</dt>
                <dd className="text-ink">{account.currency}</dd>
                <dt className="text-ink-muted">Estado</dt>
                <dd className="text-ink">
                  {ACCOUNT_STATUS_LABELS[account.status ?? ''] ?? 'Não informado'}
                </dd>
                {account.connectionStatus ? (
                  <>
                    <dt className="text-ink-muted">Conexão</dt>
                    <dd className="text-ink">
                      {connectionStatusLabels[account.connectionStatus] ?? account.connectionStatus}
                    </dd>
                  </>
                ) : null}
                <dt className="text-ink-muted">Última sincronização</dt>
                <dd className="text-ink">{formatDateTime(account.lastSyncAt)}</dd>
                <dt className="text-ink-muted">Subtipo</dt>
                <dd className="text-ink">
                  {account.subtype
                    ? (ACCOUNT_SUBTYPE_LABELS[account.subtype] ?? 'Outro')
                    : 'Não informado'}
                </dd>
              </dl>
            </Card>

            {account.currency !== 'BRL' ? (
              <Alert variant="warning" title={`Conta em ${account.currency}`}>
                O saldo é exibido na moeda original. Ele não entra nos totais consolidados em BRL.
              </Alert>
            ) : null}
          </div>
        </TabPanel>

        <TabPanel value="transactions">
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-section-title font-semibold text-ink">
                  Movimentações recentes
                </h2>
                <p className="text-caption text-ink-muted">
                  Período do extrato: {formatDate(range.from)} a {formatDate(range.to)}.
                </p>
              </div>
              <Link
                to={`/transactions?accountId=${account.id}&from=${range.from}&to=${range.to}`}
                className="inline-flex min-h-11 items-center gap-2 text-body-sm inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 hover:text-action-hover"
              >
                <ArrowLeftRight aria-hidden="true" className="size-4" />
                Abrir transações
              </Link>
            </div>

            {transactionsQuery.isLoading ? (
              <p role="status" className="text-body-sm text-ink-muted">
                Carregando movimentações…
              </p>
            ) : null}
            {transactionsQuery.isError ? (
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
            ) : null}
            {transactionsQuery.isSuccess && transactions.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
                Nenhuma movimentação registrada nesta conta.
              </p>
            ) : null}
            {transactions.length > 0 ? (
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {transactions.map((transaction) => (
                  <li
                    key={transaction.id}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-body-sm font-medium text-ink">
                        {transaction.description || 'Sem descrição'}
                      </p>
                      <p className="text-caption text-ink-muted">
                        {formatDate(transaction.postedOn)}
                        {transaction.categoryName ? ` · ${transaction.categoryName}` : ''}
                        {transaction.status === 'PENDING' ? ' · Pendente' : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'numeric shrink-0 text-body-sm font-semibold',
                        Number(transaction.amount) < 0 ? 'text-expense' : 'text-income',
                      )}
                    >
                      {formatMoney(transaction.amount, transaction.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </TabPanel>

        <TabPanel value="settings">
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Settings2 aria-hidden="true" className="size-4 text-ink-muted" />
                <h2 className="text-section-title font-semibold text-ink">Nome e identificação</h2>
              </div>
              {account.origin === 'IMPORTED' ? (
                <div className="mt-4">
                  <p className="text-body-sm text-ink-muted">
                    O nome de exibição é local. Os dados bancários continuam vindo da instituição.
                  </p>
                  <div className="mt-3">
                    <DisplayNameEditor
                      currentName={account.alias ?? null}
                      originalName={account.providerName ?? null}
                      customized={Boolean(account.nameCustomized)}
                      onRename={rename}
                      onReset={resetName}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-body-sm text-ink-muted">
                    Conta manual: edite saldo de referência, observações e estado.
                  </p>
                  <Link
                    to={`/accounts/${account.id}/edit`}
                    className={cn(buttonVariants({ variant: 'secondary' }))}
                  >
                    <IdCard aria-hidden="true" className="size-4" />
                    Editar conta manual
                  </Link>
                </div>
              )}
            </Card>

            {account.origin === 'IMPORTED' ? (
              <Card className="p-5">
                <div className="flex items-center gap-2">
                  <Wallet aria-hidden="true" className="size-4 text-ink-muted" />
                  <h2 className="text-section-title font-semibold text-ink">
                    Conta para investimentos
                  </h2>
                </div>
                <p className="mt-2 text-body-sm text-ink-muted">
                  Aportes e resgates usam esta conta como origem e destino. A marcação não altera o
                  saldo nem os lançamentos.
                </p>
                <label className="mt-3 flex items-start gap-2 rounded-card border border-line bg-surface-muted p-3 text-body-sm text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(account.investmentAccount)}
                    disabled={investmentFlag.isPending}
                    onChange={(event) => investmentFlag.mutate(event.target.checked)}
                    className="mt-1 size-4 accent-[var(--df-primary)]"
                  />
                  <span>
                    Usar esta conta para aportes e resgates.
                    {investmentFlag.isPending ? ' Salvando…' : ''}
                  </span>
                </label>
                {investmentFlag.isError ? (
                  <p role="alert" className="mt-2 text-body-sm text-expense">
                    {investmentFlag.error instanceof ApiError
                      ? investmentFlag.error.message
                      : 'Não foi possível atualizar a marcação.'}
                  </p>
                ) : null}
              </Card>
            ) : null}

            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Wallet aria-hidden="true" className="size-4 text-ink-muted" />
                <h2 className="text-section-title font-semibold text-ink">Origem dos dados</h2>
              </div>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-body-sm sm:grid-cols-[180px_1fr]">
                <dt className="text-ink-muted">Origem</dt>
                <dd className="text-ink">
                  {account.origin === 'IMPORTED' ? 'Importada' : 'Manual'}
                </dd>
                <dt className="text-ink-muted">Identificador da conta</dt>
                <dd className="break-all text-ink-muted">{account.id}</dd>
                {account.providerName ? (
                  <>
                    <dt className="text-ink-muted">Nome na instituição</dt>
                    <dd className="text-ink">{account.providerName}</dd>
                  </>
                ) : null}
              </dl>
            </Card>
          </div>
        </TabPanel>
      </Tabs>
    </div>
  )
}
