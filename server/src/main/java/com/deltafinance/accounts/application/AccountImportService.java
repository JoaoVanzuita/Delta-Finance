package com.deltafinance.accounts.application;

import com.deltafinance.accounts.domain.AccountStatus;
import com.deltafinance.accounts.domain.AccountType;
import com.deltafinance.accounts.domain.CardProfile;
import com.deltafinance.accounts.domain.CardProfileRepository;
import com.deltafinance.accounts.domain.CardProfileSource;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.accounts.domain.ReservedBalance;
import com.deltafinance.accounts.domain.ReservedBalanceRepository;
import com.deltafinance.integrations.domain.PluggyIntegration;
import com.deltafinance.integrations.infrastructure.PluggyAuthClient;
import com.deltafinance.integrations.infrastructure.PluggyDataClient;
import com.deltafinance.integrations.infrastructure.PluggyException;
import com.deltafinance.integrations.infrastructure.PluggyModels;
import com.deltafinance.integrations.infrastructure.PluggyUnauthorizedException;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.sync.SyncCancellationRegistry;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

/**
 * Importa contas bancárias e cartões de um item.
 *
 * <p>O upsert é por {@code (connection_id, external_account_id_hash)}; IDs locais nunca mudam.
 * Dados ausentes ficam nulos (a UI sinaliza), sem estimativas.
 */
@Service
public class AccountImportService {

  private static final Logger LOG = LoggerFactory.getLogger(AccountImportService.class);
  private static final String ACCOUNT_TABLE = "financial_account";
  private static final String CARD_TABLE = "card_profile";
  private static final String RESERVED_BALANCE_TABLE = "reserved_balance";
  private static final int MAX_CYCLE_BILLS = 12;

  private final FinancialAccountRepository accountRepository;
  private final CardProfileRepository cardProfileRepository;
  private final ReservedBalanceRepository reservedBalanceRepository;
  private final ApplicationEventPublisher eventPublisher;
  private final PluggyAuthClient authClient;
  private final PluggyDataClient dataClient;
  private final CryptoService cryptoService;
  private final IndexHmacService hmacService;
  private final SyncCancellationRegistry cancellationRegistry;
  private final CardBillImportQualityPort cardBillQualityPort;
  private final Clock clock;

  public AccountImportService(
      FinancialAccountRepository accountRepository,
      CardProfileRepository cardProfileRepository,
      ReservedBalanceRepository reservedBalanceRepository,
      ApplicationEventPublisher eventPublisher,
      PluggyAuthClient authClient,
      PluggyDataClient dataClient,
      CryptoService cryptoService,
      IndexHmacService hmacService,
      SyncCancellationRegistry cancellationRegistry,
      CardBillImportQualityPort cardBillQualityPort,
      Clock clock) {
    this.accountRepository = accountRepository;
    this.cardProfileRepository = cardProfileRepository;
    this.reservedBalanceRepository = reservedBalanceRepository;
    this.eventPublisher = eventPublisher;
    this.authClient = authClient;
    this.dataClient = dataClient;
    this.cryptoService = cryptoService;
    this.hmacService = hmacService;
    this.cancellationRegistry = cancellationRegistry;
    this.cardBillQualityPort = cardBillQualityPort;
    this.clock = clock;
  }

  public AccountImportResult importAccounts(
      PluggyIntegration integration, UUID connectionId, String itemId) {
    cancellationRegistry.checkpoint();
    String apiKey = authClient.getApiKey(integration);
    PluggyModels.PluggyItem item;
    PluggyModels.PluggyAccountPage page;
    try {
      item = dataClient.getItem(apiKey, itemId);
      page = dataClient.listAccounts(apiKey, itemId);
    } catch (PluggyUnauthorizedException exception) {
      apiKey = authClient.refreshApiKey(integration);
      item = dataClient.getItem(apiKey, itemId);
      page = dataClient.listAccounts(apiKey, itemId);
    }

    Instant now = clock.now();
    List<byte[]> seenHashes = new ArrayList<>();
    boolean billsReadFailed = false;
    for (PluggyModels.PluggyAccount imported : page.items()) {
      cancellationRegistry.checkpoint();
      seenHashes.add(hmacService.externalIdHash("pluggy", imported.externalId()));
      billsReadFailed |=
          upsert(
              integration.getUserId(),
              connectionId,
              imported,
              item.institutionName(),
              now,
              apiKey,
              page.complete(),
              item.openFinance());
    }
    // Lista vazia é inconclusiva: não marque ausências a partir dela. Só uma leitura completa
    // com ao menos uma conta prova que as demais deixaram de existir.
    if (page.complete() && !page.items().isEmpty()) {
      markMissingUnavailable(connectionId, seenHashes);
    }
    return new AccountImportResult(page.items().size(), billsReadFailed);
  }

