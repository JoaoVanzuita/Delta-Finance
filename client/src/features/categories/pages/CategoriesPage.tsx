import { categoriesApi, tagsApi, type Category, type Tag } from '@/lib/api/finance'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Tags } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { ListRow } from '@/components/ui/v2/ListRow'
import { ListSection } from '@/components/ui/v2/ListSection'
import { PageFrame } from '@/components/ui/v2/PageFrame'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { categoryVisual } from '@/features/categories/visuals'
import { tagErrorMessage } from '@/features/categories/tag-errors'
import { ApiError } from '@/lib/api/problem'
import { plural } from '@/lib/format'
import { invalidateCategoryViews, invalidateTagViews } from '@/lib/invalidation'
import { queryKeys } from '@/lib/query-keys'

const KIND_OPTIONS = [
  { value: 'EXPENSE', label: 'Despesa' },
  { value: 'INCOME', label: 'Receita' },
  { value: 'TRANSFER', label: 'Transferência' },
  { value: 'OTHER', label: 'Outra' },
] as const

type Kind = (typeof KIND_OPTIONS)[number]['value']

const GROUP_ORDER: readonly Kind[] = ['EXPENSE', 'INCOME', 'TRANSFER', 'OTHER']

const GROUP_LABELS: Record<Kind, string> = {
  EXPENSE: 'Despesas',
  INCOME: 'Receitas',
  TRANSFER: 'Movimentos internos',
  OTHER: 'Outras',
}

/**
 * Categorias predefinidas e personalizadas, agrupadas por tipo.
 * A cor/ícone é apresentação determinística; nenhuma migration é necessária.
 */
export function CategoriesPage({ embedded = false }: { readonly embedded?: boolean } = {}) {
  const queryClient = useQueryClient()
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const location = useLocation()
  // `/categories#tags` abre na seção de Tags (a troca de hash não rola sozinha no roteador).
  useEffect(() => {
    if (!location.hash || categoriesQuery.isLoading) return
    document.getElementById(location.hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [location.hash, categoriesQuery.isLoading])
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deactivating, setDeactivating] = useState<Category | null>(null)
  const [showInactive, setShowInactive] = useState(false)

  const categories = useMemo(() => categoriesQuery.data?.items ?? [], [categoriesQuery.data])
  const inactiveCount = useMemo(
    () => categories.filter((category) => !category.active).length,
    [categories],
  )
  const visible = useMemo(() => {
    const base = showInactive ? categories : categories.filter((category) => category.active)
    const term = search.trim().toLocaleLowerCase('pt-BR')
    if (!term) return base
    return base.filter((category) => category.name.toLocaleLowerCase('pt-BR').includes(term))
  }, [categories, search, showInactive])

  const groups = GROUP_ORDER.map((kind) => ({
    kind,
    categories: visible.filter((category) => category.kind === kind),
  })).filter((group) => group.categories.length > 0)

  const actions = (
    <Link
      to="/categories/rules"
      className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-copy font-semibold text-ink hover:bg-surface-muted"
    >
      Regras
    </Link>
  )

  return (
    <PageFrame width="narrow" className="space-y-6">
      {embedded ? (
        <div className="flex justify-end">{actions}</div>
      ) : (
        <PageHeader title="Categorias" actions={actions} />
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface p-4">
        <label className="min-w-0 flex-1 text-copy">
          <span className="font-medium text-ink">Buscar categoria</span>
          <span className="relative mt-1 block">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nome da categoria"
              className="pl-9"
            />
          </span>
        </label>
        {search.trim() ? (
          <p role="status" className="text-secondary text-ink-muted">
            {visible.length} de {plural(categories.length, 'categoria', 'categorias')}
          </p>
        ) : null}
      </div>

      {categoriesQuery.isLoading ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <span className="sr-only">Carregando categorias…</span>
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-16 rounded-card" />
          ))}
        </div>
      ) : null}

      {categoriesQuery.isError ? (
        <Alert variant="danger" title="Não foi possível carregar as categorias">
          {categoriesQuery.error instanceof ApiError
            ? categoriesQuery.error.message
            : 'Tente novamente em instantes.'}
        </Alert>
      ) : null}

      {categoriesQuery.isSuccess && categories.length === 0 ? (
        <EmptyState
          icon={<Tags className="size-5" />}
          title="Nenhuma categoria cadastrada"
          description="Crie uma categoria para classificar receitas e despesas."
          action={
            <Button type="button" onClick={() => setCreating(true)}>
              Criar categoria
            </Button>
          }
        />
      ) : null}

      {categoriesQuery.isSuccess && categories.length > 0 && groups.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-5 text-copy text-ink-muted">
          Nenhuma categoria corresponde a “{search.trim()}”. Limpe a busca para ver todas.
        </p>
      ) : null}

      <TagsSection />

      {categoriesQuery.isSuccess && groups.length === 0 ? (
        <ListSection
          title="Categorias"
          footer={{ add: { label: 'Nova categoria', onClick: () => setCreating(true) } }}
        />
      ) : null}

      {groups.map((group, index) => (
        <ListSection
          key={group.kind}
          title={GROUP_LABELS[group.kind]}
          footer={
            index === groups.length - 1
              ? { add: { label: 'Nova categoria', onClick: () => setCreating(true) } }
              : undefined
          }
        >
          {group.categories.map((category) => (
            <CategoryRow key={category.id} category={category} onEdit={setEditing} />
          ))}
        </ListSection>
      ))}

      {inactiveCount > 0 ? (
        <button
          type="button"
          className="text-primary text-copy min-h-11 font-semibold"
          onClick={() => setShowInactive((value) => !value)}
        >
          {showInactive
            ? 'Ocultar categorias inativas'
            : `Mostrar categorias inativas (${inactiveCount})`}
        </button>
      ) : null}

      {creating ? (
        <CategoryFormDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            void invalidateCategoryViews(queryClient)
          }}
        />
      ) : null}

      {editing ? (
        <CategoryFormDialog
          category={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void invalidateCategoryViews(queryClient)
          }}
          onDeactivate={() => {
            setDeactivating(editing)
            setEditing(null)
          }}
        />
      ) : null}

      {deactivating ? (
        <DeactivateCategoryDialog
          category={deactivating}
          categories={categories}
          onClose={() => setDeactivating(null)}
          onDeactivated={() => {
            setDeactivating(null)
            void invalidateCategoryViews(queryClient)
          }}
        />
      ) : null}
    </PageFrame>
  )
}

