import { Palette, Plug, ShieldCheck, Tag, Tags, UserRound, type LucideIcon } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import { cn } from '@/lib/cn'

interface SettingsDestination {
  readonly to: string
  readonly label: string
  readonly icon: LucideIcon
}

const DESTINATIONS: readonly SettingsDestination[] = [
  { to: '/settings/integration', label: 'Instituições', icon: Plug },
  { to: '/categories', label: 'Categorias e regras', icon: Tags },
  { to: '/categories#tags', label: 'Tags', icon: Tag },
  { to: '/settings/preferences', label: 'Aparência', icon: Palette },
  { to: '/settings/privacy', label: 'Privacidade', icon: ShieldCheck },
  { to: '/account', label: 'Conta', icon: UserRound },
]

const linkClasses = (active: boolean) =>
  cn(
    'flex min-h-12 items-center gap-2 border-b-2 px-3 py-2 text-body-sm font-semibold',
    'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    active
      ? 'border-primary text-ink'
      : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink',
  )

/**
 * Navegação secundária das áreas de configuração. O índice `/settings` é a própria
 * lista de seções, então não repete a navegação.
 */
export function SettingsNav() {
  const location = useLocation()
  if (location.pathname === '/settings') return null
  // Tags vive em `/categories#tags`: o NavLink só compara o caminho, então o hash desempata.
  const onTags = location.hash === '#tags'
  const matchesHash = (to: string) => to.endsWith('#tags') === onTags

  return (
    <nav aria-label="Áreas das configurações" className="border-b border-line">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {DESTINATIONS.map((destination) => (
          <li key={destination.to} className="shrink-0">
            <NavLink
              to={destination.to}
              className={({ isActive }) => linkClasses(isActive && matchesHash(destination.to))}
            >
              {({ isActive: pathActive }) => (
                <>
                  <destination.icon
                    aria-hidden="true"
                    className={cn(
                      'size-4',
                      pathActive && matchesHash(destination.to) ? 'text-primary' : 'text-ink-muted',
                    )}
                  />
                  <span>{destination.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
