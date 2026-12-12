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

  /** Critério exato do reconhecimento automático. */
  public static final String AUTO_CRITERIA_VERSION = "v1-auto";

  private static final int TRANSFER_WINDOW_DAYS = 2;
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
  private final InvoiceEvidencePort invoiceEvidencePort;
  private final Clock clock;

  public InternalMatchService(
      TransactionRepository transactionRepository,
      FinancialAccountRepository accountRepository,
      InternalMatchRepository matchRepository,
      CategoryRepository categoryRepository,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      InvoiceEvidencePort invoiceEvidencePort,
      Clock clock) {
    this.transactionRepository = transactionRepository;
    this.accountRepository = accountRepository;
    this.matchRepository = matchRepository;
    this.categoryRepository = categoryRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.invoiceEvidencePort = invoiceEvidencePort;
    this.clock = clock;
  }

  /** Sugestão sobre um lançamento que saiu dos registros não tem o que revisar. */
  private List<InternalMatch> withoutRemovedLegs(UUID userId, List<InternalMatch> matches) {
    Set<UUID> legs = new HashSet<>();
    for (InternalMatch match : matches) {
      legs.add(match.getDebitTransactionId());
      if (match.getCreditTransactionId() != null) {
        legs.add(match.getCreditTransactionId());
      }
    }
    Set<UUID> removed = new HashSet<>();
    for (Transaction transaction : transactionRepository.findByUserIdAndIdIn(userId, legs)) {
      if (transaction.getStatus() == TransactionStatus.SOURCE_REMOVED) {
        removed.add(transaction.getId());
      }
    }
    return matches.stream()
        .filter(
            match ->
                !removed.contains(match.getDebitTransactionId())
                    && !removed.contains(match.getCreditTransactionId()))
        .toList();
  }

  public CursorPage<InternalMatchView> list(
      UUID userId, String statusValue, int limit, String cursor) {
    InternalMatchStatus status = parseStatus(statusValue);
    List<InternalMatch> all =
        matchRepository.findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(userId, status);
    if (status == InternalMatchStatus.PENDING) {
      all = withoutRemovedLegs(userId, all);
    }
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
        || debit.getStatus() == TransactionStatus.SOURCE_REMOVED
        || credit.getStatus() == TransactionStatus.SOURCE_REMOVED) {
      return false;
    }
    FinancialAccount debitAccount =
        accountRepository.findByIdAndUserId(debit.getAccountId(), userId).orElse(null);
    FinancialAccount creditAccount =
        accountRepository.findByIdAndUserId(credit.getAccountId(), userId).orElse(null);
    if (!matchableStatus(credit, creditAccount)) {
      return false;
    }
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

  /**
   * Contrapartes plausíveis de um lançamento para a comparação no detalhe.
   *
   * <p>Usa a mesma tolerância das sugestões e devolve tanto lançamentos reais quanto faturas
   * fechadas. Não grava nada; {@code matchId} só aparece quando o par já é uma sugestão pendente.
   */
  public List<com.deltafinance.transactions.application.TransferCandidatePort.TransferCandidate>
      candidatesFor(UUID userId, UUID transactionId) {
    Transaction anchor =
        transactionRepository
            .findByIdAndUserId(transactionId, userId)
            .orElseThrow(com.deltafinance.shared.errors.NotFoundException::new);
    BigDecimal anchorAmount = effectiveAmount(anchor);
    if (anchorAmount == null || anchorAmount.signum() == 0) {
      return List.of();
    }
    boolean debitSide = anchorAmount.signum() < 0;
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
    List<InternalMatch> existing = matchRepository.findByUserIdOrderByCreatedAtDesc(userId);
    Set<String> vetoedPairs = new HashSet<>();
    Map<String, InternalMatch> pending = new HashMap<>();
    Set<UUID> matchedLegs = new HashSet<>();
    for (InternalMatch match : existing) {
      if (match.getStatus() == InternalMatchStatus.REJECTED) {
        vetoedPairs.add(pairKey(match.getDebitTransactionId(), match.getCreditTransactionId()));
      }
      if (match.getStatus() == InternalMatchStatus.CONFIRMED) {
        matchedLegs.add(match.getDebitTransactionId());
        if (match.getCreditTransactionId() != null) {
          matchedLegs.add(match.getCreditTransactionId());
        }
      }
      if (match.getStatus() == InternalMatchStatus.PENDING) {
        pending.put(pairKey(match.getDebitTransactionId(), match.getCreditTransactionId()), match);
      }
    }
    List<com.deltafinance.transactions.application.TransferCandidatePort.TransferCandidate> result =
        new ArrayList<>();
    for (Transaction other : transactions) {
      if (other.getId().equals(anchor.getId())
          || other.getAccountId().equals(anchor.getAccountId())
          || matchedLegs.contains(other.getId())
          || matchedLegs.contains(anchor.getId())) {
        continue;
      }
      BigDecimal otherAmount = effectiveAmount(other);
      if (otherAmount == null
          || (debitSide ? otherAmount.signum() <= 0 : otherAmount.signum() >= 0)) {
        continue;
      }
      Transaction debit = debitSide ? anchor : other;
      Transaction credit = debitSide ? other : anchor;
      FinancialAccount debitAccount = accounts.get(debit.getAccountId());
      FinancialAccount creditAccount = accounts.get(credit.getAccountId());
      PairEvaluation evaluation =
          evaluatePair(
              debit,
              credit,
              debitAccount,
              creditAccount,
              effectiveAmount(debit),
              effectiveAmount(credit));
      if (evaluation == null) {
        continue;
      }
      String key = pairKey(debit.getId(), credit.getId());
      if (vetoedPairs.contains(key)) {
        continue;
      }
      InternalMatch match = pending.get(key);
      result.add(
          new com.deltafinance.transactions.application.TransferCandidatePort.TransferCandidate(
              evaluation.kind().name(),
              other.getId(),
              null,
              other.getAccountId(),
              accountName(accounts.get(other.getAccountId())),
              other.getPostedOn(),
              Money.plain(otherAmount.abs()),
              other.getCurrency(),
              match == null ? null : match.getId(),
              evaluation.kind() == InternalMatchKind.TRANSFER
                  ? "Transferência entre contas"
                  : "Pagamento de fatura"));
    }
    if (debitSide && anchor.getCurrency() != null && !anchor.getCurrency().isBlank()) {
      for (InvoiceEvidencePort.InvoiceTarget target :
          invoiceEvidencePort.closedTargets(
              userId,
              anchor.getCurrency(),
              anchorAmount.abs(),
              anchor.getPostedOn().minusDays(CARD_PAYMENT_WINDOW_DAYS),
              anchor.getPostedOn().plusDays(CARD_PAYMENT_WINDOW_DAYS))) {
        if (target.cardAccountId().equals(anchor.getAccountId())) {
          continue;
        }
        result.add(
            new com.deltafinance.transactions.application.TransferCandidatePort.TransferCandidate(
                InternalMatchKind.CARD_PAYMENT.name(),
                null,
                target.invoiceId(),
                target.cardAccountId(),
                accountName(accounts.get(target.cardAccountId())),
                target.dueDate(),
                Money.plain(target.total()),
                target.currency(),
                null,
                "Pagamento de fatura"));
      }
    }
    return result;
  }

  /**
   * Candidatos exatos e inequívocos para confirmação automática.
   *
   * <p>Compara os dois sentidos antes de escolher qualquer par: só publica uma decisão quando o
   * débito e o alvo têm exatamente um candidato elegível. Valores iguais, moeda conhecida e igual,
   * sentidos opostos, janelas civis inclusivas e fonte importada compõem o critério. Vínculos já
   * confirmados, vetos do titular e fatura já liquidada por outra evidência ficam de fora.
   */
  public List<ExactCandidate> exactCandidates(UUID userId) {
    LocalDate limit = clock.today().minusDays(LOOKBACK_DAYS);
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    List<Transaction> transactions =
        transactionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .filter(
                transaction ->
                    transaction.getPostedOn() != null
                        && !transaction.getPostedOn().isBefore(limit)
                        && matchableStatus(transaction, accounts.get(transaction.getAccountId())))
            .toList();
    if (transactions.size() < 2) {
      return List.of();
    }
    Map<UUID, BigDecimal> amounts = new HashMap<>();
    for (Transaction transaction : transactions) {
      amounts.put(transaction.getId(), effectiveAmount(transaction));
    }
    List<InternalMatch> existing = matchRepository.findByUserIdOrderByCreatedAtDesc(userId);
    Set<UUID> matchedLegs = new HashSet<>();
    Set<UUID> matchedInvoices = new HashSet<>();
    for (InternalMatch match : existing) {
      if (match.getStatus() != InternalMatchStatus.CONFIRMED) {
        continue;
      }
      matchedLegs.add(match.getDebitTransactionId());
      if (match.getCreditTransactionId() != null) {
        matchedLegs.add(match.getCreditTransactionId());
      }
      if (match.getInvoiceId() != null) {
        matchedInvoices.add(match.getInvoiceId());
      }
    }
    Set<UUID> credits = new HashSet<>();
    for (Transaction transaction : transactions) {
      if (amounts.get(transaction.getId()).signum() > 0) {
        credits.add(transaction.getId());
      }
    }
    Set<UUID> cardPayments = invoiceEvidencePort.cardPaymentTransactionIds(userId, credits);

    List<Edge> edges = new ArrayList<>();
    List<Transaction> debits =
        transactions.stream()
            .filter(
                transaction -> {
                  BigDecimal amount = amounts.get(transaction.getId());
                  FinancialAccount account = accounts.get(transaction.getAccountId());
                  return amount.signum() < 0
                      && account != null
                      && account.getType() != AccountType.CREDIT;
                })
            .toList();
    for (Transaction debit : debits) {
      BigDecimal debitAmount = amounts.get(debit.getId()).abs();
      FinancialAccount debitAccount = accounts.get(debit.getAccountId());
      for (Transaction credit : transactions) {
        BigDecimal creditAmount = amounts.get(credit.getId());
        if (creditAmount.signum() <= 0
            || debit.getId().equals(credit.getId())
            || debit.getAccountId().equals(credit.getAccountId())
            || matchedLegs.contains(debit.getId())
            || matchedLegs.contains(credit.getId())
            || debit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED
            || credit.getSource()
                != com.deltafinance.transactions.domain.TransactionSource.IMPORTED) {
          continue;
        }
        FinancialAccount creditAccount = accounts.get(credit.getAccountId());
        InternalMatchKind kind = kindOf(debitAccount, creditAccount);
        if (kind == null
            || !knownSameCurrency(debit, credit)
            || debitAmount.compareTo(creditAmount) != 0) {
          continue;
        }
        long dayDiff = dayDistance(debit, credit);
        int window =
            kind == InternalMatchKind.TRANSFER ? TRANSFER_WINDOW_DAYS : CARD_PAYMENT_WINDOW_DAYS;
        if (dayDiff > window || vetoed(existing, kind, debit.getId(), credit.getId(), null)) {
          continue;
        }
        if (kind == InternalMatchKind.CARD_PAYMENT
            && !cardPayments.contains(credit.getId())
            && creditAccount.getType() != AccountType.CREDIT) {
          // Um crédito comum em conta corrente é transferência; o tipo já foi decidido acima.
          continue;
        }
        edges.add(new Edge(kind, debit.getId(), credit.getId(), null, dayDiff));
      }
      if (matchedLegs.contains(debit.getId())
          || debit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED
          || debit.getCurrency() == null
          || debit.getCurrency().isBlank()) {
        continue;
      }
      List<InvoiceEvidencePort.InvoiceTarget> targets =
          invoiceEvidencePort.closedTargets(
              userId,
              debit.getCurrency(),
              debitAmount,
              debit.getPostedOn().minusDays(CARD_PAYMENT_WINDOW_DAYS),
              debit.getPostedOn().plusDays(CARD_PAYMENT_WINDOW_DAYS));
      for (InvoiceEvidencePort.InvoiceTarget target : targets) {
        if (matchedInvoices.contains(target.invoiceId())
            || target.cardAccountId().equals(debit.getAccountId())
            || target.total().compareTo(debitAmount) != 0
            || !target.currency().equalsIgnoreCase(debit.getCurrency())
            || vetoed(
                existing,
                InternalMatchKind.CARD_PAYMENT,
                debit.getId(),
                null,
                target.invoiceId())) {
          continue;
        }
        edges.add(
            new Edge(
                InternalMatchKind.CARD_PAYMENT,
                debit.getId(),
                null,
                target.invoiceId(),
                Math.abs(ChronoUnit.DAYS.between(debit.getPostedOn(), target.dueDate()))));
      }
    }
    preferCardPaymentEvidence(edges, transactions, accounts);
    // O crédito importado e o total fechado descrevem o mesmo pagamento: o crédito prevalece.
    Set<UUID> debitsWithCredit =
        edges.stream()
            .filter(edge -> edge.creditId() != null)
            .map(Edge::debitId)
            .collect(java.util.stream.Collectors.toSet());
    edges.removeIf(edge -> edge.creditId() == null && debitsWithCredit.contains(edge.debitId()));
    Map<UUID, Integer> debitDegree = new HashMap<>();
    Map<UUID, Integer> creditDegree = new HashMap<>();
    Map<UUID, Integer> invoiceDegree = new HashMap<>();
    for (Edge edge : edges) {
      debitDegree.merge(edge.debitId(), 1, Integer::sum);
      if (edge.creditId() != null) {
        creditDegree.merge(edge.creditId(), 1, Integer::sum);
      }
      if (edge.invoiceId() != null) {
        invoiceDegree.merge(edge.invoiceId(), 1, Integer::sum);
      }
    }
    // Ordem cronológica: a atribuição à fatura depende dos pagamentos anteriores.
    Map<UUID, LocalDate> debitDates =
        debits.stream()
            .collect(
                java.util.stream.Collectors.toMap(Transaction::getId, Transaction::getPostedOn));
    edges.sort(java.util.Comparator.comparing(edge -> debitDates.get(edge.debitId())));
    List<ExactCandidate> result = new ArrayList<>();
    for (Edge edge : edges) {
      if (debitDegree.get(edge.debitId()) != 1) {
        continue;
      }
      if (edge.creditId() != null && creditDegree.get(edge.creditId()) != 1) {
        continue;
      }
      if (edge.invoiceId() != null && invoiceDegree.get(edge.invoiceId()) != 1) {
        continue;
      }
      result.add(
          new ExactCandidate(
              edge.kind(),
              edge.debitId(),
              edge.creditId(),
              edge.invoiceId(),
              BigDecimal.valueOf(100).setScale(2),
              AUTO_CRITERIA_VERSION,
              edge.kind() == InternalMatchKind.TRANSFER
                  ? "Transferência exata e única entre contas do titular."
                  : "Pagamento de fatura exato e único."));
    }
    return result;
  }

  private static boolean knownSameCurrency(Transaction debit, Transaction credit) {
    return debit.getCurrency() != null
        && !debit.getCurrency().isBlank()
        && credit.getCurrency() != null
        && !credit.getCurrency().isBlank()
        && debit.getCurrency().equalsIgnoreCase(credit.getCurrency());
  }

  private static long dayDistance(Transaction debit, Transaction credit) {
    return Math.abs(ChronoUnit.DAYS.between(debit.getPostedOn(), credit.getPostedOn()));
  }

  private static boolean vetoed(
      List<InternalMatch> existing,
      InternalMatchKind kind,
      UUID debitId,
      UUID creditId,
      UUID invoiceId) {
    for (InternalMatch match : existing) {
      if (match.getStatus() != InternalMatchStatus.REJECTED
          || match.getKind() != kind
          || !match.getDebitTransactionId().equals(debitId)) {
        continue;
      }
      if (kind == InternalMatchKind.TRANSFER
          && creditId != null
          && creditId.equals(match.getCreditTransactionId())) {
        return true;
      }
      // Um veto de pagamento bloqueia a automação do mesmo débito mesmo quando a evidência muda
      // de fatura para crédito, ou vice-versa.
      if (kind == InternalMatchKind.CARD_PAYMENT
          && (invoiceId == null
              || match.getInvoiceId() == null
              || invoiceId.equals(match.getInvoiceId()))) {
        return true;
      }
    }
    return false;
  }

  /** Gera sugestões PENDING ainda inexistentes, de forma idempotente. */
  @Transactional
  public int suggest(UUID userId) {
    LocalDate limit = clock.today().minusDays(LOOKBACK_DAYS);
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    List<Transaction> transactions =
        transactionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .filter(
                transaction ->
                    transaction.getPostedOn() != null
                        && !transaction.getPostedOn().isBefore(limit)
                        && matchableStatus(transaction, accounts.get(transaction.getAccountId())))
            .toList();
    revalidateAfterImport(userId);
    // As sugestões são propostas sem efeito financeiro e podem ser recalculadas quando chega um
    // fato novo. Reconstruí-las mantém o empate determinístico e evita duplicidade por identidade.
    matchRepository.deleteAllInBatch(
        matchRepository.findByUserIdAndStatusOrderByScoreDescCreatedAtAsc(
            userId, InternalMatchStatus.PENDING));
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
      // A identidade invalidada continua reservada: a automação pode reabilitá-la, mas uma nova
      // linha com o mesmo par violaria a unicidade.
      knownPairs.add(pairKey(match.getDebitTransactionId(), match.getCreditTransactionId()));
      if (match.getStatus() == InternalMatchStatus.PENDING
          || match.getStatus() == InternalMatchStatus.CONFIRMED) {
        usedTransactions.add(match.getDebitTransactionId());
        if (match.getCreditTransactionId() != null) {
          usedTransactions.add(match.getCreditTransactionId());
        }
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
        // Duas categorias de transferência já se explicam; pagamento de cartão ainda precisa do
        // par.
        if (isTransferCategory(debit, transferCategoryIds)
            && isTransferCategory(credit, transferCategoryIds)
            && !isCardCredit(creditAccount)) {
          continue;
        }
        PairEvaluation evaluation =
            evaluatePair(debit, credit, debitAccount, creditAccount, debitAmount, creditAmount);
        if (evaluation == null
            || (evaluation.kind() == InternalMatchKind.CARD_PAYMENT
                && isReserveMovement(effectiveDescription(debit)))) {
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

  private static boolean isCardCredit(FinancialAccount account) {
    return account != null && account.getType() == AccountType.CREDIT;
  }

  /** Efetivada, ou pagamento ainda pendente no cartão (o débito já saiu do banco). */
  private static boolean matchableStatus(Transaction transaction, FinancialAccount account) {
    return transaction.getStatus() == TransactionStatus.POSTED
        || transaction.getStatus() == TransactionStatus.RECONCILED
        || (transaction.getStatus() == TransactionStatus.PENDING && isCardCredit(account));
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
    int window = kind.windowDays();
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
    int window = kind.windowDays();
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
   * Revalida vínculos confirmados após uma atualização dos dados importados.
   *
   * <p>Decisões automáticas que deixaram de atender ao critério exato são marcadas {@code
   * INVALIDATED}, preservando a identidade, a origem e o motivo sanitizado para auditoria. Vínculos
   * legados ou humanos conservam a política anterior e são removidos quando deixam de ser
   * compatíveis. Em ambos os casos as transações voltam a {@code NONE} e pares válidos recuperam
   * {@code MATCHED} quando a origem foi restaurada após uma remoção temporária.
   */
  public void revalidateAfterImport(UUID userId) {
    Map<UUID, FinancialAccount> accounts = new HashMap<>();
    for (FinancialAccount account : accountRepository.findByUserIdOrderByCreatedAtAsc(userId)) {
      accounts.put(account.getId(), account);
    }
    for (InternalMatch match : matchRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
      if (match.getStatus() != InternalMatchStatus.CONFIRMED) {
        continue;
      }
      boolean automatic = match.isAutomatic();
      if (!automatic && !CRITERIA_VERSION.equals(match.getCriteriaVersion())) {
        continue;
      }
      Transaction debit =
          transactionRepository
              .findByIdAndUserId(match.getDebitTransactionId(), userId)
              .orElse(null);
      Transaction credit =
          match.getCreditTransactionId() == null
              ? null
              : transactionRepository
                  .findByIdAndUserId(match.getCreditTransactionId(), userId)
                  .orElse(null);
      boolean invalid;
      String reasonCode;
      if (match.getCreditTransactionId() == null) {
        invalid = debit == null || !invoiceTargetValid(userId, match, debit);
        reasonCode = invalid ? (debit == null ? "LEG_MISSING" : "INVOICE_TARGET_CHANGED") : null;
      } else {
        invalid = debit == null || credit == null;
        reasonCode = invalid ? "LEG_MISSING" : null;
        if (!invalid) {
          FinancialAccount debitAccount = accounts.get(debit.getAccountId());
          FinancialAccount creditAccount = accounts.get(credit.getAccountId());
          BigDecimal debitAmount = effectiveAmount(debit);
          BigDecimal creditAmount = effectiveAmount(credit);
          invalid =
              automatic
                  ? !exactPairValid(
                      debit, credit, debitAccount, creditAccount, debitAmount, creditAmount)
                  : evaluatePair(
                          debit, credit, debitAccount, creditAccount, debitAmount, creditAmount)
                      == null;
          if (invalid) {
            reasonCode =
                automatic
                    ? automaticFailureReason(
                        debit, credit, debitAccount, creditAccount, debitAmount, creditAmount)
                    : revalidationFailureCode(
                        debit, credit, debitAccount, creditAccount, debitAmount, creditAmount);
          }
        }
      }
      if (!invalid) {
        ensureMatchedState(debit);
        ensureMatchedState(credit);
        continue;
      }
      auditService.record(
          userId,
          AuditEventType.INTERNAL_MATCH_REOPENED,
          "internal_match",
          match.getId(),
          Map.of("reasonCode", reasonCode, "origin", automatic ? "AUTO" : "USER"));
      if (automatic) {
        match.invalidate(clock.now(), reasonCode);
        matchRepository.save(match);
      } else {
        matchRepository.delete(match);
      }
      clearMatchedState(debit);
      clearMatchedState(credit);
    }
  }

  private static String automaticFailureReason(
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
    if (!knownSameCurrency(debit, credit)) {
      return "CURRENCY_MISMATCH";
    }
    if (debit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED
        || credit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED) {
      return "SOURCE_CHANGED";
    }
    if (debitAmount == null || creditAmount == null) {
      return "AMOUNT_UNAVAILABLE";
    }
    if (debitAmount.signum() >= 0 || creditAmount.signum() <= 0) {
      return "SIGN_MISMATCH";
    }
    InternalMatchKind kind = kindOf(debitAccount, creditAccount);
    if (kind == null) {
      return "KIND_INCOMPATIBLE";
    }
    int window =
        kind == InternalMatchKind.TRANSFER ? TRANSFER_WINDOW_DAYS : CARD_PAYMENT_WINDOW_DAYS;
    if (dayDistance(debit, credit) > window) {
      return "DATE_OUT_OF_WINDOW";
    }
    if (debitAmount.abs().compareTo(creditAmount) != 0) {
      return "VALUE_CHANGED";
    }
    return "CRITERIA_MISMATCH";
  }

  private boolean invoiceTargetValid(UUID userId, InternalMatch match, Transaction debit) {
    InvoiceEvidencePort.InvoiceTarget target =
        invoiceEvidencePort.target(userId, match.getInvoiceId()).orElse(null);
    if (target == null
        || debit.getPostedOn() == null
        || debit.getCurrency() == null
        || debit.getCurrency().isBlank()) {
      return false;
    }
    BigDecimal amount = effectiveAmount(debit).abs();
    return target.currency().equalsIgnoreCase(debit.getCurrency())
        && target.total().compareTo(amount) == 0
        && !target.cardAccountId().equals(debit.getAccountId())
        && Math.abs(ChronoUnit.DAYS.between(debit.getPostedOn(), target.dueDate()))
            <= CARD_PAYMENT_WINDOW_DAYS;
  }

  private static boolean exactPairValid(
      Transaction debit,
      Transaction credit,
      FinancialAccount debitAccount,
      FinancialAccount creditAccount,
      BigDecimal debitAmount,
      BigDecimal creditAmount) {
    if (debitAccount == null
        || creditAccount == null
        || debit.getAccountId().equals(credit.getAccountId())
        || debitAccount.getType() == AccountType.CREDIT
        || !knownSameCurrency(debit, credit)
        || debit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED
        || credit.getSource() != com.deltafinance.transactions.domain.TransactionSource.IMPORTED
        || debitAmount == null
        || creditAmount == null) {
      return false;
    }
    InternalMatchKind kind = kindOf(debitAccount, creditAccount);
    if (kind == null
        || debitAmount.signum() >= 0
        || creditAmount.signum() <= 0
        || debitAmount.abs().compareTo(creditAmount) != 0) {
      return false;
    }
    int window =
        kind == InternalMatchKind.TRANSFER ? TRANSFER_WINDOW_DAYS : CARD_PAYMENT_WINDOW_DAYS;
    return dayDistance(debit, credit) <= window;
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

  /**
   * Desfaz empates de pagamento de cartão antes da regra de unicidade.
   *
   * <p>Na cadeia "Pix para a conta → pagamento de fatura → crédito no cartão", o Pix e o "Pagamento
   * de fatura" têm o mesmo valor e data; sem desempate nenhum par é exato. Prevalece a única aresta
   * com mais evidência: mesma conexão (mesma instituição) e descrição de pagamento de fatura.
   * Movimentos de cofrinho nunca pagam cartão.
   */
  private void preferCardPaymentEvidence(
      List<Edge> edges, List<Transaction> transactions, Map<UUID, FinancialAccount> accounts) {
    Map<UUID, Transaction> byId = new HashMap<>();
    for (Transaction transaction : transactions) {
      byId.put(transaction.getId(), transaction);
    }
    Map<UUID, String> descriptions = new HashMap<>();
    java.util.function.Function<UUID, String> description =
        id ->
            descriptions.computeIfAbsent(
                id,
                key -> {
                  Transaction transaction = byId.get(key);
                  return transaction == null ? "" : effectiveDescription(transaction);
                });
    edges.removeIf(
        edge ->
            edge.kind() == InternalMatchKind.CARD_PAYMENT
                && isReserveMovement(description.apply(edge.debitId())));
    java.util.function.ToIntFunction<Edge> evidence =
        edge -> {
          if (edge.creditId() == null) {
            return 0;
          }
          Transaction debit = byId.get(edge.debitId());
          Transaction credit = byId.get(edge.creditId());
          if (debit == null || credit == null) {
            return 0;
          }
          FinancialAccount debitAccount = accounts.get(debit.getAccountId());
          FinancialAccount creditAccount = accounts.get(credit.getAccountId());
          int score = 0;
          if (debitAccount != null
              && creditAccount != null
              && debitAccount.getConnectionId() != null
              && debitAccount.getConnectionId().equals(creditAccount.getConnectionId())) {
            score += 2;
          }
          if (edge.kind() == InternalMatchKind.CARD_PAYMENT
              && com.deltafinance.transactions.application.CardPaymentDescription
                  .looksLikeBillPayment(description.apply(edge.debitId()))) {
            score += 1;
          }
          return score;
        };
    keepStrongest(
        edges,
        edge -> edge.kind() == InternalMatchKind.CARD_PAYMENT ? edge.creditId() : null,
        evidence);
    keepStrongest(edges, Edge::debitId, evidence);
  }

  /** Num grupo com várias arestas, mantém só a de maior evidência quando ela é única e positiva. */
  private static void keepStrongest(
      List<Edge> edges,
      java.util.function.Function<Edge, UUID> key,
      java.util.function.ToIntFunction<Edge> evidence) {
    Map<UUID, List<Edge>> groups = new HashMap<>();
    for (Edge edge : edges) {
      UUID group = key.apply(edge);
      if (group != null) {
        groups.computeIfAbsent(group, ignored -> new ArrayList<>()).add(edge);
      }
    }
    Set<Edge> discarded = new HashSet<>();
    for (List<Edge> group : groups.values()) {
      if (group.size() < 2) {
        continue;
      }
      int best = group.stream().mapToInt(evidence).max().orElse(0);
      List<Edge> strongest =
          group.stream().filter(edge -> evidence.applyAsInt(edge) == best).toList();
      if (best > 0 && strongest.size() == 1) {
        group.stream().filter(edge -> edge != strongest.get(0)).forEach(discarded::add);
      }
    }
    edges.removeAll(discarded);
  }

  private String effectiveDescription(Transaction transaction) {
    return encryptedValueReader
        .tryRead(
            transaction.getUserId(),
            "transaction",
            "description_effective",
            transaction.getId(),
            transaction.getDescriptionEffectiveEnc())
        .orElse("");
  }

  /** Reserva/retirada de cofrinho: movimento interno da própria conta, não pagamento de cartão. */
  static boolean isReserveMovement(String description) {
    String normalized =
        java.text.Normalizer.normalize(
                description == null ? "" : description, java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "")
            .toLowerCase(java.util.Locale.ROOT)
            .trim();
    return normalized.startsWith("dinheiro reservado")
        || normalized.startsWith("dinheiro retirado");
  }

  private record Edge(
      InternalMatchKind kind, UUID debitId, UUID creditId, UUID invoiceId, long dayDistance) {}

  public record ExactCandidate(
      InternalMatchKind kind,
      UUID debitId,
      UUID creditId,
      UUID invoiceId,
      BigDecimal score,
      String criteriaVersion,
      String reason) {}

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
