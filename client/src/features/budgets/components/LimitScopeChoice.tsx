import { SegmentedControl } from '@/components/ui/v2'
import type { BudgetApply } from '@/lib/api/finance'

export interface LimitScopeChoiceProps {
  readonly value: BudgetApply
  readonly onChange: (value: BudgetApply) => void
}

/** Editar mês passado pergunta "só este mês / daqui em diante" (ADR-0028). */
export function LimitScopeChoice({ value, onChange }: LimitScopeChoiceProps) {
  return (
    <SegmentedControl<BudgetApply>
      label="Alcance da mudança"
      value={value}
      onChange={onChange}
      options={[
        { value: 'ONLY_THIS_MONTH', label: 'Só este mês' },
        { value: 'FROM_HERE', label: 'Daqui em diante' },
      ]}
    />
  )
}
