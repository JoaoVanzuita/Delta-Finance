import { accountsApi, syncApi, type Account } from '@/lib/api/finance'
import { dashboardApi } from '@/features/dashboard/api'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Landmark, Plus, Settings2, Wallet, WalletCards } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { DataFreshnessBadge } from '@/components/DataFreshnessBadge'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, formatDateTime, formatMoney, plural } from '@/lib/format'
import { ACCOUNT_STATUS_LABELS, ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { queryKeys } from '@/lib/query-keys'
import { cn } from '@/lib/cn'
import { ApiError } from '@/lib/api/problem'
import { ConnectInstitutionLink } from '@/features/integration/components/ConnectInstitutionLink'
import { CardsSection } from '@/features/cards/components/CardsSection'
import { coverageStateLabels, connectionStatusLabels } from '@/features/integration/syncLabels'

const BALANCE_TYPES = new Set<Account['type']>(['BANK', 'CASH', 'WALLET'])

function isEligible(account: Account): boolean {
  return (
    BALANCE_TYPES.has(account.type) &&
    account.status === 'ACTIVE' &&
    account.currency === 'BRL' &&
    Boolean(account.currentBalance)
  )
}

function institutionName(account: Account): string {
  return account.institutionName?.trim() || 'Sem instituição informada'
}

function balanceReferenceLabel(account: Account): string {
  return account.balanceReferenceAt
    ? `Saldo em ${formatDate(account.balanceReferenceAt)}`
    : 'Data do saldo indisponível'
}

function updateUnconfirmed(account: Account): boolean {
  return (
    account.origin === 'IMPORTED' &&
    Boolean(account.balanceReferenceAt) &&
    (account.balanceFreshnessState === 'UNKNOWN' ||
      account.balanceFreshnessState === 'POSSIBLY_OUTDATED')
  )
}

function exclusionReason(account: Account): string {
  if (account.status !== 'ACTIVE') return 'Fora do total: conta inativa'
  if (!BALANCE_TYPES.has(account.type)) return 'Fora do total: tipo não soma'
  if (account.currency !== 'BRL') return `Fora do total: ${account.currency}`
  if (!account.currentBalance) return 'Fora do total: saldo não informado'
  return 'Fora do total'
}

function coverageLabel(account: Account): string {
  if (account.origin === 'MANUAL') {
    return 'Somente lançamentos locais'
  }
  const coverage = account.balanceCoverageState
  return coverage
    ? (coverageStateLabels[coverage] ?? 'Situação não informada')
    : 'Situação não informada'
}

/**
 * Contas bancárias, carteiras e dinheiro.
 *
 * O total consolidado usa a leitura autoritativa do domínio com a mesma seleção de contas. A
 * cobertura e o frescor de cada linha vêm do escopo da própria conta, nunca do estado da conexão.
 */
export function AccountsPage() {
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null)
  const location = useLocation()
  const cardsRef = useRef<HTMLElement>(null)
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const allAccounts = accountsQuery.data?.items ?? []
  const accounts = allAccounts.filter((account) => account.type !== 'CREDIT')
  const eligible = accounts.filter(isEligible)
  const otherAccounts = accounts.filter((account) => !isEligible(account))
  const effectiveSelected =
    selectedIds === null
      ? null
      : selectedIds.filter((id) => eligible.some((account) => account.id === id))
  const selection = effectiveSelected ?? eligible.map((account) => account.id)
  const nothingSelected = effectiveSelected !== null && effectiveSelected.length === 0

  // A chave e o filtro acompanham a mesma seleção; nenhuma consulta por linha.
  const summaryQuery = useQuery({
    queryKey:
      effectiveSelected === null
        ? queryKeys.dashboardSummary
        : queryKeys.dashboardSummaryFor(selection),
    queryFn: () =>
      dashboardApi.summary(effectiveSelected === null ? {} : { accountIds: effectiveSelected }),
    enabled: accountsQuery.isSuccess && !nothingSelected,
  })
  const summary = summaryQuery.data
  const total = summary?.currentBalance
  const selectedCount = nothingSelected ? 0 : selection.length
  const syncStatusQuery = useQuery({ queryKey: queryKeys.syncStatus, queryFn: syncApi.syncStatus })
  const selectedInstitutionNames = Array.from(
    new Set(
      (nothingSelected ? [] : accounts.filter((account) => selection.includes(account.id))).map(
        (account) => institutionName(account),
      ),
    ),
  )

  const groups = new Map<string, Account[]>()
  for (const account of eligible) {
    const key = institutionName(account)
    const current = groups.get(key) ?? []
    current.push(account)
    groups.set(key, current)
  }
  const otherGroups = new Map<string, Account[]>()
  for (const account of otherAccounts) {
    const key = institutionName(account)
    const current = otherGroups.get(key) ?? []
    current.push(account)
    otherGroups.set(key, current)
  }

  function toggleAccount(id: string) {
    setSelectedIds((current) => {
      const base = current ?? eligible.map((account) => account.id)
      return base.includes(id) ? base.filter((candidate) => candidate !== id) : [...base, id]
    })
  }

  // Favoritos antigos de /cards chegam com #cartoes e precisam rolar e focar a seção.
  useEffect(() => {
    if (location.hash !== '#cartoes') return
    const frame = window.requestAnimationFrame(() => {
      const section = cardsRef.current
      if (!section) return
      section.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      section.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [location.hash])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas e cartões"
        description="Saldos das contas e faturas dos cartões no mesmo lugar."
        actions={
          <>
            <ConnectInstitutionLink from="accounts" />
            <Link to="/accounts/new" className={cn(buttonVariants({ variant: 'secondary' }))}>
              <Plus aria-hidden="true" className="size-4" />
              Nova conta manual
            </Link>
            <a href="#cartoes" className={cn(buttonVariants({ variant: 'ghost' }))}>
              <WalletCards aria-hidden="true" className="size-4" />
              Ver cartões
            </a>
          </>
        }
      />

      <nav aria-label="Seções de contas" className="border-b border-line">
        <ul className="-mb-px flex gap-1">
          <li>
            <a
              href="#contas"
              className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-body-sm font-semibold text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Contas
            </a>
          </li>
          <li>
            <a
              href="#cartoes"
              className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-body-sm font-semibold text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Cartões
            </a>
          </li>
        </ul>
      </nav>

      {accountsQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          <span className="sr-only">Carregando contas…</span>
          <Skeleton className="h-36 rounded-panel" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-52 rounded-card" />
            <Skeleton className="h-52 rounded-card" />
          </div>
        </div>
      ) : null}

      {accountsQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as contas">
          {accountsQuery.error instanceof ApiError
            ? accountsQuery.error.message
            : 'Tente novamente em instantes.'}{' '}
          <button
            type="button"
            onClick={() => void accountsQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      {accountsQuery.isSuccess && accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="size-5" />}
          title="Nenhuma conta bancária"
          description="Conecte uma instituição ou crie uma conta manual."
          action={
            <div className="flex flex-wrap gap-2">
              <ConnectInstitutionLink from="accounts" />
              <Link to="/accounts/new" className={cn(buttonVariants({ variant: 'secondary' }))}>
                Criar conta manual
              </Link>
            </div>
          }
        />
      ) : null}

      {summaryQuery.isError ? (
        <Alert variant="danger" title="Saldo consolidado indisponível">
          {summaryQuery.error instanceof ApiError
            ? summaryQuery.error.message
            : 'As contas continuam disponíveis, mas não foi possível calcular o total.'}{' '}
          <button
            type="button"
            onClick={() => void summaryQuery.refetch()}
            className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4"
          >
            Tentar novamente
          </button>
        </Alert>
      ) : null}

      <section id="contas" aria-labelledby="accounts-heading" className="space-y-4">
        <h2 id="accounts-heading" className="text-section-title font-semibold text-ink">
          Contas
        </h2>
        {accounts.length > 0 ? (
          <>
            <Card variant="primary" className="p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="overline text-ink-muted">Saldo atual das contas</p>
                  <p className="numeric mt-2 text-metric-xl font-bold tracking-tight text-ink">
                    {eligible.length === 0
                      ? 'Sem conta elegível'
                      : nothingSelected
                        ? 'Nenhuma conta selecionada'
                        : total === undefined
                          ? 'Carregando saldo…'
                          : formatMoney(total, 'BRL')}
                  </p>
                  <p className="mt-1 text-body-sm text-ink-muted">
                    {selectedCount} de {plural(eligible.length, 'conta ativa', 'contas ativas')} em
                    BRL · bancos, carteiras e dinheiro.
                  </p>
                  <div className="mt-2">
                    <DataFreshnessBadge
                      quality={summary?.balanceQuality ?? {}}
                      connections={syncStatusQuery.data?.connections}
                      lastSuccessfulSyncAt={summary?.lastSuccessfulSyncAt}
                      institutionNames={selectedInstitutionNames}
                      selectionEmpty={nothingSelected}
                      loading={summaryQuery.isLoading || syncStatusQuery.isLoading}
                      error={syncStatusQuery.isError}
                      onRetry={() => void syncStatusQuery.refetch()}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(null)}
                    className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-3 text-caption font-semibold text-ink hover:bg-surface-muted"
                  >
                    Todas as contas
                  </button>
                  <Link
                    to="/settings/integration"
                    className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-body-sm inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4 hover:text-action-hover"
                  >
                    <Settings2 aria-hidden="true" className="size-4" />
                    Gerenciar conexões
                  </Link>
                </div>
              </div>
              {otherAccounts.length > 0 ? (
                <p className="mt-4 rounded-control border border-warning/35 bg-warning-soft p-3 text-caption text-ink">
                  {plural(otherAccounts.length, 'conta', 'contas')} fora do total: inativas, sem
                  saldo conhecido ou em outra moeda. Elas aparecem abaixo na moeda original.
                </p>
              ) : null}
            </Card>

            {groups.size > 0 ? (
              <section aria-label="Contas em uso" className="space-y-4">
                <div className="space-y-6">
                  {Array.from(groups.entries())
                    .sort(([left], [right]) => left.localeCompare(right, 'pt-BR'))
                    .map(([institution, institutionAccounts]) => (
                      <div key={institution} className="space-y-3">
                        <h3 className="flex items-center gap-2 text-body-sm font-semibold text-ink">
                          <Landmark aria-hidden="true" className="size-4 text-ink-muted" />
                          {institution}
                        </h3>
                        <ul className="grid gap-4 sm:grid-cols-2">
                          {institutionAccounts.map((account) => (
                            <li key={account.id} className="min-w-0">
                              <AccountCard
                                account={account}
                                selected={selection.includes(account.id)}
                                onToggle={() => toggleAccount(account.id)}
                                showInstitution={false}
                                showStatus={false}
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                </div>
              </section>
            ) : null}

            {otherAccounts.length > 0 ? (
              <details className="group rounded-card border border-line bg-surface">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-body-sm font-semibold text-ink marker:content-none">
                  <span className="inline-flex items-center gap-2">
                    Outras contas
                    <Badge variant="neutral">{otherAccounts.length}</Badge>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 text-ink-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="border-t border-line p-4">
                  <div className="space-y-4">
                    {Array.from(otherGroups.entries())
                      .sort(([left], [right]) => left.localeCompare(right, 'pt-BR'))
                      .map(([institution, institutionAccounts]) => (
                        <div key={institution} className="space-y-2">
                          <h4 className="flex items-center gap-2 text-caption font-semibold text-ink">
                            <Landmark aria-hidden="true" className="size-4 text-ink-muted" />
                            {institution}
                          </h4>
                          <ul className="grid gap-3 sm:grid-cols-2">
                            {institutionAccounts.map((account) => (
                              <li key={account.id} className="min-w-0">
                                <AccountCard account={account} muted />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                  </div>
                </div>
              </details>
            ) : null}
          </>
        ) : null}
      </section>

      <section
        ref={cardsRef}
        id="cartoes"
        tabIndex={-1}
        aria-labelledby="cards-heading"
        className="scroll-mt-24 space-y-4 focus-visible:outline-none"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="cards-heading" className="text-section-title font-semibold text-ink">
              Cartões
            </h2>
            <p className="text-caption text-ink-muted">
              Faturas e limite dos cartões de crédito, separados do saldo das contas.
            </p>
          </div>
          <ConnectInstitutionLink from="cards" variant="secondary" size="sm" />
        </div>
        <CardsSection />
      </section>
    </div>
  )
}

function AccountCard({
  account,
  muted = false,
  selected = false,
  onToggle,
  showInstitution = true,
  showStatus = true,
}: {
  readonly account: Account
  readonly muted?: boolean
  readonly selected?: boolean
  readonly onToggle?: () => void
  readonly showInstitution?: boolean
  readonly showStatus?: boolean
}) {
  const inactive = account.status !== 'ACTIVE'
  const foreign = account.currency !== 'BRL'

  return (
    <article
      className={cn(
        'flex h-full min-w-0 flex-col gap-4 rounded-card border p-4',
        muted
          ? 'border-line bg-surface-muted/60'
          : 'border-line bg-surface shadow-[var(--shadow-card)]',
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-body-sm font-semibold text-ink">
            {account.alias ?? 'Sem apelido'}
          </h4>
          <p className="mt-0.5 truncate text-caption text-ink-muted">
            {showInstitution ? `${institutionName(account)} · ` : ''}
            {ACCOUNT_TYPE_LABELS[account.type] ?? account.type}
            {account.origin === 'IMPORTED' ? ' · Importada' : ' · Manual'}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {showStatus || inactive ? (
            <Badge variant={inactive ? 'warning' : 'income'}>
              {ACCOUNT_STATUS_LABELS[account.status ?? ''] ?? '—'}
            </Badge>
          ) : null}
          {muted ? <Badge variant="warning">{exclusionReason(account)}</Badge> : null}
          {!BALANCE_TYPES.has(account.type) ? (
            <Badge variant="neutral">Fora do saldo em BRL</Badge>
          ) : null}
          {account.status === 'ACTIVE' && !account.currentBalance ? (
            <Badge variant="warning">Sem saldo conhecido</Badge>
          ) : null}
          {account.hasReservedBalance ? <Badge variant="info">Reserva</Badge> : null}
          {foreign ? <Badge variant="warning">Moeda {account.currency}</Badge> : null}
        </div>
      </div>

      <div>
        <p className="text-caption text-ink-muted">Saldo atual</p>
        <p className="numeric mt-1 text-metric-md font-semibold text-ink">
          {formatMoney(account.currentBalance, account.currency)}
        </p>
        <p className="mt-0.5 text-caption text-ink-muted">{balanceReferenceLabel(account)}</p>
        {account.hasReservedBalance ? (
          <p className="mt-1 text-caption text-ink-muted">
            Reservado{' '}
            <span className="numeric text-ink-muted">
              {formatMoney(account.reservedBalanceTotal, account.currency)}
            </span>
          </p>
        ) : null}
        <details className="mt-2 rounded-control border border-line bg-surface-muted/60 px-3 py-2 text-caption">
          <summary className="cursor-pointer font-medium text-ink">Detalhes da atualização</summary>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            <dt className="text-ink-muted">Dados compartilhados</dt>
            <dd className="text-right text-ink-muted">{coverageLabel(account)}</dd>
            {account.origin === 'IMPORTED' ? (
              <>
                <dt className="text-ink-muted">Consulta local</dt>
                <dd className="text-right text-ink-muted">{formatDateTime(account.lastSyncAt)}</dd>
              </>
            ) : null}
            <dt className="text-ink-muted">Conexão de origem</dt>
            <dd className="text-right text-ink-muted">
              {account.origin === 'MANUAL'
                ? 'Lançamentos locais'
                : (connectionStatusLabels[account.connectionStatus ?? ''] ?? 'Não informada')}
            </dd>
          </dl>
        </details>
      </div>

      {updateUnconfirmed(account) ? (
        <p className="text-caption text-warning">Atualização do banco não confirmada.</p>
      ) : null}

      {onToggle ? (
        <label className="flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 text-caption font-medium text-ink">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggle}
            className="size-4 accent-[var(--df-primary)]"
          />
          Incluir {account.alias ?? 'esta conta'} no total
        </label>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <Link
          to={`/accounts/${account.id}`}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
        >
          Ver detalhes
        </Link>
        <Link
          to={`/transactions?accountId=${account.id}`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
        >
          Transações
        </Link>
      </div>
    </article>
  )
}