  private void markMissingUnavailable(UUID connectionId, List<byte[]> seenHashes) {
    for (FinancialAccount account :
        accountRepository.findByConnectionIdOrderByCreatedAtAsc(connectionId)) {
      if (account.getStatus() == AccountStatus.UNAVAILABLE
          || account.getStatus() == AccountStatus.INACTIVE
          || account.getExternalAccountIdHash() == null) {
        continue;
      }
      boolean seen =
          seenHashes.stream()
              .anyMatch(hash -> hmacService.matches(hash, account.getExternalAccountIdHash()));
      if (!seen) {
        account.markUnavailable();
        accountRepository.save(account);
      }
    }
  }

  private boolean upsert(
      UUID userId,
      UUID connectionId,
      PluggyModels.PluggyAccount imported,
      String institutionName,
      Instant now,
      String apiKey,
      boolean complete,
      boolean openFinance) {
    byte[] externalHash = hmacService.externalIdHash("pluggy", imported.externalId());
    FinancialAccount account =
        accountRepository
            .findByConnectionIdAndExternalAccountIdHash(connectionId, externalHash)
            .orElseGet(
                () ->
                    FinancialAccount.imported(
                        userId,
                        connectionId,
                        mapType(imported.type()),
                        imported.subtype(),
                        imported.currency()));

    account.updateSubtype(imported.subtype());
    byte[] externalEnc =
        cryptoService.encrypt(
            imported.externalId(),
            new CryptoContext(userId, ACCOUNT_TABLE, "external_account_id", account.getId()));
    byte[] institutionEnc =
        institutionName == null || institutionName.isBlank()
            ? null
            : cryptoService.encrypt(
                institutionName,
                new CryptoContext(userId, ACCOUNT_TABLE, "institution_name", account.getId()));
    byte[] aliasEnc =
        imported.name() == null || imported.name().isBlank()
            ? null
            : cryptoService.encrypt(
                imported.name(),
                new CryptoContext(userId, ACCOUNT_TABLE, "alias", account.getId()));
    byte[] balanceEnc =
        imported.balance() == null
            ? null
            : cryptoService.encrypt(
                imported.balance().toPlainString(),
                new CryptoContext(userId, ACCOUNT_TABLE, "balance", account.getId()));

    account.applyImported(
        externalEnc, externalHash, institutionEnc, aliasEnc, balanceEnc, now, AccountStatus.ACTIVE);
    if (imported.hasReservedBalance() != null) {
      account.applyReservedBalanceMetadata(imported.hasReservedBalance(), now);
    } else {
      account.applyReservedBalanceCheckedAt(now);
    }
    accountRepository.save(account);

    upsertReservedBalances(
        userId, connectionId, account, imported, now, complete, openFinance, apiKey);

    if (account.getType() == AccountType.CREDIT) {
      BillRead read = loadBills(apiKey, imported.externalId());
      upsertCardProfile(userId, account.getId(), imported, read.bills());
      // O resultado é gravado por cartão: outro cartão da mesma conexão pode ter lido com sucesso.
      cardBillQualityPort.record(userId, connectionId, account.getId(), read.failed());
      if (!read.bills().isEmpty()) {
        eventPublisher.publishEvent(
            new CardBillsFetchedEvent(userId, account.getId(), read.bills()));
      }
      return read.failed();
    }
    return false;
  }

