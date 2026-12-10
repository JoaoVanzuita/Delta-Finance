import { categoriesApi, type Tag } from '@/lib/api/finance'
import { useEffect, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { MoreHorizontal, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Sheet } from '@/components/ui/v2'
import { plural } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'

/**
 * Barra de ação para a seleção múltipla.
 *
 * <p>Não altera nada por si só: escolher categoria e confirmar abre o lote, que aplica direto
 * conjuntos pequenos e pede revisão apenas acima do limite. A seleção nunca inclui IDs fora do
 * filtro/usuário porque é montada apenas com os itens retornados pelo backend.
 */
export function BatchToolbar({
  selectedCount,
  totalCount,
  onClear,
  onPreview,
  onPreviewExcluded,
  onPreviewTag,
  tags,
  onSelectAll,
}: {
  readonly selectedCount: number
  readonly totalCount: number | null
  readonly onClear: () => void
  readonly onPreview: (categoryId: string) => void
  readonly onPreviewExcluded?: (excluded: boolean) => void
  readonly onPreviewTag?: (tagId: string, add: boolean) => void
  readonly tags?: readonly Tag[]
  readonly onSelectAll?: () => void
}) {
  const [categoryId, setCategoryId] = useState('')
  const [tagId, setTagId] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const categories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)

  useEffect(() => {
    if (moreOpen) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // Escape num campo ou num menu aberto pertence a eles, não à seleção.
      const target = event.target as HTMLElement | null
      if (target?.closest('input, select, textarea, [aria-expanded="true"], [role="menu"]')) return
      if (document.querySelector('[role="dialog"], [role="menu"]')) return
      onClear()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [moreOpen, onClear])

  const hasMore = Boolean(onPreviewTag || onPreviewExcluded)

  return (
    <div
      role="region"
      aria-label="Ações em lote"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-panel border border-line-strong bg-ink p-3 text-canvas shadow-[var(--shadow-overlay)] md:sticky md:inset-x-auto md:bottom-3"
    >
      <button
        type="button"
        aria-label="Sair da seleção"
        onClick={onClear}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill hover:bg-canvas/15 focus-visible:outline-2 focus-visible:outline-canvas"
      >
        <X aria-hidden="true" className="size-5" />
      </button>
      <p className="shrink-0 whitespace-nowrap text-body-sm font-medium" role="status">
        {plural(selectedCount, 'selecionada', 'selecionadas')}
        {totalCount != null ? ` de ${totalCount}` : ''}
      </p>
      {onSelectAll && totalCount != null && selectedCount < totalCount ? (
        <button
          type="button"
          onClick={onSelectAll}
          aria-label={`Selecionar todos os ${totalCount} resultados`}
          className="ml-auto min-w-0 truncate text-body-sm font-medium underline underline-offset-2 hover:opacity-80"
        >
          <span className="md:hidden">Todos ({totalCount})</span>
          <span className="hidden md:inline">Selecionar todos os {totalCount} resultados</span>
        </button>
      ) : null}
      <div className="flex w-full min-w-0 items-center gap-2 md:w-auto">
        <label className="min-w-0 flex-1 text-body-sm md:w-48 md:flex-none">
          <span className="sr-only">Categoria de destino</span>
          <Select
            aria-label="Categoria de destino"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Categoria…</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </label>
        <Button
          type="button"
          variant="primary"
          // Sobre a barra invertida, o azul da marca perde contraste no tema escuro.
          className="bg-canvas text-ink hover:bg-canvas/90"
          aria-label="Aplicar categoria"
          disabled={!categoryId}
          onClick={() => categoryId && onPreview(categoryId)}
        >
          Aplicar
        </Button>
        {hasMore ? (
          <button
            type="button"
            aria-label="Mais ações"
            aria-haspopup="dialog"
            onClick={() => setMoreOpen(true)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control border border-canvas/40 hover:bg-canvas/15 focus-visible:outline-2 focus-visible:outline-canvas"
          >
            <MoreHorizontal aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
      {hasMore ? (
        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Mais ações">
          <div className="space-y-4">
            {onPreviewTag ? (
              <div className="space-y-2">
                <label className="block text-body-sm">
                  <span className="sr-only">Tag-alvo</span>
                  <Select
                    aria-label="Tag-alvo"
                    value={tagId}
                    onChange={(event) => setTagId(event.target.value)}
                  >
                    <option value="">Tag…</option>
                    {(tags ?? []).map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                        {tag.archivedAt ? ' (arquivada)' : ''}
                      </option>
                    ))}
                  </Select>
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!tagId}
                    onClick={() => {
                      if (!tagId) return
                      setMoreOpen(false)
                      onPreviewTag(tagId, true)
                    }}
                  >
                    Adicionar tag
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!tagId}
                    onClick={() => {
                      if (!tagId) return
                      setMoreOpen(false)
                      onPreviewTag(tagId, false)
                    }}
                  >
                    Remover tag
                  </Button>
                </div>
              </div>
            ) : null}
            {onPreviewExcluded ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setMoreOpen(false)
                    onPreviewExcluded(true)
                  }}
                >
                  Ignorar nas análises
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setMoreOpen(false)
                    onPreviewExcluded(false)
                  }}
                >
                  Incluir nas análises
                </Button>
              </div>
            ) : null}
          </div>
        </Sheet>
      ) : null}
    </div>
  )
}
