import { useId, useRef, useState, type FormEvent } from 'react'

import { budgetsApi, type BudgetApply, type BudgetGroup } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { normalizeMoneyInput } from '@/lib/format'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { isPastMonth } from './limit-scope'
import { LimitScopeChoice } from './LimitScopeChoice'

export interface InlineLimitEditorProps {
  readonly month: string
  readonly group: BudgetGroup
  /** Nome para leitores de tela (`Alimentação`, `mês inteiro`). */
  readonly label: string
  readonly onDone: () => void | Promise<void>
  readonly onCancel: () => void
  /** Chamado quando o limite mudou em outra aba: a tela relê o orçamento. */
  readonly onConflict?: () => void
}

function messageFor(caught: unknown): { text: string; conflict: boolean } {
  if (caught instanceof ApiError) {
    if (caught.code === 'BUDGET_VERSION_CONFLICT') {
      return { text: 'O limite mudou. Confira o valor antes de salvar.', conflict: true }
    }
    if (caught.code === 'BUDGET_GENERAL_DERIVED') {
      return { text: 'O limite do mês é a soma das categorias.', conflict: false }
    }
    if (caught.fieldErrors && caught.fieldErrors.length > 0) {
      return {
        text: 'Informe um valor maior que zero, com até duas casas decimais.',
        conflict: false,
      }
    }
  }
  return { text: 'Não foi possível salvar o limite. Tente novamente.', conflict: false }
}

/** Edição do limite tocando no valor: campo no lugar, sem diálogo. Enter salva, Esc cancela. */
export function InlineLimitEditor({
  month,
  group,
  label,
  onDone,
  onCancel,
  onConflict,
}: InlineLimitEditorProps) {
  const id = useId()
  const intent = useRef<{ key: string; limit: string } | null>(null)
  const [value, setValue] = useState(group.limit ?? '')
  const [apply, setApply] = useState<BudgetApply>('FROM_HERE')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const past = isPastMonth(month)
  const hasLimit = group.limitWriteToken != null

  async function write(remove: boolean) {
    setError(null)
    const normalized = normalizeMoneyInput(value)
    if (
      !remove &&
      (!normalized ||
        !/^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$/.test(normalized) ||
        Number(normalized) <= 0)
    ) {
      setError('Informe um valor maior que zero, com até duas casas decimais.')
      return
    }
    let precondition = group.limitWriteToken ?? ''
    if (!hasLimit) {
      if (!intent.current || intent.current.limit !== normalized) {
        intent.current = { key: crypto.randomUUID(), limit: normalized ?? '' }
      }
      precondition = `create/${intent.current.key}`
    }
    setPending(true)
    try {
      const general = group.scope === 'GENERAL'
      const categoryId = group.categoryId ?? ''
      if (remove) {
        if (general) await budgetsApi.deleteGeneral(month, precondition, apply)
        else await budgetsApi.deleteCategory(month, categoryId, precondition, apply)
      } else {
        const body = { limit: normalized, currency: 'BRL' as const }
        if (general) await budgetsApi.putGeneral(month, body, precondition, apply)
        else await budgetsApi.putCategory(month, categoryId, body, precondition, apply)
      }
      await onDone()
    } catch (caught) {
      const next = messageFor(caught)
      setError(next.text)
      if (next.conflict) onConflict?.()
    } finally {
      setPending(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void write(false)
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-2 px-4 pb-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <label htmlFor={id} className="sr-only">
        Limite de {label}, em reais
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="sm" loading={pending} loadingLabel="Salvando…">
          Salvar
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
      </div>
      {past ? <LimitScopeChoice value={apply} onChange={setApply} /> : null}
      {hasLimit ? (
        <Button
          type="button"
          size="sm"
          variant="link"
          className="px-0"
          disabled={pending}
          onClick={() => void write(true)}
        >
          Remover limite
        </Button>
      ) : null}
      {error ? (
        <Alert variant="danger" role="alert">
          {error}
        </Alert>
      ) : null}
    </form>
  )
}