  private void upsertReservedBalances(
      UUID userId,
      UUID connectionId,
      FinancialAccount account,
      PluggyModels.PluggyAccount imported,
      Instant now,
      boolean complete,
      boolean openFinance,
      String apiKey) {
    List<PluggyModels.PluggyReservedBalance> importedList =
        imported.reservedBalances() == null ? List.of() : imported.reservedBalances();
    if (Boolean.TRUE.equals(imported.hasReservedBalance())
        && importedList.isEmpty()
        && openFinance) {
      importedList = loadReservedBalances(apiKey, imported.externalId());
    }
    List<byte[]> seenHashes = new ArrayList<>();
    for (int index = 0; index < importedList.size(); index++) {
      PluggyModels.PluggyReservedBalance importedBalance = importedList.get(index);
      String identification =
          importedBalance.identification() == null || importedBalance.identification().isBlank()
              ? fallbackIdentification(importedBalance.name(), index)
              : importedBalance.identification();
      byte[] identificationHash = hmacService.hmac("reserved-balance", identification);
      seenHashes.add(identificationHash);
      ReservedBalance reserved =
          reservedBalanceRepository
              .findByUserIdAndAccountIdAndProviderIdentificationHash(
                  userId, account.getId(), identificationHash)
              .orElseGet(
                  () ->
                      new ReservedBalance(
                          userId, account.getId(), connectionId, identificationHash));

      byte[] identificationEnc =
          cryptoService.encrypt(
              identification,
              new CryptoContext(
                  userId, RESERVED_BALANCE_TABLE, "provider_identification", reserved.getId()));
      byte[] nameEnc =
          importedBalance.name() == null || importedBalance.name().isBlank()
              ? null
              : cryptoService.encrypt(
                  importedBalance.name(),
                  new CryptoContext(
                      userId, RESERVED_BALANCE_TABLE, "provider_name", reserved.getId()));
      String currency =
          importedBalance.currency() == null || importedBalance.currency().length() != 3
              ? account.getCurrency()
              : importedBalance.currency().toUpperCase(java.util.Locale.ROOT);
      BigDecimal amount =
          importedBalance.amount() == null ? BigDecimal.ZERO : importedBalance.amount();
      byte[] amountEnc =
          cryptoService.encrypt(
              Money.plain(amount),
              new CryptoContext(userId, RESERVED_BALANCE_TABLE, "amount", reserved.getId()));
      byte[] detailsEnc =
          importedBalance.detailsJson() == null
              ? null
              : cryptoService.encrypt(
                  importedBalance.detailsJson(),
                  new CryptoContext(userId, RESERVED_BALANCE_TABLE, "details", reserved.getId()));

      reserved.apply(
          identificationEnc, nameEnc, currency, amountEnc, detailsEnc, clock.today(), now);
      reservedBalanceRepository.save(reserved);
    }

    // Lista vazia com hasReservedBalance=true é lacuna do provedor: preserva o que já existe.
    // Campo nulo também é desconhecido: não remove reservas existentes sem leitura explícita.
    Boolean flag = imported.hasReservedBalance();
    boolean markMissing =
        complete && (flag != null ? (!importedList.isEmpty() || !flag) : !importedList.isEmpty());
    if (markMissing) {
      for (ReservedBalance existing :
          reservedBalanceRepository.findByUserIdAndAccountIdAndRemovedAtIsNullOrderByCreatedAtAsc(
              userId, account.getId())) {
        boolean seen =
            seenHashes.stream()
                .anyMatch(
                    hash -> hmacService.matches(hash, existing.getProviderIdentificationHash()));
        if (!seen) {
          existing.markRemoved(now);
          reservedBalanceRepository.save(existing);
        }
      }
    }
  }

  private List<PluggyModels.PluggyReservedBalance> loadReservedBalances(
      String apiKey, String accountId) {
    try {
      return dataClient.listReservedBalances(apiKey, accountId);
    } catch (PluggyException exception) {
      // O endpoint dedicado é opcional e pode não estar disponível para o conector.
      // O inline de /accounts continua sendo a fonte principal.
      LOG.warn(
          "Saldos reservados: endpoint dedicado indisponível tipo={}",
          exception.getClass().getSimpleName());
      return List.of();
    }
  }

