import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { ApiError } from '@/lib/api/problem'

import { Button } from './ui/button'
import { Input } from './ui/input'

interface DisplayNameEditorProps {
  readonly currentName: string | null
  readonly originalName?: string | null
  readonly customized: boolean
  readonly disabled?: boolean
  readonly onRename: (displayName: string) => Promise<unknown>
  readonly onReset?: () => Promise<unknown>
}

/**
 * Edição inline do nome de exibição.
 *
 * O nome original do provedor nunca é alterado e continua disponível para
 * restauração. As telas exibem esse nome separadamente, com menor destaque.
 */
export function DisplayNameEditor({
  currentName,
  originalName,
  customized,
  disabled = false,
  onRename,
  onReset,
}: DisplayNameEditorProps) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(currentName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const renameButtonRef = useRef<HTMLButtonElement>(null)
  const fieldId = useId()
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`

  useEffect(() => {
    if (!editing) {
      return
    }
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  function openEditor() {
    setValue(currentName ?? '')
    setError(null)
    setMessage(null)
    setEditing(true)
  }

  function cancelEditing() {
    if (busy) {
      return
    }
    setEditing(false)
    setError(null)
    requestAnimationFrame(() => renameButtonRef.current?.focus())
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = value.trim()
    if (!trimmed) {
      setError('Informe o nome de exibição.')
      inputRef.current?.focus()
      return
    }
    if (trimmed.length > 120) {
      setError('O nome de exibição deve ter no máximo 120 caracteres.')
      inputRef.current?.focus()
      return
    }

    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await onRename(trimmed)
      setEditing(false)
      setMessage('Nome de exibição atualizado.')
      requestAnimationFrame(() => renameButtonRef.current?.focus())
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível atualizar o nome.')
    } finally {
      setBusy(false)
    }
  }

  async function resetName() {
    if (!onReset) {
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await onReset()
      setMessage('Nome original restaurado.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Não foi possível restaurar o nome.')
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <form
        noValidate
        onSubmit={submit}
        className="w-full space-y-2 rounded-card border border-line bg-surface-muted p-3 sm:min-w-80"
      >
        <label htmlFor={fieldId} className="block text-copy font-medium text-ink">
          Nome de exibição
        </label>
        <Input
          ref={inputRef}
          id={fieldId}
          type="text"
          value={value}
          maxLength={120}
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              cancelEditing()
            }
          }}
        />
        <p id={hintId} className="text-secondary leading-relaxed text-ink-muted">
          Este nome vale só neste sistema; o nome original do Pluggy continua salvo.
        </p>
        {error ? (
          <p id={errorId} role="alert" className="text-secondary text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={cancelEditing}>
            Cancelar
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button
          ref={renameButtonRef}
          type="button"
          variant="secondary"
          disabled={disabled || busy}
          onClick={openEditor}
        >
          Renomear
        </Button>
        {customized && originalName && onReset ? (
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || busy}
            onClick={resetName}
            title={originalName ? `Restaurar "${originalName}"` : undefined}
          >
            {busy ? 'Restaurando…' : 'Restaurar nome original do Pluggy'}
          </Button>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="text-secondary text-income">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-secondary text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
