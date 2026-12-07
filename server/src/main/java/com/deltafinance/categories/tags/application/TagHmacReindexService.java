package com.deltafinance.categories.tags.application;

import com.deltafinance.categories.tags.domain.Tag;
import com.deltafinance.categories.tags.domain.TagRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reindexação idempotente do HMAC de nome de tag após a troca da chave de índice.
 *
 * <p>Decifra o nome com o AAD original, normaliza a chave de comparação e regrava {@code name_hmac}
 * com a versão ativa. Pode ser interrompido e repetido. A operação deve rodar com escritas de nome
 * bloqueadas (ver {@code docs/runbooks/key-rotation.md}); as linhas do titular são atualizadas uma
 * a uma e uma colisão é reportada em vez de liberar unicidade inconsistente.
 */
@Service
public class TagHmacReindexService {

  private static final String TABLE = "tag";
  private static final String HMAC_DOMAIN = "tag-name";
  private static final char HMAC_SEPARATOR = '\u001f';

  private final TagRepository tagRepository;
  private final EncryptedValueReader encryptedValueReader;
  private final IndexHmacService hmacService;
  private final JdbcTemplate jdbcTemplate;

  public TagHmacReindexService(
      TagRepository tagRepository,
      EncryptedValueReader encryptedValueReader,
      IndexHmacService hmacService,
      JdbcTemplate jdbcTemplate) {
    this.tagRepository = tagRepository;
    this.encryptedValueReader = encryptedValueReader;
    this.hmacService = hmacService;
    this.jdbcTemplate = jdbcTemplate;
  }

  /** Reindexa todas as tags, ativas ou arquivadas, do titular. */
  @Transactional
  public ReindexResult reindex(UUID userId) {
    List<Tag> tags = tagRepository.findByUserIdOrderByNameEncAsc(userId);
    int updated = 0;
    int unchanged = 0;
    int failed = 0;
    for (Tag tag : tags) {
      try {
        String name =
            encryptedValueReader.readRequired(userId, TABLE, "name", tag.getId(), tag.getNameEnc());
        byte[] expected =
            hmacService.hmac(
                HMAC_DOMAIN, userId + String.valueOf(HMAC_SEPARATOR) + TagService.comparison(name));
        if (Arrays.equals(expected, tag.getNameHmac())) {
          unchanged++;
          continue;
        }
        jdbcTemplate.update(
            "update tag set name_hmac = ?, updated_at = now() where user_id = ? and id = ?",
            expected,
            userId,
            tag.getId());
        updated++;
      } catch (DataIntegrityViolationException conflict) {
        failed++;
      }
    }
    return new ReindexResult(tags.size(), updated, unchanged, failed);
  }

  /** Contagens sanitizadas; nenhum nome ou HMAC é exposto. */
  public record ReindexResult(int total, int updated, int unchanged, int failed) {}
}
