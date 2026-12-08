import { useId, useState } from 'react'

import { useMutation } from '@tanstack/react-query'

import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table'
import { useValueVisibility } from '@/features/dashboard/visibility'
import {
  investmentsApi,
  type InvestmentReturnMonth,
  type InvestmentReturnSeries,
  type InvestmentSource,
} from '@/lib/api/finance'
import { ApiError } from '@/lib/api/problem'
import { cn } from '@/lib/cn'
import { plural } from '@/lib/format'
import { ASSET_CLASS_LABELS, assetClassLabel } from '../labels'
import { formatPoints, formatReturnRate, monthLabel } from '../format'
import { InvestmentCoverage } from './InvestmentCoverage'

const QUALITY_LABELS: Record<string, string> = {
  COMPLETE: 'Completo',
  PARTIAL: 'Parcial',
  UNAVAILABLE: 'Indisponível',
}

const REASON_LABELS: Record<string, string> = {
  NO_OPENING_VALUE: 'Sem valor de abertura observado.',
  MISSING_SNAPSHOT: 'Fechamento ausente para o período.',
  PARTIAL_PERIOD: 'Período parcial; a observação não cobre o mês inteiro.',
  POSITION_UNAVAILABLE: 'Uma posição ficou sem valor comparável em um dos limites.',
  FOREIGN_CURRENCY: 'Posição em moeda diferente de BRL ficou fora do cálculo em reais.',
  INCOMPLETE_FLOWS: 'Há movimento sem data ou valor conhecido.',
  CLASS_UNATTRIBUTED: 'Crédito em reais sem posição identificada ficou fora do filtro de classe.',
  STALE_POSITION: 'Há posição com observação antiga.',
  INVALID_RATE_BASE: 'Base inicial ou capital ponderado não permitem calcular a taxa.',
}

function qualityVariant(quality: InvestmentReturnMonth['quality']) {
  if (quality === 'COMPLETE') return 'income' as const
  if (quality === 'PARTIAL') return 'warning' as const
  return 'neutral' as const
}

function gainTone(value: string | null): string {
  if (value == null) return 'text-ink-muted'
  return Number(value) < 0 ? 'text-expense' : 'text-income'
}

interface InvestmentReturnSectionProps {
  readonly returns: InvestmentReturnSeries
  readonly assetClass: string
  readonly onAssetClassChange: (value: string) => void
  readonly onChanged: () => void
  readonly classes?: readonly string[]
  readonly coverage?: readonly InvestmentSource[]
  readonly connectionNames?: ReadonlyMap<string, string>
}

/**
 * Aba Rendimento: resultado do mês, decomposição, referência pessoal, série mensal com tabela
 * equivalente e cobertura. O servidor decide os números; aqui só se formata e se oculta.
 */
