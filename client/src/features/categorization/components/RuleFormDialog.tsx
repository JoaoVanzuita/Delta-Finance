import {
  accountsApi,
  categorizationApi,
  categoriesApi,
  type CategorizationRule,
} from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

const MATCHERS = [
  { value: 'MERCHANT', label: 'Estabelecimento contém' },
  { value: 'TOKEN', label: 'Palavra exata' },
  { value: 'PHRASE', label: 'Frase contígua' },
]

/** Formulário de regra local; nunca usa regex ou IA. */
export interface RuleSeed {
  readonly name?: string
  readonly matcherKind?: 'MERCHANT' | 'TOKEN' | 'PHRASE'
  readonly matcherValue?: string
  readonly categoryId?: string
  readonly accountId?: string
  readonly transactionType?: string
  readonly priority?: number
}

export function RuleFormDialog({
  rule,
  initial,
  onClose,
}: {
  readonly rule?: CategorizationRule | null
  readonly initial?: RuleSeed | null
  readonly onClose: () => void
}) {
  const queryClient = useQueryClient()
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const accountsQuery = useQuery({ queryKey: queryKeys.accounts, queryFn: accountsApi.accounts })
  const [name, setName] = useState(rule?.name ?? initial?.name ?? '')
  const [matcherKind, setMatcherKind] = useState(
    rule ? (rule.matcherKind ?? '') : (initial?.matcherKind ?? 'MERCHANT'),
  )
  const [matcherValue, setMatcherValue] = useState(
    rule?.matcherValue ?? initial?.matcherValue ?? '',
  )
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? initial?.categoryId ?? '')
  const [accountId, setAccountId] = useState(rule?.accountId ?? initial?.accountId ?? '')
  const [transactionType, setTransactionType] = useState(
    rule?.transactionType ?? initial?.transactionType ?? '',
  )
  const [priority, setPriority] = useState(String(rule?.priority ?? initial?.priority ?? 500))
  const [active, setActive] = useState(rule?.active ?? true)
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => {
      const hasText = matcherValue.trim().length > 0
      const input = {
        name: name.trim(),
        matcherKind: hasText
          ? ((matcherKind || undefined) as 'MERCHANT' | 'TOKEN' | 'PHRASE' | undefined)
          : undefined,
        matcherValue: hasText ? matcherValue.trim() : undefined,
        categoryId,
        accountId: accountId || undefined,
        transactionType: transactionType || undefined,
        priority: Number(priority),
        active,
      }
      return rule?.id
        ? categorizationApi.updateRule(rule.id, input)
        : categorizationApi.createRule(input)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRules })
      await invalidateTransactionViews(queryClient)
      onClose()
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar a regra.')
    },
  })

  return (
    <Dialog
      open
      onClose={onClose}
      title={rule ? 'Editar regra' : 'Nova regra'}
      description="Regras determinísticas, com prioridade e preview antes de aplicar."
      size="md"
      busy={save.isPending}
    >
      {error ? (
        <Alert variant="danger" className="mb-4">
          {error}
        </Alert>
      ) : null}
      <form
        className="space-y-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || !categoryId) {
            setError('Informe o nome e a categoria.')
            return
          }
          if (matcherValue.trim() && !matcherKind) {
            setError('Escolha o tipo da condição textual.')
            return
          }
          if (!matcherValue.trim() && !accountId && !transactionType) {
            setError('Informe ao menos uma condição (texto, conta ou tipo).')
            return
          }
          save.mutate()
        }}
      >
        <Field id="rule-name" label="Nome">
          <Input
            id="rule-name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field id="rule-category" label="Categoria de destino">
          <Select
            id="rule-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Selecione…</option>
            {(categoriesQuery.data?.items ?? [])
              .filter((category) => category.active)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="rule-matcher" label="Condição">
            <Select
              id="rule-matcher"
              value={matcherKind}
              onChange={(event) => setMatcherKind(event.target.value)}
            >
              <option value="">Sem texto</option>
              {MATCHERS.map((matcher) => (
                <option key={matcher.value} value={matcher.value}>
                  {matcher.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="rule-value"
            label="Texto da condição"
            hint="Sem regex; a palavra exata deve ter de 2 a 64 caracteres, sem espaços."
          >
            <Input
              id="rule-value"
              value={matcherValue}
              maxLength={120}
              onChange={(event) => setMatcherValue(event.target.value)}
            />
          </Field>
          <Field id="rule-account" label="Conta (opcional)">
            <Select
              id="rule-account"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              <option value="">Qualquer conta</option>
              {(accountsQuery.data?.items ?? []).map((account) => (
                <option key={account.id} value={account.id}>
                  {account.alias ?? account.institutionName ?? account.id}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="rule-type" label="Tipo (opcional)">
            <Select
              id="rule-type"
              value={transactionType}
              onChange={(event) => setTransactionType(event.target.value)}
            >
              <option value="">Qualquer tipo</option>
              <option value="DEBIT">Despesa</option>
              <option value="CREDIT">Receita</option>
              <option value="TRANSFER">Transferência</option>
              <option value="REFUND">Reembolso</option>
              <option value="CHARGEBACK">Chargeback</option>
              <option value="ADJUSTMENT">Ajuste</option>
            </Select>
          </Field>
          <Field id="rule-priority" label="Prioridade (0–1000)">
            <Input
              id="rule-priority"
              type="number"
              min={0}
              max={1000}
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            />
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
          <input
            type="checkbox"
            className="size-5 rounded border-line"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Regra ativa
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Salvando…">
            Salvar regra
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
