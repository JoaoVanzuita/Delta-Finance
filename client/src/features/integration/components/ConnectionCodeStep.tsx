import { useRef, useState } from 'react'

import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Landmark } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api/problem'

import { connectionsApi, type Connection } from '@/lib/api/finance'
import { ConnectionLimitNotice } from './ConnectionLimitNotice'

interface ConnectionCodeStepProps {
  readonly connectionCount: number
  readonly connectionLimit?: number
  readonly connectionLimitCheckedAt?: string
  readonly onConnected: (connection: Connection) => void
  readonly onManageConnections: () => void
}

const FIELD_ID = 'connection-code'

/**
 * Etapa “Código da conexão”.
 *
 * O código identifica a autorização da instituição no Meu Pluggy, não a conta
 * ou o cartão. A validação acontece no servidor; nenhuma conexão é criada sem
 * um Item válido. O valor digitado nunca é persistido no navegador.
 */
export function ConnectionCodeStep({
  connectionCount,
  connectionLimit,
  connectionLimitCheckedAt,
  onConnected,
  onManageConnections,
}: ConnectionCodeStepProps) {
  const [itemId, setItemId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const limitReached = connectionLimit !== undefined && connectionCount >= connectionLimit

  const add = useMutation({
    mutationFn: (value: string) =>
      connectionsApi.addConnection(value, { enqueueInitialImport: true }),
    onSuccess: (connection) => {
      setItemId('')
      setError(null)
      setDuplicate(false)
      onConnected(connection)
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        if (caught.code === 'ITEM_ALREADY_CONNECTED') {
          setDuplicate(true)
          setError(null)
          return
        }
        setError(caught.fieldMessage('itemId') ?? caught.message)
        requestAnimationFrame(() => inputRef.current?.focus())
        return
      }
      setError('Não foi possível validar a conexão. Tente novamente.')
      requestAnimationFrame(() => inputRef.current?.focus())
    },
  })

  function submit() {
    setDuplicate(false)
    setError(null)
    if (limitReached) {
      onManageConnections()
      return
    }
    if (!itemId.trim()) {
      setError('Informe o código da conexão.')
      inputRef.current?.focus()
      return
    }
    add.mutate(itemId.trim())
  }

  return (
    <div className="space-y-5">
      <div className="rounded-card border border-line bg-surface-muted p-4">
        <h3 className="flex items-center gap-2 text-body font-semibold text-ink">
          <Landmark aria-hidden="true" className="size-4 text-ink-muted" />
          Como autorizar no Meu Pluggy
        </h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-body-sm text-ink-muted">
          <li>Abra o Meu Pluggy e use o conector MeuPluggy para conectar a instituição.</li>
          <li>Autorize a leitura dos dados que você quer acompanhar no Delta.</li>
          <li>
            Copie o <strong className="text-ink">código da conexão</strong> exibido para a
            autorização.
          </li>
        </ol>
        <p className="mt-2 text-caption text-ink-muted">
          O Delta apenas lê os dados autorizados e não executa pagamentos. A atualização acontece na
          cadência suportada pelo provedor, atualmente diária; não há promessa de tempo real.
        </p>
      </div>

      {limitReached && connectionLimit !== undefined && connectionLimitCheckedAt ? (
        <ConnectionLimitNotice
          used={connectionCount}
          limit={connectionLimit}
          checkedAt={connectionLimitCheckedAt}
          compact
          action={
            <Button variant="secondary" size="sm" onClick={onManageConnections}>
              Administrar conexões
            </Button>
          }
        />
      ) : null}

      {duplicate ? (
        <Alert variant="warning" role="alert">
          <p className="font-semibold text-ink">Instituição já conectada</p>
          <p className="mt-1">
            Este código já está vinculado a uma conexão. Administre a conexão existente em vez de
            criar outra.
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={onManageConnections}>
            Ver instituições conectadas
          </Button>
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
        <Field
          id={FIELD_ID}
          label="Código da conexão"
          required
          hint={
            <>
              Também chamado de Item ID. Use o código da autorização, não o ID da conta ou do
              cartão. Exemplo fictício: <code>0f1e2d3c-0000-0000-0000-000000000000</code>. Você pode
              colar o valor.
            </>
          }
          error={error ?? undefined}
        >
          <Input
            ref={inputRef}
            id={FIELD_ID}
            value={itemId}
            onChange={(event) => setItemId(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            disabled={add.isPending}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${FIELD_ID}-hint ${FIELD_ID}-error` : `${FIELD_ID}-hint`}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            size="lg"
            disabled={limitReached}
            loading={add.isPending}
            loadingLabel="Validando conexão…"
            leadingIcon={
              add.isPending ? undefined : <ArrowRight aria-hidden="true" className="size-4" />
            }
          >
            Validar e conectar
          </Button>
          <p className="text-caption text-ink-muted">
            A importação inicial continua em segundo plano depois da validação.
          </p>
        </div>

        {add.isPending ? (
          <p role="status" aria-live="polite" className="text-body-sm text-ink-muted">
            Validando a conexão com o provedor. Você poderá navegar assim que ela for criada.
          </p>
        ) : null}
      </form>

      {error ? (
        <p className="flex items-center gap-2 text-caption text-ink-muted">
          <AlertTriangle aria-hidden="true" className="size-4 text-warning" />
          Nenhuma conexão é criada enquanto o código não for validado.
        </p>
      ) : null}
    </div>
  )
}
