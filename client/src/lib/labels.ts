/** Rótulos de domínio compartilhados entre telas do mesmo recurso. */

/** Vocabulário voltado ao titular definido pela F11. */
export const USER_TERMS = {
  reconciliation: 'Confirmar transferências',
  recurring: 'Contas fixas',
  bill: 'Fatura do banco',
  coverage: 'Dados compartilhados',
  investmentAccount: 'Conta da corretora',
  reservedBalanceTreatment: 'Opções avançadas da conta',
} as const

export const RECONCILIATION_LABEL = USER_TERMS.reconciliation
export const RECURRING_LABEL = USER_TERMS.recurring
export const BANK_BILL_LABEL = USER_TERMS.bill
export const SHARED_DATA_LABEL = USER_TERMS.coverage
export const INVESTMENT_ACCOUNT_LABEL = USER_TERMS.investmentAccount
export const RESERVED_BALANCE_TREATMENT_LABEL = USER_TERMS.reservedBalanceTreatment

/**
 * Detalhe recolhido do lançamento (F21).
 *
 * A primeira camada do detalhe mostra categoria, conta, data, valor e notas. Proveniência da
 * categoria, regra aplicada, identificador externo e histórico de correções ficam neste bloco,
 * que existe para auditoria e suporte — não é vocabulário da rotina do titular.
 */
export const TECHNICAL_DETAILS_LABEL = 'Detalhes técnicos'
export const CATEGORY_PROVENANCE_LABEL = 'Proveniência da categoria'

/** Grupo de lançamentos sem categoria na taxonomia pública. */
export const UNCATEGORIZED_CATEGORY_ID = '00000000-0000-0000-0000-000000000000'

/** Grupo público da fatura oficial sem compras locais (ADR-0016). */
export const CARD_UNDETAILED_CATEGORY_ID = '00000000-0000-0000-0000-00000000ca7d'
export const CARD_UNDETAILED_CATEGORY_NAME = 'Cartão sem detalhamento'

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  BANK: 'Conta bancária',
  CREDIT: 'Cartão de crédito',
  CASH: 'Dinheiro',
  WALLET: 'Carteira digital',
  UNKNOWN: 'Tipo não informado',
}

export const ACCOUNT_SUBTYPE_LABELS: Record<string, string> = {
  CHECKING_ACCOUNT: 'Conta corrente',
  SAVINGS_ACCOUNT: 'Poupança',
  PAYMENT_ACCOUNT: 'Conta de pagamento',
  CREDIT_CARD: 'Cartão de crédito',
  OTHER: 'Outro',
}

export const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativa',
  INACTIVE: 'Inativa',
  UNAVAILABLE: 'Indisponível',
  CLOSED: 'Encerrada',
}

/** Cartões usam o masculino na interface. */
export const CARD_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  UNAVAILABLE: 'Indisponível',
  CLOSED: 'Encerrado',
}

export const TRANSACTION_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  POSTED: 'Efetivada',
  SOURCE_REMOVED: 'Removida na origem',
  RECONCILED: 'Reconciliada',
}

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  DEBIT: 'Despesa',
  CREDIT: 'Receita',
  TRANSFER: 'Transferência',
  REFUND: 'Reembolso',
  CHARGEBACK: 'Chargeback',
  ADJUSTMENT: 'Ajuste',
}

export const TRANSACTION_ORIGIN_LABELS: Record<string, string> = {
  IMPORTED: 'Importada',
  MANUAL: 'Manual',
}

export const CATEGORY_SOURCE_LABELS: Record<string, string> = {
  PROVIDER: 'Instituição',
  DEFAULT_TAXONOMY: 'Categorias padrão',
  USER_RULE: 'Regra local',
  USER_OVERRIDE: 'Correção manual',
}

export const CATEGORY_RULE_MATCHER_LABELS: Record<string, string> = {
  MERCHANT: 'Estabelecimento',
  TOKEN: 'Palavra exata',
  PHRASE: 'Frase contígua',
}

export const CATEGORY_CORRECTION_ORIGIN_LABELS: Record<string, string> = {
  USER_OVERRIDE: 'Correção manual',
  USER_RULE: 'Regra local',
  BATCH: 'Lote confirmado',
  BATCH_UNDO: 'Desfazer lote',
  RULE_REVERT: 'Reversão de regra',
  SYSTEM_BACKFILL: 'Ajuste automático do sistema',
}

export const CATEGORY_BATCH_PROTECTION_LABELS: Record<string, string> = {
  USER_OVERRIDE: 'Correção manual protegida',
  RULE_CONFLICT: 'Outra regra vence',
  RULE_ALREADY_APPLIED: 'Regra já aplicada',
  CATEGORY_NATURE_CONFLICT: 'Categoria incompatível com a natureza',
  CATEGORY_INACTIVE: 'Categoria inativa',
  BATCH_ITEM_FAILED: 'Falha ao aplicar',
  CATEGORY_CHANGED: 'Categoria alterada depois do lote',
  TRANSACTION_CHANGED: 'Transação alterada depois do lote',
  ALREADY_IN_STATE: 'Já nesse estado',
  ANALYSIS_CHANGED: 'Participação nas análises alterada depois do lote',
}

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberta',
  CLOSED: 'Fechada',
  PARTIALLY_PAID: 'Parcialmente paga',
  PAID: 'Paga',
  OVERDUE: 'Vencida',
}
