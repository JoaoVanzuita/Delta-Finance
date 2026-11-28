import { useState } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api/problem'
import { queryKeys } from '@/lib/query-keys'

import { integrationsApi, type Integration } from '@/lib/api/finance'
import { SecretField } from './SecretField'

interface AdvancedPluggyCredentialsSectionProps {
  readonly integration: Integration | undefined
  readonly onSaved?: (integration: Integration) => void
  readonly onCancel?: () => void
  readonly submitLabel?: string
  readonly disabled?: boolean
  /** Mostra o botão “Validar sem salvar”. */
  readonly allowValidateWithoutSaving?: boolean
}

/**
 * Credenciais do Meu Pluggy em seção avançada reutilizável.
 *
 * O Client Secret é write-only: nunca é reidratado, nunca vai para o
 * localStorage e é limpo após o envio. Credenciais novas são validadas antes de
 * substituir as existentes; em falha, a configuração anterior permanece.
 */
export function AdvancedPluggyCredentialsSection({
  integration,
  onSaved,
  onCancel,
  submitLabel = 'Salvar credenciais',
  disabled = false,
  allowValidateWithoutSaving = true,
}: AdvancedPluggyCredentialsSectionProps) {
  const queryClient = useQueryClient()
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () =>
      integrationsApi.saveCredentials({
        clientId: clientId.trim(),
        clientSecret,
      }),
    onSuccess: (saved) => {
      setClientId('')
      setClientSecret('')
      setError(null)
      setMessage(null)
      queryClient.setQueryData(queryKeys.integration, saved)
      void queryClient.invalidateQueries({ queryKey: queryKeys.connections })
      onSaved?.(saved)
    },
    onError: (caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível validar as credenciais. Tente novamente.',
      )
    },
  })

  const validate = useMutation({
    mutationFn: () =>
      integrationsApi.validateCredentials({ clientId: clientId.trim(), clientSecret }),
    onSuccess: () => {
      setError(null)
      setMessage('Credenciais válidas. Salve para ativar a integração.')
    },
    onError: (caught) => {
      setMessage(null)
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Não foi possível validar as credenciais. Tente novamente.',
      )
    },
  })

  const busy = save.isPending || validate.isPending || disabled

  function submit() {
    setError(null)
    setMessage(null)
    if (!clientId.trim() || !clientSecret) {
      setError('Informe Client ID e Client Secret.')
      return
    }
    save.mutate()
  }

  function validateOnly() {
    setError(null)
    setMessage(null)
    if (!clientId.trim() || !clientSecret) {
      setError('Informe Client ID e Client Secret.')
      return
    }
    validate.mutate()
  }

  return (
    <div className="space-y-4">
      {integration?.clientIdMasked ? (
        <p className="text-body-sm text-ink-muted">
          Client ID configurado:{' '}
          <span className="font-medium text-ink">{integration.clientIdMasked}</span>
        </p>
      ) : (
        <p className="text-body-sm text-ink-muted">
          Use a aplicação pessoal criada no Meu Pluggy. O Delta apenas lê os dados que você
          autorizar e não executa pagamentos.
        </p>
      )}

      {message ? (
        <Alert variant="success" role="status">
          {message}
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      ) : null}

      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <Field id="pluggy-client-id" label="Client ID">
          <Input
            id="pluggy-client-id"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            autoComplete="off"
            disabled={busy}
          />
        </Field>

        <SecretField
          label="Client Secret"
          value={clientSecret}
          onChange={setClientSecret}
          hint="Para substituir, informe um novo Client Secret; o valor atual não é exibido novamente."
          autoComplete="off"
          disabled={busy}
        />

        <div className="flex flex-wrap justify-end gap-2">
          {onCancel ? (
            <Button variant="secondary" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
          ) : null}
          {allowValidateWithoutSaving ? (
            <Button
              variant="secondary"
              disabled={busy}
              loading={validate.isPending}
              loadingLabel="Validando…"
              onClick={validateOnly}
            >
              Validar sem salvar
            </Button>
          ) : null}
          <Button type="submit" disabled={busy} loading={save.isPending} loadingLabel="Salvando…">
            {submitLabel}
          </Button>
        </div>
      </form>
    </div>
  )
}
