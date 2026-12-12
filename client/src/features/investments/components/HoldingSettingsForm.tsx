import {
  investmentsApi,
  type InvestmentAssetClassInput,
  type InvestmentHolding,
} from '@/lib/api/finance'
import { useId, useState } from 'react'

import { useMutation } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { ApiError } from '@/lib/api/problem'
import { normalizeMoneyInput } from '@/lib/format'

import { ASSET_CLASS_LABELS } from '../labels'

interface HoldingSettingsFormProps {
  readonly holding: InvestmentHolding
  readonly onChanged: () => void
}

function messageFrom(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

/** Ajustes do usuário sobre uma posição importada: custo e classificação. */
export function HoldingSettingsForm({ holding, onChanged }: HoldingSettingsFormProps) {
  const baseId = useId()
  const [costBasis, setCostBasis] = useState(holding.manualCostBasis ?? '')
  const [assetClass, setAssetClass] = useState(holding.userAssetClass ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const costMutation = useMutation({
    mutationFn: () =>
      investmentsApi.updateInvestmentCostBasis(holding.id, {
        costBasis: costBasis.trim() === '' ? null : normalizeMoneyInput(costBasis),
      }),
    onSuccess: () => {
      setError(null)
      setMessage('Custo informado atualizado.')
      onChanged()
    },
    onError: (caught) => {
      setMessage(null)
      setError(messageFrom(caught, 'Não foi possível salvar o custo informado.'))
    },
  })

  const classMutation = useMutation({
    mutationFn: () =>
      investmentsApi.updateInvestmentAssetClass(holding.id, {
        assetClass:
          assetClass === '' ? null : (assetClass as InvestmentAssetClassInput['assetClass']),
      }),
    onSuccess: () => {
      setError(null)
      setMessage('Classificação atualizada.')
      onChanged()
    },
    onError: (caught) => {
      setMessage(null)
      setError(messageFrom(caught, 'Não foi possível salvar a classificação.'))
    },
  })

  return (
    <div className="mt-3 space-y-3 rounded-card border border-line bg-surface p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${baseId}-cost`} label="Custo informado (BRL)">
          <Input
            id={`${baseId}-cost`}
            value={costBasis}
            onChange={(event) => setCostBasis(event.target.value)}
            inputMode="decimal"
            placeholder={holding.amountOriginal ?? 'Ex.: 1000.00'}
          />
        </Field>
        <Field id={`${baseId}-class`} label="Classificação">
          <Select
            id={`${baseId}-class`}
            value={assetClass}
            onChange={(event) => setAssetClass(event.target.value)}
          >
            <option value="">Automática (instituição/código)</option>
            {Object.entries(ASSET_CLASS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <p className="text-secondary leading-relaxed text-ink-muted">
        O custo informado não altera o valor da instituição. Deixe vazio para voltar ao custo
        original, quando existir. A classificação vazia volta à regra automática.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={costMutation.isPending}
          onClick={() => costMutation.mutate()}
        >
          Salvar custo
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={classMutation.isPending}
          onClick={() => classMutation.mutate()}
        >
          Salvar classificação
        </Button>
      </div>
      {message ? (
        <p role="status" aria-live="polite" className="text-copy text-income">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-copy text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
