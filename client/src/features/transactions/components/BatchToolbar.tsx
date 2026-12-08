import { categoriesApi, type Tag } from '@/lib/api/finance'
import { useState } from 'react'

import { useQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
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
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: categoriesApi.categories,
  })
  const categories = (categoriesQuery.data?.items ?? []).filter((category) => category.active)

  return (
    <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-panel border border-line bg-surface p-3 shadow-[var(--shadow-card)]">
      <p className="min-w-0 flex-1 text-body-sm text-ink" role="status">
        {plural(selectedCount, 'selecionada', 'selecionadas')}
        {totalCount != null ? ` de ${totalCount}` : ''}
      </p>
      {onSelectAll && totalCount != null && selectedCount < totalCount ? (
        <Button type="button" variant="ghost" onClick={onSelectAll}>
          Selecionar todos os {totalCount} resultados
        </Button>
      ) : null}
      <label className="min-w-[180px] text-body-sm">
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
        disabled={!categoryId}
        onClick={() => categoryId && onPreview(categoryId)}
      >
        Aplicar categoria
      </Button>
      {onPreviewTag ? (
        <>
          <label className="min-w-[160px] text-body-sm">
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
          <Button
            type="button"
            variant="secondary"
            disabled={!tagId}
            onClick={() => tagId && onPreviewTag(tagId, true)}
          >
            Adicionar tag
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!tagId}
            onClick={() => tagId && onPreviewTag(tagId, false)}
          >
            Remover tag
          </Button>
        </>
      ) : null}
      {onPreviewExcluded ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => onPreviewExcluded(true)}>
            Ignorar nas análises
          </Button>
          <Button type="button" variant="secondary" onClick={() => onPreviewExcluded(false)}>
            Incluir nas análises
          </Button>
        </div>
      ) : null}
      <Button type="button" variant="ghost" onClick={onClear}>
        Limpar seleção
      </Button>
    </div>
  )
}
