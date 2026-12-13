package com.deltafinance.integrations.infrastructure;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Leitura de dados no provedor.
 *
 * <p>Endpoints usados: {@code GET /items/{id}}, {@code GET /accounts?itemId}, {@code GET
 * /bills?accountId} e {@code GET /v2/transactions} com cursor. Em transações a API usa {@code
 * dateFrom}/{@code dateTo} e o {@code next} é uma query string; não envie {@code pageSize} (a API
 * recusa com 400 e usa 500 por padrão). Nenhuma resposta bruta é propagada ao cliente; erros são
 * sanitizados.
 */
@Component
public class PluggyDataClient {

  private static final Logger LOG = LoggerFactory.getLogger(PluggyDataClient.class);
  private static final int PAGE_SIZE = 500;
  private static final int MAX_PAGES = 100;

  private final RestClient restClient;
  private final JsonMapper jsonMapper;
  private final PluggyRateLimiter rateLimiter;

  public PluggyDataClient(
      RestClient pluggyRestClient, JsonMapper jsonMapper, PluggyRateLimiter rateLimiter) {
    this.restClient = pluggyRestClient;
    this.jsonMapper = jsonMapper;
    this.rateLimiter = rateLimiter;
  }

  public PluggyModels.PluggyItem getItem(String apiKey, String itemId) {
    JsonNode node = getJson("/items/{id}", itemId, new LinkedMultiValueMap<>(), apiKey);
    String institutionName = node.path("connector").path("name").asString(null);
    if (institutionName == null || institutionName.isBlank()) {
      institutionName = node.path("institution").asString(null);
    }
    return new PluggyModels.PluggyItem(
        node.path("id").asString(itemId),
        node.path("status").asString(null),
        PluggyModels.instant(node, "consentExpiresAt"),
        PluggyModels.instant(node, "lastUpdatedAt"),
        PluggyModels.instant(node, "nextAutoSyncAt"),
        institutionName,
        node.path("error").path("code").asString(null),
        textList(node.path("products")),
        PluggyModels.instant(node, "resourcesCollectedAt"),
        booleanOrNull(node.path("hasResourcesPendingAuthorization")),
        node.path("connector").path("isOpenFinance").asBoolean(false),
        node.has("consentExpiresAt"),
        node.has("nextAutoSyncAt"));
  }

