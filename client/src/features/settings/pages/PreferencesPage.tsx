import { useTheme } from '@/app/theme-context'
import { PageHeader } from '@/components/ui/page-header'
import { ListRow, ListSection, SegmentedControl, type SegmentOption } from '@/components/ui/v2'
import type { ThemePreference } from '@/lib/theme/preferences'

const THEME_OPTIONS: readonly SegmentOption<ThemePreference>[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

/**
 * Aparência: só o tema. A escolha vale imediatamente e fica neste navegador,
 * em namespace por usuário. Paletas de destaque foram removidas (feature 025).
 */
export function PreferencesPage() {
  const { theme, setTheme } = useTheme()

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader overline="Configurações" title="Aparência" />

      <ListSection title="Tema">
        <ListRow
          title="Modo de exibição"
          subtitle="Preferência salva neste navegador."
          value={
            <SegmentedControl
              label="Tema"
              options={THEME_OPTIONS}
              value={theme}
              onChange={setTheme}
            />
          }
        />
      </ListSection>
    </div>
  )
}
