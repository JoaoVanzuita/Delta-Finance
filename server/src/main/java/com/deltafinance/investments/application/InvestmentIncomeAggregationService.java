package com.deltafinance.investments.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.investments.domain.ProviderInvestment;
import com.deltafinance.investments.domain.ProviderInvestmentRepository;
import com.deltafinance.investments.domain.ProviderInvestmentTransaction;
import com.deltafinance.investments.domain.ProviderInvestmentTransactionRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Monta, a cada leitura, o livro de proventos do titular a partir das origens armazenadas.
 *
 * <p>É uma projeção: nada é gravado e o provedor não é consultado.
 */
@Service
public class InvestmentIncomeAggregationService {

  private static final String INVESTMENT_TABLE = "provider_investment";
  private static final String TRANSACTION_TABLE = "provider_investment_transaction";
  private static final String INTEREST = "INTEREST";
  private static final LocalDate EARLIEST = LocalDate.of(1970, 1, 1);

  private final ProviderInvestmentRepository investmentRepository;
  private final ProviderInvestmentTransactionRepository transactionRepository;
  private final InvestmentIncomeService incomeService;
  private final EncryptedValueReader encryptedValueReader;
  private final AccountQueryService accountQueryService;
  private final CategoryService categoryService;
  private final TransactionQueryService transactionQueryService;
  private final Clock clock;

  public InvestmentIncomeAggregationService(
      ProviderInvestmentRepository investmentRepository,
      ProviderInvestmentTransactionRepository transactionRepository,
      InvestmentIncomeService incomeService,
      EncryptedValueReader encryptedValueReader,
      AccountQueryService accountQueryService,
      CategoryService categoryService,
      TransactionQueryService transactionQueryService,
      Clock clock) {
    this.investmentRepository = investmentRepository;
    this.transactionRepository = transactionRepository;
    this.incomeService = incomeService;
    this.encryptedValueReader = encryptedValueReader;
    this.accountQueryService = accountQueryService;
    this.categoryService = categoryService;
    this.transactionQueryService = transactionQueryService;
    this.clock = clock;
  }

  public ResolvedIncomeLedger ledger(UUID userId) {
    Map<UUID, Position> positions = positions(userId);
    List<BankIncomeMatcher.Reference> references = new ArrayList<>();
    List<InvestmentIncomeView.Item> provider = providerItems(userId, positions, references);
    List<InvestmentIncomeView.Item> manual = manualItems(userId, positions, references);
    List<InvestmentIncomeView.Item> bank = bankItems(userId, positions);
    // Sobre o histórico completo, para que a borda de um período não esconda o par.
    BankIncomeMatcher.Result matched =
        BankIncomeMatcher.match(
            references,
            bank.stream().map(InvestmentIncomeAggregationService::matchCandidate).toList());

    List<InvestmentIncomeView.Item> items = new ArrayList<>(provider);
    manual.forEach(item -> items.add(withPossibleDuplicate(item, matched)));
    bank.stream()
        .filter(item -> !matched.suppressed().contains(item.transactionId()))
        .forEach(items::add);
    return new ResolvedIncomeLedger(items);
  }

  private Map<UUID, Position> positions(UUID userId) {
    Map<UUID, Position> positions = new HashMap<>();
    for (ProviderInvestment investment :
        investmentRepository.findByUserIdOrderByStatusAscTypeAscIdAsc(userId)) {
      UUID id = investment.getId();
      positions.put(
          id,
          new Position(
              investment,
              decrypt(userId, INVESTMENT_TABLE, "name", id, investment.getNameEnc()),
              decrypt(userId, INVESTMENT_TABLE, "code", id, investment.getCodeEnc())));
    }
    return positions;
  }

  private List<InvestmentIncomeView.Item> providerItems(
      UUID userId, Map<UUID, Position> positions, List<BankIncomeMatcher.Reference> references) {
    List<InvestmentIncomeView.Item> items = new ArrayList<>();
    for (ProviderInvestmentTransaction transaction :
        transactionRepository.findByUserIdAndTypeAndRemovedAtIsNull(userId, INTEREST)) {
      UUID id = transaction.getId();
      BigDecimal amount =
          decimal(decrypt(userId, TRANSACTION_TABLE, "amount", id, transaction.getAmountEnc()));
      if (amount == null) {
        continue;
      }
      Position position = positions.get(transaction.getProviderInvestmentId());
      String description =
          decrypt(userId, TRANSACTION_TABLE, "description", id, transaction.getDescriptionEnc());
      references.add(
          new BankIncomeMatcher.Reference(
              id.toString(),
              transaction.getProviderInvestmentId(),
              date(transaction),
              amount,
              decimal(
                  decrypt(
                      userId, TRANSACTION_TABLE, "net_amount", id, transaction.getNetAmountEnc())),
              BankIncomeClassifier.mentionsJcp(description),
              false));
      items.add(
          new InvestmentIncomeView.Item(
              null,
              transaction.getProviderInvestmentId(),
              position == null ? null : position.name(),
              position == null ? null : position.code(),
              position == null ? null : position.investment().getType(),
              INTEREST,
              date(transaction),
              Money.plain(amount),
              description,
              "PROVIDER",
              false,
              null,
              null));
    }
    return items;
  }

