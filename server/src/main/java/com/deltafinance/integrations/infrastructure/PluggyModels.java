package com.deltafinance.integrations.infrastructure;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import tools.jackson.databind.JsonNode;

/** Modelos normalizados da API Pluggy, independentes do formato bruto. */
public final class PluggyModels {

  private PluggyModels() {}

  public record PluggyItem(
      String externalId,
      String status,
      Instant consentExpiresAt,
      Instant lastUpdatedAt,
      Instant nextAutoSyncAt,
      String institutionName,
      String errorCode,
      List<String> products,
      Instant resourcesCollectedAt,
      Boolean hasResourcesPendingAuthorization,
      boolean openFinance,
      boolean consentExpiresAtPresent,
      boolean nextAutoSyncAtPresent) {}

  public record PluggyItemResource(String resourceId, String type, String status) {}

  public record PluggyItemResourcePage(List<PluggyItemResource> items, boolean complete) {}

  public record PluggyAccount(
      String externalId,
      String type,
      String subtype,
      String name,
      String number,
      BigDecimal balance,
      String currency,
      JsonNode creditData,
      Boolean hasReservedBalance,
      List<PluggyReservedBalance> reservedBalances) {}

  /** Reserva dentro de uma conta bancária; o total já é a soma das faixas. */
  public record PluggyReservedBalance(
      String name, String identification, BigDecimal amount, String currency, String detailsJson) {}

  public record PluggyTransaction(
      String externalId,
      String accountExternalId,
      String description,
      BigDecimal amount,
      BigDecimal amountInAccountCurrency,
      LocalDate date,
      String status,
      String category,
      String type,
      String currency,
      String operationType,
      String providerId,
      String providerBillId,
      LocalDate providerBillClosingDate,
      JsonNode creditCardMetadata) {}

  public record PluggyAccountPage(List<PluggyAccount> items, boolean complete) {}

  public record PluggyTransactionPage(
      List<PluggyTransaction> items, String next, boolean complete) {}

  public record PluggyBill(
      String externalId,
      LocalDate closingDate,
      LocalDate dueDate,
      BigDecimal totalAmount,
      BigDecimal minimumPaymentAmount,
      String currency,
      List<PluggyBillPayment> payments,
      List<PluggyBillFinanceCharge> financeCharges) {}

  /**
   * Pagamento oficial de uma Bill.
   *
   * <p>Pela semântica do provedor, os pagamentos da Bill N+1 liquidam a fatura N. O serviço de
   * conciliação aplica essa regra ao comparar com a fatura local.
   */
  public record PluggyBillPayment(
      String externalId,
      LocalDate paymentDate,
      BigDecimal amount,
      String paymentMode,
      String valueType,
      String currency) {}

  /** Encargo financeiro da Bill, somado ao total da Bill anterior na verificação de quitação. */
  public record PluggyBillFinanceCharge(
      String externalId, String type, BigDecimal amount, String currency) {}

  public record PluggyInvestment(
      String externalId,
      String name,
      String code,
      String isin,
      String owner,
      String type,
      String subtype,
      String status,
      String currency,
      BigDecimal quantity,
      BigDecimal unitValue,
      BigDecimal amount,
      BigDecimal balance,
      BigDecimal amountOriginal,
      BigDecimal amountProfit,
      BigDecimal amountWithdrawal,
      BigDecimal taxes,
      BigDecimal taxes2,
      BigDecimal rate,
      String rateType,
      BigDecimal fixedAnnualRate,
      BigDecimal lastMonthRate,
      BigDecimal annualRate,
      BigDecimal lastTwelveMonthsRate,
      LocalDate referenceDate,
      LocalDate purchaseDate,
      LocalDate dueDate,
      LocalDate gracePeriodDate,
      Instant providerUpdatedAt,
      String institution,
      String issuer) {}

  public record PluggyInvestmentPage(List<PluggyInvestment> items, boolean complete) {}

  public record PluggyInvestmentTransaction(
      String externalId,
      String type,
      String movementType,
      LocalDate tradeDate,
      LocalDate transactionDate,
      BigDecimal quantity,
      BigDecimal unitValue,
      BigDecimal amount,
      BigDecimal netAmount,
      String description,
      String brokerageNumber,
      JsonNode expenses) {}

  public record PluggyInvestmentTransactionPage(
      List<PluggyInvestmentTransaction> items, boolean complete) {}

  static String text(JsonNode node, String field) {
    JsonNode value = node.path(field);
    return value.isMissingNode() || value.isNull() ? null : value.asString(null);
  }

  static BigDecimal decimal(JsonNode node, String field) {
    JsonNode value = node.path(field);
    if (value.isMissingNode() || value.isNull()) {
      return null;
    }
    if (value.isNumber()) {
      return value.decimalValue();
    }
    String text = value.asString(null);
    if (text == null || text.isBlank()) {
      return null;
    }
    try {
      return new BigDecimal(text.trim());
    } catch (NumberFormatException exception) {
      return null;
    }
  }

  static Instant instant(JsonNode node, String field) {
    String text = text(node, field);
    if (text == null || text.isBlank()) {
      return null;
    }
    try {
      return Instant.parse(text);
    } catch (RuntimeException exception) {
      try {
        return LocalDate.parse(text).atStartOfDay(ZoneId.of("America/Sao_Paulo")).toInstant();
      } catch (RuntimeException ignored) {
        return null;
      }
    }
  }

  static LocalDate date(JsonNode node, String field) {
    String text = text(node, field);
    if (text == null || text.isBlank()) {
      return null;
    }
    try {
      return LocalDate.parse(text);
    } catch (RuntimeException exception) {
      try {
        return Instant.parse(text).atZone(ZoneId.of("America/Sao_Paulo")).toLocalDate();
      } catch (RuntimeException ignored) {
        return null;
      }
    }
  }

  /**
   * Data civil de campos que a Pluggy envia à meia-noite UTC (ex.: faturas).
   *
   * <p>Converter o instante para o fuso local recuaria um dia; o prefixo ISO já representa a data
   * do calendário do provedor.
   */
  static LocalDate civilDate(JsonNode node, String field) {
    String text = text(node, field);
    if (text == null || text.isBlank()) {
      return null;
    }
    String datePart = text.length() >= 10 ? text.substring(0, 10) : text;
    try {
      return LocalDate.parse(datePart);
    } catch (RuntimeException exception) {
      return date(node, field);
    }
  }
}
