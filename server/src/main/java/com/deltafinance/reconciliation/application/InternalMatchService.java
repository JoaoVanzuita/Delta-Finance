package com.deltafinance.reconciliation.application;

import com.deltafinance.accounts.domain.AccountType;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.reconciliation.domain.InternalMatch;
import com.deltafinance.reconciliation.domain.InternalMatchKind;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.ReconciliationState;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sugestões determinísticas de movimentos internos.
 *
 * <p>Critérios (FR-055): contas diferentes, sinais opostos, tolerância {@code max(R$ 0,01, 0,5% do
 * maior valor)}, janela de ±3 dias para transferência e ±7 dias para pagamento de cartão, score
 * 50/30/20 e limiar 80. Empates usam menor diferença de data, depois de valor e, por fim, o
 * identificador local. Nenhuma sugestão é confirmada automaticamente.
 */
@Service
public class InternalMatchService {

  /** Versão explícita dos critérios usados nas sugestões. */
  public static final String CRITERIA_VERSION = "v2";

  private static final int TRANSFER_WINDOW_DAYS = 3;
  private static final int CARD_PAYMENT_WINDOW_DAYS = 7;
  private static final BigDecimal MIN_TOLERANCE = new BigDecimal("0.01");
  private static final BigDecimal TOLERANCE_RATE = new BigDecimal("0.005");
  private static final BigDecimal THRESHOLD = new BigDecimal("80");
  private static final int LOOKBACK_DAYS = 366;

  /** Palavras genéricas que não ajudam a distinguir contrapartes. */
  private static final Set<String> STOPWORDS =
      Set.of(
          "pix",
          "ted",
          "doc",
          "transferencia",
          "transfer",
          "recebido",
          "recebida",
          "enviado",
          "enviada",
          "pagamento",
          "conta",
          "para",
          "com",
          "dos",
          "das",
          "que",
          "por",
          "uma",
          "banco",
          "agencia",
          "credito",
          "debito",
          "fatura",
          "cartao");

  private final TransactionRepository transactionRepository;
  private final FinancialAccountRepository accountRepository;
  private final InternalMatchRepository matchRepository;
  private final CategoryRepository categoryRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final Clock clock;

  public InternalMatchService(
      TransactionRepository transactionRepository,
      FinancialAccountRepository accountRepository,
      InternalMatchRepository matchRepository,
      CategoryRepository categoryRepository,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      Clock clock) {
    this.transactionRepository = transactionRepository;
    this.accountRepository = accountRepository;
    this.matchRepository = matchRepository;
    this.categoryRepository = categoryRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.clock = clock;
  }

  public CursorPage<InternalMatchView> list(
      UUID userId, String statusValue, int limit, String cursor) {
    InternalMatchStatus status = parseStatus(statusValue);
    if (status == InternalMatchStatus.PENDING) {
      suggest(userId);
    }
    List<InternalMatch> all =
        matchRepository.findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(userId, status);
    int pageSize = Math.min(100, Math.max(1, limit));
    int start = indexAfterCursor(all, cursor);
    int end = Math.min(all.size(), start + pageSize);
    boolean hasMore = end < all.size();
    List<InternalMatchView> items = views(userId, all.subList(start, end));
    String nextCursor = hasMore && !items.isEmpty() ? encode(all.get(end - 1)) : null;
    return hasMore ? CursorPage.of(items, nextCursor) : CursorPage.last(items);
  }

  /**
   * Monta as visões com as duas pernas decifradas.
   *
   * <p>Transações e contas são carregadas em lote, sem N+1, e por identificador — a sugestão não
   * depende da lista das 100 transações mais recentes. Perna ausente permanece {@code null}.
   */
  public List<InternalMatchView> views(UUID userId, List<InternalMatch> matches) {
    if (matches.isEmpty()) {
      return List.of();
    }
    Set<UUID> transactionIds = new HashSet<>();
    for (InternalMatch match : matches) {
      transactionIds.add(match.getDebitTransactionId());
      transactionIds.add(match.getCreditTransactionId());
    }
    Map<UUID, Transaction> transactions = new HashMap<>();
    for (Transaction transaction :
        transactionRepository.findByUserIdAndIdIn(userId, transactionIds)) {
      transactions.put(transaction.getId(), transaction);
    }
    Map<UUID, String> accountNames = accountNames(userId);
    List<InternalMatchView> views = new ArrayList<>(matches.size());
    for (InternalMatch match : matches) {
      InternalMatchLeg debit = leg(transactions.get(match.getDebitTransactionId()), accountNames);
      InternalMatchLeg credit = leg(transactions.get(match.getCreditTransactionId()), accountNames);
      views.add(
          InternalMatchView.from(
              match,
              debit,
              credit,
              differenceAmount(debit, credit),
              differenceDays(debit, credit)));
    }
    return views;
  }

