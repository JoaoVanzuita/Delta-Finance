package com.deltafinance.transactions.application;

import com.deltafinance.categories.tags.application.TagService;
import com.deltafinance.categories.tags.domain.Tag;
import com.deltafinance.categories.tags.domain.TagRepository;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Substituição integral das tags de um lançamento.
 *
 * <p>A coleção é tratada como conjunto: IDs repetidos contam uma vez. Todos os IDs são validados
 * antes de qualquer gravação; uma tag alheia ou inexistente responde 404 e nada é alterado. A
 * versão do lançamento só avança quando o conjunto realmente muda, preservando a disciplina de undo
 * dos lotes.
 */
@Service
public class TransactionTagService {

  private static final String ASSOCIATION = "transaction_tag";

  private final JdbcTemplate jdbcTemplate;
  private final TransactionRepository transactionRepository;
  private final TagRepository tagRepository;
  private final TagService tagService;
  private final TransactionViewAssembler viewAssembler;
  private final Clock clock;

  @PersistenceContext private EntityManager entityManager;

  public TransactionTagService(
      JdbcTemplate jdbcTemplate,
      TransactionRepository transactionRepository,
      TagRepository tagRepository,
      TagService tagService,
      TransactionViewAssembler viewAssembler,
      Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionRepository = transactionRepository;
    this.tagRepository = tagRepository;
    this.tagService = tagService;
    this.viewAssembler = viewAssembler;
    this.clock = clock;
  }

  @Transactional
  public TransactionView replace(UUID userId, UUID transactionId, List<UUID> tagIds) {
    Transaction transaction =
        transactionRepository
            .findByIdAndUserIdForUpdate(transactionId, userId)
            .orElseThrow(NotFoundException::new);
    List<UUID> requested =
        tagIds == null
            ? List.of()
            : tagIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
    // Bloqueia as tags em ordem estável: arquivar/excluir espera a substituição e vice-versa.
    Map<UUID, Tag> owned = new java.util.HashMap<>();
    for (UUID tagId : requested.stream().sorted().toList()) {
      Tag tag =
          tagRepository
              .findByIdAndUserIdForUpdate(tagId, userId)
              .orElseThrow(NotFoundException::new);
      owned.put(tagId, tag);
    }
    Set<UUID> current = tagIdsOf(userId, transactionId);
    for (UUID tagId : requested) {
      Tag tag = owned.get(tagId);
      if (tag.isArchived() && !current.contains(tagId)) {
        throw new ApiException(
            HttpStatus.CONFLICT, ErrorCode.TAG_ARCHIVED, "A tag está arquivada.");
      }
    }
    Set<UUID> toAdd = new LinkedHashSet<>(requested);
    toAdd.removeAll(current);
    Set<UUID> toRemove = new LinkedHashSet<>(current);
    toRemove.removeAll(requested);
    if (toAdd.isEmpty() && toRemove.isEmpty()) {
      // Repetir o mesmo conjunto é idempotente: preserva datas, vínculos e versão.
      return viewAssembler.assembleOne(transaction);
    }
    remove(userId, transactionId, toRemove);
    insert(userId, transactionId, toAdd);
    jdbcTemplate.update(
        "update transaction set version = version + 1, updated_at = now()"
            + " where user_id = ? and id = ?",
        userId,
        transactionId);
    entityManager.refresh(transaction);
    return viewAssembler.assembleOne(transaction);
  }