  private List<InvestmentIncomeView.Item> manualItems(
      UUID userId, Map<UUID, Position> positions, List<BankIncomeMatcher.Reference> references) {
    List<InvestmentIncomeView.Item> items = new ArrayList<>();
    for (InvestmentIncomeEntryView entry : incomeService.list(userId, null, null)) {
      BigDecimal amount = decimal(entry.amount());
      if (amount == null) {
        continue;
      }
      Position target = positions.get(entry.targetId());
      references.add(
          new BankIncomeMatcher.Reference(
              entry.id().toString(),
              entry.targetId(),
              entry.incomeDate(),
              amount,
              null,
              "JCP".equals(entry.incomeType()),
              true));
      items.add(
          new InvestmentIncomeView.Item(
              entry.id(),
              entry.targetId(),
              entry.targetName(),
              entry.targetCode(),
              target == null ? null : target.investment().getType(),
              entry.incomeType(),
              entry.incomeDate(),
              Money.plain(amount),
              entry.description(),
              "MANUAL",
              true,
              null,
              null));
    }
    return items;
  }

  private static BankIncomeMatcher.Candidate matchCandidate(InvestmentIncomeView.Item item) {
    return new BankIncomeMatcher.Candidate(
        item.transactionId(),
        item.investmentId(),
        item.date(),
        new BigDecimal(item.amount()),
        "JCP".equals(item.incomeType()));
  }

  private static InvestmentIncomeView.Item withPossibleDuplicate(
      InvestmentIncomeView.Item item, BankIncomeMatcher.Result matched) {
    BankIncomeMatcher.Candidate credit = matched.possibleDuplicates().get(item.id().toString());
    if (credit == null) {
      return item;
    }
    return new InvestmentIncomeView.Item(
        item.id(),
        item.investmentId(),
        item.investmentName(),
        item.code(),
        item.type(),
        item.incomeType(),
        item.date(),
        item.amount(),
        item.description(),
        item.source(),
        item.editable(),
        null,
        new InvestmentIncomeView.PossibleDuplicate(
            credit.transactionId(), credit.date(), Money.plain(credit.amount())));
  }

  private List<InvestmentIncomeView.Item> bankItems(UUID userId, Map<UUID, Position> positions) {
    UUID categoryId = categoryService.predefinedCategoryId(userId, "rendimentos");
    if (categoryId == null) {
      return List.of();
    }
    LocalDate toExclusive = clock.today().plusDays(1);
    Map<UUID, UUID> connections = accountQueryService.connectionIdsByAccount(userId);
    List<BankIncomeClassifier.Position> candidates =
        positions.values().stream().map(InvestmentIncomeAggregationService::candidate).toList();
    List<InvestmentIncomeView.Item> items = new ArrayList<>();
    for (AccountView account : accountQueryService.list(userId)) {
      if (!BankIncomeEligibility.isEligibleAccount(account)) {
        continue;
      }
      for (TransactionView transaction :
          transactionQueryService.listForReporting(
              userId,
              EARLIEST,
              toExclusive,
              account.id(),
              categoryId,
              TransactionType.CREDIT,
              null,
              List.of(TransactionStatus.POSTED, TransactionStatus.RECONCILED),
              null)) {
        if (BankIncomeEligibility.isEligible(account, transaction, categoryId)) {
          items.add(bankItem(transaction, connections.get(account.id()), candidates, positions));
        }
      }
    }
    return items;
  }

  private static InvestmentIncomeView.Item bankItem(
      TransactionView transaction,
      UUID connectionId,
      List<BankIncomeClassifier.Position> candidates,
      Map<UUID, Position> positions) {
    String code = BankIncomeClassifier.code(transaction.description());
    BankIncomeClassifier.Position chosen =
        BankIncomeClassifier.choose(code, connectionId, candidates);
    Position position = chosen == null ? null : positions.get(chosen.id());
    return new InvestmentIncomeView.Item(
        null,
        chosen == null ? null : chosen.id(),
        position == null ? null : position.name(),
        position == null ? code : position.code(),
        position == null ? null : position.investment().getType(),
        BankIncomeClassifier.incomeType(transaction.description(), code),
        transaction.postedOn(),
        Money.plain(new BigDecimal(transaction.amount())),
        transaction.description(),
        "BANK",
        false,
        transaction.id(),
        null);
  }

  private static BankIncomeClassifier.Position candidate(Position position) {
    ProviderInvestment investment = position.investment();
    return new BankIncomeClassifier.Position(
        investment.getId(),
        investment.getConnectionId(),
        investment.getUnavailableAt() == null && !"CLOSED".equals(investment.getStatus()),
        position.code());
  }

  private static LocalDate date(ProviderInvestmentTransaction transaction) {
    return transaction.getTransactionDate() == null
        ? transaction.getTradeDate()
        : transaction.getTransactionDate();
  }

  private String decrypt(
      UUID userId, String table, String column, UUID recordId, byte[] ciphertext) {
    return encryptedValueReader.tryRead(userId, table, column, recordId, ciphertext).orElse(null);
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

  private record Position(ProviderInvestment investment, String name, String code) {}
}
