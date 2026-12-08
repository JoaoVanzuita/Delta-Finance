package com.deltafinance.investments.application;

import com.deltafinance.investments.domain.ProviderInvestment;
import com.deltafinance.investments.domain.ProviderInvestmentRepository;
import com.deltafinance.investments.domain.ProviderInvestmentTransaction;
import com.deltafinance.investments.domain.ProviderInvestmentTransactionRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Leitura datada e comum dos movimentos de principal (compra, venda e amortização).
 *
 * <p>Compartilhada por Aportes e Rendimento. Preserva a data efetiva, a moeda da posição, o valor
 * líquido (com fallback para o bruto) e o sinal econômico: compra positiva, venda e amortização
 * negativas. Um movimento sem data ou valor não é descartado em silêncio: a leitura devolve {@code
 * complete=false} para que a cobertura seja sinalizada.
 */
@Service
public class InvestmentFlowService {

  private static final String TRANSACTION_TABLE = "provider_investment_transaction";

  private final ProviderInvestmentRepository investmentRepository;
  private final ProviderInvestmentTransactionRepository transactionRepository;
  private final EncryptedValueReader encryptedValueReader;

  public InvestmentFlowService(
      ProviderInvestmentRepository investmentRepository,
      ProviderInvestmentTransactionRepository transactionRepository,
      EncryptedValueReader encryptedValueReader) {
    this.investmentRepository = investmentRepository;
    this.transactionRepository = transactionRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  /** Fluxos com data em {@code (fromExclusive, toInclusive]} e posição conhecida. */
  public FlowSet assetFlows(UUID userId, LocalDate fromExclusive, LocalDate toInclusive) {
    Map<UUID, ProviderInvestment> investments = new HashMap<>();
    for (ProviderInvestment investment :
        investmentRepository.findByUserIdOrderByStatusAscTypeAscIdAsc(userId)) {
      investments.put(investment.getId(), investment);
    }
    List<Flow> flows = new ArrayList<>();
    boolean complete = true;
    for (ProviderInvestmentTransaction transaction :
        transactionRepository.findByUserIdAndRemovedAtIsNull(userId)) {
      ProviderInvestment investment = investments.get(transaction.getProviderInvestmentId());
      if (investment == null) {
        continue;
      }
      String type = transaction.getType();
      if (!"BUY".equals(type) && !"SELL".equals(type) && !"AMORTIZATION".equals(type)) {
        continue;
      }
      LocalDate date =
          transaction.getTransactionDate() == null
              ? transaction.getTradeDate()
              : transaction.getTransactionDate();
      if (date == null) {
        complete = false;
        continue;
      }
      if (!date.isAfter(fromExclusive) || date.isAfter(toInclusive)) {
        continue;
      }
      BigDecimal amount =
          decimal(decrypt(transaction, "net_amount", transaction.getNetAmountEnc()));
      if (amount == null) {
        amount = decimal(decrypt(transaction, "amount", transaction.getAmountEnc()));
      }
      if (amount == null) {
        complete = false;
        continue;
      }
      BigDecimal signed = "BUY".equals(type) ? amount : amount.negate();
      flows.add(
          new Flow(
              investment.getId(),
              investment.getConnectionId(),
              date,
              type,
              signed,
              investment.getCurrency(),
              decrypt(transaction, "description", transaction.getDescriptionEnc())));
    }
    flows.sort(
        (left, right) -> {
          int byDate = left.date().compareTo(right.date());
          return byDate != 0 ? byDate : left.investmentId().compareTo(right.investmentId());
        });
    return new FlowSet(flows, complete);
  }

  private String decrypt(ProviderInvestmentTransaction transaction, String column, byte[] payload) {
    return encryptedValueReader
        .tryRead(transaction.getUserId(), TRANSACTION_TABLE, column, transaction.getId(), payload)
        .orElse(null);
  }

  private static BigDecimal decimal(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return new BigDecimal(value);
    } catch (NumberFormatException exception) {
      return null;
    }
  }

  /** Fluxo assinado de principal, com a moeda da posição de origem. */
  public record Flow(
      UUID investmentId,
      UUID connectionId,
      LocalDate date,
      String type,
      BigDecimal signedAmount,
      String currency,
      String description) {}

  /** Fluxos do intervalo e evidência de que alguma fonte estava incompleta. */
  public record FlowSet(List<Flow> flows, boolean complete) {

    public FlowSet {
      flows = List.copyOf(flows);
    }
  }
}
