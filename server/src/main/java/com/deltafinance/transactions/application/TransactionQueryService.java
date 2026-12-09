package com.deltafinance.transactions.application;

import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/** Consulta paginada de transações, sempre escopada pelo usuário da sessão. */
@Service
public class TransactionQueryService {

  /** Sentinela para coleções vazias em {@code in}: nenhum id real coincide com ela. */
  private static final List<UUID> NONE = List.of(new UUID(0L, 0L));

  /**
   * Limites abertos usados quando o filtro de data não é informado.
   *
   * <p>O PostgreSQL não consegue inferir o tipo de um parâmetro {@link LocalDate} não nulo quando
   * ele aparece em {@code :from is null}. Para manter as datas sempre em um contexto tipado, o
   * repositório compara com limites concretos; ambos cabem no intervalo do tipo {@code date}.
   */
  private static final LocalDate MIN_POSTED_ON = LocalDate.of(1, 1, 1);

  private static final LocalDate MAX_POSTED_ON = LocalDate.of(9999, 12, 31);

  private final TransactionRepository transactionRepository;
  private final TransactionViewAssembler viewAssembler;
  private final TransactionMatchingService matchingService;
  private final EncryptedValueReader encryptedValueReader;
  private final OwnershipGuard ownershipGuard;
  private final TransactionTagService transactionTagService;

  public TransactionQueryService(
      TransactionRepository transactionRepository,
      TransactionViewAssembler viewAssembler,
      TransactionMatchingService matchingService,
      EncryptedValueReader encryptedValueReader,
      OwnershipGuard ownershipGuard,
      TransactionTagService transactionTagService) {
    this.transactionRepository = transactionRepository;
    this.viewAssembler = viewAssembler;
    this.matchingService = matchingService;
    this.encryptedValueReader = encryptedValueReader;
    this.ownershipGuard = ownershipGuard;
    this.transactionTagService = transactionTagService;
  }

  public CursorPage<TransactionView> list(
      UUID userId,
      PageRequest pageRequest,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount) {
    return list(
        userId,
        pageRequest,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        source,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        false);
  }

  public CursorPage<TransactionView> list(
      UUID userId,
      PageRequest pageRequest,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      boolean toConfirm) {
    return list(
        userId,
        pageRequest,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        source,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        toConfirm,
        null,
        null);
  }

