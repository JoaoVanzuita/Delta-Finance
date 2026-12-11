import type { Tag } from '@/lib/api/finance'
import { cn } from '@/lib/cn'

/** Chip de tag com rótulo textual e cor acessível; nunca depende só da cor. */
export function TagChip({
  tag,
  onRemove,
  className,
}: {
  readonly tag: Pick<Tag, 'id' | 'name' | 'color'>
  readonly onRemove?: () => void
  readonly className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 items-center gap-1 rounded-pill border px-2 py-0.5 text-secondary font-medium text-ink',
        className,
      )}
      style={{ borderColor: tag.color, backgroundColor: `${tag.color}1A` }}
    >
      <span
        aria-hidden="true"
        className="size-1.5 rounded-full"
        style={{ backgroundColor: tag.color }}
      />
      {tag.name}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remover tag ${tag.name}`}
          className="ml-0.5 rounded-full px-1 text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          ×
        </button>
      ) : null}
    </span>
  )
}
