import { Sheet } from '@/components/ui/v2/Sheet'
import { ListRow, ListSection } from '@/components/ui/v2'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { InvestmentHolding } from '@/lib/api/finance'

import { formatQuantity, formatReferenceDate, formatUnitPrice } from '../format'
import { assetClassLabel, CLASSIFICATION_SOURCE_LABELS, HOLDING_STATUS_LABELS } from '../labels'
import { HoldingSettingsForm } from './HoldingSettingsForm'

export function InvestmentHoldingDrawer({
  holding,
  open,
  onClose,
  onChanged,
}: {
  readonly holding: InvestmentHolding | null
  readonly open: boolean
  readonly onClose: () => void
  readonly onChanged: () => void
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={holding?.name ?? 'Detalhes da posição'}
      size="lg"
      bodyClassName="space-y-5"
    >
      {holding ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-copy text-ink-muted">
                {holding.code ?? 'Sem código'} · {assetClassLabel(holding.assetClass)}
              </p>
              <p className="numeric mt-1 text-title font-semibold text-ink">
                {formatMoney(holding.balance, holding.currency || 'BRL')}
              </p>
              <p className="text-secondary text-ink-muted">
                Valor atual informado pela instituição
              </p>
            </div>
            <p className="text-secondary text-ink-muted">
              {holding.unavailableAt
                ? 'Indisponível'
                : (HOLDING_STATUS_LABELS[holding.status] ?? holding.status)}
            </p>
          </div>

          <ListSection label="Dados da posição" flat>
            <Value label="Quantidade" value={formatQuantity(holding.quantity)} />
            <Value
              label="Preço unitário"
              value={formatUnitPrice(holding.unitValue, holding.currency || 'BRL')}
            />
            <Value
              label="Resultado da instituição"
              value={formatMoney(holding.amountProfit, holding.currency || 'BRL')}
            />
            <Value
              label="Resultado estimado"
              value={
                holding.estimatedProfit == null
                  ? 'Informe o custo'
                  : formatMoney(holding.estimatedProfit, holding.currency || 'BRL')
              }
            />
            <Value
              label="Rentabilidade estimada"
              value={
                holding.estimatedReturnPercentage == null
                  ? 'Não calculável'
                  : `${holding.estimatedReturnPercentage}%`
              }
            />
            <Value label="Referência" value={formatReferenceDate(holding.referenceDate)} />
            <Value
              label="Classificação"
              value={
                CLASSIFICATION_SOURCE_LABELS[holding.classificationSource] ??
                holding.classificationSource
              }
            />
          </ListSection>

          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 text-copy font-medium text-ink">
              Informações da instituição
            </summary>
            <ListSection label="Informações da instituição" flat>
              <Value
                label="Valor bruto"
                value={formatMoney(holding.amount, holding.currency || 'BRL')}
              />
              <Value
                label="Custo original"
                value={formatMoney(holding.amountOriginal, holding.currency || 'BRL')}
              />
              <Value
                label="Custo usado"
                value={
                  holding.costBasis == null
                    ? 'Não informado'
                    : `${formatMoney(holding.costBasis, holding.currency || 'BRL')} · ${
                        holding.costBasisSource === 'MANUAL'
                          ? 'informado por você'
                          : holding.costBasisSource === 'PROVIDER'
                            ? 'instituição'
                            : holding.costBasisSource === 'DERIVED'
                              ? 'derivado das compras'
                              : 'sem custo'
                      }`
                }
              />
              <Value
                label="Proventos considerados"
                value={formatMoney(holding.incomeTotal, holding.currency || 'BRL')}
              />
              <Value
                label="Impostos informados"
                value={formatMoney(holding.taxes, holding.currency || 'BRL')}
              />
              <Value
                label="IOF informado"
                value={formatMoney(holding.taxes2, holding.currency || 'BRL')}
              />
              <Value
                label="Remuneração contratada"
                value={
                  holding.rate == null
                    ? 'Não informada'
                    : `${holding.rate}${holding.rateType ? ` · ${holding.rateType}` : ''}`
                }
              />
              <Value
                label="Taxa fixa anual"
                value={
                  holding.fixedAnnualRate == null
                    ? 'Não informada'
                    : `${holding.fixedAnnualRate}% a.a.`
                }
              />
              <Value label="Última leitura" value={formatDateTime(holding.syncedAt)} />
            </ListSection>
            {holding.costBasisSource === 'DERIVED' ? (
              <p className="pt-2 text-secondary text-ink-muted">
                Custo derivado da soma das compras da instituição. As quantidades compradas conferem
                com a posição atual; custos de corretagem não entram neste valor.
              </p>
            ) : null}
          </details>

          <HoldingSettingsForm holding={holding} onChanged={onChanged} />
        </>
      ) : null}
    </Sheet>
  )
}

function Value({ label, value }: { label: string; value: string }) {
  return <ListRow title={label} value={<span className="numeric">{value}</span>} />
}
