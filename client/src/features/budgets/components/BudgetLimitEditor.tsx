import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { budgetsApi, type BudgetApply, type BudgetGroup, type Category } from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { normalizeMoneyInput } from '@/lib/format'
import { transactionsPath } from '@/lib/transaction-links'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/v2/Sheet'
import { Input } from '@/components/ui/input'

import { isPastMonth } from './limit-scope'
import { LimitScopeChoice } from './LimitScopeChoice'

export interface BudgetEditorTarget {
  readonly scope: 'GENERAL' | 'CATEGORY'
  readonly categoryId?: string
}

export interface BudgetLimitEditorProps {
  readonly open: boolean
  readonly month: string
  readonly groups: readonly BudgetGroup[]
  readonly categories: readonly Category[]
  readonly initialTarget?: BudgetEditorTarget
  /** Linha tocada: abre com a categoria escolhida e o valor atual. */
  readonly target?: BudgetGroup
  /** Limite geral calculado pela soma das categorias: não é editável. */
  readonly generalDerived?: boolean
  readonly onClose: () => void
  readonly onSaved: (message: string) => void
  /** Relê o alvo depois de um conflito e devolve a configuração vigente. */
  readonly onReloadTarget?: (target: BudgetEditorTarget) => Promise<BudgetGroup | null>
}

function targetKey(scope: string, categoryId?: string | null): string {
  return scope === 'GENERAL' ? 'GENERAL' : `CATEGORY:${categoryId ?? ''}`
}

/** Valor da API (`500.00`) como o usuário digita (`500,00`). */
function toInput(limit: string | null | undefined): string {
  return limit ? limit.replace('.', ',') : ''
}

function errorFor(caught: unknown): {
  message: string
  field?: string
  conflict?: boolean
  retry?: boolean
} {
  if (caught instanceof ApiError) {
    if (caught.code === 'CATEGORY_INACTIVE' || caught.code === 'CATEGORY_NATURE_CONFLICT') {
      return { message: 'Escolha uma categoria de despesa ativa.' }
    }
    if (caught.code === 'BUDGET_VERSION_CONFLICT') {
      return {
        message: 'O limite mudou. Confira o valor antes de salvar.',
        conflict: true,
      }
    }
    if (caught.code === 'BUDGET_GENERAL_DERIVED') {
      return { message: 'O limite do mês é a soma das categorias.' }
    }
    if (caught.fieldErrors && caught.fieldErrors.length > 0) {
      return {
        message: 'Informe um valor maior que zero, com até duas casas decimais.',
        field: 'limit',
      }
    }
  }
  return { message: 'Não foi possível salvar o limite. Tente novamente.', retry: true }
}

