import { SunMoon } from 'lucide-react'

import { useOptionalTheme } from '@/app/theme-context'
import { Popover } from '@/components/ui/popover'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { THEME_PREFERENCES, type ThemePreference } from '@/lib/theme/preferences'

const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  system: 'Sistema',
}

/** Escolha de tema (Claro, Escuro, Automático); usada no menu de aparência e no do avatar. */
export function ThemeChoice() {
  const current = useOptionalTheme()
  if (!current) return null
  const { theme, setTheme, resolvedTheme } = current
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="overline text-ink-muted">Tema</legend>
        <div className="mt-2 grid grid-cols-3 gap-1">
          {THEME_PREFERENCES.map((option) => (
            <label
              key={option}
              className={cn(
                'cursor-pointer rounded-control border px-1 py-2 text-center text-secondary font-medium',
                'focus-within:outline-none focus-within:ring-2 focus-within:ring-focus focus-within:ring-offset-1 focus-within:ring-offset-surface-raised',
                theme === option
                  ? 'border-primary bg-primary-soft text-ink'
                  : 'border-line text-ink-muted hover:bg-surface-muted',
              )}
            >
              <input
                type="radio"
                name="theme-preference"
                value={option}
                checked={theme === option}
                onChange={() => setTheme(option)}
                className="sr-only"
              />
              {THEME_LABELS[option]}
            </label>
          ))}
        </div>
      </fieldset>

      {theme === 'system' && (
        <p className="text-secondary text-ink-muted">
          Hoje: {THEME_LABELS[resolvedTheme].toLowerCase()}
        </p>
      )}
    </div>
  )
}

/**
 * Controle de aparência: só o tema (a paleta de destaque foi removida na ADR-0029).
 * Aparece no rodapé da sidebar e no cabeçalho público.
 */
export function ThemeMenu({
  placement = 'bottom',
  align = 'end',
}: {
  placement?: 'top' | 'bottom'
  align?: 'start' | 'end'
}) {
  const current = useOptionalTheme()
  if (!current) {
    return null
  }

  return (
    <Popover
      label="Aparência"
      placement={placement}
      align={align}
      trigger={({ open, id, toggle, triggerRef }) => (
        <IconButton
          ref={triggerRef}
          label="Aparência"
          aria-expanded={open}
          aria-controls={id}
          onClick={toggle}
        >
          <SunMoon className="size-5" />
        </IconButton>
      )}
    >
      <ThemeChoice />
    </Popover>
  )
}
