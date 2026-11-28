package com.deltafinance.accounts.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Porta de leitura dos débitos de pagamentos manuais de fatura ainda não representados por uma
 * transação na conta.
 *
 * <p>O pagamento manual e a decisão sobre o par manual/importado pertencem ao módulo de faturas; a
 * correspondência interna confirmada pertence ao módulo de reconciliação. O adaptador vive em
 * faturas para preservar a direção {@code faturas → contas} e evitar que contas consulte tabelas de
 * outros módulos por SQL.
 */
public interface ManualInvoicePaymentDebitPort {

  /**
   * Valores de pagamentos manuais confirmados que ainda precisam reduzir o caixa da conta.
   *
   * <p>Um pagamento só é omitido quando o vínculo é comprovado: decisão {@code SAME_PAYMENT} ativa
   * com o registro importado e transação de origem desse registro em correspondência interna
   * confirmada com uma transação da mesma conta, mesma data e mesmo valor absoluto. Sem essa prova,
   * o pagamento continua contando.
   */
  List<BigDecimal> unrepresentedDebits(UUID userId, UUID accountId, LocalDate from, LocalDate to);
}