/** Editor curto de limite, sempre no contexto do mês e do alvo escolhidos. */
export function BudgetLimitEditor({
  open,
  month,
  groups,
  categories,
  initialTarget,
  target,
  generalDerived = false,
  onClose,
  onSaved,
  onReloadTarget,
}: BudgetLimitEditorProps) {
  const baseId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const lastRemoveRef = useRef(false)
  const intentRef = useRef<{ key: string; intent: string; limit: string } | null>(null)
  const [reloaded, setReloaded] = useState(false)
  const [reloadedGroup, setReloadedGroup] = useState<BudgetGroup | null>(null)
  const [selectedKey, setSelectedKey] = useState<string>(() =>
    target
      ? targetKey(target.scope, target.categoryId)
      : initialTarget
        ? targetKey(initialTarget.scope, initialTarget.categoryId)
        : generalDerived
          ? 'CATEGORY:'
          : targetKey('GENERAL'),
  )
  const [value, setValue] = useState(() => toInput(target?.limit))
  const [error, setError] = useState<{
    message: string
    field?: string
    conflict?: boolean
    retry?: boolean
  } | null>(null)
  const [pending, setPending] = useState(false)
  const [apply, setApply] = useState<BudgetApply>('FROM_HERE')

  const general = groups.find((group) => group.scope === 'GENERAL')
  const categoryGroups = groups.filter((group) => group.scope === 'CATEGORY' && group.canSetLimit)
  const selectedGroup =
    selectedKey === 'GENERAL'
      ? general
      : (categoryGroups.find((group) => targetKey('CATEGORY', group.categoryId) === selectedKey) ??
        (target && targetKey(target.scope, target.categoryId) === selectedKey ? target : undefined))
  const effectiveGroup = reloaded ? reloadedGroup : selectedGroup
  const selectedCategoryId =
    selectedKey === 'GENERAL' ? undefined : selectedKey.replace('CATEGORY:', '')
  const categoryOptions = categories.filter(
    (category) =>
      category.kind === 'EXPENSE' &&
      category.active &&
      !categoryGroups.some((group) => group.categoryId === category.id),
  )

  function changeTarget(key: string) {
    setSelectedKey(key)
    setError(null)
    setReloaded(false)
    setReloadedGroup(null)
    const group =
      key === 'GENERAL'
        ? general
        : categoryGroups.find((candidate) => targetKey('CATEGORY', candidate.categoryId) === key)
    setValue(toInput(group?.limit))
    intentRef.current = null
  }

  useEffect(() => {
    if (error?.retry) retryRef.current?.focus()
  }, [error])

  async function save(remove = false) {
    lastRemoveRef.current = remove
    setError(null)
    const normalized = normalizeMoneyInput(value)
    if (
      !remove &&
      (!normalized ||
        !/^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$/.test(normalized) ||
        Number(normalized) <= 0)
    ) {
      setError({
        message: 'Informe um valor maior que zero, com até duas casas decimais.',
        field: 'limit',
      })
      inputRef.current?.focus()
      return
    }
    if (selectedKey !== 'GENERAL' && !selectedCategoryId) {
      setError({ message: 'Escolha uma categoria de despesa ativa.' })
      return
    }
    const isEdit = effectiveGroup?.limitWriteToken != null
    let precondition = effectiveGroup?.limitWriteToken ?? ''
    let bodyLimit = normalized ?? ''
    if (!isEdit && !remove) {
      if (
        !intentRef.current ||
        intentRef.current.key !== selectedKey ||
        intentRef.current.limit !== normalized
      ) {
        intentRef.current = { key: selectedKey, intent: crypto.randomUUID(), limit: normalized }
      }
      precondition = `create/${intentRef.current.intent}`
      // A recuperação de uma resposta perdida reenvia exatamente o mesmo corpo.
      bodyLimit = intentRef.current.limit
    }
    setPending(true)
    try {
      if (remove) {
        if (selectedKey === 'GENERAL') {
          await budgetsApi.deleteGeneral(month, precondition, apply)
        } else if (selectedCategoryId) {
          await budgetsApi.deleteCategory(month, selectedCategoryId, precondition, apply)
        }
        onSaved('Limite removido.')
        return
      }
      if (selectedKey === 'GENERAL') {
        await budgetsApi.putGeneral(
          month,
          { limit: bodyLimit, currency: 'BRL' },
          precondition,
          apply,
        )
      } else {
        const categoryId = selectedCategoryId
        if (!categoryId) {
          setError({ message: 'Escolha uma categoria de despesa ativa.' })
          return
        }
        await budgetsApi.putCategory(
          month,
          categoryId,
          { limit: bodyLimit, currency: 'BRL' },
          precondition,
          apply,
        )
      }
      intentRef.current = null
      onSaved('Limite salvo.')
    } catch (caught) {
      const next = errorFor(caught)
      if (next.conflict) {
        const target: BudgetEditorTarget =
          selectedKey === 'GENERAL'
            ? { scope: 'GENERAL' }
            : { scope: 'CATEGORY', categoryId: selectedCategoryId }
        let current: BudgetGroup | null = null
        let reloadSucceeded = false
        if (onReloadTarget) {
          try {
            current = (await onReloadTarget(target)) ?? null
            reloadSucceeded = true
          } catch {
            reloadSucceeded = false
          }
        }
        if (reloadSucceeded) {
          setReloaded(true)
          setReloadedGroup(current)
        }
        setError(next)
        inputRef.current?.focus()
      } else {
        setError(next)
      }
    } finally {
      setPending(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save()
  }

  function reviewCurrentLimit() {
    setError(null)
    setValue(toInput(effectiveGroup?.limit))
    // A confirmação explícita é o que autoriza uma nova intenção de criação.
    intentRef.current = null
    inputRef.current?.focus()
  }

  const valueId = `${baseId}-limit`
  const errorId = `${baseId}-error`
  const selectId = `${baseId}-target`

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={effectiveGroup?.limit != null ? 'Editar limite' : 'Definir limite'}
      description={target ? target.categoryName : `Mês ${month}`}
      size="sm"
      busy={pending}
      initialFocusRef={inputRef}
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        {error ? (
          <Alert variant="danger" role="alert">
            <span id={errorId}>{error.message}</span>
            {error.conflict ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="mt-2 px-0"
                onClick={reviewCurrentLimit}
              >
                Revisar limite
              </Button>
            ) : null}
            {error.retry ? (
              <Button
                ref={retryRef}
                type="button"
                variant="link"
                size="sm"
                className="mt-2 px-0"
                onClick={() => void save(lastRemoveRef.current)}
              >
                Tentar novamente
              </Button>
            ) : null}
          </Alert>
        ) : null}

        {target ? null : (
          <div className="space-y-1.5">
            <label htmlFor={selectId} className="text-copy font-medium text-ink">
              Alvo
            </label>
            <select
              id={selectId}
              className="min-h-11 w-full rounded-control border border-line bg-surface px-3 text-copy text-ink"
              value={selectedKey}
              onChange={(event) => changeTarget(event.target.value)}
            >
              {generalDerived ? null : <option value="GENERAL">Mês inteiro</option>}
              {categoryGroups.map((group) => (
                <option key={group.categoryId} value={targetKey('CATEGORY', group.categoryId)}>
                  {group.categoryName}
                </option>
              ))}
              {categoryOptions.map((category) => (
                <option key={category.id} value={targetKey('CATEGORY', category.id)}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor={valueId} className="text-copy font-medium text-ink">
            Valor em reais
          </label>
          <Input
            id={valueId}
            ref={inputRef}
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-invalid={error?.field === 'limit' || undefined}
            aria-describedby={error?.field === 'limit' ? errorId : undefined}
            placeholder="0,00"
          />
        </div>

        {isPastMonth(month) ? <LimitScopeChoice value={apply} onChange={setApply} /> : null}

        {selectedKey !== 'GENERAL' && selectedCategoryId ? (
          <Link
            to={transactionsPath({ month, categoryId: selectedCategoryId })}
            className="inline-flex min-h-11 items-center text-copy text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Ver lançamentos
          </Link>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          {effectiveGroup?.limitWriteToken != null ? (
            <Button
              type="button"
              variant="link"
              className="mr-auto px-0"
              disabled={pending || Boolean(error?.conflict)}
              onClick={() => void save(true)}
            >
              Remover limite
            </Button>
          ) : null}
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            loading={pending}
            loadingLabel="Salvando limite…"
            disabled={Boolean(error?.conflict)}
          >
            Salvar
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