  private static String fallbackIdentification(String name, int index) {
    String base = name == null || name.isBlank() ? "reserva" : name.strip();
    return base + "|" + index;
  }

  private void upsertCardProfile(
      UUID userId,
      UUID accountId,
      PluggyModels.PluggyAccount imported,
      List<PluggyModels.PluggyBill> bills) {
    JsonNode creditData = imported.creditData();
    Integer providerClosing = dayOrNull(creditData, "balanceCloseDate");
    Integer providerDue = dayOrNull(creditData, "balanceDueDate");
    CardProfile existing =
        cardProfileRepository.findByAccountIdAndUserId(accountId, userId).orElse(null);

    // Alguns conectores não enviam o fechamento em creditData, mas Bills trazem a data. Inferir
    // apenas quando o ciclo pode ser atualizado pelo provedor; configuração do usuário prevalece.
    if ((existing == null || existing.getSource() != CardProfileSource.USER)
        && (providerClosing == null || providerDue == null)) {
      InferredCycle inferred = inferCycleFromBills(bills);
      if (providerClosing == null) {
        providerClosing = inferred.closingDay();
      }
      if (providerDue == null) {
        providerDue = inferred.dueDay();
      }
    }

    BigDecimal limit = decimal(creditData, "creditLimit");
    BigDecimal availableLimit = decimal(creditData, "availableCreditLimit");
    String last4 = lastFour(imported.number());
    boolean hasDeclaredMetadata =
        creditData != null
            && !creditData.isMissingNode()
            && !creditData.isNull()
            && (limit != null
                || availableLimit != null
                || text(creditData, "brand") != null
                || text(creditData, "level") != null
                || last4 != null);

    // Sem ciclo e sem metadados não há o que representar. Com limites e bandeira, o perfil existe
    // apenas como metadado: o cartão continua sem ciclo e não gera faturas.
    if (existing == null
        && (providerClosing == null || providerDue == null)
        && !hasDeclaredMetadata) {
      return;
    }

    CardProfile profile =
        existing == null
            ? new CardProfile(
                userId,
                accountId,
                providerClosing != null && providerDue != null ? providerClosing : null,
                providerClosing != null && providerDue != null ? providerDue : null,
                CardProfileSource.PROVIDER)
            : existing;
    if (profile.getSource() != CardProfileSource.USER
        && providerClosing != null
        && providerDue != null) {
      profile.applyProviderCycle(providerClosing, providerDue);
    }

    // Limite informado pelo titular é uma correção local e prevalece sobre a sincronização
    // posterior; o ciclo já segue a mesma precedência acima.
    if (limit != null && profile.getCreditLimitSource() != CardProfileSource.USER) {
      profile.updateCreditLimit(
          cryptoService.encrypt(
              limit.toPlainString(),
              new CryptoContext(userId, CARD_TABLE, "credit_limit", profile.getId())),
          CardProfileSource.PROVIDER);
    }
    profile.updateProviderMetadata(
        text(creditData, "brand"),
        text(creditData, "level"),
        last4 == null
            ? null
            : cryptoService.encrypt(
                last4, new CryptoContext(userId, CARD_TABLE, "last4", profile.getId())),
        availableLimit == null
            ? null
            : cryptoService.encrypt(
                availableLimit.toPlainString(),
                new CryptoContext(userId, CARD_TABLE, "available_credit_limit", profile.getId())));
    if (profile.getCreditBalanceEnc() == null) {
      profile.updateCreditBalance(
          cryptoService.encrypt(
              "0.00", new CryptoContext(userId, CARD_TABLE, "credit_balance", profile.getId())));
    }
    cardProfileRepository.save(profile);
  }

  private static String lastFour(String number) {
    if (number == null || number.isBlank()) {
      return null;
    }
    String digits = number.replaceAll("\\D", "");
    if (digits.length() >= 4) {
      return digits.substring(digits.length() - 4);
    }
    return number.trim();
  }

