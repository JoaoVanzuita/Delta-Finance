package com.deltafinance.budgets.application;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ValidationException;
import java.time.YearMonth;
import java.util.Base64;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Token opaco de escrita do limite.
 *
 * <p>O conteúdo é cifrado com o titular no AAD, portanto não pode ser lido nem transplantado entre
 * usuários. O payload vincula mês, alvo, UUID e versão lógica da configuração.
 */
@Component
public class BudgetTokenService {

  private static final String TABLE = "budget_write_token";
  private static final String COLUMN = "claims";
  private static final String SEPARATOR = "\u001f";
  private static final String PREFIX = "v1";

  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;

  public BudgetTokenService(
      CryptoService cryptoService, EncryptedValueReader encryptedValueReader) {
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
  }

  public String issue(
      UUID userId, YearMonth month, BudgetTarget target, UUID limitId, long logicalVersion) {
    String claims =
        String.join(
            SEPARATOR,
            PREFIX,
            userId.toString(),
            month.toString(),
            target.scope().name(),
            target.categoryId() == null ? "-" : target.categoryId().toString(),
            limitId.toString(),
            Long.toString(logicalVersion));
    byte[] encrypted =
        cryptoService.encrypt(claims, new CryptoContext(userId, TABLE, COLUMN, userId));
    return Base64.getUrlEncoder().withoutPadding().encodeToString(encrypted);
  }

  public TokenClaims read(UUID userId, String token) {
    if (token == null || token.isBlank()) {
      throw invalid();
    }
    try {
      byte[] encrypted = Base64.getUrlDecoder().decode(token);
      String claims =
          encryptedValueReader.read(encrypted, new CryptoContext(userId, TABLE, COLUMN, userId));
      String[] parts = claims.split(SEPARATOR, -1);
      if (parts.length != 7 || !PREFIX.equals(parts[0])) {
        throw invalid();
      }
      if (!userId.toString().equals(parts[1])) {
        throw invalid();
      }
      YearMonth month = YearMonth.parse(parts[2]);
      BudgetTarget.Scope scope = BudgetTarget.Scope.valueOf(parts[3]);
      UUID categoryId = "-".equals(parts[4]) ? null : UUID.fromString(parts[4]);
      UUID limitId = UUID.fromString(parts[5]);
      long version = Long.parseLong(parts[6]);
      return new TokenClaims(month, new BudgetTarget(scope, categoryId), limitId, version);
    } catch (ValidationException exception) {
      throw exception;
    } catch (RuntimeException exception) {
      throw invalid();
    }
  }

  /**
   * Confere o token de remoção quando o alvo já está vazio: a configuração pode ter sido removida,
   * mas o token ainda identifica o mesmo titular, mês e alvo.
   */
  public void requireTarget(UUID userId, TokenClaims claims, YearMonth month, BudgetTarget target) {
    Objects.requireNonNull(claims, "claims");
    if (!claims.month().equals(month) || !claims.target().equals(target)) {
      throw conflict();
    }
  }

  private static ValidationException invalid() {
    return new ValidationException("Budget-Precondition", "Precondição de escrita inválida.");
  }

  private static com.deltafinance.shared.errors.ConflictException conflict() {
    return new com.deltafinance.shared.errors.ConflictException(
        "BUDGET_VERSION_CONFLICT", "O limite mudou. Confira o valor antes de salvar.");
  }

  /** Claims autenticados do token. */
  public record TokenClaims(
      YearMonth month, BudgetTarget target, UUID limitId, long logicalVersion) {}
}