function CategoryRow({
  category,
  onEdit,
}: {
  readonly category: Category
  readonly onEdit: (category: Category) => void
}) {
  const visual = categoryVisual({ id: category.id, name: category.name })
  return (
    <ListRow
      icon={<visual.icon className={visual.textClass} />}
      title={category.name}
      subtitle={category.predefined ? 'Predefinida' : category.active ? undefined : 'Inativa'}
      chevron={!category.predefined}
      muted={!category.active}
      onClick={category.predefined ? undefined : () => onEdit(category)}
    />
  )
}

function CategoryFormDialog({
  category,
  onClose,
  onSaved,
  onDeactivate,
}: {
  readonly category?: Category
  readonly onClose: () => void
  readonly onSaved: () => void
  readonly onDeactivate?: () => void
}) {
  const editing = Boolean(category)
  const [name, setName] = useState(category?.name ?? '')
  const [kind, setKind] = useState<Kind>((category?.kind as Kind) ?? 'EXPENSE')
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const save = useMutation({
    mutationFn: () =>
      category
        ? categoriesApi.updateCategory(category.id, { name: name.trim(), kind })
        : categoriesApi.createCategory({ name: name.trim(), kind }),
    onSuccess: onSaved,
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar a categoria.')
    },
  })

  function submit() {
    setError(null)
    if (!name.trim()) {
      setError('Informe o nome da categoria.')
      return
    }
    save.mutate()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? 'Editar categoria' : 'Nova categoria'}
      description={
        editing
          ? 'Renomear ou mudar o tipo afeta a forma como a categoria aparece nos relatórios.'
          : 'Categorias personalizadas complementam as predefinidas.'
      }
      size="sm"
      busy={save.isPending}
      initialFocusRef={nameRef}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="category-form"
            loading={save.isPending}
            loadingLabel="Salvando…"
          >
            {editing ? 'Salvar categoria' : 'Criar categoria'}
          </Button>
        </div>
      }
    >
      <form
        id="category-form"
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <Field id="category-name" label="Nome" required>
          <Input
            ref={nameRef}
            id="category-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            autoFocus
          />
        </Field>
        <Field id="category-kind" label="Tipo">
          <Select
            id="category-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as Kind)}
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        {category?.active && onDeactivate ? (
          <div className="border-t border-line pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={onDeactivate}>
              Desativar
            </Button>
          </div>
        ) : null}
      </form>
    </Dialog>
  )
}

