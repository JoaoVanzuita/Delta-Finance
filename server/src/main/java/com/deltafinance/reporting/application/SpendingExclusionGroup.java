package com.deltafinance.reporting.application;

/**
 * Agrupamento público dos motivos de exclusão (F27): a interface mostra um único ícone por grupo e
 * deixa o motivo exato para o detalhe.
 *
 * <ul>
 *   <li>{@code NOT_SPENDING}: o lançamento não é gasto (transferência própria, pagamento de fatura,
 *       movimento de investimento, ignorado pelo titular, removido na origem, estorno sem vínculo,
 *       sem efeito e entradas);
 *   <li>{@code PENDING}: aguarda efetivação (pendentes de conta que não é cartão; as compras
 *       pendentes de cartão contam desde a R3);
 *   <li>{@code OTHER_CURRENCY}: moeda diferente de BRL, fora do consolidado.
 * </ul>
 */
public enum SpendingExclusionGroup {
  NOT_SPENDING,
  PENDING,
  OTHER_CURRENCY;

  public static SpendingExclusionGroup of(String reasonCode) {
    if (reasonCode == null) {
      return NOT_SPENDING;
    }
    return switch (reasonCode) {
      case "PENDING_PURCHASE" -> PENDING;
      case "FOREIGN_CURRENCY" -> OTHER_CURRENCY;
      default -> NOT_SPENDING;
    };
  }
}