export function InvestmentReturnSection({
  returns,
  assetClass,
  onAssetClassChange,
  onChanged,
  classes = [],
  coverage = [],
  connectionNames,
}: InvestmentReturnSectionProps) {
  const visibility = useValueVisibility()
  const tableId = useId()

  const months = returns.months
  const selected = months.length > 0 ? months[months.length - 1] : null
  const optionClasses = Array.from(new Set([...Object.keys(ASSET_CLASS_LABELS), ...classes]))

  function money(value: string | null | undefined): string {
    return value == null ? 'Indisponível' : visibility.formatMoney(value, 'BRL')
  }

  function percentage(value: string | null | undefined): string {
    return visibility.hidden ? 'Valor oculto' : formatReturnRate(value)
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="investment-return-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="investment-return-summary-heading"
              className="text-section-title font-semibold text-ink"
            >
              Rendimento do mês
            </h2>
            <p className="text-caption text-ink-muted">
              {selected
                ? `${selected.throughToday ? 'Até hoje' : 'Mês fechado'} · ${periodLabel(selected)}`
                : 'Sem observação para o mês.'}
            </p>
          </div>
          <label className="flex min-w-40 flex-col gap-1 text-caption font-medium text-ink-muted">
            Classe
            <Select
              value={assetClass}
              onChange={(event) => onAssetClassChange(event.target.value)}
              className="min-h-11"
            >
              <option value="">Toda a carteira</option>
              {optionClasses.map((value) => (
                <option key={value} value={value}>
                  {assetClassLabel(value)}
                </option>
              ))}
            </Select>
          </label>
        </div>

        {selected ? (
          <>
            <div className="rounded-panel border border-primary/25 bg-primary-soft p-5 sm:p-6">
              <p className="overline text-ink-muted">Ganho do mês</p>
              <p
                className={cn(
                  'numeric mt-2 text-metric-xl font-bold tracking-tight',
                  gainTone(selected.gain),
                )}
              >
                {money(selected.gain)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-body-sm">
                <span className="font-semibold text-ink">{percentage(selected.rate)} no mês</span>
                {selected.reference != null ? (
                  <span className="text-ink-muted">
                    {returns.assetClass ? assetClassLabel(returns.assetClass) : 'Toda a carteira'} ·
                    referência de {percentage(selected.reference)} ·{' '}
                    {selected.differencePp == null
                      ? 'diferença indisponível'
                      : `${visibility.hidden ? 'Valor oculto' : formatPoints(selected.differencePp)} vs. referência`}
                  </span>
                ) : (
                  <span className="text-ink-muted">Sem referência pessoal cadastrada.</span>
                )}
                <Badge variant={qualityVariant(selected.quality)}>
                  {QUALITY_LABELS[selected.quality] ?? selected.quality}
                </Badge>
              </div>
              {selected.throughToday ? (
                <p className="mt-2 text-caption text-ink-muted">
                  Observação de {formatDate(selected.startDate)} até {formatDate(selected.endDate)}.
                  O mês ainda não terminou.
                </p>
              ) : null}
            </div>

            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Tile
                label="Aplicado no mês"
                value={money(selected.netApplied)}
                hint="Aplicações menos resgates. Não é receita nem despesa."
              />
              <Tile label="Proventos recebidos" value={money(selected.income)} />
              <Tile label="Valorização" value={money(selected.appreciation)} />
              <Tile
                label="Acumulado"
                value={percentage(returns.accumulated.rate)}
                hint={`Desde ${returns.accumulated.from} até ${returns.accumulated.to}.`}
              />
            </dl>
          </>
        ) : (
          <p className="rounded-card border border-line bg-surface-muted p-4 text-body-sm text-ink-muted">
            Ainda não há base observada para este mês. Assim que houver dois fechamentos
            consecutivos, o rendimento aparece aqui.
          </p>
        )}
      </section>

      <section aria-labelledby="investment-return-preference-heading" className="space-y-3">
        <div>
          <h2
            id="investment-return-preference-heading"
            className="text-section-title font-semibold text-ink"
          >
            Sua referência mensal
          </h2>
          <p className="text-caption text-ink-muted">
            Opcional. A diferença é calculada como a taxa do mês menos a referência, em pontos
            percentuais.
          </p>
        </div>
        <PreferenceForm
          key={`${returns.preference?.referenceLabel ?? ''}:${returns.preference?.referenceMonthlyRate ?? ''}`}
          preference={returns.preference}
          onChanged={onChanged}
        />
      </section>

      <section aria-labelledby={`${tableId}-chart`} className="space-y-3">
        <h2 id={`${tableId}-chart`} className="text-section-title font-semibold text-ink">
          Evolução mensal
        </h2>
        {months.length === 0 ? (
          <p className="rounded-card border border-line bg-surface-muted p-4 text-body-sm text-ink-muted">
            Sem meses calculáveis no intervalo.
          </p>
        ) : (
          <>
            <ReturnBars months={months} money={money} percentage={percentage} />
            <div className="rounded-card border border-line bg-surface">
              <Table caption="Rendimento por mês">
                <THead>
                  <TR>
                    <TH scope="col">Mês</TH>
                    <TH scope="col">Início</TH>
                    <TH scope="col">Aplicado</TH>
                    <TH scope="col">Proventos</TH>
                    <TH scope="col">Valorização</TH>
                    <TH scope="col">Ganho</TH>
                    <TH scope="col">Taxa</TH>
                    <TH scope="col">Referência</TH>
                    <TH scope="col">Diferença</TH>
                    <TH scope="col">Cobertura</TH>
                  </TR>
                </THead>
                <TBody>
                  {months.map((month) => (
                    <TR key={month.month}>
                      <TH scope="row" className="whitespace-nowrap">
                        {month.month}
                      </TH>
                      <TD className="whitespace-nowrap">{formatDate(month.startDate)}</TD>
                      <TD className="numeric">{money(month.netApplied)}</TD>
                      <TD className="numeric">{money(month.income)}</TD>
                      <TD className="numeric">{money(month.appreciation)}</TD>
                      <TD className={cn('numeric font-semibold', gainTone(month.gain))}>
                        {money(month.gain)}
                      </TD>
                      <TD className="numeric">{percentage(month.rate)}</TD>
                      <TD className="numeric">{percentage(month.reference)}</TD>
                      <TD className="numeric">
                        {month.differencePp == null
                          ? '—'
                          : visibility.hidden
                            ? 'Valor oculto'
                            : formatPoints(month.differencePp)}
                      </TD>
                      <TD className="whitespace-nowrap">
                        <Badge variant={qualityVariant(month.quality)}>
                          {QUALITY_LABELS[month.quality] ?? month.quality}
                        </Badge>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="investment-return-coverage-heading" className="space-y-3">
        <div>
          <h2
            id="investment-return-coverage-heading"
            className="text-section-title font-semibold text-ink"
          >
            Cobertura do rendimento
          </h2>
          <p className="text-caption text-ink-muted">
            {plural(months.length, 'mês observado', 'meses observados')}. Um motivo explica por que
            um valor não pôde ser apurado; ele não é zero.
          </p>
        </div>
        {months.some((month) => month.reasons.length > 0) ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {months
              .filter((month) => month.reasons.length > 0)
              .map((month) => (
                <li
                  key={month.month}
                  className="rounded-card border border-warning/40 bg-warning-soft p-3 text-body-sm text-ink"
                >
                  <p className="font-semibold">{month.month}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-caption text-ink-muted">
                    {month.reasons.map((reason) => (
                      <li key={reason}>{REASON_LABELS[reason] ?? reason}</li>
                    ))}
                  </ul>
                </li>
              ))}
          </ul>
        ) : (
          <p className="rounded-card border border-line bg-surface p-4 text-body-sm text-ink-muted">
            Todos os meses calculáveis têm limites e fluxos conhecidos.
          </p>
        )}
        <InvestmentCoverage sources={coverage} connectionNames={connectionNames} />
      </section>
    </div>
  )
}

function PreferenceForm({
  preference,
  onChanged,
}: {
  readonly preference: InvestmentReturnSeries['preference']
  readonly onChanged: () => void
}) {
  const [label, setLabel] = useState(preference?.referenceLabel ?? '')
  const [rate, setRate] = useState(preference?.referenceMonthlyRate ?? '')
  const formId = useId()
  const save = useMutation({
    mutationFn: () =>
      investmentsApi.saveInvestmentPreference({
        referenceLabel: label.trim(),
        referenceMonthlyRate: rate.trim(),
      }),
    onSuccess: () => onChanged(),
  })
  const saveError =
    save.error instanceof ApiError
      ? save.error.message
      : save.isError
        ? 'Não foi possível salvar a referência.'
        : null

  return (
    <>
      <form
        id={formId}
        className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!label.trim() || !rate.trim()) return
          save.mutate()
        }}
      >
        <Field id={`${formId}-label`} label="Rótulo">
          <Input
            id={`${formId}-label`}
            value={label}
            maxLength={80}
            className="min-h-11"
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Ex.: Cofrinho"
          />
        </Field>
        <Field id={`${formId}-rate`} label="Taxa mensal (% a.m.)">
          <Input
            id={`${formId}-rate`}
            value={rate}
            inputMode="decimal"
            className="min-h-11"
            onChange={(event) => setRate(event.target.value)}
            placeholder="Ex.: 0,80"
          />
        </Field>
        <Button type="submit" disabled={save.isPending || !label.trim() || !rate.trim()}>
          {save.isPending ? 'Salvando…' : preference ? 'Atualizar referência' : 'Salvar referência'}
        </Button>
      </form>
      {saveError ? (
        <Alert variant="danger" title="Referência não salva">
          {saveError}
        </Alert>
      ) : null}
    </>
  )
}

function ReturnBars({
  months,
  money,
  percentage,
}: {
  readonly months: readonly InvestmentReturnMonth[]
  readonly money: (value: string | null | undefined) => string
  readonly percentage: (value: string | null | undefined) => string
}) {
  const values = months.map((month) => (month.gain == null ? 0 : Number(month.gain)))
  const max = Math.max(...values.map((value) => Math.abs(value)), 0)
  return (
    <figure className="rounded-card border border-line bg-surface p-4">
      <figcaption className="text-caption text-ink-muted">
        Ganho mensal em reais. A tabela abaixo traz os mesmos valores e a cobertura.
      </figcaption>
      <div
        role="img"
        aria-label={`Ganho mensal: ${months
          .map((month) => `${month.month}, ${money(month.gain)}, ${percentage(month.rate)}`)
          .join('; ')}.`}
        className="mt-4 flex h-44 items-end gap-2 overflow-x-auto pb-1"
      >
        {months.map((month, index) => {
          const value = values[index] ?? 0
          const height = max > 0 ? Math.max(2, (Math.abs(value) / max) * 100) : 2
          return (
            <div
              key={month.month}
              className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-1"
              aria-hidden="true"
            >
              <span className="numeric text-[10px] text-ink-muted">{money(month.gain)}</span>
              <span
                className={cn(
                  'w-full max-w-12 rounded-t-control',
                  value < 0 ? 'bg-expense' : 'bg-income',
                )}
                style={{ height: `${height}%` }}
              />
              <span className="whitespace-nowrap text-caption text-ink-muted">
                {monthLabel(month.month)}
              </span>
            </div>
          )
        })}
      </div>
    </figure>
  )
}

function Tile({
  label,
  value,
  hint,
}: {
  readonly label: string
  readonly value: string
  readonly hint?: string
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <dt className="text-caption font-semibold tracking-[0.04em] text-ink-muted uppercase">
        {label}
      </dt>
      <dd className="numeric mt-2 text-metric-sm font-semibold text-ink">{value}</dd>
      {hint ? <dd className="mt-2 text-caption leading-relaxed text-ink-muted">{hint}</dd> : null}
    </div>
  )
}

function periodLabel(month: InvestmentReturnMonth): string {
  return `${formatDate(month.startDate)} a ${formatDate(month.endDate)}`
}

function formatDate(value: string | null): string {
  if (!value) return 'Sem observação'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}
