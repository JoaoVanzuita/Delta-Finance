import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { ListRow, ListSection, Money, Sheet } from '@/components/ui/v2'
import { accountsApi, transactionsApi } from '@/lib/api/finance'
import { formatDate } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

interface AccountSheetProps {
  readonly accountId: string | null
  readonly onClose: () => void
}

/**
 * Conta aberta a partir do Patrimônio: saldo, reserva (soma no patrimônio) e os últimos
 * lançamentos, com atalho para o Extrato da conta.
 */
export function AccountSheet({ accountId, onClose }: AccountSheetProps) {
  const accountQuery = useQuery({
    queryKey: queryKeys.account(accountId ?? ''),
    queryFn: () => accountsApi.account(accountId ?? ''),
    enabled: Boolean(accountId),
  })
  const recentQuery = useQuery({
    queryKey: queryKeys.transactionFilters({ accountId, scope: 'wealth-sheet' }),
    queryFn: () => transactionsApi.transactions({ limit: 5, accountId: accountId ?? undefined }),
    enabled: Boolean(accountId),
  })
  const account = accountQuery.data
  const recent = recentQuery.data?.items ?? []
  const reserve = account?.hasReservedBalance ? account.reservedBalanceTotal : null

  return (
    <Sheet
      open={accountId !== null}
      onClose={onClose}
      title={account ? (account.alias ?? account.institutionName ?? 'Conta') : 'Conta'}
      description={account?.institutionName ?? undefined}
      footer={
        accountId ? (
          <div className="flex items-center justify-between gap-3">
            <Link
              to={`/transactions?accountId=${accountId}`}
              className="flex min-h-11 items-center text-primary hover:underline"
            >
              Ver no Extrato
            </Link>
            {account?.origin === 'MANUAL' ? (
              <Link
                to={`/accounts/${accountId}/edit`}
                className="flex min-h-11 items-center text-primary hover:underline"
              >
                Editar conta
              </Link>
            ) : (
              <Link
                to={`/accounts/${accountId}`}
                className="flex min-h-11 items-center text-primary hover:underline"
              >
                Detalhes
              </Link>
            )}
          </div>
        ) : null
      }
    >
      {accountQuery.isLoading ? (
        <p role="status" className="px-5 py-4 text-secondary text-ink-muted">
          Carregando…
        </p>
      ) : null}
      {accountQuery.isError ? (
        <p role="alert" className="px-5 py-4 text-secondary text-danger">
          Não foi possível carregar a conta.
        </p>
      ) : null}
      {account ? (
        <div className="space-y-1 pb-2">
          <p className="px-5 pt-3 text-secondary text-ink-muted">Saldo</p>
          <p className="px-5 text-hero">
            <Money value={account.currentBalance} currency={account.currency} size="hero" />
          </p>
          {reserve ? (
            <p className="px-5 pt-2 text-copy text-ink-muted">
              Reserva <Money value={reserve} currency={account.currency} bare /> (soma no
              patrimônio)
            </p>
          ) : null}
          {recent.length > 0 ? (
            <ListSection title="Últimos lançamentos" headingLevel={3} flat>
              {recent.map((transaction) => (
                <ListRow
                  key={transaction.id}
                  title={transaction.description}
                  subtitle={formatDate(transaction.postedOn).slice(0, 5)}
                  value={
                    <Money
                      value={transaction.amount}
                      currency={transaction.currency}
                      bare
                      tone={Number(transaction.amount) > 0 ? 'income' : 'ink'}
                    />
                  }
                />
              ))}
            </ListSection>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  )
}
