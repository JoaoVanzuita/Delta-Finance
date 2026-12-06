/** Rótulos de domínio compartilhados entre telas do mesmo recurso. */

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
}

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberta',
  CLOSED: 'Fechada',
  PARTIALLY_PAID: 'Parcialmente paga',
  PAID: 'Paga',
  OVERDUE: 'Vencida',
}
