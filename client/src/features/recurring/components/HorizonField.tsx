import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { recurringApi, type RecurringSettings } from '@/lib/api/finance'
import { queryKeys } from '@/lib/query-keys'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { errorMessage } from '../labels'

/** Preferência única do titular, válida para todas as regras. */
export function HorizonField({ settings }: { readonly settings: RecurringSettings }) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(String(settings.horizonDays))
  const [invalid, setInvalid] = useState(false)
  const save = useMutation({
    mutationFn: (days: number) => recurringApi.updateSettings(days, settings.version),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recurring }),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const days = Number(value)
    const valid = Number.isInteger(days) && days >= 1 && days <= 90
    setInvalid(!valid)
    if (valid) save.mutate(days)
  }

  const error = invalid
    ? 'Escolha de 1 a 90 dias.'
    : save.error
      ? errorMessage(save.error)
      : undefined

  return (
    <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2">
      <Field id="recurring-horizon" label="Dias de previsão" error={error}>
        <Input
          id="recurring-horizon"
          type="number"
          min={1}
          max={90}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'recurring-horizon-error' : undefined}
          onChange={(event) => setValue(event.target.value)}
          className="w-28"
        />
      </Field>
      <Button
        type="submit"
        variant="secondary"
        disabled={save.isPending}
        aria-label="Salvar dias de previsão"
      >
        Salvar
      </Button>
    </form>
  )
}