  private static String text(JsonNode node, String field) {
    if (node == null || node.isMissingNode() || node.isNull()) {
      return null;
    }
    String value = node.path(field).asString(null);
    if (value == null || value.isBlank()) {
      return null;
    }
    String normalized = value.trim().toUpperCase(java.util.Locale.ROOT);
    return normalized.length() <= 32 ? normalized : normalized.substring(0, 32);
  }

  /**
   * Lê as Bills do cartão e informa se a leitura falhou.
   *
   * <p>A falha não interrompe a importação de contas; o produto de cartões registra a leitura
   * parcial e a última Bill persistida continua sendo a evidência conhecida.
   */
  private BillRead loadBills(String apiKey, String externalAccountId) {
    try {
      return new BillRead(dataClient.listBills(apiKey, externalAccountId), false);
    } catch (RuntimeException exception) {
      LOG.warn(
          "Não foi possível ler as faturas do cartão a partir do provedor: {}",
          exception.getClass().getSimpleName());
      return new BillRead(List.of(), true);
    }
  }

  private record BillRead(List<PluggyModels.PluggyBill> bills, boolean failed) {}

  /**
   * Infere o ciclo pela ocorrência mais frequente entre as últimas Bills.
   *
   * <p>Falhas de leitura já foram tratadas em {@link #loadBills}; aqui a lista pode estar vazia.
   */
  private static InferredCycle inferCycleFromBills(List<PluggyModels.PluggyBill> bills) {
    List<LocalDate> closings =
        bills.stream()
            .map(PluggyModels.PluggyBill::closingDate)
            .filter(Objects::nonNull)
            .sorted(Comparator.reverseOrder())
            .limit(MAX_CYCLE_BILLS)
            .toList();
    List<LocalDate> dues =
        bills.stream()
            .map(PluggyModels.PluggyBill::dueDate)
            .filter(Objects::nonNull)
            .sorted(Comparator.reverseOrder())
            .limit(MAX_CYCLE_BILLS)
            .toList();
    return new InferredCycle(modeDay(closings), modeDay(dues));
  }

  private static Integer modeDay(List<LocalDate> dates) {
    if (dates.isEmpty()) {
      return null;
    }
    Map<Integer, Long> counts = new LinkedHashMap<>();
    for (LocalDate date : dates) {
      counts.merge(date.getDayOfMonth(), 1L, Long::sum);
    }
    int bestDay = dates.getFirst().getDayOfMonth();
    long bestCount = -1;
    for (Map.Entry<Integer, Long> entry : counts.entrySet()) {
      if (entry.getValue() > bestCount) {
        bestCount = entry.getValue();
        bestDay = entry.getKey();
      }
    }
    return bestDay;
  }

  private record InferredCycle(Integer closingDay, Integer dueDay) {
    private static final InferredCycle EMPTY = new InferredCycle(null, null);
  }

  private static AccountType mapType(String type) {
    if (type == null || type.isBlank()) {
      return AccountType.UNKNOWN;
    }
    return switch (type.trim().toUpperCase(java.util.Locale.ROOT)) {
      case "BANK" -> AccountType.BANK;
      case "CREDIT" -> AccountType.CREDIT;
      case "CASH" -> AccountType.CASH;
      case "WALLET" -> AccountType.WALLET;
      default -> AccountType.UNKNOWN;
    };
  }

  private static Integer dayOrNull(JsonNode creditData, String field) {
    if (creditData == null || creditData.isMissingNode() || creditData.isNull()) {
      return null;
    }
    String text = creditData.path(field).asString(null);
    if (text == null || text.isBlank()) {
      return null;
    }
    try {
      return LocalDate.parse(text).getDayOfMonth();
    } catch (RuntimeException exception) {
      try {
        return Instant.parse(text).atZone(ZoneId.of("America/Sao_Paulo")).getDayOfMonth();
      } catch (RuntimeException ignored) {
        return null;
      }
    }
  }

  private static BigDecimal decimal(JsonNode node, String field) {
    if (node == null || node.isMissingNode() || node.isNull()) {
      return null;
    }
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
      return new BigDecimal(text);
    } catch (NumberFormatException exception) {
      return null;
    }
  }
}