  @Transactional(readOnly = true)
  public boolean hasTag(UUID userId, UUID transactionId, UUID tagId) {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from transaction_tag"
                + " where user_id = ? and transaction_id = ? and tag_id = ?",
            Integer.class,
            userId,
            transactionId,
            tagId);
    return count != null && count > 0;
  }

  @Transactional(readOnly = true)
  public Set<UUID> tagIdsOf(UUID userId, UUID transactionId) {
    return Set.copyOf(
        jdbcTemplate.query(
            "select tag_id from transaction_tag where user_id = ? and transaction_id = ?",
            (rs, rowNum) -> rs.getObject("tag_id", UUID.class),
            userId,
            transactionId));
  }

  /** IDs, entre os informados, que possuem a tag; evita uma consulta por parcela. */
  @Transactional(readOnly = true)
  public Set<UUID> taggedIds(UUID userId, UUID tagId, Collection<UUID> transactionIds) {
    if (transactionIds == null || transactionIds.isEmpty()) {
      return Set.of();
    }
    List<UUID> ids = transactionIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
    if (ids.isEmpty()) {
      return Set.of();
    }
    String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
    List<Object> args = new ArrayList<>();
    args.add(userId);
    args.add(tagId);
    args.addAll(ids);
    return Set.copyOf(
        jdbcTemplate.query(
            "select transaction_id from transaction_tag"
                + " where user_id = ? and tag_id = ? and transaction_id in ("
                + placeholders
                + ")",
            (rs, rowNum) -> rs.getObject("transaction_id", UUID.class),
            args.toArray()));
  }

  /**
   * Altera a presença de um vínculo para lotes, exigindo a versão esperada.
   *
   * @return a nova versão do lançamento ou {@code -1} quando a versão mudou desde a prévia
   */
  @Transactional
  public long changePresence(
      UUID userId, UUID transactionId, UUID tagId, boolean present, long expectedVersion) {
    boolean current = hasTag(userId, transactionId, tagId);
    if (current == present) {
      return expectedVersion;
    }
    int changed =
        jdbcTemplate.update(
            "update transaction set version = version + 1, updated_at = now()"
                + " where user_id = ? and id = ? and version = ?",
            userId,
            transactionId,
            expectedVersion);
    if (changed == 0) {
      return -1L;
    }
    if (present) {
      insert(userId, transactionId, Set.of(tagId));
    } else {
      remove(userId, transactionId, Set.of(tagId));
    }
    return expectedVersion + 1;
  }

  /** Reverte um vínculo para o estado anterior, sem exigir versão (o lote já a validou). */
  @Transactional
  public void restorePresence(UUID userId, UUID transactionId, UUID tagId, boolean present) {
    boolean current = hasTag(userId, transactionId, tagId);
    if (current == present) {
      return;
    }
    if (present) {
      insert(userId, transactionId, Set.of(tagId));
    } else {
      remove(userId, transactionId, Set.of(tagId));
    }
    jdbcTemplate.update(
        "update transaction set version = version + 1, updated_at = now()"
            + " where user_id = ? and id = ?",
        userId,
        transactionId);
  }

  private Map<UUID, Tag> loadOwned(UUID userId, List<UUID> ids) {
    if (ids.isEmpty()) {
      return Map.of();
    }
    Map<UUID, Tag> owned = new HashMap<>();
    for (Tag tag : tagRepository.findByUserIdAndIdIn(userId, ids)) {
      owned.put(tag.getId(), tag);
    }
    if (owned.size() != ids.size()) {
      throw new NotFoundException();
    }
    return owned;
  }

  private void insert(UUID userId, UUID transactionId, Set<UUID> tagIds) {
    if (tagIds.isEmpty()) {
      return;
    }
    Timestamp now = Timestamp.from(clock.now());
    List<Object[]> args = new ArrayList<>(tagIds.size());
    for (UUID tagId : tagIds) {
      args.add(new Object[] {transactionId, tagId, userId, now});
    }
    jdbcTemplate.batchUpdate(
        "insert into "
            + ASSOCIATION
            + " (transaction_id, tag_id, user_id, created_at) values (?, ?, ?, ?)"
            + " on conflict (transaction_id, tag_id) do nothing",
        args);
  }

  private void remove(UUID userId, UUID transactionId, Set<UUID> tagIds) {
    if (tagIds.isEmpty()) {
      return;
    }
    String placeholders = String.join(",", java.util.Collections.nCopies(tagIds.size(), "?"));
    List<Object> args = new ArrayList<>();
    args.add(userId);
    args.add(transactionId);
    args.addAll(tagIds);
    jdbcTemplate.update(
        "delete from "
            + ASSOCIATION
            + " where user_id = ? and transaction_id = ? and tag_id in ("
            + placeholders
            + ")",
        args.toArray());
  }
}
