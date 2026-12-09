import { LogOut, Settings } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Popover } from '@/components/ui/popover'
import { Switch } from '@/components/ui/v2'
import { useLogout, useSession } from '@/features/auth/hooks/useSession'
import { useValueVisibility } from '@/features/dashboard/visibility'
import { cn } from '@/lib/cn'

import { isAdministrativeRoute } from './navigation'
import { ThemeChoice } from './ThemeMenu'

function initials(username: string | undefined): string {
  if (!username) return 'DF'
  const parts = username.split(/[.\s_-]+/).filter(Boolean)
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '')
  return letters.join('') || username.slice(0, 2).toUpperCase()
}

/**
 * Menu do avatar no topo da aplicação.
 *
 * Reúne tema, “Ocultar valores”, Configurações e Sair. Em uma
 * subrota administrativa o avatar indica o contexto atual por `aria-current`.
 */
export function AccountMenu({
  placement = 'bottom',
  align = 'end',
}: {
  readonly placement?: 'top' | 'bottom'
  readonly align?: 'start' | 'end'
}) {
  const { hidden, toggle } = useValueVisibility()
  const { data: user } = useSession()
  const logout = useLogout()
  const location = useLocation()
  const administrative = isAdministrativeRoute(location.pathname)
  const username = user?.username

  return (
    <Popover
      label="Menu da conta"
      align={align}
      placement={placement}
      trigger={({ open, id, toggle, triggerRef }) => (
        <button
          ref={triggerRef}
          type="button"
          aria-label={administrative ? 'Menu da conta, Configurações' : 'Menu da conta'}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={id}
          aria-current={administrative ? 'page' : undefined}
          onClick={toggle}
          className={cn(
            'flex size-11 items-center justify-center rounded-pill border text-caption font-bold',
            'transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
            administrative
              ? 'border-primary bg-primary-soft text-ink'
              : 'border-line bg-surface-muted text-ink-muted hover:bg-surface hover:text-ink',
          )}
        >
          <span aria-hidden="true">{initials(username)}</span>
        </button>
      )}
    >
      {({ close }) => (
        <div className="space-y-1">
          <div className="px-2 pb-2">
            <p className="truncate text-body-sm font-semibold text-ink">
              {username ?? 'Sua conta'}
            </p>
            <p className="text-caption text-ink-muted">Titular do Delta Finance</p>
          </div>
          <div className="border-y border-line py-2">
            <ThemeChoice />
            <Switch
              className="mt-2"
              label="Ocultar valores"
              checked={hidden}
              onCheckedChange={toggle}
            />
          </div>
          <Link
            to="/settings"
            onClick={close}
            className="flex min-h-11 items-center gap-2 rounded-control px-2 text-body-sm font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Settings aria-hidden="true" className="size-4 text-ink-muted" />
            Configurações
          </Link>
          <button
            type="button"
            onClick={() => {
              close()
              void logout.mutateAsync()
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-left text-body-sm font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <LogOut aria-hidden="true" className="size-4 text-ink-muted" />
            Sair
          </button>
        </div>
      )}
    </Popover>
  )
}