  /** Recursos declarados pela instituição para um item Open Finance. */
  public PluggyModels.PluggyItemResourcePage listItemResources(String apiKey, String itemId) {
    List<PluggyModels.PluggyItemResource> resources = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    boolean truncated = false;
    while (page <= totalPages) {
      if (page > MAX_PAGES) {
        truncated = true;
        break;
      }
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/items/{id}/resources", itemId, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de recursos inválida.");
      }
      for (JsonNode node : results) {
        resources.add(
            new PluggyModels.PluggyItemResource(
                node.path("resourceId").asString(null),
                upper(node.path("type").asString(null)),
                upper(node.path("status").asString(null))));
      }
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        truncated = true;
        break;
      }
      page++;
    }
    return new PluggyModels.PluggyItemResourcePage(resources, !truncated);
  }

  /** Posições de investimento de um item; paginado por page/pageSize. */
  public PluggyModels.PluggyInvestmentPage listInvestments(String apiKey, String itemId) {
    List<PluggyModels.PluggyInvestment> investments = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    boolean truncated = false;
    while (page <= totalPages) {
      if (page > MAX_PAGES) {
        truncated = true;
        break;
      }
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("itemId", itemId);
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/investments", null, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de investimentos inválida.");
      }
      for (JsonNode node : results) {
        String externalId = node.path("id").asString(null);
        if (externalId == null || externalId.isBlank()) {
          continue;
        }
        investments.add(
            new PluggyModels.PluggyInvestment(
                externalId,
                node.path("name").asString(null),
                node.path("code").asString(null),
                node.path("isin").asString(null),
                node.path("owner").asString(null),
                upper(node.path("type").asString("OTHER")),
                upper(node.path("subtype").asString(null)),
                upper(node.path("status").asString(null)),
                firstText(node, "currencyCode", "currency", "BRL"),
                PluggyModels.decimal(node, "quantity"),
                PluggyModels.decimal(node, "value"),
                PluggyModels.decimal(node, "amount"),
                PluggyModels.decimal(node, "balance"),
                PluggyModels.decimal(node, "amountOriginal"),
                PluggyModels.decimal(node, "amountProfit"),
                PluggyModels.decimal(node, "amountWithdrawal"),
                PluggyModels.decimal(node, "taxes"),
                PluggyModels.decimal(node, "taxes2"),
                PluggyModels.decimal(node, "rate"),
                upper(node.path("rateType").asString(null)),
                PluggyModels.decimal(node, "fixedAnnualRate"),
                PluggyModels.decimal(node, "lastMonthRate"),
                PluggyModels.decimal(node, "annualRate"),
                PluggyModels.decimal(node, "lastTwelveMonthsRate"),
                PluggyModels.civilDate(node, "date"),
                PluggyModels.civilDate(node, "purchaseDate"),
                PluggyModels.civilDate(node, "dueDate"),
                PluggyModels.civilDate(node, "gracePeriodDate"),
                PluggyModels.instant(node, "updatedAt"),
                node.path("institution").isObject()
                    ? node.path("institution").path("name").asString(null)
                    : node.path("institution").asString(null),
                node.path("issuer").asString(null)));
      }
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        truncated = true;
        break;
      }
      page++;
    }
    return new PluggyModels.PluggyInvestmentPage(investments, !truncated);
  }

  /** Movimentações de um investimento; paginado por page/pageSize. */
  public PluggyModels.PluggyInvestmentTransactionPage listInvestmentTransactions(
      String apiKey, String investmentId) {
    List<PluggyModels.PluggyInvestmentTransaction> transactions = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    boolean truncated = false;
    while (page <= totalPages) {
      if (page > MAX_PAGES) {
        truncated = true;
        break;
      }
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/investments/{id}/transactions", investmentId, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de transações de investimento inválida.");
      }
      for (JsonNode node : results) {
        transactions.add(
            new PluggyModels.PluggyInvestmentTransaction(
                node.path("id").asString(null),
                upper(node.path("type").asString(null)),
                upper(node.path("movementType").asString(null)),
                PluggyModels.civilDate(node, "tradeDate"),
                PluggyModels.civilDate(node, "date"),
                PluggyModels.decimal(node, "quantity"),
                PluggyModels.decimal(node, "value"),
                PluggyModels.decimal(node, "amount"),
                PluggyModels.decimal(node, "netAmount"),
                node.path("description").asString(null),
                node.path("brokerageNumber").asString(null),
                node.path("expenses")));
      }
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        truncated = true;
        break;
      }
      page++;
    }
    return new PluggyModels.PluggyInvestmentTransactionPage(transactions, !truncated);
  }

  public PluggyModels.PluggyAccountPage listAccounts(String apiKey, String itemId) {
    List<PluggyModels.PluggyAccount> accounts = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    boolean truncated = false;
    while (page <= totalPages) {
      if (page > MAX_PAGES) {
        truncated = true;
        break;
      }
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("itemId", itemId);
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/accounts", null, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de contas inválida.");
      }
      for (JsonNode node : results) {
        String externalId = node.path("id").asString(null);
        if (externalId == null || externalId.isBlank()) {
          continue;
        }
        String type = node.path("type").asString("UNKNOWN");
        JsonNode bankData = node.path("bankData");
        accounts.add(
            new PluggyModels.PluggyAccount(
                externalId,
                type == null || type.isBlank()
                    ? "UNKNOWN"
                    : type.trim().toUpperCase(java.util.Locale.ROOT),
                node.path("subtype").asString(null),
                node.path("name").asString(null),
                node.path("number").asString(null),
                PluggyModels.decimal(node, "balance"),
                node.path("currencyCode").asString("BRL"),
                node.path("creditData"),
                booleanOrNull(bankData.path("hasReservedBalance")),
                reservedBalances(bankData.path("reservedBalances"))));
      }
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        truncated = true;
        break;
      }
      page++;
    }
    return new PluggyModels.PluggyAccountPage(accounts, !truncated);
  }

  /**
   * Fallback para o endpoint dedicado de saldos reservados (Open Finance).
   *
   * <p>O inline de {@code /accounts} é a fonte principal. Este método só é chamado quando {@code
   * hasReservedBalance=true}, a lista inline veio vazia e o item é Open Finance; conectores
   * MeuPluggy não expõem o endpoint dedicado.
   */
  public List<PluggyModels.PluggyReservedBalance> listReservedBalances(
      String apiKey, String accountId) {
    List<PluggyModels.PluggyReservedBalance> result = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    while (page <= totalPages && page <= MAX_PAGES) {
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/accounts/{id}/reserved-balances", accountId, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        results = root.path("data");
      }
      if (!results.isArray()) {
        results = root.path("reservedBalances");
      }
      if (!results.isArray()) {
        throw new PluggyException("Resposta de saldos reservados inválida.");
      }
      result.addAll(reservedBalances(results));
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        break;
      }
      page++;
    }
    return result;
  }

  /**
   * Lê as reservas de uma conta. O total é a soma das faixas de remuneração; o JSON bruto fica
   * guardado para exibição futura de remuneração.
   */
  private static List<PluggyModels.PluggyReservedBalance> reservedBalances(JsonNode node) {
    if (!node.isArray()) {
      return List.of();
    }
    List<PluggyModels.PluggyReservedBalance> result = new ArrayList<>();
    for (JsonNode reserved : node) {
      JsonNode amounts = reserved.path("availableAmounts");
      BigDecimal total = BigDecimal.ZERO;
      String currency = null;
      if (amounts.isArray()) {
        for (JsonNode amount : amounts) {
          BigDecimal value = PluggyModels.decimal(amount, "amount");
          if (value != null) {
            total = total.add(value);
          }
          if (currency == null) {
            currency = amount.path("currencyCode").asString(null);
          }
        }
      }
      result.add(
          new PluggyModels.PluggyReservedBalance(
              reserved.path("name").asString(null),
              reserved.path("identification").asString(null),
              total,
              currency,
              amounts.isArray() ? amounts.toString() : null));
    }
    return result;
  }

  /**
   * Faturas oficiais de um cartão.
   *
   * <p>Além de inferir o ciclo quando {@code creditData.balanceCloseDate} falta, as Bills são
   * persistidas como referência de conciliação (total, mínimo, vencimento e pagamentos oficiais). A
   * leitura continua opcional: falhas não interrompem a sincronização de contas.
   */
  public List<PluggyModels.PluggyBill> listBills(String apiKey, String accountId) {
    List<PluggyModels.PluggyBill> bills = new ArrayList<>();
    int page = 1;
    int totalPages = 1;
    while (page <= totalPages && page <= MAX_PAGES) {
      MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
      params.add("accountId", accountId);
      params.add("pageSize", String.valueOf(PAGE_SIZE));
      params.add("page", String.valueOf(page));
      JsonNode root = getJson("/bills", null, params, apiKey);
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de faturas inválida.");
      }
      for (JsonNode node : results) {
        bills.add(
            new PluggyModels.PluggyBill(
                node.path("id").asString(null),
                PluggyModels.civilDate(node, "billClosingDate"),
                PluggyModels.civilDate(node, "dueDate"),
                PluggyModels.decimal(node, "totalAmount"),
                PluggyModels.decimal(node, "minimumPaymentAmount"),
                // Moeda ausente não é BRL: o serviço de importação usa a moeda do cartão.
                firstText(node, "totalAmountCurrencyCode", "currencyCode", null),
                billPayments(node.path("payments")),
                billFinanceCharges(node.path("financeCharges"))));
      }
      totalPages = root.path("totalPages").asInt(1);
      if (totalPages < 1) {
        break;
      }
      page++;
    }
    return bills;
  }

  public PluggyModels.PluggyTransactionPage listTransactions(
      String apiKey, String accountId, LocalDate from, String after) {
    List<PluggyModels.PluggyTransaction> transactions = new ArrayList<>();
    boolean missingId = false;
    String cursor = after;
    String next = null;
    for (int page = 0; page < MAX_PAGES; page++) {
      JsonNode root;
      if (next == null || next.isBlank()) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("accountId", accountId);
        if (from != null) {
          // A API v2 usa dateFrom/dateTo; "from" era ignorado e fazia cada sincronização
          // percorrer todo o histórico disponível.
          params.add("dateFrom", from.toString());
        }
        if (cursor != null && !cursor.isBlank()) {
          params.add("after", cursor);
        }
        root = getJson("/v2/transactions", null, params, apiKey);
      } else {
        // "next" já é a query completa do próximo lote. Reutilizá-la como recebida preserva
        // filtros e o formato de continuação sem reconstruir o cursor manualmente.
        root = getJsonWithQuery("/v2/transactions", next, apiKey);
      }
      JsonNode results = root.isArray() ? root : root.path("results");
      if (!results.isArray()) {
        throw new PluggyException("Resposta de transações inválida.");
      }
      for (JsonNode node : results) {
        String externalId = node.path("id").asString(null);
        if (externalId == null || externalId.isBlank()) {
          missingId = true;
          continue;
        }
        JsonNode cardMetadata = node.path("creditCardMetadata");
        transactions.add(
            new PluggyModels.PluggyTransaction(
                externalId,
                node.path("accountId").asString(accountId),
                node.path("description").asString(null),
                PluggyModels.decimal(node, "amount"),
                PluggyModels.decimal(node, "amountInAccountCurrency"),
                PluggyModels.date(node, "date"),
                node.path("status").asString(null),
                node.path("category").asString(null),
                node.path("type").asString(null),
                node.path("currencyCode").asString("BRL"),
                node.path("operationType").asString(null),
                node.path("providerId").asString(null),
                cardMetadata.path("billId").asString(null),
                PluggyModels.civilDate(cardMetadata, "billClosingDate"),
                cardMetadata));
      }
      next = root.path("next").asString(null);
      if (next == null || next.isBlank()) {
        break;
      }
      if (!isValidNextQuery(next)) {
        // Cursor ilegível: interrompe como leitura inconclusiva, sem marcar ausências.
        break;
      }
    }
    return new PluggyModels.PluggyTransactionPage(
        transactions, next, !missingId && (next == null || next.isBlank()));
  }

  private static boolean isValidNextQuery(String rawQuery) {
    // A continuação documentada pela Pluggy é uma query string iniciada por "?". Valores que não
    // seguem esse formato são tratados como cursor ilegível.
    if (!rawQuery.startsWith("?")) {
      return false;
    }
    try {
      URI.create("/v2/transactions" + rawQuery);
      return true;
    } catch (IllegalArgumentException exception) {
      return false;
    }
  }

  private JsonNode getJson(
      String path, String itemId, MultiValueMap<String, String> params, String apiKey) {
    String uri =
        UriComponentsBuilder.fromPath(path)
            .queryParams(params)
            .buildAndExpand(itemId == null ? java.util.Map.of() : java.util.Map.of("id", itemId))
            .toUriString();
    return executeGet(path, uri, apiKey);
  }

  private JsonNode getJsonWithQuery(String path, String rawQuery, String apiKey) {
    String query =
        rawQuery == null || rawQuery.isBlank()
            ? ""
            : rawQuery.startsWith("?") ? rawQuery : "?" + rawQuery;
    return executeGet(path, path + query, apiKey);
  }

  private JsonNode executeGet(String path, String uri, String apiKey) {
    String endpoint = endpointKey(path);
    rateLimiter.acquire(endpoint);
    try {
      String body =
          restClient
              .get()
              .uri(URI.create(uri))
              .header("X-API-KEY", apiKey)
              .accept(MediaType.APPLICATION_JSON)
              .retrieve()
              .body(String.class);
      if (body == null || body.isBlank()) {
        throw new PluggyException("Resposta vazia do provedor.");
      }
      rateLimiter.onSuccess(endpoint);
      return jsonMapper.readTree(body);
    } catch (RestClientResponseException exception) {
      int status = exception.getStatusCode().value();
      // Diagnóstico sanitizado: endpoint e status apenas, nunca corpo ou credenciais.
      LOG.warn("Falha do provedor: endpoint={} status={}", endpoint, status);
      // 400/404 em /items/{id} significa itemId malformado ou inexistente para
      // esta aplicação Meu Pluggy — não é indisponibilidade do provedor.
      if (path.startsWith("/items/") && (status == 400 || status == 404)) {
        throw new PluggyItemInvalidException();
      }
      if (status == 401 || status == 403) {
        throw new PluggyUnauthorizedException();
      }
      if (status == 429) {
        Duration retryAfter = retryAfter(exception);
        rateLimiter.onRateLimited(endpoint, retryAfter);
        throw new PluggyRateLimitedException(retryAfter);
      }
      rateLimiter.onTransientFailure(endpoint);
      throw new PluggyException("Provedor indisponível.", exception);
    } catch (RestClientException exception) {
      rateLimiter.onTransientFailure(endpoint);
      LOG.warn(
          "Falha de comunicação com o provedor: endpoint={} tipo={}",
          endpoint,
          exception.getClass().getSimpleName());
      throw new PluggyException("Falha de comunicação com o provedor.", exception);
    } catch (RuntimeException exception) {
      if (exception instanceof PluggyException pluggyException) {
        throw pluggyException;
      }
      throw new PluggyException("Resposta inválida do provedor.", exception);
    }
  }

  private static List<PluggyModels.PluggyBillPayment> billPayments(JsonNode node) {
    if (node == null || !node.isArray()) {
      return List.of();
    }
    List<PluggyModels.PluggyBillPayment> payments = new ArrayList<>();
    for (JsonNode payment : node) {
      BigDecimal amount = PluggyModels.decimal(payment, "amount");
      LocalDate paymentDate = PluggyModels.civilDate(payment, "paymentDate");
      if (amount == null || paymentDate == null) {
        continue;
      }
      payments.add(
          new PluggyModels.PluggyBillPayment(
              payment.path("id").asString(null),
              paymentDate,
              amount,
              payment.path("paymentMode").asString(null),
              payment.path("valueType").asString(null),
              // Sem moeda explícita, a importação usa a moeda da Bill/cartão, nunca BRL presumido.
              firstText(payment, "currencyCode", "totalAmountCurrencyCode", null)));
    }
    return payments;
  }

  private static List<PluggyModels.PluggyBillFinanceCharge> billFinanceCharges(JsonNode node) {
    if (node == null || !node.isArray()) {
      return List.of();
    }
    List<PluggyModels.PluggyBillFinanceCharge> charges = new ArrayList<>();
    for (JsonNode charge : node) {
      BigDecimal amount = PluggyModels.decimal(charge, "amount");
      if (amount == null) {
        continue;
      }
      charges.add(
          new PluggyModels.PluggyBillFinanceCharge(
              charge.path("id").asString(null),
              charge.path("type").asString(null),
              amount,
              firstText(charge, "currencyCode", "totalAmountCurrencyCode", null)));
    }
    return charges;
  }

  private static String firstText(JsonNode node, String first, String second, String fallback) {
    String value = node.path(first).asString(null);
    if (value == null || value.isBlank()) {
      value = node.path(second).asString(null);
    }
    return value == null || value.isBlank()
        ? fallback
        : value.trim().toUpperCase(java.util.Locale.ROOT);
  }

  private static String upper(String value) {
    return value == null || value.isBlank()
        ? null
        : value.trim().toUpperCase(java.util.Locale.ROOT);
  }

  private static List<String> textList(JsonNode node) {
    if (node == null || !node.isArray()) {
      return List.of();
    }
    List<String> values = new ArrayList<>();
    for (JsonNode item : node) {
      String value = item.asString(null);
      if (value != null && !value.isBlank()) {
        values.add(value.trim().toUpperCase(java.util.Locale.ROOT));
      }
    }
    return List.copyOf(values);
  }

  private static Boolean booleanOrNull(JsonNode node) {
    return node == null || node.isMissingNode() || node.isNull() ? null : node.asBoolean();
  }

  private static String endpointKey(String path) {
    if (path.startsWith("/items/") && path.endsWith("/resources")) {
      return "item-resources";
    }
    if (path.startsWith("/items/")) {
      return "items";
    }
    if (path.startsWith("/accounts")) {
      return "accounts";
    }
    if (path.startsWith("/bills")) {
      return "bills";
    }
    if (path.startsWith("/investments/") && path.endsWith("/transactions")) {
      return "investment-transactions";
    }
    if (path.startsWith("/investments")) {
      return "investments";
    }
    if (path.startsWith("/v2/transactions")) {
      return "transactions";
    }
    return path;
  }

  private static Duration retryAfter(RestClientResponseException exception) {
    HttpHeaders headers = exception.getResponseHeaders();
    if (headers == null) {
      return Duration.ofSeconds(60);
    }
    String retryAfter = headers.getFirst("Retry-After");
    if (retryAfter != null) {
      try {
        return Duration.ofSeconds(Math.max(1, Long.parseLong(retryAfter)));
      } catch (NumberFormatException ignored) {
        // usa o padrão
      }
    }
    String reset = headers.getFirst("RateLimit-Reset");
    if (reset != null) {
      try {
        long seconds = Long.parseLong(reset) - java.time.Instant.now().getEpochSecond();
        return Duration.ofSeconds(Math.max(1, seconds));
      } catch (NumberFormatException ignored) {
        // usa o padrão
      }
    }
    return Duration.ofSeconds(60);
  }
}