function DeactivateCategoryDialog({
  category,
  categories,
  onClose,
  onDeactivated,
}: {
  readonly category: Category
  readonly categories: readonly Category[]
  readonly onClose: () => void
  readonly onDeactivated: () => void
}) {
  const [reassignTo, setReassignTo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reassignRef = useRef<HTMLSelectElement>(null)

  const deactivate = useMutation({
    mutationFn: () => categoriesApi.deactivateCategory(category.id, reassignTo || undefined),
    onSuccess: onDeactivated,
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível desativar.')
    },
  })

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Desativar “${category.name}”`}
      description="A categoria deixa de aceitar novos lançamentos."
      size="sm"
      busy={deactivate.isPending}
      initialFocusRef={reassignRef}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={deactivate.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={deactivate.isPending}
            loadingLabel="Desativando…"
            onClick={() => deactivate.mutate()}
          >
            Confirmar desativação
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <p className="text-copy text-ink-muted">
          Transações existentes desta categoria serão reatribuídas para a opção abaixo. Se você
          escolher “Sem categoria”, elas permanecem visíveis e editáveis, mas sem classificação.
        </p>
        <Field id="category-reassign" label="Reatribuir transações para">
          <Select
            ref={reassignRef}
            id="category-reassign"
            value={reassignTo}
            onChange={(event) => setReassignTo(event.target.value)}
          >
            <option value="">Sem categoria</option>
            {categories
              .filter((item) => item.id !== category.id && item.active)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  )
}

function TagsSection() {
  const queryClient = useQueryClient()
  const tagsQuery = useQuery({
    queryKey: queryKeys.tagsIncludingArchived,
    queryFn: () => tagsApi.tags(true),
  })
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Tag | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)
  const tags = tagsQuery.data?.tags ?? []

  return (
    <>
      <ListSection
        id="tags"
        title="Tags"
        footer={{ add: { label: 'Nova tag', onClick: () => setCreating(true) } }}
        empty="Nenhuma tag."
        status={
          tagsQuery.isError ? (
            <Alert variant="danger" title="Não foi possível carregar as tags">
              Tente novamente em instantes.
            </Alert>
          ) : tagsQuery.isPending ? (
            <Skeleton className="m-2 h-14 rounded-card" />
          ) : undefined
        }
      >
        {tags.map((tag) => (
          <ListRow
            key={tag.id}
            icon={
              <span
                aria-hidden="true"
                className="size-3 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
            }
            title={tag.name}
            subtitle={tag.archivedAt ? 'Arquivada' : undefined}
            onClick={() => setEditing(tag)}
          />
        ))}
      </ListSection>
      {creating ? (
        <TagFormDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            void invalidateTagViews(queryClient)
          }}
        />
      ) : null}
      {editing ? (
        <TagFormDialog
          tag={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void invalidateTagViews(queryClient)
          }}
          onDelete={() => {
            setDeleting(editing)
            setEditing(null)
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteTagDialog
          tag={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            void invalidateTagViews(queryClient)
          }}
        />
      ) : null}
    </>
  )
}

function TagFormDialog({
  tag,
  onClose,
  onSaved,
  onDelete,
}: {
  readonly tag?: Tag
  readonly onClose: () => void
  readonly onSaved: () => void
  readonly onDelete?: () => void
}) {
  const [name, setName] = useState(tag?.name ?? '')
  const [color, setColor] = useState(tag?.color ?? '#64748B')
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const save = useMutation({
    mutationFn: () =>
      tag
        ? tagsApi.updateTag(tag.id, { name: name.trim(), color, archived: Boolean(tag.archivedAt) })
        : tagsApi.createTag({ name: name.trim(), color }),
    onSuccess: onSaved,
    onError: (caught) => {
      setError(tagErrorMessage(caught, 'Não foi possível salvar a tag.'))
    },
  })
  const toggleArchive = useMutation({
    mutationFn: () => {
      if (!tag) throw new Error('Tag ausente.')
      return tagsApi.updateTag(tag.id, { archived: !tag.archivedAt })
    },
    onSuccess: onSaved,
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível salvar a tag.')
    },
  })

  return (
    <Dialog
      open
      onClose={onClose}
      title={tag ? 'Editar tag' : 'Nova tag'}
      size="sm"
      busy={save.isPending || toggleArchive.isPending}
      initialFocusRef={nameRef}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={save.isPending || toggleArchive.isPending}
          >
            Cancelar
          </Button>
          <Button type="submit" form="tag-form" loading={save.isPending} loadingLabel="Salvando…">
            {tag ? 'Salvar tag' : 'Criar tag'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <form
          id="tag-form"
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            setError(null)
            if (!name.trim()) {
              setError('Informe o nome da tag.')
              return
            }
            save.mutate()
          }}
        >
          <Field id="tag-name" label="Nome" required>
            <Input
              ref={nameRef}
              id="tag-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              autoFocus
            />
          </Field>
          <Field id="tag-color" label="Cor">
            <input
              id="tag-color"
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value.toUpperCase())}
              className="h-11 w-16 rounded border border-line bg-surface"
            />
          </Field>
        </form>
        {tag ? (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={toggleArchive.isPending}
              loadingLabel="Salvando…"
              onClick={() => toggleArchive.mutate()}
            >
              {tag.archivedAt ? 'Reativar' : 'Arquivar'}
            </Button>
            {onDelete ? (
              <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
                Excluir
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  )
}

function DeleteTagDialog({
  tag,
  onClose,
  onDeleted,
}: {
  readonly tag: Tag
  readonly onClose: () => void
  readonly onDeleted: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: () => tagsApi.deleteTag(tag.id),
    onSuccess: onDeleted,
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível excluir a tag.')
    },
  })
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Excluir “${tag.name}”`}
      description="Esta ação remove as associações desta tag e libera o nome. Não altera valores, saldos ou categorias."
      size="sm"
      busy={remove.isPending}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={remove.isPending}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={remove.isPending}
            loadingLabel="Excluindo…"
            onClick={() => remove.mutate()}
          >
            Excluir tag
          </Button>
        </div>
      }
    >
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </Dialog>
  )
}
