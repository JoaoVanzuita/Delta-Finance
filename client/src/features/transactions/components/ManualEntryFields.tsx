import { Alert } from '@/components/ui/alert'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import type { components } from '@/lib/api/schema'

import type { ManualEntryDraft } from '../manual-entry'

type Account = components['schemas']['Account']
type Category = components['schemas']['Category']

export type ManualEntryFieldErrors = Partial<
  Record<'accountId' | 'amount' | 'description' | 'transferAccountId' | 'date', string>
>

interface ManualEntryFieldsProps {
  readonly idPrefix: string
  readonly mode: 'quick' | 'full'
  readonly draft: ManualEntryDraft
  readonly accounts: ReadonlyArray<Account>
  readonly categories: ReadonlyArray<Category>
  readonly errors?: ManualEntryFieldErrors
  readonly onField: (key: keyof ManualEntryDraft, value: string) => void
  readonly onAccountChange?: (accountId: string) => void
}

function accountLabel(account: Account): string {
  return account.alias ?? account.institutionName ?? account.id
}

/** Campos comuns aos dois modos de lançamento. */
export function ManualEntryFields({
  idPrefix,
  mode,
  draft,
  accounts,
  categories,
  errors = {},
  onField,
  onAccountChange,
}: ManualEntryFieldsProps) {
  const origin = accounts.find((account) => account.id === draft.accountId)
  const isImportedAccount = origin?.origin === 'IMPORTED'
  const originableAccounts =
    mode === 'quick' ? accounts.filter((account) => account.status === 'ACTIVE') : accounts
  const transferCandidates =
    mode === 'quick'
      ? accounts.filter(
          (account) =>
            account.id !== draft.accountId &&
            account.status === 'ACTIVE' &&
            (!origin || account.currency === origin.currency),
        )
      : accounts.filter((account) => account.id !== draft.accountId)
  const destination = accounts.find((account) => account.id === draft.transferAccountId)
  const isImportedDestination = destination?.origin === 'IMPORTED'

  const accountId = `${idPrefix}-account`
  const amountId = `${idPrefix}-amount`
  const dateId = `${idPrefix}-date`
  const descriptionId = `${idPrefix}-description`
  const categoryId = `${idPrefix}-category`
  const transferId = `${idPrefix}-transfer-account`

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={accountId} label="Conta" error={errors.accountId}>
          <Select
            id={accountId}
            value={draft.accountId}
            aria-invalid={Boolean(errors.accountId)}
            aria-describedby={errors.accountId ? `${accountId}-error` : undefined}
            onChange={(event) => {
              onField('accountId', event.target.value)
              onField('transferAccountId', '')
              onAccountChange?.(event.target.value)
            }}
          >
            <option value="">Selecione</option>
            {originableAccounts.map((account) => (
              <option
                key={account.id}
                value={account.id}
                disabled={mode === 'full' && account.status !== 'ACTIVE'}
              >
                {accountLabel(account)}
                {account.status !== 'ACTIVE' ? ' (inativa)' : ''}
              </option>
            ))}
          </Select>
        </Field>

        <Field id={amountId} label="Valor (R$)" error={errors.amount}>
          <Input
            id={amountId}
            type="text"
            inputMode="decimal"
            value={draft.amount}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? `${amountId}-error` : undefined}
            onChange={(event) => onField('amount', event.target.value)}
          />
        </Field>

        <Field id={dateId} label="Data" error={errors.date}>
          <Input
            id={dateId}
            type="date"
            value={draft.postedOn}
            aria-invalid={Boolean(errors.date)}
            aria-describedby={errors.date ? `${dateId}-error` : undefined}
            onChange={(event) => onField('postedOn', event.target.value)}
          />
        </Field>

        <Field id={descriptionId} label="Descrição" error={errors.description}>
          <Input
            id={descriptionId}
            type="text"
            value={draft.description}
            maxLength={500}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? `${descriptionId}-error` : undefined}
            onChange={(event) => onField('description', event.target.value)}
          />
        </Field>

        <Field id={categoryId} label="Categoria" className="sm:col-span-2">
          <Select
            id={categoryId}
            value={draft.categoryId}
            onChange={(event) => onField('categoryId', event.target.value)}
          >
            <option value="">Sem categoria</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isImportedAccount ? (
        <Alert variant="neutral">
          Esta conta é importada. O lançamento entra no histórico e nos relatórios, mas o saldo
          atual continua sendo o informado pela instituição; o saldo da instituição não é ajustado
          por lançamentos manuais.
        </Alert>
      ) : null}

      {draft.type === 'TRANSFER' ? (
        <>
          <Field
            id={transferId}
            label="Conta de destino"
            hint="A transferência não é receita nem despesa."
            error={errors.transferAccountId}
          >
            <Select
              id={transferId}
              value={draft.transferAccountId}
              aria-invalid={Boolean(errors.transferAccountId)}
              aria-describedby={errors.transferAccountId ? `${transferId}-error` : undefined}
              onChange={(event) => onField('transferAccountId', event.target.value)}
            >
              <option value="">Selecione</option>
              {transferCandidates.map((account) => (
                <option
                  key={account.id}
                  value={account.id}
                  disabled={mode === 'full' && account.status !== 'ACTIVE'}
                >
                  {accountLabel(account)}
                  {account.status !== 'ACTIVE' ? ' (inativa)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          {isImportedDestination ? (
            <Alert variant="neutral">
              A conta de destino é importada. O saldo exibido continua sendo o informado pelo banco.
            </Alert>
          ) : null}
        </>
      ) : null}
    </>
  )
}
