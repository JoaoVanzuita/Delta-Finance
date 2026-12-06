import { Palette, Plug, ShieldCheck, Tags, UserRound, type LucideIcon } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'

import { cn } from '@/lib/cn'

interface SettingsDestination {
  readonly to: string
  readonly label: string
  readonly icon: LucideIcon
  readonly hash?: string
}

const DESTINATIONS: readonly SettingsDestination[] = [
  { to: '/settings/integration', label: 'Instituições', icon: Plug },
  { to: '/categories', label: 'Categorias e regras', icon: Tags },
  { to: '/settings/preferences', label: 'Preferências', icon: Palette },
  { to: '/settings/privacy', label: 'Privacidade', icon: ShieldCheck },
  { to: '/account', label: 'Conta', icon: UserRound },
]

const INDEX_SECTIONS = [
  { hash: '#instituicoes', label: 'Instituições', icon: Plug },
  { hash: '#categorias', label: 'Categorias e regras', icon: Tags },
  { hash: '#preferencias', label: 'Preferências', icon: Palette },
  { hash: '#privacidade', label: 'Privacidade', icon: ShieldCheck },
  { hash: '#conta', label: 'Conta', icon: UserRound },
] as const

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
 * Navegação secundária das configurações.
 *
 * No índice `/settings`, os itens são âncoras da própria página. Nas URLs
 * antigas, continuam sendo links reais para a página correspondente.
 */
export function SettingsNav() {
  const location = useLocation()
  const atIndex = location.pathname === '/settings'
  const currentHash = location.hash || '#instituicoes'

  return (
    <nav aria-label="Áreas das configurações" className="border-b border-line">
      <ul className="-mb-px flex flex-wrap gap-1">
        {atIndex
          ? INDEX_SECTIONS.map((section) => {
              const active = currentHash === section.hash
              return (
                <li key={section.hash} className="shrink-0">
                  <a
                    href={section.hash}
                    onClick={() => {
                      document.getElementById(section.hash.slice(1))?.focus({ preventScroll: true })
                    }}
                    className={linkClasses(active)}
                  >
                    <section.icon
                      aria-hidden="true"
                      className={cn('size-4', active ? 'text-primary' : 'text-ink-muted')}
                    />
                    <span>{section.label}</span>
                  </a>
                </li>
              )
            })
          : DESTINATIONS.map((destination) => (
              <li key={destination.to} className="shrink-0">
                <NavLink to={destination.to} className={({ isActive }) => linkClasses(isActive)}>
                  {({ isActive }) => (
                    <>
                      <destination.icon
                        aria-hidden="true"
                        className={cn('size-4', isActive ? 'text-primary' : 'text-ink-muted')}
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
