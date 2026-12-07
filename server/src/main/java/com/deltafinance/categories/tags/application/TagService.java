package com.deltafinance.categories.tags.application;

import com.deltafinance.categories.tags.domain.Tag;
import com.deltafinance.categories.tags.domain.TagRepository;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.text.Normalizer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Catálogo privado de tags.
 *
 * <p>O nome de exibição é protegido por AEAD com AAD individual; a igualdade usa HMAC escopado ao
 * titular. Ativas e arquivadas compartilham a unicidade, então arquivar não libera o nome. Excluir
 * remove o catálogo e seus vínculos.
 */
@Service
public class TagService {

  public static final String DEFAULT_COLOR = "#64748B";
  private static final String TABLE = "tag";
  private static final String NAME_COLUMN = "name";
  private static final String HMAC_DOMAIN = "tag-name";
  private static final char HMAC_SEPARATOR = '\u001f';
  private static final Pattern COLOR = Pattern.compile("^#[0-9A-F]{6}$");
  private static final Pattern CONTROL = Pattern.compile("\\p{Cntrl}");

  private final TagRepository tagRepository;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final IndexHmacService hmacService;
  private final AuditService auditService;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;

  public TagService(
      TagRepository tagRepository,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      IndexHmacService hmacService,
      AuditService auditService,
      JdbcTemplate jdbcTemplate,
      Clock clock) {
    this.tagRepository = tagRepository;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.hmacService = hmacService;
    this.auditService = auditService;
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public List<TagView> list(UUID userId, boolean includeArchived) {
    return tagRepository.findByUserIdOrderByNameEncAsc(userId).stream()
        .filter(tag -> includeArchived || !tag.isArchived())
        .map(this::toView)
        .sorted(Comparator.comparing(TagView::name, String.CASE_INSENSITIVE_ORDER))
        .toList();
  }

  @Transactional
  public TagView create(UUID userId, String name, String color) {
    String displayName = requireName(name);
    String normalizedColor = normalizeColor(color);
    byte[] hmac = hmac(userId, displayName);
    if (tagRepository.findByUserIdAndNameHmac(userId, hmac).isPresent()) {
      throw nameConflict();
    }
    UUID id = UUID.randomUUID();
    Tag tag = new Tag(id, userId, encrypt(userId, id, displayName), hmac, normalizedColor, null);
    try {
      // O flush traduz a corrida da constraint única em 409, não em 500.
      tagRepository.saveAndFlush(tag);
    } catch (DataIntegrityViolationException race) {
      throw nameConflict();
    }
    auditService.record(userId, AuditEventType.TAG_CREATED, TABLE, id);
    return toView(tag);
  }

  @Transactional
  public TagView update(UUID userId, UUID tagId, String name, String color, Boolean archived) {
    if (name == null && color == null && archived == null) {
      throw new ValidationException("name", "Informe ao menos um campo para atualizar.");
    }
    Tag tag = lock(userId, tagId);
    if (name != null) {
      String displayName = requireName(name);
      byte[] hmac = hmac(userId, displayName);
      tagRepository
          .findByUserIdAndNameHmac(userId, hmac)
          .filter(other -> !other.getId().equals(tagId))
          .ifPresent(
              other -> {
                throw nameConflict();
              });
      tag.rename(encrypt(userId, tagId, displayName), hmac);
    }
    if (color != null) {
      tag.changeColor(normalizeColor(color));
    }
    if (archived != null) {
      if (archived) {
        tag.archive(clock.now());
      } else {
        tag.activate();
      }
    }
    try {
      tagRepository.saveAndFlush(tag);
    } catch (DataIntegrityViolationException race) {
      throw nameConflict();
    }
    auditService.record(
        userId, AuditEventType.TAG_UPDATED, TABLE, tagId, Map.of("archived", tag.isArchived()));
    return toView(tag);
  }

  @Transactional
  public void delete(UUID userId, UUID tagId) {
    Tag tag = lock(userId, tagId);
    // A FK com cascata removeria os vínculos; a remoção explícita mantém a intenção auditável.
    jdbcTemplate.update(
        "delete from transaction_tag where user_id = ? and tag_id = ?", userId, tagId);
    tagRepository.delete(tag);
    auditService.record(userId, AuditEventType.TAG_DELETED, TABLE, tagId);
  }

  /** Leitura de filtro: tag própria, ativa ou arquivada, é válida. */
  @Transactional(readOnly = true)
  public Tag requireOwned(UUID userId, UUID tagId) {
    return tagRepository.findByIdAndUserId(tagId, userId).orElseThrow(NotFoundException::new);
  }

  @Transactional(readOnly = true)
  public Tag requireActive(UUID userId, UUID tagId) {
    Tag tag = requireOwned(userId, tagId);
    if (tag.isArchived()) {
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TAG_ARCHIVED, "A tag está arquivada.");
    }
    return tag;
  }

