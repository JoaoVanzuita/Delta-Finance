package com.deltafinance.invoices.application;

import com.deltafinance.accounts.application.ManualInvoicePaymentDebitPort;
import com.deltafinance.invoices.domain.InvoicePayment;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecision;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionEntity;
import com.deltafinance.invoices.domain.InvoicePaymentPairDecisionRepository;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoicePaymentStatus;
import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchKind;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Implementação da porta de débitos manuais de fatura.
 *
 * <p>Lê os pagamentos, as decisões e as correspondências internas pelos repositórios de cada
 * módulo, em lote, sem SQL entre tabelas de outros domínios e sem N+1 por pagamento.
 */
@Component
public class ManualInvoicePaymentDebitAdapter implements ManualInvoicePaymentDebitPort {

  private static final String PAYMENT_TABLE = "invoice_payment";
  private static final String TRANSACTION_TABLE = "transaction";
  private static final Set<TransactionStatus> EFFECTIVE =
      Set.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED);

  private final InvoicePaymentRepository paymentRepository;
  private final InvoicePaymentPairDecisionRepository decisionRepository;
  private final InternalMatchRepository matchRepository;
  private final TransactionRepository transactionRepository;
  private final EncryptedValueReader encryptedValueReader;

  public ManualInvoicePaymentDebitAdapter(
      InvoicePaymentRepository paymentRepository,
      InvoicePaymentPairDecisionRepository decisionRepository,
      InternalMatchRepository matchRepository,
      TransactionRepository transactionRepository,
      EncryptedValueReader encryptedValueReader) {
    this.paymentRepository = paymentRepository;
    this.decisionRepository = decisionRepository;
    this.matchRepository = matchRepository;
    this.transactionRepository = transactionRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  @Override
  public List<BigDecimal> unrepresentedDebits(
      UUID userId, UUID accountId, LocalDate from, LocalDate to) {
    List<InvoicePayment> payments =
        paymentRepository
            .findByUserIdAndPaymentAccountIdAndStatusAndSourceTransactionIdIsNullOrderByPaidOnAscIdAsc(
                userId, accountId, InvoicePaymentStatus.CONFIRMED)
            .stream()
            .filter(payment -> from == null || !payment.getPaidOn().isBefore(from))
            .filter(payment -> to == null || !payment.getPaidOn().isAfter(to))
            .toList();
    if (payments.isEmpty()) {
      return List.of();
    }

    Map<UUID, UUID> importedByManual =
        importedByManual(userId, payments.stream().map(InvoicePayment::getId).toList());
    Map<UUID, InvoicePayment> importedById =
        byId(paymentRepository.findByUserIdAndIdIn(userId, importedByManual.values()));
    Map<UUID, UUID> sourceByManual = new HashMap<>();
    for (Map.Entry<UUID, UUID> entry : importedByManual.entrySet()) {
      InvoicePayment imported = importedById.get(entry.getValue());
      if (imported != null && imported.getSourceTransactionId() != null) {
        sourceByManual.put(entry.getKey(), imported.getSourceTransactionId());
      }
    }

    Map<UUID, List<OppositeLeg>> oppositeLegsBySource =
        oppositeLegs(userId, sourceByManual.values());
    Map<UUID, Transaction> transactionsById =
        byTransactionId(
            transactionRepository.findByUserIdAndIdIn(
                userId,
                oppositeLegsBySource.values().stream()
                    .flatMap(List::stream)
                    .map(OppositeLeg::transactionId)
                    .toList()));

    List<BigDecimal> debits = new ArrayList<>();
    for (InvoicePayment payment : payments) {
      BigDecimal amount =
          encryptedValueReader.readMoney(
              userId, PAYMENT_TABLE, "amount", payment.getId(), payment.getAmountEnc());
      boolean represented =
          isRepresented(
              userId,
              accountId,
              payment,
              amount,
              sourceByManual.get(payment.getId()),
              oppositeLegsBySource,
              transactionsById);
      if (!represented) {
        debits.add(amount);
      }
    }
    return debits;
  }

  private boolean isRepresented(
      UUID userId,
      UUID accountId,
      InvoicePayment payment,
      BigDecimal amount,
      UUID sourceTransactionId,
      Map<UUID, List<OppositeLeg>> oppositeLegsBySource,
      Map<UUID, Transaction> transactionsById) {
    if (sourceTransactionId == null || amount == null) {
      return false;
    }
    for (OppositeLeg leg : oppositeLegsBySource.getOrDefault(sourceTransactionId, List.of())) {
      Transaction opposite = transactionsById.get(leg.transactionId());
      if (opposite == null
          || !accountId.equals(opposite.getAccountId())
          || !EFFECTIVE.contains(opposite.getStatus())
          || !leg.kind().withinWindow(payment.getPaidOn(), opposite.getPostedOn())) {
        continue;
      }
      BigDecimal linked =
          encryptedValueReader.readMoney(
              userId,
              TRANSACTION_TABLE,
              "amount_effective",
              opposite.getId(),
              opposite.getAmountEffectiveEnc());
      if (linked != null && linked.abs().compareTo(amount.abs()) == 0) {
        return true;
      }
    }
    return false;
  }

  private Map<UUID, UUID> importedByManual(UUID userId, List<UUID> manualPaymentIds) {
    Map<UUID, UUID> importedByManual = new HashMap<>();
    for (InvoicePaymentPairDecisionEntity decision :
        decisionRepository.findByUserIdAndManualPaymentIdInAndDecisionAndInvalidatedAtIsNull(
            userId, manualPaymentIds, InvoicePaymentPairDecision.SAME_PAYMENT)) {
      importedByManual.putIfAbsent(decision.getManualPaymentId(), decision.getImportedPaymentId());
    }
    return importedByManual;
  }

  /** Para cada transação de origem, as pernas opostas das correspondências internas confirmadas. */
  private Map<UUID, List<OppositeLeg>> oppositeLegs(UUID userId, Collection<UUID> sourceIds) {
    if (sourceIds.isEmpty()) {
      return Map.of();
    }
    List<UUID> ids = new LinkedHashSet<>(sourceIds).stream().toList();
    Map<UUID, List<OppositeLeg>> result = new HashMap<>();
    for (InternalMatch match :
        matchRepository.findByUserIdAndStatusAndLegIn(userId, InternalMatchStatus.CONFIRMED, ids)) {
      if (ids.contains(match.getDebitTransactionId())) {
        result
            .computeIfAbsent(match.getDebitTransactionId(), ignored -> new ArrayList<>())
            .add(new OppositeLeg(match.getCreditTransactionId(), match.getKind()));
      }
      if (ids.contains(match.getCreditTransactionId())) {
        result
            .computeIfAbsent(match.getCreditTransactionId(), ignored -> new ArrayList<>())
            .add(new OppositeLeg(match.getDebitTransactionId(), match.getKind()));
      }
    }
    return result;
  }

  private Map<UUID, InvoicePayment> byId(List<InvoicePayment> payments) {
    Map<UUID, InvoicePayment> result = new HashMap<>();
    for (InvoicePayment payment : payments) {
      result.put(payment.getId(), payment);
    }
    return result;
  }

  private Map<UUID, Transaction> byTransactionId(List<Transaction> transactions) {
    Map<UUID, Transaction> result = new HashMap<>();
    for (Transaction transaction : transactions) {
      result.put(transaction.getId(), transaction);
    }
    return result;
  }

  private record OppositeLeg(UUID transactionId, InternalMatchKind kind) {}
}
