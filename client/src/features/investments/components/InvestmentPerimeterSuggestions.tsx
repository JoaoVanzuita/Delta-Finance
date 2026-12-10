import { useEffect, useRef, useState } from 'react'

import { useMutation } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { accountsApi, type InvestmentPerimeterSuggestionList } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'

interface InvestmentPerimeterSuggestionsProps {
  readonly suggestions: InvestmentPerimeterSuggestionList
  readonly connectionNames?: ReadonlyMap<string, string>
  readonly onConfirmed: () => void
}

/**
 * Conta de investimento do perímetro (R20).
 *
 * <p>Conexão com exatamente uma candidata é confirmada sozinha, sem pergunta. Só quando há mais de
 * uma candidata (ou a confirmação automática falha) aparece uma pergunta em linha para escolher.
 */
export function InvestmentPerimeterSuggestions({
  suggestions,
  connectionNames,
  onConfirmed,
}: InvestmentPerimeterSuggestionsProps) {
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [attempted, setAttempted] = useState<string | null>(null)
  const [failedAuto, setFailedAuto] = useState<ReadonlySet<string>>(new Set())
  const autoTried = useRef(new Set<string>())
  const confirm = useMutation({
    mutationFn: (accountId: string) => accountsApi.updateAccountInvestment(accountId, true),
    onSuccess: () => onConfirmed(),
  })

  const single = suggestions.items.filter((connection) => connection.accounts.length === 1)
  useEffect(() => {
    for (const connection of single) {
      const accountId = connection.accounts[0]?.accountId
      if (!accountId || autoTried.current.has(accountId)) continue
      autoTried.current.add(accountId)
      accountsApi
        .updateAccountInvestment(accountId, true)
        .then(() => onConfirmed())
        .catch(() => setFailedAuto((previous) => new Set(previous).add(connection.connectionId)))
    }
    // `single` muda a cada resposta; a ref garante uma tentativa por conta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestions])

  const asking = suggestions.items.filter(
    (connection) => connection.accounts.length > 1 || failedAuto.has(connection.connectionId),
  )
  if (asking.length === 0) return null

  const error =
    confirm.error instanceof ApiError
      ? confirm.error.message
      : confirm.isError
        ? 'Não foi possível confirmar a conta.'
        : null

  return (
    <section aria-labelledby="investment-perimeter-heading" className="mx-4 space-y-3">
      <h2 id="investment-perimeter-heading" className="text-copy font-semibold text-ink">
        Qual é a sua conta de investimento?
      </h2>

      {error ? (
        <Alert variant="danger" title="Conta não confirmada">
          {error}{' '}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              if (attempted) confirm.mutate(attempted)
            }}
            disabled={confirm.isPending || !attempted}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}

      <ul className="space-y-3">
        {asking.map((connection, index) => {
          const name = connectionNames?.get(connection.connectionId)
          const current = selected[connection.connectionId] ?? ''
          return (
            <li key={connection.connectionId} className="rounded-card bg-surface p-4">
              <p className="text-copy font-medium text-ink">{name ?? `Conexão ${index + 1}`}</p>
              <fieldset className="mt-1">
                <legend className="sr-only">Contas candidatas da conexão</legend>
                {connection.accounts.map((account) => (
                  <label
                    key={account.accountId}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-copy text-ink"
                  >
                    <input
                      type="radio"
                      name={`perimeter-${connection.connectionId}`}
                      value={account.accountId}
                      checked={current === account.accountId}
                      onChange={() =>
                        setSelected((previous) => ({
                          ...previous,
                          [connection.connectionId]: account.accountId,
                        }))
                      }
                    />
                    {account.displayName}
                  </label>
                ))}
              </fieldset>
              <Button
                type="button"
                className="mt-2"
                disabled={!current || confirm.isPending}
                onClick={() => {
                  setAttempted(current)
                  confirm.mutate(current)
                }}
              >
                Confirmar
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
