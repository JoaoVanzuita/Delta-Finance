import { useState } from 'react'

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
 * Pergunta contextual para confirmar a conta bancária do perímetro de investimento.
 *
 * <p>Nada é marcado automaticamente: a pessoa escolhe a conta e confirma. Quando a conexão tem
 * mais de uma candidata, todas aparecem. Uma falha preserva as opções para nova tentativa.
 */
export function InvestmentPerimeterSuggestions({
  suggestions,
  connectionNames,
  onConfirmed,
}: InvestmentPerimeterSuggestionsProps) {
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [attempted, setAttempted] = useState<string | null>(null)
  const confirm = useMutation({
    mutationFn: (accountId: string) => accountsApi.updateAccountInvestment(accountId, true),
    onSuccess: () => onConfirmed(),
  })

  if (suggestions.items.length === 0) return null

  const error =
    confirm.error instanceof ApiError
      ? confirm.error.message
      : confirm.isError
        ? 'Não foi possível confirmar a conta.'
        : null

  return (
    <section
      aria-labelledby="investment-perimeter-heading"
      className="space-y-3 rounded-panel border border-primary/25 bg-primary-soft p-4"
    >
      <div>
        <h2 id="investment-perimeter-heading" className="text-section-title font-semibold text-ink">
          Qual conta é a sua conta de investimento?
        </h2>
        <p className="mt-1 text-body-sm text-ink-muted">
          Confirme a conta que recebe os créditos da corretora. Isso ajuda a reconhecer os proventos
          sem sair desta tela. Você pode desfazer depois em Contas.
        </p>
      </div>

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
        {suggestions.items.map((connection, index) => {
          const name = connectionNames?.get(connection.connectionId)
          const current = selected[connection.connectionId] ?? ''
          return (
            <li
              key={connection.connectionId}
              className="rounded-card border border-line bg-surface p-4"
            >
              <p className="text-body-sm font-semibold text-ink">
                {name ?? `Conexão ${index + 1}`}
              </p>
              <fieldset className="mt-2 space-y-2">
                <legend className="sr-only">Contas candidatas da conexão</legend>
                {connection.accounts.map((account) => (
                  <label
                    key={account.accountId}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm text-ink"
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
                className="mt-3"
                disabled={!current || confirm.isPending}
                onClick={() => {
                  setAttempted(current)
                  confirm.mutate(current)
                }}
              >
                Confirmar conta
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
