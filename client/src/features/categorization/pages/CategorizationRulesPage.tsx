import { categorizationApi, type CategorizationRule } from '@/lib/api/finance'
import { useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Play, Plus, Trash2 } from 'lucide-react'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { Skeleton } from '@/components/ui/skeleton'
import { BackLink } from '@/components/ui/v2'
import { RuleFormDialog } from '@/features/categorization/components/RuleFormDialog'
import { RulePreviewDialog } from '@/features/categorization/components/RulePreviewDialog'
import { ApiError } from '@/lib/api/problem'
import { invalidateTransactionViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

/** Página de regras locais, acessível a partir de Categorias. */
function criterionLabel(kind: string | undefined, value: string | undefined): string {
  if (!value) return 'Sem texto'
  if (kind === 'MERCHANT') return `Estabelecimento contém “${value}”`
  if (kind === 'TOKEN') return `Palavra exata “${value}”`
  if (kind === 'PHRASE') return `Frase contígua “${value}”`
  return `Texto “${value}”`
}

export function CategorizationRulesPage({
  embedded = false,
}: {
  readonly embedded?: boolean
} = {}) {
  const queryClient = useQueryClient()
  const rulesQuery = useQuery({
    queryKey: queryKeys.categorizationRules,
    queryFn: categorizationApi.rules,
  })
  const [editing, setEditing] = useState<CategorizationRule | null | undefined>(undefined)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const toggle = useMutation({
    mutationFn: (rule: CategorizationRule) =>
      categorizationApi.updateRule(rule.id, {
        name: rule.name ?? '',
        matcherKind: (rule.matcherKind ?? undefined) as 'MERCHANT' | 'TOKEN' | 'PHRASE' | undefined,
        matcherValue: rule.matcherValue ?? undefined,
        categoryId: rule.categoryId ?? '',
        accountId: rule.accountId ?? undefined,
        transactionType: rule.transactionType ?? undefined,
        priority: rule.priority,
        active: !rule.active,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRules })
      await invalidateTransactionViews(queryClient)
    },
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível alterar a regra.'),
  })
  const remove = useMutation({
    mutationFn: (id: string) => categorizationApi.deleteRule(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categorizationRules })
    },
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível excluir a regra.'),
  })

  const rules = rulesQuery.data ?? []
  // Um único conjunto de ações: a página embutida em Configurações não repete o caminho de volta
  // para Categorias, que já está na mesma seção.
  const actions = (
    <div className="flex flex-wrap gap-2">
      {embedded ? null : <BackLink to="/categories" label="Categorias" />}
      <Button
        type="button"
        onClick={() => setEditing(null)}
        leadingIcon={<Plus aria-hidden="true" className="size-4" />}
      >
        Nova regra
      </Button>
    </div>
  )

  return (
    <PageFrame width="narrow" className="space-y-6">
      {embedded ? actions : <PageHeader title="Regras de categorização" actions={actions} />}

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {rulesQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as regras">
          <p>
            {rulesQuery.error instanceof ApiError
              ? rulesQuery.error.message
              : 'Tente novamente em instantes.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => void rulesQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : null}
      {rulesQuery.isLoading ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <span className="sr-only">Carregando regras…</span>
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-20 rounded-card" />
          ))}
        </div>
      ) : null}
      {rulesQuery.isSuccess && rules.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong bg-surface p-6">
          <h2 className="text-section-title font-semibold text-ink">Nenhuma regra ainda</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            Crie uma regra para classificar novos lançamentos. A aplicação retroativa exige prévia.
          </p>
        </div>
      ) : null}
      {rules.length > 0 ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {rules.map((rule) => (
            <li key={rule.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words font-medium text-ink">{rule.name}</p>
                <Badge variant={rule.active ? 'income' : 'neutral'} className="shrink-0">
                  {rule.active ? 'Ativa' : 'Inativa'}
                </Badge>
              </div>
              <p className="text-caption text-ink-muted">
                {rule.categoryName ?? 'Categoria'} ·{' '}
                {criterionLabel(rule.matcherKind, rule.matcherValue)} · prioridade {rule.priority}
              </p>
              <div className="-ml-3 flex flex-wrap gap-x-1">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => setPreviewId(rule.id)}
                  leadingIcon={<Play aria-hidden="true" className="size-4" />}
                >
                  Testar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => setEditing(rule)}
                  leadingIcon={<Pencil aria-hidden="true" className="size-4" />}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => toggle.mutate(rule)}
                  loading={toggle.isPending}
                  loadingLabel="Alterando…"
                >
                  {rule.active ? 'Desativar' : 'Reativar'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 text-expense"
                  onClick={() => remove.mutate(rule.id)}
                  leadingIcon={<Trash2 aria-hidden="true" className="size-4" />}
                >
                  Excluir
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {editing !== undefined ? (
        <RuleFormDialog rule={editing} onClose={() => setEditing(undefined)} />
      ) : null}
      {previewId ? (
        <RulePreviewDialog ruleId={previewId} onClose={() => setPreviewId(null)} />
      ) : null}
    </PageFrame>
  )
}