  /**
   * Valida todas as tags de uma substituição integral antes de qualquer gravação. A ordem do
   * resultado acompanha os IDs de entrada, sem duplicatas.
   */
  @Transactional(readOnly = true)
  public List<Tag> requireAssignable(UUID userId, Collection<UUID> tagIds) {
    List<UUID> distinct =
        tagIds == null
            ? List.of()
            : tagIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
    if (distinct.isEmpty()) {
      return List.of();
    }
    Map<UUID, Tag> found = new HashMap<>();
    for (Tag tag : tagRepository.findByUserIdAndIdIn(userId, distinct)) {
      found.put(tag.getId(), tag);
    }
    if (found.size() != distinct.size()) {
      throw new NotFoundException();
    }
    List<Tag> tags = new ArrayList<>(distinct.size());
    for (UUID id : distinct) {
      Tag tag = found.get(id);
      if (tag.isArchived()) {
        throw new ApiException(
            HttpStatus.CONFLICT, ErrorCode.TAG_ARCHIVED, "A tag está arquivada.");
      }
      tags.add(tag);
    }
    return tags;
  }

  /** Carrega os chips das transações da página em uma única consulta por titular. */
  @Transactional(readOnly = true)
  public Map<UUID, List<TagView>> tagsByTransaction(UUID userId, Collection<UUID> transactionIds) {
    if (transactionIds == null || transactionIds.isEmpty()) {
      return Map.of();
    }
    List<UUID> ids = transactionIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
    if (ids.isEmpty()) {
      return Map.of();
    }
    String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
    String sql =
        "select tt.transaction_id, t.id, t.user_id, t.name_enc, t.name_hmac, t.color,"
            + " t.archived_at, t.created_at, t.updated_at, t.version"
            + " from transaction_tag tt join tag t"
            + " on t.user_id = tt.user_id and t.id = tt.tag_id"
            + " where tt.user_id = ? and tt.transaction_id in ("
            + placeholders
            + ") order by tt.transaction_id, t.archived_at nulls first, t.created_at, t.id";
    List<Object> args = new ArrayList<>();
    args.add(userId);
    args.addAll(ids);
    Map<UUID, List<TagView>> result = new LinkedHashMap<>();
    jdbcTemplate.query(
        sql,
        rs -> {
          UUID transactionId = rs.getObject("transaction_id", UUID.class);
          TagView view =
              new TagView(
                  rs.getObject("id", UUID.class),
                  encryptedValueReader
                      .tryRead(
                          userId,
                          TABLE,
                          NAME_COLUMN,
                          rs.getObject("id", UUID.class),
                          rs.getBytes("name_enc"))
                      .orElse("Tag sem nome"),
                  rs.getString("color"),
                  rs.getTimestamp("created_at").toInstant(),
                  rs.getTimestamp("archived_at") == null
                      ? null
                      : rs.getTimestamp("archived_at").toInstant());
          result.computeIfAbsent(transactionId, ignored -> new ArrayList<>()).add(view);
        },
        args.toArray());
    return result;
  }

  public TagView toView(Tag tag) {
    return new TagView(
        tag.getId(),
        encryptedValueReader
            .tryRead(tag.getUserId(), TABLE, NAME_COLUMN, tag.getId(), tag.getNameEnc())
            .orElse("Tag sem nome"),
        tag.getColor(),
        tag.getCreatedAt(),
        tag.getArchivedAt());
  }

  private Tag lock(UUID userId, UUID tagId) {
    return tagRepository
        .findByIdAndUserIdForUpdate(tagId, userId)
        .orElseThrow(NotFoundException::new);
  }

  private byte[] encrypt(UUID userId, UUID tagId, String name) {
    return cryptoService.encrypt(name, new CryptoContext(userId, TABLE, NAME_COLUMN, tagId));
  }

  private byte[] hmac(UUID userId, String displayName) {
    return hmacService.hmac(
        HMAC_DOMAIN, userId + String.valueOf(HMAC_SEPARATOR) + comparison(displayName));
  }

  /** Chave de comparação: NFC, espaços externos removidos, sequências internas comprimidas. */
  static String comparison(String value) {
    return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFC)
        .strip()
        .replaceAll("\\s+", " ")
        .toLowerCase(Locale.ROOT);
  }

  static String displayName(String value) {
    return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFC)
        .strip()
        .replaceAll("\\s+", " ");
  }

  private static String requireName(String name) {
    if (name == null || name.isBlank()) {
      throw new ValidationException("name", "Informe o nome da tag.");
    }
    String display = displayName(name);
    if (CONTROL.matcher(display).find()) {
      throw new ValidationException("name", "O nome não pode conter caracteres de controle.");
    }
    if (display.codePointCount(0, display.length()) > 60) {
      throw new ValidationException("name", "O nome deve ter no máximo 60 caracteres.");
    }
    return display;
  }

  static String normalizeColor(String color) {
    if (color == null || color.isBlank()) {
      return DEFAULT_COLOR;
    }
    String normalized = color.strip().toUpperCase(Locale.ROOT);
    if (!COLOR.matcher(normalized).matches()) {
      throw new ValidationException("color", "Informe a cor no formato #RRGGBB.");
    }
    return normalized;
  }

  private static ConflictException nameConflict() {
    return new ConflictException(ErrorCode.TAG_NAME_CONFLICT, "Já existe uma tag com esse nome.");
  }

  /** Instante do arquivamento atual, exposto para o cálculo de presença em lotes. */
  @Transactional(readOnly = true)
  public Instant archivedAt(UUID userId, UUID tagId) {
    return requireOwned(userId, tagId).getArchivedAt();
  }
}
