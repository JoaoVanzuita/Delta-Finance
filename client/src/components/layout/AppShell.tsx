import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import { Link, useLocation } from 'react-router'

import { QuickEntryButton } from '@/features/transactions/components/QuickEntryButton'
import { QuickEntryProvider } from '@/features/transactions/components/QuickEntryProvider'
import { cn } from '@/lib/cn'

import { AccountMenu } from './AccountMenu'
import { Brand } from './Brand'
import {
  isNavigationItemActive,
  navigationDestination,
  navigationHref,
  ROUTINE_NAVIGATION_ITEMS,
} from './navigation'
import { ThemeMenu } from './ThemeMenu'

export interface AppShellProps {
  readonly children: ReactNode
  /** Contadores de ação necessária por destino de rotina. */
  readonly actionCounts?: Partial<Record<string, number>>
}

function actionCountFor(
  item: (typeof ROUTINE_NAVIGATION_ITEMS)[number],
  actionCounts?: Partial<Record<string, number>>,
): number {
  if (!actionCounts) return 0
  if (item.to === '/transactions') {
    return actionCounts['/transactions'] ?? actionCounts['/reconciliation'] ?? 0
  }
  return actionCounts[item.to] ?? 0
}

function BottomNavigation({
  actionCounts,
}: {
  readonly actionCounts?: Partial<Record<string, number>>
}) {
  const location = useLocation()
  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur',
        'pb-[env(safe-area-inset-bottom)] md:hidden',
      )}
    >
      <ul className="grid grid-cols-5">
        {ROUTINE_NAVIGATION_ITEMS.map((item) => {
          const active = isNavigationItemActive(item, location.pathname)
          const count = actionCountFor(item, actionCounts)
          return (
            <li key={item.to} className="min-w-0">
              <Link
                to={navigationHref(item.to, location.pathname, location.search)}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-center',
                  'text-[0.6875rem] font-semibold leading-tight',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus',
                  active ? 'text-primary' : 'text-ink-muted hover:text-ink',
                )}
              >
                <span className="relative">
                  <item.icon aria-hidden="true" className="size-5" />
                  {count > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-4 rounded-pill bg-primary px-1 text-[0.625rem] font-bold text-on-primary">
                      {count}
                    </span>
                  ) : null}
                </span>
                <span className="w-full truncate">{item.label}</span>
                {count > 0 ? <span className="sr-only">Ação necessária: {count}</span> : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/**
 * Layout autenticado.
 *
 * A partir de 768 px, os cinco destinos de rotina ficam na lateral. Abaixo
 * desse limite, uma barra inferior os apresenta, sem gaveta lateral. O avatar
 * no topo abre Configurações e os controles de sessão; tema fica disponível no
 * cabeçalho e no rodapé da lateral.
 */
export function AppShell({ children, actionCounts }: AppShellProps) {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(location.pathname)
  useEffect(() => {
    if (lastPath.current === location.pathname) {
      return
    }
    lastPath.current = location.pathname
    mainRef.current?.focus()
  }, [location.pathname])

  const currentItem = navigationDestination(location.pathname)

  return (
    <QuickEntryProvider>
      <div className="min-h-dvh bg-canvas">
        <a href="#conteudo" className="skip-link">
          Pular para o conteúdo
        </a>

        <div className="md:grid md:min-h-dvh md:grid-cols-[80px_1fr] lg:grid-cols-[260px_1fr]">
          <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface md:flex">
            <div className="flex h-16 items-center border-b border-line px-3 lg:px-5">
              <Brand rail />
            </div>
            <nav
              aria-label="Navegação principal"
              className="min-h-0 flex-1 overflow-y-auto px-2 py-3"
            >
              <ul className="space-y-1">
                {ROUTINE_NAVIGATION_ITEMS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={navigationHref(item.to, location.pathname, location.search)}
                      aria-current={
                        isNavigationItemActive(item, location.pathname) ? 'page' : undefined
                      }
                      title={item.label}
                      className={cn(
                        'flex min-h-11 items-center gap-3 rounded-control px-3 text-body-sm font-medium',
                        'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                        isNavigationItemActive(item, location.pathname)
                          ? 'bg-primary-soft text-ink'
                          : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                        'md:justify-center md:px-2 lg:justify-start lg:px-3',
                      )}
                    >
                      <item.icon
                        aria-hidden="true"
                        className={cn(
                          'size-5 shrink-0',
                          isNavigationItemActive(item, location.pathname)
                            ? 'text-primary'
                            : 'text-ink-muted',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate md:sr-only lg:not-sr-only">
                        {item.label}
                      </span>
                      {actionCountFor(item, actionCounts) > 0 ? (
                        <span className="rounded-pill bg-primary px-2 py-0.5 text-caption font-semibold text-on-primary md:sr-only lg:not-sr-only">
                          <span className="sr-only">Ação necessária: </span>
                          {actionCountFor(item, actionCounts)}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="flex items-center justify-center border-t border-line px-3 py-3 lg:justify-start">
              <ThemeMenu placement="top" align="start" />
            </div>
          </aside>

          <div className="flex min-h-dvh min-w-0 flex-col pb-20 md:pb-0">
            <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6 lg:px-10">
              <div className="min-w-0">
                <div className="md:hidden">
                  <Brand />
                </div>
                <p className="hidden truncate text-body-sm font-semibold text-ink md:block">
                  {currentItem?.label ?? 'Delta Finance'}
                </p>
                {currentItem ? (
                  <p className="truncate text-caption text-ink-muted md:hidden">
                    {currentItem.label}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <QuickEntryButton />
                <div className="md:hidden">
                  <ThemeMenu />
                </div>
                <AccountMenu />
              </div>
            </header>

            <main
              ref={mainRef}
              id="conteudo"
              tabIndex={-1}
              className="flex-1 px-4 py-6 focus-visible:outline-none sm:px-6 md:px-6 lg:px-10 lg:py-10"
            >
              <div className="mx-auto w-full max-w-[var(--content-max)]">{children}</div>
            </main>

            <footer className="border-t border-line px-4 py-4 text-caption text-ink-muted sm:px-6 lg:px-10">
              Delta Finance · saldos consolidados em BRL
            </footer>
          </div>
        </div>

        <BottomNavigation actionCounts={actionCounts} />
      </div>
    </QuickEntryProvider>
  )
}