  public CursorPage<TransactionView> list(
      UUID userId,
      PageRequest pageRequest,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      boolean toConfirm,
      Boolean excludedFromAnalysis,
      UUID tagId) {
    if (toConfirm) {
      return listReviewable(
          userId,
          pageRequest,
          accountId,
          categoryId,
          uncategorized,
          status,
          type,
          source,
          from,
          to,
          currency,
          minAmount,
          maxAmount,
          excludedFromAnalysis,
          tagId);
    }
    validateAmountRange(minAmount, maxAmount);
    Cursor cursor = decode(pageRequest.cursor());
    TransactionStatus parsedStatus = parseStatus(status);
    boolean includeRemoved = includesRemoved(status);
    TransactionType parsedType = parse(TransactionType.class, type, "type");
    TransactionSource parsedSource = parse(TransactionSource.class, source, "origin");
    LocalDate fromInclusive = from != null ? from : MIN_POSTED_ON;
    LocalDate toInclusive = to != null ? to : MAX_POSTED_ON;

    if (minAmount == null && maxAmount == null) {
      List<Transaction> rows =
          cursor == null
              ? transactionRepository.findPage(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, pageRequest.limit() + 1))
              : transactionRepository.findPageAfter(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  cursor.postedOn(),
                  cursor.id(),
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, pageRequest.limit() + 1));
      return toPage(userId, rows, pageRequest.limit());
    }

    // Valores são cifrados: a faixa é aplicada após a decifragem. Varra páginas em blocos até
    // reunir limit + 1 correspondências, para que hasMore/nextCursor continuem corretos.
    int limit = pageRequest.limit();
    int fetchSize = PageRequest.MAX_LIMIT;
    List<Transaction> matches = new ArrayList<>(limit + 1);
    Cursor scan = cursor;
    while (matches.size() <= limit) {
      List<Transaction> rows =
          scan == null
              ? transactionRepository.findPage(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, fetchSize))
              : transactionRepository.findPageAfter(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  scan.postedOn(),
                  scan.id(),
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, fetchSize));
      if (rows.isEmpty()) {
        break;
      }
      for (Transaction row : rows) {
        if (withinRange(effectiveAmount(row), minAmount, maxAmount)) {
          matches.add(row);
          if (matches.size() > limit) {
            break;
          }
        }
      }
      if (matches.size() > limit || rows.size() < fetchSize) {
        break;
      }
      Transaction last = rows.getLast();
      scan = new Cursor(last.getPostedOn(), last.getId());
    }

    boolean hasMore = matches.size() > limit;
    List<Transaction> page = hasMore ? matches.subList(0, limit) : matches;
    List<TransactionView> views = viewAssembler.assemble(userId, page);
    String nextCursor =
        hasMore && !page.isEmpty()
            ? encode(page.getLast().getPostedOn(), page.getLast().getId())
            : null;
    return hasMore ? CursorPage.of(views, nextCursor) : CursorPage.last(views);
  }

  public long count(
      UUID userId,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount) {
    return count(
        userId,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        source,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        null,
        null);
  }

  public long count(
      UUID userId,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      Boolean excludedFromAnalysis,
      UUID tagId) {
    validateAmountRange(minAmount, maxAmount);
    TransactionStatus parsedStatus = parseStatus(status);
    boolean includeRemoved = includesRemoved(status);
    TransactionType parsedType = parse(TransactionType.class, type, "type");
    TransactionSource parsedSource = parse(TransactionSource.class, source, "origin");
    LocalDate fromInclusive = from != null ? from : MIN_POSTED_ON;
    LocalDate toInclusive = to != null ? to : MAX_POSTED_ON;
    if (minAmount == null && maxAmount == null) {
      return transactionRepository.countFiltered(
          userId,
          accountId,
          categoryId,
          uncategorized,
          parsedStatus,
          includeRemoved,
          parsedType,
          parsedSource,
          fromInclusive,
          toInclusive,
          currency,
          excludedFromAnalysis,
          tagId);
    }

    // A faixa de valor é cifrada: para oferecer "selecionar todos os N" também nesse filtro,
    // conta os candidatos após decifrar, usando o mesmo recorte da lista.
    long matches = 0;
    Cursor scan = null;
    while (true) {
      List<Transaction> rows =
          scan == null
              ? transactionRepository.findPage(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, PageRequest.MAX_LIMIT))
              : transactionRepository.findPageAfter(
                  userId,
                  accountId,
                  categoryId,
                  uncategorized,
                  parsedStatus,
                  includeRemoved,
                  parsedType,
                  parsedSource,
                  fromInclusive,
                  toInclusive,
                  currency,
                  excludedFromAnalysis,
                  scan.postedOn(),
                  scan.id(),
                  tagId,
                  org.springframework.data.domain.PageRequest.of(0, PageRequest.MAX_LIMIT));
      if (rows.isEmpty()) {
        break;
      }
      for (Transaction row : rows) {
        if (withinRange(effectiveAmount(row), minAmount, maxAmount)) {
          matches++;
        }
      }
      if (rows.size() < PageRequest.MAX_LIMIT) {
        break;
      }
      Transaction last = rows.getLast();
      scan = new Cursor(last.getPostedOn(), last.getId());
    }
    return matches;
  }

  /** Contagem de casos revisáveis do recorte, antes da paginação. */
  public long countReviewable(
      UUID userId,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount) {
    return countReviewable(
        userId,
        accountId,
        categoryId,
        uncategorized,
        status,
        type,
        source,
        from,
        to,
        currency,
        minAmount,
        maxAmount,
        null,
        null);
  }

  public long countReviewable(
      UUID userId,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      Boolean excludedFromAnalysis,
      UUID tagId) {
    return reviewableTransactions(
            userId,
            accountId,
            categoryId,
            uncategorized,
            status,
            type,
            source,
            from,
            to,
            currency,
            minAmount,
            maxAmount,
            excludedFromAnalysis,
            tagId)
        .size();
  }

  private CursorPage<TransactionView> listReviewable(
      UUID userId,
      PageRequest pageRequest,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      Boolean excludedFromAnalysis,
      UUID tagId) {
    List<Transaction> all =
        reviewableTransactions(
            userId,
            accountId,
            categoryId,
            uncategorized,
            status,
            type,
            source,
            from,
            to,
            currency,
            minAmount,
            maxAmount,
            excludedFromAnalysis,
            tagId);
    Cursor cursor = decode(pageRequest.cursor());
    List<Transaction> rows =
        all.stream()
            .filter(
                transaction ->
                    cursor == null
                        || transaction.getPostedOn().isBefore(cursor.postedOn())
                        || (transaction.getPostedOn().equals(cursor.postedOn())
                            && transaction.getId().toString().compareTo(cursor.id().toString())
                                < 0))
            .limit(pageRequest.limit() + 1L)
            .toList();
    return toPage(userId, rows, pageRequest.limit());
  }

  private List<Transaction> reviewableTransactions(
      UUID userId,
      UUID accountId,
      UUID categoryId,
      boolean uncategorized,
      String status,
      String type,
      String source,
      LocalDate from,
      LocalDate to,
      String currency,
      BigDecimal minAmount,
      BigDecimal maxAmount,
      Boolean excludedFromAnalysis,
      UUID tagId) {
    validateAmountRange(minAmount, maxAmount);
    Set<UUID> ids = matchingService.reviewableTransactionIds(userId);
    if (ids.isEmpty()) {
      return List.of();
    }
    TransactionStatus parsedStatus = parseStatus(status);
    boolean includeRemoved = includesRemoved(status);
    TransactionType parsedType = parse(TransactionType.class, type, "type");
    TransactionSource parsedSource = parse(TransactionSource.class, source, "origin");
    List<Transaction> rows = transactionRepository.findByUserIdAndIdIn(userId, ids);
    Set<UUID> tagged =
        tagId == null
            ? null
            : transactionTagService.taggedIds(
                userId, tagId, rows.stream().map(Transaction::getId).toList());
    return rows.stream()
        .filter(
            transaction ->
                (tagged == null || tagged.contains(transaction.getId()))
                    && (accountId == null || accountId.equals(transaction.getAccountId()))
                    && (categoryId == null || categoryId.equals(transaction.getCategoryId()))
                    && (!uncategorized || transaction.getCategoryId() == null)
                    && (excludedFromAnalysis == null
                        || excludedFromAnalysis == transaction.isExcludedFromAnalysis())
                    && (parsedStatus == null
                        ? (includeRemoved
                            || transaction.getStatus() != TransactionStatus.SOURCE_REMOVED)
                        : parsedStatus == transaction.getStatus())
                    && (parsedType == null || parsedType == transaction.getType())
                    && (parsedSource == null || parsedSource == transaction.getSource())
                    && (from == null || !transaction.getPostedOn().isBefore(from))
                    && (to == null || !transaction.getPostedOn().isAfter(to))
                    && (currency == null
                        || currency.isBlank()
                        || currency.equalsIgnoreCase(transaction.getCurrency()))
                    && withinRange(effectiveAmount(transaction), minAmount, maxAmount))
        .sorted(
            java.util.Comparator.comparing(Transaction::getPostedOn)
                .reversed()
                .thenComparing(
                    transaction -> transaction.getId().toString(),
                    java.util.Comparator.reverseOrder()))
        .toList();
  }

  private CursorPage<TransactionView> toPage(UUID userId, List<Transaction> rows, int limit) {
    boolean hasMore = rows.size() > limit;
    List<Transaction> page = hasMore ? rows.subList(0, limit) : rows;
    List<TransactionView> views = viewAssembler.assemble(userId, page);
    String nextCursor =
        hasMore && !page.isEmpty()
            ? encode(page.getLast().getPostedOn(), page.getLast().getId())
            : null;
    return hasMore ? CursorPage.of(views, nextCursor) : CursorPage.last(views);
  }

  private BigDecimal effectiveAmount(Transaction transaction) {
    return encryptedValueReader.readMoney(
        transaction.getUserId(),
        "transaction",
        "amount_effective",
        transaction.getId(),
        transaction.getAmountEffectiveEnc());
  }

  private static void validateAmountRange(BigDecimal minAmount, BigDecimal maxAmount) {
    if (minAmount != null && maxAmount != null && minAmount.compareTo(maxAmount) > 0) {
      throw new ValidationException(
          "minAmount", "O valor mínimo não pode ser maior que o valor máximo.");
    }
  }

  private static boolean withinRange(BigDecimal value, BigDecimal min, BigDecimal max) {
    BigDecimal magnitude = value.abs();
    if (min != null && magnitude.compareTo(min.abs()) < 0) {
      return false;
    }
    return max == null || magnitude.compareTo(max.abs()) <= 0;
  }

  /** Data pela qual cada lançamento entra no período da lista. */
  public Map<UUID, LocalDate> listDates(UUID userId, Collection<UUID> ids) {
    if (ids.isEmpty()) {
      return Map.of();
    }
    return transactionRepository.findListDates(userId, ids).stream()
        .collect(
            Collectors.toMap(
                TransactionRepository.ListDate::getId, TransactionRepository.ListDate::getDate));
  }

  /** IDs dos lançamentos do titular num status. */
  public Set<UUID> idsWithStatus(UUID userId, TransactionStatus status) {
    return Set.copyOf(transactionRepository.findIdsByStatus(userId, status));
  }

  /** Interseção entre os IDs informados e os que possuem a tag do titular. */
  public Set<UUID> taggedIds(UUID userId, UUID tagId, Collection<UUID> transactionIds) {
    return transactionTagService.taggedIds(userId, tagId, transactionIds);
  }

  /** Retorna uma transação do usuário ou lança 404. */
  public TransactionView get(UUID userId, UUID transactionId) {
    return ownershipGuard.require(
        userId,
        "transaction",
        transactionId,
        () ->
            transactionRepository
                .findByIdAndUserId(transactionId, userId)
                .map(viewAssembler::assembleOne));
  }

  /** Detalhe público de uma transação (inclui proveniência e sugestão somente leitura). */
  public TransactionView detail(UUID userId, UUID transactionId) {
    return get(userId, transactionId);
  }

  /**
   * Candidatos de relatório no intervalo {@code [from, toExclusive)}, já decifrados.
   *
   * <p>A API pública existe para que o módulo {@code reporting} não dependa do repositório de
   * transações. A faixa de valor é aplicada pelo consumidor após a decifragem.
   */
  public List<TransactionView> listForReporting(
      UUID userId,
      LocalDate from,
      LocalDate toExclusive,
      UUID accountId,
      UUID categoryId,
      TransactionType type,
      TransactionSource source,
      Collection<TransactionStatus> statuses) {
    return listForReporting(
        userId, from, toExclusive, accountId, categoryId, type, source, statuses, null);
  }

  public List<TransactionView> listForReporting(
      UUID userId,
      LocalDate from,
      LocalDate toExclusive,
      UUID accountId,
      UUID categoryId,
      TransactionType type,
      TransactionSource source,
      Collection<TransactionStatus> statuses,
      UUID tagId) {
    if (statuses == null || statuses.isEmpty()) {
      return List.of();
    }
    return viewAssembler.assembleForAnalysis(
        userId,
        transactionRepository.findForReporting(
            userId, from, toExclusive, accountId, categoryId, type, source, statuses, tagId));
  }

  /**
   * Candidatos da apuração mensal: lançamentos do período, compras das faturas informadas e compras
   * de cartão sem fatura desde {@code cardFrom}, já decifrados (ADR-0016).
   */
  public List<TransactionView> listForAnalysis(
      UUID userId,
      LocalDate from,
      LocalDate toExclusive,
      Collection<UUID> invoiceIds,
      Collection<UUID> cardAccountIds,
      LocalDate cardFrom,
      UUID accountId,
      UUID categoryId,
      TransactionType type,
      TransactionSource source,
      Collection<TransactionStatus> statuses) {
    return listForAnalysis(
        userId,
        from,
        toExclusive,
        invoiceIds,
        cardAccountIds,
        cardFrom,
        accountId,
        categoryId,
        type,
        source,
        statuses,
        null);
  }

  public List<TransactionView> listForAnalysis(
      UUID userId,
      LocalDate from,
      LocalDate toExclusive,
      Collection<UUID> invoiceIds,
      Collection<UUID> cardAccountIds,
      LocalDate cardFrom,
      UUID accountId,
      UUID categoryId,
      TransactionType type,
      TransactionSource source,
      Collection<TransactionStatus> statuses,
      UUID tagId) {
    if (statuses == null || statuses.isEmpty()) {
      return List.of();
    }
    return viewAssembler.assembleForAnalysis(
        userId,
        transactionRepository.findForAnalysis(
            userId,
            from,
            toExclusive,
            invoiceIds == null || invoiceIds.isEmpty() ? NONE : invoiceIds,
            cardAccountIds == null || cardAccountIds.isEmpty() ? NONE : cardAccountIds,
            cardFrom,
            accountId,
            categoryId,
            type,
            source,
            statuses,
            tagId));
  }

  /** Estornos/chargebacks vinculados anteriores a {@code toExclusive}, já decifrados. */
  public List<TransactionView> listLinkedReductionsBefore(
      UUID userId,
      UUID relatedTransactionId,
      LocalDate toExclusive,
      Collection<TransactionStatus> statuses) {
    if (statuses == null || statuses.isEmpty()) {
      return List.of();
    }
    return viewAssembler.assembleForAnalysis(
        userId,
        transactionRepository.findLinkedReductionsBefore(
            userId, relatedTransactionId, toExclusive, statuses));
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

  /** {@code ALL} não filtra; sem status, a lista esconde os removidos na origem (R4). */
  public static boolean includesRemoved(String status) {
    return "ALL".equals(status);
  }

  public static TransactionStatus parseStatus(String status) {
    return includesRemoved(status) ? null : parse(TransactionStatus.class, status, "status");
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

  private record Cursor(LocalDate postedOn, UUID id) {}
}
