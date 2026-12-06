import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { ReactNode } from 'react'

import { useLocation, useSearchParams } from 'react-router'

import { useSession } from '@/features/auth/hooks/useSession'
import {
  readShortcutDisabled,
  subscribeToShortcutPreference,
} from '@/features/transactions/quick-entry-preferences'
import type { ManualTransactionInput, Transaction } from '@/lib/api/finance'

import { QuickEntryDrawer } from './QuickEntryDrawer'

interface QuickEntryContextValue {
  readonly open: () => void
  readonly close: () => void
  readonly isOpen: boolean
}

const NOOP_CONTEXT: QuickEntryContextValue = {
  open: () => undefined,
  close: () => undefined,
  isOpen: false,
}

const QuickEntryContext = createContext<QuickEntryContextValue>(NOOP_CONTEXT)

export function useQuickEntry(): QuickEntryContextValue {
  return useContext(QuickEntryContext)
}

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="searchbox"]'

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest(EDITABLE_SELECTOR))
}

function hasOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
}

/**
 * Estado do lançamento rápido no shell autenticado.
 *
 * Centraliza o acionador, o atalho N, a intenção `new=1` do atalho instalado e
 * a confirmação anunciada depois de qualquer criação.
 */
export function QuickEntryProvider({ children }: { readonly children: ReactNode }) {
  const { data: user } = useSession()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [isOpen, setIsOpen] = useState(false)
  const [announcement, setAnnouncement] = useState<string | null>(null)
  const consumedRouteIntent = useRef(false)
  const shortcutDisabled = useSyncExternalStore(subscribeToShortcutPreference, () =>
    readShortcutDisabled(user?.id),
  )

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])

  useEffect(() => {
    if (isOpen || !user) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (shortcutDisabled) return
      if (event.defaultPrevented || event.isComposing || event.repeat) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key.toLowerCase() !== 'n') return
      if (isEditableTarget(event.target) || hasOpenOverlay()) return
      event.preventDefault()
      open()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, open, shortcutDisabled, user])

  useEffect(() => {
    if (location.pathname !== '/dashboard') {
      consumedRouteIntent.current = false
      return
    }
    if (searchParams.get('new') !== '1' || consumedRouteIntent.current) return
    consumedRouteIntent.current = true
    open()
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [location.pathname, open, searchParams, setSearchParams])

  useEffect(() => {
    if (!announcement) return
    const timeout = window.setTimeout(() => setAnnouncement(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [announcement])

  const value = useMemo<QuickEntryContextValue>(
    () => ({ open, close, isOpen }),
    [close, isOpen, open],
  )

  return (
    <QuickEntryContext.Provider value={value}>
      {children}
      {isOpen ? (
        <QuickEntryDrawer
          open
          userId={user?.id}
          onClose={close}
          onCreated={(_transaction: Transaction, _body: ManualTransactionInput) => {
            setAnnouncement('Lançamento registrado.')
          }}
        />
      ) : null}
      {announcement ? (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit rounded-pill border border-income/35 bg-income-soft px-4 py-2 text-body-sm font-semibold text-ink shadow-[var(--shadow-overlay)] md:bottom-6"
        >
          {announcement}
        </div>
      ) : null}
    </QuickEntryContext.Provider>
  )
}