  private Map<UUID, String> accountNames(UUID userId) {
    Map<UUID, String> names = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      names.put(account.getId(), accountName(account));
    }
    return names;
  }

  private String accountName(FinancialAccount account) {
    String custom =
        encryptedValueReader
            .tryRead(
                account.getUserId(),
                "financial_account",
                "display_name",
                account.getId(),
                account.getDisplayNameEnc())
            .orElse(null);
    if (custom != null && !custom.isBlank()) {
      return custom;
    }
    String alias =
        encryptedValueReader
            .tryRead(
                account.getUserId(),
                "financial_account",
                "alias",
                account.getId(),
                account.getAliasEnc())
            .orElse(null);
    if (alias != null && !alias.isBlank()) {
      return alias;
    }
    String institution =
        encryptedValueReader
            .tryRead(
                account.getUserId(),
                "financial_account",
                "institution_name",
                account.getId(),
                account.getInstitutionNameEnc())
            .orElse(null);
    return institution != null && !institution.isBlank() ? institution : "Conta";
  }

  private InternalMatchLeg leg(Transaction transaction, Map<UUID, String> accountNames) {
    if (transaction == null) {
      return null;
    }
    UUID userId = transaction.getUserId();
    UUID transactionId = transaction.getId();
    String description =
        encryptedValueReader
            .tryRead(
                userId,
                "transaction",
                "description_effective",
                transactionId,
                transaction.getDescriptionEffectiveEnc())
            .orElse("");
    String amount =
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                transactionId,
                transaction.getAmountEffectiveEnc())
            .map(Money::plain)
            .orElse(null);
    return new InternalMatchLeg(
        transactionId,
        description,
        transaction.getAccountId(),
        accountNames.getOrDefault(transaction.getAccountId(), "Conta"),
        transaction.getPostedOn(),
        amount,
        transaction.getCurrency(),
        transaction.getStatus().name());
  }

  private static String differenceAmount(InternalMatchLeg debit, InternalMatchLeg credit) {
    if (debit == null
        || credit == null
        || debit.currency() == null
        || credit.currency() == null
        || !debit.currency().equalsIgnoreCase(credit.currency())
        || debit.amount() == null
        || credit.amount() == null) {
      return null;
    }
    BigDecimal debitAbs = new BigDecimal(debit.amount()).abs();
    BigDecimal creditAbs = new BigDecimal(credit.amount()).abs();
    return Money.plain(debitAbs.subtract(creditAbs).abs());
  }

  private static Integer differenceDays(InternalMatchLeg debit, InternalMatchLeg credit) {
    if (debit == null || credit == null || debit.postedOn() == null || credit.postedOn() == null) {
      return null;
    }
    long days = Math.abs(ChronoUnit.DAYS.between(debit.postedOn(), credit.postedOn()));
    return Math.toIntExact(days);
  }

  /**
   * Revalida um par antes da confirmação usando os mesmos critérios da sugestão.
   *
   * <p>A sugestão pode ter sido criada antes de uma sincronização ou correção; confirmar um par
   * obsoleto transformaria um movimento incompatível em interno. A decisão só é aceita quando
   * contas, sinais, moeda, janela e tolerância continuam válidos.
   */
  public boolean isCompatible(UUID userId, Transaction debit, Transaction credit) {
    if (debit == null
        || credit == null
        || debit.getStatus() == TransactionStatus.PENDING
        || credit.getStatus() == TransactionStatus.PENDING
        || debit.getStatus() == TransactionStatus.SOURCE_REMOVED
        || credit.getStatus() == TransactionStatus.SOURCE_REMOVED) {
      return false;
    }
    FinancialAccount debitAccount =
        accountRepository.findByIdAndUserId(debit.getAccountId(), userId).orElse(null);
    FinancialAccount creditAccount =
        accountRepository.findByIdAndUserId(credit.getAccountId(), userId).orElse(null);
    BigDecimal debitAmount =
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                debit.getId(),
                debit.getAmountEffectiveEnc())
            .orElse(null);
    BigDecimal creditAmount =
        encryptedValueReader
            .tryReadMoney(
                userId,
                "transaction",
                "amount_effective",
                credit.getId(),
                credit.getAmountEffectiveEnc())
            .orElse(null);
    return evaluatePair(debit, credit, debitAccount, creditAccount, debitAmount, creditAmount)
        != null;
  }

  /** Quantidade de movimentos internos aguardando decisão do usuário. */
  public long countPending(UUID userId) {
    return matchRepository.countByUserIdAndStatus(userId, InternalMatchStatus.PENDING);
  }

  /** Gera sugestões PENDING ainda inexistentes, de forma idempotente. */
  @Transactional
  public int suggest(UUID userId) {
    LocalDate limit = clock.today().minusDays(LOOKBACK_DAYS);
    List<Transaction> transactions =
        transactionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .filter(
                transaction ->
                    transaction.getPostedOn() != null
                        && !transaction.getPostedOn().isBefore(limit)
                        && (transaction.getStatus() == TransactionStatus.POSTED
                            || transaction.getStatus() == TransactionStatus.RECONCILED))
            .toList();
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    // Um ajuste de sinal/valor na importação pode invalidar uma correspondência confirmada
    // (por exemplo, pagamento de cartão que passou a ter o mesmo sinal dos demais débitos).
    // Reabre esses pares antes de calcular candidatos para que a decisão seja refeita.
    reopenInvalidConfirmedMatches(userId, accounts);
    if (transactions.size() < 2) {
      return 0;
    }
    Set<UUID> transferCategoryIds = transferCategoryIds(userId);
    Map<UUID, BigDecimal> amounts = new HashMap<>();
    Map<UUID, Set<String>> descriptionTokens = new HashMap<>();
    for (Transaction transaction : transactions) {
      amounts.put(transaction.getId(), effectiveAmount(transaction));
      descriptionTokens.put(transaction.getId(), nameTokens(transaction));
    }

    List<InternalMatch> existing = matchRepository.findByUserIdOrderByCreatedAtDesc(userId);
    Set<String> knownPairs = new HashSet<>();
    Set<UUID> usedTransactions = new HashSet<>();
    for (InternalMatch match : existing) {
      knownPairs.add(pairKey(match.getDebitTransactionId(), match.getCreditTransactionId()));
      if (match.getStatus() != InternalMatchStatus.REJECTED) {
        usedTransactions.add(match.getDebitTransactionId());
        usedTransactions.add(match.getCreditTransactionId());
      }
    }

    List<Candidate> candidates = new ArrayList<>();
    for (Transaction debit : transactions) {
      BigDecimal debitAmount = amounts.get(debit.getId());
      if (debitAmount.signum() >= 0) {
        continue;
      }
      for (Transaction credit : transactions) {
        if (debit.getId().equals(credit.getId())
            || usedTransactions.contains(debit.getId())
            || usedTransactions.contains(credit.getId())
            || (isTransferCategory(debit, transferCategoryIds)
                && isTransferCategory(credit, transferCategoryIds))
            || debit.getAccountId().equals(credit.getAccountId())
            || knownPairs.contains(pairKey(debit.getId(), credit.getId()))) {
          continue;
        }
        BigDecimal creditAmount = amounts.get(credit.getId());
        if (creditAmount.signum() <= 0) {
          continue;
        }
        FinancialAccount debitAccount = accounts.get(debit.getAccountId());
        FinancialAccount creditAccount = accounts.get(credit.getAccountId());
        PairEvaluation evaluation =
            evaluatePair(debit, credit, debitAccount, creditAccount, debitAmount, creditAmount);
        if (evaluation == null) {
          continue;
        }
        int nameScore =
            nameOverlap(
                descriptionTokens.get(debit.getId()), descriptionTokens.get(credit.getId()));
        BigDecimal score =
            score(
                evaluation.valueDiff(),
                evaluation.tolerance(),
                evaluation.dayDiff(),
                evaluation.window());
        if (score.compareTo(THRESHOLD) < 0) {
          continue;
        }
        candidates.add(
            new Candidate(
                evaluation.kind(),
                debit,
                credit,
                score,
                nameScore,
                evaluation.dayDiff(),
                evaluation.valueDiff(),
                evaluation.window()));
      }
    }

    candidates.sort(
        Comparator.comparing(Candidate::score)
            .reversed()
            .thenComparing(Comparator.comparingInt(Candidate::nameScore).reversed())
            .thenComparingLong(Candidate::dayDiff)
            .thenComparing(Candidate::valueDiff)
            .thenComparing(candidate -> candidate.debit().getId())
            .thenComparing(candidate -> candidate.credit().getId()));

    int created = 0;
    Set<UUID> chosen = new HashSet<>();
    for (Candidate candidate : candidates) {
      if (chosen.contains(candidate.debit().getId())
          || chosen.contains(candidate.credit().getId())) {
        continue;
      }
      chosen.add(candidate.debit().getId());
      chosen.add(candidate.credit().getId());
      matchRepository.save(
          new InternalMatch(
              userId,
              candidate.kind(),
              candidate.debit().getId(),
              candidate.credit().getId(),
              candidate.score(),
              CRITERIA_VERSION,
              reason(candidate)));
      created++;
    }
    return created;
  }

  private BigDecimal effectiveAmount(Transaction transaction) {
    return encryptedValueReader.readMoney(
        transaction.getUserId(),
        "transaction",
        "amount_effective",
        transaction.getId(),
        transaction.getAmountEffectiveEnc());
  }

  /** Tokens do nome/descrição usados apenas como desempate, nunca como critério isolado. */
  private Set<String> nameTokens(Transaction transaction) {
    String description =
        encryptedValueReader
            .tryRead(
                transaction.getUserId(),
                "transaction",
                "description_effective",
                transaction.getId(),
                transaction.getDescriptionEffectiveEnc())
            .orElse(null);
    if (description == null) {
      return Set.of();
    }
    Set<String> tokens = new HashSet<>();
    for (String token :
        java.text.Normalizer.normalize(description, java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .toLowerCase(java.util.Locale.ROOT)
            .split("[^a-z0-9]+")) {
      if (token.length() >= 3 && !STOPWORDS.contains(token)) {
        tokens.add(token);
      }
    }
    return tokens;
  }

  private static int nameOverlap(Set<String> debitTokens, Set<String> creditTokens) {
    if (debitTokens == null || creditTokens == null || debitTokens.isEmpty()) {
      return 0;
    }
    int overlap = 0;
    for (String token : debitTokens) {
      if (creditTokens.contains(token)) {
        overlap++;
      }
    }
    return overlap;
  }

  private Set<UUID> transferCategoryIds(UUID userId) {
    Set<UUID> ids = new HashSet<>();
    for (Category category : categoryRepository.findByUserIdOrderByNameEncAsc(userId)) {
      if (category.getKind() == CategoryKind.TRANSFER) {
        ids.add(category.getId());
      }
    }
    return ids;
  }

  private static boolean isTransferCategory(
      Transaction transaction, Set<UUID> transferCategoryIds) {
    return transaction.getCategoryId() != null
        && transferCategoryIds.contains(transaction.getCategoryId());
  }

  private static InternalMatchKind kindOf(
      FinancialAccount debitAccount, FinancialAccount creditAccount) {
    boolean debitIsCreditCard = debitAccount.getType() == AccountType.CREDIT;
    boolean creditIsCreditCard = creditAccount.getType() == AccountType.CREDIT;
    if (debitIsCreditCard) {
      // Débito no cartão é compra/encargo; não é pagamento de fatura nem transferência padrão.
      return null;
    }
    return creditIsCreditCard ? InternalMatchKind.CARD_PAYMENT : InternalMatchKind.TRANSFER;
  }

  /**
   * Aplica os mesmos critérios na sugestão e na revalidação de pares confirmados.
   *
   * <p>Retorna {@code null} quando o par deixa de atender a algum critério: contas distintas, mesma
   * moeda, sinais opostos, tipo compatível, janela e tolerância de valor.
   */
  private PairEvaluation evaluatePair(
      Transaction debit,
      Transaction credit,
      FinancialAccount debitAccount,
      FinancialAccount creditAccount,
      BigDecimal debitAmount,
      BigDecimal creditAmount) {
    if (debitAccount == null
        || creditAccount == null
        || debit.getAccountId().equals(credit.getAccountId())
        || !sameCurrency(debitAccount, creditAccount)
        || !sameCurrency(debit.getCurrency(), credit.getCurrency())
        || debitAmount == null
        || creditAmount == null) {
      return null;
    }
    InternalMatchKind kind = kindOf(debitAccount, creditAccount);
    if (kind == null || debitAmount.signum() >= 0 || creditAmount.signum() <= 0) {
      return null;
    }
    int window =
        kind == InternalMatchKind.CARD_PAYMENT ? CARD_PAYMENT_WINDOW_DAYS : TRANSFER_WINDOW_DAYS;
    long dayDiff =
        Math.abs(
            Duration.between(
                    debit.getPostedOn().atStartOfDay(), credit.getPostedOn().atStartOfDay())
                .toDays());
    if (dayDiff > window) {
      return null;
    }
    BigDecimal debitAbs = debitAmount.abs();
    BigDecimal maxAbs = debitAbs.max(creditAmount);
    BigDecimal tolerance = maxAbs.multiply(TOLERANCE_RATE).max(MIN_TOLERANCE);
    BigDecimal valueDiff = debitAbs.subtract(creditAmount).abs();
    if (valueDiff.compareTo(tolerance) > 0) {
      return null;
    }
    return new PairEvaluation(kind, dayDiff, valueDiff, tolerance, window);
  }

  private static boolean sameCurrency(FinancialAccount debit, FinancialAccount credit) {
    return sameCurrency(debit.getCurrency(), credit.getCurrency());
  }

  private static boolean sameCurrency(String debitCurrency, String creditCurrency) {
    return debitCurrency == null
        || creditCurrency == null
        || debitCurrency.equalsIgnoreCase(creditCurrency);
  }

  /**
   * Código sanitizado do motivo pelo qual um par confirmado deixou de atender aos critérios.
   *
   * <p>Nunca inclui descrição, valor ou qualquer dado financeiro; é usado apenas na auditoria.
   */
  private static String revalidationFailureCode(
      Transaction debit,
      Transaction credit,
      FinancialAccount debitAccount,
      FinancialAccount creditAccount,
      BigDecimal debitAmount,
      BigDecimal creditAmount) {
    if (debitAccount == null || creditAccount == null) {
      return "ACCOUNT_UNAVAILABLE";
    }
    if (debit.getAccountId().equals(credit.getAccountId())) {
      return "SAME_ACCOUNT";
    }
    if (!sameCurrency(debitAccount, creditAccount)
        || !sameCurrency(debit.getCurrency(), credit.getCurrency())) {
      return "CURRENCY_MISMATCH";
    }
    InternalMatchKind kind = kindOf(debitAccount, creditAccount);
    if (kind == null) {
      return "KIND_INCOMPATIBLE";
    }
    if (debitAmount == null || creditAmount == null) {
      return "AMOUNT_UNAVAILABLE";
    }
    if (debitAmount.signum() >= 0 || creditAmount.signum() <= 0) {
      return "SIGN_MISMATCH";
    }
    int window =
        kind == InternalMatchKind.CARD_PAYMENT ? CARD_PAYMENT_WINDOW_DAYS : TRANSFER_WINDOW_DAYS;
    long dayDiff =
        Math.abs(
            Duration.between(
                    debit.getPostedOn().atStartOfDay(), credit.getPostedOn().atStartOfDay())
                .toDays());
    if (dayDiff > window) {
      return "DATE_OUT_OF_WINDOW";
    }
    BigDecimal debitAbs = debitAmount.abs();
    BigDecimal tolerance = debitAbs.max(creditAmount).multiply(TOLERANCE_RATE).max(MIN_TOLERANCE);
    if (debitAbs.subtract(creditAmount).abs().compareTo(tolerance) > 0) {
      return "VALUE_OUT_OF_TOLERANCE";
    }
    return "CRITERIA_MISMATCH";
  }

  /**
   * Revalida correspondências automáticas confirmadas após uma atualização dos dados importados
   * (sinal, valor ou tipo das pernas).
   *
   * <p>Pares que deixaram de fazer sentido são removidos e as transações voltam a {@code NONE};
   * pares válidos recuperam {@code MATCHED} caso a transação tenha sido restaurada após uma remoção
   * temporária na origem. Assim a exclusão dos totais continua ligada a uma correspondência
   * confirmada, nunca apenas ao estado da transação.
   */
  private void reopenInvalidConfirmedMatches(UUID userId, Map<UUID, FinancialAccount> accounts) {
    for (InternalMatch match : matchRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
      if (match.getStatus() != InternalMatchStatus.CONFIRMED
          || !CRITERIA_VERSION.equals(match.getCriteriaVersion())) {
        continue;
      }
      Transaction debit =
          transactionRepository
              .findByIdAndUserId(match.getDebitTransactionId(), userId)
              .orElse(null);
      Transaction credit =
          transactionRepository
              .findByIdAndUserId(match.getCreditTransactionId(), userId)
              .orElse(null);
      boolean invalid = debit == null || credit == null;
      String reasonCode = invalid ? "LEG_MISSING" : null;
      if (!invalid) {
        FinancialAccount debitAccount = accounts.get(debit.getAccountId());
        FinancialAccount creditAccount = accounts.get(credit.getAccountId());
        BigDecimal debitAmount = effectiveAmount(debit);
        BigDecimal creditAmount = effectiveAmount(credit);
        invalid =
            evaluatePair(debit, credit, debitAccount, creditAccount, debitAmount, creditAmount)
                == null;
        if (invalid) {
          reasonCode =
              revalidationFailureCode(
                  debit, credit, debitAccount, creditAccount, debitAmount, creditAmount);
        }
      }
      if (!invalid) {
        ensureMatchedState(debit);
        ensureMatchedState(credit);
        continue;
      }
      // A reavaliação por sincronização é auditada antes de remover o par: não há reversão
      // silenciosa e o metadata contém apenas o código sanitizado do motivo, nunca descrição/valor.
      auditService.record(
          userId,
          AuditEventType.INTERNAL_MATCH_REOPENED,
          "internal_match",
          match.getId(),
          Map.of("reasonCode", reasonCode));
      matchRepository.delete(match);
      clearMatchedState(debit);
      clearMatchedState(credit);
    }
  }

  private void ensureMatchedState(Transaction transaction) {
    if (transaction == null || transaction.getReconciliationState() != ReconciliationState.NONE) {
      return;
    }
    transaction.setReconciliationState(ReconciliationState.MATCHED);
    transactionRepository.save(transaction);
  }

  private void clearMatchedState(Transaction transaction) {
    if (transaction == null
        || transaction.getReconciliationState() != ReconciliationState.MATCHED) {
      return;
    }
    transaction.setReconciliationState(ReconciliationState.NONE);
    transactionRepository.save(transaction);
  }

  private static BigDecimal score(
      BigDecimal valueDiff, BigDecimal tolerance, long dayDiff, int window) {
    BigDecimal valueScore =
        BigDecimal.valueOf(50)
            .multiply(
                BigDecimal.ONE.subtract(
                    valueDiff.divide(
                        tolerance.multiply(BigDecimal.valueOf(2)), 6, RoundingMode.HALF_EVEN)))
            .max(BigDecimal.ZERO);
    BigDecimal dateScore =
        BigDecimal.valueOf(30)
            .multiply(
                BigDecimal.ONE.subtract(
                    BigDecimal.valueOf(dayDiff)
                        .divide(BigDecimal.valueOf(window * 2L), 6, RoundingMode.HALF_EVEN)))
            .max(BigDecimal.ZERO);
    return Money.scaled(valueScore.add(dateScore).add(BigDecimal.valueOf(20)));
  }

  private static String reason(Candidate candidate) {
    return "Valor dentro da tolerância; diferença de "
        + candidate.dayDiff()
        + " dia(s); contas distintas"
        + (candidate.nameScore() > 0 ? "; descrições com nome compatível." : ".");
  }

  private static String pairKey(UUID debitId, UUID creditId) {
    return debitId + "|" + creditId;
  }

  private static InternalMatchStatus parseStatus(String value) {
    if (value == null || value.isBlank()) {
      return InternalMatchStatus.PENDING;
    }
    try {
      return InternalMatchStatus.valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException("status", "Estado de correspondência inválido.");
    }
  }

  private static int indexAfterCursor(List<InternalMatch> items, String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return 0;
    }
    try {
      String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
      int separator = raw.indexOf('|');
      UUID id = UUID.fromString(raw.substring(separator + 1));
      for (int index = 0; index < items.size(); index++) {
        if (items.get(index).getId().equals(id)) {
          return index + 1;
        }
      }
      return 0;
    } catch (RuntimeException exception) {
      return 0;
    }
  }

  private static String encode(InternalMatch match) {
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString((match.getScore() + "|" + match.getId()).getBytes(StandardCharsets.UTF_8));
  }

  private record Candidate(
      InternalMatchKind kind,
      Transaction debit,
      Transaction credit,
      BigDecimal score,
      int nameScore,
      long dayDiff,
      BigDecimal valueDiff,
      int window) {}

  private record PairEvaluation(
      InternalMatchKind kind,
      long dayDiff,
      BigDecimal valueDiff,
      BigDecimal tolerance,
      int window) {}
}
