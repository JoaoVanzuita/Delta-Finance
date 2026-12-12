import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import { Link, useLocation } from 'react-router'

import { ValueVisibilityProvider } from '@/features/dashboard/visibility'
import { QuickEntryButton } from '@/features/transactions/components/QuickEntryButton'
import { QuickEntryProvider } from '@/features/transactions/components/QuickEntryProvider'
import { cn } from '@/lib/cn'
import type { SyncStatus } from '@/lib/api/finance'
import { useMediaQuery } from '@/lib/useMediaQuery'

import { AccountMenu } from './AccountMenu'
import { Brand } from './Brand'
import { isNavigationItemActive, navigationHref, ROUTINE_NAVIGATION_ITEMS } from './navigation'
import { SyncIndicator } from './SyncIndicator'

export interface AppShellProps {
  readonly children: ReactNode
  /** Contadores de ação necessária por destino de rotina. */
  readonly actionCounts?: Partial<Record<string, number>>
  /** Estado de sincronização para o selo do cabeçalho; sem conexões o selo não aparece. */
  readonly sync?: SyncStatus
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
  const items = ROUTINE_NAVIGATION_ITEMS
  const link = (item: (typeof items)[number]) => {
    const active = isNavigationItemActive(item, location.pathname)
    const count = actionCountFor(item, actionCounts)
    return (
      <li key={item.to} className="min-w-0">
        <Link
          to={navigationHref(item.to, location.pathname, location.search)}
          aria-current={active ? 'page' : undefined}
          title={item.label}
          aria-label={count > 0 ? `${item.label}, ação necessária: ${count}` : undefined}
          className={cn(
            'flex min-h-14 flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-center',
            'text-micro font-semibold leading-tight whitespace-nowrap',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus',
            active ? 'text-primary' : 'text-ink-muted hover:text-ink',
          )}
        >
          <span className="relative">
            <item.icon aria-hidden="true" className="size-5" />
            {count > 0 ? (
              <span
                aria-hidden="true"
                className="numeric absolute -top-2 -right-3 flex h-4 min-w-4 items-center justify-center rounded-pill bg-primary px-1 text-micro leading-none font-bold text-on-primary"
              >
                {count > 9 ? '9+' : count}
              </span>
            ) : null}
          </span>
          <span>{item.label}</span>
        </Link>
      </li>
    )
  }
  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur',
        'pb-[env(safe-area-inset-bottom)] md:hidden',
      )}
    >
      <ul className="grid grid-cols-[1fr_1fr_3.5rem_1fr_1fr]">
        {items.slice(0, 2).map(link)}
        <li className="flex items-start justify-center">
          <QuickEntryButton placement="bar" />
        </li>
        {items.slice(2).map(link)}
      </ul>
    </nav>
  )
}

/**
 * Layout autenticado.
 *
 * A partir de 768 px, a lateral traz marca, “Novo”, os quatro destinos e o
 * avatar. Abaixo desse limite, uma barra inferior com “+” central os apresenta,
 * sem gaveta. O cabeçalho só leva o selo de atualização (e o avatar no celular);
 * tema, ocultar valores e Configurações ficam no menu do avatar.
 */
export function AppShell({ children, actionCounts, sync }: AppShellProps) {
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

  const mobile = useMediaQuery('(max-width: 767px)', false)

  return (
    <ValueVisibilityProvider>
      <QuickEntryProvider>
        <div className="min-h-dvh bg-canvas">
          <a href="#conteudo" className="skip-link">
            Pular para o conteúdo
          </a>

          <div className="md:grid md:min-h-dvh md:grid-cols-[80px_1fr] lg:grid-cols-[260px_1fr]">
            <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface md:flex">
              <div className="flex h-16 items-center px-3 lg:px-5">
                <Brand rail />
              </div>
              <div className="px-2 pb-2">
                <QuickEntryButton placement="sidebar" />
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
                          'flex min-h-11 items-center gap-3 rounded-control px-3 text-copy font-medium',
                          'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                          isNavigationItemActive(item, location.pathname)
                            ? 'bg-primary-soft text-ink'
                            : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                          'md:justify-center md:px-2 lg:justify-start lg:px-3',
                        )}
                      >
                        <span className="relative shrink-0">
                          <item.icon
                            aria-hidden="true"
                            className={cn(
                              'size-5',
                              isNavigationItemActive(item, location.pathname)
                                ? 'text-primary'
                                : 'text-ink-muted',
                            )}
                          />
                          {actionCountFor(item, actionCounts) > 0 ? (
                            <span
                              aria-hidden="true"
                              className="absolute -top-0.5 -right-1 size-2.5 rounded-pill bg-primary ring-2 ring-surface lg:hidden"
                            />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1 truncate md:sr-only lg:not-sr-only">
                          {item.label}
                        </span>
                        {actionCountFor(item, actionCounts) > 0 ? (
                          <span className="numeric h-6 min-w-6 shrink-0 items-center justify-center rounded-pill bg-primary px-2 text-secondary leading-none font-semibold text-on-primary md:sr-only lg:not-sr-only lg:inline-flex">
                            <span className="sr-only">Ação necessária: </span>
                            {actionCountFor(item, actionCounts) > 99
                              ? '99+'
                              : actionCountFor(item, actionCounts)}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="flex items-center justify-center border-t border-line px-3 py-3 lg:justify-start">
                {mobile ? null : <AccountMenu placement="top" align="start" />}
              </div>
            </aside>

            <div className="flex min-h-dvh min-w-0 flex-col pb-20 md:pb-0">
              <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6 md:justify-end lg:px-10">
                <div className="min-w-0 md:hidden">
                  <Brand />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <SyncIndicator data={sync} />
                  {mobile ? <AccountMenu /> : null}
                </div>
              </header>

              <main
                ref={mainRef}
                id="conteudo"
                tabIndex={-1}
                className="flex-1 px-4 py-6 focus-visible:outline-none sm:px-6 md:px-6 lg:px-10 lg:py-10"
              >
                <div className="w-full max-w-[var(--content-max)]">{children}</div>
              </main>
            </div>
          </div>

          <BottomNavigation actionCounts={actionCounts} />
        </div>
      </QuickEntryProvider>
    </ValueVisibilityProvider>
  )
}
