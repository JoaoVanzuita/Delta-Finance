package com.deltafinance.transactions.application;

import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.sql.SQLTimeoutException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.stereotype.Service;

/**
 * Consulta global de transações sobre a projeção HMAC.
 *
 * <p>Termos são combinados com AND. A consulta usa {@code EXISTS} por termo/versão, filtros
 * estruturados em {@code transaction} e ordenação {@code posted_on DESC, id DESC}. Nunca usa {@code
 * LIKE} em texto claro nem carrega todo o histórico sem limite.
 */
@Service
public class TransactionSearchQueryService {

  private static final LocalDate MIN_POSTED_ON = LocalDate.of(1, 1, 1);
  private static final LocalDate MAX_POSTED_ON = LocalDate.of(9999, 12, 31);
  private static final int SCAN_BATCH = 500;

  private final JdbcTemplate jdbcTemplate;
  private final TransactionRepository transactionRepository;
  private final TransactionViewAssembler viewAssembler;
  private final SearchIndexStateService stateService;
  private final IndexHmacService hmacService;
  private final EncryptedValueReader encryptedValueReader;
  private final SearchRateLimiter rateLimiter;
  private final SearchProperties properties;
  private final TransactionMatchingService matchingService;

  public TransactionSearchQueryService(
      JdbcTemplate jdbcTemplate,
      TransactionRepository transactionRepository,
      TransactionViewAssembler viewAssembler,
      SearchIndexStateService stateService,
      IndexHmacService hmacService,
      EncryptedValueReader encryptedValueReader,
      SearchRateLimiter rateLimiter,
      SearchProperties properties,
      TransactionMatchingService matchingService) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionRepository = transactionRepository;
    this.viewAssembler = viewAssembler;
    this.stateService = stateService;
    this.hmacService = hmacService;
    this.encryptedValueReader = encryptedValueReader;
    this.rateLimiter = rateLimiter;
    this.properties = properties;
    this.matchingService = matchingService;
  }

  public record SearchResult(
      List<TransactionView> items,
      String nextCursor,
      boolean hasMore,
      long total,
      SearchCoverage coverage) {}

  public SearchResult search(UUID userId, PageRequest pageRequest, SearchCriteria criteria) {
    return search(userId, pageRequest, criteria, false);
  }

  public SearchResult search(
      UUID userId, PageRequest pageRequest, SearchCriteria criteria, boolean toConfirm) {
    if (criteria.terms().isEmpty()) {
      throw new ValidationException("q", "Informe um termo de busca.");
    }
    java.util.Set<UUID> reviewable =
        toConfirm ? matchingService.reviewableTransactionIds(userId) : null;
    if (reviewable != null && reviewable.isEmpty()) {
      SearchCoverage coverage = admit(userId);
      return new SearchResult(List.of(), null, false, 0, coverage);
    }
    SearchCoverage coverage = admit(userId);
    FilterSql filter = buildFilter(userId, criteria, reviewable);
    boolean amountRange = criteria.minAmount() != null || criteria.maxAmount() != null;
    if (amountRange) {
      return searchWithAmountRange(userId, pageRequest, criteria, filter, coverage);
    }

    long total = count(filter);
    Cursor cursor = decode(pageRequest.cursor());
    String pageSql =
        filter.sql() + cursorCondition(cursor) + " order by t.posted_on desc, t.id desc limit ?";
    List<Object> args = new ArrayList<>(filter.args());
    addCursorArgs(args, cursor);
    args.add(pageRequest.limit() + 1);
    List<IdRow> rows = queryIds(pageSql, args);
    return page(userId, rows, pageRequest.limit(), total, coverage);
  }

  /** IDs que casam com a busca; {@code overCap} indica que há mais de {@code cap}. */
  public record MatchingIds(List<UUID> ids, boolean overCap, SearchCoverage coverage) {}

  /**
   * Conjunto de lançamentos que casam com a busca, sem paginação e sem recorte de período.
   *
   * <p>O período fica a cargo de quem soma: uma compra de cartão de outubro pode contar em
   * novembro. Devolve no máximo {@code cap + 1} IDs.
   */
  public MatchingIds matchingIds(UUID userId, SearchCriteria criteria, int cap) {
    if (criteria.terms().isEmpty()) {
      throw new ValidationException("q", "Informe um termo de busca.");
    }
    SearchCoverage coverage = admit(userId);
    FilterSql filter = buildFilter(userId, criteria.withoutPeriod());
    List<Object> args = new ArrayList<>(filter.args());
    args.add(cap + 1);
    List<UUID> ids = queryIds(filter.sql() + " limit ?", args).stream().map(IdRow::id).toList();
    return new MatchingIds(ids, ids.size() > cap, coverage);
  }

  /** Limite de requisições e disponibilidade do índice, comuns a toda consulta textual. */
  private SearchCoverage admit(UUID userId) {
    rateLimiter.check(userId);
    SearchCoverage coverage = stateService.coverage(userId);
    if (SearchCoverage.UNAVAILABLE.equals(coverage.status())) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "O índice de busca está indisponível. Tente novamente mais tarde.");
    }
    return coverage;
  }

  private SearchResult searchWithAmountRange(
      UUID userId,
      PageRequest pageRequest,
      SearchCriteria criteria,
      FilterSql filter,
      SearchCoverage coverage) {
    long candidateCount = count(filter);
    if (candidateCount > properties.getMaxAmountScan()) {
      throw new ApiException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.SEARCH_TOO_BROAD,
          "A busca é ampla demais para o filtro de valor. Refine o período ou os termos.");
    }

    List<IdRow> matched = new ArrayList<>();
    Cursor scan = null;
    while (true) {
      String sql =
          filter.sql() + cursorCondition(scan) + " order by t.posted_on desc, t.id desc limit ?";
      List<Object> args = new ArrayList<>(filter.args());
      addCursorArgs(args, scan);
      args.add(SCAN_BATCH);
      List<IdRow> batch = queryIds(sql, args);
      Map<UUID, Transaction> loaded = load(userId, batch.stream().map(IdRow::id).toList());
      for (IdRow row : batch) {
        Transaction transaction = loaded.get(row.id());
        if (transaction == null) {
          continue;
        }
        BigDecimal amount =
            encryptedValueReader.readMoney(
                userId,
                "transaction",
                "amount_effective",
                transaction.getId(),
                transaction.getAmountEffectiveEnc());
        if (withinRange(amount, criteria.minAmount(), criteria.maxAmount())) {
          matched.add(row);
        }
      }
      if (batch.size() < SCAN_BATCH) {
        break;
      }
      IdRow last = batch.getLast();
      scan = new Cursor(last.postedOn(), last.id());
    }

    Cursor cursor = decode(pageRequest.cursor());
    int start = 0;
    if (cursor != null) {
      while (start < matched.size() && isAtOrBefore(matched.get(start), cursor)) {
        start++;
      }
    }
    int end = Math.min(start + pageRequest.limit(), matched.size());
    List<IdRow> pageRows = start >= matched.size() ? List.of() : matched.subList(start, end);
    boolean hasMore = end < matched.size();
    List<TransactionView> views = assemble(userId, pageRows);
    String nextCursor =
        hasMore && !pageRows.isEmpty()
            ? encode(pageRows.getLast().postedOn(), pageRows.getLast().id())
            : null;
    return new SearchResult(views, nextCursor, hasMore, matched.size(), coverage);
  }

  private SearchResult page(
      UUID userId, List<IdRow> rows, int limit, long total, SearchCoverage coverage) {
    boolean hasMore = rows.size() > limit;
    List<IdRow> pageRows = hasMore ? rows.subList(0, limit) : rows;
    List<TransactionView> views = assemble(userId, pageRows);
    String nextCursor =
        hasMore && !pageRows.isEmpty()
            ? encode(pageRows.getLast().postedOn(), pageRows.getLast().id())
            : null;
    return new SearchResult(views, nextCursor, hasMore, total, coverage);
  }

  private List<TransactionView> assemble(UUID userId, List<IdRow> rows) {
    if (rows.isEmpty()) {
      return List.of();
    }
    Map<UUID, Transaction> loaded = load(userId, rows.stream().map(IdRow::id).toList());
    List<Transaction> ordered =
        rows.stream().map(row -> loaded.get(row.id())).filter(java.util.Objects::nonNull).toList();
    return viewAssembler.assemble(userId, ordered);
  }

  private Map<UUID, Transaction> load(UUID userId, List<UUID> ids) {
    if (ids.isEmpty()) {
      return Map.of();
    }
    Map<UUID, Transaction> map = new LinkedHashMap<>();
    for (Transaction transaction : transactionRepository.findByUserIdAndIdIn(userId, ids)) {
      map.put(transaction.getId(), transaction);
    }
    return map;
  }

  private long count(FilterSql filter) {
    String sql = filter.sql().replaceFirst("select t\\.id, t\\.posted_on", "select count(*)");
    Long value = query(sql, filter.args(), rs -> rs.next() ? rs.getLong(1) : 0L);
    return value == null ? 0 : value;
  }

  private FilterSql buildFilter(UUID userId, SearchCriteria criteria) {
    return buildFilter(userId, criteria, null);
  }

  private FilterSql buildFilter(
      UUID userId, SearchCriteria criteria, java.util.Collection<UUID> reviewable) {
    StringBuilder sql =
        new StringBuilder("select t.id, t.posted_on from transaction t where t.user_id = ?");
    List<Object> args = new ArrayList<>();
    args.add(userId);
    if (reviewable != null) {
      if (reviewable.isEmpty()) {
        sql.append(" and false");
      } else {
        sql.append(" and t.id in (");
        sql.append(String.join(",", java.util.Collections.nCopies(reviewable.size(), "?")));
        sql.append(")");
        args.addAll(reviewable);
      }
    }
    if (criteria.accountId() != null) {
      sql.append(" and t.account_id = ?");
      args.add(criteria.accountId());
    }
    if (criteria.uncategorized()) {
      sql.append(" and t.category_id is null");
    } else if (criteria.categoryId() != null) {
      sql.append(" and t.category_id = ?");
      args.add(criteria.categoryId());
    }
    TransactionStatus status = TransactionQueryService.parseStatus(criteria.status());
    if (status != null) {
      sql.append(" and t.status = ?");
      args.add(status.name());
    } else if (!TransactionQueryService.includesRemoved(criteria.status())) {
      // R4: removidas na origem só aparecem quando o titular pede todas ou esse status.
      sql.append(" and t.status <> 'SOURCE_REMOVED'");
    }
    TransactionType type = parse(TransactionType.class, criteria.type(), "type");
    if (type != null) {
      sql.append(" and t.type = ?");
      args.add(type.name());
    }
    TransactionSource source = parse(TransactionSource.class, criteria.origin(), "origin");
    if (source != null) {
      sql.append(" and t.source = ?");
      args.add(source.name());
    }
    LocalDate from = criteria.from() != null ? criteria.from() : MIN_POSTED_ON;
    LocalDate to = criteria.to() != null ? criteria.to() : MAX_POSTED_ON;
    sql.append(" and " + TransactionRepository.SQL_LIST_DATE + " between ? and ?");
    args.add(from);
    args.add(to);
    if (criteria.currency() != null && !criteria.currency().isBlank()) {
      sql.append(" and t.currency = ?");
      args.add(criteria.currency());
    }
    if (criteria.excludedFromAnalysis() != null) {
      sql.append(" and t.excluded_from_analysis = ?");
      args.add(criteria.excludedFromAnalysis());
    }
    if (criteria.tagId() != null) {
      sql.append(
          " and exists (select 1 from transaction_tag tt"
              + " where tt.user_id = t.user_id and tt.transaction_id = t.id and tt.tag_id = ?)");
      args.add(criteria.tagId());
    }

    List<Integer> versions = hmacService.availableIndexVersions(properties.getMaxIndexVersions());
    if (versions.isEmpty()) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "Nenhuma versão de chave de índice está disponível.");
    }
    for (String term : criteria.terms()) {
      appendTerm(sql, args, userId, versions, term, criteria.prefix());
    }
    return new FilterSql(userId, sql.toString(), List.copyOf(args));
  }

  private void appendTerm(
      StringBuilder sql,
      List<Object> args,
      UUID userId,
      List<Integer> versions,
      String term,
      boolean prefix) {
    boolean prefixable =
        prefix
            && term.length() >= SearchTextNormalizer.MIN_PREFIX_LENGTH
            && term.length() <= properties.getMaxPrefixLength();
    sql.append(
        " and exists (select 1 from transaction_search_token st"
            + " where st.user_id = t.user_id and st.transaction_id = t.id and (");
    boolean needsOr = false;
    for (int version : versions) {
      byte[] exact = hmacService.searchToken(userId, version, term);
      if (needsOr) {
        sql.append(" or ");
      }
      needsOr = true;
      sql.append("(st.key_version = ? and st.token_kind = 'EXACT' and st.token_hmac = ?)");
      args.add(version);
      args.add(exact);
      if (prefixable) {
        sql.append(" or (st.key_version = ? and st.token_kind = 'PREFIX' and st.token_hmac = ?)");
        args.add(version);
        args.add(exact);
      }
    }
    sql.append("))");
  }

  private static String cursorCondition(Cursor cursor) {
    if (cursor == null) {
      return "";
    }
    return " and (t.posted_on < ? or (t.posted_on = ? and t.id < ?))";
  }

  private static void addCursorArgs(List<Object> args, Cursor cursor) {
    if (cursor == null) {
      return;
    }
    args.add(cursor.postedOn());
    args.add(cursor.postedOn());
    args.add(cursor.id());
  }

  static boolean isAtOrBefore(IdRow row, Cursor cursor) {
    int dateComparison = row.postedOn().compareTo(cursor.postedOn());
    if (dateComparison != 0) {
      return dateComparison > 0;
    }
    // PostgreSQL compara UUID pelos 16 bytes sem sinal; UUID.compareTo usa longs assinados.
    // Comparar a representação hexadecimal mantém a mesma ordem unsigned do banco.
    return row.id().toString().compareTo(cursor.id().toString()) >= 0;
  }

  private static boolean withinRange(BigDecimal value, BigDecimal min, BigDecimal max) {
    BigDecimal magnitude = value.abs();
    if (min != null && magnitude.compareTo(min.abs()) < 0) {
      return false;
    }
    return max == null || magnitude.compareTo(max.abs()) <= 0;
  }

  private List<IdRow> queryIds(String sql, List<Object> args) {
    try {
      return jdbcTemplate.query(
          preparedStatement(sql, args),
          (rs, rowNum) ->
              new IdRow(
                  rs.getObject("id", UUID.class), rs.getObject("posted_on", LocalDate.class)));
    } catch (QueryTimeoutException timeout) {
      throw searchTimeout();
    } catch (DataAccessException exception) {
      if (exception.getMostSpecificCause() instanceof SQLTimeoutException) {
        throw searchTimeout();
      }
      throw exception;
    }
  }

  private <T> T query(
      String sql,
      List<Object> args,
      org.springframework.jdbc.core.ResultSetExtractor<T> extractor) {
    try {
      return jdbcTemplate.query(preparedStatement(sql, args), extractor);
    } catch (QueryTimeoutException timeout) {
      throw searchTimeout();
    } catch (DataAccessException exception) {
      if (exception.getMostSpecificCause() instanceof SQLTimeoutException) {
        throw searchTimeout();
      }
      throw exception;
    }
  }

  private PreparedStatementCreator preparedStatement(String sql, List<Object> args) {
    return connection -> {
      PreparedStatement statement = connection.prepareStatement(sql);
      statement.setQueryTimeout((int) Math.max(1, properties.getQueryTimeout().toSeconds()));
      for (int index = 0; index < args.size(); index++) {
        statement.setObject(index + 1, args.get(index));
      }
      return statement;
    };
  }

  private ApiException searchTimeout() {
    return new ApiException(
        HttpStatus.GATEWAY_TIMEOUT,
        ErrorCode.SEARCH_TIMEOUT,
        "A busca excedeu o tempo limite. Refine os termos ou os filtros.");
  }

  private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return Enum.valueOf(type, value);
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Valor inválido para " + field + ".");
    }
  }

  private static String encode(LocalDate postedOn, UUID id) {
    String raw = postedOn + "|" + id;
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
  }

  private static Cursor decode(String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return null;
    }
    try {
      String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
      int separator = raw.indexOf('|');
      if (separator <= 0) {
        throw new IllegalArgumentException("cursor sem separador");
      }
      return new Cursor(
          LocalDate.parse(raw.substring(0, separator)),
          UUID.fromString(raw.substring(separator + 1)));
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  record Cursor(LocalDate postedOn, UUID id) {}

  private record FilterSql(UUID userId, String sql, List<Object> args) {}

  record IdRow(UUID id, LocalDate postedOn) {}
}
