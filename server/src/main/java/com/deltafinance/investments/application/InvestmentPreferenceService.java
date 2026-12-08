package com.deltafinance.investments.application;

import com.deltafinance.investments.api.InvestmentPreferenceRequest;
import com.deltafinance.investments.domain.InvestmentPreferenceRepository;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Referência pessoal do rendimento.
 *
 * <p>Rótulo e taxa são cifrados com o ID efetivamente persistido. O upsert é atômico por titular: a
 * primeira escrita concorrente cria a linha; a segunda reutiliza o UUID vencedor e substitui o par,
 * sem deixar ciphertext vinculado a um ID que não existe. A auditoria é sanitizada e não contém
 * rótulo nem taxa.
 */
@Service
public class InvestmentPreferenceService {

  public static final String TABLE = "investment_preference";
  private static final String LABEL_COLUMN = "reference_label";
  private static final String RATE_COLUMN = "reference_monthly_rate";
  private static final int MAX_LABEL_LENGTH = 80;
  private static final int RATE_SCALE = 6;
  private static final BigDecimal MIN_RATE = new BigDecimal("-100");

  private final InvestmentPreferenceRepository repository;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;

  public InvestmentPreferenceService(
      InvestmentPreferenceRepository repository,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      JdbcTemplate jdbcTemplate,
      Clock clock) {
    this.repository = repository;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  /** Preferência vigente, se existir. */
  public Optional<InvestmentPreferenceView> find(UUID userId) {
    return repository
        .findByUserId(userId)
        .map(
            preference -> {
              String label =
                  encryptedValueReader.read(
                      userId,
                      TABLE,
                      LABEL_COLUMN,
                      preference.getId(),
                      preference.getReferenceLabelEnc());
              String rate =
                  encryptedValueReader.read(
                      userId,
                      TABLE,
                      RATE_COLUMN,
                      preference.getId(),
                      preference.getReferenceMonthlyRateEnc());
              return new InvestmentPreferenceView(
                  label, normalizedRate(new BigDecimal(rate)).toPlainString());
            });
  }

  @Transactional
  public InvestmentPreferenceView put(UUID userId, InvestmentPreferenceRequest request) {
    String label = label(request.referenceLabel());
    BigDecimal rate = rate(request.referenceMonthlyRate());
    Instant now = clock.now();
    Timestamp timestamp = Timestamp.from(now);

    // Um insert que não sobrescreve garante a linha sem perder o UUID de uma escrita concorrente.
    jdbcTemplate.update(
        "insert into "
            + TABLE
            + " (id, user_id, reference_label_enc, reference_monthly_rate_enc, version,"
            + " created_at, updated_at) values (?, ?, ?, ?, 0, ?, ?)"
            + " on conflict (user_id) do nothing",
        UUID.randomUUID(),
        userId,
        new byte[] {0},
        new byte[] {0},
        timestamp,
        timestamp);
    UUID id =
        jdbcTemplate.queryForObject(
            "select id from " + TABLE + " where user_id = ? for update", UUID.class, userId);
    if (id == null) {
      throw new IllegalStateException("Preferência não persistida.");
    }
    byte[] labelEncrypted =
        cryptoService.encrypt(label, new CryptoContext(userId, TABLE, LABEL_COLUMN, id));
    byte[] rateEncrypted =
        cryptoService.encrypt(plain(rate), new CryptoContext(userId, TABLE, RATE_COLUMN, id));
    int updated =
        jdbcTemplate.update(
            "update "
                + TABLE
                + " set reference_label_enc = ?, reference_monthly_rate_enc = ?, updated_at = ?"
                + " where id = ? and user_id = ?",
            labelEncrypted,
            rateEncrypted,
            timestamp,
            id,
            userId);
    if (updated != 1) {
      throw new IllegalStateException("Preferência não atualizada.");
    }
    auditService.record(userId, AuditEventType.INVESTMENT_PREFERENCE_UPDATED, TABLE, id, Map.of());
    return new InvestmentPreferenceView(label, plain(rate));
  }

  private static String label(String value) {
    String trimmed = value == null ? "" : value.trim();
    int length = trimmed.codePointCount(0, trimmed.length());
    if (length < 1 || length > MAX_LABEL_LENGTH) {
      throw new ValidationException(
          "referenceLabel", "Informe um rótulo de 1 a " + MAX_LABEL_LENGTH + " caracteres.");
    }
    return trimmed;
  }

  private static BigDecimal rate(String value) {
    if (value == null || value.isBlank()) {
      throw new ValidationException("referenceMonthlyRate", "Informe a taxa mensal.");
    }
    BigDecimal parsed;
    try {
      parsed = new BigDecimal(value.trim());
    } catch (NumberFormatException exception) {
      throw new ValidationException(
          "referenceMonthlyRate", "Informe uma taxa decimal finita em pontos percentuais.");
    }
    if (parsed.stripTrailingZeros().scale() > RATE_SCALE) {
      throw new ValidationException(
          "referenceMonthlyRate", "A taxa aceita no máximo seis casas decimais.");
    }
    if (parsed.compareTo(MIN_RATE) < 0) {
      throw new ValidationException(
          "referenceMonthlyRate", "A taxa deve ser maior ou igual a -100.");
    }
    return normalizedRate(parsed);
  }

  private static BigDecimal normalizedRate(BigDecimal value) {
    return value.setScale(RATE_SCALE, RoundingMode.HALF_EVEN);
  }

  private static String plain(BigDecimal value) {
    return normalizedRate(value).toPlainString();
  }

  /** Referência exposta ao cliente e usada no cálculo da diferença. */
  public record InvestmentPreferenceView(String referenceLabel, String referenceMonthlyRate) {}
}
